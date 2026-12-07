// Act 7: the payoff (real numbers), the same fix in 1997 (illustration), stopped on time (illustration).
// Act 8: rules decide, the model explains; open source; the end card.
import React from 'react';
import { Img, staticFile } from 'remotion';
import { C, FILM } from './cues';
import { DISPLAY, K, MONO, SANS } from './theme';
import { Car, Check, Lanes, Mark, Words, Wordmark, clamp, expo, lerp, pop, progress, settle, shake } from './kit';
import { keys, leave } from '../lib/motion';
import { Flash, Label, Lander, Horizon, Src, Tag } from './fx';
import { G, MARS_DOMAIN, MARS_FIXED } from './lanes';
import { Road } from './s12';

const fmtMs = (v: number) => (v >= 1 ? `${v.toFixed(2)} ms` : `${Math.round(v * 1000)} µs`);
export const PAY_A = C.n24b - 0.55; // = AGENT_OUT, revealed by the lime wipe
export const PAY_OUT = C.same2 - 0.35;

const CONTRACTS: Array<[string, string, string]> = [
  ['brake-latency', '24.36 ms worst', '594 µs worst'],
  ['sensor-period', '30.13 ms worst gap', '5.36 ms worst gap'],
  ['no-inversion', '23.66 ms worst', '0 ns worst'],
  ['ctrl-blocked', '24.01 ms worst', '238 µs worst'],
  ['telemetry-budget', '27 %', '28 %'],
];

export const Payoff: React.FC<{ t: number }> = ({ t }) => {
  if (t < PAY_A || t > PAY_OUT + 0.05) return null;
  const q = progress(t, PAY_OUT - 0.3, PAY_OUT, leave);
  const W = 1640 / 26;
  const v = 24.36 + (0.594 - 24.36) * progress(t, C.became + 0.1, C.n594 + 0.7, (x) => 1 - Math.pow(1 - x, 3));
  const late = v > 2;
  const crossT = (() => { // first time the bar crosses the limit
    const a = C.became + 0.1, b = C.n594 + 0.7;
    const need = (24.36 - 2) / (24.36 - 0.594);
    return a + (1 - Math.cbrt(1 - need)) * (b - a);
  })();
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - q }}>
      <Label style={{ left: 140, top: 84 }}>{'brake-latency · worst case · before and after the agent’s fix'}</Label>
      <div style={{ position: 'absolute', right: 140, top: 150, textAlign: 'right', ...DISPLAY, fontSize: 190, color: late ? K.late : K.tick, fontVariantNumeric: 'tabular-nums', transformOrigin: '100% 50%' }}>{fmtMs(v)}</div>
      <div style={{ position: 'absolute', left: 140, top: 400, width: v * W, height: 96, background: late ? K.late : K.tick }} />
      <div style={{ position: 'absolute', left: 140 + 2 * W - 2, top: 380, width: 4, height: 136, background: K.ink }} />
      <div style={{ position: 'absolute', left: 140 + 2 * W + 14, top: 520, fontFamily: MONO, fontSize: 24, color: K.ink }}>2 ms limit</div>
      {CONTRACTS.map(([id, before, after], i) => {
        const appear = C.four - 0.1 + i * 0.1;
        const p = progress(t, appear, appear + 0.3, expo);
        if (p <= 0) return null;
        const flipAt = C.five - 0.1 + i * 0.13;
        const flip = t >= flipAt;
        const passed = flip || id === 'telemetry-budget';
        return (
          <div key={id} style={{ position: 'absolute', left: 140, top: 590 + i * 72, width: 1100, height: 60, display: 'flex', alignItems: 'center', gap: 30, opacity: p, transform: `translateY(${((1 - p) * 20).toFixed(1)}px)`, borderBottom: `1px solid ${K.line}` }}>
            <div style={{ width: 40 }}>{passed ? <Check size={36} p={progress(t, flipAt, flipAt + 0.25)} /> : null}</div>
            <div style={{ width: 120, fontFamily: MONO, fontSize: 28, fontWeight: 700, color: passed ? K.tick : K.late }}>{passed ? 'PASS' : 'FAIL'}</div>
            <div style={{ width: 420, fontFamily: MONO, fontSize: 28, color: K.ink }}>{id}</div>
            <div style={{ fontFamily: MONO, fontSize: 28, color: flip ? K.ink : K.dim }}>{flip ? after : before}</div>
          </div>
        );
      })}
      <div style={{ position: 'absolute', right: 140, top: 600, textAlign: 'right', opacity: progress(t, C.n36 - 0.2, C.n36 + 0.2), transform: `scale(${lerp(1.3, 1, pop(progress(t, C.n36 - 0.2, C.n36 + 0.2)))})`, transformOrigin: '100% 0' }}>
        <div style={{ ...DISPLAY, fontSize: 170, color: K.ink }}>36 s</div>
        <div style={{ fontFamily: MONO, fontSize: 26, color: K.dim }}>red to green · 13 turns</div>
      </div>
      <Src t={t} a={PAY_A + 0.6} y={1000}>docs/agent-loop.md · QNX 8.0 QEMU target, durations indicative</Src>
    </div>
  );
};

// ----------------------------------------------------------------------------------- the same fix, 1997
export const FIX_A = PAY_OUT - 0.05;
export const FIX_OUT = C.thisTime - 0.25;
export const MarsFix: React.FC<{ t: number }> = ({ t }) => {
  if (t < FIX_A || t > FIX_OUT + 0.05) return null;
  const q = progress(t, FIX_OUT - 0.25, FIX_OUT, leave);
  const lanesA = C.uploaded + 0.5;
  const upP = progress(t, FIX_A, FIX_A + 0.4, expo) * (1 - progress(t, lanesA - 0.2, lanesA + 0.15, leave));
  const lp = progress(t, lanesA, lanesA + 0.4, expo);
  const reveal = keys(t, [[lanesA, 0], [C.inheritance + 0.6, 10, settle]]);
  const px = (u: number) => G.x + G.labelW + (u / 10) * G.w;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - q }}>
      {upP > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: upP }}>
          <Horizon draw={1} y={640} />
          <Lander draw={1} x={1180} y={330} s={1.3} lit={t > C.mars3 ? K.tick : undefined} />
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            <circle cx={330} cy={330} r={120} fill="none" stroke={K.ink2} strokeWidth={4} />
            <path d="M230,290 q60,-30 120,10 q40,30 90,10 M240,380 q50,20 100,-10" fill="none" stroke={K.line2} strokeWidth={4} />
            <text x={330} y={500} textAnchor="middle" fontFamily={MONO} fontSize={24} fill={K.dim}>engineers on Earth</text>
            {[0, 0.25, 0.5].map((d, i) => {
              const u = progress(t, C.uploaded - 0.3 + d, C.uploaded + 0.9 + d);
              if (u <= 0 || u >= 1) return null;
              const x = lerp(470, 1500, u), y = lerp(330, 520, u);
              return <path key={i} d={`M${x - 20},${y - 40} q40,40 0,80`} fill="none" stroke={K.tick} strokeWidth={5} opacity={1 - u * 0.4} />;
            })}
          </svg>
          <Src t={t} a={FIX_A + 0.3} right y={1000}>illustration · 1997</Src>
        </div>
      )}
      {lp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: lp }}>
          <Words t={t} words={[{ w: 'Priority', at: C.inheritance - 0.15, c: K.tick }, { w: 'inheritance', at: C.inheritance + 0.05, c: K.tick }]} x={G.x} y={220} size={84} display />
          <Lanes t={t} id="fix" lanes={MARS_FIXED} x={G.x} y={G.y} labelW={G.labelW} w={G.w} rowH={G.rowH} barH={G.barH} domain={MARS_DOMAIN} reveal={reveal} rowAt={[lanesA, lanesA + 0.08, lanesA + 0.16]} labelSize={40} />
          {reveal > 2.8 && <div style={{ position: 'absolute', left: px(2.8) - 6, top: G.y + 2 * G.rowH + (G.rowH - G.barH) / 2 - 6, width: px(Math.min(reveal, 3.8)) - px(2.8) + 12, height: G.barH + 12, border: `4px solid ${K.tick}`, borderRadius: 6 }} />}
          {reveal > 3.8 && <div style={{ position: 'absolute', left: px(5.0) + 12, top: G.y + (G.rowH - 30) / 2, fontFamily: MONO, fontSize: 26, fontWeight: 700, color: K.tick }}>on time</div>}
          <Src t={t} a={lanesA + 0.3} right y={1000}>illustration</Src>
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------------------------- stopped on time
export const GROUND_A = FIX_OUT - 0.05;
export const GROUND_OUT = C.model - 0.45;
export const Ground: React.FC<{ t: number }> = ({ t }) => {
  if (t < GROUND_A || t > GROUND_OUT + 0.05) return null;
  const p = progress(t, GROUND_A, GROUND_A + 0.35);
  const q = progress(t, GROUND_OUT - 0.5, GROUND_OUT, leave);
  // decelerate to a stop on the line where the brakes were due
  const stopT = C.ground + 0.2;
  const v0 = 1500;
  const dist = (tt: number) => {
    const a = C.caught - 0.2;
    if (tt < a) return (tt - GROUND_A) * v0;
    const d = Math.min(tt, stopT) - a;
    const T = stopT - a;
    return (a - GROUND_A) * v0 + v0 * (d - (d * d) / (2 * T));
  };
  const scroll = dist(t);
  const stopped = t >= stopT;
  const totalRemain = dist(stopT) - scroll;
  const zebraX = 1215 + totalRemain;
  const roadY = 330;
  const push = 1 + 0.08 * progress(t, C.caught, GROUND_OUT, (x) => x);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: p * (1 - q) }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${push.toFixed(4)})`, transformOrigin: '1185px 540px' }}>
        <Road t={t} scroll={scroll} y={roadY} zebraX={zebraX < 2400 ? zebraX : undefined} vel={(dist(t + 1 / 120) - dist(t - 1 / 120)) * 60} />
        {zebraX < 2400 && <div style={{ position: 'absolute', left: zebraX - 30 - 1.5, top: roadY - 30, width: 3, height: 480, background: K.tick, opacity: progress(t, C.caught, C.caught + 0.4) }} />}
        <div style={{ position: 'absolute', left: 735, top: roadY + 232 }}><Car w={450} brake={t > C.caught - 0.2 ? 1 : 0} /></div>
      </div>
      {stopped && <div style={{ position: 'absolute', left: 0, right: 0, top: 860, textAlign: 'center', fontFamily: MONO, fontSize: 30, color: K.tick, opacity: progress(t, stopT, stopT + 0.4) }}>{'brake command out in 594 µs · stopped on the line'}</div>}
      <Src t={t} a={GROUND_A + 0.3} right y={1000}>illustration</Src>
    </div>
  );
};

// ------------------------------------------------------------------------------------------------- close
export const CLOSE_A = C.model - 0.35;
export const TRUST_OUT = C.tiktikEnd - 6.1; // before "TicTic is open source"
const OPEN_A = C.open - 0.75;
export const END_A = C.tiktikEnd - 0.35;

export const Close: React.FC<{ t: number }> = ({ t }) => {
  if (t < CLOSE_A) return null;
  const trustOut = OPEN_A - 0.25;
  const tp = progress(t, CLOSE_A, CLOSE_A + 0.4, expo) * (1 - progress(t, trustOut, trustOut + 0.3, leave));
  const rowsA = C.every5 - 0.2;
  const ROWS: Array<{ k: string; v: string; ok: boolean; note: string; at: number }> = [
    { k: 'name', v: 'diag_logger/main', ok: true, note: 'in the trace', at: C.every5 + 0.1 },
    { k: 'number', v: '24.24 ms', ok: true, note: 'in the trace', at: C.number },
    { k: 'API', v: 'MutexCreate()', ok: false, note: 'not in the QNX 8.0 headers · rejected', at: C.api2 },
  ];
  const sp = progress(t, OPEN_A, OPEN_A + 0.5, expo) * (1 - progress(t, END_A - 0.3, END_A, leave));
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {tp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: tp }}>
          <div style={{ position: 'absolute', left: 140, top: 150, display: 'flex', alignItems: 'baseline', gap: 36, opacity: progress(t, CLOSE_A + 0.1, CLOSE_A + 0.5) }}>
            <span style={{ fontFamily: MONO, fontSize: 30, color: K.dim, width: 200 }}>model</span>
            <span style={{ ...DISPLAY, fontSize: 92, color: K.ink2, opacity: progress(t, C.explain - 0.2, C.explain + 0.2) }}>explains</span>
          </div>
          <div style={{ position: 'absolute', left: 140, top: 290, display: 'flex', alignItems: 'baseline', gap: 36, opacity: progress(t, CLOSE_A + 0.25, CLOSE_A + 0.65) }}>
            <span style={{ fontFamily: MONO, fontSize: 30, color: K.dim, width: 200 }}>rules</span>
            <span style={{ ...DISPLAY, fontSize: 92, color: K.tick, opacity: progress(t, C.decides - 0.2, C.decides + 0.2) }}>decide</span>
            <span style={{ fontFamily: SANS, fontSize: 32, color: K.dim, opacity: progress(t, C.decides, C.decides + 0.4) }}>contracts + the kernel trace</span>
          </div>
          {t > rowsA && <div style={{ position: 'absolute', left: 140, top: 470, width: 1640, height: 2, background: K.line2, transform: `scaleX(${progress(t, rowsA, rowsA + 0.5, expo)})`, transformOrigin: '0 0' }} />}
          {ROWS.map((r, i) => {
            const p = progress(t, r.at, r.at + 0.3, expo);
            if (p <= 0) return null;
            const verdict = progress(t, r.ok ? r.at + 0.35 : C.headers - 0.1, (r.ok ? r.at + 0.35 : C.headers - 0.1) + 0.3, expo);
            return (
              <div key={r.k} style={{ position: 'absolute', left: 140, top: 510 + i * 130, width: 1640, height: 100, display: 'flex', alignItems: 'center', gap: 40, opacity: p, transform: `translateX(${((1 - p) * 60).toFixed(1)}px)`, borderBottom: `1px solid ${K.line}` }}>
                <span style={{ width: 160, fontFamily: MONO, fontSize: 28, color: K.dim }}>{r.k}</span>
                <span style={{ width: 520, fontFamily: MONO, fontSize: 40, fontWeight: 700, color: K.ink, textDecoration: !r.ok && verdict > 0.5 ? 'line-through' : 'none', textDecorationColor: K.late, textDecorationThickness: 5 }}>{r.v}</span>
                <span style={{ fontFamily: SANS, fontSize: 32, color: r.ok ? K.tick : K.late, opacity: verdict, display: 'flex', alignItems: 'center', gap: 14 }}>
                  {r.ok ? <Check size={36} p={verdict} /> : <span style={{ fontFamily: MONO, fontWeight: 700 }}>✗</span>}
                  {r.note}
                </span>
              </div>
            );
          })}
          <Src t={t} a={C.api2 + 0.3} b={trustOut} y={1000}>MutexCreate(): a real model answer from a live run · check_grounded() · host/tests/test_ai.py</Src>
        </div>
      )}
      {sp > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: sp, perspective: 1800 }}>
          <Shot t={t} a={OPEN_A} src="shots/github-repo-nologo.png" x={110} y={170} rot={14} label="github.com/yuan05-afk/tiktik · open source" />
          <Shot t={t} a={C.codelab - 0.4} src="shots/codelab-nologo.png" x={980} y={250} rot={-14} label="codelab · free QNX non-commercial licence" />
        </div>
      )}
      <End t={t} />
    </div>
  );
};

const Shot: React.FC<{ t: number; a: number; src: string; x: number; y: number; rot: number; label: string }> = ({ t, a, src, x, y, rot, label }) => {
  const p = progress(t, a, a + 0.7, expo);
  if (p <= 0) return null;
  const drift = (t - a) * 1.2;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 830, opacity: clamp(p * 1.5), transform: `translateY(${((1 - p) * 120).toFixed(1)}px) rotateY(${(rot * (1 - 0.3 * p) - drift * Math.sign(rot) * 0.6).toFixed(2)}deg)`, transformStyle: 'preserve-3d' }}>
      <div style={{ borderRadius: 14, overflow: 'hidden', border: `1px solid ${K.line2}`, boxShadow: '0 40px 80px rgba(0,0,0,0.55)' }}>
        <Img src={staticFile(src)} style={{ width: 830, display: 'block' }} />
      </div>
      <div style={{ marginTop: 22, fontFamily: MONO, fontSize: 24, color: K.ink2 }}>{label}</div>
    </div>
  );
};

const End: React.FC<{ t: number }> = ({ t }) => {
  if (t < END_A) return null;
  const draw = progress(t, END_A, C.tiktikEnd + 0.1, settle);
  const hands = pop(progress(t, C.tiktikEnd - 0.05, C.tiktikEnd + 0.3));
  const fade = progress(t, FILM - 0.6, FILM - 0.05);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', left: 140, top: 250 }}><Mark size={260} draw={draw} hands={hands} stroke={13} /></div>
      <div style={{ position: 'absolute', left: 460, top: 300 }}>
        <Wordmark size={190} reveal={progress(t, C.tiktikEnd - 0.1, C.tiktikEnd + 0.4)} lit={[progress(t, C.tiktikEnd, C.tiktikEnd + 0.08), progress(t, C.tiktikEnd + 0.25, C.tiktikEnd + 0.33)]} />
      </div>
      <Words t={t} words={[{ w: 'Deadlines,', at: C.deadlines2 - 0.05 }, { w: 'tested.', at: C.tested - 0.05, c: K.tick }]} x={466} y={540} size={84} display />
      <div style={{ position: 'absolute', left: 146, top: 760, fontFamily: MONO, fontSize: 36, color: K.ink, opacity: progress(t, C.tested + 0.5, C.tested + 0.9) }}>github.com/yuan05-afk/tiktik</div>
      <div style={{ position: 'absolute', left: 146, top: 830, fontFamily: SANS, fontSize: 28, color: K.dim, opacity: progress(t, C.tested + 0.8, C.tested + 1.2) }}>Yuan Andrei C. Mariano · QNX Global Hackathon 2026 · narration and music: AI-generated</div>
      {fade > 0 && <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: fade * 0 }} />}
    </div>
  );
};

export { Tag };
