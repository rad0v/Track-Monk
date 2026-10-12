import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { colors, fonts, radius } from '@/theme/tokens';

/** Workouts needed before the trends mean anything. */
export const MIN_WORKOUTS = 3;

/** "Analysis — new user" from the export: what appears after a few sessions. */
export function NewUserState({ count }: { count: number }) {
  const left = Math.max(0, MIN_WORKOUTS - count);
  const unlocks = [
    { label: 'Session history', status: count > 0 ? 'Ready' : 'After your first workout' },
    {
      label: 'Volume and weekly stats',
      status: left === 0 ? 'Ready' : `${left} more ${left === 1 ? 'workout' : 'workouts'}`,
    },
    { label: 'Estimated 1RM per lift', status: '2nd session of a lift' },
    { label: 'AI insights', status: 'After 2 weeks' },
  ];
  return (
    <View style={styles.wrap}>
      <View style={{ gap: 4 }}>
        <Text variant="eyebrow">Analysis</Text>
        <Text variant="title" accessibilityRole="header">
          Not enough data yet
        </Text>
      </View>
      <Text variant="body" color={colors.textMuted}>
        Trends need a few sessions to mean anything. Keep logging and this screen fills in on its
        own.
      </Text>

      <View
        style={styles.counter}
        accessible
        accessibilityLabel={`${count} of ${MIN_WORKOUTS} workouts logged`}
      >
        <Text variant="caption">Workouts logged</Text>
        <Text tabular style={styles.count}>
          {Math.min(count, MIN_WORKOUTS)}
          <Text style={styles.of}> / {MIN_WORKOUTS}</Text>
        </Text>
      </View>

      <View style={styles.ghost} accessible accessibilityLabel="Your strength trend appears here">
        <Text variant="meta">Your strength trend appears here</Text>
      </View>

      <View>
        <Text variant="eyebrow" style={{ marginBottom: 8 }} accessibilityRole="header">
          What unlocks
        </Text>
        {unlocks.map((u) => (
          <View
            key={u.label}
            style={styles.unlock}
            accessible
            accessibilityLabel={`${u.label}: ${u.status}`}
          >
            <Text style={styles.unlockLabel}>{u.label}</Text>
            <Text
              variant="caption"
              color={u.status === 'Ready' ? colors.textPrimary : colors.textMuted}
            >
              {u.status}
            </Text>
          </View>
        ))}
      </View>

      <Button label="Start a workout" onPress={() => router.navigate('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 24 },
  counter: {
    gap: 4,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  // Explicit line height, so the digits are not cut off at the bottom on Android.
  count: { fontFamily: fonts.display600, fontSize: 32, lineHeight: 41 },
  of: { fontFamily: fonts.display500, fontSize: 14, color: colors.textMuted },
  ghost: {
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  unlock: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  unlockLabel: { flex: 1, fontFamily: fonts.body500, fontSize: 14 },
});
