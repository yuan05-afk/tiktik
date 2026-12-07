// Act 3: Tiktik appears, the contract, the kernel trace, the real blame chain, and the match cut back to 1997.
import React from 'react';
import { C } from './cues';
import { DISPLAY, K, MONO } from './theme';
import { Lanes, Mark, Words, Wordmark, clamp, expo, lerp, pop, progress, settle, tk } from './kit';
import { keys, leave } from '../lib/motion';
import { Flash, Label, Src, Tag } from './fx';
import { BRAKE_DOMAIN, G, HOLDER, INTERFERER, MARS, MARS_DOMAIN, REAL, VICTIM } from './lanes';
import { Img, staticFile } from 'remotion';
import stream from '../data/stream.json';
import brake from '../data/brake.json';

export const REVEAL_A = C.this1 - 0.2;
export const REVEAL_OUT = C.again3 + 0.85;
export const LOGO_OUT = C.write - 0.45;

type Ev = { t_ms: number; c: string; e: string; thread: string; detail: string };
const EV = stream as Ev[];
const STOP = EV.findIndex((e) => e.e === 'SEM_WAIT' && e.thread.startsWith('brake_ctrl'));

const YAML: Array<[string, string?]> = [
  ['contracts:'],
  ['  - id: ', 'brake-latency'],
  ['    description: Brake command leaves within 2 ms of the pedal sample'],
  ['    type: latency'],
  ['    from: {mark: pedal_sample}'],
  ['    to: {mark: brake_cmd_out}'],
  ['    max: ', '2ms'],
];

export const Reveal: React.FC<{ t: number }> = ({ t }) => {
  if (t < REVEAL_A || t > REVEAL_OUT + 0.05) return null;
  const B = brake as unknown as { blame: { wait: { ns: number }; interference: Array<{ ran_ns: number }> } };
  // ---- logo
  const logoOn = t < LOGO_OUT + 0.5;
  const draw = progress(t, REVEAL_A + 0.05, C.tiktik1 - 0.02, settle);
  const hands = pop(progress(t, C.tiktik1 - 0.06, C.tiktik1 + 0.3));
  const lo = progress(t, LOGO_OUT, LOGO_OUT + 0.45, (x) => x * x);
  const logoX = lerp(0, -820, lo), logoY = lerp(0, -470, lo), logoS = lerp(1, 0.18, lo);
  // ---- contract card
  const cardA = C.write - 0.25, streamA = C.reads - 0.3, lanesA = C.controller - 0.3;
  // the real HTML report, for "tells you who made you late"
  const repA = C.tells - 0.1;
  const repP = progress(t, repA, repA + 0.5, expo) * (1 - progress(t, lanesA - 0.15, lanesA + 0.15, leave));
  const yamlOut = progress(t, repA - 0.2, repA + 0.2, leave);
  const cardP = progress(t, cardA, cardA + 0.55, expo);
  const toSide = progress(t, streamA, streamA + 0.6, settle);
  const cardOut = progress(t, lanesA - 0.1, lanesA + 0.3, leave);
  const cardGone = Math.max(cardOut, yamlOut);
  // ---- event stream: fast scroll, then it lands on the controller's SEM_WAIT
  const rowH = 46;
  const scrollPos = keys(t, [[streamA + 0.2, 0], [C.who - 0.3, STOP - 5, (x) => x], [C.late - 0.1, STOP, settle]]);
  const streamP = progress(t, streamA + 0.1, streamA + 0.6, expo) * (1 - cardOut);
  // ---- lanes
  const lanesP = progress(t, lanesA, lanesA + 0.5, expo);
  const reveal = keys(t, [[C.controller, -1.5], [C.logger1, 14, (x) => x], [C.kept2 + 0.6, 26.5, settle]]);
  const px = (v: number) => G.x + G.labelW + ((v - BRAKE_DOMAIN[0]) / (BRAKE_DOMAIN[1] - BRAKE_DOMAIN[0])) * G.w;
  const matchA = C.mars2 - 0.08;
  const toMars = progress(t, matchA, matchA + 0.18);
  const ghost = progress(t, C.owner - 0.2, C.owner + 0.4, expo);
  const noBoost = progress(t, C.boost - 0.1, C.boost + 0.25, expo);
  const sem = VICTIM.iv.find((v) => v[2] === 'SEM')!;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {logoOn && (
        <div style={{ position: 'absolute', inset: 0, transform: `translate(${logoX}px, ${logoY}px) scale(${logoS})`, transformOrigin: '50% 46%', opacity: 1 - progress(t, LOGO_OUT + 0.3, LOGO_OUT + 0.45) }}>
          <div style={{ position: 'absolute', left: 960 - 170, top: 150 }}><Mark size={340} draw={draw} hands={hands} stroke={12} /></div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 520, display: 'flex', justifyContent: 'center' }}>
            <Wordmark size={210} reveal={progress(t, C.tiktik1 - 0.15, C.tiktik1 + 0.35)} lit={[progress(t, C.tiktik1, C.tiktik1 + 0.08), progress(t, C.tiktik1 + 0.24, C.tiktik1 + 0.32)]} />
          </div>
          <Words t={t} words={[{ w: 'Unit', at: C.unit }, { w: 'tests', at: C.unit + 0.3 }, { w: 'for', at: C.deadlines1 - 0.3 }, { w: 'deadlines', at: C.deadlines1, c: K.tick }, { w: 'on', at: C.deadlines1 + 0.4 }, { w: 'QNX.', at: C.deadlines1 + 0.75 }]} x={0} y={800} size={56} weight={560} align="center" color={K.ink2} />
        </div>
      )}
      <Flash t={t} a={C.tiktik1 - 0.02} d={0.4} color={K.tick} max={0.22} />
      {/* contract card */}
      {cardP > 0 && cardGone < 1 && (
        <div style={{ position: 'absolute', left: lerp(260, 100, toSide), top: lerp(250, 300, toSide), width: lerp(1400, 900, toSide), opacity: cardP * (1 - cardGone), transform: `translateY(${((1 - cardP) * 60 - yamlOut * 40).toFixed(1)}px)`, background: K.panel, border: `1px solid ${K.line}`, borderRadius: 16, padding: lerp(44, 30, toSide), fontFamily: MONO, fontSize: lerp(30, 19, toSide), lineHeight: 1.75, color: K.ink2, whiteSpace: 'pre', overflow: 'hidden' }}>
          <div style={{ fontFamily: MONO, fontSize: lerp(22, 18, toSide), color: K.dim, marginBottom: 14 }}>tiktik.yaml</div>
          {YAML.map(([a, b], i) => {
            const at = cardA + 0.15 + i * 0.16;
            const p = progress(t, at, at + 0.25);
            const n = Math.round(p * (a.length + (b?.length ?? 0)));
            const hi = b === '2ms' && t > C.contract - 0.1;
            const text = (a + (b ?? '')).slice(0, n);
            return (
              <div key={i} style={{ minHeight: '1.75em' }}>
                <span>{text.slice(0, a.length)}</span>
                {b && <span style={{ color: hi ? K.bg : b === '2ms' ? K.ink : K.ink, background: hi ? K.tick : 'transparent', padding: hi ? '0 6px' : 0, fontWeight: 700 }}>{text.slice(a.length)}</span>}
              </div>
            );
          })}
        </div>
      )}
      {/* kernel event stream (real) */}
      {streamP > 0 && (
        <div style={{ position: 'absolute', left: 1050, top: 160, width: 760, height: 760, overflow: 'hidden', opacity: streamP, maskImage: 'linear-gradient(transparent, black 18%, black 82%, transparent)', WebkitMaskImage: 'linear-gradient(transparent, black 18%, black 82%, transparent)' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 380 - rowH / 2, height: rowH, background: t > C.late - 0.15 ? K.lateDim : 'transparent', borderLeft: t > C.late - 0.15 ? `4px solid ${K.late}` : 'none', opacity: progress(t, C.late - 0.15, C.late + 0.15) }} />
          {EV.map((e, i) => {
            const y = 380 - rowH / 2 + (i - scrollPos) * rowH;
            if (y < -rowH || y > 760) return null;
            const isStop = i === STOP && t > C.late - 0.15;
            return (
              <div key={i} style={{ position: 'absolute', left: 18, top: y, height: rowH, display: 'flex', alignItems: 'center', gap: 22, fontFamily: MONO, fontSize: 22, color: isStop ? K.ink : K.dim, whiteSpace: 'nowrap' }}>
                <span style={{ width: 110, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{e.t_ms.toFixed(3)}</span>
                <span style={{ width: 300, color: isStop ? K.ink : K.ink2 }}>{e.thread}</span>
                <span style={{ color: e.e.startsWith('SEM') || e.e === 'THSEM' ? K.late : e.e === 'THRUNNING' ? K.ink : K.dim, fontWeight: isStop ? 700 : 500 }}>{e.e}</span>
              </div>
            );
          })}
        </div>
      )}
      {streamP > 0 && <Label style={{ left: 1068, top: 120, opacity: streamP }}>kernel trace · ms from the pedal sample</Label>}
      {repP > 0 && (
        <div style={{ position: 'absolute', left: 90, top: 190, width: 930, opacity: clamp(repP * 1.4), transform: `perspective(1600px) rotateY(${(10 - 4 * repP).toFixed(2)}deg) translateY(${((1 - repP) * 80).toFixed(1)}px) scale(${(0.96 + 0.04 * repP + (t - repA) * 0.012).toFixed(4)})`, transformOrigin: '0 50%' }}>
          <div style={{ borderRadius: 12, overflow: 'hidden', border: `2px solid ${K.line2}`, boxShadow: '0 40px 90px rgba(0,0,0,0.6)' }}>
            <Img src={staticFile('shots/report-finding.png')} style={{ width: 930, display: 'block' }} />
          </div>
          <div style={{ marginTop: 18, fontFamily: MONO, fontSize: 22, color: K.ink2 }}>the Tiktik report for this run · real output</div>
        </div>
      )}
      {/* the real lanes and the blame chain */}
      {lanesP > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: lanesP * (1 - toMars) }}>
          <Lanes t={t} id="real" lanes={REAL} x={G.x} y={G.y} labelW={G.labelW} w={G.w} rowH={G.rowH} barH={G.barH} domain={BRAKE_DOMAIN} reveal={reveal} rowAt={[C.controller - 0.2, C.telemetry - 0.3, C.logger1 - 0.3]} labelSize={30} />
          {[0, 5, 10, 15, 20, 25].map((v) => (
            <div key={v} style={{ position: 'absolute', left: px(v) - 40, top: G.y + 3 * G.rowH + 6, width: 80, textAlign: 'center', fontFamily: MONO, fontSize: 22, color: K.dim, opacity: progress(t, C.controller, C.controller + 0.5) }}>{v} ms</div>
          ))}
          {/* waited 24.24 ms */}
          {t > C.waited1 && (
            <div style={{ position: 'absolute', left: px(sem[0]), top: G.y + 4, width: (px(Math.min(reveal, sem[1])) - px(sem[0])), borderTop: `3px solid ${K.late}`, opacity: progress(t, C.waited1, C.waited1 + 0.3) }}>
              <div style={{ position: 'absolute', right: 0, top: -40, fontFamily: MONO, fontSize: 24, fontWeight: 700, color: K.late, whiteSpace: 'nowrap', opacity: progress(t, C.semaphore1, C.semaphore1 + 0.3) }}>{`waits on a semaphore · ${(B.blame.wait.ns / 1e6).toFixed(2)} ms`}</div>
            </div>
          )}
          {t > C.kept2 && (
            <div style={{ position: 'absolute', left: px(0.2), top: G.y + G.rowH + 6, width: px(24.2) - px(0.2), borderTop: `3px solid ${K.ink}`, opacity: progress(t, C.kept2, C.kept2 + 0.3) }}>
              <div style={{ position: 'absolute', right: 0, top: -40, fontFamily: MONO, fontSize: 24, fontWeight: 700, color: K.ink, whiteSpace: 'nowrap' }}>{`runs ${(B.blame.interference[0].ran_ns / 1e6).toFixed(2)} ms, logger stays off the CPU`}</div>
            </div>
          )}
          {/* the boost that never comes */}
          {ghost > 0 && (
            <div style={{ position: 'absolute', left: px(0.3), top: G.y + 2 * G.rowH + (G.rowH - G.barH) / 2 - 8, width: px(24.1) - px(0.3), height: G.barH + 16, border: `3px dashed ${noBoost > 0 ? K.late : K.tick}`, borderRadius: 6, opacity: ghost, transform: `translateY(${(-ghost * (1 - noBoost) * 22).toFixed(1)}px)` }}>
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', background: K.bg, padding: '4px 16px', fontFamily: MONO, fontSize: 26, fontWeight: 700, color: noBoost > 0 ? K.late : K.tick, whiteSpace: 'nowrap' }}>
                {noBoost > 0 ? 'no owner, so no priority boost' : 'boost the holder to priority 45?'}
              </div>
            </div>
          )}
          {/* chain chips */}
          <div style={{ position: 'absolute', left: G.x, top: 250, display: 'flex', alignItems: 'center', gap: 22 }}>
            {t > C.controller - 0.1 && <Chip t={t} a={C.controller - 0.1} color={K.late}>brake_ctrl/ctrl_loop · 45</Chip>}
            {t > C.semaphore1 && <Arrow t={t} a={C.semaphore1} label="waits on" />}
            {t > C.logger1 - 0.1 && <Chip t={t} a={C.logger1 - 0.1}>diag_logger/main · 10</Chip>}
            {t > C.telemetry && <Arrow t={t} a={C.telemetry} label="kept off CPU by" />}
            {t > C.telemetry + 0.15 && <Chip t={t} a={C.telemetry + 0.15}>telemetry/compress · 20</Chip>}
          </div>
          <Src t={t} a={C.controller + 0.4} y={1000}>QNX 8.0 target · tiktik check · video/runs/film-sem-lock.json</Src>
        </div>
      )}
      {/* match cut: the same three rows, 1997 */}
      {toMars > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: toMars * (1 - progress(t, REVEAL_OUT - 0.2, REVEAL_OUT)) }}>
          <Label style={{ left: G.x, top: 250 }}>{'1997 · the same three rows'}</Label>
          <Lanes t={t} id="mars2" lanes={MARS} x={G.x} y={G.y} labelW={G.labelW} w={G.w} rowH={G.rowH} barH={G.barH} domain={MARS_DOMAIN} reveal={10} rowAt={[0, 0, 0]} labelSize={40} />
          <Words t={t} words={tk('Mars, all over again.', C.mars2, 0.2)} x={0} y={880} size={56} display align="center" color={K.late} />
        </div>
      )}
      <Flash t={t} a={matchA} d={0.22} color={K.ink} max={0.3} />
      {void HOLDER}{void INTERFERER}
      {void DISPLAY}{void clamp}
    </div>
  );
};

const Chip: React.FC<{ t: number; a: number; color?: string; children: React.ReactNode }> = ({ t, a, color = K.ink, children }) => {
  const p = progress(t, a, a + 0.35, expo);
  return <div style={{ opacity: p, transform: `translateY(${((1 - p) * 16).toFixed(1)}px)` }}><Tag color={color} size={26}>{children}</Tag></div>;
};
const Arrow: React.FC<{ t: number; a: number; label: string }> = ({ t, a, label }) => {
  const p = progress(t, a, a + 0.35, expo);
  return (
    <div style={{ opacity: p, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ fontFamily: MONO, fontSize: 20, color: K.dim, whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ width: 90 * p, height: 3, background: K.dim, position: 'relative' }}>
        <div style={{ position: 'absolute', right: -2, top: -6, width: 0, height: 0, borderLeft: `12px solid ${K.dim}`, borderTop: '7px solid transparent', borderBottom: '7px solid transparent' }} />
      </div>
    </div>
  );
};

export { Src };
