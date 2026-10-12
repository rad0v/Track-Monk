import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** Icons traced from the design export (design-context/Track-Monk.html). */
const icons = {
  chevronRight: { vb: 24, sw: 2, d: ['M9 6l6 6-6 6'] },
  chevronLeft: { vb: 24, sw: 2, d: ['M15 6l-6 6 6 6'] },
  arrowUp: { vb: 24, sw: 2, d: ['M12 19V5M5 12l7-7 7 7'] },
  arrowDown: { vb: 24, sw: 2, d: ['M12 5v14M19 12l-7 7-7-7'] },
  plus: { vb: 24, sw: 2.2, d: ['M12 5v14M5 12h14'] },
  close: { vb: 24, sw: 2, d: ['M6 6l12 12M18 6L6 18'] },
  repeat: { vb: 24, sw: 1.8, d: ['M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4'] },
  sync: { vb: 24, sw: 2, d: ['M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 3v4h-4M6 21v-4h4'] },
  check: { vb: 16, sw: 2.2, d: ['M3 8.5l3 3 7-7'] },
  tabWorkout: { vb: 24, sw: 1.8, d: ['M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11'] },
  tabAnalysis: { vb: 24, sw: 1.8, d: ['M4 19.5h16M5 15l4.5-5 4 3 5.5-6.5'] },
  alert: {
    vb: 24,
    sw: 2,
    d: [
      'M12 8v5M12 16.5v.01',
      'M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    ],
  },
  eye: {
    vb: 24,
    sw: 1.8,
    d: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z'],
  },
  eyeOff: {
    vb: 24,
    sw: 1.8,
    d: [
      'M3 3l18 18',
      'M10.6 5.6A10 10 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.6 6.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9.6 9.6 0 0 0 4.4-1.1',
    ],
  },
  offline: {
    vb: 24,
    sw: 1.8,
    d: [
      'M3 3l18 18',
      'M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.2-2.6M19 13a10 10 0 0 0-3-2.1M2 9.5a15 15 0 0 1 4.5-2.8M22 9.5A15 15 0 0 0 11 5.6M12 20h.01',
    ],
  },
} as const;

export type IconName = keyof typeof icons | 'more' | 'search' | 'profile' | 'phone' | 'logo';

type Props = { name: IconName; size?: number; color?: string; strokeWidth?: number };

export function Icon({ name, size = 20, color = colors.textPrimary, strokeWidth }: Props) {
  const common = {
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  switch (name) {
    case 'more':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Circle cx={5} cy={12} r={1.6} />
          <Circle cx={12} cy={12} r={1.6} />
          <Circle cx={19} cy={12} r={1.6} />
        </Svg>
      );
    case 'search':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={11} cy={11} r={6.5} strokeWidth={strokeWidth ?? 2} {...common} />
          <Path d="M16 16l4 4" strokeWidth={strokeWidth ?? 2} {...common} />
        </Svg>
      );
    case 'profile':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={8} r={3.5} strokeWidth={strokeWidth ?? 1.8} {...common} />
          <Path
            d="M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5"
            strokeWidth={strokeWidth ?? 1.8}
            {...common}
          />
        </Svg>
      );
    case 'phone':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect
            x={6.5}
            y={3}
            width={11}
            height={18}
            rx={2}
            strokeWidth={strokeWidth ?? 1.8}
            {...common}
          />
          <Path d="M10.5 17.5h3" strokeWidth={strokeWidth ?? 1.8} {...common} />
        </Svg>
      );
    case 'logo':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <Rect x={0.5} y={0.5} width={27} height={27} rx={5.5} stroke={color} />
          <Path
            d="M8 9.5v9M20 9.5v9M8 14h12"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      );
    default: {
      const icon = icons[name];
      return (
        <Svg width={size} height={size} viewBox={`0 0 ${icon.vb} ${icon.vb}`}>
          {icon.d.map((d) => (
            <Path key={d} d={d} strokeWidth={strokeWidth ?? icon.sw} {...common} />
          ))}
        </Svg>
      );
    }
  }
}
