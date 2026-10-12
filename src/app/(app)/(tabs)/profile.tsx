import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Layout';
import { PressableDim } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { DetailsBlock } from '@/features/profile/DetailsBlock';
import { EmailBlock } from '@/features/profile/EmailBlock';
import { SyncBlock } from '@/features/profile/SyncBlock';
import { sameProfile } from '@/profile/profile';
import { useProfile } from '@/profile/useProfile';
import { useSyncState } from '@/sync/SyncProvider';
import { useUnits } from '@/units/useUnits';
import { colors, fonts, radius } from '@/theme/tokens';

/**
 * Profile: name, bodyweight (kg or lb) and height (cm), the account's email, the sync
 * block and account actions. Bodyweight and height live on the server; name and email
 * live in the sign-in service.
 */
export default function Profile() {
  const auth = useAuth();
  const { user, isDemo, signOut } = auth;
  const sync = useSyncState();
  const details = useProfile();
  const { unit, setUnit } = useUnits();
  const name = user?.name ?? 'You';
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const provider = user?.provider ?? 'Email';

  const confirmSignOut = () => {
    const doSignOut = () =>
      void signOut().catch((e: Error) => Alert.alert("Couldn't sign out", e.message));
    if (sync.pending === 0) return doSignOut();
    Alert.alert(
      `${sync.pending} ${sync.pending === 1 ? 'record hasn’t' : 'records haven’t'} synced`,
      'They stay on this phone and sync the next time you sign in to this account. Sync now to send them first.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: doSignOut },
      ],
    );
  };

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <View
          style={styles.avatar}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.initials}>{initials}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name} accessibilityRole="header">
            {name}
          </Text>
          <Text variant="meta">{user?.email ?? user?.phone}</Text>
        </View>
        {isDemo ? (
          <View style={styles.tag}>
            <Text variant="tableHead">Demo</Text>
          </View>
        ) : null}
      </View>

      <DetailsBlock
        name={user?.name ?? ''}
        profile={details.state.status === 'ready' ? details.state.profile : null}
        loadError={details.state.status === 'error' ? details.state.message : null}
        onRetry={() => void details.reload()}
        unit={unit}
        onUnitChange={(u) => void setUnit(u)}
        readOnly={isDemo}
        onSave={async (value) => {
          // Only what changed is sent. Each part is independent, so one can fail alone.
          const nameChanged = value.name !== (user?.name ?? '');
          const current = details.state.status === 'ready' ? details.state.profile : null;
          const profileChanged = !current || !sameProfile(current, value.profile);
          if (nameChanged) await auth.updateName(value.name);
          if (profileChanged) await details.save(value.profile);
        }}
      />

      <EmailBlock
        email={user?.email ?? null}
        readOnly={isDemo}
        onSend={auth.sendEmailCode}
        onResend={auth.resendEmailCode}
        onConfirm={auth.confirmEmail}
      />

      <SyncBlock />

      <View>
        <Text variant="eyebrow" style={{ marginBottom: 8 }} accessibilityRole="header">
          Account
        </Text>
        <View style={styles.row} accessible accessibilityLabel={`Signed in with ${provider}`}>
          <Text style={styles.rowLabel}>Signed in with</Text>
          <Text style={styles.rowLabel} color={colors.textMuted}>
            {provider}
          </Text>
        </View>
        {__DEV__ ? (
          <PressableDim
            onPress={() => router.push('/gallery')}
            style={styles.row}
            accessibilityLabel="Component gallery"
          >
            <Text style={styles.rowLabel}>Component gallery</Text>
            <Icon name="chevronRight" size={16} color={colors.textMuted} />
          </PressableDim>
        ) : null}
        <PressableDim
          onPress={confirmSignOut}
          style={[styles.row, styles.last]}
          accessibilityLabel="Sign out"
        >
          <Text style={[styles.rowLabel, { color: colors.error }]}>Sign out</Text>
        </PressableDim>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fonts.display600, fontSize: 18 },
  name: { fontFamily: fonts.display600, fontSize: 20 },
  tag: {
    minHeight: 24,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.chip,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  last: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 14 },
});
