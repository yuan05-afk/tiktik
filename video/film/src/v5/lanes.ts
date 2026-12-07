// Lane data shared by the Mars illustration and the real brake trace, so one can cut onto the other.
import brake from '../data/brake.json';
import hog from '../data/hog.json';
import type { Iv, Lane } from './kit';

// One geometry for every three-lane picture in the film.
export const G = { x: 140, labelW: 470, w: 1290, y: 430, rowH: 140, barH: 56 };

type BL = { thread: string; role: string; prio: number; iv: Iv[] };
const BLANES = (brake as unknown as { lanes: BL[] }).lanes;
const by = (role: string) => BLANES.find((l) => l.role === role)!;
export const VICTIM = by('victim'), INTERFERER = by('interference'), HOLDER = by('holder');
export const BRAKE_DOMAIN: [number, number] = [-1.5, 26.5];
export const REAL: Lane[] = [
  { label: VICTIM.thread, sub: `priority ${VICTIM.prio} · brake controller`, iv: VICTIM.iv, mono: true },
  { label: INTERFERER.thread, sub: `priority ${INTERFERER.prio} · telemetry`, iv: INTERFERER.iv, mono: true },
  { label: HOLDER.thread, sub: `priority ${HOLDER.prio} · logger`, iv: HOLDER.iv, mono: true },
];

// Illustration of the 1997 inversion in the same three rows (designed, not data). Domain 0..10.
export const MARS_DOMAIN: [number, number] = [0, 10];
export const MARS: Lane[] = [
  { label: 'High priority', sub: 'data bus task', iv: [[2.4, 2.8, 'RUNNING'], [2.8, 10, 'SEM']] },
  { label: 'Medium', sub: 'communications task', iv: [[3.2, 10, 'RUNNING']] },
  { label: 'Low priority', sub: 'weather data task', iv: [[0.3, 2.4, 'RUNNING'], [2.4, 2.8, 'READY'], [2.8, 3.2, 'RUNNING'], [3.2, 10, 'READY']] },
];
/** The same three tasks with priority inheritance: Low runs at High's priority until it releases the lock. */
export const MARS_FIXED: Lane[] = [
  { label: 'High priority', sub: 'data bus task', iv: [[2.4, 2.8, 'RUNNING'], [2.8, 3.8, 'SEM'], [3.8, 5.0, 'RUNNING']] },
  { label: 'Medium', sub: 'communications task', iv: [[3.2, 5.0, 'READY'], [5.0, 10, 'RUNNING']] },
  { label: 'Low priority', sub: 'inherits High until it unlocks', iv: [[0.3, 2.4, 'RUNNING'], [2.4, 2.8, 'READY'], [2.8, 3.8, 'RUNNING'], [5.0, 10, 'READY']] },
];

type HL = { thread: string; role: string; prio: number; iv: Iv[] };
const HLANES = (hog as unknown as { lanes: HL[]; measured_s: number; blame: { interference: Array<{ thread: string; prio: number; ran_ns: number }> } });
export const HOG = HLANES;
export const NET: Lane[] = HLANES.lanes.map((l) => ({ label: l.thread, sub: l.role === 'victim' ? `priority ${l.prio} · network stack` : `priority ${l.prio} · busy loop`, iv: l.iv, mono: true }));
export const NET_DOMAIN: [number, number] = [-0.35, 2.65];
