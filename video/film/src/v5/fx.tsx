// Transitions and illustration pieces for v2.
import React from 'react';
import { K, MONO, SANS } from './theme';
import { clamp, expo, progress, leave } from './kit';

/** Full-frame cover that sweeps across: covers [a, a+d/2], uncovers [a+d/2, a+d]. dir 1 = left to right. */
export const Wipe: React.FC<{ t: number; a: number; d?: number; color?: string; dir?: 1 | -1 }> = ({ t, a, d = 0.5, color = K.tick, dir = 1 }) => {
  if (t < a || t > a + d) return null;
  const p = (t - a) / d;
  const x0 = p < 0.5 ? 0 : (p - 0.5) * 2;
  const x1 = p < 0.5 ? p * 2 : 1;
  const e = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : 1 - Math.pow(1 - v, 3));
  const L = e(x0) * 2120 - 100, R = e(x1) * 2120 - 100;
  const left = dir === 1 ? L : 1920 - R;
  return <div style={{ position: 'absolute', top: 0, height: 1080, left, width: Math.max(0, R - L), background: color, transform: 'skewX(-8deg)', filter: 'blur(5px)' }} />;
};

/** A short flash of `color` that decays. */
export const Flash: React.FC<{ t: number; a: number; d?: number; color?: string; max?: number }> = ({ t, a, d = 0.35, color = K.ink, max = 0.85 }) => {
  if (t < a || t > a + d) return null;
  const k = 1 - (t - a) / d;
  return <div style={{ position: 'absolute', inset: 0, background: color, opacity: max * k * k, mixBlendMode: 'screen' }} />;
};

/** Black frame(s) between a and b. */
export const Black: React.FC<{ t: number; a: number; b: number }> = ({ t, a, b }) => (t >= a && t < b ? <div style={{ position: 'absolute', inset: 0, background: '#000' }} /> : null);

/** Soft vignette and a static grain texture that shifts per frame, so the flat ground breathes. */
export const Atmos: React.FC<{ t: number }> = ({ t }) => {
  void t;
  const f = 0; // static grain: a grain that changes every frame or two makes flat dark frames flicker and read as low fps
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.42) 100%)', pointerEvents: 'none' }} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: 0, mixBlendMode: 'overlay', pointerEvents: 'none' }}>
        <filter id={`g${f}`}><feTurbulence type="fractalNoise" baseFrequency={0.9} numOctaves={2} seed={f + 1} stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width={1920} height={1080} filter={`url(#g${f})`} />
      </svg>
    </>
  );
};

/** Small caption that marks a picture as an illustration or names its source. */
export const Src: React.FC<{ t: number; a: number; b?: number; children: React.ReactNode; x?: number; y?: number; right?: boolean; color?: string }> = ({ t, a, b = 1e9, children, x = 140, y = 1000, right, color = K.dim }) => {
  const p = progress(t, a, a + 0.5, expo);
  const q = progress(t, b, b + 0.25, leave);
  if (p <= 0 || q >= 1) return null;
  return (
    <div style={{ position: 'absolute', top: y, left: right ? undefined : x, right: right ? x : undefined, fontFamily: MONO, fontSize: 24, letterSpacing: '0.01em', color, opacity: p * (1 - q), whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ width: 8, height: 8, background: color, display: 'inline-block' }} />
      {children}
    </div>
  );
};

/** A line-art lander on a horizon, drawn on by `draw` 0..1 (illustration, no agency marks). */
export const Lander: React.FC<{ draw: number; x: number; y: number; s?: number; color?: string; lit?: string }> = ({ draw, x, y, s = 1, color = K.ink, lit }) => {
  const d = (len: number, k: number) => ({ strokeDasharray: `${(len * clamp(draw * 1.6 - k)).toFixed(1)} ${len}` });
  return (
    <svg width={520 * s} height={300 * s} viewBox="0 0 520 300" style={{ position: 'absolute', left: x, top: y, overflow: 'visible' }}>
      <g fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
        {/* three petals opened flat */}
        <polyline points="260,214 120,250 200,180 260,214" style={d(420, 0)} />
        <polyline points="260,214 400,250 320,180 260,214" style={d(420, 0.1)} />
        <polyline points="200,180 260,120 320,180" style={d(220, 0.2)} />
        {/* mast and camera head */}
        <line x1={260} y1={150} x2={260} y2={64} style={d(90, 0.3)} />
        <rect x={238} y={36} width={44} height={28} rx={4} style={d(150, 0.35)} />
        {/* antenna dish */}
        <path d="M300,120 q24,-30 52,-6" style={d(70, 0.4)} />
        <line x1={318} y1={128} x2={326} y2={110} style={d(24, 0.45)} />
        {/* the small rover on the ramp */}
        <rect x={420} y={232} width={56} height={22} rx={3} style={d(160, 0.5)} />
        <circle cx={428} cy={262} r={7} style={d(44, 0.55)} />
        <circle cx={448} cy={262} r={7} style={d(44, 0.55)} />
        <circle cx={468} cy={262} r={7} style={d(44, 0.55)} />
        <line x1={400} y1={250} x2={420} y2={244} style={d(24, 0.5)} />
      </g>
      {lit && <circle cx={260} cy={50} r={6} fill={lit} />}
    </svg>
  );
};

/** Ground line with a few rocks, drawn on. */
export const Horizon: React.FC<{ draw: number; y: number; color?: string }> = ({ draw, y, color = K.line2 }) => (
  <svg width={1920} height={400} style={{ position: 'absolute', left: 0, top: y, overflow: 'visible' }}>
    <path d="M-20,80 C300,40 700,30 960,36 C1300,44 1600,60 1940,96" fill="none" stroke={color} strokeWidth={3} strokeDasharray={`${2200 * draw} 2200`} />
    {[[260, 74, 22], [520, 50, 12], [1380, 58, 16], [1620, 72, 26], [1760, 84, 10], [820, 40, 8]].map(([x, yy, r], i) => (
      <path key={i} d={`M${x - r},${yy} q${r},-${r * 1.1} ${r * 2},0`} fill="none" stroke={color} strokeWidth={3} opacity={clamp(draw * 2 - 0.6 - i * 0.08)} />
    ))}
    {Array.from({ length: 26 }, (_, i) => (
      <line key={i} x1={i * 80 - 20} y1={130 + (i % 3) * 40} x2={i * 80 + 20 + (i % 4) * 8} y2={130 + (i % 3) * 40} stroke={color} strokeWidth={2} opacity={0.6 * clamp(draw * 2 - 1)} />
    ))}
  </svg>
);

/** Padlock glyph. */
export const Lock: React.FC<{ size: number; color?: string; open?: number; style?: React.CSSProperties }> = ({ size, color = K.ink, open = 0, style }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" style={style}>
    <path d={`M12,18 V12 a8,8 0 0 1 16,0 V${18 - open * 6}`} fill="none" stroke={color} strokeWidth={4} transform={`translate(0 ${-open * 4})`} />
    <rect x={8} y={18} width={24} height={18} rx={3} fill={color} />
  </svg>
);

export const Tag: React.FC<{ children: React.ReactNode; color?: string; bg?: string; size?: number; style?: React.CSSProperties }> = ({ children, color = K.ink, bg = K.panel, size = 26, style }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: MONO, fontSize: size, fontWeight: 600, color, background: bg, border: `1px solid ${K.line2}`, borderRadius: 8, padding: '6px 14px', whiteSpace: 'nowrap', ...style }}>{children}</span>
);

export const Label: React.FC<{ children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({ children, color = K.dim, style }) => (
  <div style={{ position: 'absolute', fontFamily: MONO, fontSize: 24, letterSpacing: '0.08em', textTransform: 'uppercase', color, whiteSpace: 'nowrap', ...style }}>{children}</div>
);

export { SANS };
