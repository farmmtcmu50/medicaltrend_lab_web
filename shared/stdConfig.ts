// HIV / STD section of the main page (STEP 2), set in the Booking Console → HIV / STD.
// Packages (texts in Thai and English, price or Master Price List code, badge, on/off, what each one
// already contains) and the STI PCR prices by number of pathogens (tiers of 3 / 7 / 11 / 14).
// Stored in app_settings ('std_config'); DEFAULT_STD_CONFIG is what the page showed before it was configurable.
// The /std landing page keeps its own texts but charges these prices (built-in packages p0, p2, p3, p4).
import { TIER_CAPS, tierPrice } from './std';

export interface StdText { sub: string; tat: string; items: string[]; sample: string }
export interface StdPackage {
  /** Stable id. Built-in packages keep p0 / p2 / p3 / p4 (the /std page books them by id). */
  id: string;
  /** Short English name; the booked item is "STD " + name. */
  name: string;
  active: boolean;
  featured: boolean;
  /** Master Price List code (e.g. PAC-30): the price follows the sheet when the code is found. */
  code: string | null;
  price: number;
  /** Ids of the other packages this one already contains (they cannot be booked together). */
  includes: string[];
  /** Contains the full STI PCR 14 panel, so no STI tier can be added on top. */
  includesSti: boolean;
  th: StdText;
  en: StdText;
}
export interface StdConfig {
  packages: StdPackage[];
  sti: { prices: number[]; th: { desc: string }; en: { desc: string } };
}

export const BUILTIN_STD_IDS = ['p0', 'p2', 'p3', 'p4'];
export const STD_ITEM_PREFIX = 'STD ';

export const DEFAULT_STD_CONFIG: StdConfig = {
  packages: [
    { id: 'p0', name: 'Basic', active: true, featured: false, code: null, price: 880, includes: [], includesSti: false,
      th: { sub: 'คัดกรองจากเลือด 6 รายการ', tat: 'รู้ผลใน 1 ชั่วโมง', sample: 'ตัวอย่าง: เลือด',
        items: ['HIV Ag/Ab', 'HBsAg (ไวรัสตับอักเสบบี)', 'HBsAb (ภูมิคุ้มกันไวรัสตับอักเสบบี)', 'Anti-HCV (ไวรัสตับอักเสบซี)', 'VDRL/RPR (ซิฟิลิส)', 'Anti-TP (ซิฟิลิส)'] },
      en: { sub: '6 blood screening tests', tat: 'Results in 1 hour', sample: 'Sample: blood',
        items: ['HIV Ag/Ab', 'HBsAg (Hepatitis B)', 'HBsAb (Hepatitis B immunity)', 'Anti-HCV (Hepatitis C)', 'VDRL/RPR (Syphilis)', 'Anti-TP (Syphilis)'] } },
    { id: 'p2', name: 'Complete', active: true, featured: true, code: null, price: 2690, includes: ['p0'], includesSti: true,
      th: { sub: 'Basic + STI PCR 14', tat: 'รู้ผลใน 3 วัน', sample: 'ตัวอย่าง: เลือด + ปัสสาวะหรือ swab', items: ['คัดกรองจากเลือด 6 รายการ', 'PCR 14 เชื้อ'] },
      en: { sub: 'Basic + STI PCR 14', tat: 'Results in 3 days', sample: 'Sample: blood + urine or swab', items: ['6 blood screening tests', 'PCR for 14 pathogens'] } },
    { id: 'p3', name: 'Complete + HPV', active: true, featured: false, code: null, price: 3290, includes: ['p0', 'p2'], includesSti: true,
      th: { sub: 'Complete + HPV DNA', tat: 'รู้ผลใน 4 วัน', sample: 'ตัวอย่าง: เลือด + ปัสสาวะหรือ swab', items: ['ทุกรายการในแพ็กเกจ Complete', 'HPV DNA 15 สายพันธุ์'] },
      en: { sub: 'Complete + HPV DNA', tat: 'Results in 4 days', sample: 'Sample: blood + urine or swab', items: ['Everything in Complete', 'HPV DNA, 15 genotypes'] } },
    { id: 'p4', name: 'Early Detection', active: true, featured: false, code: null, price: 6590, includes: ['p0', 'p2', 'p3'], includesSti: true,
      th: { sub: 'ครบที่สุดในกลุ่ม พร้อม HIV RNA PCR', tat: 'รู้ผลใน 4 วัน', sample: 'ตัวอย่าง: เลือด + ปัสสาวะหรือ swab', items: ['ทุกรายการในแพ็กเกจ Complete + HPV', 'HIV RNA PCR', 'HSV IgG / IgM (เริม)'] },
      en: { sub: 'Our most complete panel, with HIV RNA PCR', tat: 'Results in 4 days', sample: 'Sample: blood + urine or swab', items: ['Everything in Complete + HPV', 'HIV RNA PCR', 'HSV IgG / IgM (Herpes)'] } },
  ],
  sti: {
    prices: [1200, 1600, 1800, 2100],
    th: { desc: 'Realtime PCR จากตัวอย่างครั้งเดียว · รู้ผลใน 3 วัน · เลือกเชื้อที่ต้องการ ราคาคิดตามจำนวนเชื้อ' },
    en: { desc: 'Realtime PCR from one sample · results in 3 days · pick the pathogens, priced by how many' },
  },
};

export const stdOf = (cat: { std?: StdConfig } | null | undefined): StdConfig => cat?.std ?? DEFAULT_STD_CONFIG;
export const stdItemName = (p: { name: string }) => STD_ITEM_PREFIX + p.name;

/** STI PCR price for n pathogens (0 for none). */
export const stdTierPrice = (std: StdConfig, n: number) => tierPrice(n, std.sti.prices);

/** Prices the /std landing page charges, by its package keys (p1 = the full STI PCR 14 panel). */
export function stdLandingPrices(std: StdConfig): Record<string, number> {
  const out: Record<string, number> = { p1: std.sti.prices[TIER_CAPS.length - 1] };
  for (const id of BUILTIN_STD_IDS) {
    const p = std.packages.find(x => x.id === id) ?? DEFAULT_STD_CONFIG.packages.find(x => x.id === id)!;
    out[id] = p.price;
  }
  return out;
}

// ---------- validation (Console save; also applied to what is read back from the database) ----------

const MAX_PACKAGES = 12;
const cleanStr = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isPrice = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000;

function cleanText(v: unknown): StdText {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const items = Array.isArray(o.items) ? o.items.map(x => cleanStr(x, 120)).filter(Boolean).slice(0, 12) : [];
  return { sub: cleanStr(o.sub, 160), tat: cleanStr(o.tat, 60), sample: cleanStr(o.sample, 160), items };
}

export type StdCheck = { ok: true; config: StdConfig } | { ok: false; error: string };

export function validateStdConfig(input: unknown): StdCheck {
  const o = (input && typeof input === 'object' ? input : null) as { packages?: unknown; sti?: unknown } | null;
  if (!o || !Array.isArray(o.packages)) return { ok: false, error: 'packages' };
  if (o.packages.length > MAX_PACKAGES) return { ok: false, error: 'too_many' };
  const packages: StdPackage[] = [];
  for (const raw of o.packages) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const id = cleanStr(r.id, 24);
    const name = cleanStr(r.name, 60);
    if (!/^[a-z0-9_-]{1,24}$/i.test(id)) return { ok: false, error: 'id' };
    if (!name) return { ok: false, error: 'name' };
    if (/^STI PCR \d+ เชื้อ$/.test(name)) return { ok: false, error: 'name_reserved' };
    const code = cleanStr(r.code, 24).toUpperCase() || null;
    if (!isPrice(r.price)) return { ok: false, error: 'price' };
    if (!code && r.price <= 0) return { ok: false, error: 'price' };
    packages.push({
      id, name, code, price: r.price,
      active: r.active !== false, featured: r.featured === true, includesSti: r.includesSti === true,
      includes: Array.isArray(r.includes) ? [...new Set(r.includes.filter((x): x is string => typeof x === 'string'))] : [],
      th: cleanText(r.th), en: cleanText(r.en),
    });
  }
  const ids = packages.map(p => p.id);
  if (new Set(ids).size !== ids.length) return { ok: false, error: 'id' };
  const names = packages.map(p => p.name.toLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, error: 'name_duplicate' };
  if (BUILTIN_STD_IDS.some(id => !ids.includes(id))) return { ok: false, error: 'builtin_missing' };
  for (const p of packages) {
    p.includes = p.includes.filter(x => ids.includes(x) && x !== p.id);
    // Two packages cannot contain each other.
    if (p.includes.some(x => packages.find(q => q.id === x)!.includes.includes(p.id))) return { ok: false, error: 'includes_loop' };
  }
  const s = (o.sti && typeof o.sti === 'object' ? o.sti : {}) as { prices?: unknown; th?: { desc?: unknown }; en?: { desc?: unknown } };
  const prices = Array.isArray(s.prices) ? s.prices : [];
  if (prices.length !== TIER_CAPS.length || !prices.every(p => isPrice(p) && p > 0)) return { ok: false, error: 'sti_prices' };
  return { ok: true, config: { packages, sti: { prices: prices as number[], th: { desc: cleanStr(s.th?.desc, 200) }, en: { desc: cleanStr(s.en?.desc, 200) } } } };
}
