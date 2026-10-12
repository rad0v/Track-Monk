/**
 * Design tokens from DESIGN.md (sections 2, 3, 4 and 10).
 * Dark theme only. Light mode is planned for later.
 */
import { Easing } from 'react-native-reanimated';

export const colors = {
  background: '#000000',
  surface: '#161618',
  border: '#212124',
  textPrimary: '#ffffff',
  textMuted: '#818181',
  textDisabled: '#999999',
  accent: '#8fc4a8',
  accentSurface: '#132219',
  accentBorder: '#25473a',
  error: '#ff8a80',
  errorSurface: '#2a1215',
  errorBorder: '#5c2b2e',
  warning: '#ffd479',
  warningSurface: '#2a2412',
  warningBorder: '#5a4a22',
  /** Pressed fill for secondary controls, and the subtle row divider in set tables. */
  raised: '#212124',
} as const;

/** Font family names registered in src/theme/fonts.ts. RN needs one family per weight. */
export const fonts = {
  display500: 'Montserrat_500Medium',
  display600: 'Montserrat_600SemiBold',
  display700: 'Montserrat_700Bold',
  body400: 'Poppins_400Regular',
  body500: 'Poppins_500Medium',
  body600: 'Poppins_600SemiBold',
} as const;

/** `-0.02em` and `0.08em` converted to points for a given font size. */
export const em = (value: number, fontSize: number) => value * fontSize;

export const type = {
  hero: {
    fontFamily: fonts.display600,
    fontSize: 30,
    lineHeight: 34.5,
    letterSpacing: em(-0.02, 30),
  },
  screenTitle: { fontFamily: fonts.display600, fontSize: 28, letterSpacing: em(-0.02, 28) },
  sectionTitle: { fontFamily: fonts.display600, fontSize: 22, letterSpacing: em(-0.01, 22) },
  cardValue: { fontFamily: fonts.display600, fontSize: 22, fontVariant: ['tabular-nums'] as const },
  body: { fontFamily: fonts.body400, fontSize: 14, lineHeight: 21.7 },
  control: { fontFamily: fonts.body600, fontSize: 15 },
  caption: { fontFamily: fonts.body400, fontSize: 12 },
  eyebrow: {
    fontFamily: fonts.display600,
    fontSize: 11,
    letterSpacing: em(0.08, 11),
    textTransform: 'uppercase' as const,
  },
} as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 28 } as const;

export const layout = {
  screenPadding: 20,
  topPadding: 52,
  tabBarHeight: 62,
  compactControl: 36,
  input: 52,
  primaryAction: 56,
  minTouch: 44,
} as const;

export const radius = { chip: 4, control: 6, card: 8 } as const;

/** Section 10.1 timing and easing tokens. */
export const duration = {
  instant: 100,
  fast: 160,
  base: 250,
  slow: 400,
  chart: 600,
  pulse: 1200,
} as const;

export const bezier = {
  standard: [0.2, 0, 0, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
  inOut: [0.45, 0, 0.55, 1],
} as const;

export const ease = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  enter: Easing.bezier(0, 0, 0.2, 1),
  exit: Easing.bezier(0.4, 0, 1, 1),
  inOut: Easing.bezier(0.45, 0, 0.55, 1),
} as const;

export const spring = {
  morph: { damping: 24, stiffness: 220, mass: 1 },
  snap: { damping: 30, stiffness: 400, mass: 1, overshootClamping: true },
} as const;

export const motion = {
  staggerStep: 40,
  staggerCap: 200,
  pressOpacity: 0.85,
  travelControl: 8,
  travelInsight: 12,
  travelScreen: 16,
} as const;

/** Stagger delay for item `index`, capped per section 10.1. */
export const staggerDelay = (
  index: number,
  step: number = motion.staggerStep,
  cap: number = motion.staggerCap,
) => Math.min(index * step, cap);
