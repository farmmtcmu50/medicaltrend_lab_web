// Back-office API. Every handler here runs only after authenticateAdmin() succeeded.
//   GET  /api/admin/me
//   GET  /api/admin/summary
//   /api/admin/popular…              popular cards on the booking page (worker/popular.ts)
//   /api/admin/packages…             STEP 3 packages (worker/packages.ts)
//   GET  /api/admin/mail-check      is RESEND_API_KEY accepted by Resend? (shape of the key, never the key)
//   GET  /api/admin/bookings?status=&branch=&q=&from=&to=&page=   (+ calendar=1: whole from–to range, no paging)
//   GET  /api/admin/bookings/:ref
//   POST /api/admin/bookings/:ref/status   {"status": "..."}
//   POST /api/admin/bookings/:ref/note     {"note": "..."}
//   POST /api/admin/bookings/:ref/branch   {"branch": "hangdong"}  home collection only; fee unchanged + LINE alert
//   POST /api/admin/bookings/:ref/location {lat, lng, mapUrl, address, expectedUpdatedAt}  home collection: new pin →
//                                          nearest branch, distance and fee re-computed; LINE alert + customer email if the price changed
//   POST /api/admin/bookings/:ref/items    {"persons": [[{kind, name}]], "expectedUpdatedAt": "..."} re-price + LINE alert
//   POST /api/admin/bookings/:ref/reschedule {visitDate, slot, branch?, message?, expectedUpdatedAt}  + customer email + LINE alert
//   GET  /api/admin/bookings/:ref/lab-order
import { BRANCH_IDS, SLOTS, maxKm, travelFee, type Catalog } from '../shared/catalog';
import type { DistanceResult } from '../shared/geo';
import { isMapUrl } from '../shared/maps';
import { STATUSES, type AdminBooking, type AdminRow, type AdminSummary, type Status } from '../shared/admin';
import { MAX_ITEMS_PER_PERSON, MAX_PERSONS, describeEdit, editedTravelFee, priceBook, priceEdit, type EditItem, type StoredItem } from '../shared/itemEdit';
import { notifyBranchChanged, notifyItemsChanged, notifyLocationChanged, notifyRescheduled, type LineEnv } from './line';
import { mailCheck, mailCustomer, type MailEnv } from './mail';
import { addDays, bangkokToday } from './util';
import { handlePackagesAdmin } from './packages';
import { handlePopularAdmin } from './popular';
import { handleSettingsAdmin, loadHomePricing } from './pricing';
import { handleAnalyticsAdmin } from './analytics';
import { handleStdAdmin } from './stdAdmin';
import { handleAdsAdmin } from './adsFilter';
import { handleClosuresAdmin } from './closures';
import { hasCampaign } from './campaign';
import { canonicalRef } from '../shared/ref';

interface Env extends LineEnv, MailEnv { UPLOADS: R2Bucket }
export interface AdminCtx {
  waitUntil: (p: Promise<unknown>) => void;
  catalog: () => Promise<Catalog>;
  distance: (at: { lat: number; lng: number }) => Promise<DistanceResult | null>;
}

const PAGE_SIZE = 50;
const CALENDAR_MAX = 1500;
const REF_RE = /^MT-\d{6}-[2-9A-HJ-NP-Z]{4}$/;

export async function handleAdmin(req: Request, env: Env, email: string, ctx: AdminCtx): Promise<Response> {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/admin\/?/, '').split('/').filter(Boolean);

  if (req.method === 'POST') {
    // JSON-only + same-origin: blocks cross-site form posts riding on the Access cookie.
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) return json({ error: 'bad_origin' }, 403);
    const ctype = req.headers.get('content-type') || '';
    // The only multipart endpoint (poster upload) must also prove it came from this page.
    const upload = parts.length === 1 && (parts[0] === 'popular' || parts[0] === 'packages') && ctype.includes('multipart/form-data') && origin === url.origin;
    if (!upload && !ctype.includes('application/json')) return json({ error: 'json_required' }, 415);
  }

  if (req.method === 'GET' && parts.length === 1 && parts[0] === 'me') return json({ email });
  if (req.method === 'GET' && parts.length === 1 && parts[0] === 'summary') return json(await summary(env));
  if (parts[0] === 'popular') return handlePopularAdmin(req, env, email, parts, ctx.waitUntil);
  if (parts[0] === 'packages') return handlePackagesAdmin(req, env, email, parts, ctx);
  if (parts[0] === 'closures' && parts.length === 1) return handleClosuresAdmin(req, env, email);
  if (parts[0] === 'std' && parts.length === 1) return handleStdAdmin(req, env, email, ctx.waitUntil);
  if (parts[0] === 'settings' && parts[1] === 'ads' && parts.length === 2) return handleAdsAdmin(req, env, email);
  if (parts[0] === 'settings' && parts[1] === 'analytics' && parts.length === 2) return handleAnalyticsAdmin(req, env, email);
  if (parts[0] === 'settings') return handleSettingsAdmin(req, env, email, parts);
  if (req.method === 'GET' && parts.length === 1 && parts[0] === 'mail-check') return json(await mailCheck(env));
  if (parts[0] !== 'bookings') return json({ error: 'not_found' }, 404);

  if (req.method === 'GET' && parts.length === 1) return listBookings(url, env);

  const ref = parts[1] || '';
  if (!REF_RE.test(ref)) return json({ error: 'not_found' }, 404);
  const row = await env.DB.prepare('SELECT id, status, lab_order_key, lab_order_name FROM bookings WHERE ref = ?1')
    .bind(ref).first<{ id: string; status: Status; lab_order_key: string | null; lab_order_name: string | null }>();
  if (!row) return json({ error: 'not_found' }, 404);

  if (req.method === 'GET' && parts.length === 2) return json(await bookingDetail(env, ref));

  if (req.method === 'GET' && parts[2] === 'lab-order' && parts.length === 3) {
    if (!row.lab_order_key) return json({ error: 'not_found' }, 404);
    const obj = await env.UPLOADS.get(row.lab_order_key);
    if (!obj) return json({ error: 'not_found' }, 404);
    const name = (row.lab_order_name || 'lab-order').replace(/[^\w.\-]+/g, '_');
    return new Response(obj.body, {
      headers: {
        'content-type': obj.httpMetadata?.contentType || 'application/octet-stream',
        'content-disposition': `inline; filename="${ref}-${name}"`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (req.method === 'POST' && parts.length === 3 && parts[2] === 'items') return editItems(req, env, email, ctx, ref, row.id);
  if (req.method === 'POST' && parts.length === 3 && parts[2] === 'branch') return setBranch(req, env, email, ctx, ref, row.id);
  if (req.method === 'POST' && parts.length === 3 && parts[2] === 'location') return setLocation(req, env, email, ctx, ref, row.id);
  if (req.method === 'POST' && parts.length === 3 && parts[2] === 'reschedule') return reschedule(req, env, email, ctx, ref, row.id);

  if (req.method === 'POST' && parts.length === 3 && (parts[2] === 'status' || parts[2] === 'note')) {
    const body = await req.json<{ status?: string; note?: string }>().catch(() => null);
    if (!body) return json({ error: 'bad_request' }, 400);
    const now = new Date().toISOString();

    if (parts[2] === 'status') {
      const to = body.status as Status;
      if (!(STATUSES as readonly string[]).includes(to)) return json({ error: 'bad_request', detail: 'status' }, 400);
      if (to === row.status) return json(await bookingDetail(env, ref));
      await env.DB.batch([
        env.DB.prepare('UPDATE bookings SET status = ?1, updated_at = ?2 WHERE id = ?3').bind(to, now, row.id),
        env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, from_status, to_status) VALUES (?1, ?2, ?3, 'status', ?4, ?5)")
          .bind(row.id, now, email, row.status, to),
      ]);
      if (to === 'confirmed' || to === 'cancelled') ctx.waitUntil(mailCustomer(env, row.id, to));
    } else {
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : null;
      if (note === null) return json({ error: 'bad_request', detail: 'note' }, 400);
      await env.DB.batch([
        env.DB.prepare('UPDATE bookings SET staff_note = ?1, updated_at = ?2 WHERE id = ?3').bind(note || null, now, row.id),
        env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, note) VALUES (?1, ?2, ?3, 'note', ?4)")
          .bind(row.id, now, email, note),
      ]);
    }
    return json(await bookingDetail(env, ref));
  }

  return json({ error: 'not_found' }, 404);
}

const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const shortDate = (ymd: string) => { const d = new Date(ymd + 'T00:00:00Z'); return `${TH_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear() + 543).slice(2)}`; };
const RESCHEDULE_DAYS = 180;

/**
 * Moves an appointment to another date / time (and, for lab visits, another branch). Prices are unchanged.
 * The customer is emailed the new appointment; the next-day reminder follows the new date.
 */
async function reschedule(req: Request, env: Env, email: string, ctx: AdminCtx, ref: string, id: string) {
  const body = await req.json<{ visitDate?: unknown; slot?: unknown; branch?: unknown; message?: unknown; expectedUpdatedAt?: unknown }>().catch(() => null);
  const bad = (detail: string) => json({ error: 'bad_request', detail }, 400);
  if (!body) return bad('body');
  const visitDate = typeof body.visitDate === 'string' ? body.visitDate : '';
  const today = bangkokToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || Number.isNaN(Date.parse(visitDate)) || visitDate < today || visitDate > addDays(today, RESCHEDULE_DAYS)) return bad('visitDate');
  const slot = typeof body.slot === 'string' ? body.slot.trim() : '';
  // The main site books 2-hour windows; the STD page books hourly at a branch ("09:00").
  if (!(SLOTS as readonly string[]).includes(slot) && !/^([01]\d|2[0-3]):00$/.test(slot)) return bad('slot');
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';

  const b = await env.DB.prepare('SELECT mode, status, branch, visit_date, slot, updated_at FROM bookings WHERE id = ?1').bind(id)
    .first<{ mode: 'lab' | 'home'; status: Status; branch: string | null; visit_date: string; slot: string; updated_at: string | null }>();
  if (!b) return json({ error: 'not_found' }, 404);
  if (b.status === 'cancelled') return json({ error: 'booking_cancelled' }, 409);
  if ((body.expectedUpdatedAt ?? null) !== b.updated_at) return json({ error: 'conflict' }, 409);
  let branch = b.branch;
  if (b.mode === 'lab' && body.branch !== undefined && body.branch !== null) {
    if (typeof body.branch !== 'string' || !(BRANCH_IDS as readonly string[]).includes(body.branch)) return bad('branch');
    branch = body.branch;
  }
  if (visitDate === b.visit_date && slot === b.slot && branch === b.branch) return json(await bookingDetail(env, ref));

  const now = new Date().toISOString();
  const pack = (d: string, s: string, br: string | null) => [d, s, br ?? ''].join('|');
  const summary = `${shortDate(b.visit_date)} ${b.slot} → ${shortDate(visitDate)} ${slot}` + (message ? ' · แจ้งลูกค้า: ' + message : '');
  await env.DB.batch([
    env.DB.prepare('UPDATE bookings SET visit_date = ?1, slot = ?2, branch = ?3, updated_at = ?4 WHERE id = ?5').bind(visitDate, slot, branch, now, id),
    env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, from_status, to_status, note) VALUES (?1, ?2, ?3, 'reschedule', ?4, ?5, ?6)")
      .bind(id, now, email, pack(b.visit_date, b.slot, b.branch), pack(visitDate, slot, branch), summary),
  ]);
  const before = { visit_date: b.visit_date, slot: b.slot, branch: b.branch };
  ctx.waitUntil(mailCustomer(env, id, 'rescheduled', { before, message }));
  ctx.waitUntil(notifyRescheduled(env, id, email, before, message));
  return json(await bookingDetail(env, ref));
}

/** Moves a home-collection booking to another branch. The fee the customer was quoted stays as it is. */
async function setBranch(req: Request, env: Env, email: string, ctx: AdminCtx, ref: string, id: string) {
  const body = await req.json<{ branch?: unknown }>().catch(() => null);
  const to = typeof body?.branch === 'string' ? body.branch : '';
  if (!(BRANCH_IDS as readonly string[]).includes(to)) return json({ error: 'bad_request', detail: 'branch' }, 400);
  const b = await env.DB.prepare('SELECT mode, branch, status FROM bookings WHERE id = ?1')
    .bind(id).first<{ mode: 'lab' | 'home'; branch: string | null; status: Status }>();
  if (!b) return json({ error: 'not_found' }, 404);
  if (b.mode !== 'home') return json({ error: 'bad_request', detail: 'lab bookings keep the branch the customer chose' }, 400);
  if (b.status === 'cancelled') return json({ error: 'booking_cancelled' }, 409);
  if (b.branch === to) return json(await bookingDetail(env, ref));
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('UPDATE bookings SET branch = ?1, updated_at = ?2 WHERE id = ?3').bind(to, now, id),
    env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, from_status, to_status) VALUES (?1, ?2, ?3, 'branch', ?4, ?5)")
      .bind(id, now, email, b.branch, to),
  ]);
  ctx.waitUntil(notifyBranchChanged(env, id, email, b.branch));
  return json(await bookingDetail(env, ref));
}

const baht = (n: number) => '฿' + n.toLocaleString('en-US');

/**
 * Moves a home collection's pin. The distance, nearest branch and home-visit fee are re-computed exactly as
 * for a new booking; the tests keep their prices. The customer is emailed when the total changes.
 */
async function setLocation(req: Request, env: Env, email: string, ctx: AdminCtx, ref: string, id: string) {
  const body = await req.json<{ lat?: unknown; lng?: unknown; mapUrl?: unknown; address?: unknown; expectedUpdatedAt?: unknown }>().catch(() => null);
  const bad = (detail: string) => json({ error: 'bad_request', detail }, 400);
  if (!body) return bad('body');
  const lat = Number(body.lat), lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 5 || lat > 21 || lng < 97 || lng > 106) return bad('location');
  const address = typeof body.address === 'string' ? body.address.trim().slice(0, 500) : '';
  if (address.length < 3) return bad('address');
  const mapUrl = typeof body.mapUrl === 'string' && body.mapUrl.trim() ? body.mapUrl.trim().slice(0, 500) : null;
  if (mapUrl && !isMapUrl(mapUrl)) return bad('mapUrl');

  const b = await env.DB.prepare(`SELECT mode, status, branch, distance_km, people, items_subtotal, travel_fee, total, address, updated_at
      FROM bookings WHERE id = ?1`).bind(id)
    .first<{ mode: 'lab' | 'home'; status: Status; branch: string | null; distance_km: number | null; people: number; items_subtotal: number;
      travel_fee: number; total: number; address: string | null; updated_at: string | null }>();
  if (!b) return json({ error: 'not_found' }, 404);
  if (b.mode !== 'home') return bad('lab bookings have no pin');
  if (b.status === 'cancelled') return json({ error: 'booking_cancelled' }, 409);
  if ((body.expectedUpdatedAt ?? null) !== b.updated_at) return json({ error: 'conflict' }, 409);

  const d = await ctx.distance({ lat, lng }).catch(() => null);
  if (!d) return json({ error: 'distance_unavailable' }, 503);
  const hp = await loadHomePricing(env);
  if (d.km > maxKm(hp)) return json({ error: 'out_of_area', km: d.km }, 422);

  const travel = travelFee('home', d.km, b.people, hp);
  const total = b.items_subtotal + travel;
  const now = new Date().toISOString();
  const parts = [`ระยะ ${b.distance_km ?? '-'} → ${d.km} กม.`];
  if (travel !== b.travel_fee) parts.push(`ค่าบริการถึงบ้าน ${baht(b.travel_fee)} → ${baht(travel)} · ยอดรวม ${baht(b.total)} → ${baht(total)}`);
  else parts.push('ค่าบริการเท่าเดิม');
  if (address !== (b.address || '')) parts.push('ที่อยู่: ' + address);
  await env.DB.batch([
    env.DB.prepare(`UPDATE bookings SET latitude = ?1, longitude = ?2, map_url = ?3, address = ?4, distance_km = ?5, branch = ?6,
        travel_fee = ?7, total = ?8, updated_at = ?9 WHERE id = ?10`)
      .bind(lat, lng, mapUrl, address, d.km, d.branch, travel, total, now, id),
    env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, from_status, to_status, note) VALUES (?1, ?2, ?3, 'location', ?4, ?5, ?6)")
      .bind(id, now, email, b.branch, d.branch, parts.join(' · ')),
  ]);
  ctx.waitUntil(notifyLocationChanged(env, id, email, { branch: b.branch, km: b.distance_km, travel: b.travel_fee, total: b.total }));
  if (total !== b.total) ctx.waitUntil(mailCustomer(env, id, 'relocated', { price: { travel: b.travel_fee, total: b.total } }));
  return json(await bookingDetail(env, ref));
}

async function editItems(req: Request, env: Env, email: string, ctx: AdminCtx, ref: string, id: string) {
  const body = await req.json<{ persons?: unknown; expectedUpdatedAt?: unknown }>().catch(() => null);
  const bad = (detail: string) => json({ error: 'bad_request', detail }, 400);
  if (!body || !Array.isArray(body.persons)) return bad('persons');
  if (body.persons.length < 1 || body.persons.length > MAX_PERSONS) return bad('persons');
  const persons: EditItem[][] = [];
  for (const p of body.persons) {
    if (!Array.isArray(p) || p.length > MAX_ITEMS_PER_PERSON) return bad('items');
    const items: EditItem[] = [];
    for (const it of p as { kind?: unknown; name?: unknown }[]) {
      if ((it?.kind !== 'package' && it?.kind !== 'test') || typeof it.name !== 'string' || !it.name || it.name.length > 200) return bad('item');
      if (!items.some(x => x.kind === it.kind && x.name === it.name)) items.push({ kind: it.kind, name: it.name });
    }
    persons.push(items);
  }

  const b = await env.DB.prepare('SELECT status, mode, distance_km, people, total, travel_fee, updated_at FROM bookings WHERE id = ?1')
    .bind(id).first<{ status: Status; mode: 'lab' | 'home'; distance_km: number | null; people: number; total: number; travel_fee: number; updated_at: string | null }>();
  if (!b) return json({ error: 'not_found' }, 404);
  if (b.status === 'cancelled') return json({ error: 'booking_cancelled' }, 409);
  // Someone else saved this booking since the editor was opened.
  if ((body.expectedUpdatedAt ?? null) !== b.updated_at) return json({ error: 'conflict' }, 409);

  const existing = (await env.DB.prepare('SELECT person_no, kind, name, price FROM booking_items WHERE booking_id = ?1 ORDER BY person_no, id')
    .bind(id).all<StoredItem>()).results;
  const edit = priceEdit(existing, persons, priceBook(await ctx.catalog()));
  if (edit.unknown.length) return json({ error: 'unknown_items', items: edit.unknown }, 409);
  if (!edit.added.length && !edit.removed.length && persons.length === existing.reduce((m, x) => Math.max(m, x.person_no), 0)) {
    return json(await bookingDetail(env, ref));
  }

  const travel = editedTravelFee(b, persons.length, await loadHomePricing(env));
  const total = edit.subtotal + travel;
  const now = new Date().toISOString();
  const summary = describeEdit(edit, b.total, total);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM booking_items WHERE booking_id = ?1').bind(id),
    ...edit.persons.flatMap(p => p.items.map(it =>
      env.DB.prepare('INSERT INTO booking_items (booking_id, person_no, kind, name, price) VALUES (?1, ?2, ?3, ?4, ?5)')
        .bind(id, it.person_no, it.kind, it.name, it.price))),
    env.DB.prepare('UPDATE bookings SET items_subtotal = ?1, total = ?2, people = ?3, travel_fee = ?4, updated_at = ?5 WHERE id = ?6')
      .bind(edit.subtotal, total, persons.length, travel, now, id),
    env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, note) VALUES (?1, ?2, ?3, 'items', ?4)")
      .bind(id, now, email, summary),
  ]);
  ctx.waitUntil(notifyItemsChanged(env, id, email, edit, b.total));
  ctx.waitUntil(mailCustomer(env, id, 'priced'));
  return json(await bookingDetail(env, ref));
}

async function listBookings(url: URL, env: Env) {
  const p = url.searchParams;
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (sql: string, v: unknown) => { args.push(v); where.push(sql.replace('?', '?' + args.length)); };

  const status = p.get('status');
  if (status && (STATUSES as readonly string[]).includes(status)) add('status = ?', status);
  const source = p.get('source');
  if (source === 'web' || source === 'std') add('source = ?', source);
  const branch = p.get('branch');
  if (branch === 'home') where.push("mode = 'home'");
  // A branch's queue: its lab visits plus the home collections it is responsible for.
  else if (branch && (BRANCH_IDS as readonly string[]).includes(branch)) add('branch = ?', branch);
  const from = p.get('from'), to = p.get('to');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) add('visit_date >= ?', from);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) add('visit_date <= ?', to);
  const q = (p.get('q') || '').trim().slice(0, 80);
  if (q) {
    const like = '%' + q.replace(/[\\%_]/g, m => '\\' + m) + '%';
    args.push(like, like, like);
    const n = args.length;
    where.push(`(ref LIKE ?${n - 2} ESCAPE '\\' OR contact_name LIKE ?${n - 1} ESCAPE '\\' OR contact_phone LIKE ?${n} ESCAPE '\\')`);
  }
  const page = Math.max(1, Math.min(1000, Number(p.get('page')) || 1));
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const campaign = await campaignCol(env);

  // Calendar view: every booking in a visible month grid (≤ 6 weeks), no paging.
  if (p.get('calendar') === '1') {
    const days = from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 : NaN;
    if (!(days >= 0 && days <= 45)) return json({ error: 'bad_request', detail: 'calendar needs from/to within 45 days' }, 400);
    const rows = await env.DB.prepare(`SELECT ref, created_at, status, mode, branch, visit_date, slot, people, contact_name, contact_phone, total, source, referrer, ${campaign},
        (lab_order_key IS NOT NULL AND NOT EXISTS (SELECT 1 FROM booking_items i WHERE i.booking_id = bookings.id)) AS rx_pending
      FROM bookings ${w} ORDER BY visit_date ASC, slot ASC, created_at ASC LIMIT ${CALENDAR_MAX}`).bind(...args).all();
    return json({ rows: rows.results as unknown as AdminRow[], total: rows.results.length, page: 1, pageSize: CALENDAR_MAX });
  }

  const [rows, count] = await env.DB.batch([
    env.DB.prepare(`SELECT ref, created_at, status, mode, branch, visit_date, slot, people, contact_name, contact_phone, total, source, referrer, ${campaign},
        (lab_order_key IS NOT NULL AND NOT EXISTS (SELECT 1 FROM booking_items i WHERE i.booking_id = bookings.id)) AS rx_pending
      FROM bookings ${w} ORDER BY visit_date DESC, slot ASC, created_at DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`).bind(...args),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM bookings ${w}`).bind(...args),
  ]);
  const total = (count.results[0] as { n: number }).n;
  return json({ rows: rows.results as unknown as AdminRow[], total, page, pageSize: PAGE_SIZE });
}

const campaignCol = async (env: Env) => (await hasCampaign(env) ? 'campaign' : 'NULL AS campaign');

async function bookingDetail(env: Env, ref: string): Promise<AdminBooking> {
  const b = await env.DB.prepare(`SELECT id, ref, created_at, status, mode, branch, visit_date, slot, address, latitude, longitude,
      patient_type, distance_km, people, contact_name, contact_phone, contact_line, contact_email, note, lab_order_key,
      lab_order_name, items_subtotal, travel_fee, total, price_source, pdpa_consent_at, lang, staff_note, updated_at, map_url, source, referrer, ${await campaignCol(env)}
      FROM bookings WHERE ref = ?1`).bind(ref).first<Record<string, unknown>>();
  const [items, events, emails] = await env.DB.batch([
    env.DB.prepare('SELECT person_no, kind, name, price FROM booking_items WHERE booking_id = ?1 ORDER BY person_no, id').bind(b!.id),
    env.DB.prepare('SELECT at, actor, action, from_status, to_status, note FROM booking_events WHERE booking_id = ?1 ORDER BY at, id').bind(b!.id),
    env.DB.prepare('SELECT at, kind, to_addr, status, error FROM email_log WHERE booking_id = ?1 ORDER BY at, id').bind(b!.id),
  ]);
  const { id: _id, lab_order_key, ...rest } = b!;
  return {
    ...(rest as unknown as AdminBooking),
    has_lab_order: !!lab_order_key,
    items: items.results as unknown as AdminBooking['items'],
    events: events.results as unknown as AdminBooking['events'],
    emails: emails.results as unknown as AdminBooking['emails'],
  };
}

async function summary(env: Env): Promise<AdminSummary> {
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  // created_at is UTC; shift to Bangkok before taking the date.
  const bkkDate = "substr(datetime(created_at, '+7 hours'), 1, 10)";
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const campaign = await campaignCol(env);
  const [visits, created, pending, rev, byStatus, byBranch, top, refs] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n, SUM(mode = 'home') AS h FROM bookings WHERE visit_date = ?1 AND status != 'cancelled'").bind(today),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM bookings WHERE ${bkkDate} = ?1`).bind(today),
    env.DB.prepare("SELECT COUNT(*) AS n FROM bookings WHERE status = 'pending'"),
    env.DB.prepare("SELECT COALESCE(SUM(total), 0) AS s, COUNT(*) AS n FROM bookings WHERE substr(visit_date, 1, 7) = ?1 AND status != 'cancelled'").bind(month),
    env.DB.prepare('SELECT status, COUNT(*) AS n FROM bookings WHERE visit_date = ?1 GROUP BY status').bind(today),
    env.DB.prepare(`SELECT CASE WHEN mode = 'home' THEN 'home' ELSE branch END AS k, SUM(total) AS s, COUNT(*) AS n
      FROM bookings WHERE substr(visit_date, 1, 7) = ?1 AND status != 'cancelled' GROUP BY k ORDER BY s DESC`).bind(month),
    env.DB.prepare(`SELECT i.name, COUNT(*) AS n, SUM(i.price) AS s FROM booking_items i JOIN bookings b ON b.id = i.booking_id
      WHERE b.status != 'cancelled' AND b.created_at >= ?1 GROUP BY i.name ORDER BY n DESC, s DESC LIMIT 5`)
      .bind(since30),
    env.DB.prepare(`SELECT source, referrer, campaign, COUNT(*) AS n, SUM(total) AS s
      FROM (SELECT source, referrer, total, ${campaign} FROM bookings WHERE created_at >= ?1 AND status != 'cancelled')
      GROUP BY source, referrer, campaign`).bind(since30),
  ]);
  const first = <T>(r: D1Result) => r.results[0] as T;
  return {
    today,
    visitsToday: first<{ n: number }>(visits).n,
    homeVisitsToday: first<{ h: number | null }>(visits).h || 0,
    newToday: first<{ n: number }>(created).n,
    pending: first<{ n: number }>(pending).n,
    monthRevenue: first<{ s: number }>(rev).s,
    monthBookings: first<{ n: number }>(rev).n,
    statusToday: Object.fromEntries((byStatus.results as { status: string; n: number }[]).map(r => [r.status, r.n])),
    revenueByBranch: (byBranch.results as { k: string; s: number; n: number }[]).map(r => ({ key: r.k, amount: r.s, count: r.n })),
    topItems: (top.results as { name: string; n: number; s: number }[]).map(r => ({ name: r.name, count: r.n, amount: r.s })),
    referrers: countSources(refs.results as unknown as SourceRow[]),
  };
}

interface SourceRow { source: string; referrer: string | null; campaign: string | null; n: number; s: number | null }

/** One line per web page + source (all Facebook hosts together), with its campaigns; most bookings first. */
function countSources(rows: SourceRow[]): AdminSummary['referrers'] {
  const out = new Map<string, AdminSummary['referrers'][number]>();
  for (const r of rows) {
    const referrer = r.referrer && canonicalRef(r.referrer);
    const key = r.source + '|' + (referrer ?? '');
    const line = out.get(key) ?? { source: r.source, referrer, count: 0, amount: 0, campaigns: [] };
    out.set(key, line);
    line.count += r.n;
    line.amount += r.s || 0;
    if (!r.campaign) continue;
    const c = line.campaigns.find(x => x.name === r.campaign);
    if (c) { c.count += r.n; c.amount += r.s || 0; } else line.campaigns.push({ name: r.campaign, count: r.n, amount: r.s || 0 });
  }
  const most = (a: { count: number; amount: number }, b: { count: number; amount: number }) => b.count - a.count || b.amount - a.amount;
  for (const line of out.values()) line.campaigns.sort(most);
  return [...out.values()].sort(most);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
  });
}
