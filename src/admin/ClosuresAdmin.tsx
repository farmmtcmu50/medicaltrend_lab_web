// Booking Console → "วันหยุด": company holidays / closures. Every branch and home collection, or chosen
// branches and/or home collection. The booking pages hide those days and the Worker refuses bookings on them.
import { useEffect, useState, type CSSProperties } from 'react';
import { BRANCH_NAMES, branchArea } from '../../shared/admin';
import { BRANCH_IDS, type BranchId } from '../../shared/catalog';
import type { Closure } from '../../shared/closures';
import { api, ApiError, type ClosuresSetting } from './api';

const bkkToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const thDate = (ymd: string) => new Date(ymd + 'T00:00:00+07:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
const thDateTime = (iso: string) => new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
const card: CSSProperties = { background: '#fff', border: '1px solid #E4ECF5', borderRadius: 18, padding: 20 };
const input: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1.5px solid #DFE8F2', borderRadius: 11, padding: '9px 12px', fontSize: 13, color: '#0F2540', background: '#fff', fontFamily: 'inherit' };
const label: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: '#7C93AD', fontWeight: 600 };
const btn: CSSProperties = { border: '1.5px solid #CFE0F1', background: '#fff', color: '#0B4F9E', fontSize: 12, fontWeight: 700, padding: '7px 12px', borderRadius: 999, cursor: 'pointer' };
const ERRORS: Record<string, string> = { date: 'วันที่ไม่ถูกต้อง', range: 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม', scope: 'กรุณาเลือกสาขาหรือเจาะเลือดถึงบ้านอย่างน้อย 1 รายการ', too_many: 'มีวันหยุดมากเกินไป' };

interface Form { id: string | null; from: string; to: string; all: boolean; branches: BranchId[]; home: boolean; th: string; en: string }
const blank = (): Form => ({ id: null, from: '', to: '', all: true, branches: [], home: false, th: '', en: '' });

export const closureScope = (c: Closure) =>
  c.all ? 'ทุกสาขา + เจาะเลือดถึงบ้าน' : [...c.branches.map(b => branchArea(b)), ...(c.home ? ['เจาะเลือดถึงบ้าน'] : [])].join(', ');
const range = (c: { from: string; to: string }) => (c.from === c.to ? thDate(c.from) : thDate(c.from) + ' – ' + thDate(c.to));
const days = (c: { from: string; to: string }) => Math.round((Date.parse(c.to) - Date.parse(c.from)) / 86400000) + 1;

export default function ClosuresAdmin({ toast }: { toast: (m: string) => void }) {
  const [setting, setSetting] = useState<ClosuresSetting | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const load = () => { setErr(''); api.closures().then(setSetting).catch(e => setErr((e as ApiError).code || 'network')); };
  useEffect(load, []);

  if (!setting) return <div style={{ ...card, textAlign: 'center', fontSize: 13, color: err ? '#A3242A' : '#7C93AD' }}>{err ? <>โหลดไม่สำเร็จ ({err}) <button onClick={load} style={btn}>ลองใหม่</button></> : 'กำลังโหลด…'}</div>;

  const today = bkkToday();
  const upcoming = setting.items.filter(c => c.to >= today);
  const past = setting.items.filter(c => c.to < today).reverse();
  const to = form.to || form.from;
  const formError = !form.from ? '' : to < form.from ? ERRORS.range : !form.all && !form.home && !form.branches.length ? ERRORS.scope : '';
  const canSave = !!form.from && !formError && !busy;

  const save = async (items: Closure[], msg: string) => {
    setBusy(true);
    try { setSetting(await api.saveClosures(items)); toast(msg); return true; }
    catch (e) { toast('บันทึกไม่สำเร็จ (' + (ERRORS[(e as ApiError).code] || (e as ApiError).code || 'network') + ')'); return false; }
    finally { setBusy(false); }
  };

  // Bookings already made inside the closure (they are not moved automatically).
  const existing = async (c: Form & { to: string }) => {
    try {
      const { rows } = await api.calendar({}, c.from, c.to);
      return rows.filter(r => r.status !== 'cancelled' && (c.all || (r.mode === 'home' ? c.home : c.branches.includes(r.branch as BranchId)))).length;
    } catch { return 0; }
  };

  const submit = async () => {
    if (!canSave) return;
    const item: Closure = { id: form.id ?? '', from: form.from, to, all: form.all, branches: form.all ? [] : form.branches, home: form.all || form.home, th: form.th.trim(), en: form.en.trim() };
    const n = await existing({ ...form, to });
    if (!confirm((form.id ? 'บันทึกการแก้ไขวันหยุด' : 'เพิ่มวันหยุด') + '\n' + range(item) + '\n' + closureScope(item) +
      (n ? '\n\n⚠ มีนัดที่จองไว้แล้ว ' + n + ' รายการในช่วงนี้ ระบบไม่เลื่อนให้อัตโนมัติ กรุณาติดต่อลูกค้าเพื่อเลื่อนนัด' : ''))) return;
    const items = form.id ? setting.items.map(c => (c.id === form.id ? item : c)) : [...setting.items, item];
    if (await save(items, form.id ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มวันหยุดแล้ว')) setForm(blank());
  };
  const remove = (c: Closure) => {
    if (!confirm('ลบวันหยุด ' + range(c) + ' (' + closureScope(c) + ')?\nหน้าจองจะเปิดให้จองวันนั้นอีกครั้ง')) return;
    save(setting.items.filter(x => x.id !== c.id), 'ลบวันหยุดแล้ว');
    if (form.id === c.id) setForm(blank());
  };
  const edit = (c: Closure) => { setForm({ ...c, id: c.id }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleBranch = (b: BranchId) => setForm(f => ({ ...f, branches: f.branches.includes(b) ? f.branches.filter(x => x !== b) : [...f.branches, b] }));

  const Row = ({ c, faded }: { c: Closure; faded?: boolean }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 4px', borderBottom: '1px solid #EEF3F9', flexWrap: 'wrap', opacity: faded ? 0.6 : 1 }}>
      <span style={{ flex: '1 1 240px', minWidth: 0 }}>
        <b style={{ fontSize: 14 }}>{range(c)}</b>{days(c) > 1 && <span style={{ fontSize: 12, color: '#7C93AD' }}> · {days(c)} วัน</span>}
        <div style={{ fontSize: 12.5, color: '#536C89', marginTop: 2 }}>{closureScope(c)}{c.th ? ' · ' + c.th : ''}</div>
      </span>
      {c.from <= today && today <= c.to && <span style={{ fontSize: 11, fontWeight: 700, color: '#A3242A', background: '#FDECEC', padding: '3px 9px', borderRadius: 999 }}>วันนี้</span>}
      {!faded && <button onClick={() => edit(c)} disabled={busy} style={btn}>แก้ไข</button>}
      <button onClick={() => remove(c)} disabled={busy} style={{ ...btn, color: '#A3242A', borderColor: '#F0C9CB' }}>ลบ</button>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, animation: 'fadeUp .25s ease both', maxWidth: 860 }}>
      <div style={card}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{form.id ? 'แก้ไขวันหยุด' : 'เพิ่มวันหยุด / งดรับจอง'}</div>
        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <label style={label}>วันที่เริ่ม<input type="date" value={form.from} min={today} onChange={e => setForm({ ...form, from: e.target.value, to: form.to && form.to < e.target.value ? '' : form.to })} style={input} /></label>
          <label style={label}>ถึงวันที่ (เว้นว่างถ้าหยุดวันเดียว)<input type="date" value={form.to} min={form.from || today} onChange={e => setForm({ ...form, to: e.target.value })} style={input} /></label>
        </div>

        <div style={{ marginTop: 14, fontSize: 12, fontWeight: 700, color: '#536C89' }}>มีผลกับ</div>
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" name="scope" checked={form.all} onChange={() => setForm({ ...form, all: true })} /> <b>ทุกสาขา</b> และเจาะเลือดถึงบ้าน
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" name="scope" checked={!form.all} onChange={() => setForm({ ...form, all: false })} /> <b>เลือกเฉพาะ</b>
          </label>
          {!form.all && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', paddingLeft: 26 }}>
              {BRANCH_IDS.map(b => (
                <label key={b} style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.branches.includes(b)} onChange={() => toggleBranch(b)} /> {BRANCH_NAMES[b]}
                </label>
              ))}
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={form.home} onChange={e => setForm({ ...form, home: e.target.checked })} /> เจาะเลือดถึงบ้าน
              </label>
            </div>
          )}
        </div>

        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <label style={label}>เหตุผลที่แสดงให้ลูกค้า (ไทย · ไม่บังคับ)<input value={form.th} maxLength={120} onChange={e => setForm({ ...form, th: e.target.value })} placeholder="เช่น วันขึ้นปีใหม่" style={input} /></label>
          <label style={label}>Reason (English · optional)<input value={form.en} maxLength={120} onChange={e => setForm({ ...form, en: e.target.value })} placeholder="e.g. New Year's Day" style={input} /></label>
        </div>
        {formError && <div role="alert" style={{ marginTop: 10, fontSize: 12.5, color: '#A3242A' }}>{formError}</div>}
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          {form.id && <button onClick={() => setForm(blank())} disabled={busy} style={{ ...btn, color: '#536C89', borderColor: '#DFE8F2' }}>ยกเลิกการแก้ไข</button>}
          <button onClick={submit} disabled={!canSave}
            style={{ ...btn, background: canSave ? '#1466C7' : '#B9CDE3', borderColor: 'transparent', color: '#fff', padding: '9px 18px', cursor: canSave ? 'pointer' : 'default' }}>
            {busy ? 'กำลังบันทึก…' : form.id ? 'บันทึกการแก้ไข' : 'เพิ่มวันหยุด'}
          </button>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>วันหยุดที่กำหนดไว้ ({upcoming.length})</div>
          <div style={{ fontSize: 11.5, color: '#7C93AD' }}>{setting.updatedAt ? 'แก้ไขล่าสุด ' + thDateTime(setting.updatedAt) + ' · ' + (setting.updatedBy || '') : ''}</div>
        </div>
        <div style={{ marginTop: 6 }}>
          {upcoming.length ? upcoming.map(c => <Row key={c.id} c={c} />) : <div style={{ padding: '14px 4px', fontSize: 13, color: '#7C93AD' }}>ยังไม่มีวันหยุดที่กำหนด · เปิดรับจองตามเวลาทำการปกติของแต่ละสาขา</div>}
        </div>
        {past.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <button onClick={() => setShowPast(!showPast)} style={{ border: 0, background: 'transparent', color: '#7C93AD', fontSize: 12, textDecoration: 'underline', cursor: 'pointer' }}>
              {showPast ? 'ซ่อนวันหยุดที่ผ่านไปแล้ว' : 'ดูวันหยุดที่ผ่านไปแล้ว (' + past.length + ')'}
            </button>
            {showPast && past.map(c => <Row key={c.id} c={c} faded />)}
          </div>
        )}
      </div>

      <div style={{ fontSize: 12, color: '#7C93AD', lineHeight: 1.7, padding: '0 4px' }}>
        • หน้าจองทุกหน้า (หน้าแรก, /checkup, /std) ไม่ให้เลือกวันหยุด และระบบปฏิเสธการจองในวันนั้นแม้หน้าเว็บที่ลูกค้าเปิดค้างไว้จะยังไม่อัปเดต<br />
        • นัดที่จองไว้ก่อนแล้วไม่ถูกเลื่อนอัตโนมัติ ระบบแจ้งจำนวนนัดที่ชนตอนเพิ่มวันหยุด · เจ้าหน้าที่ยังเลื่อนนัดมาวันหยุดได้จากหลังบ้านหากจำเป็น<br />
        • วันหยุดที่ผ่านไปเกิน 90 วันจะถูกลบออกเมื่อมีการบันทึก
      </div>
    </div>
  );
}
