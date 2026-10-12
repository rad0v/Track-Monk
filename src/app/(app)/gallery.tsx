import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Chip } from '@/components/ui/Chip';
import { ExerciseCard } from '@/components/ui/ExerciseCard';
import { Icon } from '@/components/ui/Icon';
import { BackLink, Screen } from '@/components/ui/Layout';
import { MorphConfirm } from '@/components/ui/MorphConfirm';
import { PRBadge } from '@/components/ui/PRBadge';
import { PressableDim } from '@/components/ui/Pressable';
import { Segmented } from '@/components/ui/Segmented';
import { SetRow, SetTableHeader } from '@/components/ui/SetRow';
import { Spinner } from '@/components/ui/Spinner';
import { SwipeToConfirm } from '@/components/ui/SwipeToConfirm';
import { TabButton } from '@/components/ui/TabBar';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { ToggleRow } from '@/components/ui/Toggle';
import { haptic } from '@/motion/haptics';
import { useMotion } from '@/motion/useMotion';
import { colors, radius } from '@/theme/tokens';

/**
 * Phase 1 component gallery (development builds only, reached from Profile).
 * Every shared component in both states. Turn on the system Reduce Motion setting
 * and press Replay: springs, slides and draws become short fades.
 */
export default function Gallery() {
  const m = useMotion();
  const [replay, setReplay] = useState(0);
  const [chip, setChip] = useState('Chest');
  const [checked, setChecked] = useState(true);
  const [toggle, setToggle] = useState(true);
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [expanded, setExpanded] = useState(true);
  const [done, setDone] = useState(2);
  const [rows, setRows] = useState(3);
  const [banner, setBanner] = useState(true);
  const [tab, setTab] = useState(0);

  return (
    <Screen topPadding={44} bottomInset={48} contentStyle={{ gap: 28 }}>
      <BackLink label="Profile" onPress={() => router.back()} />
      <View style={{ gap: 6 }}>
        <Text variant="eyebrow">Phase 1</Text>
        <Text variant="hero">Components</Text>
        <View
          style={styles.motion}
          accessible
          accessibilityLabel={`Reduce Motion is ${m.reduced ? 'on' : 'off'}`}
        >
          <Text variant="bodyMedium">Reduce Motion: {m.reduced ? 'On' : 'Off'}</Text>
          <Text variant="caption">
            {m.reduced
              ? 'Springs, slides, staggers and draws are replaced by a 160ms fade.'
              : 'Full motion. Turn on Reduce Motion in system settings to compare.'}
          </Text>
          <Button
            label="Replay animations"
            variant="secondary"
            size="compact"
            onPress={() => setReplay((r) => r + 1)}
          />
        </View>
      </View>

      <Section title="Type">
        <Text variant="hero">Log the set.</Text>
        <Text variant="title">Workout</Text>
        <Text variant="section">Section title</Text>
        <Text variant="value" tabular>
          10,965 kg
        </Text>
        <Text variant="body">Body text for descriptions and insights, 14px Poppins.</Text>
        <Text variant="caption">Caption · Last done Wed</Text>
        <Text variant="eyebrow">Sunday · 11 Oct</Text>
      </Section>

      <Section title="Buttons">
        <Button label="Log set 3 · 80 kg × 7" haptics="medium" />
        <Button label="Select exercises to add" disabled />
        <Button label="Saving" loading />
        <Button label="Secondary" variant="secondary" />
        <Button
          label="Add exercise"
          variant="outline"
          size="medium"
          icon={<Icon name="plus" size={16} />}
        />
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <TextButton label="See all" muted onPress={() => {}} />
          <TextButton label="Create an account" onPress={() => {}} />
        </View>
      </Section>

      <Section title="Chips">
        <View style={styles.wrap}>
          {['All', 'Chest', 'Back', 'Legs'].map((c) => (
            <Chip key={c} label={c} active={chip === c} onPress={() => setChip(c)} />
          ))}
        </View>
      </Section>

      <Section title="Selection controls">
        <PressableDim
          onPress={() => {
            haptic.selection();
            setChecked((c) => !c);
          }}
          style={styles.inline}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
        >
          <Checkbox checked={checked} />
          <Checkbox checked={!checked} />
          <Text variant="caption">Tap to toggle both</Text>
        </PressableDim>
        <ToggleRow
          label="Autosync"
          description="Push changes whenever you're online"
          value={toggle}
          onChange={setToggle}
        />
        <View style={styles.inline}>
          <Text variant="bodyMedium" style={{ flex: 1 }}>
            Units
          </Text>
          <Segmented
            options={['kg', 'lb'] as const}
            value={unit}
            onChange={setUnit}
            accessibilityLabel="Units"
          />
        </View>
      </Section>

      <Section title="Set rows">
        <View key={replay}>
          <SetTableHeader unit="kg" />
          {Array.from({ length: rows }, (_, i) => (
            <SetRow
              key={i}
              n={i + 1}
              previous="80 × 8"
              weight="80"
              reps="8"
              unit="kg"
              state={i < done ? 'done' : i === done ? 'current' : 'planned'}
              onToggle={() => setDone(i < done ? i : i + 1)}
              animateIn={i >= 3}
            />
          ))}
        </View>
        <Button
          label="+ Add set"
          variant="text"
          size="compact"
          onPress={() => setRows((r) => r + 1)}
          style={{ alignSelf: 'flex-start' }}
        />
      </Section>

      <Section title="Exercise card" flush>
        <ExerciseCard
          index={0}
          name="Bench Press"
          meta="Barbell · Last time 80 × 8, 80 × 8, 80 × 7"
          done={done}
          total={rows}
          expanded={expanded}
          onToggleExpand={() => setExpanded((e) => !e)}
          onOptions={() => {}}
        >
          <SetTableHeader unit="kg" />
          <SetRow n={1} previous="80 × 8" weight="80" reps="8" unit="kg" state="done" />
          <SetRow n={2} previous="80 × 8" weight="80" reps="7" unit="kg" state="current" />
        </ExerciseCard>
        <ExerciseCard
          index={1}
          name="Cable Fly"
          done={3}
          total={3}
          expanded={false}
          onToggleExpand={() => {}}
        />
      </Section>

      <Section title="Tab bar" flush>
        <View style={styles.tabbar}>
          {(['Workout', 'Analysis', 'Profile'] as const).map((label, i) => (
            <TabButton
              key={label}
              label={label}
              icon={i === 0 ? 'tabWorkout' : i === 1 ? 'tabAnalysis' : 'profile'}
              color={tab === i ? colors.textPrimary : colors.textMuted}
              focused={tab === i}
              onPress={() => setTab(i)}
            />
          ))}
        </View>
      </Section>

      <Section title="Banners">
        {banner ? (
          <Banner
            key={`b-${replay}`}
            tone="error"
            title="Sync failed"
            message="Couldn't send 3 sets. No connection to the server. 3 records are still on this phone."
            action={{ label: 'Try again', onPress: () => {} }}
            onDismiss={() => setBanner(false)}
          />
        ) : (
          <Button
            label="Show error banner"
            variant="secondary"
            size="compact"
            onPress={() => setBanner(true)}
          />
        )}
        <Banner
          tone="warning"
          title="Not saved"
          message="Log at least one set to save this workout."
        />
        <Banner tone="success" title="Synced" message="All records are on your account." />
        <Banner
          tone="info"
          title="Saved on this phone"
          message="It syncs to your account when you're online."
        />
      </Section>

      <Section title="Fields">
        <TextField label="Email" placeholder="you@example.com" />
        <TextField label="Email" defaultValue="not-an-email" error="Enter a valid email address." />
        <TextField
          label="Password"
          password
          placeholder="Choose a password"
          hint={{ text: 'At least 8 characters', met: false }}
        />
      </Section>

      <Section title="Status">
        <View style={styles.inline} key={`pr-${replay}`}>
          <PRBadge animate />
          <Text variant="caption">Heaviest weight</Text>
          <View style={{ flex: 1 }} />
          <Spinner />
        </View>
      </Section>

      <Section title="Patterns">
        <SwipeToConfirm
          key={`swipe-${replay}`}
          label="Swipe to save workout"
          doneLabel="Workout saved"
          accessibilityLabel="Save workout"
          onConfirm={() => new Promise((r) => setTimeout(r, 300))}
        />
        <MorphConfirm
          key={`morph-${replay}`}
          label="Discard workout"
          question="Delete all 13 sets?"
          confirmLabel="Discard"
          onConfirm={() => {}}
        />
      </Section>
    </Screen>
  );
}

function Section({
  title,
  children,
  flush,
}: {
  title: string;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <View style={{ gap: 12 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        {title}
      </Text>
      <View style={[{ gap: 12 }, flush && { marginHorizontal: -20 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  motion: {
    marginTop: 8,
    gap: 8,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  tabbar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
});
