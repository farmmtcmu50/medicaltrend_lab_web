// Company holidays / closures set in the Booking Console → วันหยุด. A closure covers a date or a range and
// applies to every branch and home collection, or to chosen branches and/or home collection. The booking
// pages hide those days and the Worker refuses bookings on them (date_closed); staff can still move a booking there.
import { BRANCH_IDS, type BranchId } from './catalog';

export interface Closure {
  id: string;
  /** YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  /** Every branch and home collection. */
  all: boolean;
  branches: BranchId[];
  home: boolean;
  /** Reason shown to customers, e.g. "วันขึ้นปีใหม่" / "New Year's Day". */
  th: string;
  en: string;
}

/** The closure that stops bookings for this visit type, branch and date, if any. */
export function closureFor(list: readonly Closure[], mode: 'lab' | 'home', branch: string | null, ymd: string): Closure | null {
  return list.find(c => c.from <= ymd && ymd <= c.to &&
    (c.all || (mode === 'home' ? c.home : !!branch && (c.branches as string[]).includes(branch)))) ?? null;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const MAX_CLOSURES = 300;

export type ClosuresCheck = { ok: true; items: Closure[] } | { ok: false; error: string };

export function validateClosures(input: unknown): ClosuresCheck {
  if (!Array.isArray(input)) return { ok: false, error: 'items' };
  if (input.length > MAX_CLOSURES) return { ok: false, error: 'too_many' };
  const items: Closure[] = [];
  for (const raw of input) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const from = str(r.from, 10), to = str(r.to, 10) || from;
    if (!YMD.test(from) || !YMD.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return { ok: false, error: 'date' };
    if (to < from) return { ok: false, error: 'range' };
    const branches = Array.isArray(r.branches) ? [...new Set(r.branches.filter((b): b is BranchId => (BRANCH_IDS as readonly string[]).includes(b as string)))] : [];
    const all = r.all === true, home = r.home === true;
    if (!all && !home && !branches.length) return { ok: false, error: 'scope' };
    const id = str(r.id, 24) || 'c' + Math.random().toString(36).slice(2, 10);
    if (!/^[a-z0-9_-]{1,24}$/i.test(id)) return { ok: false, error: 'id' };
    items.push({ id, from, to, all, branches: all ? [] : branches, home: all ? true : home, th: str(r.th, 120), en: str(r.en, 120) });
  }
  items.sort((a, b) => a.from.localeCompare(b.from));
  return { ok: true, items };
}
