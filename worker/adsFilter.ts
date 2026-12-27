// Settings for the Google Ads landing page (/checkup), see shared/adsFilter.ts.
//   GET  /api/admin/settings/ads   current filter + who changed it last
//   POST /api/admin/settings/ads   {"filter": AdsFilter} or {"reset": true}
// Stored in app_settings ('ads_filter').
import { cleanAdsFilter, DEFAULT_ADS_FILTER, type AdsFilter } from '../shared/adsFilter';
import { json } from './util';

interface Env { DB: D1Database }
const KEY = 'ads_filter';

export interface AdsSetting { filter: AdsFilter; isDefault: boolean; updatedAt: string | null; updatedBy: string | null }

export async function loadAdsSetting(env: Env): Promise<AdsSetting> {
  const row = await env.DB.prepare('SELECT value, updated_at FROM app_settings WHERE key = ?1').bind(KEY)
    .first<{ value: string; updated_at: string }>().catch(() => null);
  if (row) {
    try {
      const v = JSON.parse(row.value) as { filter?: unknown; by?: string };
      return { filter: cleanAdsFilter(v.filter), isDefault: false, updatedAt: row.updated_at, updatedBy: v.by ?? null };
    } catch { console.error('ads_filter setting is invalid; using defaults'); }
  }
  return { filter: DEFAULT_ADS_FILTER, isDefault: true, updatedAt: null, updatedBy: null };
}

export async function handleAdsAdmin(req: Request, env: Env, email: string): Promise<Response> {
  if (req.method === 'GET') return json(await loadAdsSetting(env));
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const body = await req.json<{ filter?: unknown; reset?: unknown }>().catch(() => null);
  if (!body) return json({ error: 'bad_request' }, 400);
  if (body.reset === true) await env.DB.prepare('DELETE FROM app_settings WHERE key = ?1').bind(KEY).run();
  else await env.DB.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3) ' +
    'ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  ).bind(KEY, JSON.stringify({ filter: cleanAdsFilter(body.filter), by: email }), new Date().toISOString()).run();
  return json(await loadAdsSetting(env));
}
