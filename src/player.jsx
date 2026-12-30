// المعاينة الحية داخل الواجهة: نفس مكوّن التصيير داخل @remotion/player
import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player} from '@remotion/player';
import {QuranReel} from './QuranReel';

const LIVE_KEYS = ['theme', 'textEffect', 'textPosition', 'showWaveform', 'handle', 'outroText'];

const App = () => {
  const [props, setProps] = useState(null);
  const [live, setLive] = useState({});

  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'wameed-style') return;
      setLive(Object.fromEntries(LIVE_KEYS.filter((k) => k in e.data.style).map((k) => [k, e.data.style[k]])));
    };
    window.addEventListener('message', onMessage);
    fetch('/preview-work/props.json', {cache: 'no-store'})
      .then((r) => r.json())
      .then((p) => { setProps(p); window.parent.postMessage({type: 'wameed-ready'}, location.origin); });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!props) return null;
  const landscape = props.aspectRatio === '16:9';
  return (
    <Player
      component={QuranReel}
      inputProps={{...props, ...live}}
      durationInFrames={Math.max(1, Math.ceil(props.totalSeconds * props.fps))}
      fps={props.fps}
      compositionWidth={landscape ? 1920 : 1080}
      compositionHeight={landscape ? 1080 : 1920}
      style={{width: '100%', height: '100vh'}}
      controls
      acknowledgeRemotionLicense
    />
  );
};

createRoot(document.getElementById('root')).render(<App />);
