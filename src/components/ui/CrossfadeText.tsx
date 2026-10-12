import Animated from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { duration } from '@/theme/tokens';

import { Text, type AppTextProps } from './Text';

/**
 * Moments 4, 11, 20, 22, 23, 27: when the value changes, the new value fades in
 * (`fast`). Keyed on the text so the old value is replaced, not resized.
 */
export function CrossfadeText({ children, ...rest }: AppTextProps & { children: string | number }) {
  const m = useMotion();
  const value = String(children);
  return (
    <Animated.View key={value} entering={m.fadeIn(duration.fast)}>
      <Text {...rest}>{value}</Text>
    </Animated.View>
  );
}
