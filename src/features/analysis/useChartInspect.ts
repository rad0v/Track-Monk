import { Gesture } from 'react-native-gesture-handler';

import { haptic } from '@/motion/haptics';

/**
 * Touch inspection for a chart: drag a finger across it and the value under the finger is
 * selected (Selection haptic on each new point); tap a point to pin it, tap it again to
 * clear. Horizontal drags are claimed, but vertical ones still scroll the screen.
 *
 * `pick` turns a horizontal position inside the chart into an index (or null). The
 * selection itself is owned by the caller, so it can also be shown next to the chart.
 * The gesture is rebuilt from the current values on every render, as gesture handler expects.
 */
export function useChartInspect({
  pick,
  selected,
  onSelect,
  testID,
}: {
  pick: (x: number) => number | null;
  selected: number | null;
  onSelect: (index: number | null) => void;
  /** Names the gestures (`<testID>-pan`, `<testID>-tap`) so tests can drive them. */
  testID?: string;
}) {
  const choose = (x: number) => {
    const index = pick(x);
    if (index === null || index === selected) return;
    haptic.selection();
    onSelect(index);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart((e) => choose(e.x))
    .onUpdate((e) => choose(e.x));

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(500)
    .onEnd((e, success) => {
      if (!success) return;
      const index = pick(e.x);
      haptic.selection();
      onSelect(index === null || index === selected ? null : index);
    });

  if (testID) {
    pan.withTestId(`${testID}-pan`);
    tap.withTestId(`${testID}-tap`);
  }
  return Gesture.Race(pan, tap);
}
