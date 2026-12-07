// Act 7 (v5): "And it isn't only brakes." One use case per spoken line, then all six together.
// Every drawing is an illustration and every deadline an example value; both are labelled on screen.
import React from 'react';
import { C } from './cues';
import { DISPLAY, K, MONO } from './theme';
import { clamp, expo, progress } from './kit';
import { leave } from '../lib/motion';
import { USES } from './art';

export const USES_A = C.only3 - 0.3;
export const USES_OUT = C.model - 0.45;

// When each single frame takes over (the word that names it), then the grid.
const SINGLE = [C.only3 - 0.3, C.robot - 0.2, C.pump - 0.35, C.train - 0.25, C.drone - 0.2, C.relay - 0.2];
const GRID_A = C.runs2 - 0.35;

const Single: React.FC<{ t: number; i: number; a: number; b: number }> = ({ t, i, a, b }) => {
  if (t < a - 0.05 || t > b + 0.3) return null;
  const u = USES[i];
  const p = progress(t, a, a + 0.45, expo);
  const q = progress(t, b - 0.05, b + 0.3, leave);
  const draw = progress(t, a, a + 0.9, (x) => 1 - Math.pow(1 - x, 2));
  const title = progress(t, a + 0.15, a + 0.6, expo);
  const typed = Math.round(u.deadline.length * progress(t, a + 0.35, a + 0.85, (x) => x));
  const drift = (t - a) * 6; // a slow push, like a camera on a slider
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: p * (1 - q), transform: `scale(${(1.0 + drift * 0.004 + q * 0.02).toFixed(4)})`, transformOrigin: '50% 45%' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', justifyContent: 'center' }}>
        <u.Art size={720} color={K.ink} accent={K.tick} draw={draw} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 720, textAlign: 'center', ...DISPLAY, fontSize: 104, color: K.ink, opacity: title, transform: `translateY(${((1 - title) * 24).toFixed(1)}px)` }}>{`${u.title}.`}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 868, textAlign: 'center', fontFamily: MONO, fontSize: 34, color: K.ink2, opacity: clamp(title * 2) }}>
        <span style={{ color: K.dim }}>{'contract  '}</span>{u.deadline.slice(0, typed)}
      </div>
    </div>
  );
};

const GridAll: React.FC<{ t: number }> = ({ t }) => {
  if (t < GRID_A) return null;
  const q = progress(t, USES_OUT - 0.4, USES_OUT, leave);
  const head = progress(t, GRID_A + 0.1, GRID_A + 0.6, expo);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - q }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 120, textAlign: 'center', ...DISPLAY, fontSize: 84, color: K.ink, opacity: head, transform: `translateY(${((1 - head) * 20).toFixed(1)}px)` }}>
        If it has a deadline, test it.
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 290, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 460px)', gap: '34px 70px' }}>
          {USES.map((u, i) => {
            const a = GRID_A + 0.05 + i * 0.09;
            const p = progress(t, a, a + 0.5, expo);
            return (
              <div key={u.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: p, transform: `translateY(${((1 - p) * 30).toFixed(1)}px)` }}>
                <u.Art size={310} color={K.ink} accent={K.tick} draw={1} />
                <div style={{ ...DISPLAY, fontSize: 42, color: K.ink, marginTop: 4 }}>{u.title}</div>
                <div style={{ fontFamily: MONO, fontSize: 26, color: K.ink2, marginTop: 6 }}>{u.deadline}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const Uses: React.FC<{ t: number }> = ({ t }) => {
  if (t < USES_A || t > USES_OUT + 0.05) return null;
  const lab = progress(t, USES_A + 0.4, USES_A + 0.9) * (1 - progress(t, USES_OUT - 0.4, USES_OUT, leave));
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {SINGLE.map((a, i) => <Single key={i} t={t} i={i} a={a} b={i + 1 < SINGLE.length ? SINGLE[i + 1] : GRID_A} />)}
      <GridAll t={t} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1000, textAlign: 'center', fontFamily: MONO, fontSize: 24, color: K.dim, opacity: lab }}>
        illustrations · example deadlines · any QNX 8.0 program
      </div>
    </div>
  );
};
