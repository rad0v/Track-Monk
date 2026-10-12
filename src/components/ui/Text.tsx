import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { colors, em, fonts } from '@/theme/tokens';

type Variant =
  | 'hero'
  | 'title'
  | 'section'
  | 'heading'
  | 'value'
  | 'body'
  | 'bodyMedium'
  | 'control'
  | 'caption'
  | 'meta'
  | 'eyebrow'
  | 'tableHead';

const variants: Record<Variant, TextStyle> = {
  hero: {
    fontFamily: fonts.display600,
    fontSize: 30,
    lineHeight: 34.5,
    letterSpacing: em(-0.02, 30),
  },
  title: {
    fontFamily: fonts.display600,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: em(-0.02, 28),
  },
  section: {
    fontFamily: fonts.display600,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: em(-0.01, 22),
  },
  heading: { fontFamily: fonts.display600, fontSize: 17 },
  value: {
    fontFamily: fonts.display600,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  body: { fontFamily: fonts.body400, fontSize: 14, lineHeight: 21.7 },
  bodyMedium: { fontFamily: fonts.body500, fontSize: 14 },
  control: { fontFamily: fonts.body600, fontSize: 15 },
  caption: { fontFamily: fonts.body400, fontSize: 12, color: colors.textMuted },
  meta: { fontFamily: fonts.body400, fontSize: 13, color: colors.textMuted },
  eyebrow: {
    fontFamily: fonts.display600,
    fontSize: 11,
    letterSpacing: em(0.08, 11),
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  tableHead: {
    fontFamily: fonts.display600,
    fontSize: 10,
    letterSpacing: em(0.08, 10),
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
};

export type AppTextProps = TextProps & {
  variant?: Variant;
  color?: string;
  /** Tabular figures so numbers line up in columns. */
  tabular?: boolean;
};

export function Text({ variant = 'body', color, tabular, style, ...rest }: AppTextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[
        { color: colors.textPrimary },
        variants[variant],
        color ? { color } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
