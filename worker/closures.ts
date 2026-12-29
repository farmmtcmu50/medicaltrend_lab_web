// Company holidays / closures (shared/closures.ts).
//   GET  /api/closures          public: closures that have not ended yet (booking pages hide those days)
//   GET  /api/admin/closures    every closure + who changed them last
//   POST /api/admin/closures    {"items": Closure[]} replaces the list
// Stored in app_settings ('closures'). Closures that ended more than 90 days ago are dropped on save.
import { validateClosures, type Closure } from '../shared/closures';
import { addDays, bangkokToday, json } from './util';

interface Env { DB: D1Database }
const KEY = 'closures';

export interface ClosuresSetting { items: Closure[]; updatedAt: string | null; updatedBy: string | null }

export async function loadClosuresSetting(env: Env): Promise<ClosuresSetting> {
  const row = await env.DB.prepare('SELECT value, updated_at FROM app_settings WHERE key = ?1').bind(KEY)
    .first<{ value: string; updated_at: string }>().catch(() => null);
  if (row) {
    try {
      const v = JSON.parse(row.value) as { items?: unknown; by?: string };
      const ok = validateClosures(v.items);
      if (ok.ok) return { items: ok.items, updatedAt: row.updated_at, updatedBy: v.by ?? null };
    } catch { /* treat as none */ }
    console.error('closures setting is invalid; ignored');
  }
  return { items: [], updatedAt: null, updatedBy: null };
}

export const loadClosures = async (env: Env) => (await loadClosuresSetting(env)).items;

export async function closuresResponse(env: Env) {
  const today = bangkokToday();
  const items = (await loadClosures(env)).filter(c => c.to >= today);
  return json(items, 200, { 'cache-control': 'public, max-age=60' });
}

export async function handleClosuresAdmin(req: Request, env: Env, email: string): Promise<Response> {
  if (req.method === 'GET') return json(await loadClosuresSetting(env));
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const body = await req.json<{ items?: unknown }>().catch(() => null);
  if (!body) return json({ error: 'bad_request' }, 400);
  const v = validateClosures(body.items);
  if (!v.ok) return json({ error: v.error }, 400);
  const keepFrom = addDays(bangkokToday(), -90);
  const items = v.items.filter(c => c.to >= keepFrom);
  await env.DB.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3) ' +
    'ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  ).bind(KEY, JSON.stringify({ items, by: email }), new Date().toISOString()).run();
  return json(await loadClosuresSetting(env));
}
