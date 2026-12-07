import React from 'react';
import { Composition } from 'remotion';
import { Film5 } from './v5/Film5';
import { ThumbHook } from './v5/ThumbHook';
import { FILM } from './v5/cues';

// The submitted film (v5) and its thumbnails. v1 and v2 live in git history.
const FPS = 60;
const frames = (s: number) => Math.round(s * FPS);

export const Root: React.FC = () => (
  <>
    <Composition id="Film5" component={Film5} durationInFrames={frames(FILM)} fps={FPS} width={1920} height={1080} defaultProps={{ silent: false }} />
    <Composition id="ThumbYT" component={ThumbHook} durationInFrames={1} fps={FPS} width={1280} height={720} defaultProps={{ fmt: 'yt' as const }} />
    <Composition id="ThumbDevpost" component={ThumbHook} durationInFrames={1} fps={FPS} width={1500} height={1000} defaultProps={{ fmt: 'dp' as const }} />
  </>
);
