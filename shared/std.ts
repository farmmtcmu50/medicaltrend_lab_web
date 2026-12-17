// STD testing page (/std): packages, custom PCR tiers, branch hours.
// Shared by the page and the Worker so the price shown is the price stored.
// Source: Claude Design "MedicalTrend STD Testing" (Desktop/Mobile boards).
// Type-only import: shared/catalog.ts imports this module for the STD items on the main page.
import type { BranchId } from './catalog';

export const STD_PACKAGES = [
  { key: 'p0', name: 'Basic', price: 880 },
  { key: 'p1', name: 'STI PCR 14', price: 2100 },
  { key: 'p2', name: 'Complete', price: 2690 },
  { key: 'p3', name: 'Complete + HPV', price: 3290 },
  { key: 'p4', name: 'Early Detection', price: 6590 },
] as const;

export type StdKey = 'p0' | 'p1' | 'p2' | 'p3' | 'p4' | 'custom' | 'unsure';
export const STD_KEY_ORDER: StdKey[] = ['p0', 'p1', 'p2', 'p3', 'p4', 'custom', 'unsure'];

/** Packages that already include other selections (e.g. Complete = Basic + STI PCR 14). */
export const STD_COVERS: Record<StdKey, StdKey[]> = {
  p0: [], p1: ['custom'], p2: ['p0', 'p1', 'custom'], p3: ['p0', 'p1', 'p2', 'custom'],
  p4: ['p0', 'p1', 'p2', 'p3', 'custom'], custom: [], unsure: [],
};

/** The 14 pathogens of the STI PCR panel: [code, scientific name, Thai, English]. */
export const STD_PATHOGENS: [string, string, string, string][] = [
  ['CT', 'Chlamydia trachomatis', 'หนองในเทียม', 'Chlamydia'],
  ['NG', 'Neisseria gonorrhoeae', 'หนองในแท้', 'Gonorrhea'],
  ['Mh', 'Mycoplasma hominis', 'มัยโคพลาสมา', 'Mycoplasma'],
  ['HSV1', 'Herpes simplex virus type 1', 'เริม ชนิดที่ 1', 'Herpes type 1'],
  ['HSV2', 'Herpes simplex virus type 2', 'เริม ชนิดที่ 2', 'Herpes type 2'],
  ['UU', 'Ureaplasma urealyticum', 'ยูเรียพลาสมา', 'Ureaplasma'],
  ['UP', 'Ureaplasma parvum', 'ยูเรียพลาสมา', 'Ureaplasma'],
  ['Mg', 'Mycoplasma genitalium', 'มัยโคพลาสมา', 'Mycoplasma'],
  ['CA', 'Candida albicans', 'เชื้อราแคนดิดา', 'Yeast infection'],
  ['GV', 'Gardnerella vaginalis', 'ภาวะแบคทีเรียในช่องคลอดผิดสมดุล', 'Bacterial vaginosis'],
  ['TV', 'Trichomonas vaginalis', 'พยาธิในช่องคลอด (ทริโคโมแนส)', 'Trichomoniasis'],
  ['GBS', 'Group B streptococci', 'สเตรปโตคอคคัสกลุ่มบี', 'Group B strep'],
  ['HD', 'Haemophilus ducreyi', 'แผลริมอ่อน', 'Chancroid'],
  ['TP', 'Treponema pallidum', 'ซิฟิลิส', 'Syphilis'],
];

export const TIER_CAPS = [3, 7, 11, 14];
/** Default STI PCR prices by tier; the live ones are set in the Booking Console (shared/stdConfig.ts). */
export const TIER_PRICES = [1200, 1600, 1800, 2100];
/** STI PCR price for n pathogens with the given tier prices (defaults to TIER_PRICES). */
export function tierPrice(n: number, prices: readonly number[] = TIER_PRICES): number {
  if (n <= 0) return 0;
  const i = TIER_CAPS.findIndex(c => n <= c);
  return prices[i < 0 ? TIER_CAPS.length - 1 : i];
}

/** Branch order on the STD page matches BRANCH_IDS. Opening hours [from, to) by weekday (0 = Sunday). */
export function branchHours(branch: BranchId, dow: number): [number, number] | null {
  if (branch === 'sankamphaeng') return dow === 0 || dow === 6 ? [7, 16] : [7, 19];
  if (branch === 'hangdong' || branch === 'watket') return [7, 16];
  if (branch === 'phayao') return dow === 0 ? null : [8, 16];
  return null;
}
export const STD_BRANCHES: readonly BranchId[] = ['sankamphaeng', 'hangdong', 'watket', 'phayao'];

/** Hourly home-collection start times (the former 06–08, 08–10, 10–12 and 16–18 windows). */
export const HOME_HOURS = [6, 7, 8, 9, 10, 11, 16, 17];

/** Hourly appointment times ("07:00") for a date: a branch's opening hours, or the home-collection hours. */
export function bookingHours(mode: 'lab' | 'home', branch: BranchId | null, ymd: string): string[] {
  const hours = mode === 'home' ? HOME_HOURS : (() => {
    const h = branch ? branchHours(branch, new Date(ymd + 'T00:00:00Z').getUTCDay()) : null;
    return h ? Array.from({ length: h[1] - h[0] }, (_, i) => h[0] + i) : [];
  })();
  return hours.map(h => String(h).padStart(2, '0') + ':00');
}

export const STD_BOOKING_DAYS = 60;

export interface StdLine { key: StdKey; name: string; price: number }

/**
 * Prices a selection (prices from the Console via stdLandingPrices; built-in defaults otherwise). Throws on anything the page itself would never produce:
 * unknown keys, a package already covered by another, "unsure" mixed with others,
 * or a custom panel without pathogens.
 */
export function priceStd(keys: string[], pathogens: number[], prices?: { packages: Record<string, number>; tiers: readonly number[] }): { lines: StdLine[]; total: number; unsure: boolean } {
  const ks = [...new Set(keys)] as StdKey[];
  if (!ks.length) throw new Error('empty');
  if (ks.some(k => !STD_KEY_ORDER.includes(k))) throw new Error('unknown key');
  if (ks.includes('unsure')) {
    if (ks.length > 1) throw new Error('unsure must be alone');
    return { lines: [{ key: 'unsure', name: 'ยังไม่แน่ใจ ให้เจ้าหน้าที่แนะนำ', price: 0 }], total: 0, unsure: true };
  }
  for (const k of ks) if (ks.some(o => o !== k && STD_COVERS[o].includes(k))) throw new Error('covered: ' + k);
  const picks = [...new Set(pathogens)].sort((a, b) => a - b);
  if (picks.some(i => !Number.isInteger(i) || i < 0 || i >= STD_PATHOGENS.length)) throw new Error('pathogen');
  if (ks.includes('custom') && picks.length === 0) throw new Error('custom needs pathogens');
  if (!ks.includes('custom') && picks.length > 0) throw new Error('pathogens need custom');

  const lines = ks.sort((a, b) => STD_KEY_ORDER.indexOf(a) - STD_KEY_ORDER.indexOf(b)).map((k): StdLine => {
    if (k === 'custom') {
      const codes = picks.map(i => STD_PATHOGENS[i][0]).join(', ');
      return { key: k, name: `PCR เลือกเชื้อเอง · ${picks.length} เชื้อ (${codes})`, price: tierPrice(picks.length, prices?.tiers) };
    }
    const p = STD_PACKAGES.find(x => x.key === k)!;
    return { key: k, name: 'STD ' + p.name, price: prices?.packages[k] ?? p.price };
  });
  return { lines, total: lines.reduce((a, l) => a + l.price, 0), unsure: false };
}
