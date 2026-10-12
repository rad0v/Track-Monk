import * as Haptics from 'expo-haptics';

/**
 * Section 10.2. Haptics follow the device's own setting; failures (no hardware,
 * web, simulator) are ignored because haptics never carry meaning on their own.
 */
const safe = (fn: () => Promise<void>) => () => {
  fn().catch(() => {});
};

export const haptic = {
  /** Primary button press, "Explore the demo account", starting a session. */
  light: safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Log set, swipe-to-save threshold. */
  medium: safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Chip change, multi-select, toggles, units, range switch, card expand. */
  selection: safe(() => Haptics.selectionAsync()),
  /** PR earned, workout saved, sync complete, sign-in complete. */
  success: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Discard confirmed, sync failed, form submit error. */
  warning: safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
