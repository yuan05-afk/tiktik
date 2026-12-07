// The film's pieces, in the grammar of Tiktik's report: one flat paper ground, ink type that rises out of a mask
// (no blur, no glow, no gradients), lanes drawn exactly as the report draws them, and one drawn vermilion mark at a
// time to point the eye. Every value is a pure function of t (film seconds).
import React from 'react';
import { Img, staticFile } from 'remotion';
import { C, MONO, S, SANS } from './theme';
import { glide, land, leave, progress, settle } from './lib/motion';

export const BLOCKED = new Set(['SEM', 'MUTEX', 'CONDVAR', 'SEND', 'REPLY']);

/** In and out of a mask: 0..1 for arriving, 0..1 for leaving. */
export function io(t: number, at: number, out?: number, dur = 0.5) {
  const p = progress(t, at - 0.02, at + dur, land);
  const q = out === undefined ? 0 : progress(t, out, out + 0.3, leave);
  return { p, q, shown: p > 0.001 && q < 0.999 };
}

/** A block that rises into place and leaves upward. */
export const Rise: React.FC<{ t: number; at: number; out?: number; style?: React.CSSProperties; children: React.ReactNode; dist?: number }> = ({ t, at, out, style, children, dist = 28 }) => {
  const a = io(t, at, out);
  if (!a.shown) return null;
  return <div style={{ position: 'absolute', ...style, opacity: Math.min(1, a.p * 1.5) * (1 - a.q), transform: `translateY(${((1 - a.p) * dist - a.q * dist * 0.6).toFixed(2)}px)` }}>{children}</div>;
};

export type Tok = { w: string; at: number; c?: string; mono?: boolean };
export const toks = (s: string, at: number, gap = 0.07): Tok[] => s.split(' ').map((w, i) => ({ w, at: at + i * gap }));

/** Words, each rising out of its own mask at its own time. */
export const Say: React.FC<{ t: number; words: Tok[]; x: number; y: number; size: number; out?: number; color?: string; weight?: number; width?: number; lh?: number }> = ({ t, words, x, y, size, out, color = C.ink, weight = 600, width = 1600, lh = 1.08 }) => {
  if (!words.length || t < words[0].at - 0.1) return null;
  if (out !== undefined && t > out + 0.6) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width, fontFamily: SANS, fontWeight: weight, fontSize: size, lineHeight: lh, letterSpacing: size > 100 ? -size * 0.035 : -size * 0.012, color }}>
      {words.map((wd, i) => {
        const pin = progress(t, wd.at - 0.03, wd.at + 0.36, land);
        const pout = out !== undefined ? progress(t, out + i * 0.012, out + 0.28 + i * 0.012, leave) : 0;
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'top', paddingBottom: size * 0.14, marginBottom: -size * 0.14, marginRight: size * 0.26 }}>
            <span style={{ display: 'inline-block', transform: `translateY(${((1 - pin) * 105 - pout * 105).toFixed(2)}%)`, color: wd.c ?? color, fontFamily: wd.mono ? MONO : SANS, fontWeight: wd.mono ? 500 : weight }}>{wd.w}</span>
          </span>
        );
      })}
    </div>
  );
};

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

/** A number that counts and lands on the real value. */
export const Count: React.FC<{ t: number; at: number; dur?: number; out?: number; from?: number; to: number; x: number; y: number; size?: number; color?: string; fmt?: (v: number) => string; mono?: boolean; align?: 'left' | 'right' }> = ({ t, at, dur = 0.9, out, from = 0, to, x, y, size = S.figure, color = C.ink, fmt = fmtInt, mono = false, align = 'left' }) => {
  const a = io(t, at, out, 0.4);
  if (!a.shown) return null;
  const v = from + (to - from) * progress(t, at, at + dur, settle);
  return (
    <div style={{ position: 'absolute', left: align === 'left' ? x : x - 1400, top: y, width: 1400, textAlign: align, overflow: 'hidden', paddingBottom: size * 0.08 }}>
      <div style={{ transform: `translateY(${((1 - a.p) * 70 - a.q * 100).toFixed(2)}%)`, fontFamily: mono ? MONO : SANS, fontWeight: mono ? 500 : 600, fontSize: size, lineHeight: 1.0, letterSpacing: -size * 0.03, color, fontVariantNumeric: 'tabular-nums lining-nums' }}>{fmt(v)}</div>
    </div>
  );
};

/** A hand-drawn ellipse round a box, drawn on, then lifted off. Coordinates in the parent's space. */
export const Ring: React.FC<{ t: number; at: number; out: number; x: number; y: number; w: number; h: number; color?: string; width?: number; pad?: number }> = ({ t, at, out, x, y, w, h, color = C.accent, width = 5, pad = 22 }) => {
  const p = progress(t, at, at + 0.5, settle);
  const q = progress(t, out, out + 0.28, leave);
  if (p <= 0 || q >= 1) return null;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2 + pad;
  const ry = h / 2 + pad * 0.8;
  const pts = Array.from({ length: 73 }, (_, i) => {
    const a = -Math.PI * 0.62 + (i / 72) * Math.PI * 2.1;
    const wob = 1 + 0.02 * Math.sin(i * 0.5);
    return `${(cx + rx * wob * Math.cos(a)).toFixed(1)},${(cy + ry * wob * Math.sin(a) * (1 + i * 0.0007)).toFixed(1)}`;
  });
  const L = Math.PI * (rx + ry) * 1.06;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible', pointerEvents: 'none', opacity: 1 - q }}>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={L} strokeDashoffset={L * (1 - p)} />
    </svg>
  );
};

/** A drawn underline. */
export const Under: React.FC<{ t: number; at: number; out: number; x: number; y: number; w: number; color?: string; width?: number }> = ({ t, at, out, x, y, w, color = C.accent, width = 5 }) => {
  const p = progress(t, at, at + 0.45, settle);
  const q = progress(t, out, out + 0.28, leave);
  if (p <= 0 || q >= 1) return null;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible', pointerEvents: 'none', opacity: 1 - q }}>
      <path d={`M${x},${y} q${w / 2},${-5} ${w},${2}`} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={w * 1.1} strokeDashoffset={w * 1.1 * (1 - p)} />
    </svg>
  );
};

// ------------------------------------------------------------------------------------------------------ lanes
export type Iv = [number, number, string, number?];
export type Lane = { label: string; sub?: string; mono?: boolean; iv: Iv[] };

export function stateFill(st: string, pat: string) {
  if (st === 'RUNNING') return C.running;
  if (st === 'READY') return `url(#${pat})`;
  if (BLOCKED.has(st)) return C.accent;
  return C.idle;
}

/**
 * Thread lanes drawn the way the report draws them. `reveal` is the playhead in domain units (bars are drawn up to it);
 * `rowAt` makes each row appear at its own time; `subAt` swaps in each row's second line.
 */
export const Lanes: React.FC<{
  t: number; id: string; lanes: Lane[]; x: number; y: number; labelW: number; w: number; rowH?: number; barH?: number;
  domain: [number, number]; reveal?: number; rowAt?: number[]; subAt?: number[]; opacity?: number; fade?: number[];
}> = ({ t, id, lanes, x, y, labelW, w, rowH = 118, barH = 46, domain, reveal, rowAt, subAt, opacity = 1, fade }) => {
  const [d0, d1] = domain;
  const px = (v: number) => ((Math.min(d1, Math.max(d0, v)) - d0) / (d1 - d0)) * w;
  const play = reveal ?? d1;
  const pat = `ready-${id}`;
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity }}>
      {lanes.map((ln, r) => {
        const at = rowAt ? rowAt[r] : -1;
        const a = io(t, at, undefined, 0.45);
        if (!a.shown && at >= 0) return null;
        const sub = subAt ? progress(t, subAt[r], subAt[r] + 0.4, land) : 1;
        const rowOp = (fade ? fade[r] : 1) * Math.min(1, a.p * 1.4);
        return (
          <div key={r} style={{ position: 'absolute', left: 0, top: r * rowH, opacity: rowOp, transform: `translateY(${((1 - a.p) * 18).toFixed(2)}px)` }}>
            <div style={{ position: 'absolute', left: 0, top: (barH - 40) / 2 - 6, width: labelW - 30 }}>
              <div style={{ fontFamily: ln.mono ? MONO : SANS, fontWeight: ln.mono ? 500 : 600, fontSize: S.label, color: C.ink, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{ln.label}</div>
              {ln.sub && (
                <div style={{ fontFamily: SANS, fontSize: S.note, color: C.dim, marginTop: 6, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  <div style={{ transform: `translateY(${((1 - sub) * 100).toFixed(1)}%)` }}>{ln.sub}</div>
                </div>
              )}
            </div>
            <svg width={w} height={barH} style={{ position: 'absolute', left: labelW, top: 0, overflow: 'visible' }}>
              <defs>
                <pattern id={pat} width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={9} height={9} fill={C.readyBg} />
                  <rect width={3.2} height={9} fill={C.readyStripe} />
                </pattern>
              </defs>
              <rect x={0} y={barH / 2 - 1} width={w} height={2} fill={C.rule} />
              {ln.iv.map(([s, e, st], i) => {
                if (s >= play) return null;
                const x0 = px(s);
                const x1 = px(Math.min(e, play));
                if (x1 - x0 <= 0.05) return null;
                return <rect key={i} x={x0} y={0} width={x1 - x0} height={barH} fill={stateFill(st, pat)} />;
              })}
            </svg>
          </div>
        );
      })}
    </div>
  );
};

/** Axis under the lanes: ticks in domain units. */
export const Axis: React.FC<{ t: number; at: number; out?: number; x: number; y: number; w: number; domain: [number, number]; ticks: number[]; unit: string }> = ({ t, at, out, x, y, w, domain, ticks, unit }) => {
  const a = io(t, at, out, 0.5);
  if (!a.shown) return null;
  const [d0, d1] = domain;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: 60, opacity: Math.min(1, a.p * 1.5) * (1 - a.q) }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: 2, background: C.ruleStrong }} />
      {ticks.map((v) => {
        const tx = ((v - d0) / (d1 - d0)) * w;
        return (
          <div key={v} style={{ position: 'absolute', left: tx, top: 0 }}>
            <div style={{ width: 2, height: 12, background: C.ruleStrong }} />
            <div style={{ position: 'absolute', left: -80, width: 160, top: 18, textAlign: 'center', fontFamily: MONO, fontSize: S.note, color: C.dim }}>
              {v}
              {v === ticks[ticks.length - 1] ? ` ${unit}` : ''}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------- screenshots
export type Rect = { x: number; y: number; w: number; h: number };
type Shots = Record<string, { size: { w: number; h: number }; boxes: Record<string, Rect | null> }>;

/** Camera rect at t from keyframes [time, rect]: glides between keys, holds at the ends. */
export function camAt(t: number, keys: Array<[number, Rect]>): Rect {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, r1] = keys[i];
    const [t0, r0] = keys[i - 1];
    if (t <= t1) {
      const p = glide(Math.min(1, Math.max(0, (t - t0) / Math.max(1e-6, t1 - t0))));
      return { x: r0.x + (r1.x - r0.x) * p, y: r0.y + (r1.y - r0.y) * p, w: r0.w + (r1.w - r0.w) * p, h: r0.h + (r1.h - r0.h) * p };
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * A real screenshot (CSS px, captured at DPR 2) shown through a camera. `cam` is the CSS-px rect to fit inside the
 * on-screen `frame`. Children are drawn in the screenshot's CSS coordinates, so marks ride the camera.
 */
export const Shot: React.FC<{ shots: Shots; name: string; cam: Rect; frame: Rect; opacity?: number; radius?: number; children?: React.ReactNode }> = ({ shots, name, cam, frame, opacity = 1, radius = 6, children }) => {
  const sz = shots[name].size;
  const k = Math.min(frame.w / cam.w, frame.h / cam.h);
  const ox = frame.w / 2 - (cam.x + cam.w / 2) * k;
  const oy = frame.h / 2 - (cam.y + cam.h / 2) * k;
  return (
    <div style={{ position: 'absolute', left: frame.x, top: frame.y, width: frame.w, height: frame.h, overflow: 'hidden', borderRadius: radius, opacity, outline: `1px solid ${C.rule}` }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: sz.w, height: sz.h, transformOrigin: '0 0', transform: `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) scale(${k.toFixed(5)})` }}>
        <Img src={staticFile(`shots/${name}.png`)} style={{ width: sz.w, height: sz.h, display: 'block' }} />
        {children}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------------------------- terminal
export type TLine = { text: string; at: number; type?: boolean; color?: string; hi?: string };

/** A terminal panel: commands type at 34 characters a second, output lines appear whole. `hi` marks a span in the accent. */
export const Term: React.FC<{ t: number; at: number; out?: number; x: number; y: number; w: number; h: number; title: string; lines: TLine[]; size?: number }> = ({ t, at, out, x, y, w, h, title, lines, size = 30 }) => {
  const a = io(t, at, out, 0.5);
  if (!a.shown) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, background: C.term, borderRadius: 10, opacity: Math.min(1, a.p * 1.5) * (1 - a.q), transform: `translateY(${((1 - a.p) * 30 - a.q * 20).toFixed(2)}px)`, overflow: 'hidden' }}>
      <div style={{ height: 58, borderBottom: '1px solid #34322D', display: 'flex', alignItems: 'center', paddingLeft: 28, fontFamily: SANS, fontSize: S.note, color: C.termDim }}>{title}</div>
      <div style={{ padding: '22px 32px', fontFamily: MONO, fontSize: size, lineHeight: 1.5, color: C.termInk, whiteSpace: 'pre' }}>
        {lines.map((ln, i) => {
          if (t < ln.at) return null;
          let text = ln.text;
          if (ln.type) text = text.slice(0, Math.max(0, Math.floor((t - ln.at) * 34)));
          const k = ln.hi ? text.indexOf(ln.hi) : -1;
          return (
            <div key={i} style={{ color: ln.color ?? C.termInk }}>
              {k >= 0 ? (
                <>
                  {text.slice(0, k)}
                  <span style={{ color: '#E8774E' }}>{ln.hi}</span>
                  {text.slice(k + ln.hi!.length)}
                </>
              ) : (
                text
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** A small source note in the corner zone above the bottom margin. */
export const Note: React.FC<{ t: number; at: number; out?: number; x?: number; y?: number; children: React.ReactNode; align?: 'left' | 'right' }> = ({ t, at, out, x = 160, y = 926, children, align = 'left' }) => (
  <Rise t={t} at={at} out={out} dist={10} style={{ left: align === 'left' ? x : undefined, right: align === 'right' ? x : undefined, top: y, fontFamily: SANS, fontSize: S.note, color: C.dim, whiteSpace: 'nowrap' }}>
    {children}
  </Rise>
);
