// Floating "chat with us" buttons (LINE OA + Facebook Messenger), bottom-right on the customer pages.
// Plain links (line.me / m.me): no third-party script or cookie, so the cookie banner does not change.
// Clicks are counted in GA4 as contact_line / contact_messenger and as a Meta Pixel Contact event when those are on the page.
import { useEffect, useState, type CSSProperties } from 'react';

export const LINE_OA = '@medicaltrend';
export const FB_PAGE = 'medicaltrendclinic';

declare global { interface Window { gtag?: (...args: unknown[]) => void; fbq?: (...args: unknown[]) => void } }

export const lineUrl = (text: string) => 'https://line.me/R/oaMessage/' + encodeURIComponent(LINE_OA) + '/?' + encodeURIComponent(text);
const messengerUrl = (text: string, ref: string) => 'https://m.me/' + FB_PAGE + '?ref=' + encodeURIComponent(ref) + '&text=' + encodeURIComponent(text);

const btn: CSSProperties = { width: 54, height: 54, borderRadius: '50%', display: 'grid', placeItems: 'center', boxShadow: '0 12px 28px -10px rgba(4,28,58,.55)', textDecoration: 'none' };

/**
 * @param text  message typed in for the customer (they still press send)
 * @param page  short page name for GA4 and the Messenger ref, e.g. "main", "std", "success"
 * @param bar   true while a fixed/sticky bar marked data-bottom-bar is on screen: the buttons sit above it
 */
export default function ChatButtons({ text, page, lang, bar = false }: { text: string; page: string; lang: 'th' | 'en'; bar?: boolean }) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!bar) { setLift(0); return; }
    let ro: ResizeObserver | null = null;
    const id = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[data-bottom-bar]');
      if (!el) return;
      ro = new ResizeObserver(() => setLift(el.offsetHeight));
      ro.observe(el);
    });
    return () => { cancelAnimationFrame(id); ro?.disconnect(); };
  }, [bar]);

  const track = (method: 'line' | 'messenger') => { window.gtag?.('event', 'contact_' + method, { method, page }); window.fbq?.('track', 'Contact', { content_name: method, content_category: page }); };
  const th = lang === 'th';

  return (
    <div className="mt-chat" style={{ position: 'fixed', right: 16, bottom: `calc(${lift + 16}px + env(safe-area-inset-bottom))`, zIndex: 55, display: 'flex', flexDirection: 'column', gap: 12, transition: 'bottom .2s ease' }}>
      <style>{'@media print{.mt-chat{display:none!important}} .mt-chat a{transition:transform .15s ease} .mt-chat a:hover{transform:scale(1.07)}'}</style>
      <a href={messengerUrl(text, 'web-' + page)} target="_blank" rel="noopener" onClick={() => track('messenger')}
        aria-label={th ? 'แชทผ่าน Facebook Messenger' : 'Chat on Facebook Messenger'} title={th ? 'แชทผ่าน Messenger' : 'Chat on Messenger'}
        style={{ ...btn, background: 'linear-gradient(45deg, #0A7CFF 0%, #A033FF 60%, #FF5280 100%)' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.19 5.44 3.14 7.17.16.14.26.35.27.57l.05 1.78c.02.57.6.94 1.12.71l1.98-.87c.17-.08.36-.09.54-.04.91.25 1.87.38 2.9.38 5.64 0 10-4.13 10-9.7S17.64 2 12 2Zm6 7.46-2.94 4.66a1.5 1.5 0 0 1-2.17.4l-2.34-1.75a.6.6 0 0 0-.72 0l-3.16 2.4c-.42.32-.97-.18-.69-.63l2.94-4.66a1.5 1.5 0 0 1 2.17-.4l2.34 1.75c.21.16.51.16.72 0l3.16-2.4c.42-.32.97.18.69.63Z"/></svg>
      </a>
      <a href={lineUrl(text)} target="_blank" rel="noopener" onClick={() => track('line')}
        aria-label={th ? 'แชทผ่าน LINE ' + LINE_OA : 'Chat on LINE ' + LINE_OA} title={th ? 'แชทผ่าน LINE' : 'Chat on LINE'}
        style={{ ...btn, background: '#06C755' }}>
        <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 2.5C6.48 2.5 2 6.13 2 10.6c0 4 3.55 7.36 8.35 8 .33.07.77.22.88.5.1.25.07.65.03.9l-.14.86c-.04.25-.2.99.87.54 1.07-.45 5.76-3.4 7.86-5.81C21.3 14.01 22 12.39 22 10.6c0-4.47-4.48-8.1-10-8.1Zm-3.53 10.5H6.48a.53.53 0 0 1-.52-.53V8.5a.53.53 0 0 1 1.05 0v3.45h1.46a.53.53 0 0 1 0 1.05Zm2.06-.53a.53.53 0 0 1-1.05 0V8.5a.53.53 0 0 1 1.05 0v3.97Zm4.79 0a.53.53 0 0 1-.95.32l-2.04-2.78v2.46a.53.53 0 0 1-1.05 0V8.5a.53.53 0 0 1 .95-.31l2.04 2.77V8.5a.53.53 0 0 1 1.05 0v3.97Zm3.21-2.51a.53.53 0 0 1 0 1.05h-1.46v.94h1.46a.53.53 0 0 1 0 1.05h-1.99a.53.53 0 0 1-.52-.53V8.5c0-.29.23-.52.52-.52h1.99a.53.53 0 0 1 0 1.05h-1.46v.93h1.46Z"/></svg>
      </a>
    </div>
  );
}
