import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { ErrorSummary } from '@/components/auth/AuthParts';
import { useFormErrors } from '@/components/auth/useFormErrors';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import {
  bodyweightText,
  convertWeightText,
  measureText,
  validateDetails,
  type DetailsField,
  type Profile,
} from '@/profile/profile';
import { fonts } from '@/theme/tokens';
import { WEIGHT_UNITS, type WeightUnit } from '@/units/units';

const LABELS: Record<DetailsField, string> = {
  name: 'Name',
  bodyweight: 'Bodyweight',
  height: 'Height',
};

type Props = {
  /** The account's current name. */
  name: string;
  /** Saved bodyweight (kg) and height (cm); null until they have loaded. */
  profile: Profile | null;
  loadError: string | null;
  onRetry: () => void;
  /** The unit bodyweight is shown and typed in. Height is always centimetres. */
  unit: WeightUnit;
  onUnitChange: (unit: WeightUnit) => void;
  /** The demo account's details can't be changed (its unit can still be switched). */
  readOnly?: boolean;
  onSave: (value: { name: string; profile: Profile }) => Promise<void>;
};

const suffix = (label: string) => (
  <Text variant="meta" style={styles.unit}>
    {label}
  </Text>
);

/**
 * Profile "Details": name, bodyweight (kg or lb) and height (cm). Moment 28: the unit
 * switch slides its highlight and the bodyweight follows the unit. Moment 27: after a
 * save the button crossfades to "Saved" and a check draws. Nothing is editable until the
 * saved values have loaded, so a failed load can never be saved over the real ones.
 */
export function DetailsBlock({
  name,
  profile,
  loadError,
  onRetry,
  unit,
  onUnitChange,
  readOnly,
  onSave,
}: Props) {
  const nameRef = useRef<TextInput>(null);
  const bodyweightRef = useRef<TextInput>(null);
  const heightRef = useRef<TextInput>(null);
  const summaryRef = useRef<View>(null);
  const form = useFormErrors<DetailsField>(
    { name: nameRef, bodyweight: bodyweightRef, height: heightRef },
    summaryRef,
  );

  const saved = {
    name,
    bodyweight: bodyweightText(profile?.bodyweightKg ?? null, unit),
    height: measureText(profile?.heightCm ?? null),
  };
  // What the user has typed, field by field. A field that was not touched shows the saved
  // value, so the fields follow the saved values when they load or after a save.
  const [draft, setDraft] = useState<Partial<typeof saved>>({});
  const text = { ...saved, ...draft };
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 2000);
    return () => clearTimeout(t);
  }, [justSaved]);

  const locked = !!readOnly || profile === null;
  const dirty =
    text.name !== saved.name ||
    text.bodyweight !== saved.bodyweight ||
    text.height !== saved.height;

  const change = (field: DetailsField, value: string) => {
    setDraft((d) => ({ ...d, [field]: value }));
    form.clear(field);
    setJustSaved(false);
  };

  function switchUnit(next: WeightUnit) {
    // A bodyweight being typed moves to the new unit, so its meaning is kept. Text that
    // is not a number is dropped, and the field shows the saved value again.
    if (draft.bodyweight !== undefined) {
      const moved = convertWeightText(draft.bodyweight, unit, next);
      setDraft(({ bodyweight: _typed, ...rest }) =>
        moved === null ? rest : { ...rest, bodyweight: moved },
      );
    }
    form.clear('bodyweight');
    setJustSaved(false);
    onUnitChange(next);
  }

  async function save() {
    const result = validateDetails(text, unit);
    if (!form.check(result.ok ? {} : result.errors) || !result.ok) return;
    // An untouched bodyweight keeps its exact saved value; the number in the field is
    // rounded for display and would shift it slightly if converted back.
    const bodyweightKg =
      text.bodyweight === saved.bodyweight
        ? (profile?.bodyweightKg ?? null)
        : result.profile.bodyweightKg;
    const next = { ...result.profile, bodyweightKg };
    setBusy(true);
    try {
      await onSave({ name: result.name, profile: next });
      // Show the saved values in their tidy form ("82,5" becomes "82.5").
      setDraft({
        name: result.name,
        bodyweight: bodyweightText(next.bodyweightKg, unit),
        height: measureText(next.heightCm),
      });
      haptic.success();
      setJustSaved(true);
    } catch (e) {
      form.fail(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text variant="eyebrow" accessibilityRole="header">
          Details
        </Text>
        <Segmented
          options={WEIGHT_UNITS}
          value={unit}
          onChange={switchUnit}
          accessibilityLabel="Weight unit"
        />
      </View>
      {readOnly ? (
        <Banner
          tone="info"
          title="Demo account"
          message="These details belong to the demo account and can't be changed."
        />
      ) : null}
      {loadError ? (
        <View style={styles.block}>
          <Banner tone="error" title="Couldn't load your details" message={loadError} />
          <Button label="Try again" variant="secondary" size="medium" onPress={onRetry} />
        </View>
      ) : null}
      {form.hasSummary ? <ErrorSummary ref={summaryRef} errors={form.summary(LABELS)} /> : null}
      {form.formError ? (
        <Banner tone="error" title="Couldn't save" message={form.formError} />
      ) : null}
      <TextField
        ref={nameRef}
        label="Name"
        value={text.name}
        onChangeText={(v) => change('name', v)}
        error={form.errors.name}
        editable={!locked}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => form.focus('bodyweight')}
      />
      <TextField
        ref={bodyweightRef}
        label="Bodyweight"
        value={text.bodyweight}
        onChangeText={(v) => change('bodyweight', v)}
        error={form.errors.bodyweight}
        editable={!locked}
        placeholder={unit === 'kg' ? '82.5' : '181.5'}
        keyboardType="decimal-pad"
        right={suffix(unit)}
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => form.focus('height')}
      />
      <TextField
        ref={heightRef}
        label="Height"
        value={text.height}
        onChangeText={(v) => change('height', v)}
        error={form.errors.height}
        editable={!locked}
        placeholder="178"
        keyboardType="decimal-pad"
        right={suffix('cm')}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      {readOnly ? null : (
        <Button
          label={justSaved ? 'Saved' : 'Save'}
          crossfade
          size="form"
          icon={justSaved ? <Checkbox checked size={18} /> : undefined}
          loading={busy}
          disabled={locked || (!dirty && !justSaved)}
          onPress={() => void save()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unit: { paddingRight: 14, fontFamily: fonts.body500 },
});
