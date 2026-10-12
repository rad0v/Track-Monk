import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useDatabase, useLiveQuery } from '@/data/DataProvider';
import { EQUIPMENT, MUSCLE_GROUPS } from '@/db/catalog';
import { createCustomExercise, listExercises, recentExerciseIds } from '@/db/exercises';
import type { ExerciseRow } from '@/db/types';
import { addExercises, getActiveWorkout } from '@/db/workouts';
import { haptic } from '@/motion/haptics';
import { colors, fonts, radius } from '@/theme/tokens';

const FILTERS = ['All', ...MUSCLE_GROUPS] as const;
type Filter = (typeof FILTERS)[number];

type Row =
  | { kind: 'header'; key: string; label: string }
  | { kind: 'exercise'; key: string; exercise: ExerciseRow };

/** "Add exercise" from the export: a focused flow, so the tab bar is hidden. */
export default function AddExercise() {
  const db = useDatabase();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ workoutId?: string }>();
  const data = useLiveQuery(
    async (d) => ({ all: await listExercises(d), recent: await recentExerciseIds(d, 3) }),
    [],
  );
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const filtered = q.length > 0 || filter !== 'All';
    const list = data.all.filter(
      (e) =>
        (filter === 'All' || e.muscle_group === filter) && (!q || e.name.toLowerCase().includes(q)),
    );
    const out: Row[] = [];
    if (!filtered && data.recent.length > 0) {
      out.push({ kind: 'header', key: 'h-recent', label: 'Recent' });
      for (const id of data.recent) {
        const e = data.all.find((x) => x.id === id);
        if (e) out.push({ kind: 'exercise', key: `r-${e.id}`, exercise: e });
      }
    }
    out.push({
      kind: 'header',
      key: 'h-all',
      label: filtered ? `Results · ${list.length}` : 'All exercises · A–Z',
    });
    for (const e of list) out.push({ kind: 'exercise', key: e.id, exercise: e });
    return out;
  }, [data, query, filter]);

  const toggle = (id: string) => {
    haptic.selection(); // moment 11
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  async function add() {
    setBusy(true);
    try {
      const workoutId = params.workoutId ?? (await getActiveWorkout(db))?.id;
      if (!workoutId) throw new Error('No workout in progress.');
      await addExercises(db, workoutId, selected);
      router.back();
    } catch (e) {
      haptic.warning();
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const noMatch = rows.filter((r) => r.kind === 'exercise').length === 0 && !!data;
  const n = selected.length;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 24 }]}>
        <View style={styles.titleRow}>
          <PressableDim
            onPress={() => router.back()}
            accessibilityLabel="Close"
            style={styles.close}
          >
            <Icon name="close" size={20} />
          </PressableDim>
          <Text style={styles.title} accessibilityRole="header">
            Add exercise
          </Text>
          <Text variant="meta" tabular>
            {n} selected
          </Text>
        </View>
        <View style={styles.search}>
          <View style={styles.searchIcon} pointerEvents="none">
            <Icon name="search" size={18} color={colors.textMuted} />
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${data?.all.length ?? ''} exercises`}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Search exercises"
            autoCorrect={false}
            returnKeyType="search"
            keyboardAppearance="dark"
            clearButtonMode="while-editing"
            selectionColor={colors.textPrimary}
            style={styles.searchInput}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={styles.chipScroll}
          accessibilityLabel="Muscle group"
        >
          {FILTERS.map((f) => (
            <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <Text variant="eyebrow" style={styles.listHeader} accessibilityRole="header">
              {item.label}
            </Text>
          ) : (
            <ExerciseOption
              exercise={item.exercise}
              selected={selected.includes(item.exercise.id)}
              onPress={() => toggle(item.exercise.id)}
            />
          )
        }
        ListFooterComponent={
          <View style={{ gap: 16, paddingTop: 8 }}>
            {noMatch ? (
              <Text variant="body" color={colors.textMuted}>
                No match for “{query.trim()}”.
              </Text>
            ) : null}
            {creating ? (
              <CustomExerciseForm
                initialName={query.trim()}
                initialGroup={filter === 'All' ? 'Chest' : filter}
                onCancel={() => setCreating(false)}
                onCreate={async (input) => {
                  const id = await createCustomExercise(db, input);
                  setSelected((s) => [...s, id]);
                  setQuery('');
                  setFilter('All');
                  setCreating(false);
                }}
              />
            ) : (
              <Button
                label="Create custom exercise"
                variant="outline"
                size="medium"
                onPress={() => setCreating(true)}
              />
            )}
          </View>
        }
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        {error ? (
          <Banner tone="error" title="Not added" message={error} onDismiss={() => setError(null)} />
        ) : null}
        <Button
          label={
            n > 0 ? `Add ${n} ${n === 1 ? 'exercise' : 'exercises'}` : 'Select exercises to add'
          }
          disabled={n === 0}
          loading={busy}
          onPress={() => void add()}
          crossfade
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function ExerciseOption({
  exercise,
  selected,
  onPress,
}: {
  exercise: ExerciseRow;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableDim
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${exercise.name}, ${exercise.equipment}, ${exercise.muscle_group}`}
      style={styles.option}
      hitSlop={0}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.optionName}>{exercise.name}</Text>
        <Text variant="caption">
          {exercise.equipment} · {exercise.muscle_group}
          {exercise.is_custom ? ' · Custom' : ''}
        </Text>
      </View>
      <Checkbox checked={selected} />
    </PressableDim>
  );
}

function CustomExerciseForm({
  initialName,
  initialGroup,
  onCreate,
  onCancel,
}: {
  initialName: string;
  initialGroup: string;
  onCreate: (input: { name: string; equipment: string; muscleGroup: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [equipment, setEquipment] = useState<string>('Barbell');
  const [group, setGroup] = useState(initialGroup);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <View style={styles.custom}>
      <TextField
        label="Exercise name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          setError(null);
        }}
        error={error}
        placeholder="e.g. Landmine Press"
        autoFocus={!initialName}
        returnKeyType="done"
      />
      <Text variant="eyebrow">Equipment</Text>
      <View style={styles.wrapChips}>
        {EQUIPMENT.map((e) => (
          <Chip key={e} label={e} active={equipment === e} onPress={() => setEquipment(e)} />
        ))}
      </View>
      <Text variant="eyebrow">Muscle group</Text>
      <View style={styles.wrapChips}>
        {MUSCLE_GROUPS.map((g) => (
          <Chip key={g} label={g} active={group === g} onPress={() => setGroup(g)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label="Cancel"
          variant="outline"
          size="compact"
          onPress={onCancel}
          style={{ flex: 1 }}
        />
        <Button
          label="Create and select"
          size="compact"
          loading={busy}
          style={{ flex: 2 }}
          onPress={async () => {
            if (!name.trim()) {
              haptic.warning();
              setError('Enter a name.');
              return;
            }
            setBusy(true);
            try {
              await onCreate({ name, equipment, muscleGroup: group });
            } catch (e) {
              haptic.warning();
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.display600, fontSize: 18 },
  search: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 14, zIndex: 1 },
  searchInput: {
    minHeight: 48,
    paddingLeft: 42,
    paddingRight: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    color: colors.textPrimary,
    fontFamily: fonts.body400,
    fontSize: 15,
  },
  chipScroll: { marginHorizontal: -20 },
  chips: { gap: 6, paddingHorizontal: 20, paddingVertical: 4 },
  list: { paddingHorizontal: 20, paddingBottom: 24 },
  listHeader: { marginTop: 18, marginBottom: 4 },
  option: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface,
  },
  optionName: { fontFamily: fonts.body500, fontSize: 15 },
  custom: {
    gap: 12,
    padding: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 20,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
