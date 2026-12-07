// Hook thumbnails: YouTube (1280x720) and Devpost (1500x1000, 3:2). One big line, one picture, one proof.
// The picture is the film's own lander drawing on a flat red planet; the numbers are the agent run's real before/after.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono';
import { DISPLAY, K, MONO } from './theme';
import { Mark, Wordmark } from './kit';
import { Lander } from './fx';

type Fmt = 'yt' | 'dp';

const Planet: React.FC<{ cx: number; cy: number; r: number }> = ({ cx, cy, r }) => (
  <svg width={cx + r} height={cy + r} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
    <circle cx={cx} cy={cy} r={r} fill="#2A0D0B" stroke={K.late} strokeWidth={4} />
    {/* a few craters, drawn like the film's rocks */}
    {[[-0.42, -0.62, 0.09], [0.05, -0.78, 0.05], [-0.15, -0.45, 0.04], [0.35, -0.55, 0.07]].map(([dx, dy, rr], i) => (
      <circle key={i} cx={cx + dx * r} cy={cy + dy * r} r={rr * r} fill="none" stroke={K.late} strokeOpacity={0.45} strokeWidth={3} />
    ))}
  </svg>
);

const Proof: React.FC<{ size: number }> = ({ size }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: size * 0.35, ...DISPLAY, fontSize: size, lineHeight: 1 }}>
    <span style={{ color: K.late, position: 'relative' }}>
      24 ms
      <span style={{ position: 'absolute', left: -size * 0.06, right: -size * 0.06, top: '55%', height: size * 0.08, background: K.ink }} />
    </span>
    <span style={{ color: K.dim, fontSize: size * 0.8 }}>→</span>
    <span style={{ color: K.ink }}>594 µs</span>
  </div>
);

export const ThumbHook: React.FC<{ fmt: Fmt }> = ({ fmt }) => {
  const yt = fmt === 'yt';
  const W = yt ? 1280 : 1500;
  const H = yt ? 720 : 1000;
  return (
    <AbsoluteFill style={{ background: K.bg, overflow: 'hidden' }}>
      {/* the planet sits off the bottom-right corner; the lander stands on its rim */}
      <Planet cx={yt ? 1060 : 1180} cy={yt ? 1010 : 1330} r={yt ? 560 : 640} />
      <Lander draw={1} x={yt ? 790 : 860} y={yt ? 238 : 408} s={yt ? 0.95 : 1.15} color={K.ink} lit={K.late} />

      <div style={{ position: 'absolute', left: yt ? 64 : 80, top: yt ? 52 : 70, display: 'flex', alignItems: 'center', gap: yt ? 16 : 20 }}>
        <Mark size={yt ? 58 : 74} stroke={14} />
        <Wordmark size={yt ? 52 : 66} />
      </div>

      <div style={{ position: 'absolute', left: yt ? 60 : 76, top: yt ? 150 : 210, ...DISPLAY, fontSize: yt ? 132 : 158, lineHeight: 0.98, color: K.ink }}>
        The bug<br />that reset<br /><span style={{ color: K.late }}>Mars.</span>
      </div>

      <div style={{ position: 'absolute', left: yt ? 64 : 80, top: yt ? 572 : 750 }}>
        <Proof size={yt ? 64 : 80} />
      </div>
      <div style={{ position: 'absolute', left: yt ? 66 : 82, top: yt ? 652 : 860, fontFamily: MONO, fontSize: yt ? 26 : 32, color: K.ink2 }}>
        caught and fixed on QNX 8.0
      </div>
      {void W}
      {void H}
    </AbsoluteFill>
  );
};
