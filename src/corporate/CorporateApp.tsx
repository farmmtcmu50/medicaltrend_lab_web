// /corporate — landing page for company health check-ups (annual and pre-employment).
// No booking form: every call to action opens LINE OA @medicaltrend with a quote request typed in.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { BRANCH_INFO } from '../../shared/branches';
import { BRANCH_IDS } from '../../shared/catalog';
import ChatButtons, { LINE_OA, lineUrl } from '../chat/ChatButtons';

type Lang = 'th' | 'en';

function initialLang(): Lang {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'th') { try { localStorage.setItem('mt_lang', q); } catch { /* storage blocked */ } return q; }
  try { const l = localStorage.getItem('mt_lang'); if (l === 'en' || l === 'th') return l; } catch { /* storage blocked */ }
  return 'th';
}

const font = "'IBM Plex Sans Thai', 'Sarabun', 'Tahoma', sans-serif";
const wrap: CSSProperties = { maxWidth: 1160, margin: '0 auto', padding: '0 20px' };
const eyebrow: CSSProperties = { fontSize: 12.5, fontWeight: 700, letterSpacing: '.14em', color: '#17A090', textTransform: 'uppercase' };
const h2: CSSProperties = { margin: '10px 0 12px', fontSize: 'clamp(26px, 3vw, 38px)', fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.2 };
const lede: CSSProperties = { margin: 0, fontSize: 15.5, lineHeight: 1.7, color: '#536C89', maxWidth: 680 };
const card: CSSProperties = { background: '#fff', border: '1px solid #E4ECF5', borderRadius: 20, padding: 24 };

const COPY = {
  th: {
    nav: ['จุดเด่น', 'แพ็กเกจ', 'ขั้นตอน', 'คำถามที่พบบ่อย'],
    navBook: 'จองตรวจรายบุคคล',
    heroTag: 'Corporate Check-up · เชียงใหม่ · พะเยา',
    heroH: 'ตรวจสุขภาพพนักงาน\nครบ จบ ไม่ต้องหยุดงาน',
    heroP: 'ทีมนักเทคนิคการแพทย์ออกหน่วยเก็บตัวอย่างถึงที่ทำงาน หรือให้พนักงานเข้ารับบริการที่ 4 สาขาของเรา ผลตรวจรายบุคคลส่งออนไลน์ พร้อมสรุปภาพรวมสำหรับฝ่ายบุคคล',
    cta: 'ขอใบเสนอราคาทาง LINE',
    cta2: 'ดูตัวอย่างแพ็กเกจ',
    heroNote: 'ตอบกลับในเวลาทำการ · ไม่มีค่าใช้จ่ายในการขอใบเสนอราคา',
    facts: [['4 สาขา', 'เชียงใหม่ 3 · พะเยา 1'], ['ออกหน่วย', 'ถึงสำนักงาน โรงงาน หรือไซต์งาน'], ['24–48 ชม.', 'ผลตรวจทางห้องปฏิบัติการส่วนใหญ่']],
    whyEy: 'Why MedicalTrend', whyH: 'ทำไมองค์กรเลือกตรวจกับเรา',
    why: [
      ['ออกหน่วยถึงที่ทำงาน', 'นัดวันและเวลาตามรอบการทำงาน ตั้งจุดเก็บตัวอย่างในสถานที่ของท่าน พนักงานไม่ต้องลางานหรือเดินทาง'],
      ['แล็บของเราเอง', 'ตรวจวิเคราะห์โดยนักเทคนิคการแพทย์ในห้องปฏิบัติการของเมดิคอลเทรนด์ ควบคุมคุณภาพตั้งแต่เก็บตัวอย่างจนออกผล'],
      ['เลือกรายการตรวจได้ยืดหยุ่น', 'จัดแพ็กเกจตามช่วงอายุ เพศ ลักษณะงาน และงบประมาณ แยกแพ็กเกจหลายระดับในองค์กรเดียวได้'],
      ['ผลรายบุคคลออนไลน์', 'พนักงานแต่ละคนได้รับผลตรวจของตนเอง อ่านง่าย พร้อมคำอธิบายค่าที่ผิดปกติ'],
      ['สรุปภาพรวมสำหรับ HR', 'รายงานสรุปแบบไม่ระบุตัวตน เช่น สัดส่วนภาวะไขมันสูงหรือน้ำตาลสูง เพื่อวางแผนสวัสดิการสุขภาพ'],
      ['เอกสารครบสำหรับบัญชี', 'ใบเสนอราคา ใบแจ้งหนี้ และใบกำกับภาษีในนามบริษัท'],
    ],
    pkEy: 'Sample packages', pkH: 'ตัวอย่างแพ็กเกจสำหรับองค์กร',
    pkP: 'ปรับรายการตรวจได้ตามความต้องการ ราคาขึ้นกับจำนวนพนักงานและรายการตรวจ ทักไลน์เพื่อรับใบเสนอราคาที่เหมาะกับองค์กรของท่าน',
    pkQuote: 'ขอราคาแพ็กเกจนี้',
    packages: [
      { name: 'Basic', who: 'พนักงานทั่วไป อายุน้อยกว่า 35 ปี', items: ['ความสมบูรณ์ของเม็ดเลือด (CBC)', 'น้ำตาลในเลือด (FBS)', 'ไขมันคอเลสเตอรอล และไตรกลีเซอไรด์', 'การทำงานของไต (Creatinine)', 'ตรวจปัสสาวะ (UA)'] },
      { name: 'Standard', who: 'พนักงานอายุ 35 ปีขึ้นไป', featured: true, items: ['ทุกรายการใน Basic', 'ไขมันครบชุด (HDL, LDL)', 'การทำงานของตับ (AST, ALT)', 'กรดยูริก', 'HbA1c น้ำตาลสะสม'] },
      { name: 'Executive', who: 'ผู้บริหาร / กลุ่มเสี่ยง', items: ['ทุกรายการใน Standard', 'ไทรอยด์ (TSH)', 'ไวรัสตับอักเสบบี (HBsAg, Anti-HBs)', 'สารบ่งชี้มะเร็งตามเพศ (เช่น PSA, CA-125)', 'ตรวจอุจจาระ / เลือดแฝงในอุจจาระ'] },
    ],
    pkMoreH: 'ตรวจเพิ่มตามความต้องการ',
    pkMore: ['ตรวจสุขภาพก่อนเข้าทำงาน (Pre-employment)', 'ตรวจสารเสพติดในปัสสาวะ', 'ภูมิคุ้มกันไวรัสตับอักเสบบี ก่อนพิจารณาฉีดวัคซีน', 'รายการตรวจเฉพาะตามลักษณะงาน (สอบถามได้)'],
    pkNote: '* รายการข้างต้นเป็นตัวอย่างเพื่อประกอบการพิจารณา รายการและราคาจริงยืนยันในใบเสนอราคา',
    stEy: 'How it works', stH: 'เริ่มต้นง่าย ๆ 5 ขั้นตอน',
    steps: [
      ['ทักไลน์ @medicaltrend', 'แจ้งชื่อบริษัท จำนวนพนักงาน สถานที่ และช่วงเวลาที่สะดวก'],
      ['รับใบเสนอราคา', 'เจ้าหน้าที่แนะนำแพ็กเกจที่เหมาะสมและส่งใบเสนอราคา'],
      ['นัดวันตรวจ', 'ยืนยันวัน เวลา จุดตั้งหน่วย และรายชื่อพนักงาน'],
      ['เก็บตัวอย่าง', 'ทีมของเราดำเนินการตามนัด จัดคิวเป็นระเบียบ ใช้เวลาไม่นาน'],
      ['รับผลตรวจ', 'ผลรายบุคคลส่งถึงพนักงาน และรายงานสรุปถึงฝ่ายบุคคล'],
    ],
    prepH: 'ข้อมูลที่ควรเตรียมเมื่อขอใบเสนอราคา',
    prep: ['ชื่อบริษัทและที่อยู่สำหรับออกเอกสาร', 'จำนวนพนักงานโดยประมาณ (แยกตามช่วงอายุ / เพศ ถ้ามี)', 'สถานที่ตรวจ: ออกหน่วยที่บริษัท หรือเข้ารับบริการที่สาขา', 'ช่วงวันที่สะดวก และงบประมาณต่อคน (ถ้ามี)', 'ชื่อและเบอร์โทรผู้ประสานงาน'],
    faqEy: 'FAQ', faqH: 'คำถามที่พบบ่อย',
    faq: [
      ['ต้องมีพนักงานกี่คนจึงออกหน่วยนอกสถานที่ได้', 'ขึ้นอยู่กับระยะทางและวันที่ตรวจ กรุณาแจ้งจำนวนพนักงานและสถานที่ทางไลน์ เจ้าหน้าที่จะแจ้งเงื่อนไขและค่าบริการออกหน่วยให้ทราบในใบเสนอราคา หากจำนวนไม่มาก พนักงานสามารถเข้ารับบริการที่สาขาได้'],
      ['ต้องงดน้ำงดอาหารหรือไม่', 'หากมีการตรวจน้ำตาลหรือไขมันในเลือด ควรงดอาหารและเครื่องดื่มอย่างน้อย 10 ชั่วโมงก่อนเจาะเลือด ดื่มน้ำเปล่าได้ เราจะส่งคำแนะนำการเตรียมตัวให้ฝ่ายบุคคลแจ้งพนักงานล่วงหน้า'],
      ['ได้รับผลตรวจเมื่อไร', 'ผลตรวจทางห้องปฏิบัติการส่วนใหญ่ออกภายใน 24–48 ชั่วโมง บางรายการอาจใช้เวลามากกว่านี้ ระยะเวลาจริงระบุในใบเสนอราคา'],
      ['ผลตรวจของพนักงานเป็นความลับหรือไม่', 'ผลรายบุคคลเป็นข้อมูลส่วนบุคคลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) ส่งถึงพนักงานโดยตรง การส่งผลรายบุคคลให้องค์กรทำตามที่ตกลงและได้รับความยินยอมจากพนักงาน ส่วนรายงานสรุปภาพรวมไม่ระบุตัวตน'],
      ['ออกใบกำกับภาษีในนามบริษัทได้หรือไม่', 'ได้ เราออกใบเสนอราคา ใบแจ้งหนี้ และใบกำกับภาษีในนามบริษัทของท่าน'],
      ['ให้บริการพื้นที่ใดบ้าง', 'เชียงใหม่ ลำพูน และพะเยา รวมถึงพื้นที่ใกล้เคียง สอบถามพื้นที่อื่นได้ทางไลน์'],
    ],
    brEy: 'Branches', brH: 'หรือให้พนักงานเข้ารับบริการที่สาขา',
    endH: 'พร้อมดูแลสุขภาพทีมของคุณ', endP: 'ทักไลน์เพื่อรับใบเสนอราคาและคำแนะนำแพ็กเกจที่เหมาะกับองค์กร',
    call: 'โทร', map: 'แผนที่',
    lineMsg: 'สวัสดีครับ/ค่ะ สนใจตรวจสุขภาพพนักงาน (Corporate Check-up) ขอใบเสนอราคา\nบริษัท: \nจำนวนพนักงาน: \nสถานที่ตรวจ: \nช่วงเวลาที่สะดวก: ',
    lineMsgPkg: (n: string) => 'สวัสดีครับ/ค่ะ สนใจตรวจสุขภาพพนักงาน แพ็กเกจ ' + n + ' ขอใบเสนอราคา\nบริษัท: \nจำนวนพนักงาน: \nสถานที่ตรวจ: ',
    company: 'บริษัท เมดิคอลเทรนด์ จำกัด',
  },
  en: {
    nav: ['Why us', 'Packages', 'How it works', 'FAQ'],
    navBook: 'Book for yourself',
    heroTag: 'Corporate Check-up · Chiang Mai · Phayao',
    heroH: 'Employee health check-ups,\nwithout the time off',
    heroP: 'Our medical technologists come to your workplace to collect samples, or your team can visit any of our 4 branches. Individual results online, plus an overview report for HR.',
    cta: 'Request a quote on LINE',
    cta2: 'See sample packages',
    heroNote: 'Replies during business hours · Quotes are free',
    facts: [['4 branches', 'Chiang Mai 3 · Phayao 1'], ['On-site', 'At your office, factory or site'], ['24–48 h', 'Most laboratory results']],
    whyEy: 'Why MedicalTrend', whyH: 'Why companies choose us',
    why: [
      ['We come to you', 'Scheduled around your shifts, with a collection point set up at your premises. No leave, no travel.'],
      ['Our own laboratory', 'Analysed by medical technologists in MedicalTrend\'s own lab, with quality control from collection to report.'],
      ['Flexible test panels', 'Packages by age, sex, job type and budget, with several tiers within one company if needed.'],
      ['Individual results online', 'Each employee receives their own clear report, with notes on any abnormal values.'],
      ['Overview for HR', 'An anonymised summary, e.g. the share of high cholesterol or blood sugar, to plan health benefits.'],
      ['Paperwork for accounting', 'Quotation, invoice and tax invoice in your company\'s name.'],
    ],
    pkEy: 'Sample packages', pkH: 'Sample corporate packages',
    pkP: 'Every panel can be adjusted. Prices depend on headcount and tests; message us on LINE for a quote tailored to your company.',
    pkQuote: 'Get a quote for this package',
    packages: [
      { name: 'Basic', who: 'General staff under 35', items: ['Complete blood count (CBC)', 'Fasting blood sugar (FBS)', 'Cholesterol and triglycerides', 'Kidney function (creatinine)', 'Urinalysis (UA)'] },
      { name: 'Standard', who: 'Staff aged 35 and over', featured: true, items: ['Everything in Basic', 'Full lipid profile (HDL, LDL)', 'Liver function (AST, ALT)', 'Uric acid', 'HbA1c'] },
      { name: 'Executive', who: 'Executives / higher-risk groups', items: ['Everything in Standard', 'Thyroid (TSH)', 'Hepatitis B (HBsAg, Anti-HBs)', 'Sex-specific tumour markers (e.g. PSA, CA-125)', 'Stool exam / occult blood'] },
    ],
    pkMoreH: 'Optional add-ons',
    pkMore: ['Pre-employment check-ups', 'Urine drug screening', 'Hepatitis B immunity before vaccination', 'Job-specific tests (ask us)'],
    pkNote: '* Sample panels for reference. Final tests and prices are confirmed in your quotation.',
    stEy: 'How it works', stH: 'Five simple steps',
    steps: [
      ['Message @medicaltrend', 'Tell us your company, headcount, location and preferred dates.'],
      ['Receive a quote', 'We recommend suitable packages and send a quotation.'],
      ['Schedule the day', 'Confirm date, time, collection point and employee list.'],
      ['Sample collection', 'Our team arrives as scheduled, with an organised, quick queue.'],
      ['Results', 'Individual results go to each employee; the summary goes to HR.'],
    ],
    prepH: 'Helpful details for your quote',
    prep: ['Company name and billing address', 'Approximate headcount (by age group / sex if available)', 'Location: on-site at your company, or at our branches', 'Preferred dates and budget per person (if any)', 'Coordinator\'s name and phone number'],
    faqEy: 'FAQ', faqH: 'Frequently asked questions',
    faq: [
      ['How many employees do you need for an on-site visit?', 'It depends on distance and date. Send us your headcount and location on LINE and we will state the on-site conditions and fee in the quote. Smaller groups can visit a branch.'],
      ['Do employees need to fast?', 'For blood sugar or lipid tests, no food or drinks for at least 10 hours before the blood draw (water is fine). We send preparation notes for HR to share in advance.'],
      ['When are results ready?', 'Most laboratory results are ready within 24–48 hours; some tests take longer. Turnaround is stated in the quote.'],
      ['Are employees\' results confidential?', 'Individual results are personal data under Thailand\'s PDPA and go to each employee directly. Sharing individual results with the company follows your agreement and the employee\'s consent; the overview report is anonymised.'],
      ['Can you issue a tax invoice to our company?', 'Yes. We issue the quotation, invoice and tax invoice in your company\'s name.'],
      ['Which areas do you cover?', 'Chiang Mai, Lamphun, Phayao and nearby areas. Ask us on LINE about other locations.'],
    ],
    brEy: 'Branches', brH: 'Or send your team to a branch',
    endH: 'Ready to look after your team', endP: 'Message us on LINE for a quote and package advice for your company.',
    call: 'Tel', map: 'Map',
    lineMsg: 'Hello, we are interested in a corporate health check-up and would like a quote.\nCompany: \nHeadcount: \nLocation: \nPreferred dates: ',
    lineMsgPkg: (n: string) => 'Hello, we are interested in the ' + n + ' corporate package and would like a quote.\nCompany: \nHeadcount: \nLocation: ',
    company: 'Medical Trend Co., Ltd.',
  },
};

const ICONS: ReactNode[] = [
  <path key="0" d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  <><path key="a" d="M9 3v6L4 18a2 2 0 0 0 1.8 3h12.4a2 2 0 0 0 1.8-3L15 9V3" /><path key="b" d="M8 3h8M7 14h10" /></>,
  <><path key="a" d="M4 6h16M4 12h10M4 18h7" /><path key="b" d="m16 16 2 2 4-4" /></>,
  <><rect key="a" x="5" y="3" width="14" height="18" rx="2" /><path key="b" d="M9 8h6M9 12h6M9 16h3" /></>,
  <><path key="a" d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  <><path key="a" d="M6 3h9l4 4v14H6z" /><path key="b" d="M14 3v5h5M9 13h7M9 17h5" /></>,
];
const Icon = ({ i }: { i: number }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[i]}</svg>
);
const LineIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5C6.48 2.5 2 6.13 2 10.6c0 4 3.55 7.36 8.35 8 .33.07.77.22.88.5.1.25.07.65.03.9l-.14.86c-.04.25-.2.99.87.54 1.07-.45 5.76-3.4 7.86-5.81C21.3 14.01 22 12.39 22 10.6c0-4.47-4.48-8.1-10-8.1Z" /></svg>
);

export default function CorporateApp() {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const c = COPY[lang];
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (l: Lang) => { try { localStorage.setItem('mt_lang', l); } catch { /* ignore */ } setLangState(l); };
  const track = (where: string) => {
    window.gtag?.('event', 'contact_line', { method: 'line', page: 'corporate', location: where });
    window.fbq?.('track', 'Contact', { content_name: 'line', content_category: 'corporate' });
  };

  const LineBtn = ({ text, where, label, light }: { text: string; where: string; label: string; light?: boolean }) => (
    <a href={lineUrl(text)} target="_blank" rel="noopener" onClick={() => track(where)} className="co-line"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 52, padding: '0 26px', borderRadius: 999, fontSize: 16, fontWeight: 700, textDecoration: 'none',
        background: light ? '#fff' : '#06C755', color: light ? '#06A045' : '#fff', boxShadow: light ? 'none' : '0 14px 30px -14px rgba(6,199,85,.75)' }}>
      <LineIcon />{label}
    </a>
  );

  return (
    <div style={{ fontFamily: font, color: '#0F2540', background: '#F6F9FC', minHeight: '100vh' }}>
      <style>{`
        .co-line:hover{filter:brightness(1.06);transform:translateY(-1px)} .co-line{transition:transform .15s ease, filter .15s ease}
        .co-nav a{color:#3D5674;text-decoration:none;font-size:14px;font-weight:500} .co-nav a:hover{color:#0B4F9E}
        @media (max-width: 760px){ .co-nav-links{display:none!important} .co-hero{padding:48px 0 56px!important} }
        details summary::-webkit-details-marker{display:none}
      `}</style>

      {/* header */}
      <header className="co-nav" style={{ position: 'sticky', top: 0, zIndex: 40, background: 'rgba(255,255,255,.9)', backdropFilter: 'blur(12px)', borderBottom: '1px solid #E2EAF3' }}>
        <div style={{ ...wrap, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, height: 68 }}>
          <a href="/" aria-label="Medical Trend Lab"><img src="/img/logo-mt-center-header.webp" alt="Medical Trend Lab" style={{ height: 40, width: 'auto', display: 'block' }} /></a>
          <nav className="co-nav-links" style={{ display: 'flex', gap: 26 }}>
            {['#why', '#packages', '#steps', '#faq'].map((h, i) => <a key={h} href={h}>{c.nav[i]}</a>)}
            <a href="/?ref=corporate">{c.navBook}</a>
          </nav>
          <div style={{ display: 'flex', background: '#EEF3F9', borderRadius: 999, padding: 3 }}>
            {(['th', 'en'] as const).map(l => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l}
                style={{ border: 0, borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: lang === l ? '#0B4F9E' : 'transparent', color: lang === l ? '#fff' : '#536C89' }}>{l.toUpperCase()}</button>
            ))}
          </div>
        </div>
      </header>

      {/* hero */}
      <section style={{ background: 'linear-gradient(150deg, #062F63 0%, #0B4F9E 60%, #106B94 100%)', color: '#fff' }}>
        <div className="co-hero" style={{ ...wrap, padding: '84px 20px 92px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))', gap: 44, alignItems: 'center' }}>
          <div>
            <span style={{ display: 'inline-block', fontSize: 13, fontWeight: 600, color: '#BFE9DF', border: '1px solid rgba(191,233,223,.4)', borderRadius: 999, padding: '6px 14px' }}>{c.heroTag}</span>
            <h1 style={{ margin: '20px 0 18px', fontSize: 'clamp(34px, 4.6vw, 56px)', lineHeight: 1.12, letterSpacing: '-.025em', whiteSpace: 'pre-line' }}>{c.heroH}</h1>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.7, color: '#C6DCF2', maxWidth: 560 }}>{c.heroP}</p>
            <div style={{ marginTop: 30, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <LineBtn text={c.lineMsg} where="hero" label={c.cta} />
              <a href="#packages" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 52, padding: '0 24px', borderRadius: 999, border: '1.5px solid rgba(255,255,255,.45)', color: '#fff', textDecoration: 'none', fontSize: 15.5, fontWeight: 600 }}>{c.cta2}</a>
            </div>
            <div style={{ marginTop: 14, fontSize: 13, color: '#93B6D6' }}>LINE {LINE_OA} · {c.heroNote}</div>
          </div>
          <div style={{ display: 'grid', gap: 14 }}>
            {c.facts.map(([a, b]) => (
              <div key={a} style={{ background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.16)', borderRadius: 18, padding: '20px 24px', display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 30, fontWeight: 700, color: '#4FE3C1', letterSpacing: '-.02em', minWidth: 150 }}>{a}</span>
                <span style={{ fontSize: 15, color: '#D8E8F7' }}>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* why */}
      <section id="why" style={{ ...wrap, padding: '84px 20px 20px', scrollMarginTop: 70 }}>
        <div style={eyebrow}>{c.whyEy}</div>
        <h2 style={h2}>{c.whyH}</h2>
        <div style={{ marginTop: 28, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 16 }}>
          {c.why.map(([t, d], i) => (
            <div key={t} style={card}>
              <div style={{ width: 48, height: 48, borderRadius: 14, background: '#EAF6F3', color: '#17A090', display: 'grid', placeItems: 'center' }}><Icon i={i} /></div>
              <h3 style={{ margin: '16px 0 8px', fontSize: 17.5 }}>{t}</h3>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: '#536C89' }}>{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* packages */}
      <section id="packages" style={{ ...wrap, padding: '72px 20px 20px', scrollMarginTop: 70 }}>
        <div style={eyebrow}>{c.pkEy}</div>
        <h2 style={h2}>{c.pkH}</h2>
        <p style={lede}>{c.pkP}</p>
        <div style={{ marginTop: 28, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 16 }}>
          {c.packages.map(p => (
            <div key={p.name} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12, border: p.featured ? '2px solid #1466C7' : card.border, position: 'relative' }}>
              {p.featured && <span style={{ position: 'absolute', top: -12, right: 20, background: '#1466C7', color: '#fff', fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 999 }}>{lang === 'th' ? 'นิยมเลือก' : 'Popular'}</span>}
              <div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{p.name}</div>
                <div style={{ fontSize: 14, color: '#17A090', fontWeight: 600, marginTop: 2 }}>{p.who}</div>
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 9, fontSize: 14.5, color: '#3D5674' }}>
                {p.items.map(it => (
                  <li key={it} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', lineHeight: 1.5 }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#17A090" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>{it}
                  </li>
                ))}
              </ul>
              <a href={lineUrl(c.lineMsgPkg(p.name))} target="_blank" rel="noopener" onClick={() => track('package-' + p.name.toLowerCase())}
                style={{ marginTop: 'auto', textAlign: 'center', padding: '12px 16px', borderRadius: 999, border: '1.5px solid #06C755', color: '#06A045', fontWeight: 700, fontSize: 14.5, textDecoration: 'none' }}>{c.pkQuote}</a>
            </div>
          ))}
        </div>
        <div style={{ ...card, marginTop: 16, background: '#F1F7FF', borderColor: '#CFE0F1' }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{c.pkMoreH}</div>
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {c.pkMore.map(x => <span key={x} style={{ fontSize: 13.5, background: '#fff', border: '1px solid #CFE0F1', borderRadius: 999, padding: '7px 14px', color: '#0B4F9E' }}>{x}</span>)}
          </div>
        </div>
        <div style={{ marginTop: 10, fontSize: 12.5, color: '#8FA6C0' }}>{c.pkNote}</div>
      </section>

      {/* steps */}
      <section id="steps" style={{ ...wrap, padding: '72px 20px 20px', scrollMarginTop: 70 }}>
        <div style={eyebrow}>{c.stEy}</div>
        <h2 style={h2}>{c.stH}</h2>
        <div style={{ marginTop: 28, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: 14 }}>
          {c.steps.map(([t, d], i) => (
            <div key={t} style={{ ...card, padding: 20 }}>
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: '#0B4F9E', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700 }}>{i + 1}</div>
              <h3 style={{ margin: '14px 0 6px', fontSize: 16 }}>{t}</h3>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#536C89' }}>{d}</p>
            </div>
          ))}
        </div>
        <div style={{ ...card, marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 20, alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{c.prepH}</div>
            <ul style={{ margin: '12px 0 0', paddingLeft: 20, fontSize: 14.5, lineHeight: 1.8, color: '#3D5674' }}>{c.prep.map(x => <li key={x}>{x}</li>)}</ul>
          </div>
          <div style={{ textAlign: 'center' }}><LineBtn text={c.lineMsg} where="steps" label={c.cta} /></div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" style={{ ...wrap, padding: '72px 20px 20px', scrollMarginTop: 70 }}>
        <div style={eyebrow}>{c.faqEy}</div>
        <h2 style={h2}>{c.faqH}</h2>
        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 860 }}>
          {c.faq.map(([q, a], i) => (
            <div key={q} style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <button onClick={() => setFaqOpen(faqOpen === i ? null : i)} aria-expanded={faqOpen === i}
                style={{ width: '100%', textAlign: 'left', border: 0, background: 'transparent', padding: '18px 22px', fontSize: 15.5, fontWeight: 600, color: '#0F2540', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: 16, fontFamily: 'inherit' }}>
                {q}<span aria-hidden="true" style={{ color: '#0B4F9E', fontSize: 20, lineHeight: 1 }}>{faqOpen === i ? '−' : '+'}</span>
              </button>
              {faqOpen === i && <p style={{ margin: 0, padding: '0 22px 18px', fontSize: 14.5, lineHeight: 1.7, color: '#536C89' }}>{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* branches */}
      <section style={{ ...wrap, padding: '72px 20px 20px' }}>
        <div style={eyebrow}>{c.brEy}</div>
        <h2 style={h2}>{c.brH}</h2>
        <div style={{ marginTop: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(250px, 100%), 1fr))', gap: 14 }}>
          {BRANCH_IDS.map(id => {
            const b = BRANCH_INFO[id]; const k = lang === 'th' ? 0 : 1;
            return (
              <div key={id} style={{ ...card, padding: 20 }}>
                <div style={{ fontSize: 15.5, fontWeight: 700 }}>{b.name[k]}</div>
                <div style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.6, color: '#536C89' }}>{b.address[k]}</div>
                <div style={{ marginTop: 10, display: 'flex', gap: 16, fontSize: 13.5 }}>
                  <a href={'tel:' + b.phone.replace(/\s/g, '')} style={{ color: '#0B4F9E', fontWeight: 600 }}>{c.call} {b.phone}</a>
                  <a href={b.map} target="_blank" rel="noopener" style={{ color: '#0B4F9E' }}>{c.map} ↗</a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* closing CTA */}
      <section style={{ ...wrap, padding: '72px 20px 88px' }}>
        <div style={{ background: 'linear-gradient(135deg, #06C755, #04A64A)', borderRadius: 26, padding: 'clamp(28px, 5vw, 48px)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ maxWidth: 560 }}>
            <h2 style={{ ...h2, margin: 0 }}>{c.endH}</h2>
            <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.6, color: '#E6FFF0' }}>{c.endP}</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <LineBtn text={c.lineMsg} where="footer" label={c.cta} light />
            <span style={{ fontSize: 14, fontWeight: 600 }}>LINE {LINE_OA} · <a href="tel:0952472631" style={{ color: '#fff' }}>095 247 2631</a></span>
          </div>
        </div>
      </section>

      <footer style={{ background: '#062F63', color: '#9FC2E0', fontSize: 13 }}>
        <div style={{ ...wrap, padding: '26px 20px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span>© {new Date().getFullYear()} {c.company}</span>
          <span style={{ display: 'flex', gap: 18 }}>
            <a href="/" style={{ color: '#9FC2E0' }}>lab.medicaltrend.stream</a>
            <a href="#cookie-settings" style={{ color: '#9FC2E0' }}>{lang === 'th' ? 'ตั้งค่าคุกกี้' : 'Cookie settings'}</a>
          </span>
        </div>
      </footer>

      <ChatButtons page="corporate" lang={lang}
        text={lang === 'th' ? 'สวัสดีครับ/ค่ะ สอบถามการตรวจสุขภาพพนักงาน (Corporate Check-up)' : 'Hello, I would like to ask about corporate health check-ups'} />
    </div>
  );
}
