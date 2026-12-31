// Where a booking came from, e.g. "facebook", "google-ads", "main-search", "line-oa", "ext:facebook.com", "direct",
// plus the ad campaign name. Links on our own pages add ?ref=…; ads use ?utm_source=…&utm_campaign=…; QR codes ?ref=….
// Privacy: ad click identifiers (fbclid, gclid, …) only tell us which platform it was. Their value is never kept.

export const cleanRef = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().slice(0, 60);
  return /^[a-z0-9][a-z0-9._:-]*$/.test(s) ? canonicalRef(s) : null;
};

/** Campaign name as typed in the ads manager (Thai and spaces allowed). Drops unfilled {{macros}} and e-mail addresses. */
export const cleanCampaign = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || /[{}@]/.test(s)) return null;
  return [...s].slice(0, 80).join('').trim();
};

const ALIASES: Record<string, string> = { fb: 'facebook', 'facebook.com': 'facebook', ig: 'instagram', 'instagram.com': 'instagram' };
/** One spelling per source, so the same site is counted once (l., lm., m. … facebook.com). */
export const canonicalRef = (r: string): string =>
  ALIASES[r] || r.replace(/^ext:(?:[a-z0-9-]+\.)*(facebook|instagram)\.com$/, 'ext:$1.com');

/** ?ref= values put on links between our own pages: they must not replace the ad that brought the visitor. */
const isInternal = (r: string) => /^(main-|std-home-)/.test(r) || r === 'corporate' || r === 'en-health-check';

export interface BookingSource { ref: string; campaign: string | null }

export interface Visit {
  /** location.search and location.hostname of the page */
  search: string;
  host: string;
  /** document.referrer */
  referrer: string;
  /** Ad remembered earlier in this tab, on any page */
  savedAd: BookingSource | null;
  /** Source remembered earlier in this tab, on this page */
  saved: string | null;
}

/** Works out the source of a visit. `ad` = came from a tagged link or an ad click, to remember across our pages. */
export function resolveSource(v: Visit): BookingSource & { ad: boolean } {
  const q = new URLSearchParams(v.search);
  const ref = cleanRef(q.get('ref'));
  const utm = cleanRef((q.get('utm_source') || '').trim().replace(/\s+/g, '-'));
  const campaign = cleanCampaign(q.get('utm_campaign'));
  let ext: string | null = null;
  try {
    const h = v.referrer ? new URL(v.referrer).hostname.replace(/^www\./, '') : '';
    if (h && h !== v.host) ext = cleanRef('ext:' + h);
  } catch { /* bad referrer */ }

  const google = ['gclid', 'gbraid', 'wbraid'].some(k => q.has(k));
  // fbclid is added to every link opened from Facebook / Instagram, ads and ordinary posts alike.
  const meta = q.has('fbclid') ? (ext === 'ext:instagram.com' ? ext : 'ext:facebook.com') : null;
  const outside = ref && !isInternal(ref) ? ref : null;

  if (utm || campaign || google || meta) {
    return { ref: outside || utm || (google ? 'google-ads' : meta || ext || 'utm'), campaign, ad: true };
  }
  if (outside) return { ref: outside, campaign: null, ad: false };
  if (v.savedAd) return { ...v.savedAd, ad: true };
  return { ref: ref || ext || v.saved || 'direct', campaign: null, ad: false };
}

const LABELS: Record<string, string> = {
  'main-nav': 'เมนูหัวเว็บหน้าหลัก',
  'main-popular': 'การ์ด STD ในรายการยอดนิยม',
  'main-popular-more': 'ลิงก์ใต้รายการยอดนิยม',
  'main-search': 'ช่องค้นหารายการตรวจ',
  'main-footer': 'ท้ายเว็บหน้าหลัก',
  'std-home-addon': 'การ์ดเจาะเลือดนอกสถานที่ (หน้า STD)',
  corporate: 'หน้าตรวจสุขภาพองค์กร',
  'en-health-check': 'หน้าภาษาอังกฤษ (/en/health-check)',
  facebook: 'Facebook (ลิงก์ติด UTM)',
  instagram: 'Instagram (ลิงก์ติด UTM)',
  'google-ads': 'Google Ads',
  utm: 'ลิงก์แคมเปญ (ไม่ระบุแหล่ง)',
  direct: 'เข้าตรง / พิมพ์ลิงก์เอง',
};
export const refLabel = (r: string | null | undefined) =>
  !r ? 'ไม่ทราบ (ก่อนเริ่มบันทึก)' : LABELS[canonicalRef(r)] || (r.startsWith('ext:') ? 'จากเว็บ ' + canonicalRef(r).slice(4) : r);
/** Source and campaign on one line, for the booking details, the list and the LINE alert. */
export const sourceLabel = (r: string | null | undefined, campaign: string | null | undefined) =>
  refLabel(r) + (campaign ? ' · แคมเปญ ' + campaign : '');
