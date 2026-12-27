// Google Ads landing page (/checkup): the booking page without sexual-health, birth-control and fertility
// items, which Google Ads does not approve on a landing page. Set in the Booking Console → Settings.
// The Worker filters the catalog (/api/catalog?ads=1) and the page hides the HIV / STD section and links.
import type { Catalog } from './catalog';

export interface AdsFilter {
  /** Master Price List codes, e.g. PAC-07. */
  codes: string[];
  /** Sheet categories hidden as a whole, e.g. Infectious. */
  categories: string[];
  /** Words matched in names and descriptions (whole words for Latin letters, anywhere for Thai). */
  keywords: string[];
}

export const DEFAULT_ADS_FILTER: AdsFilter = {
  codes: ['PAC-07', 'PAC-08', 'PAC-11'],
  categories: [],
  keywords: [
    'HIV', 'STD', 'STDs', 'STI', 'STIs', 'Syphilis', 'VDRL', 'RPR', 'TPHA', 'Anti-TP', 'Treponema', 'HPV', 'Chlamydia', 'Gonorrhea',
    'Gonorrhoeae', 'Trichomonas', 'Herpes', 'HSV', 'AMH', 'Anti-Mullerian', 'Anti-Mullerain', 'FSH', 'LH', 'Estradiol', 'Progesterone',
    'Prolactin', 'SHBG', 'hCG', 'beta-hCG', 'Pregnancy', 'Pregnant', 'Prenatal', 'Antenatal', 'NIPT', 'Semen', 'Sperm', 'Fertility',
    'Infertility', 'Birth control', 'Contraception', 'Contraceptive', 'Marriage', 'Testosterone', 'Dihydrotestosterone', 'DHT', 'DHEA',
    'DHEA-S', 'DHEAS', 'Androstenedione', 'Estriol', 'Estrogen', 'Oestrogen', '17-OHP', 'Sex hormone', 'Midwifery', 'Obstetric',
    'เพศสัมพันธ์', 'ซิฟิลิส', 'หนองใน', 'เริม', 'เอชไอวี', 'เอชพีวี', 'ตั้งครรภ์', 'ครรภ์', 'ทารก', 'อสุจิ', 'มีบุตร', 'เจริญพันธุ์', 'สืบพันธุ์',
    'คุมกำเนิด', 'แต่งงาน', 'ฮอร์โมนเพศ', 'เทสโทสเตอโรน', 'เทสโทสเทอโรน', 'เอสโตรเจน', 'ผดุงครรภ์',
  ],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A matcher for one filter: true = hide on the Ads page. */
export function adsMatcher(f: AdsFilter) {
  const codes = new Set(f.codes.map(c => c.trim().toUpperCase()).filter(Boolean));
  const cats = new Set(f.categories.map(c => c.trim().toLowerCase()).filter(Boolean));
  const latin = f.keywords.map(k => k.trim()).filter(k => k && /^[\x20-\x7E]+$/.test(k));
  const thai = f.keywords.map(k => k.trim()).filter(k => k && !/^[\x20-\x7E]+$/.test(k));
  const re = latin.length ? new RegExp('(?<![A-Za-z0-9])(' + latin.map(esc).join('|') + ')(?![A-Za-z0-9])', 'i') : null;
  return (x: { code?: string | null; category?: string; text: string }) =>
    (!!x.code && codes.has(x.code.toUpperCase())) ||
    (!!x.category && cats.has(x.category.toLowerCase())) ||
    (!!re && re.test(x.text)) || thai.some(k => x.text.includes(k));
}

/** The catalog shown on /checkup: matching tests, packages and popular cards removed; no STD section. */
export function filterCatalogForAds(cat: Catalog, f: AdsFilter): Catalog {
  const hide = adsMatcher(f);
  return {
    ...cat,
    tests: cat.tests.filter(t => !hide({ code: t.id, category: t.c, text: t.n + ' ' + t.th })),
    packages: cat.packages.filter(p => !hide({ code: p.id, text: [p.name, p.nameEn, p.detail, p.detailEn].join(' ') })),
    pacs: cat.pacs?.filter(p => !hide({ code: p.id, text: [p.name, p.detail].join(' ') })),
    popular: cat.popular.filter(p => !p.stdLink && !hide({ code: p.code, text: [p.name, p.nameEn, p.detail, p.detailEn].join(' ') })),
    std: cat.std && { ...cat.std, packages: cat.std.packages.map(p => ({ ...p, active: false })) },
  };
}

const list = (v: unknown, max: number, len: number) =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : [])
    .filter((x): x is string => typeof x === 'string').map(x => x.trim().slice(0, len)).filter(Boolean)
    .filter((x, i, a) => a.indexOf(x) === i).slice(0, max);

export function cleanAdsFilter(v: unknown): AdsFilter {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { codes: list(o.codes, 200, 24).map(c => c.toUpperCase()), categories: list(o.categories, 50, 60), keywords: list(o.keywords, 300, 60) };
}
