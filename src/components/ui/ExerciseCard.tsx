import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, duration, fonts, spring } from '@/theme/tokens';

import { CrossfadeText } from './CrossfadeText';
import { Icon } from './Icon';
import { PressableDim } from './Pressable';
import { Text } from './Text';

const morph = LinearTransition.springify()
  .damping(spring.morph.damping)
  .stiffness(spring.morph.stiffness)
  .mass(spring.morph.mass);

/**
 * Exercise card (section 6). Expanded: header with number, name, meta and the
 * progress count, then set rows. Collapsed: a 56px row. Moment 8 (pattern A):
 * height animates with spring.morph and the content fades. Moment 4: the count
 * crossfades. A complete count ("3/3") uses the accent and the word "done" for
 * screen readers.
 */
export function ExerciseCard({
  index,
  name,
  meta,
  done,
  total,
  expanded,
  onToggleExpand,
  onOptions,
  children,
}: {
  index: number;
  name: string;
  meta?: string;
  done: number;
  total: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onOptions?: () => void;
  children?: ReactNode;
}) {
  const m = useMotion();
  const complete = total > 0 && done >= total;
  const num = String(index + 1).padStart(2, '0');
  const countLabel = `${done} of ${total} sets${complete ? ', done' : ''}`;

  return (
    <Animated.View layout={m.reduced ? undefined : morph} style={styles.card}>
      {expanded ? (
        <Animated.View entering={m.fadeIn(duration.base)} style={styles.expanded}>
          <View style={styles.head}>
            <PressableDim
              onPress={() => {
                haptic.selection();
                onToggleExpand();
              }}
              accessibilityState={{ expanded: true }}
              accessibilityLabel={`${name}, ${countLabel}. Collapse`}
              style={styles.headMain}
              hitSlop={0}
            >
              <Text tabular style={styles.num}>
                {num}
              </Text>
              <View style={styles.titleCol}>
                <Text variant="heading">{name}</Text>
                {meta ? <Text variant="caption">{meta}</Text> : null}
              </View>
              <CrossfadeText
                tabular
                style={[styles.count, complete && { color: colors.accent }]}
              >{`${done}/${total}`}</CrossfadeText>
            </PressableDim>
            {onOptions ? (
              <PressableDim
                onPress={onOptions}
                accessibilityLabel={`${name} options`}
                style={styles.options}
              >
                <Icon name="more" size={18} color={colors.textMuted} />
              </PressableDim>
            ) : null}
          </View>
          {children}
        </Animated.View>
      ) : (
        <PressableDim
          onPress={() => {
            haptic.selection();
            onToggleExpand();
          }}
          accessibilityState={{ expanded: false }}
          accessibilityLabel={`${name}, ${countLabel}. Expand`}
          style={styles.collapsed}
          hitSlop={0}
        >
          <Text tabular style={styles.num}>
            {num}
          </Text>
          <Text style={styles.collapsedName} numberOfLines={1}>
            {name}
          </Text>
          <CrossfadeText
            tabular
            style={[styles.countSmall, complete && { color: colors.accent }]}
          >{`${done} / ${total}`}</CrossfadeText>
          <Icon name="chevronRight" size={16} color={colors.textMuted} />
        </PressableDim>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderBottomWidth: 1, borderBottomColor: colors.border, overflow: 'hidden' },
  expanded: { paddingTop: 18, paddingBottom: 8, paddingHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  headMain: { flex: 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { fontFamily: fonts.display600, fontSize: 13, color: colors.textMuted, paddingTop: 2 },
  titleCol: { flex: 1, gap: 3 },
  count: { fontFamily: fonts.body500, fontSize: 12, color: colors.textMuted, paddingTop: 3 },
  options: {
    width: 44,
    height: 44,
    marginTop: -10,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsed: {
    minHeight: 56,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  collapsedName: { flex: 1, fontFamily: fonts.display600, fontSize: 15 },
  countSmall: { fontFamily: fonts.body400, fontSize: 12, color: colors.textMuted },
});
