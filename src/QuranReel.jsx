import React, {useState} from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  delayRender,
  continueRender,
  random,
} from 'remotion';

const THEMES = {
  gold: {primary: '#e8c872', secondary: '#f6f1e3', bg: '#04060c', glow: 'rgba(232, 200, 114, 0.95)'},
  emerald: {primary: '#5cdbb5', secondary: '#f0fbf7', bg: '#02140e', glow: 'rgba(92, 219, 181, 0.95)'},
  midnight: {primary: '#7ad1f5', secondary: '#f0f7ff', bg: '#030c1e', glow: 'rgba(122, 209, 245, 0.95)'},
  minimal: {primary: '#ffffff', secondary: '#e6e6e6', bg: '#000000', glow: 'rgba(255, 255, 255, 0.9)'},
};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toArabicDigits = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  React.useEffect(() => {
    const load = (family, file, weight) =>
      new FontFace(family, `url(${staticFile(file)})`, {weight}).load();
    Promise.all([
      load('QuranFont', 'fonts/amiri-quran.woff2', '400'),
      load('UI', 'fonts/inter-400.woff2', '400'),
      load('UI', 'fonts/inter-600.woff2', '600'),
    ])
      .then((fonts) => {
        fonts.forEach((f) => document.fonts.add(f));
        continueRender(handle);
      })
      .catch((e) => {
        console.error('font load failed', e);
        continueRender(handle);
      });
  }, [handle]);
};

const PALETTES = [
  ['#050816', '#10214a'],
  ['#07110f', '#0f3b3a'],
  ['#120a14', '#3a1f4d'],
  ['#0d0a06', '#4a3414'],
  ['#060b12', '#173d5a'],
];

// خلفية احتياطية مولَّدة بالكود (نجوم متلألئة) عند غياب لقطات
const Starfield = ({seed, index}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const [c1, c2] = PALETTES[index % PALETTES.length];
  const stars = React.useMemo(
    () =>
      Array.from({length: 120}, (_, i) => ({
        x: random(`${seed}x${i}`) * width,
        y: random(`${seed}y${i}`) * height,
        r: 0.8 + random(`${seed}r${i}`) * 2.4,
        ph: random(`${seed}p${i}`) * Math.PI * 2,
      })),
    [seed, width, height],
  );
  const drift = frame * 0.12;
  return (
    <AbsoluteFill style={{background: `radial-gradient(120% 90% at 50% 80%, ${c2}, ${c1} 70%)`}}>
      <svg width={width} height={height} style={{position: 'absolute'}}>
        {stars.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={(s.y + drift * (0.4 + s.r * 0.3)) % height}
            r={s.r}
            fill="#fff"
            opacity={0.35 + 0.65 * Math.abs(Math.sin(frame / 22 + s.ph))}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

const SceneBg = ({verse, index}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fade = index === 0 ? 1 : interpolate(frame, [0, 0.6 * fps], [0, 1], clamp);
  const s = verse.scene;
  let inner;
  if (s && s.type === 'video') {
    inner = <OffthreadVideo src={staticFile(s.file)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
  } else if (s && s.type === 'image') {
    const zoom = interpolate(frame, [0, verse.sceneDur * fps], [1.0, 1.14], clamp);
    inner = (
      <Img
        src={staticFile(s.file)}
        style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`}}
      />
    );
  } else {
    inner = <Starfield seed={`v${index}`} index={index} />;
  }
  return <AbsoluteFill style={{opacity: fade}}>{inner}</AbsoluteFill>;
};

const arabicSize = (n) => (n <= 10 ? 104 : n <= 18 ? 88 : n <= 30 ? 70 : n <= 50 ? 56 : 46);

// موجة صوتية متفاعلة
const AudioWaveform = ({t, isSpeaking, outroOpacity, theme = 'gold', isLandscape = false}) => {
  if (outroOpacity >= 0.85) return null;
  const th = THEMES[theme] || THEMES.gold;
  const BAR_COUNT = isLandscape ? 44 : 32;
  const bars = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const baseWave = Math.sin(t * 9 + i * 0.45) * 0.5 + 0.5;
    const secondWave = Math.cos(t * 14 - i * 0.35) * 0.5 + 0.5;
    const thirdWave = Math.sin(t * 6 + i * 0.8) * 0.5 + 0.5;
    const combined = baseWave * 0.5 + secondWave * 0.3 + thirdWave * 0.2;
    const height = isSpeaking ? 10 + combined * 56 : 5 + Math.sin(t * 2.5 + i * 0.3) * 4;
    bars.push(height);
  }
  return (
    <div
      style={{
        position: 'absolute',
        bottom: isLandscape ? 90 : 240,
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        opacity: (1 - outroOpacity) * 0.88,
        pointerEvents: 'none',
      }}
    >
      {bars.map((h, i) => (
        <div
          key={i}
          style={{
            width: 4,
            height: h,
            borderRadius: 3,
            background: `linear-gradient(180deg, ${th.primary} 0%, rgba(246, 241, 227, 0.35) 100%)`,
            boxShadow: isSpeaking && h > 34 ? `0 0 10px ${th.glow}` : 'none',
          }}
        />
      ))}
    </div>
  );
};

const VerseText = ({
  verse, t, intro, showTranslation, textEffect = 'glow',
  textPosition = 'center', theme = 'gold', showBasmalah = false, isFirstVerse = false,
  isLandscape = false,
}) => {
  const {fps} = useVideoConfig();
  const th = THEMES[theme] || THEMES.gold;
  const showFrom = intro + verse.start - 0.35;
  const showTo = intro + verse.end + 0.45;
  if (t < showFrom - 0.01 || t > showTo + 0.01) return null;
  const opacity = interpolate(t, [showFrom, showFrom + 0.35, showTo - 0.35, showTo], [0, 1, 1, 0], clamp);
  const at = t - intro; // زمن نسبي للصوت
  const rawSize = arabicSize(verse.words.length);
  const size = isLandscape ? Math.min(Math.round(rawSize * 0.95), 80) : rawSize;

  const posStyle = isLandscape
    ? textPosition === 'top'
      ? {justifyContent: 'flex-start', paddingTop: 110}
      : textPosition === 'bottom'
      ? {justifyContent: 'flex-end', paddingBottom: 140}
      : {justifyContent: 'center', alignItems: 'center'}
    : textPosition === 'top'
      ? {justifyContent: 'flex-start', paddingTop: 260}
      : textPosition === 'bottom'
      ? {justifyContent: 'flex-end', paddingBottom: 340}
      : {justifyContent: 'center', alignItems: 'center'};

  return (
    <AbsoluteFill
      style={{
        opacity,
        ...posStyle,
        paddingLeft: isLandscape ? 140 : 90,
        paddingRight: isLandscape ? 140 : 90,
        transform: `translateY(${interpolate(t, [showFrom, showFrom + 0.5], [18, 0], clamp)}px)`,
      }}
    >
      {showBasmalah && isFirstVerse && !verse.isBasmalah ? (
        <div
          style={{
            fontFamily: 'QuranFont, serif',
            fontSize: Math.round(size * 0.65),
            color: th.primary,
            marginBottom: isLandscape ? 16 : 28,
            textShadow: '0 4px 20px rgba(0,0,0,0.8)',
            direction: 'rtl',
            textAlign: 'center',
          }}
        >
          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
        </div>
      ) : null}

      <div
        style={{
          direction: 'rtl',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: size * 0.3,
          rowGap: size * 0.25,
          fontFamily: 'QuranFont, serif',
          fontSize: size,
          maxWidth: isLandscape ? 1500 : 900,
          lineHeight: 1.7,
          textShadow: '0 4px 30px rgba(0,0,0,0.75)',
        }}
      >
        {verse.words.map((w, i) => {
          const p = interpolate(at, [w.start - 0.05, w.start + 0.15], [0, 1], clamp);
          const active = at >= w.start && at < w.end;
          const isGlow = textEffect === 'glow';
          const isBox = textEffect === 'box';
          return (
            <span
              key={i}
              style={{
                color: active ? th.primary : th.secondary,
                opacity: 0.38 + 0.62 * p,
                transform: active ? 'scale(1.06)' : 'scale(1)',
                display: 'inline-block',
                textShadow: active && isGlow
                  ? `0 0 24px ${th.glow}, 0 0 44px ${th.glow}, 0 4px 30px rgba(0,0,0,0.85)`
                  : '0 4px 30px rgba(0,0,0,0.75)',
                background: active && isBox ? 'rgba(232, 200, 114, 0.18)' : 'transparent',
                borderRadius: isBox ? 10 : 0,
                padding: isBox && active ? '0 6px' : '0',
                transition: 'transform 0.1s ease',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
      {showTranslation && verse.translation ? (
        <div
          style={{
            marginTop: isLandscape ? 42 : 70,
            maxWidth: isLandscape ? 1300 : 880,
            textAlign: 'center',
            fontFamily: 'UI, sans-serif',
            fontSize: isLandscape ? 32 : 38,
            lineHeight: 1.5,
            color: th.secondary,
            opacity: 0.88,
            textShadow: '0 2px 18px rgba(0,0,0,0.8)',
          }}
        >
          {verse.translation}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const QuranReel = (props) => {
  useFonts();
  const {width, height, fps} = useVideoConfig();
  const isLandscape = width > height;
  const frame = useCurrentFrame();
  const t = frame / fps;
  const {
    intro, outro, totalSeconds, verses, surahName, rangeLabel, handle, outroText, audioSrc, showTranslation,
    showWaveform = true,
    textEffect = 'glow',
    textPosition = 'center',
    theme = 'gold',
    showBasmalah = false,
  } = props;

  const th = THEMES[theme] || THEMES.gold;
  const introOpacity = interpolate(t, [0.2, 0.8, intro - 0.8, intro - 0.35], [0, 1, 1, 0], clamp);
  const outroStart = totalSeconds - outro;
  const outroOpacity = interpolate(t, [outroStart, outroStart + 0.6], [0, 1], clamp);
  const current =
    [...verses].reverse().find((v) => t >= intro + v.start - 0.35) || verses[0];

  return (
    <AbsoluteFill style={{background: th.bg}}>
      {verses.map((v, i) => (
        <Sequence key={v.key} from={Math.round(v.sceneStart * fps)} durationInFrames={Math.max(1, Math.round(v.sceneDur * fps))}>
          <SceneBg verse={v} index={i} />
        </Sequence>
      ))}

      {/* تعتيم لقراءة النص */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.38) 40%, rgba(0,0,0,0.38) 60%, rgba(0,0,0,0.65) 100%)',
        }}
      />

      {audioSrc ? (
        <Sequence from={Math.round(intro * fps)}>
          <Audio src={staticFile(audioSrc)} />
        </Sequence>
      ) : null}

      {/* مقدمة: اسم السورة */}
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: introOpacity}}>
        <div style={{fontFamily: 'QuranFont, serif', fontSize: isLandscape ? 110 : 150, color: th.primary, textShadow: '0 6px 40px rgba(0,0,0,0.8)'}}>
          {surahName}
        </div>
        <div style={{marginTop: isLandscape ? 18 : 30, fontFamily: 'QuranFont, serif', fontSize: isLandscape ? 44 : 52, color: th.secondary, opacity: 0.9}}>
          {rangeLabel}
        </div>
      </AbsoluteFill>

      {/* الآيات */}
      {verses.map((v, i) => (
        <VerseText
          key={v.key}
          verse={v}
          t={t}
          intro={intro}
          showTranslation={showTranslation}
          textEffect={textEffect}
          textPosition={textPosition}
          theme={theme}
          showBasmalah={showBasmalah}
          isFirstVerse={i === 0}
          isLandscape={isLandscape}
        />
      ))}

      {/* الموجة الصوتية التفاعلية */}
      {showWaveform && t >= intro && t < totalSeconds - outro ? (
        <AudioWaveform
          t={t}
          isSpeaking={verses.some((v) => t >= intro + v.start && t <= intro + v.end)}
          outroOpacity={outroOpacity}
          theme={theme}
          isLandscape={isLandscape}
        />
      ) : null}

      {/* معرّف الحساب أعلى الشاشة */}
      {handle ? (
        <div
          style={{
            position: 'absolute',
            top: isLandscape ? 45 : 110,
            width: '100%',
            textAlign: 'center',
            fontFamily: 'UI, sans-serif',
            fontWeight: 600,
            fontSize: isLandscape ? 28 : 34,
            letterSpacing: 1,
            color: th.secondary,
            opacity: 0.65,
          }}
        >
          {handle}
        </div>
      ) : null}

      {/* مرجع الآية أسفل الشاشة */}
      {current && t >= intro && !current.isBasmalah ? (
        <div
          style={{
            position: 'absolute',
            bottom: isLandscape ? 45 : 170,
            width: '100%',
            textAlign: 'center',
            direction: 'rtl',
            fontFamily: 'QuranFont, serif',
            fontSize: isLandscape ? 38 : 44,
            color: th.primary,
            opacity: 0.9 * (1 - outroOpacity),
          }}
        >
          {`سورة ${surahName.replace(/^سورة\s*/, '')} ﴿${toArabicDigits(current.n)}﴾`}
        </div>
      ) : null}

      {/* خاتمة */}
      {outroOpacity > 0 ? (
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: outroOpacity}}>
          <div style={{fontFamily: 'QuranFont, serif', fontSize: 70, color: th.primary, direction: 'rtl', textAlign: 'center', padding: '0 80px'}}>
            {outroText}
          </div>
          {handle ? (
            <div style={{marginTop: 40, fontFamily: 'UI, sans-serif', fontWeight: 600, fontSize: 40, color: th.secondary}}>{handle}</div>
          ) : null}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
