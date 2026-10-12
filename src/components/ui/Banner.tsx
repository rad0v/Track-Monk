import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, radius } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

export type BannerTone = 'error' | 'warning' | 'success' | 'info';

const tones: Record<BannerTone, { fg: string; bg: string; border: string; icon: IconName }> = {
  error: { fg: colors.error, bg: colors.errorSurface, border: colors.errorBorder, icon: 'alert' },
  warning: {
    fg: colors.warning,
    bg: colors.warningSurface,
    border: colors.warningBorder,
    icon: 'alert',
  },
  success: {
    fg: colors.accent,
    bg: colors.accentSurface,
    border: colors.accentBorder,
    icon: 'check',
  },
  info: { fg: colors.textMuted, bg: colors.surface, border: colors.border, icon: 'phone' },
};

/**
 * Status banner (section 2 rules): color is always paired with an icon and a
 * title word ("Sync failed", "Not saved"). Moment 25: slides down 8px and fades
 * in (`base`, `enter`); dismisses by fading out (`fast`, `exit`).
 */
export function Banner({
  tone,
  title,
  message,
  action,
  onDismiss,
}: {
  tone: BannerTone;
  title: string;
  message?: ReactNode;
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
}) {
  const m = useMotion();
  const t = tones[tone];
  return (
    <Animated.View
      entering={m.enterUp(-8, duration.base)}
      exiting={m.fadeOut(duration.fast)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: t.bg, borderColor: t.border }]}
    >
      <View style={styles.icon}>
        <Icon name={t.icon} size={18} color={t.fg} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: t.fg }]}>{title}</Text>
        {message ? (
          typeof message === 'string' ? (
            <Text style={styles.message}>{message}</Text>
          ) : (
            message
          )
        ) : null}
        {action ? (
          <PressableDim onPress={action.onPress} hitSlop={12} style={styles.action}>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </PressableDim>
        ) : null}
      </View>
      {onDismiss ? (
        <PressableDim
          onPress={onDismiss}
          accessibilityLabel="Dismiss"
          hitSlop={12}
          style={styles.dismiss}
        >
          <Icon name="close" size={16} color={colors.textMuted} />
        </PressableDim>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  icon: { marginTop: 1 },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.body600, fontSize: 13 },
  message: { fontFamily: fonts.body400, fontSize: 13, lineHeight: 19.5, color: colors.textPrimary },
  action: { marginTop: 6, alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  actionLabel: { fontFamily: fonts.body600, fontSize: 13, color: colors.textPrimary },
  dismiss: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
