import React from 'react';
import { Composition } from 'remotion';
import { Film2 } from './v2/Film2';
import { Thumb2 } from './v2/Thumb2';
import { StyleFrame } from './style/Style';
import { DURATION, FPS, frames } from './timing';

export const Root: React.FC = () => (
  <>
    <Composition id="Film2" component={Film2} durationInFrames={frames(DURATION)} fps={FPS} width={1920} height={1080} defaultProps={{ silent: false }} />
    <Composition id="Thumb2" component={Thumb2} durationInFrames={1} fps={FPS} width={1280} height={720} />
    {['A', 'B', 'C'].flatMap((look) => (['stakes', 'logo'] as const).map((frame) => (
      <Composition key={look + frame} id={`Style-${look}-${frame}`} component={StyleFrame} defaultProps={{ look, frame }} durationInFrames={1} fps={FPS} width={1920} height={1080} />
    )))}
  </>
);
