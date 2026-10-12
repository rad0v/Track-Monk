import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Banner } from '@/components/ui/Banner';
import { Checkbox } from '@/components/ui/Checkbox';
import { CrossfadeText } from '@/components/ui/CrossfadeText';
import { Icon } from '@/components/ui/Icon';
import { PressableDim } from '@/components/ui/Pressable';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { ToggleRow } from '@/components/ui/Toggle';
import { formatRelativeDateTime } from '@/lib/format';
import { useMotion } from '@/motion/useMotion';
import { useSyncService, useSyncState } from '@/sync/SyncProvider';
import { colors, duration, fonts, radius } from '@/theme/tokens';

/**
 * Profile sync block (export "Profile and sync", DESIGN section 8): records saved
 * on this phone only, last sync time, the autosync toggle, and Sync now.
 */
export function SyncBlock() {
  const state = useSyncState();
  const service = useSyncService();
  const m = useMotion();
  const [justSynced, setJustSynced] = useState(false);
  const wasRunning = useRef(false);

  // Moment 22: when a run finishes without an error, the check draws.
  useEffect(() => {
    if (wasRunning.current && !state.running && !state.error) {
      setJustSynced(true);
      const t = setTimeout(() => setJustSynced(false), 2000);
      wasRunning.current = false;
      return () => clearTimeout(t);
    }
    wasRunning.current = state.running;
  }, [state.running, state.error]);

  if (state.readOnly) {
    return (
      <View style={{ gap: 12 }}>
        <Text variant="eyebrow" accessibilityRole="header">
          Sync
        </Text>
        <Banner
          tone="info"
          title="Demo account"
          message="Nothing you log here is saved to the demo account or synced. Your changes stay on this phone and are cleared the next time the app opens."
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        Sync
      </Text>
      {state.error ? (
        <Banner
          tone="error"
          title={state.error.title}
          message={state.error.message}
          onDismiss={() => service.dismissError()}
        />
      ) : null}
      {!state.online ? (
        <Animated.View
          entering={m.fadeIn(duration.base)}
          exiting={m.fadeOut(duration.fast)}
          style={styles.offline}
        >
          <Icon name="offline" size={16} color={colors.textMuted} />
          <Text variant="caption">
            Offline. New records stay on this phone until you reconnect.
          </Text>
        </Animated.View>
      ) : null}
      <View style={styles.card}>
        <View style={styles.top}>
          <View
            style={{ gap: 4, flex: 1 }}
            accessible
            accessibilityLabel={`${state.pending} ${state.pending === 1 ? 'record' : 'records'} saved on this phone only`}
          >
            <Text variant="caption">Saved on this phone only</Text>
            <View style={styles.countRow}>
              <CrossfadeText tabular style={styles.count}>
                {state.pending}
              </CrossfadeText>
              <Text style={styles.countWord}> {state.pending === 1 ? 'record' : 'records'}</Text>
            </View>
          </View>
          <View
            style={{ alignItems: 'flex-end' }}
            accessible
            accessibilityLabel={`Last synced ${state.lastSyncedAt ? formatRelativeDateTime(state.lastSyncedAt) : 'never'}`}
          >
            <Text variant="caption">Last synced</Text>
            <Text style={{ fontSize: 12 }}>
              {state.lastSyncedAt ? formatRelativeDateTime(state.lastSyncedAt) : 'Never'}
            </Text>
          </View>
        </View>
        <View style={styles.toggle}>
          <ToggleRow
            label="Autosync"
            description="Push changes whenever you're online"
            value={state.autosync}
            onChange={(v) => void service.setAutosync(v)}
          />
        </View>
        <View style={styles.bottom}>
          <PressableDim
            onPress={() => void service.sync('manual')}
            disabled={state.running}
            accessibilityLabel="Sync now"
            accessibilityState={{ busy: state.running }}
            accessibilityHint={`Sends ${state.pending} records and downloads changes from your other devices`}
            style={styles.syncBtn}
          >
            {state.running ? (
              <Animated.View key="running" entering={m.fadeIn(duration.fast)} style={styles.btnRow}>
                <Spinner color={colors.background} />
                <Text style={styles.btnLabel}>Syncing…</Text>
              </Animated.View>
            ) : justSynced ? (
              <Animated.View key="done" entering={m.fadeIn(duration.fast)} style={styles.btnRow}>
                <Checkbox checked size={18} />
                <Text style={styles.btnLabel}>Synced</Text>
              </Animated.View>
            ) : (
              <Animated.View key="idle" entering={m.fadeIn(duration.fast)} style={styles.btnRow}>
                <Icon name="sync" size={16} color={colors.background} />
                <Text style={styles.btnLabel}>Sync now</Text>
              </Animated.View>
            )}
          </PressableDim>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  top: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  countRow: { flexDirection: 'row', alignItems: 'baseline' },
  // Explicit line height, so the digits are not cut off at the bottom on Android.
  count: { fontFamily: fonts.display600, fontSize: 32, lineHeight: 41, letterSpacing: -0.64 },
  countWord: { fontFamily: fonts.display500, fontSize: 14, color: colors.textMuted },
  toggle: { paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  bottom: { padding: 16, paddingTop: 12 },
  syncBtn: {
    minHeight: 48,
    borderRadius: radius.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnLabel: { fontFamily: fonts.body600, fontSize: 14, color: colors.background },
});
