// YouTube thumbnail, 1280x720, in the film's look: the real before/after number and the mark.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { DISPLAY, K, MONO, SANS } from './theme';
import { Mark, Wordmark } from './kit';

export const Thumb5: React.FC = () => (
  <AbsoluteFill style={{ background: K.bg }}>
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 70% 40%, rgba(255,255,255,0.06), rgba(0,0,0,0) 60%)' }} />
    <div style={{ position: 'absolute', left: 64, top: 56, display: 'flex', alignItems: 'center', gap: 22 }}>
      <Mark size={96} stroke={14} />
      <Wordmark size={86} />
    </div>
    <div style={{ position: 'absolute', left: 64, top: 230, ...DISPLAY, fontSize: 150, color: K.late, lineHeight: 1 }}>
      <span style={{ position: 'relative' }}>24 ms<span style={{ position: 'absolute', left: -10, right: -10, top: '52%', height: 14, background: K.ink, transform: 'rotate(-4deg)' }} /></span>
    </div>
    <div style={{ position: 'absolute', left: 64, top: 400, ...DISPLAY, fontSize: 190, color: K.tick, lineHeight: 1 }}>594 µs</div>
    <div style={{ position: 'absolute', left: 70, top: 618, fontFamily: SANS, fontWeight: 650, fontSize: 40, color: K.ink }}>The 1997 Mars bug, caught on QNX 8.0</div>
    <div style={{ position: 'absolute', right: 64, top: 80, fontFamily: MONO, fontSize: 26, color: K.dim }}>unit tests for deadlines</div>
  </AbsoluteFill>
);
