// Company holidays / closures from GET /api/closures (set in the Booking Console → วันหยุด).
// Until they arrive no day is closed; the booking API refuses closed days either way (date_closed).
import { useEffect, useState } from 'react';
import { validateClosures, type Closure } from '../shared/closures';

let cached: Closure[] | null = null;
let pending: Promise<Closure[]> | null = null;

function fetchClosures(): Promise<Closure[]> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch('/api/closures').then(r => r.json())
    .then(raw => { const v = validateClosures(raw); cached = v.ok ? v.items : []; return cached; })
    .catch(() => { pending = null; return []; });
  return pending;
}

export function useClosures(): Closure[] {
  const [list, setList] = useState<Closure[]>(cached ?? []);
  useEffect(() => { let live = true; fetchClosures().then(l => { if (live) setList(l); }); return () => { live = false; }; }, []);
  return list;
}
