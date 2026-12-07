import React from 'react';
import { Composition } from 'remotion';
import { Film2 } from './v2/Film2';
import { Thumb2 } from './v2/Thumb2';
import { StyleFrame } from './style/Style';
import { Style5 } from './v5/Style5';
import { Film5 } from './v5/Film5';
import { Thumb5 } from './v5/Thumb5';
import { ThumbHook } from './v5/ThumbHook';
import { FILM as FILM5 } from './v5/cues';
import { DURATION, FPS, frames } from './timing';

export const Root: React.FC = () => (
  <>
    <Composition id="Film2" component={Film2} durationInFrames={frames(DURATION)} fps={FPS} width={1920} height={1080} defaultProps={{ silent: false }} />
    <Composition id="Film5" component={Film5} durationInFrames={frames(FILM5)} fps={FPS} width={1920} height={1080} defaultProps={{ silent: false }} />
    <Composition id="ThumbYT" component={ThumbHook} durationInFrames={1} fps={FPS} width={1280} height={720} defaultProps={{ fmt: 'yt' as const }} />
    <Composition id="ThumbDevpost" component={ThumbHook} durationInFrames={1} fps={FPS} width={1500} height={1000} defaultProps={{ fmt: 'dp' as const }} />
    <Composition id="Thumb5" component={Thumb5} durationInFrames={1} fps={FPS} width={1280} height={720} />
    <Composition id="Thumb2" component={Thumb2} durationInFrames={1} fps={FPS} width={1280} height={720} />
    {['A', 'B', 'C'].flatMap((look) => (['stakes', 'logo'] as const).map((frame) => (
      <Composition key={look + frame} id={`Style-${look}-${frame}`} component={StyleFrame} defaultProps={{ look, frame }} durationInFrames={1} fps={FPS} width={1920} height={1080} />
    )))}
    {['green', 'blue', 'white'].flatMap((accent) => ['title', 'proof', 'use', 'grid', 'payoff', 'end'].map((frame) => (
      <Composition key={'v5' + accent + frame} id={`V5-${accent}-${frame}`} component={Style5} defaultProps={{ frame, accent }} durationInFrames={1} fps={FPS} width={1920} height={1080} />
    )))}
  </>
);
