// v2 building blocks. Everything is a pure function of film time t (seconds).
import React from 'react';
import { DISPLAY, K, MONO, SANS } from './theme';
import { land, leave, progress, settle, tween, type Ease } from '../lib/motion';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
/** Back-out with a small overshoot, for one or two hero moments only. */
export const pop: Ease = (x) => {
  const c = 1.9;
  return x >= 1 ? 1 : 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
// Landing ease. Gentle enough that the first frame moves under a fifth of the way (a steeper curve reads as a jump).
export const expo: Ease = (x) => (x >= 1 ? 1 : (1 - Math.pow(2, -8 * x)) / (1 - Math.pow(2, -8)));

/** In/out envelope: p rises over inDur from `a`, q rises over outDur from `b`. */
export function env(t: number, a: number, b = 1e9, inDur = 0.45, outDur = 0.3, inE: Ease = expo, outE: Ease = leave) {
  return { p: progress(t, a, a + inDur, inE), q: progress(t, b, b + outDur, outE), on: t >= a - 0.001 && t <= b + outDur };
}

export type Tok = { w: string; at: number; c?: string; mono?: boolean };
type Variant = 'rise' | 'blur' | 'punch' | 'slide';

/** Words that arrive on their spoken word. `rise`: up out of a mask; `blur`: blur-to-sharp; `punch`: scale down into
 * place; `slide`: from the right. Exits are always faster than entrances. */
export const Words: React.FC<{
  t: number; words: Tok[]; x: number; y: number; size: number; variant?: Variant; out?: number; color?: string;
  display?: boolean; weight?: number; width?: number; align?: 'left' | 'center' | 'right'; lh?: number; gap?: number; style?: React.CSSProperties;
}> = ({ t, words, x, y, size, variant = 'rise', out = 1e9, color = K.ink, display, weight = 650, width, align = 'left', lh = 1.04, gap = 0.26, style }) => {
  if (!words.length || t < words[0].at - 0.05) return null;
  const q = progress(t, out, out + 0.28, leave);
  if (q >= 1) return null;
  const base: React.CSSProperties = display ? { ...DISPLAY } : { fontFamily: SANS, fontWeight: weight, letterSpacing: '-0.015em' };
  return (
    <div style={{ position: 'absolute', left: align === 'center' ? 0 : x, right: align === 'right' ? x : align === 'center' ? 0 : undefined, top: y, width: align === 'center' ? undefined : width, textAlign: align, fontSize: size, lineHeight: lh, color, opacity: 1 - q, transform: `translateY(${(-q * 24).toFixed(1)}px)`, ...base, ...style }}>
      {words.map((wd, i) => {
        const p = progress(t, wd.at, wd.at + (variant === 'punch' ? 0.36 : 0.62), variant === 'punch' ? pop : expo);
        const font: React.CSSProperties = wd.mono ? { fontFamily: MONO, fontStretch: '100%', letterSpacing: '-0.02em', fontWeight: 600 } : {};
        let inner: React.CSSProperties = {};
        if (variant === 'rise') inner = { transform: `translateY(${((1 - p) * 105).toFixed(1)}%)` };
        if (variant === 'blur') inner = { filter: `blur(${((1 - p) * 14).toFixed(1)}px)`, opacity: p, transform: `translateY(${((1 - p) * 18).toFixed(1)}px)` };
        if (variant === 'punch') inner = { transform: `scale(${(1.45 - 0.45 * p).toFixed(3)})`, opacity: clamp(p * 3), display: 'inline-block' };
        if (variant === 'slide') inner = { transform: `translateX(${((1 - p) * 60).toFixed(1)}px)`, opacity: p };
        return (
          <span key={i} style={{ display: 'inline-block', overflow: variant === 'rise' ? 'hidden' : 'visible', verticalAlign: 'top', marginRight: i < words.length - 1 ? `${gap}em` : 0, paddingBottom: variant === 'rise' ? '0.08em' : 0 }}>
            <span style={{ display: 'inline-block', color: wd.c ?? color, ...font, ...inner }}>{wd.w}</span>
          </span>
        );
      })}
    </div>
  );
};

/** Split a string into tokens spaced `step` apart from `at`. `^word` gets `hi` colour, `~word` is monospace. */
export const tk = (s: string, at: number, step = 0.09, hi: string = K.tick): Tok[] =>
  s.split(' ').map((raw, i) => ({ w: raw.replace(/[\^~]/g, ''), at: at + i * step, c: raw.includes('^') ? hi : undefined, mono: raw.includes('~') }));

/** A block that enters and leaves. kind: fade | up | scale | left | right | blur. */
export const Show: React.FC<{ t: number; a: number; b?: number; kind?: string; inDur?: number; outDur?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ t, a, b = 1e9, kind = 'up', inDur = 0.5, outDur = 0.3, style, children }) => {
  const e = env(t, a, b, inDur, outDur);
  if (!e.on || e.p <= 0) return null;
  const p = e.p, q = e.q;
  let tf = '';
  let filter: string | undefined;
  if (kind === 'up') tf = `translateY(${((1 - p) * 40 - q * 30).toFixed(1)}px)`;
  if (kind === 'scale') tf = `scale(${(0.9 + 0.1 * p + q * 0.06).toFixed(3)})`;
  if (kind === 'left') tf = `translateX(${((1 - p) * -80 - q * 60).toFixed(1)}px)`;
  if (kind === 'right') tf = `translateX(${((1 - p) * 80 + q * 60).toFixed(1)}px)`;
  if (kind === 'blur') filter = `blur(${((1 - p) * 16 + q * 10).toFixed(1)}px)`;
  return <div style={{ position: 'absolute', opacity: clamp(p * 1.6) * (1 - q), transform: tf, filter, ...style }}>{children}</div>;
};

/** Counter that steps per frame. */
export const Count: React.FC<{ t: number; at: number; dur: number; from?: number; to: number; fmt?: (v: number) => string; ease?: Ease; style?: React.CSSProperties }> = ({ t, at, dur, from = 0, to, fmt = (v) => Math.round(v).toLocaleString('en-US'), ease = settle, style }) => {
  if (t < at) return null;
  const v = tween(t, at, at + dur, from, to, ease);
  return <div style={{ position: 'absolute', fontFamily: MONO, fontWeight: 700, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.03em', ...style }}>{fmt(v)}</div>;
};

/** The Tiktik mark: a stopwatch whose hands read 10:08, which is also a check mark. draw 0..1 draws the case; hands
 * 0..1 swings the hands from 12:00 into the check. */
export const Mark: React.FC<{ size: number; color?: string; hand?: string; draw?: number; hands?: number; stroke?: number; style?: React.CSSProperties }> = ({ size, color = K.ink, hand = K.tick, draw = 1, hands = 1, stroke = 13, style }) => {
  const c = 100, cy = 112, r = 74, circ = 2 * Math.PI * r;
  const a1 = ((-58 * hands) * Math.PI) / 180;
  const a2 = ((42 * hands) * Math.PI) / 180;
  const l1 = 34, l2 = 58;
  const h1 = [c + Math.sin(a1) * l1, cy - Math.cos(a1) * l1];
  const h2 = [c + Math.sin(a2) * l2, cy - Math.cos(a2) * l2];
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" style={style}>
      <g opacity={clamp(draw * 3)}>
        <rect x={86} y={10} width={28} height={16} rx={3} fill={color} transform={`translate(0 ${((1 - clamp(draw * 1.5)) * 14).toFixed(1)})`} />
        <rect x={95} y={22} width={10} height={16} fill={color} />
      </g>
      <circle cx={c} cy={cy} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${(circ * draw).toFixed(1)} ${circ}`} transform={`rotate(-90 ${c} ${cy})`} strokeLinecap="round" />
      {hands > 0 && <polyline points={`${h1[0].toFixed(1)},${h1[1].toFixed(1)} ${c},${cy} ${h2[0].toFixed(1)},${h2[1].toFixed(1)}`} fill="none" stroke={hand} strokeWidth={stroke + 1} strokeLinecap="round" strokeLinejoin="round" opacity={clamp(hands * 4)} />}
    </svg>
  );
};

/** "tiktik" with the two i-dots as signal squares that light on `lit`. */
export const Wordmark: React.FC<{ size: number; color?: string; dot?: string; lit?: [number, number]; reveal?: number }> = ({ size, color = K.ink, dot = K.tick, lit = [1, 1], reveal = 1 }) => {
  const letters = ['t', 'ı', 'k', 't', 'ı', 'k'];
  let iIndex = 0;
  return (
    <div style={{ ...DISPLAY, fontSize: size, lineHeight: 0.9, color, whiteSpace: 'nowrap', display: 'flex' }}>
      {letters.map((ch, i) => {
        const p = clamp(reveal * 6 - i);
        const isI = ch === 'ı';
        const li = isI ? lit[iIndex++] : 0;
        return (
          <span key={i} style={{ position: 'relative', display: 'inline-block', overflow: 'hidden', paddingTop: '0.25em', marginTop: '-0.25em' }}>
            <span style={{ display: 'inline-block', transform: `translateY(${((1 - expo(p)) * 110).toFixed(1)}%)` }}>
              {ch}
              {isI && <span style={{ position: 'absolute', left: '50%', top: '0.05em', width: '0.17em', height: '0.17em', marginLeft: '-0.085em', background: dot, opacity: 0.35 + 0.65 * li, transform: `scale(${(1 + 0.25 * li).toFixed(3)})` }} />}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** A generic car from above, nose to the right. No brand. `brake` lights the rear lamps. */
export const Car: React.FC<{ w: number; body?: string; glass?: string; brake?: number; style?: React.CSSProperties }> = ({ w, body = K.ink, glass = K.bg2, brake = 0, style }) => {
  const h = w * 0.44;
  const lamp = brake > 0 ? K.late : '#5A1F1A';
  return (
    <svg width={w} height={h} viewBox="0 0 450 198" style={style}>
      <rect x={70} y={6} width={62} height={18} rx={6} fill="#050607" />
      <rect x={320} y={6} width={62} height={18} rx={6} fill="#050607" />
      <rect x={70} y={174} width={62} height={18} rx={6} fill="#050607" />
      <rect x={320} y={174} width={62} height={18} rx={6} fill="#050607" />
      <path d="M30,30 C30,18 40,14 60,14 L360,14 C410,14 440,40 444,99 C440,158 410,184 360,184 L60,184 C40,184 30,180 30,168 Z" fill={body} />
      <path d="M300,34 C330,38 352,60 356,99 C352,138 330,160 300,164 L282,150 C288,130 290,115 290,99 C290,83 288,68 282,48 Z" fill={glass} />
      <path d="M120,42 C108,62 104,80 104,99 C104,118 108,136 120,156 L146,150 C140,132 138,116 138,99 C138,82 140,66 146,48 Z" fill={glass} />
      <rect x={160} y={44} width={110} height={110} rx={10} fill={body} stroke={glass} strokeWidth={3} opacity={0.9} />
      <rect x={262} y={2} width={20} height={14} rx={4} fill={body} />
      <rect x={262} y={182} width={20} height={14} rx={4} fill={body} />
      <rect x={426} y={34} width={12} height={28} rx={5} fill="#FFF7D6" />
      <rect x={426} y={136} width={12} height={28} rx={5} fill="#FFF7D6" />
      <rect x={30} y={30} width={10} height={34} rx={4} fill={lamp} />
      <rect x={30} y={134} width={10} height={34} rx={4} fill={lamp} />
      {brake > 0 && <rect x={0} y={20} width={30} height={158} fill={K.late} opacity={0.18 * brake} rx={8} />}
    </svg>
  );
};

/** Lane state colours in the film's grammar. */
const BLOCKED = new Set(['SEM', 'MUTEX', 'CONDVAR', 'SEND', 'REPLY', 'JOIN', 'MUON_MUTEX', 'WAITPAGE', 'WAITTHREAD', 'STACK', 'NET_SEND', 'NET_REPLY']);
export const laneFill = (st: string, hatchId: string) =>
  st === 'RUNNING' ? K.running : st === 'READY' ? `url(#${hatchId})` : BLOCKED.has(st) ? K.late : 'transparent';

export type Iv = [number, number, string, number?];
export type Lane = { label: string; sub?: string; iv: Iv[]; mono?: boolean };

/** Thread lanes drawn up to `reveal` (domain units). */
export const Lanes: React.FC<{ t: number; id: string; lanes: Lane[]; x: number; y: number; labelW: number; w: number; rowH: number; barH: number; domain: [number, number]; reveal: number; rowAt: number[]; opacity?: number; labelSize?: number }> = ({ t, id, lanes, x, y, labelW, w, rowH, barH, domain, reveal, rowAt, opacity = 1, labelSize = 34 }) => {
  const px = (v: number) => ((v - domain[0]) / (domain[1] - domain[0])) * w;
  const cut = Math.max(domain[0], Math.min(domain[1], reveal));
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity }}>
      <svg width={labelW + w + 4} height={lanes.length * rowH} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <defs>
          <pattern id={`h-${id}`} width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={10} height={10} fill="#262B31" />
            <rect width={3.4} height={10} fill="#79818A" />
          </pattern>
        </defs>
        {lanes.map((ln, r) => {
          const p = progress(t, rowAt[r] ?? 0, (rowAt[r] ?? 0) + 0.5, expo);
          if (p <= 0) return null;
          const yy = r * rowH + (rowH - barH) / 2;
          return (
            <g key={r} opacity={p}>
              <rect x={labelW} y={yy + barH / 2 - 1} width={w * p} height={2} fill={K.line} />
              {ln.iv.map(([s, e, st], i) => {
                if (s >= cut) return null;
                const e2 = Math.min(e, cut);
                const a = px(Math.max(s, domain[0])), b = px(e2);
                if (b - a <= 0.2) return null;
                const f = laneFill(st, `h-${id}`);
                if (f === 'transparent') return null;
                return <rect key={i} x={labelW + a} y={yy} width={Math.max(1, b - a)} height={barH} fill={f} rx={2} />;
              })}
            </g>
          );
        })}
      </svg>
      {lanes.map((ln, r) => {
        const p = progress(t, rowAt[r] ?? 0, (rowAt[r] ?? 0) + 0.5, expo);
        return (
          <div key={r} style={{ position: 'absolute', left: 0, top: r * rowH + rowH / 2 - (ln.sub ? labelSize * 0.95 : labelSize * 0.6), width: labelW - 30, opacity: p, transform: `translateX(${((1 - p) * -24).toFixed(1)}px)` }}>
            <div style={{ fontFamily: ln.mono ? MONO : SANS, fontWeight: 650, fontSize: ln.mono ? labelSize * 0.88 : labelSize, color: K.ink, whiteSpace: 'nowrap' }}>{ln.label}</div>
            {ln.sub && <div style={{ fontFamily: SANS, fontSize: 26, color: K.dim, marginTop: 4, whiteSpace: 'nowrap' }}>{ln.sub}</div>}
          </div>
        );
      })}
    </div>
  );
};

/** Camera: children are laid out on a 1920x1080 world; (cx, cy) is the world point at screen centre. */
export const Cam: React.FC<{ cx: number; cy: number; zoom: number; rot?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ cx, cy, zoom, rot = 0, children, style }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0', transform: `translate(960px, 540px) rotate(${rot}deg) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)}px, ${(-cy).toFixed(2)}px)`, ...style }}>
    {children}
  </div>
);

/** A short decaying shake after `at` (impact). */
export const shake = (t: number, at: number, amp = 10, dur = 0.45) => {
  if (t < at || t > at + dur) return { x: 0, y: 0 };
  const k = 1 - (t - at) / dur;
  return { x: Math.sin((t - at) * 90) * amp * k * k, y: Math.cos((t - at) * 70) * amp * 0.6 * k * k };
};

export const Panel: React.FC<{ style?: React.CSSProperties; children?: React.ReactNode }> = ({ style, children }) => (
  <div style={{ position: 'absolute', background: K.panel, border: `1px solid ${K.line}`, borderRadius: 14, ...style }}>{children}</div>
);

/** Lime check / red cross glyphs drawn as strokes (so they can draw on). */
export const Check: React.FC<{ size: number; color?: string; p?: number }> = ({ size, color = K.tick, p = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40"><polyline points="8,21 17,30 33,11" fill="none" stroke={color} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${(40 * p).toFixed(1)} 40`} /></svg>
);
export const Cross: React.FC<{ size: number; color?: string; p?: number }> = ({ size, color = K.late, p = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40"><g stroke={color} strokeWidth={5.5} strokeLinecap="round" opacity={clamp(p * 2)}><line x1={10} y1={10} x2={30} y2={30} /><line x1={30} y1={10} x2={10} y2={30} /></g></svg>
);

export { land, leave, progress, settle, tween };
