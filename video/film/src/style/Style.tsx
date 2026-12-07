// Style frames: three candidate looks for the v2 film, each rendering the same two moments (the stakes on the road,
// and the Tiktik mark). Not part of the film; a decision aid.  npx remotion still src/index.ts Style-A out.png
import React from 'react';
import { AbsoluteFill } from 'remotion';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/big-shoulders-display/800';
import '@fontsource/big-shoulders-display/900';

export type Look = {
  name: string;
  bg: string; surface: string; road: string; ink: string; dim: string; line: string;
  tick: string; // Tiktik's own colour: on time, the mark, the product
  late: string; // a missed deadline, and nothing else
  display: React.CSSProperties; // display face
  body: string; mono: string;
};

const MONO = '"JetBrains Mono Variable", monospace';
export const LOOKS: Record<string, Look> = {
  A: {
    name: 'Telemetry', bg: '#0E1012', surface: '#171A1E', road: '#1E2227', ink: '#F2F3EF', dim: '#8B9299', line: '#2C3137',
    tick: '#C8F53A', late: '#FF4B3A',
    display: { fontFamily: '"Archivo Variable"', fontWeight: 860, fontStretch: '125%', letterSpacing: '-0.035em' },
    body: '"Archivo Variable"', mono: MONO,
  },
  B: {
    name: 'Engineering manual', bg: '#EEF0F3', surface: '#FFFFFF', road: '#D9DDE3', ink: '#0C0D0F', dim: '#5A6069', line: '#C3C8D0',
    tick: '#1747FF', late: '#E3122C',
    display: { fontFamily: '"Big Shoulders Display"', fontWeight: 900, letterSpacing: '-0.01em', textTransform: 'uppercase' },
    body: '"Archivo Variable"', mono: MONO,
  },
  C: {
    name: 'Mission control', bg: '#0A1020', surface: '#111A31', road: '#16213D', ink: '#E8EEFA', dim: '#8C99B8', line: '#24304F',
    tick: '#8BD8FF', late: '#FF5A4D',
    display: { fontFamily: '"Bricolage Grotesque Variable"', fontWeight: 780, letterSpacing: '-0.04em' },
    body: '"Bricolage Grotesque Variable"', mono: MONO,
  },
};

/** The Tiktik mark: a stopwatch whose hands read 10:08, which is also a check mark. */
export const Mark: React.FC<{ size: number; color: string; hand?: string; stroke?: number }> = ({ size, color, hand, stroke = 13 }) => {
  const c = 100, cy = 112, r = 74;
  const a1 = (-58 * Math.PI) / 180; // hour hand towards 10
  const a2 = (42 * Math.PI) / 180; // minute hand towards 1:30
  const h1 = [c + Math.sin(a1) * 34, cy - Math.cos(a1) * 34];
  const h2 = [c + Math.sin(a2) * 58, cy - Math.cos(a2) * 58];
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <rect x={86} y={10} width={28} height={16} rx={3} fill={color} />
      <rect x={95} y={22} width={10} height={16} fill={color} />
      <circle cx={c} cy={cy} r={r} fill="none" stroke={color} strokeWidth={stroke} />
      <polyline points={`${h1[0]},${h1[1]} ${c},${cy} ${h2[0]},${h2[1]}`} fill="none" stroke={hand ?? color} strokeWidth={stroke + 1} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/** A generic car from above, pointing right. No brand. */
export const Car: React.FC<{ x: number; y: number; w: number; body: string; glass: string; light: string }> = ({ x, y, w, body, glass, light }) => {
  const h = w * 0.46;
  return (
    <svg style={{ position: 'absolute', left: x, top: y - h / 2 }} width={w} height={h} viewBox="0 0 200 92">
      <rect x={14} y={2} width={30} height={10} rx={3} fill="#000" opacity={0.55} />
      <rect x={140} y={2} width={30} height={10} rx={3} fill="#000" opacity={0.55} />
      <rect x={14} y={80} width={30} height={10} rx={3} fill="#000" opacity={0.55} />
      <rect x={140} y={80} width={30} height={10} rx={3} fill="#000" opacity={0.55} />
      <rect x={2} y={8} width={196} height={76} rx={26} fill={body} />
      <path d="M122,18 C140,20 150,30 152,46 C150,62 140,72 122,74 Z" fill={glass} />
      <path d="M56,20 C48,30 46,40 46,46 C46,52 48,62 56,72 L70,70 L70,22 Z" fill={glass} />
      <rect x={186} y={14} width={8} height={14} rx={3} fill={light} />
      <rect x={186} y={64} width={8} height={14} rx={3} fill={light} />
    </svg>
  );
};

const Stakes: React.FC<{ L: Look }> = ({ L }) => {
  const y0 = 640, roadH = 250;
  const xDue = 980, pxPerM = 620, xLate = xDue + 0.59 * pxPerM;
  return (
    <AbsoluteFill style={{ background: L.bg, color: L.ink, fontFamily: L.body }}>
      <div style={{ position: 'absolute', left: 140, top: 110, fontSize: 34, color: L.dim, fontWeight: 500 }}>Brake-by-wire on QNX 8.0</div>
      <div style={{ position: 'absolute', left: 132, top: 150, fontSize: 250, lineHeight: 1, color: L.late, ...L.display }}>24 ms</div>
      <div style={{ position: 'absolute', left: 140, top: 420, fontSize: 40, fontWeight: 600 }}>
        The brake command was due in <span style={{ color: L.tick }}>2 ms</span>.
      </div>
      {/* road */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: y0, height: roadH, background: L.road }} />
      {[...Array(12)].map((_, i) => (
        <div key={i} style={{ position: 'absolute', left: i * 180 - 40, top: y0 + roadH / 2 - 4, width: 90, height: 8, background: L.dim, opacity: 0.45 }} />
      ))}
      {[...Array(7)].map((_, i) => (
        <div key={i} style={{ position: 'absolute', left: 1660, top: y0 + 12 + i * 34, width: 120, height: 20, background: L.ink, opacity: 0.9 }} />
      ))}
      <Car x={xDue - 330} y={y0 + roadH * 0.72} w={300} body={L.ink} glass={L.bg} light={L.tick} />
      {/* markers */}
      <div style={{ position: 'absolute', left: xDue - 2, top: y0 - 30, width: 4, height: roadH + 60, background: L.tick }} />
      <div style={{ position: 'absolute', left: xLate - 2, top: y0 - 30, width: 4, height: roadH + 60, background: L.late }} />
      <div style={{ position: 'absolute', left: xDue - 2, top: y0 - 84, fontSize: 30, fontWeight: 600, color: L.tick }}>brakes due</div>
      <div style={{ position: 'absolute', left: xLate - 2, top: y0 - 84, fontSize: 30, fontWeight: 600, color: L.late }}>brakes start</div>
      <div style={{ position: 'absolute', left: xDue, top: y0 + roadH + 40, width: xLate - xDue, height: 3, background: L.ink }} />
      <div style={{ position: 'absolute', left: xDue, top: y0 + roadH + 58, width: xLate - xDue, textAlign: 'center', fontFamily: L.mono, fontSize: 34, fontWeight: 600 }}>+59 cm</div>
      <div style={{ position: 'absolute', right: 140, top: 1000, fontSize: 28, color: L.dim }}>at 60 mph, 22 ms late · illustration</div>
    </AbsoluteFill>
  );
};

const Logo: React.FC<{ L: Look }> = ({ L }) => (
  <AbsoluteFill style={{ background: L.bg, color: L.ink, fontFamily: L.body, alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 56 }}>
      <Mark size={300} color={L.ink} hand={L.tick} />
      <div>
        <div style={{ fontSize: 230, lineHeight: 0.9, ...L.display }}>
          t<span style={{ position: 'relative' }}>ı<span style={{ position: 'absolute', left: '50%', top: '0.02em', width: '0.16em', height: '0.16em', marginLeft: '-0.08em', background: L.tick }} /></span>kt
          <span style={{ position: 'relative' }}>ı<span style={{ position: 'absolute', left: '50%', top: '0.02em', width: '0.16em', height: '0.16em', marginLeft: '-0.08em', background: L.tick }} /></span>k
        </div>
        <div style={{ fontSize: 48, fontWeight: 600, marginTop: 26, color: L.ink }}>Unit tests for deadlines on QNX.</div>
      </div>
    </div>
    <div style={{ position: 'absolute', bottom: 70, left: 140, display: 'flex', gap: 24, fontFamily: L.mono, fontSize: 30 }}>
      <span style={{ color: L.late }}>✗ brake-latency 24.36 ms</span>
      <span style={{ color: L.dim }}>→</span>
      <span style={{ color: L.tick }}>✓ brake-latency 594 µs</span>
    </div>
  </AbsoluteFill>
);

export const StyleFrame: React.FC<{ look: string; frame: 'stakes' | 'logo' }> = ({ look, frame }) =>
  frame === 'stakes' ? <Stakes L={LOOKS[look]} /> : <Logo L={LOOKS[look]} />;
