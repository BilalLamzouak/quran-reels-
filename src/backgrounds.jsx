// خلفيات مولَّدة بالكود عند عدم استعمال لقطات
import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, random} from 'remotion';

const PALETTES = [
  ['#050816', '#10214a'],
  ['#07110f', '#0f3b3a'],
  ['#120a14', '#3a1f4d'],
  ['#0d0a06', '#4a3414'],
  ['#060b12', '#173d5a'],
];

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
          <circle key={i} cx={s.x} cy={(s.y + drift * (0.4 + s.r * 0.3)) % height} r={s.r} fill="#fff"
            opacity={0.35 + 0.65 * Math.abs(Math.sin(frame / 22 + s.ph))} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

const Aurora = ({theme}) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const blob = (x, y, size, alpha) =>
    `radial-gradient(${size}% ${size * 0.6}% at ${x}% ${y}%, ${theme.glow.replace('0.95', alpha)}, transparent 70%)`;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: theme.bg,
        backgroundImage: [
          blob(30 + 20 * Math.sin(t * 0.25), 25 + 6 * Math.cos(t * 0.31), 90, 0.32),
          blob(70 + 18 * Math.cos(t * 0.2), 60 + 8 * Math.sin(t * 0.27), 100, 0.22),
          blob(45 + 25 * Math.sin(t * 0.17 + 2), 88, 80, 0.28),
        ].join(', '),
      }}
    />
  );
};

const Geometric = ({theme}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{background: theme.bg}}>
      <svg width={width} height={height}>
        <defs>
          {/* نجمة ثمانية من مربّعين متقاطعين */}
          <pattern id="star8" width="180" height="180" patternUnits="userSpaceOnUse" patternTransform={`translate(${frame * 0.3} ${frame * 0.2})`}>
            <g fill="none" stroke={theme.primary} strokeWidth="1.5">
              <rect x="50" y="50" width="80" height="80" />
              <rect x="50" y="50" width="80" height="80" transform="rotate(45 90 90)" />
              <path d="M90 0V33M90 147V180M0 90H33M147 90H180" />
            </g>
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#star8)" opacity="0.2" />
      </svg>
    </AbsoluteFill>
  );
};

export const GeneratedBg = ({style, seed, index, theme}) => {
  if (style === 'black') return <AbsoluteFill style={{background: '#000'}} />;
  if (style === 'aurora') return <Aurora theme={theme} />;
  if (style === 'geometric') return <Geometric theme={theme} />;
  return <Starfield seed={seed} index={index} />;
};
