import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {QuranReel} from './QuranReel';

const Root = () => (
  <Composition
    id="QuranReel"
    component={QuranReel}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={900}
    defaultProps={{
      fps: 30,
      totalSeconds: 30,
      intro: 1.8,
      outro: 2.0,
      audioSrc: '',
      surahName: '',
      rangeLabel: '',
      handle: '',
      outroText: '',
      showTranslation: false,
      aspectRatio: '9:16',
      verses: [],
    }}
    calculateMetadata={({props}) => {
      const isLandscape = props.aspectRatio === '16:9';
      return {
        durationInFrames: Math.max(1, Math.ceil(props.totalSeconds * props.fps)),
        fps: props.fps,
        width: isLandscape ? 1920 : 1080,
        height: isLandscape ? 1080 : 1920,
      };
    }}
  />
);

registerRoot(Root);
