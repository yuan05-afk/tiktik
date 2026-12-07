// The v5 film. One audio track (public/audio/mix-v5.wav: voice + score + sound design, tools/mix_v5.py); every picture
// is a pure function of film time. Acts are keyed to spoken words (cues.ts).
import React from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { K } from './theme';
import { C } from './cues';
import { Mark, progress } from './kit';
import { Atmos } from './fx';
import { Uses } from './s9';
import { Brake, Mars } from './s12';
import { Reveal, LOGO_OUT } from './s3';
import { Kernel, KERNEL_OUT } from './s4';
import { Agent, Net } from './s56';
import { Close, GROUND_OUT, Ground, MarsFix, Payoff, END_A } from './s78';

/** The small Tiktik mark that stays in the corner once the product has a name. */
const Hud: React.FC<{ t: number }> = ({ t }) => {
  const a = LOGO_OUT + 0.4;
  if (t < a || t > END_A - 0.4) return null;
  const p = progress(t, a, a + 0.3) * (1 - progress(t, GROUND_OUT - 0.4, GROUND_OUT));
  const late = (t > C.leaves && t < C.why) || (t > C.n24b - 0.6 && t < C.n594 + 0.5);
  return (
    <div style={{ position: 'absolute', left: 52, top: 40, opacity: p * 0.9, display: 'flex', alignItems: 'center', gap: 14 }}>
      <Mark size={52} stroke={15} hand={late ? K.late : K.tick} />
    </div>
  );
};

export const Film5: React.FC<{ silent?: boolean }> = ({ silent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: K.bg, overflow: 'hidden' }}>
      {!silent && <Audio src={staticFile('audio/mix-v5.wav')} />}
      <Mars t={t} />
      <Brake t={t} />
      <Reveal t={t} />
      <Kernel t={t} />
      <Net t={t} />
      <Agent t={t} />
      <Payoff t={t} />
      <MarsFix t={t} />
      <Ground t={t} />
      <Uses t={t} />
      <Close t={t} />
      <Hud t={t} />
      {void KERNEL_OUT}
      <Atmos t={t} />
    </AbsoluteFill>
  );
};
