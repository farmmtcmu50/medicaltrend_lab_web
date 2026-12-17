// Catalog + pricing rules shared by the browser app and the Worker.
// The Worker recomputes every booking total with these same functions, so the
// price a customer sees and the price stored in D1 can never drift apart.
import { STD_PATHOGENS, TIER_CAPS } from './std';
import { DEFAULT_STD_CONFIG, stdItemName, stdOf, type StdConfig } from './stdConfig';
import snapshot from './catalog-snapshot.json';

export const SHEET_ID = '1YNt4ugp0EVdl7g4yXsMWGYwW-kyl-adVhFT6YaYcMs0';
export const SHEET_TAB = 'Master Capital';

/** One row of the price list (retail price only — cost columns never leave the Worker). */
/** `id` is the sheet's รหัสการตรวจ, e.g. "CHEM-01" or "PAC-03" (rows cached before it was read have none). */
export interface Test { id?: string; c: string; n: string; th: string; p: number; w: string }
export interface Pkg { id?: string; name: string; detail: string; price: number; nameEn?: string; detailEn?: string; /** '' or missing = built-in poster by name. */ poster?: string }

/** A STEP 3 package as set in the Booking Console (package_items). */
export interface PackageConfig { code: string | null; name: string; nameEn: string; detail: string; detailEn: string; price: number | null; poster: string }
export interface Catalog {
  tests: Test[];
  packages: Pkg[];
  /** Every PAC-xx row of the sheet, shown or not: for code look-ups in the Console. */
  pacs?: Pkg[];
  /** STEP 2 "popular" cards, managed in the Booking Console (D1 popular_items); POPULAR is the fallback. */
  popular: Popular[];
  source: 'live' | 'cache' | 'snapshot';
  syncedAt: string | null;
  /** HIV / STD section set in the Booking Console (prices resolved from sheet codes). Missing = defaults. */
  std?: StdConfig;
}

export const PRICING = {
  minKm: 1,
  maxPeople: 8,
};

/** Home-collection fee rules, set in the Booking Console (Settings) and stored in app_settings. */
export interface HomePricing {
  /** Fee per visit by distance from the nearest branch (whole km, rounded up), ascending upToKm. The last tier ends the service area. */
  tiers: { upToKm: number; fee: number }[];
  /** People covered by the visit fee. */
  includedPeople: number;
  /** Fee for each person beyond includedPeople. */
  extraPersonFee: number;
}

export const DEFAULT_HOME_PRICING: HomePricing = {
  tiers: [
    { upToKm: 3, fee: 250 },
    { upToKm: 6, fee: 300 },
    { upToKm: 10, fee: 350 },
    { upToKm: 15, fee: 400 },
    { upToKm: 20, fee: 450 },
    { upToKm: 40, fee: 600 },
  ],
  includedPeople: 5,
  extraPersonFee: 50,
};

/** Service area limit: the end of the last tier. */
export const maxKm = (hp: HomePricing = DEFAULT_HOME_PRICING) => hp.tiers[hp.tiers.length - 1].upToKm;
/** Lowest visit fee, for "from ฿…" labels. */
export const minHomeFee = (hp: HomePricing = DEFAULT_HOME_PRICING) => Math.min(...hp.tiers.map(t => t.fee));

/** Checks staff input; returns a clean copy or the reason it was refused. */
export function validateHomePricing(raw: unknown): { ok: true; pricing: HomePricing } | { ok: false; error: string } {
  const r = raw as Partial<HomePricing> | null;
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : NaN);
  if (!r || !Array.isArray(r.tiers) || r.tiers.length < 1 || r.tiers.length > 12) return { ok: false, error: 'tiers' };
  const tiers: HomePricing['tiers'] = [];
  for (const t of r.tiers) {
    const upToKm = int(t?.upToKm), fee = int(t?.fee);
    if (!(upToKm >= 1 && upToKm <= 200)) return { ok: false, error: 'tier_km' };
    if (!(fee >= 0 && fee <= 100_000)) return { ok: false, error: 'tier_fee' };
    if (tiers.length && upToKm <= tiers[tiers.length - 1].upToKm) return { ok: false, error: 'tier_order' };
    tiers.push({ upToKm, fee });
  }
  const includedPeople = int(r.includedPeople), extraPersonFee = int(r.extraPersonFee);
  if (!(includedPeople >= 1 && includedPeople <= PRICING.maxPeople)) return { ok: false, error: 'included_people' };
  if (!(extraPersonFee >= 0 && extraPersonFee <= 100_000)) return { ok: false, error: 'extra_person_fee' };
  return { ok: true, pricing: { tiers, includedPeople, extraPersonFee } };
}

export const SLOTS = ['06:00–08:00', '08:00–10:00', '10:00–12:00', '16:00–18:00'] as const;
export const BRANCH_IDS = ['sankamphaeng', 'hangdong', 'watket', 'phayao'] as const;
export type BranchId = typeof BRANCH_IDS[number];
export const PATIENT_TYPES = ['general', 'elderly', 'bedridden'] as const;
export type PatientType = typeof PATIENT_TYPES[number];

export interface PopularTier { label: string; price: number }
export interface Popular {
  /** popular_items.id when the card comes from the Booking Console. */
  id?: string;
  /** Optional sheet code (e.g. PAC-25, CH-39): the card then takes its price from the Master Price List. */
  code?: string;
  name: string; nameEn: string; detail: string; detailEn: string;
  price?: number; was?: number; poster: string; tiers?: PopularTier[];
  /** Booked on the STD page (/std) instead of the main cart. */
  stdLink?: boolean;
}

/** Built-in cards: shown until the Booking Console has its own list, and used to seed it. */
export const POPULAR: Popular[] = [
  { nameEn: 'Allergy test, 107 allergens', detailEn: 'Specific IgE, 107 allergens · results in 1 business day · Class 0–6 international scale', name: 'ตรวจสารก่อภูมิแพ้ 107 ชนิด', detail: 'IgE Specific Allergens 107 ชนิด · รายงานผล 1 วันทำการ · Class 0–6 ตามมาตรฐานสากล', price: 3500, poster: '/img/poster-allergy.webp' },
  { nameEn: 'STD package, 6 tests', detailEn: 'HIV Ag/Ab 4th Gen, HBsAg, Anti-HBs, Anti-HCV, Syphilis VDRL (RPR), Syphilis Anti-TP · results within 1 hour', name: 'แพ็กเกจโรคติดต่อทางเพศสัมพันธ์ 6 รายการ', detail: 'HIV Ag/Ab 4th Gen, HBsAg, Anti-HBs, Anti-HCV, Syphilis VDRL (RPR), Syphilis Anti-TP · รอผลไม่เกิน 1 ชั่วโมง', price: 880, poster: '/img/poster-std6.webp', stdLink: true },
  { nameEn: 'HPV DNA test, 15 genotypes', detailEn: 'Self-collected, no exam chair needed · all 15 genotypes reported within 3 business days', name: 'ตรวจ HPV DNA 15 Genotype', detail: 'เก็บตัวอย่างด้วยตัวเอง ไม่ต้องขึ้นขาหยั่ง · รายงานผลแยกครบ 15 genotypes ภายใน 3 วันทำการ', price: 890, poster: '/img/poster-hpv15.webp' },
  { nameEn: 'STD test, 14 infections', detailEn: 'Realtime PCR, choose only the pathogens you need · results within 3 days', name: 'ตรวจโรคติดต่อทางเพศสัมพันธ์ 14 โรค', detail: 'Realtime PCR เลือกตรวจเฉพาะเชื้อที่ต้องการได้ · ผลออกภายใน 3 วัน', poster: '/img/poster-std14.webp', stdLink: true, tiers: [
    { label: '3 เชื้อ', price: 1200 }, { label: '7 เชื้อ', price: 1600 }, { label: '11 เชื้อ', price: 1800 }, { label: '14 เชื้อ', price: 2100 },
  ] },
];

/** Key under which a popular item (or one tier of it) is stored in a person's pks map. */
export const popularKey = (p: Popular, tier?: PopularTier) => tier ? p.name + ' · ' + tier.label : p.name;

/** Price for every selectable package-like key: sheet packages, extras, popular items and tiers. */
// ---------- STD packages and STI PCR tiers (main page, below Popular tests) ----------

/** Item name of an STI PCR tier, e.g. "STI PCR 7 เชื้อ". The booked item adds the pathogens: "STI PCR 7 เชื้อ: CT, NG, …". */
export const stiTierName = (cap: number) => `STI PCR ${cap} เชื้อ`;
export const stiCap = (name: string): number | null => { const m = name.match(/^STI PCR (\d+) เชื้อ$/); return m && TIER_CAPS.includes(+m[1]) ? +m[1] : null; };

export interface StdItem { key: string; name: string; price: number; cap?: number }
/** Bookable STD items: the active packages ("STD " + name) and the STI PCR tiers. */
export function stdItems(std: StdConfig = DEFAULT_STD_CONFIG): StdItem[] {
  return [
    ...std.packages.filter(p => p.active).map(p => ({ key: p.id, name: stdItemName(p), price: p.price })),
    ...TIER_CAPS.map((cap, i) => ({ key: 'sti' + cap, name: stiTierName(cap), price: std.sti.prices[i], cap })),
  ];
}
const STI_NAMES = TIER_CAPS.map(stiTierName);
/** STD items already contained in a bigger package (Complete = Basic + STI PCR 14, and so on). */
export function stdIncludes(std: StdConfig = DEFAULT_STD_CONFIG): Record<string, string[]> {
  const byId = new Map(std.packages.map(p => [p.id, p]));
  const out: Record<string, string[]> = {};
  for (const p of std.packages) {
    const inc = p.includes.map(id => byId.get(id)).filter(Boolean).map(q => stdItemName(q!));
    if (p.includesSti) inc.push(...STI_NAMES);
    if (inc.length) out[stdItemName(p)] = inc;
  }
  return out;
}
/** A popular card whose price tiers are pathogen counts ("3 เชื้อ", "7 เชื้อ"…) books STI PCR through the pathogen popup. */
export const isStiCard = (p: { tiers?: { label: string }[] }) =>
  !!p.tiers?.length && p.tiers.every(t => /^\d+\s*(เชื้อ|pathogens?)$/i.test(t.label.trim()));

export const STD_PATHOGEN_CODES = STD_PATHOGENS.map(p => p[0]);

/** Why a person's STD selection cannot be booked, or null. Pathogens are required exactly when an STI tier is chosen. */
export function stdSelectionError(packages: string[], pathogens: string[] | undefined, std: StdConfig = DEFAULT_STD_CONFIG): string | null {
  const tiers = packages.filter(n => stiCap(n) !== null);
  if (tiers.length > 1) return 'one STI tier per person';
  const includes = stdIncludes(std);
  for (const n of packages) if ((includes[n] ?? []).some(x => packages.includes(x))) return 'STD packages overlap';
  const picks = pathogens ?? [];
  if (!tiers.length) return picks.length ? 'pathogens without an STI tier' : null;
  const cap = stiCap(tiers[0])!;
  if (new Set(picks).size !== picks.length || !picks.every(c => STD_PATHOGEN_CODES.includes(c))) return 'pathogens';
  if (picks.length < 1 || picks.length > cap) return 'pathogens: choose 1–' + cap;
  return null;
}

export function packagePrices(pkgs: Pkg[], popular: Popular[] = POPULAR, std: StdConfig = DEFAULT_STD_CONFIG): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pkgs) m.set(p.name, p.price);
  for (const p of stdItems(std)) m.set(p.name, p.price);
  for (const p of popular) {
    if (p.tiers) for (const t of p.tiers) m.set(popularKey(p, t), t.price);
    else if (p.price) m.set(p.name, p.price);
  }
  return m;
}

// ---------- sheet parsing ----------

export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Parses the sheet CSV, keeping only the public retail columns. Throws if the layout changed. */
export function parseSheet(csv: string): Test[] {
  const rows = csvRows(csv);
  const head = (rows[0] || []).map(h => h.replace(/\s+/g, ' ').trim().toLowerCase());
  // Headers are matched loosely: staff rename them now and then (the code column was "รหัสการตรวจ", now "รหัส").
  const col = (...names: string[]) => head.findIndex(h => names.some(n => h === n.toLowerCase()));
  const iCode = col('รหัสการตรวจ', 'รหัส', 'รหัสรายการ', 'code'), iName = col('รายชื่อการทดสอบ'), iCat = col('ประเภท'), iDesc = col('คำอธิบาย'),
    iRetail = col('Retail'), iWait = col('เวลารอผล');
  if (iName < 0 || iRetail < 0) throw new Error('sheet columns changed');
  const tests = rows.slice(1).map(r => ({
    // Codes are normalised ("pac–25 " → "PAC-25") so links typed in the Console match.
    id: iCode < 0 ? undefined : (r[iCode] || '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '').toUpperCase() || undefined,
    n: (r[iName] || '').trim(),
    c: (r[iCat] || '').trim() || 'อื่นๆ',
    th: (r[iDesc] || '').trim(),
    p: Math.round(Number(String(r[iRetail] || '').replace(/[^0-9.]/g, ''))),
    w: (r[iWait] || '').trim(),
  })).filter(t => t.n && t.p > 0);
  if (!tests.length) throw new Error('sheet empty');
  return tests;
}

/** Packages are the sheet rows coded PAC-xx (in code order); every other row is a single test. */
const PAC_RE = /^PAC-(\d+)/;
const isPackage = (t: Test) => t.id ? PAC_RE.test(t.id) : t.c.toLowerCase() === 'package';
const pacNo = (t: Test) => Number(t.id?.match(PAC_RE)?.[1] ?? 9999);

export function buildCatalog(
  rows: Test[], source: Catalog['source'], syncedAt: string | null, popular: Popular[] = POPULAR, pkgConfig: PackageConfig[] | null = null,
  stdConfig: StdConfig = DEFAULT_STD_CONFIG,
): Catalog {
  const pacs = rows.filter(isPackage)
    .sort((a, b) => pacNo(a) - pacNo(b))
    .map(t => ({ id: t.id, name: t.n.replace(/^Package\s+/i, ''), detail: t.th, price: t.p }));
  const tests = rows.filter(t => !isPackage(t) && t.c.toLowerCase() !== 'package');
  // A card linked to a sheet code follows the sheet's retail price (unless it is tiered).
  const byCode = new Map(rows.filter(t => t.id).map(t => [t.id!, t.p]));
  // Packages set in the Console (price from the sheet code when there is one); none configured = every PAC-xx row.
  const packages: Pkg[] = pkgConfig
    ? pkgConfig.map(c => ({
      id: c.code || undefined, name: c.name, nameEn: c.nameEn || c.name, detail: c.detail, detailEn: c.detailEn || c.detail,
      price: (c.code && byCode.get(c.code.toUpperCase())) || c.price || 0,
      // Uploaded poster, else the built-in one matched by the Thai / English name or the sheet's name for the code.
      poster: c.poster || posterFor(c.name) || posterFor(c.nameEn) || posterFor(rows.find(r => r.id && r.id === c.code?.toUpperCase())?.n ?? ''),
    })).filter(p => p.price > 0)
    : pacs;
  const linked = popular
    .map(p => (p.code && !p.tiers?.length && byCode.has(p.code.toUpperCase()) ? { ...p, price: byCode.get(p.code.toUpperCase()) } : p))
    // A card with no price (e.g. its sheet code is missing from the sheet) cannot be booked: leave it off the page.
    .filter(p => (p.tiers?.length ? p.tiers.every(t => typeof t.price === 'number') : typeof p.price === 'number' && p.price > 0));
  // HIV / STD packages linked to a sheet code follow the sheet's retail price.
  const std: StdConfig = { ...stdConfig, packages: stdConfig.packages.map(p => (p.code && byCode.get(p.code) ? { ...p, price: byCode.get(p.code)! } : p)) };
  return { tests, packages, pacs, popular: linked, source, syncedAt, std };
}

export const snapshotCatalog = (popular?: Popular[], pkgConfig?: PackageConfig[] | null, stdConfig?: StdConfig): Catalog =>
  buildCatalog(snapshot as Test[], 'snapshot', null, popular, pkgConfig ?? null, stdConfig);

// ---------- ordering / posters ----------

const isFemale = (n: string) => /female|หญิง|\bf\b/.test(n);
const isMale = (n: string) => /male|ชาย|\bm\b/.test(n);

export function posterFor(name: string): string {
  const n = (name || '').toLowerCase();
  const male = isMale(n), female = isFemale(n);
  const img = (f: string) => '/img/' + f + '.webp';
  const mini = n.match(/mini\s*pack\s*([a-d])\b/);
  if (mini) return img('poster-minipack-' + mini[1]);
  if (/starter/.test(n)) return img('poster-p1-starter');
  if (/standard/.test(n)) return img('poster-p2-standard');
  if (/extra/.test(n)) return img('poster-p3-extra');
  if (/supreme/.test(n)) return img('poster-p4-supreme');
  if (/beyond/.test(n)) return female ? img('poster-p6-beyond-f') : male ? img('poster-p5-beyond-m') : '';
  if (/signature/.test(n)) return female ? img('poster-p8-signature-f') : male ? img('poster-p7-signature-m') : '';
  if (/ultimate/.test(n)) return female ? img('poster-p10-ultimate-f') : male ? img('poster-p9-ultimate-m') : '';
  if (/allerg|ภูมิแพ้|ก่อภูมิ|ige/.test(n)) return img('poster-allergy');
  if (/hpv/.test(n)) return img('poster-hpv15');
  if (/14 โรค|realtime pcr|เชื้อ/.test(n)) return img('poster-std14');
  if (/เพศสัมพันธ์|std/.test(n)) return img('poster-std6');
  if (/tumor|มะเร็ง|บ่งชี้|plus|screen|คัดกรอง|พลัส/.test(n)) {
    const plus = /plus|พลัส/.test(n);
    if (female) return img(plus ? 'poster-tumor-plus-f' : 'poster-tumor-screen-f');
    if (male) return img(plus ? 'poster-tumor-plus-m' : 'poster-tumor-screen-m');
  }
  if (/marriage|ก่อนแต่ง|ก่อนสมรส|สมรส/.test(n)) {
    if (female) return img('poster-marriage-f');
    if (male) return img('poster-marriage-m');
  }
  if (/heart|vascular|หัวใจ|หลอดเลือด/.test(n)) return img('poster-heart-vascular');
  if (/thyroid|ไทรอยด/.test(n)) return /full|เต็ม|ครบ|990|5\s*รายการ/.test(n) ? img('poster-thyroid-full') : img('poster-thyroid-basic');
  return '';
}

// ---------- pricing ----------

/** Home-collection fee: distance tier (per visit, up to includedPeople) + extraPersonFee for each extra person. */
export function travelFee(mode: 'lab' | 'home', distanceKm: number, people = 1, hp: HomePricing = DEFAULT_HOME_PRICING): number {
  if (mode === 'lab') return 0;
  const d = Math.max(PRICING.minKm, Math.ceil(distanceKm));
  const tier = hp.tiers.find(t => d <= t.upToKm) ?? hp.tiers[hp.tiers.length - 1];
  return tier.fee + Math.max(0, people - hp.includedPeople) * hp.extraPersonFee;
}

/** Distance range of the fee tier, e.g. "4–6" for 5 km. */
export function travelTierLabel(distanceKm: number, hp: HomePricing = DEFAULT_HOME_PRICING): string {
  const d = Math.max(PRICING.minKm, Math.ceil(distanceKm));
  const i = hp.tiers.findIndex(t => d <= t.upToKm);
  const t = hp.tiers[i < 0 ? hp.tiers.length - 1 : i];
  const from = i <= 0 ? PRICING.minKm : hp.tiers[i - 1].upToKm + 1;
  return `${from}–${t.upToKm}`;
}

/** What the browser sends per person: names only. Prices are looked up server-side. */
export interface PersonSelection { packages: string[]; tests: string[]; /** STI PCR pathogen codes when an STI tier is chosen. */ pathogens?: string[] }

export interface PricedItem { kind: 'package' | 'test'; name: string; price: number }
export interface PricedPerson { items: PricedItem[]; subtotal: number }

/** Prices each person's selection against a catalog. Unknown names are reported, not guessed. */
export function priceSelection(cat: Catalog, persons: PersonSelection[]) {
  const pk = packagePrices(cat.packages, cat.popular, stdOf(cat));
  const tests = new Map(cat.tests.map(t => [t.n, t.p]));
  const unknown: string[] = [];
  const priced: PricedPerson[] = persons.map(p => {
    const items: PricedItem[] = [];
    for (const name of p.packages) {
      const price = pk.get(name);
      // An STI tier is stored with the pathogens chosen (validated by stdSelectionError).
      const label = stiCap(name) !== null && p.pathogens?.length ? `${name}: ${p.pathogens.join(', ')}` : name;
      if (price === undefined) unknown.push(name); else items.push({ kind: 'package', name: label, price });
    }
    for (const name of p.tests) {
      const price = tests.get(name);
      if (price === undefined) unknown.push(name); else items.push({ kind: 'test', name, price });
    }
    return { items, subtotal: items.reduce((a, i) => a + i.price, 0) };
  });
  return { priced, unknown, subtotal: priced.reduce((a, p) => a + p.subtotal, 0) };
}
