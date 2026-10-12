import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { Screen } from '@/components/ui/Layout';
import { LoadingNote } from '@/components/ui/LoadingNote';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import {
  deriveAnalysis,
  RANGES,
  type AnalysisBase,
  type AnalysisView,
  type RangeKey,
} from '@/db/analysis';
import { useMotion } from '@/motion/useMotion';
import { duration, ease } from '@/theme/tokens';

import { RANGE_TITLE } from './chartData';
import { MIN_WORKOUTS, NewUserState } from './NewUserState';
import { RecentRecords } from './RecentRecords';
import { StrengthChart } from './StrengthChart';
import { SummaryTiles } from './SummaryTiles';
import { VolumeChart } from './VolumeChart';

/** Moment 21: the first content fades in and grows from 0.98 (`base`, `enter`). */
const grow = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.98 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: ease.enter },
}).duration(duration.base);

/**
 * The Analysis tab for a loaded dataset: either the new-user guidance or the
 * range selector, summary tiles, charts and recent records. Pure presentation:
 * the route loads `base` and passes it in.
 */
export function AnalysisContent({
  base,
  initialRange = '12W',
  renderInsights,
  loading = false,
}: {
  base: AnalysisBase;
  initialRange?: RangeKey;
  /** The account's history is still downloading, so what is shown may be incomplete. */
  loading?: boolean;
  /** The Insights card, placed after the charts. The screen decides what it needs. */
  renderInsights?: (view: AnalysisView) => ReactNode;
}) {
  const m = useMotion();
  const [range, setRange] = useState<RangeKey>(initialRange);
  const active = base.totalWorkouts >= MIN_WORKOUTS;
  const view = useMemo(() => deriveAnalysis(base, range), [base, range]);

  // Moment 21 plays only when this screen goes from empty to active while open,
  // not every time someone with data opens it.
  const [wasActive, setWasActive] = useState(active);
  const [becameActive, setBecameActive] = useState(false);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setBecameActive(true);
  }

  if (!active) {
    return (
      <Screen contentStyle={styles.content}>
        <Animated.View exiting={m.fadeOut(duration.base)}>
          {loading ? (
            <View style={styles.content}>
              <View style={{ gap: 4 }}>
                <Text variant="eyebrow">Analysis</Text>
                <Text variant="title" accessibilityRole="header">
                  Loading your data
                </Text>
              </View>
              <LoadingNote
                title="Downloading your training history"
                message="Your charts and records appear here as soon as it arrives."
              />
            </View>
          ) : (
            <NewUserState count={base.totalWorkouts} />
          )}
        </Animated.View>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.content}>
      <Animated.View
        entering={becameActive ? (m.reduced ? m.fadeIn(duration.fast) : grow) : undefined}
        style={styles.content}
      >
        {loading ? (
          <LoadingNote
            title="Still loading"
            message="More of your history is downloading. The charts update as it arrives."
          />
        ) : null}
        <View style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text variant="eyebrow">Analysis</Text>
            <Text variant="title" accessibilityRole="header">
              {RANGE_TITLE[range]}
            </Text>
          </View>
          <Segmented
            options={RANGES}
            value={range}
            onChange={setRange}
            accessibilityLabel="Period"
            stretch
            segmentHeight={38}
          />
        </View>

        <SummaryTiles view={view} />
        <StrengthChart lifts={view.lifts} range={range} weekCount={view.weekCount} />
        <VolumeChart weeks={view.weeks} range={range} deloadWeek={view.deloadWeek} />
        {renderInsights ? renderInsights(view) : null}
        <RecentRecords records={view.recentRecords} />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { gap: 32 } });
