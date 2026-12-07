// The YouTube thumbnail (1280x720) in the film's grammar: paper ground, the real lanes of the inversion, the number.
// It must read at 320 px wide.  npx remotion still src/index.ts Thumb out/youtube-thumbnail.png
import React from 'react';
import { AbsoluteFill } from 'remotion';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/500.css';
import { C, MONO, SANS } from './theme';
import { stateFill, type Iv } from './kit';
import brake from './data/brake.json';

type BL = { thread: string; prio: number; iv: Iv[] };
const ORDER = ['brake_ctrl/ctrl_loop', 'diag_logger/main', 'telemetry/compress'];
const lanes = ORDER.map((n) => (brake.lanes as unknown as BL[]).find((l) => l.thread === n)!);
const D: [number, number] = [-1.5, 26.5];

export const Thumb: React.FC = () => {
  const W = 1150;
  const px = (v: number) => ((Math.min(D[1], Math.max(D[0], v)) - D[0]) / (D[1] - D[0])) * W;
  return (
    <AbsoluteFill style={{ background: C.paper, fontFamily: SANS }}>
      <div style={{ position: 'absolute', left: 64, top: 52, fontWeight: 600, fontSize: 132, letterSpacing: -5, color: C.ink, lineHeight: 1 }}>Tiktik</div>
      <div style={{ position: 'absolute', left: 68, top: 230, fontWeight: 600, fontSize: 56, letterSpacing: -1, color: C.ink, lineHeight: 1.1, width: 1150 }}>
        Who made your QNX deadline <span style={{ color: C.accent }}>late?</span>
      </div>
      <div style={{ position: 'absolute', right: 64, top: 64, textAlign: 'right' }}>
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 92, color: C.accent, letterSpacing: -3, lineHeight: 1 }}>24.60 ms</div>
        <div style={{ fontWeight: 600, fontSize: 34, color: C.ink2, marginTop: 10 }}>limit 2 ms</div>
      </div>
      <svg width={W} height={260} style={{ position: 'absolute', left: 65, top: 400 }}>
        <defs>
          <pattern id="rt" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={9} height={9} fill={C.readyBg} />
            <rect width={3.2} height={9} fill={C.readyStripe} />
          </pattern>
        </defs>
        {lanes.map((l, r) => (
          <g key={r} transform={`translate(0 ${r * 88})`}>
            {l.iv.map(([s, e, st], i) => (
              <rect key={i} x={px(s)} width={Math.max(0.5, px(e) - px(s))} y={0} height={60} fill={stateFill(st, 'rt')} />
            ))}
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};
