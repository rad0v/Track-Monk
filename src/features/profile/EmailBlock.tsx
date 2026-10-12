import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { AuthMessage, toAuthMessage } from '@/auth/clerkFlows';
import { CodeStep, isEmail } from '@/components/auth/AuthParts';
import { useFormErrors } from '@/components/auth/useFormErrors';
import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import { colors, fonts, radius } from '@/theme/tokens';

type Field = 'email' | 'code';

type Props = {
  /** The account's email, or null for an account created with a phone number. */
  email: string | null;
  /** The demo account can't be changed. */
  readOnly?: boolean;
  /** Sends a 6-digit code to the new address. */
  onSend: (email: string) => Promise<void>;
  onResend: () => Promise<void>;
  /** Confirms the code; the address then becomes the account's email. */
  onConfirm: (code: string) => Promise<void>;
};

/**
 * Profile "Email": shows the account's email and lets the user add or change it. The
 * new address is confirmed with a code sent to it before it replaces the old one.
 */
export function EmailBlock({ email, readOnly, onSend, onResend, onConfirm }: Props) {
  const emailRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  const summaryRef = useRef<View>(null);
  const form = useFormErrors<Field>({ email: emailRef, code: codeRef }, summaryRef);
  const [step, setStep] = useState<'view' | 'enter' | 'code'>('view');
  const [draft, setDraft] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    form.setFormError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof AuthMessage ? e : toAuthMessage(e);
      form.fail(msg.message, msg.field === 'email' || msg.field === 'code' ? msg.field : undefined);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    if (!form.check(isEmail(draft) ? {} : { email: 'Enter a valid email address.' })) return;
    void run(async () => {
      await onSend(draft.trim());
      setCode('');
      setStep('code');
    });
  }

  function confirm() {
    if (!form.check(code.length === 6 ? {} : { code: 'Enter the 6-digit code.' })) return;
    void run(async () => {
      await onConfirm(code);
      haptic.success();
      setStep('view');
      setDone(true);
    });
  }

  function cancel() {
    setStep('view');
    setDraft('');
    setCode('');
    setNotice(null);
    form.check({});
  }

  return (
    <View style={styles.block}>
      <Text variant="eyebrow" accessibilityRole="header">
        Email
      </Text>
      {done && step === 'view' ? (
        <Banner
          tone="success"
          title="Email updated"
          message="Use it to sign in from now on."
          onDismiss={() => setDone(false)}
        />
      ) : null}

      {step === 'view' ? (
        <View style={styles.row}>
          <View
            style={{ flex: 1, gap: 2 }}
            accessible
            accessibilityLabel={`Email ${email ?? 'not added'}`}
          >
            <Text style={styles.value} numberOfLines={1}>
              {email ?? 'No email yet'}
            </Text>
            <Text variant="caption">
              {email ? 'Used to sign in' : 'Add one to sign in with email and password'}
            </Text>
          </View>
          {readOnly ? null : (
            <TextButton
              label={email ? 'Change' : 'Add email'}
              size={13}
              onPress={() => {
                setDone(false);
                setDraft('');
                setStep('enter');
              }}
            />
          )}
        </View>
      ) : null}

      {step === 'enter' ? (
        <View style={styles.block}>
          {form.formError ? (
            <Banner tone="error" title="Couldn't send the code" message={form.formError} />
          ) : null}
          <TextField
            ref={emailRef}
            label={email ? 'New email' : 'Email'}
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              form.clear('email');
            }}
            error={form.errors.email}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={send}
            autoFocus
          />
          <Button label="Send code" size="form" loading={busy} onPress={send} />
          <View style={styles.cancel}>
            <TextButton label="Cancel" size={13} muted disabled={busy} onPress={cancel} />
          </View>
        </View>
      ) : null}

      {step === 'code' ? (
        <CodeStep
          ref={codeRef}
          sent={{ channel: 'email', to: draft.trim() }}
          code={code}
          onChangeCode={(v) => {
            setCode(v);
            form.clear('code');
          }}
          error={form.errors.code}
          formError={form.formError}
          errorTitle="Couldn't confirm the email"
          notice={notice}
          submitLabel="Confirm email"
          busy={busy}
          onSubmit={confirm}
          onResend={() =>
            void run(async () => {
              await onResend();
              setNotice('Check for the newest code; earlier ones no longer work.');
            })
          }
          backLabel="Use a different email"
          onBack={() => {
            setStep('enter');
            setCode('');
            setNotice(null);
            form.check({});
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  row: {
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  value: { fontFamily: fonts.body500, fontSize: 15 },
  cancel: { alignItems: 'center' },
});
