// HIV / STD section settings (main page STEP 2 and the prices the /std page charges).
//   GET  /api/admin/std     current settings + who changed them last (+ sheet prices for linked codes)
//   POST /api/admin/std     {"config": StdConfig} or {"reset": true}
// Stored in app_settings ('std_config'); the catalog cache is purged on save so the page updates within seconds.
import { DEFAULT_STD_CONFIG, validateStdConfig, type StdConfig } from '../shared/stdConfig';
import { json } from './util';

interface Env { DB: D1Database }
const KEY = 'std_config';
export const CATALOG_KEY = 'https://catalog.internal/v3';

export interface StdSetting { config: StdConfig; isDefault: boolean; updatedAt: string | null; updatedBy: string | null }

export async function loadStdSetting(env: Env): Promise<StdSetting> {
  const row = await env.DB.prepare('SELECT value, updated_at FROM app_settings WHERE key = ?1').bind(KEY)
    .first<{ value: string; updated_at: string }>().catch(() => null);
  if (row) {
    try {
      const v = JSON.parse(row.value) as { config?: unknown; by?: string };
      const ok = validateStdConfig(v.config);
      if (ok.ok) return { config: ok.config, isDefault: false, updatedAt: row.updated_at, updatedBy: v.by ?? null };
    } catch { /* fall back to defaults */ }
    console.error('std_config setting is invalid; using defaults');
  }
  return { config: DEFAULT_STD_CONFIG, isDefault: true, updatedAt: null, updatedBy: null };
}

export const loadStdConfig = async (env: Env) => (await loadStdSetting(env)).config;

export async function handleStdAdmin(req: Request, env: Env, email: string, waitUntil: (p: Promise<unknown>) => void): Promise<Response> {
  if (req.method === 'GET') return json(await loadStdSetting(env));
  if (req.method !== 'POST') return json({ error: 'not_found' }, 404);
  const body = await req.json<{ config?: unknown; reset?: unknown }>().catch(() => null);
  if (!body) return json({ error: 'bad_request' }, 400);
  if (body.reset === true) {
    await env.DB.prepare('DELETE FROM app_settings WHERE key = ?1').bind(KEY).run();
  } else {
    const v = validateStdConfig(body.config);
    if (!v.ok) return json({ error: v.error }, 400);
    await env.DB.prepare(
      'INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3) ' +
      'ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    ).bind(KEY, JSON.stringify({ config: v.config, by: email }), new Date().toISOString()).run();
  }
  waitUntil(caches.default.delete(new Request(CATALOG_KEY)).catch(() => false));
  return json(await loadStdSetting(env));
}
