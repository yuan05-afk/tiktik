// Act 1, Mars 1997 (illustration) and act 2, the brake bug today (real trace + an illustrated road).
import React from 'react';
import { C } from './cues';
import { DISPLAY, K, MONO, SANS } from './theme';
import { Car, Count, Lanes, Words, clamp, expo, lerp, pop, progress, settle, shake, tk, tween } from './kit';
import { keys, leave, land, noise } from '../lib/motion';
import { Black, Flash, Horizon, Lander, Lock, Src, Label } from './fx';
import { G, MARS, MARS_DOMAIN } from './lanes';
import brake from '../data/brake.json';

const fmtMs = (v: number) => (v >= 1 ? `${v.toFixed(2)} ms` : `${Math.round(v * 1000)} µs`);

// ------------------------------------------------------------------------------------------------- Mars
const STARS: Array<[number, number, number]> = Array.from({ length: 46 }, (_, i) => [noise(i + 3) * 1920, noise(i + 40) * 560, 2 + Math.round(noise(i + 90) * 2)]);
const RESETS = [C.resetting + 0.62, C.again1 + 0.32, C.again2 + 0.62];
export const MARS_OUT = C.cpu1End + 0.1;

export const Mars: React.FC<{ t: number }> = ({ t }) => {
  if (t > MARS_OUT + 0.05) return null;
  // the film itself resets: each reset is 5 black frames, then the scene redraws from nothing
  const resetIdx = RESETS.filter((r) => t >= r).length;
  const since = resetIdx ? t - RESETS[resetIdx - 1] : t - (C.spacecraft - 0.2);
  const inBlack = RESETS.some((r) => t >= r && t < r + 0.09);
  const draw = clamp(since / 1.1);
  const lander = t >= C.spacecraft - 0.2 && t < C.low - 0.1;
  const insideA = C.low - 0.35;
  const push = 1 + 0.05 * progress(t, C.spacecraft, C.low, (x) => x);
  const uptime = Math.max(0, since) * 37 + (resetIdx === 0 ? 1290 : 0);
  const hh = Math.floor(uptime / 3600), mm = Math.floor((uptime % 3600) / 60), ss = Math.floor(uptime % 60);
  const sh = RESETS.reduce((acc, r) => { const s = shake(t, r + 0.09, 14, 0.4); return { x: acc.x + s.x, y: acc.y + s.y }; }, { x: 0, y: 0 });
  const cursor = keys(t, [[C.low, 0], [C.lock + 0.2, 1.3, settle], [C.high, 2.4], [C.waited1 + 0.3, 2.9], [C.middle - 0.6, 3.2], [C.cpu1End, 10, (x) => x]]);
  const lockU = 1.2;
  const px = (u: number) => G.x + G.labelW + ((u - MARS_DOMAIN[0]) / (MARS_DOMAIN[1] - MARS_DOMAIN[0])) * G.w;
  const insideOn = t >= insideA;
  const inside = progress(t, insideA, insideA + 0.6, expo);
  return (
    <div style={{ position: 'absolute', inset: 0, transform: `translate(${sh.x.toFixed(1)}px, ${sh.y.toFixed(1)}px)` }}>
      {/* a single tick before the first word */}
      {t < C.july - 0.1 && <div style={{ position: 'absolute', left: 952, top: 532, width: 16, height: 16, background: K.tick, opacity: Math.floor(t * 2) % 2 === 0 ? 1 : 0.15 }} />}
      <Words t={t} words={[{ w: 'July', at: C.july - 0.05 }, { w: '1997', at: C.y1997 - 0.05 }]} x={0} y={440} size={170} display align="center" variant="blur" out={C.spacecraft - 0.55} />
      {lander && !inBlack && (
        <div style={{ position: 'absolute', inset: 0, transform: `scale(${push.toFixed(4)})`, transformOrigin: '50% 70%', opacity: 1 - progress(t, C.low - 0.5, C.low - 0.1, leave) }}>
          <Horizon draw={draw} y={660} />
          <Lander draw={draw} x={570} y={370} s={1.5} lit={Math.floor(t * 3) % 2 ? K.tick : undefined} />
          {STARS.map(([sx, sy, r], i) => <div key={i} style={{ position: 'absolute', left: sx, top: sy, width: r, height: r, borderRadius: r, background: K.ink2, opacity: 0.35 * clamp(draw * 2) }} />)}
          <div style={{ position: 'absolute', right: 140, top: 110, textAlign: 'right', fontFamily: MONO, color: K.dim, fontSize: 26, lineHeight: 1.6, opacity: clamp(draw * 3) }}>
            <div>flight computer</div>
            <div style={{ color: K.ink, fontSize: 44, fontVariantNumeric: 'tabular-nums' }}>{`up ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`}</div>
            <div style={{ color: resetIdx ? K.late : K.dim }}>{`resets  ${resetIdx}`}</div>
          </div>
          <Words t={t} words={tk('Nothing was broken.', C.nothing1 - 0.05, 0.22)} x={140} y={150} size={72} display out={C.low - 0.5} />
        </div>
      )}
      {/* glitch before each reset: torn bands */}
      {RESETS.map((r, i) => (t >= r - 0.22 && t < r ? (
        <React.Fragment key={'g' + i}>
          {Array.from({ length: 9 }, (_, j) => {
            const f = Math.floor(t * 60);
            const y = noise(f * 13 + j) * 1080, h = 6 + noise(f * 7 + j) * 60, dx = (noise(f * 3 + j) - 0.5) * 260;
            return <div key={j} style={{ position: 'absolute', left: dx, top: y, width: 1920, height: h, background: j % 3 === 0 ? K.late : j % 3 === 1 ? K.ink : '#000', opacity: j % 3 === 2 ? 0.9 : 0.55, mixBlendMode: j % 3 === 2 ? 'normal' : 'screen' }} />;
          })}
        </React.Fragment>
      ) : null))}
      {/* the reset itself: a red system line over black */}
      {RESETS.map((r, i) => (t >= r - 0.32 && t < r + 0.09 ? (
        <div key={i} style={{ position: 'absolute', left: 140, top: 920, fontFamily: MONO, fontSize: 30, fontWeight: 700, color: K.late, opacity: t < r ? 1 : 0 }}>{`WATCHDOG · SYSTEM RESET ${i + 1}`}</div>
      ) : null))}
      <Black t={t} a={-1} b={-1} />
      {inBlack && <div style={{ position: 'absolute', inset: 0, background: '#000' }} />}
      {RESETS.map((r, i) => <Flash key={i} t={t} a={r + 0.09} d={0.25} color={K.late} max={0.35} />)}
      {/* inside the computer: three tasks, one lock (illustration) */}
      {insideOn && (
        <div style={{ position: 'absolute', inset: 0, opacity: inside, transform: `translateY(${((1 - inside) * 40).toFixed(1)}px)` }}>
          <Label style={{ left: G.x, top: 250 }}>Inside the flight computer</Label>
          <Lanes t={t} id="mars" lanes={MARS} x={G.x} y={G.y} labelW={G.labelW} w={G.w} rowH={G.rowH} barH={G.barH} domain={MARS_DOMAIN} reveal={cursor} rowAt={[C.high - 0.3, C.middle - 0.5, C.low - 0.25]} labelSize={40} />
          {cursor > lockU && <Lock size={44} color={K.bg} style={{ position: 'absolute', left: px(Math.min(cursor, 2.4)) - 54, top: G.y + 2 * G.rowH + (G.rowH - 44) / 2 }} />}
          {cursor > 2.85 && <Lock size={44} color={K.ink} style={{ position: 'absolute', left: px(2.85) + 10, top: G.y + (G.rowH - 44) / 2 }} />}
          {cursor > 0 && <div style={{ position: 'absolute', left: px(cursor) - 1, top: G.y - 20, width: 2, height: 3 * G.rowH + 40, background: K.tick }} />}
          {t > C.middle && <Src t={t} a={C.middle} x={G.x} y={G.y + 3 * G.rowH + 40} color={K.late}>{'high priority waits, medium keeps the low task off the CPU'}</Src>}
          <Src t={t} a={insideA + 0.4} right y={1000}>illustration</Src>
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------------------------------------- Road
const PXM = 100; // px per metre on the road, car is 4.5 m
const MPH60 = 26.8224;
const LATE_MS = (brake as { measured_ms: number }).measured_ms - 2;
const EXTRA_M = (MPH60 * LATE_MS) / 1000; // 0.606 m
export const ROAD_A = C.today - 0.25;
export const ROAD_OUT = C.whyEnd + 0.12;

/** The road. `vel` (px/s) stretches the lane dashes along the motion by what a 180° shutter would smear. */
export const Road: React.FC<{ t: number; scroll: number; y: number; zebraX?: number; vel?: number }> = ({ t, scroll, y, zebraX, vel = 0 }) => {
  void t;
  const smear = Math.abs(vel) / 60 / 2;
  const dash = 220;
  const off = -((scroll % dash) + dash) % dash;
  return (
    <div style={{ position: 'absolute', left: -400, top: y, width: 2720, height: 420, background: K.road }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 6, background: K.line2 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, background: K.line2 }} />
      {Array.from({ length: 16 }, (_, i) => (
        <div key={i} style={{ position: 'absolute', top: 207, left: off + i * dash, width: 120 + smear, height: 6, background: smear > 1 ? `linear-gradient(90deg, rgba(91,99,108,0.25), #5B636C ${(100 * smear / (120 + smear)).toFixed(0)}%, #5B636C ${(100 - 50 * smear / (120 + smear)).toFixed(0)}%, rgba(91,99,108,0.35))` : '#5B636C' }} />
      ))}
      {zebraX !== undefined && Array.from({ length: 7 }, (_, i) => (
        <div key={i} style={{ position: 'absolute', left: zebraX + 400, top: 24 + i * 56, width: 150, height: 32, background: '#D9DCD6', opacity: 0.85 }} />
      ))}
    </div>
  );
};

export const Brake: React.FC<{ t: number }> = ({ t }) => {
  if (t < ROAD_A || t > ROAD_OUT + 0.05) return null;
  const freeze = C.at60 - 0.3;
  // road speed: cruising until the freeze, then stopped (time frozen to look at 22 ms)
  const scroll = t < freeze ? (t - ROAD_A) * 1500 : (freeze - ROAD_A) * 1500;
  const tlA = C.command - 0.35, tlOut = C.at60 - 0.55;
  const tl = progress(t, tlA, tlA + 0.6, expo) * (1 - progress(t, tlOut, tlOut + 0.4, leave));
  const roadY = lerp(330, 120, tl);
  const zoomA = C.at60 - 0.2;
  const zoom = keys(t, [[zoomA, 1], [C.feet - 0.4, 2.1, settle], [C.nothing2 - 0.5, 2.1], [C.nothing2, 1, settle]]);
  const carX = 735; // car nose at 1185 when brakes are due
  const noseDue = carX + 450;
  const slide = progress(t, C.almost, C.feet + 0.2, settle);
  const extraPx = EXTRA_M * PXM;
  const carNow = carX + (t >= freeze ? slide * extraPx : 0);
  const zebraX = noseDue + 30;
  const dim = progress(t, C.nothing2 - 0.2, C.nothing2 + 0.4) * 0.86;
  const bob = Math.sin(t * 9) * 1.2;
  const reveal = keys(t, [[C.leaves + 0.1, 0], [C.n24a + 0.1, (brake as { measured_ms: number }).measured_ms, settle]]);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${noseDue}px ${roadY + 210}px`, transform: `scale(${zoom.toFixed(4)})` }}>
        <Road t={t} scroll={scroll} y={roadY} zebraX={t > freeze ? zebraX : undefined} vel={t < freeze ? 1500 : 0} />
        {t > freeze && (
          <>
            {/* where the brakes were due: a lime ghost */}
            <div style={{ position: 'absolute', left: carX, top: roadY + 232, width: 450, height: 198, border: `3px dashed ${K.tick}`, borderRadius: 40, opacity: progress(t, freeze, freeze + 0.4) }} />
            <div style={{ position: 'absolute', left: noseDue - 1.5, top: roadY - 30, width: 3, height: 480, background: K.tick, opacity: progress(t, freeze, freeze + 0.4) }} />
            <div style={{ position: 'absolute', left: noseDue + extraPx * slide - 1.5, top: roadY - 30, width: 3, height: 480, background: K.late, opacity: progress(t, C.feet - 0.8, C.feet - 0.5) }} />
          </>
        )}
        <div style={{ position: 'absolute', left: carNow, top: roadY + 232 + bob * (t < freeze ? 1 : 0) }}>
          <Car w={450} brake={t > C.feet + 0.2 ? 1 : 0} />
        </div>
        {/* speed blur lines while cruising */}
        {t < freeze && Array.from({ length: 6 }, (_, i) => {
          const x = 1920 - (((t - ROAD_A) * 2600 + i * 410) % 2400);
          return <div key={i} style={{ position: 'absolute', left: x, top: roadY + 40 + i * 64, width: 260, height: 2, background: `linear-gradient(90deg, ${K.line2}, rgba(58,64,72,0))`, opacity: 0.7 }} />;
        })}
      </div>
      {/* measurement labels in screen space, so the zoom cannot push them off the frame */}
      {t > freeze && t < C.nothing2 + 0.3 && (() => {
        const sx = (x: number) => noseDue + (x - noseDue) * zoom;
        const lineY = 150;
        const redX = sx(noseDue + extraPx * slide);
        return (
          <>
            <div style={{ position: 'absolute', left: sx(noseDue) - 420, top: 80, width: 400, textAlign: 'right', fontFamily: MONO, fontSize: 28, fontWeight: 700, color: K.tick, opacity: progress(t, freeze + 0.2, freeze + 0.6) }}>brakes due · 2 ms</div>
            <div style={{ position: 'absolute', left: redX + 24, top: 80, fontFamily: MONO, fontSize: 28, fontWeight: 700, color: K.late, opacity: progress(t, C.feet - 0.2, C.feet + 0.2), whiteSpace: 'nowrap' }}>brakes start · 24.6 ms</div>
            <div style={{ position: 'absolute', left: sx(noseDue), top: lineY, width: redX - sx(noseDue), height: 4, background: K.ink, opacity: progress(t, C.feet - 0.3, C.feet) }} />
            <div style={{ position: 'absolute', left: (sx(noseDue) + redX) / 2 - 200, top: lineY + 14, width: 400, textAlign: 'center', ...DISPLAY, fontSize: 56, color: K.ink, opacity: progress(t, C.feet, C.feet + 0.3), whiteSpace: 'nowrap' }}>{`+${Math.round(EXTRA_M * 100)} cm`}</div>
          </>
        );
      })()}
      {/* timeline under the road: the deadline and the real miss */}
      {tl > 0.01 && (
        <div style={{ position: 'absolute', inset: 0, opacity: tl }}>
          <Label style={{ left: 140, top: 600 }}>pedal sample → brake command, worst case</Label>
          <div style={{ position: 'absolute', left: 140, top: 760, width: 1640, height: 2, background: K.line }} />
          {[0, 2, 5, 10, 15, 20, 25].map((v) => (
            <div key={v} style={{ position: 'absolute', left: 140 + (v / 26) * 1640 - 40, top: 900, width: 80, textAlign: 'center', fontFamily: MONO, fontSize: 22, color: v === 2 ? K.tick : K.dim }}>{v} ms</div>
          ))}
          <div style={{ position: 'absolute', left: 140, top: 790, width: (Math.max(0, Math.min(reveal, 2)) / 26) * 1640, height: 70, background: K.running }} />
          {reveal > 2 && <div style={{ position: 'absolute', left: 140 + (2 / 26) * 1640, top: 790, width: ((reveal - 2) / 26) * 1640, height: 70, background: K.late }} />}
          <div style={{ position: 'absolute', left: 140 + (2 / 26) * 1640 - 2, top: 772, width: 4, height: 110, background: K.tick, opacity: progress(t, C.due - 0.2, C.due + 0.2) }} />
        </div>
      )}
      {/* the big figure: 2 ms due, then the count to the real 24.60 ms */}
      {t > C.two1 - 0.2 && t < tlOut + 0.4 && (
        <div style={{ position: 'absolute', right: 140, top: 560, textAlign: 'right', display: 'flex', alignItems: 'baseline', gap: 24, flexDirection: 'row-reverse', opacity: 1 - progress(t, tlOut, tlOut + 0.35, leave) }}>
          {t < C.n24a - 0.15 ? (
            <div style={{ ...DISPLAY, fontSize: 120, color: K.tick, transform: `scale(${lerp(1.3, 1, pop(progress(t, C.two1 - 0.1, C.two1 + 0.25)))})`, transformOrigin: '100% 50%' }}>2 ms</div>
          ) : (
            <Count t={t} at={C.n24a - 0.15} dur={0.5} from={2} to={(brake as { measured_ms: number }).measured_ms} fmt={fmtMs} style={{ position: 'relative', fontSize: 120, color: K.late, fontFamily: '"Archivo Variable"', fontWeight: 850, fontStretch: '125%' }} />
          )}
          <div style={{ fontFamily: MONO, fontSize: 24, color: K.dim }}>{t < C.n24a - 0.15 ? 'deadline' : 'measured · real trace'}</div>
        </div>
      )}
      <Words t={t} words={[{ w: 'Today,', at: C.today - 0.05 }, { w: 'on', at: C.qnx1 - 0.2 }, { w: 'QNX 8.0', at: C.qnx1 - 0.05, c: K.tick }]} x={140} y={roadY > 200 ? 110 : 40} size={64} display out={C.command - 0.6} />
      <Words t={t} words={tk('a brake-by-wire demo', C.demo - 0.35, 0.08)} x={140} y={roadY > 200 ? 196 : 126} size={40} weight={500} color={K.ink2} out={C.command - 0.6} />
      <Src t={t} a={C.command} b={tlOut} y={1000}>QNX 8.0 target · video/runs/film-sem-lock.json</Src>
      <Src t={t} a={C.at60 + 0.3} b={C.nothing2 - 0.4} y={1000}>{`illustration · 60 mph × ${LATE_MS.toFixed(1)} ms late = ${EXTRA_M.toFixed(2)} m`}</Src>
      {dim > 0 && <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: dim }} />}
      <Words t={t} words={tk('Nothing crashes.', C.nothing2 - 0.05, 0.2)} x={0} y={380} size={110} display align="center" out={ROAD_OUT} />
      <Words t={t} words={[{ w: 'And', at: C.nothing3 - 0.05 }, { w: 'nothing', at: C.nothing3 + 0.1 }, { w: 'tells', at: C.nothing3 + 0.45 }, { w: 'you', at: C.nothing3 + 0.7 }, { w: 'why.', at: C.why - 0.05, c: K.late }]} x={0} y={560} size={64} weight={600} align="center" color={K.ink2} variant="blur" out={ROAD_OUT} />
    </div>
  );
};

export { land, tween, SANS };
