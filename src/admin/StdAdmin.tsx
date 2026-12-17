// Booking Console → "HIV / STD": the HIV & STD section of the booking page (packages and STI PCR prices).
// Edits are a draft until "บันทึก"; the Worker validates and stores them (worker/stdAdmin.ts).
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Catalog } from '../../shared/catalog';
import { TIER_CAPS } from '../../shared/std';
import { BUILTIN_STD_IDS, DEFAULT_STD_CONFIG, validateStdConfig, type StdConfig, type StdPackage, type StdText } from '../../shared/stdConfig';
import { api, type ApiError, type StdSetting } from './api';

const fmt = (n: number) => '฿' + n.toLocaleString('en-US');
const thDateTime = (iso: string) => new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
const card: CSSProperties = { background: '#fff', border: '1px solid #E4ECF5', borderRadius: 18, padding: 20 };
const btn: CSSProperties = { border: '1.5px solid #CFE0F1', background: '#fff', color: '#0B4F9E', fontSize: 12, fontWeight: 700, padding: '7px 12px', borderRadius: 999, cursor: 'pointer' };
const input: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1.5px solid #DFE8F2', borderRadius: 11, padding: '9px 12px', fontSize: 13, color: '#0F2540', background: '#fff', fontFamily: 'inherit' };
const label: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: '#7C93AD', fontWeight: 600 };

const ERRORS: Record<string, string> = {
  name: 'กรุณาใส่ชื่อแพ็กเกจทุกรายการ', name_duplicate: 'ชื่อแพ็กเกจซ้ำกัน', name_reserved: 'ชื่อนี้สงวนไว้สำหรับ STI PCR',
  price: 'กรุณาใส่ราคา (หรือรหัสใน Master Price List) ให้ทุกแพ็กเกจ', sti_prices: 'กรุณาใส่ราคา STI PCR ให้ครบทั้ง 4 ช่วง',
  includes_loop: 'แพ็กเกจสองรายการรวมกันและกันไม่ได้', too_many: 'มีแพ็กเกจได้ไม่เกิน 12 รายการ', id: 'ข้อมูลแพ็กเกจไม่ถูกต้อง กรุณารีเฟรช',
  builtin_missing: 'ลบแพ็กเกจหลักไม่ได้ (ปิดการแสดงแทน)', packages: 'ข้อมูลไม่ถูกต้อง',
};
const TIER_LABELS = TIER_CAPS.map((c, i) => (i === 0 ? '1' : TIER_CAPS[i - 1] + 1) + '–' + c + ' เชื้อ');
const newId = () => 'x' + Math.random().toString(36).slice(2, 8);
const blankText = (): StdText => ({ sub: '', tat: '', items: [], sample: '' });

export default function StdAdmin({ toast }: { toast: (m: string) => void }) {
  const [setting, setSetting] = useState<StdSetting | null>(null);
  const [draft, setDraft] = useState<StdConfig | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const apply = (s: StdSetting) => { setSetting(s); setDraft(structuredClone(s.config)); };
  const load = () => { setErr(''); api.std().then(apply).catch(e => setErr((e as ApiError).code || 'network')); };
  useEffect(() => { load(); api.catalog().then(setCat).catch(() => setCat(null)); }, []);

  // Sheet retail prices by code (PAC-xx packages and single tests) for linked packages.
  const sheet = useMemo(() => {
    const m = new Map<string, { name: string; price: number }>();
    for (const t of cat?.tests ?? []) if (t.id) m.set(t.id.toUpperCase(), { name: t.n, price: t.p });
    for (const p of cat?.pacs ?? []) if (p.id) m.set(p.id.toUpperCase(), { name: p.name, price: p.price });
    return m;
  }, [cat]);

  if (!setting || !draft) {
    return <div style={{ ...card, textAlign: 'center', fontSize: 13, color: err ? '#A3242A' : '#7C93AD' }}>{err ? <>โหลดไม่สำเร็จ ({err}) <button onClick={load} style={btn}>ลองใหม่</button></> : 'กำลังโหลด…'}</div>;
  }

  const check = validateStdConfig(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(setting.config);
  const setPkg = (id: string, fn: (p: StdPackage) => StdPackage) => setDraft(d => d && ({ ...d, packages: d.packages.map(p => (p.id === id ? fn(p) : p)) }));
  const move = (i: number, by: number) => setDraft(d => {
    if (!d) return d;
    const ps = [...d.packages]; const j = i + by;
    if (j < 0 || j >= ps.length) return d;
    [ps[i], ps[j]] = [ps[j], ps[i]];
    return { ...d, packages: ps };
  });
  const add = () => {
    const id = newId();
    setDraft(d => d && ({ ...d, packages: [...d.packages, { id, name: '', active: true, featured: false, code: null, price: 0, includes: [], includesSti: false, th: blankText(), en: blankText() }] }));
    setOpen(id);
  };
  const remove = (p: StdPackage) => {
    if (!confirm('ลบแพ็กเกจ "' + (p.name || 'ใหม่') + '"?\n(มีผลหลังกดบันทึก)')) return;
    setDraft(d => d && ({ ...d, packages: d.packages.filter(x => x.id !== p.id).map(x => ({ ...x, includes: x.includes.filter(i => i !== p.id) })) }));
  };
  const save = async () => {
    if (!check.ok || !dirty) return;
    if (!confirm('บันทึกการตั้งค่า HIV / STD?\nหน้าจองจะเปลี่ยนภายในไม่กี่วินาที · การจองเดิมยังคงราคาเดิม')) return;
    setBusy(true);
    try { apply(await api.saveStd(check.config)); toast('บันทึกการตั้งค่า HIV / STD แล้ว'); }
    catch (e) { toast('บันทึกไม่สำเร็จ (' + (ERRORS[(e as ApiError).code] || (e as ApiError).code || 'network') + ')'); }
    finally { setBusy(false); }
  };
  const reset = async () => {
    if (!confirm('คืนค่าเริ่มต้นของระบบทั้งหมด? (แพ็กเกจที่เพิ่มเองจะหายไป)')) return;
    setBusy(true);
    try { apply(await api.resetStd()); toast('คืนค่าเริ่มต้นแล้ว'); }
    catch (e) { toast('บันทึกไม่สำเร็จ (' + ((e as ApiError).code || 'network') + ')'); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, animation: 'fadeUp .25s ease both', maxWidth: 960 }}>
      {/* save bar */}
      <div style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', position: 'sticky', top: 8, zIndex: 5 }}>
        <div style={{ fontSize: 12.5, color: '#536C89' }}>
          {setting.isDefault ? 'ใช้ค่าเริ่มต้นของระบบ' : 'แก้ไขล่าสุด ' + thDateTime(setting.updatedAt!) + ' · ' + (setting.updatedBy || '')}
          {dirty && <b style={{ color: '#A26A00' }}> · มีการแก้ไขที่ยังไม่บันทึก</b>}
          {!check.ok && <div role="alert" style={{ color: '#A3242A', marginTop: 4 }}>{ERRORS[check.error] || check.error}</div>}
        </div>
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!setting.isDefault && <button onClick={reset} disabled={busy} style={{ ...btn, color: '#536C89', borderColor: '#DFE8F2' }}>คืนค่าเริ่มต้น</button>}
          {dirty && <button onClick={() => setDraft(structuredClone(setting.config))} disabled={busy} style={{ ...btn, color: '#536C89', borderColor: '#DFE8F2' }}>ยกเลิกการแก้ไข</button>}
          <button onClick={save} disabled={!check.ok || !dirty || busy}
            style={{ ...btn, background: check.ok && dirty && !busy ? '#1466C7' : '#B9CDE3', borderColor: 'transparent', color: '#fff', padding: '9px 18px', cursor: check.ok && dirty && !busy ? 'pointer' : 'default' }}>
            {busy ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>
        </span>
      </div>

      {/* packages */}
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>แพ็กเกจ HIV / STD</div>
          <div style={{ fontSize: 11.5, color: '#7C93AD' }}>เรียงตามลำดับที่แสดงบนหน้าจอง · ใช้ ▲▼ เพื่อจัดลำดับ</div>
        </div>
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {draft.packages.map((p, i) => {
            const linked = p.code ? sheet.get(p.code.toUpperCase()) : undefined;
            const shown = linked?.price ?? p.price;
            const isOpen = open === p.id;
            return (
              <div key={p.id} style={{ border: '1.5px solid ' + (isOpen ? '#9CC0E8' : '#E4ECF5'), borderRadius: 14, background: p.active ? '#fff' : '#F7F9FC' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'flex', flexDirection: 'column' }}>
                    <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="เลื่อนขึ้น" style={arrow(i === 0)}>▲</button>
                    <button onClick={() => move(i, 1)} disabled={i === draft.packages.length - 1} aria-label="เลื่อนลง" style={arrow(i === draft.packages.length - 1)}>▼</button>
                  </span>
                  <span style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <b style={{ fontSize: 14, color: p.active ? '#0F2540' : '#8FA6C0' }}>{p.name || '(ยังไม่ตั้งชื่อ)'}</b>
                    {p.featured && <span style={pill('#0B6E60', '#DFF5F0')}>แนะนำ</span>}
                    {!p.active && <span style={pill('#7C93AD', '#EEF3F9')}>ซ่อนอยู่</span>}
                    {p.code && <span style={pill('#0B4F9E', '#EAF3FF')}>{p.code}</span>}
                    <div style={{ fontSize: 12, color: '#7C93AD', marginTop: 2 }}>{p.th.sub || p.en.sub}</div>
                  </span>
                  <b style={{ fontSize: 14, color: '#0B4F9E' }}>{shown ? fmt(shown) : '—'}</b>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#536C89', cursor: 'pointer' }}>
                    <input type="checkbox" checked={p.active} onChange={e => setPkg(p.id, x => ({ ...x, active: e.target.checked }))} /> แสดง
                  </label>
                  <button onClick={() => setOpen(isOpen ? null : p.id)} style={btn}>{isOpen ? 'ปิด' : 'แก้ไข'}</button>
                </div>
                {isOpen && <PackageEditor p={p} all={draft.packages} linked={linked} onChange={fn => setPkg(p.id, fn)}
                  onDelete={BUILTIN_STD_IDS.includes(p.id) ? null : () => remove(p)} />}
              </div>
            );
          })}
        </div>
        {draft.packages.length < 12 && <button onClick={add} style={{ ...btn, marginTop: 12 }}>+ เพิ่มแพ็กเกจ</button>}
      </div>

      {/* STI PCR */}
      <div style={card}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>STI PCR · เลือกเชื้อเอง</div>
        <div style={{ marginTop: 4, fontSize: 12.5, color: '#536C89' }}>ราคาตามจำนวนเชื้อที่ลูกค้าเลือก (รายการเชื้อ 14 ชนิดคงที่) · ช่วง 12–14 เชื้อ คือราคา STI PCR 14 บนหน้า /std ด้วย</div>
        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          {draft.sti.prices.map((v, i) => (
            <label key={i} style={label}>{TIER_LABELS[i]}
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#0F2540' }}>฿
                <input inputMode="numeric" value={v || ''} onChange={e => { const n = Number(e.target.value.replace(/[^\d]/g, '')); setDraft(d => d && ({ ...d, sti: { ...d.sti, prices: d.sti.prices.map((x, j) => (j === i ? n : x)) } })); }} style={{ ...input, fontWeight: 600, textAlign: 'right' }} />
              </span>
            </label>
          ))}
        </div>
        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
          <label style={label}>คำอธิบาย (ไทย)<textarea rows={2} value={draft.sti.th.desc} onChange={e => setDraft(d => d && ({ ...d, sti: { ...d.sti, th: { desc: e.target.value } } }))} style={{ ...input, resize: 'vertical' }} /></label>
          <label style={label}>Description (English)<textarea rows={2} value={draft.sti.en.desc} onChange={e => setDraft(d => d && ({ ...d, sti: { ...d.sti, en: { desc: e.target.value } } }))} style={{ ...input, resize: 'vertical' }} /></label>
        </div>
      </div>

      <div style={{ fontSize: 12, color: '#7C93AD', lineHeight: 1.7, padding: '0 4px' }}>
        • ราคาใหม่มีผลกับการจองใหม่ทันทีหลังบันทึก ทั้งหน้าหลักและหน้า /std · การจองที่มีอยู่แล้วยังคงราคาเดิม<br />
        • แพ็กเกจหลัก 4 รายการ (Basic, Complete, Complete + HPV, Early Detection) ลบไม่ได้ เพราะหน้า /std ใช้อยู่ แต่ซ่อนจากหน้าหลักได้<br />
        • หน้า /std ใช้ราคาจากที่นี่ แต่ข้อความบนหน้านั้นยังเป็นข้อความเดิม
      </div>
    </div>
  );
}

function PackageEditor({ p, all, linked, onChange, onDelete }: {
  p: StdPackage; all: StdPackage[]; linked: { name: string; price: number } | undefined;
  onChange: (fn: (p: StdPackage) => StdPackage) => void; onDelete: (() => void) | null;
}) {
  const set = <K extends keyof StdPackage>(k: K, v: StdPackage[K]) => onChange(x => ({ ...x, [k]: v }));
  const setText = (lang: 'th' | 'en', k: keyof StdText, v: string) =>
    onChange(x => ({ ...x, [lang]: { ...x[lang], [k]: k === 'items' ? v.split('\n') : v } }));
  const others = all.filter(o => o.id !== p.id);
  const def = DEFAULT_STD_CONFIG.packages.find(d => d.id === p.id);
  return (
    <div style={{ borderTop: '1px solid #EEF3F9', padding: '14px 14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <label style={label}>ชื่อแพ็กเกจ (แสดงบนการ์ด และเป็นชื่อรายการในการจอง)
          <input value={p.name} maxLength={60} onChange={e => set('name', e.target.value)} placeholder="เช่น Basic" style={input} />
        </label>
        <label style={label}>รหัสใน Master Price List (ถ้ามี)
          <input value={p.code ?? ''} maxLength={24} onChange={e => set('code', e.target.value.toUpperCase() || null)} placeholder="เช่น PAC-30" style={input} />
          {p.code && <span style={{ fontSize: 11.5, fontWeight: 500, color: linked ? '#0F7A6B' : '#A26A00' }}>{linked ? 'ราคาจากชีต ' + fmt(linked.price) + ' · ' + linked.name : 'ไม่พบรหัสนี้ในชีต · ใช้ราคาที่กรอก'}</span>}
        </label>
        <label style={label}>{p.code && linked ? 'ราคาสำรอง (ใช้เมื่อชีตไม่มีรหัสนี้)' : 'ราคา (บาท)'}
          <input inputMode="numeric" value={p.price || ''} onChange={e => set('price', Number(e.target.value.replace(/[^\d]/g, '')))} style={{ ...input, textAlign: 'right', fontWeight: 600 }} />
        </label>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
        <input type="checkbox" checked={p.featured} onChange={e => set('featured', e.target.checked)} /> แสดงป้าย "แนะนำ / Recommended"
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        {(['th', 'en'] as const).map(lang => (
          <div key={lang} style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#F7FAFD', borderRadius: 12, padding: 12 }}>
            <b style={{ fontSize: 12.5, color: '#0B4F9E' }}>{lang === 'th' ? 'ภาษาไทย' : 'English'}</b>
            <Field l={lang === 'th' ? 'คำอธิบายสั้น' : 'Short description'}><input value={p[lang].sub} maxLength={160} onChange={e => setText(lang, 'sub', e.target.value)} style={input} /></Field>
            <Field l={lang === 'th' ? 'ระยะเวลารอผล' : 'Turnaround'}><input value={p[lang].tat} maxLength={60} onChange={e => setText(lang, 'tat', e.target.value)} placeholder={lang === 'th' ? 'เช่น รู้ผลใน 3 วัน' : 'e.g. Results in 3 days'} style={input} /></Field>
            <Field l={lang === 'th' ? 'รายการที่ตรวจ (บรรทัดละ 1 รายการ)' : 'Tests included (one per line)'}>
              <textarea rows={5} value={p[lang].items.join('\n')} onChange={e => setText(lang, 'items', e.target.value)} style={{ ...input, resize: 'vertical' }} />
            </Field>
            <Field l={lang === 'th' ? 'ตัวอย่างที่ใช้' : 'Sample'}><input value={p[lang].sample} maxLength={160} onChange={e => setText(lang, 'sample', e.target.value)} style={input} /></Field>
          </div>
        ))}
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#536C89' }}>แพ็กเกจนี้รวมรายการต่อไปนี้อยู่แล้ว (ลูกค้าจะเลือกซ้ำไม่ได้)</div>
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: '8px 18px', fontSize: 13 }}>
          {others.map(o => (
            <label key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={p.includes.includes(o.id)} disabled={o.includes.includes(p.id)}
                onChange={e => set('includes', e.target.checked ? [...p.includes, o.id] : p.includes.filter(x => x !== o.id))} />
              {o.name || '(ยังไม่ตั้งชื่อ)'}
            </label>
          ))}
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={p.includesSti} onChange={e => set('includesSti', e.target.checked)} /> STI PCR 14 เชื้อ (ทุกขนาด)
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        {def ? <button onClick={() => onChange(() => ({ ...structuredClone(def), active: p.active }))} style={{ ...btn, color: '#536C89', borderColor: '#DFE8F2' }}>ใช้ข้อความ/ราคาเริ่มต้นของแพ็กเกจนี้</button> : <span />}
        {onDelete && <button onClick={onDelete} style={{ ...btn, color: '#A3242A', borderColor: '#F0C9CB' }}>ลบแพ็กเกจนี้</button>}
      </div>
    </div>
  );
}

const Field = ({ l, children }: { l: string; children: ReactNode }) => <label style={label}>{l}{children}</label>;
const arrow = (off: boolean): CSSProperties => ({ border: 0, background: 'transparent', fontSize: 10, lineHeight: 1.1, padding: '1px 4px', color: off ? '#D5DFEA' : '#536C89', cursor: off ? 'default' : 'pointer' });
const pill = (color: string, bg: string): CSSProperties => ({ marginLeft: 8, fontSize: 10.5, fontWeight: 700, color, background: bg, padding: '2px 8px', borderRadius: 999, verticalAlign: 'middle' });
