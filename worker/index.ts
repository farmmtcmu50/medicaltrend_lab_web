// Cloudflare Worker for lab.medicaltrend.stream
//   GET  /api/catalog   retail price list (Google Sheet -> edge cache -> D1 copy -> bundled snapshot)
//   POST /api/slip      customer appointment slip by booking ref + phone (worker/slip.ts)
//   GET  /api/pricing   home-collection fee rules set in the Booking Console (worker/pricing.ts)
//   GET  /api/closures  company holidays / closures set in the Booking Console (worker/closures.ts)
//   POST /api/bookings  multipart booking + optional doctor's lab order -> R2 + D1
//   POST /api/maps/resolve  expand a Google Maps share link to coordinates
//   GET  /api/posters/:file  poster images for the popular cards (R2), managed in the Booking Console (worker/popular.ts)
//   GET  /api/distance?lat=&lng=  nearest branch + road distance for the home-collection fee (worker/geo.ts)
//   POST /api/std/bookings  booking from the STD testing page (/std), see worker/std.ts
//   cron (daily 11:00 UTC = 18:00 Bangkok): email reminders for tomorrow's visits (worker/mail.ts)
//   GET  /, /checkup, /en/health-check, /std, /slip, /booking-success, /corporate  customer pages (/checkup = Google Ads landing page) with the Google tag set in Settings (worker/analytics.ts)
//   POST /api/line/webhook  LINE OA events; new bookings are pushed to the staff LINE group (see worker/line.ts)
//   /admin, /api/admin/* back office, behind Cloudflare Access (see worker/access.ts, worker/admin.ts)
// Every other path is served straight from static assets (see wrangler.jsonc).
import {
  BRANCH_IDS, PATIENT_TYPES, PRICING, SHEET_ID, maxKm, stdSelectionError, type BranchId, SHEET_TAB,
  buildCatalog, parseSheet, priceSelection, snapshotCatalog, travelFee,
  type Catalog, type PersonSelection, type Test,
} from '../shared/catalog';
import { isMapUrl } from '../shared/maps';
import { cleanCampaign, cleanRef } from '../shared/ref';
import { normalizePhone } from '../shared/phone';

import { authenticateAdmin, type AccessEnv } from './access';
import { handleAdmin } from './admin';
import { distanceFrom, distanceResponse, expandMapLink } from './geo';
import { mailCustomer, sendReminders, type MailEnv } from './mail';
import { handleLineWebhook, notifyBooking, type LineEnv } from './line';
import { loadPackageConfig } from './packages';
import { loadPopular, servePoster } from './popular';
import { loadHomePricing, pricingResponse } from './pricing';
import { bookingHours } from '../shared/std';
import { slipResponse } from './slip';
import { isTaggedPage, taggedPage } from './analytics';
import { createStdBooking } from './std';
import { CATALOG_KEY, loadStdConfig } from './stdAdmin';
import { loadAdsSetting } from './adsFilter';
import { closuresResponse, loadClosures } from './closures';
import { closureFor } from '../shared/closures';
import { campaignStmts } from './campaign';
import { filterCatalogForAds } from '../shared/adsFilter';
import { addDays, bangkokToday, bookingRef, json } from './util';

export interface Env extends AccessEnv, LineEnv, MailEnv {
  DB: D1Database;
  UPLOADS: R2Bucket;
  ASSETS: Fetcher;
}

const CATALOG_TTL_S = 60;              // sheet edits show up within a minute
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const UPLOAD_TYPES: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic',
};

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/api/catalog' && req.method === 'GET') return await catalogResponse(env, ctx, url.searchParams.get('ads') === '1');
      if (url.pathname === '/api/pricing' && req.method === 'GET') return await pricingResponse(env);
      if (url.pathname === '/api/closures' && req.method === 'GET') return await closuresResponse(env);
      if (url.pathname === '/api/bookings' && req.method === 'POST') return await createBooking(req, env, ctx);
      if (url.pathname === '/api/maps/resolve' && req.method === 'POST') return await resolveMapLink(req);
      if (url.pathname === '/api/std/bookings' && req.method === 'POST') return await createStdBooking(req, env, ctx, () => loadCatalog(env, ctx));
      if (url.pathname.startsWith('/api/posters/') && req.method === 'GET') return await servePoster(url.pathname.slice('/api/posters/'.length), env);
      if (url.pathname === '/api/distance' && req.method === 'GET') return await distanceResponse(url, env, ctx);
      if (url.pathname === '/api/slip' && req.method === 'POST') return await slipResponse(req, env);
      if (isTaggedPage(url.pathname) && (req.method === 'GET' || req.method === 'HEAD')) return await taggedPage(req, env);
      if (url.pathname === '/api/line/webhook' && req.method === 'POST') return await handleLineWebhook(req, env);
      if (url.pathname.startsWith('/api/admin') || isAdminPage(url.pathname)) {
        const auth = await authenticateAdmin(req, env);
        if (!auth.ok) {
          if (!isAdminPage(url.pathname)) return json({ error: auth.reason }, auth.status);
          const msg = auth.detectedAud
            ? 'ล็อกอินผ่าน Cloudflare Access สำเร็จ แต่ยังไม่ได้ใส่ AUD Tag ใน wrangler.jsonc\n\n' +
              'AUD Tag ของแอปนี้คือ:\n\n' + auth.detectedAud + '\n\n' +
              'คัดลอกค่านี้ไปใส่ที่ "ACCESS_AUD" ใน wrangler.jsonc แล้วรัน npm run deploy อีกครั้ง'
            : 'ไม่มีสิทธิ์เข้าหน้านี้ (' + auth.reason + ')';
          return new Response(msg, { status: auth.status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
        }
        if (url.pathname.startsWith('/api/admin')) {
          return await handleAdmin(req, env, auth.email, {
            waitUntil: p => ctx.waitUntil(p), catalog: () => loadCatalog(env, ctx), distance: at => distanceFrom(env, ctx, at),
          });
        }
        const page = await env.ASSETS.fetch(new Request(new URL('/admin', url), req));
        const res = new Response(page.body, page);
        res.headers.set('cache-control', 'private, no-store');
        res.headers.set('x-robots-tag', 'noindex');
        return res;
      }
      if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
      return env.ASSETS.fetch(req);
    } catch (err) {
      console.error('unhandled', err);
      return json({ error: 'server_error' }, 500);
    }
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(sendReminders(env));
  },
} satisfies ExportedHandler<Env>;

const isAdminPage = (path: string) => path === '/admin' || path.startsWith('/admin/') || path === '/admin.html';

// ---------------------------------------------------------------- catalog

async function loadCatalog(env: Env, ctx: ExecutionContext): Promise<Catalog> {
  const cache = caches.default;
  const key = new Request(CATALOG_KEY);
  const hit = await cache.match(key);
  if (hit) return hit.json();

  const popular = (await loadPopular(env)) ?? undefined;
  const pkgConfig = await loadPackageConfig(env);
  const stdConfig = await loadStdConfig(env);
  let cat: Catalog;
  try {
    const res = await fetch(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}`,
      { redirect: 'follow' },
    );
    if (!res.ok) throw new Error('sheet http ' + res.status);
    const rows = parseSheet(await res.text());
    const now = new Date().toISOString();
    cat = buildCatalog(rows, 'live', now, popular, pkgConfig, stdConfig);
    ctx.waitUntil(env.DB.prepare(
      'INSERT INTO catalog_cache (id, rows_json, synced_at) VALUES (1, ?1, ?2) ' +
      'ON CONFLICT (id) DO UPDATE SET rows_json = excluded.rows_json, synced_at = excluded.synced_at',
    ).bind(JSON.stringify(rows), now).run().catch(e => console.error('catalog_cache write', e)));
  } catch (err) {
    console.warn('sheet unavailable, falling back', err);
    const row = await env.DB.prepare('SELECT rows_json, synced_at FROM catalog_cache WHERE id = 1')
      .first<{ rows_json: string; synced_at: string }>().catch(() => null);
    cat = row ? buildCatalog(JSON.parse(row.rows_json) as Test[], 'cache', row.synced_at, popular, pkgConfig, stdConfig) : snapshotCatalog(popular, pkgConfig, stdConfig);
  }

  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(cat), {
    headers: { 'content-type': 'application/json', 'cache-control': `max-age=${cat.source === 'live' ? CATALOG_TTL_S : 15}` },
  })));
  return cat;
}

async function catalogResponse(env: Env, ctx: ExecutionContext, ads: boolean) {
  // ?ads=1: the Google Ads landing page (/checkup) gets the catalog without the items its filter hides.
  const cat = ads ? filterCatalogForAds(await loadCatalog(env, ctx), (await loadAdsSetting(env)).filter) : await loadCatalog(env, ctx);
  return json(cat, 200, { 'cache-control': `public, max-age=${CATALOG_TTL_S}` });
}

// ---------------------------------------------------------------- bookings

interface BookingPayload {
  mode: 'lab' | 'home';
  branch?: string;
  visitDate: string;
  slot: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  mapUrl?: string | null;
  ref?: string;
  campaign?: string | null;
  patientType?: string;
  distanceKm?: number;
  persons: PersonSelection[];
  contact: { name: string; phone: string; line?: string; email?: string; note?: string };
  pdpaConsent: boolean;
  expectedTotal: number;
  lang?: string;
}

class BadRequest extends Error {}
const need = (ok: unknown, msg: string) => { if (!ok) throw new BadRequest(msg); };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function createBooking(req: Request, env: Env, ctx: ExecutionContext) {
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: 'bad_request', detail: 'multipart form expected' }, 400); }

  let p: BookingPayload;
  try { p = JSON.parse(String(form.get('payload') || '')); } catch { return json({ error: 'bad_request', detail: 'payload' }, 400); }

  const file = form.get('labOrder');
  const upload = file instanceof File && file.size > 0 ? file : null;

  const hp = await loadHomePricing(env);
  let v: ReturnType<typeof validate>;
  try {
    v = validate(p, upload, maxKm(hp));
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: 'bad_request', detail: e.message }, 400);
    throw e;
  }

  // A known location decides the distance (nearest branch, road km), not the slider.
  if (p.mode === 'home' && v.lat != null && v.lng != null) {
    const d = await distanceFrom(env, ctx, { lat: v.lat, lng: v.lng }).catch(() => null);
    if (d) {
      if (d.km > maxKm(hp)) return json({ error: 'out_of_area', km: d.km }, 422);
      v.distanceKm = d.km;
      v.branch = d.branch;
    }
  }

  // Company holiday for this branch (or for home collection) on that date.
  const closed = closureFor(await loadClosures(env), p.mode, p.mode === 'home' ? null : p.branch ?? null, p.visitDate);
  if (closed) return json({ error: 'date_closed', th: closed.th, en: closed.en }, 409);

  const cat = await loadCatalog(env, ctx);
  // STD rules (overlapping packages, STI pathogens) follow the packages set in the Console.
  for (const person of p.persons) {
    const stdError = stdSelectionError(person.packages, person.pathogens, cat.std);
    if (stdError) return json({ error: 'bad_request', detail: stdError }, 400);
  }
  const { priced, unknown, subtotal } = priceSelection(cat, p.persons);
  if (unknown.length) return json({ error: 'catalog_changed', unknown }, 409);
  const travel = travelFee(p.mode, v.distanceKm ?? 0, p.persons.length, hp);
  const total = subtotal + travel;
  if (total !== Math.round(Number(p.expectedTotal))) return json({ error: 'price_changed', total }, 409);

  const id = crypto.randomUUID();
  const now = new Date();
  const ref = bookingRef(now);

  let labOrderKey: string | null = null;
  if (upload) {
    const ext = UPLOAD_TYPES[upload.type];
    labOrderKey = `lab-orders/${now.toISOString().slice(0, 7)}/${id}.${ext}`;
    await env.UPLOADS.put(labOrderKey, upload.stream(), {
      httpMetadata: { contentType: upload.type },
      customMetadata: { bookingRef: ref, originalName: upload.name.slice(0, 200) },
    });
  }

  const stmts = [
    env.DB.prepare(`INSERT INTO bookings (
        id, ref, created_at, mode, branch, visit_date, slot, address, latitude, longitude, patient_type,
        distance_km, people, contact_name, contact_phone, contact_line, contact_email, note,
        lab_order_key, lab_order_name, items_subtotal, travel_fee, total, price_source, pdpa_consent_at, lang, map_url, referrer
      ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,?27,?28)`)
      .bind(
        id, ref, now.toISOString(), p.mode, v.branch, p.visitDate, p.slot, v.address, v.lat, v.lng, v.patientType,
        v.distanceKm, p.persons.length, v.name, v.phone, v.line, v.email, v.note,
        labOrderKey, upload ? upload.name.slice(0, 200) : null, subtotal, travel, total, cat.source,
        now.toISOString(), p.lang === 'en' ? 'en' : 'th', v.mapUrl, cleanRef(p.ref),
      ),
    ...priced.flatMap((person, i) => person.items.map(it =>
      env.DB.prepare('INSERT INTO booking_items (booking_id, person_no, kind, name, price) VALUES (?1,?2,?3,?4,?5)')
        .bind(id, i + 1, it.kind, it.name, it.price))),
    env.DB.prepare("INSERT INTO booking_events (booking_id, at, actor, action, to_status) VALUES (?1, ?2, 'customer', 'created', 'pending')")
      .bind(id, now.toISOString()),
    ...await campaignStmts(env, id, cleanCampaign(p.campaign)),
  ];

  try {
    await env.DB.batch(stmts);
  } catch (err) {
    if (labOrderKey) ctx.waitUntil(env.UPLOADS.delete(labOrderKey));
    throw err;
  }

  ctx.waitUntil(notifyBooking(env, id));
  ctx.waitUntil(mailCustomer(env, id, 'booked'));
  return json({ ok: true, ref, total, travelFee: travel, subtotal }, 201);
}

function validate(p: BookingPayload, upload: File | null, areaKm: number) {
  need(p && typeof p === 'object', 'payload');
  need(p.mode === 'lab' || p.mode === 'home', 'mode');
  need(/^\d{4}-\d{2}-\d{2}$/.test(p.visitDate || ''), 'visitDate');
  const today = bangkokToday();
  const last = addDays(today, 90);
  need(p.visitDate >= today && p.visitDate <= last, 'visitDate out of range');
  // Hourly start times: a branch's opening hours, or the home-collection hours; none in the past today.
  const hours = bookingHours(p.mode === 'home' ? 'home' : 'lab', p.mode === 'home' ? null : (p.branch as BranchId), p.visitDate);
  need(hours.includes(p.slot), 'slot');
  need(p.visitDate !== today || +p.slot.slice(0, 2) > new Date(Date.now() + 7 * 3600_000).getUTCHours(), 'slot');

  need(Array.isArray(p.persons) && p.persons.length >= 1 && p.persons.length <= PRICING.maxPeople, 'persons');
  for (const person of p.persons) {
    need(person && Array.isArray(person.packages) && Array.isArray(person.tests), 'persons');
    // With a doctor's lab order the customer may skip choosing tests; staff price it from the order.
    need(upload || person.packages.length + person.tests.length > 0, 'every person needs at least one item');
    need(person.packages.length + person.tests.length <= 60, 'too many items');
    need([...person.packages, ...person.tests].every(x => typeof x === 'string' && x.length <= 200), 'item');
    need(person.pathogens === undefined || (Array.isArray(person.pathogens) && person.pathogens.every(x => typeof x === 'string')), 'pathogens');
  }

  const c = p.contact || ({} as BookingPayload['contact']);
  const name = str(c.name, 120);
  const phone = normalizePhone(str(c.phone, 30)) ?? '';
  const email = str(c.email, 160);
  need(name.length >= 2, 'contact.name');
  need(!!phone, 'contact.phone');
  need(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'contact.email');
  need(p.pdpaConsent === true, 'pdpaConsent');

  let branch: string | null = null, address: string | null = null, patientType: string | null = null;
  let distanceKm: number | null = null, lat: number | null = null, lng: number | null = null, mapUrl: string | null = null;
  if (p.mode === 'lab') {
    need((BRANCH_IDS as readonly string[]).includes(p.branch || ''), 'branch');
    branch = p.branch!;
  } else {
    address = str(p.address, 500);
    need(address.length >= 5, 'address');
    need((PATIENT_TYPES as readonly string[]).includes(p.patientType || ''), 'patientType');
    patientType = p.patientType!;
    distanceKm = Math.round(Number(p.distanceKm));
    need(distanceKm >= PRICING.minKm && distanceKm <= areaKm, 'distanceKm');
    if (typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) {
      lat = p.lat; lng = p.lng;
    }
    const link = str(p.mapUrl, 500);
    if (link && /^https:\/\//.test(link) && isMapUrl(link)) mapUrl = link;
  }

  if (upload) {
    need(upload.size <= MAX_UPLOAD_BYTES, 'labOrder too large');
    need(UPLOAD_TYPES[upload.type], 'labOrder type');
  }

  return {
    name, phone, email: email || null,
    line: str(c.line, 80) || null, note: str(c.note, 1000) || null,
    branch, address, patientType, distanceKm, lat, lng, mapUrl,
  };
}

// ---------------------------------------------------------------- maps

/** Expands a Google Maps share link. Every hop must stay on a Google Maps host (no open proxy). */
async function resolveMapLink(req: Request) {
  const body = await req.json<{ url?: string }>().catch(() => null);
  const url = typeof body?.url === 'string' ? body.url.trim().slice(0, 600) : '';
  if (!url || !isMapUrl(url)) return json({ error: 'not_a_map_link' }, 400);
  const r = await expandMapLink(url).catch(() => null);
  if (!r) return json({ error: 'fetch_failed' }, 502);
  if (r.point) return json({ ok: true, ...r.point, url: r.url }, 200, { 'cache-control': 'public, max-age=86400' });
  return json({ error: 'no_coordinates', url: r.url }, 422);
}
