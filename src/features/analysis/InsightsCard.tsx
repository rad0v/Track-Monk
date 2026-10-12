import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { formatDayMonth } from '@/lib/format';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, motion, radius } from '@/theme/tokens';
import type { Insight } from '../../../supabase/functions/_shared/insights';
import { MAX_REGENERATIONS_PER_DAY } from '../../../supabase/functions/_shared/insights';
import type { InsightsState } from '@/insights/useInsights';

import { PulseOrb } from './PulseOrb';

export type InsightsCardProps = {
  state: InsightsState;
  /** The demo account cannot ask for fresh insights. */
  canRegenerate: boolean;
  /** Not enough training yet for insights. */
  notEnough: boolean;
  onLoadFull(): void;
  onRegenerate(): void;
  onRetry(): void;
};

/** "updated today", "updated yesterday", "updated 5 Oct". */
export function updatedLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return 'updated today';
  if (days === 1) return 'updated yesterday';
  return `updated ${formatDayMonth(d)}`;
}

/**
 * Insights (export "Insights"). Highlights show first; the full list is generated only
 * when asked for. Moments 19 and 20: a pulse while it works, then the paragraphs rise
 * 12px and fade in 80ms apart (`slow`, `enter`).
 */
export function InsightsCard({
  state,
  canRegenerate,
  notEnough,
  onLoadFull,
  onRegenerate,
  onRetry,
}: InsightsCardProps) {
  const items = state.full ?? state.highlights;
  const left = state.regenerationsLeft;
  const refreshesOut = left !== null && left <= 0;

  return (
    <View style={styles.card} accessibilityLabel="Insights">
      <View style={styles.head}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} accessibilityRole="header">
            Insights
          </Text>
          {state.sessions !== null && state.generatedAt && !notEnough ? (
            <Text style={styles.sub}>
              From {state.sessions} sessions · {updatedLabel(state.generatedAt)}
            </Text>
          ) : null}
        </View>
        {state.full && canRegenerate ? (
          <PressableDim
            onPress={onRegenerate}
            disabled={refreshesOut || state.fullLoading}
            accessibilityLabel={
              refreshesOut
                ? 'No refreshes left today'
                : `Refresh insights, ${left ?? MAX_REGENERATIONS_PER_DAY} left today`
            }
            accessibilityState={{ disabled: refreshesOut || state.fullLoading }}
            style={[styles.refresh, (refreshesOut || state.fullLoading) && { opacity: 0.4 }]}
          >
            <Icon name="sync" size={18} color={colors.textMuted} />
          </PressableDim>
        ) : null}
      </View>

      {notEnough ? (
        <Text style={styles.empty}>
          Insights appear after you have trained in at least two different weeks.
        </Text>
      ) : state.loading ? (
        <View style={styles.state} accessibilityLiveRegion="polite">
          <PulseOrb />
          <Text variant="meta">Reading your training…</Text>
        </View>
      ) : state.error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{state.error.message}</Text>
          {state.error.code !== 'not_enough_data' ? (
            <TextButton label="Try again" onPress={onRetry} size={13} />
          ) : null}
        </View>
      ) : items ? (
        <View accessibilityRole="list">
          {items.map((item, i) => (
            <InsightRow
              key={`${state.full ? 'full' : 'top'}-${item.kind}`}
              item={item}
              index={i}
              last={i === items.length - 1}
            />
          ))}
        </View>
      ) : null}

      {!notEnough && !state.loading && !state.error && items ? (
        <View style={styles.foot}>
          {state.fullError ? (
            <Banner
              tone={state.fullError.code === 'limit_reached' ? 'warning' : 'error'}
              title={
                state.fullError.code === 'limit_reached'
                  ? 'No refreshes left'
                  : "Couldn't update insights"
              }
              message={state.fullError.message}
            />
          ) : null}
          {!state.full ? (
            state.fullLoading ? (
              <View style={styles.state} accessibilityLiveRegion="polite">
                <PulseOrb />
                <Text variant="meta">Analysing your training…</Text>
              </View>
            ) : (
              <Button
                label="See full insights"
                variant="outline"
                size="compact"
                haptics="light"
                crossfade
                onPress={onLoadFull}
                style={styles.fullButton}
              />
            )
          ) : state.fullLoading ? (
            <View style={styles.state} accessibilityLiveRegion="polite">
              <PulseOrb />
              <Text variant="meta">Refreshing…</Text>
            </View>
          ) : canRegenerate && left !== null ? (
            <Text variant="caption" accessibilityLiveRegion="polite">
              {Math.max(0, left)} of {MAX_REGENERATIONS_PER_DAY} refreshes left today
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function InsightRow({ item, index, last }: { item: Insight; index: number; last: boolean }) {
  const m = useMotion();
  return (
    <Animated.View
      entering={m.enterUp(motion.travelInsight, duration.slow, m.delay(index * 80))}
      style={[styles.item, last && { borderBottomWidth: 0 }]}
      accessible
      accessibilityLabel={`${item.kind}. ${item.text}`}
    >
      <Text tabular style={styles.num}>
        {String(index + 1).padStart(2, '0')}
      </Text>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.kind}>{item.kind.toUpperCase()}</Text>
        <Text style={styles.body}>{item.text}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  head: {
    paddingTop: 16,
    paddingLeft: 16,
    paddingRight: 6,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontFamily: fonts.display600, fontSize: 15 },
  sub: { fontFamily: fonts.body400, fontSize: 11, color: colors.textMuted },
  refresh: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  state: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  empty: {
    fontFamily: fonts.body400,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textMuted,
    padding: 16,
  },
  errorBox: { padding: 16, gap: 8, alignItems: 'flex-start' },
  errorText: { fontFamily: fonts.body400, fontSize: 13, lineHeight: 20 },
  item: {
    padding: 16,
    flexDirection: 'row',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  num: { width: 24, fontFamily: fonts.display600, fontSize: 12, color: colors.textMuted },
  kind: { fontFamily: fonts.display600, fontSize: 10, letterSpacing: 0.8 },
  body: { fontFamily: fonts.body400, fontSize: 13, lineHeight: 20.8 },
  foot: { padding: 16, paddingTop: 12, gap: 12, borderTopWidth: 1, borderTopColor: colors.border },
  fullButton: { backgroundColor: colors.background },
});
