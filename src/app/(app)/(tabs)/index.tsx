import { View } from 'react-native';

import { useLiveQuery } from '@/data/DataProvider';
import { getActiveWorkout } from '@/db/workouts';
import { IdleView } from '@/features/workout/IdleView';
import { LoggingView } from '@/features/workout/LoggingView';
import { colors } from '@/theme/tokens';

/** Workout tab: the idle screen, or the live session when one is in progress. */
export default function WorkoutTab() {
  const active = useLiveQuery((db) => getActiveWorkout(db), []);
  if (active === undefined) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return active ? <LoggingView key={active.id} workoutId={active.id} /> : <IdleView />;
}
