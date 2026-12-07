// Act 4: what QNX is (a microkernel where everything is a process talking by messages), why that lets Tiktik see
// everything, the real device session, the record-for-record match, and the storm.
import React from 'react';
import { C } from './cues';
import { DISPLAY, K, MONO, SANS } from './theme';
import { Mark, Words, clamp, expo, lerp, pop, progress, settle, tk } from './kit';
import { keys, leave, noise, velocity } from '../lib/motion';
import { Flash, Label, Src } from './fx';
import session from '../data/session.json';
import pairs from '../data/pairs.json';

export const KERNEL_A = C.how - 0.3;
export const KERNEL_OUT = C.pointed - 0.35; // hard swap under the wipe

type Box = { id: string; name: string; sub: string; x: number; y: number; at: number };
const BOXES: Box[] = [
  { id: 'disk', name: 'devb-eide', sub: 'disk driver', x: 150, y: 250, at: C.drivers - 0.05 },
  { id: 'ser', name: 'devc-ser8250', sub: 'serial driver', x: 150, y: 470, at: C.drivers + 0.12 },
  { id: 'usb', name: 'io-usb-otg', sub: 'USB driver', x: 150, y: 690, at: C.drivers + 0.29 },
  { id: 'net', name: 'io-sock', sub: 'network stack', x: 1430, y: 180, at: C.network1 - 0.05 },
  { id: 'brake', name: 'brake_ctrl', sub: 'your app', x: 1430, y: 400, at: C.app - 0.05 },
  { id: 'diag', name: 'diag_logger', sub: 'your app', x: 1430, y: 590, at: C.app + 0.12 },
  { id: 'tele', name: 'telemetry', sub: 'your app', x: 1430, y: 780, at: C.app + 0.24 },
];
const BW = 340, BH = 108;
const KX = 960, KY = 540, KS = 168;
const port = (b: Box) => ({ x: b.x < KX ? b.x + BW : b.x, y: b.y + BH / 2 });
const ROUTES: Array<[string, string, number]> = [['brake', 'net', 0], ['disk', 'diag', 0.35], ['tele', 'brake', 0.7], ['net', 'brake', 1.05], ['ser', 'tele', 1.4], ['diag', 'disk', 1.75], ['usb', 'brake', 0.2]];

const PERIOD = 2.1;
function pulse(t: number, from: Box, to: Box, phase: number, start: number) {
  if (t < start) return null;
  const u = (((t - start - phase) % PERIOD) + PERIOD) % PERIOD / PERIOD;
  if (t - start - phase < 0) return null;
  const a = port(from), b = port(to);
  const p = u < 0.5 ? u * 2 : (u - 0.5) * 2;
  const s = p < 1 ? 1 - Math.pow(1 - p, 2) : 1;
  return u < 0.5 ? { x: lerp(a.x, KX, s), y: lerp(a.y, KY, s), u } : { x: lerp(KX, b.x, s), y: lerp(KY, b.y, s), u };
}

type Seg = [string, string];
const REC = session as unknown as { duration: number; frames: Array<[number, Seg[][]]> };
const SPEED = 3;
const ROWS = 17;
const REC_A = C.runs - 0.35;
const REC_OUT = C.decoding - 0.25;

export const Kernel: React.FC<{ t: number }> = ({ t }) => {
  if (t < KERNEL_A || t > KERNEL_OUT + 0.05) return null;
  const qOut = C.because - 0.25;
  const diaA = C.because - 0.15;
  const ZK: Array<[number, number, ((x: number) => number)?]> = [[diaA, 3.2], [C.microkernel + 0.4, 2.6, settle], [C.drivers + 0.9, 1, settle], [C.listens + 0.6, 1], [REC_A + 0.45, 4.2, (x) => x * x * x]];
  const zoom = keys(t, ZK);
  // zoom blur: what a 180° shutter would smear at this zoom speed
  const zblur = Math.min(14, Math.abs(velocity(t, ZK)) / zoom * 9);
  const diaOp = progress(t, diaA, diaA + 0.25) * (1 - progress(t, REC_A + 0.2, REC_A + 0.45));
  const protect = progress(t, C.process - 0.4, C.process + 0.3, expo);
  const talk = C.talking - 0.3;
  const sees = [C.message, C.lock2, C.switch];
  const kflash = sees.reduce((m, s) => Math.max(m, 1 - clamp((t - s) / 0.35) - (t < s ? 1 : 0)), 0);
  const listen = progress(t, C.listens - 0.15, C.listens + 0.25, expo);
  const kcount = Math.floor(Math.max(0, t - talk) * 5300 + (t > C.sees ? (t - C.sees) * 21000 : 0));
  const recP = progress(t, REC_A, REC_A + 0.45, expo) * (1 - progress(t, REC_OUT, REC_OUT + 0.3, leave));
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Words t={t} words={[{ w: 'How', at: C.how - 0.05 }, { w: 'can', at: C.how + 0.1 }, { w: 'Tiktik', at: C.how + 0.3, c: K.tick }, { w: 'see', at: C.see - 0.05 }, { w: 'that?', at: C.see + 0.2 }]} x={0} y={400} size={100} display align="center" out={qOut} />
      {diaOp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: diaOp, transformOrigin: `${KX}px ${KY}px`, transform: `scale(${zoom.toFixed(4)})`, filter: zblur > 0.4 ? `blur(${zblur.toFixed(1)}px)` : undefined }}>
          {/* spokes */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            {BOXES.map((b) => {
              const p = progress(t, b.at + 0.15, b.at + 0.6, expo);
              const a = port(b);
              return <line key={b.id} x1={a.x} y1={a.y} x2={lerp(a.x, KX, p)} y2={lerp(a.y, KY, p)} stroke={K.line2} strokeWidth={3} />;
            })}
          </svg>
          {/* processes */}
          {BOXES.map((b) => {
            const p = progress(t, b.at, b.at + 0.4, pop);
            if (p <= 0) return null;
            const app = b.sub === 'your app';
            return (
              <div key={b.id} style={{ position: 'absolute', left: b.x, top: b.y, width: BW, height: BH, transform: `scale(${(0.6 + 0.4 * p).toFixed(3)})`, opacity: clamp(p * 2) }}>
                <div style={{ position: 'absolute', inset: -14 * protect, border: `2px dashed ${K.line2}`, borderRadius: 18, opacity: protect }} />
                <div style={{ position: 'absolute', inset: 0, background: K.panel, border: `2px solid ${app ? K.ink2 : K.line2}`, borderRadius: 12, padding: '18px 24px' }}>
                  <div style={{ fontFamily: MONO, fontSize: 32, fontWeight: 700, color: K.ink }}>{b.name}</div>
                  <div style={{ fontFamily: SANS, fontSize: 24, color: K.dim, marginTop: 4 }}>{b.sub}</div>
                </div>
              </div>
            );
          })}
          {protect > 0 && <div style={{ position: 'absolute', left: 150, top: 900, fontFamily: MONO, fontSize: 22, color: K.dim, opacity: protect }}>each in its own protected address space</div>}
          {/* message pulses through the kernel */}
          {ROUTES.map(([f, to, ph], i) => {
            const a = BOXES.find((b) => b.id === f)!, b = BOXES.find((x) => x.id === to)!;
            const p = pulse(t, a, b, ph, talk);
            if (!p) return null;
            const trail = [1, 2, 3].map((k) => pulse(t - k / 200, a, b, ph, talk)).filter((x): x is NonNullable<typeof x> => !!x && Math.abs(x.u - p.u) < 0.2);
            const copy = listen > 0 && p.u >= 0.5;
            return (
              <React.Fragment key={i}>
                {trail.map((q, k) => <div key={k} style={{ position: 'absolute', left: q.x - 8, top: q.y - 8, width: 16, height: 16, borderRadius: 8, background: K.ink, opacity: 0.32 - k * 0.09 }} />)}
                <div style={{ position: 'absolute', left: p.x - 9, top: p.y - 9, width: 18, height: 18, borderRadius: 9, background: K.ink, boxShadow: `0 0 0 4px ${K.bg}` }} />
                {copy && <div style={{ position: 'absolute', left: KX - 6, top: lerp(KY + KS / 2, 1000, (p.u - 0.5) * 2) - 6, width: 12, height: 12, background: K.tick }} />}
              </React.Fragment>
            );
          })}
          {/* the microkernel */}
          <div style={{ position: 'absolute', left: KX - KS / 2, top: KY - KS / 2, width: KS, height: KS, background: kflash > 0 ? `rgba(242,243,239,${(0.15 + 0.85 * kflash).toFixed(3)})` : K.bg2, border: `3px solid ${K.ink}`, borderRadius: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: kflash > 0.5 ? K.bg : K.ink }}>procnto</div>
            <div style={{ fontFamily: SANS, fontSize: 18, color: kflash > 0.5 ? K.bg : K.dim }}>microkernel</div>
            {t > talk && <div style={{ fontFamily: MONO, fontSize: 18, color: kflash > 0.5 ? K.bg : K.ink2, fontVariantNumeric: 'tabular-nums' }}>{kcount.toLocaleString('en-US')}</div>}
          </div>
          {/* every message, every lock, every switch */}
          {(['message', 'lock', 'switch'] as const).map((w, i) => {
            const p = progress(t, sees[i] - 0.05, sees[i] + 0.3, pop);
            if (p <= 0) return null;
            return <div key={w} style={{ position: 'absolute', left: KX - 330 + i * 230, top: KY - KS / 2 - 120, width: 200, textAlign: 'center', fontFamily: MONO, fontSize: 30, fontWeight: 700, color: K.ink, transform: `scale(${(0.7 + 0.3 * p).toFixed(3)})`, opacity: clamp(p * 2) }}>{['MSG', 'LOCK', 'SWITCH'][i]}</div>;
          })}
          {/* Tiktik listens */}
          {listen > 0 && (
            <>
              <div style={{ position: 'absolute', left: KX + KS / 2 - 30, top: KY - KS / 2 - 50, transform: `scale(${listen})` }}><Mark size={90} stroke={14} /></div>
              <div style={{ position: 'absolute', left: KX - 260, top: 1005, width: 520, height: 3, background: K.tick, opacity: listen }} />
              <div style={{ position: 'absolute', left: KX - 260, top: 1020, width: 520, textAlign: 'center', fontFamily: MONO, fontSize: 22, color: K.tick, opacity: listen }}>tiktik · kernel trace</div>
            </>
          )}
        </div>
      )}
      {t > diaA && t < REC_A + 0.3 && <Src t={t} a={C.drivers} b={C.listens - 0.4} right y={1000}>{'diagram · process names from the QNX 8.0 target'}</Src>}
      {/* the device session, recorded byte for byte */}
      {recP > 0 && <Rec t={t} op={recP} p={progress(t, REC_A, REC_A + 0.45, expo)} />}
      <Match t={t} />
      <Storm t={t} />
    </div>
  );
};

const sgr = (s: string) => (s === '31' ? K.late : s === '32' ? K.tick : s === '2' || s === '38;5;245' ? K.dim : K.ink2);
const Rec: React.FC<{ t: number; op: number; p: number }> = ({ t, op, p }) => {
  const local = Math.max(0, Math.min(REC.duration, (t - REC_A) * SPEED));
  let k = -1;
  for (let i = 0; i < REC.frames.length; i++) if (REC.frames[i][0] <= local) k = i;
  const lines = k < 0 ? [] : REC.frames[k][1];
  const shown = lines.slice(Math.max(0, lines.length - ROWS));
  const marks: Array<[string, number]> = [['QNX tiktik-qemu 8.0.0', REC_A + 0.7], ['QNX resource manager', C.manager - 0.2], ['/dev/tiktik', C.api1 - 0.3], ['TraceEvent()', C.api1 + 0.2], ['0 dropped', C.api1 + 0.2]];
  // the recorder splits a line into runs; join runs of one style so a highlight can span them
  const merge = (segs: Array<[string, string]>) => segs.reduce<Array<[string, string]>>((out, [x, st]) => {
    const last = out[out.length - 1];
    if (last && last[1] === st) last[0] += x; else out.push([x, st]);
    return out;
  }, []);
  const paint = (text: string, color: string, key: string) => {
    for (const [m, when] of marks) {
      const j = text.indexOf(m);
      if (j >= 0 && t >= when) {
        return (
          <span key={key}>
            <span style={{ color }}>{text.slice(0, j)}</span>
            <span style={{ color: K.bg, background: K.tick, fontWeight: 700 }}>{m}</span>
            <span style={{ color }}>{text.slice(j + m.length)}</span>
          </span>
        );
      }
    }
    return <span key={key} style={{ color }}>{text}</span>;
  };
  const sec = Math.floor(local);
  return (
    <div style={{ position: 'absolute', left: 140, top: 90, width: 1640, height: 860, background: '#0A0C0E', border: `1px solid ${K.line2}`, borderRadius: 14, overflow: 'hidden', opacity: op, transform: `scale(${(0.92 + 0.08 * p).toFixed(4)})` }}>
      <div style={{ height: 60, borderBottom: `1px solid ${K.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', fontFamily: MONO, fontSize: 22, color: K.dim }}>
        <span>host terminal · QNX 8.0 target over ssh · recorded 7 Dec 2026</span>
        <span style={{ color: K.ink, fontVariantNumeric: 'tabular-nums' }}>{`0:${String(sec).padStart(2, '0')}  ×${SPEED}`}</span>
      </div>
      <div style={{ padding: '22px 30px', fontFamily: MONO, fontSize: 25, lineHeight: 1.45, whiteSpace: 'pre' }}>
        {shown.map((segs, i) => (
          <div key={i} style={{ height: 36.2 }}>
            {merge(segs).map(([text, s], j) => paint(text, sgr(s), `${i}-${j}`))}
            {i === shown.length - 1 && local < REC.duration && Math.floor((t - REC_A) * 2.4) % 2 === 0 && <span style={{ background: K.ink }}> </span>}
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- record for record against QNX's traceprinter
type Pair = { tp: string; tp_t: string; ag: string };
const P = pairs as Pair[];
const MATCH_A = C.decoding - 0.3;
const MATCH_OUT = C.flood - 0.35;
const Match: React.FC<{ t: number }> = ({ t }) => {
  const p = progress(t, MATCH_A, MATCH_A + 0.45, expo);
  const q = progress(t, MATCH_OUT, MATCH_OUT + 0.3, leave);
  if (p <= 0 || q >= 1) return null;
  const scroll = Math.max(0, t - MATCH_A) * 5.5;
  const rowH = 52;
  const total = Math.round(19371 * progress(t, C.matches, C.event1 + 0.4, settle));
  const agShort = (s: string) => {
    const d = JSON.parse(s) as { e: string; pid: number; tid: number; prio: number };
    return `{"e":"${d.e}","pid":${d.pid},"tid":${d.tid},"prio":${d.prio}}`;
  };
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: p * (1 - q), transform: `translateY(${(-q * 60).toFixed(1)}px)` }}>
      <Label style={{ left: 140, top: 110 }}>QNX traceprinter</Label>
      <Label style={{ left: 1010, top: 110, color: K.tick }}>tiktik-agent</Label>
      <div style={{ position: 'absolute', left: 140, top: 160, width: 1640, height: 560, overflow: 'hidden', maskImage: 'linear-gradient(transparent, black 12%, black 88%, transparent)', WebkitMaskImage: 'linear-gradient(transparent, black 12%, black 88%, transparent)' }}>
        {P.map((r, i) => {
          const y = (i - scroll) * rowH + 260;
          if (y < -rowH || y > 560) return null;
          const lit = y < 300;
          return (
            <div key={i} style={{ position: 'absolute', left: 0, top: y, height: rowH, width: 1640, display: 'flex', alignItems: 'center', fontFamily: MONO, fontSize: 21, whiteSpace: 'nowrap' }}>
              <span style={{ width: 800, color: K.ink2, overflow: 'hidden' }}>{r.tp}</span>
              <span style={{ width: 60, color: lit ? K.tick : K.line2, fontWeight: 700, fontSize: 28 }}>=</span>
              <span style={{ width: 780, color: lit ? K.ink : K.dim, overflow: 'hidden' }}>{agShort(r.ag)}</span>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 140, top: 760, display: 'flex', alignItems: 'baseline', gap: 28 }}>
        <div style={{ ...DISPLAY, fontSize: 130, color: K.ink, fontVariantNumeric: 'tabular-nums' }}>{total.toLocaleString('en-US')}</div>
        <div style={{ fontFamily: SANS, fontSize: 40, color: K.ink2, fontWeight: 600 }}>{'of 19,371 events identical'}</div>
        <div style={{ fontFamily: MONO, fontSize: 40, color: K.tick, fontWeight: 700, opacity: progress(t, C.event1 + 0.2, C.event1 + 0.5) }}>{'· 0 ns'}</div>
      </div>
      <Src t={t} a={MATCH_A + 0.5} y={1000}>scripts/check_agent_vs_traceprinter.py · video/runs/check-traceevent-*</Src>
    </div>
  );
};

// ----------------------------------------------------------------------------------------------- the storm
const Storm: React.FC<{ t: number }> = ({ t }) => {
  const a = C.flood - 0.3;
  const p = progress(t, a, a + 0.4, expo);
  const q = t >= KERNEL_OUT ? 1 : 0;
  if (p <= 0 || q >= 1) return null;
  const rate = progress(t, C.flood, C.calls, (x) => x);
  const calm = progress(t, C.filtered - 0.2, C.filtered + 0.4);
  const dropped = Math.round(40428398 * progress(t, C.plain, C.million + 0.4, (x) => x * x));
  const zeroP = progress(t, C.filtered - 0.1, C.filtered + 0.3, pop);
  const ok = progress(t, C.none - 0.05, C.none + 0.3, expo);
  const N = 90;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: p * (1 - q) }}>
      {/* the flood: kernel calls falling past, too many to save */}
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: N }, (_, i) => {
          const x = noise(i + 1) * 1920;
          const sp = 900 + noise(i + 7) * 1400;
          const len = 60 + noise(i + 3) * 220;
          const y = ((t * sp + noise(i + 11) * 1400) % 1400) - 200;
          const on = noise(i + 5) < rate * (1 - calm * 0.9);
          return on ? <rect key={i} x={x} y={y} width={3} height={len} fill={i % 7 === 0 ? K.late : K.line2} opacity={0.75} /> : null;
        })}
      </svg>
      <div style={{ position: 'absolute', left: 140, top: 200, width: 760, padding: 40, background: 'rgba(14,16,18,0.92)', border: `1px solid ${K.line2}`, borderRadius: 16 }}>
        <div style={{ fontFamily: MONO, fontSize: 26, color: K.dim }}>plain tracelogger</div>
        <div style={{ ...DISPLAY, fontSize: 104, color: K.late, fontVariantNumeric: 'tabular-nums', marginTop: 18 }}>{dropped.toLocaleString('en-US')}</div>
        <div style={{ fontFamily: SANS, fontSize: 32, color: K.ink2, marginTop: 8 }}>events dropped</div>
        <div style={{ fontFamily: MONO, fontSize: 26, color: K.warn, marginTop: 18, opacity: progress(t, C.million, C.million + 0.4) }}>result: INCONCLUSIVE</div>
      </div>
      <div style={{ position: 'absolute', left: 1020, top: 200, width: 760, padding: 40, background: 'rgba(14,16,18,0.92)', border: `1px solid ${zeroP > 0 ? K.tick : K.line2}`, borderRadius: 16, opacity: clamp(zeroP * 2), transform: `scale(${(0.9 + 0.1 * zeroP).toFixed(3)})` }}>
        <div style={{ fontFamily: MONO, fontSize: 26, color: K.dim }}>tiktik · filtered with TraceEvent()</div>
        <div style={{ ...DISPLAY, fontSize: 104, color: K.tick, marginTop: 18 }}>0</div>
        <div style={{ fontFamily: SANS, fontSize: 32, color: K.ink2, marginTop: 8 }}>events dropped</div>
        <div style={{ fontFamily: MONO, fontSize: 26, color: K.tick, marginTop: 18, opacity: ok }}>{'trace complete'}</div>
      </div>
      <Src t={t} a={C.plain} y={1000}>same 3 s storm, same QNX 8.0 target · docs/m0-findings.md</Src>
    </div>
  );
};

export { lerp, pop };
