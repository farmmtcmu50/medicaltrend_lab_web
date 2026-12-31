// Browser side of booking attribution (see shared/ref.ts).
import { cleanCampaign, cleanRef, resolveSource, type BookingSource } from '../shared/ref';

const AD_KEY = 'mt_ad';
const read = (key: string) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value); } catch { /* storage blocked */ }
};

function readAd(): BookingSource | null {
  try {
    const v = JSON.parse(read(AD_KEY) || 'null') as { ref?: unknown; campaign?: unknown } | null;
    const ref = cleanRef(v?.ref);
    return ref ? { ref, campaign: cleanCampaign(v?.campaign) } : null;
  } catch { return null; }
}

/** Source of this visit, remembered for the tab session only. Nothing here goes to Google or Meta. */
export function detectSource(storageKey: string): BookingSource {
  const { ref, campaign, ad } = resolveSource({
    search: location.search, host: location.hostname.replace(/^www\./, ''), referrer: document.referrer, savedAd: readAd(), saved: read(storageKey),
  });
  write(AD_KEY, ad ? JSON.stringify({ ref, campaign }) : null);
  if (!ad) write(storageKey, ref);
  return { ref, campaign };
}
