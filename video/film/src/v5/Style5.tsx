// Style frames for v5 ("keynote" look): black ground, one idea per frame, Archivo at normal width.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono';
import { Mark } from './kit';
import { USES } from './art';

export const ACCENTS: Record<string, string> = { green: '#30D158', blue: '#3D8BFF', white: '#FFFFFF' };
const BG = '#000000', INK = '#F5F5F7', INK2 = '#A1A1A6', DIM = '#6E6E73', LATE = '#FF453A', LINE = '#2C2C2E';
const HEAD: React.CSSProperties = { fontFamily: '"Archivo Variable"', fontWeight: 700, fontStretch: '100%', letterSpacing: '-0.045em', color: INK };
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

const Wm: React.FC<{ size: number; accent: string }> = ({ size, accent }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.28 }}>
    <Mark size={size * 1.15} color={INK} hand={accent} />
    <span style={{ ...HEAD, fontSize: size, fontWeight: 760 }}>tiktik</span>
  </div>
);

export const Style5: React.FC<{ frame: string; accent: string }> = ({ frame, accent }) => {
  const A = ACCENTS[accent] ?? accent;
  const glow = `radial-gradient(ellipse 60% 50% at 50% 45%, rgba(255,255,255,0.06), rgba(0,0,0,0) 70%)`;
  return (
    <AbsoluteFill style={{ background: BG }}>
      <AbsoluteFill style={{ background: glow }} />
      {frame === 'title' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 48 }}>
          <Wm size={150} accent={A} />
          <div style={{ ...HEAD, fontSize: 64, fontWeight: 600, color: INK2, letterSpacing: '-0.02em' }}>Unit tests for deadlines.</div>
        </AbsoluteFill>
      )}
      {frame === 'proof' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
          <div style={{ ...HEAD, fontSize: 84, marginTop: -40 }}>Who made you late.</div>
          <div style={{ marginTop: 70, width: 1240, borderRadius: 22, overflow: 'hidden', border: `1px solid ${LINE}`, boxShadow: '0 60px 140px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.04)' }}>
            <Img src={staticFile('shots/report-finding.png')} style={{ width: 1240, display: 'block' }} />
          </div>
        </AbsoluteFill>
      )}
      {frame === 'use' && (() => {
        const u = USES[1];
        return (
          <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
            <u.Art size={760} color={INK} accent={A} />
            <div style={{ ...HEAD, fontSize: 96, marginTop: 30 }}>{u.title}.</div>
            <div style={{ fontFamily: MONO, fontSize: 34, color: INK2, marginTop: 18 }}>
              <span style={{ color: A }}>contract</span> {u.deadline}
            </div>
            <div style={{ position: 'absolute', bottom: 64, fontFamily: MONO, fontSize: 24, color: DIM }}>illustration · example deadline</div>
          </AbsoluteFill>
        );
      })()}
      {frame === 'grid' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
          <div style={{ ...HEAD, fontSize: 80, marginBottom: 56 }}>If it has a deadline, test it.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 440px)', gap: '28px 60px' }}>
            {USES.map((u) => (
              <div key={u.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <u.Art size={300} color={INK} accent={A} />
                <div style={{ ...HEAD, fontSize: 40, marginTop: 6 }}>{u.title}</div>
                <div style={{ fontFamily: MONO, fontSize: 24, color: INK2, marginTop: 6 }}>{u.deadline}</div>
              </div>
            ))}
          </div>
          <div style={{ position: 'absolute', bottom: 40, fontFamily: MONO, fontSize: 22, color: DIM }}>illustrations · example deadlines · any QNX 8.0 program</div>
        </AbsoluteFill>
      )}
      {frame === 'payoff' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
          <div style={{ ...HEAD, fontSize: 64, color: DIM, position: 'relative' }}>
            24.36 ms
            <div style={{ position: 'absolute', left: -8, right: -8, top: '54%', height: 5, background: LATE }} />
          </div>
          <div style={{ ...HEAD, fontSize: 300, color: A, lineHeight: 1, marginTop: 10 }}>594 µs</div>
          <div style={{ fontFamily: MONO, fontSize: 32, color: INK2, marginTop: 40 }}>brake-latency · limit 2 ms · <span style={{ color: A }}>5 of 5 contracts pass</span></div>
        </AbsoluteFill>
      )}
      {frame === 'end' && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 30 }}>
          <Wm size={120} accent={A} />
          <div style={{ ...HEAD, fontSize: 110 }}>Deadlines, <span style={{ color: A }}>tested.</span></div>
          <div style={{ fontFamily: MONO, fontSize: 32, color: INK2, marginTop: 30 }}>github.com/yuan05-afk/tiktik</div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
