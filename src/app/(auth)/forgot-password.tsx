import { useSignIn } from '@clerk/expo';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, type TextInput } from 'react-native';

import { AuthMessage } from '@/auth/AuthProvider';
import {
  resendResetCode,
  resendSecondFactor,
  resetPassword,
  sendResetCode,
  toAuthMessage,
  verifySecondFactor,
  type CodeSent,
} from '@/auth/clerkFlows';
import { CodeStep, isEmail } from '@/components/auth/AuthParts';
import { useFormErrors } from '@/components/auth/useFormErrors';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { BackLink, Screen } from '@/components/ui/Layout';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import { colors } from '@/theme/tokens';

type Field = 'email' | 'code' | 'password';
const MIN_PASSWORD = 8;

/**
 * Password reset by email code: the code and the new password are both typed into
 * the app, then the user is signed in. A new-device check can follow (second code).
 */
export default function ForgotPassword() {
  const { signIn } = useSignIn();
  const emailRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const summaryRef = useRef<View>(null);
  const form = useFormErrors<Field>(
    { email: emailRef, code: codeRef, password: passwordRef },
    summaryRef,
  );
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  /** null: asking for the email; reset: code and new password; second: a new-device code. */
  const [stage, setStage] = useState<null | { reset: CodeSent } | { second: CodeSent }>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<boolean>) {
    setBusy(true);
    form.setFormError(null);
    setNotice(null);
    try {
      if (await fn()) haptic.success();
    } catch (e) {
      const msg = e instanceof AuthMessage ? e : toAuthMessage(e);
      // A field this screen doesn't have is shown as a form error (useFormErrors.fail).
      form.fail(msg.message, msg.field as Field | undefined);
    } finally {
      setBusy(false);
    }
  }

  function sendCode() {
    if (!form.check(isEmail(email) ? {} : { email: 'Enter the email you signed up with.' })) return;
    void run(async () => {
      await sendResetCode(signIn, email);
      setCode('');
      setStage({ reset: { channel: 'email', to: email.trim() } });
      return false;
    });
  }

  function submit() {
    if (!stage) return;
    const found: Partial<Record<Field, string>> = {};
    if (code.length !== 6) found.code = 'Enter the 6-digit code.';
    if ('reset' in stage && password.length < MIN_PASSWORD)
      found.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (!form.check(found)) return;
    void run(async () => {
      if ('second' in stage) {
        await verifySecondFactor(signIn, stage.second.channel, code);
        return true;
      }
      const step = await resetPassword(signIn, code, password);
      if (step.done) return true;
      setCode('');
      setStage({ second: step.code });
      return false;
    });
  }

  function resend() {
    if (!stage) return;
    void run(async () => {
      if ('reset' in stage) await resendResetCode(signIn);
      else await resendSecondFactor(signIn, stage.second.channel);
      setNotice('Check for the newest code; earlier ones no longer work.');
      return false;
    });
  }

  function back() {
    setStage(null);
    setCode('');
    setPassword('');
    setNotice(null);
    form.check({});
    void signIn.reset();
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen topPadding={44} contentStyle={{ paddingHorizontal: 24, gap: 24 }}>
        <BackLink
          label="Sign in"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
        />
        <View style={{ gap: 8 }}>
          <Text variant="title" accessibilityRole="header">
            Reset password
          </Text>
          {stage ? null : (
            <Text variant="body" color={colors.textMuted}>
              We&apos;ll email you a code. Enter it here with your new password.
            </Text>
          )}
        </View>
        {stage ? (
          <CodeStep
            ref={codeRef}
            sent={'reset' in stage ? stage.reset : stage.second}
            code={code}
            onChangeCode={(v) => {
              setCode(v);
              form.clear('code');
            }}
            error={form.errors.code}
            formError={form.formError}
            errorTitle="Password not changed"
            notice={notice}
            submitLabel={'reset' in stage ? 'Save password and sign in' : 'Sign in'}
            busy={busy}
            onSubmit={submit}
            onResend={resend}
            backLabel="Use a different email"
            onBack={back}
          >
            {'reset' in stage ? (
              <TextField
                ref={passwordRef}
                label="New password"
                password
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  form.clear('password');
                }}
                error={form.errors.password}
                hint={{
                  text: `At least ${MIN_PASSWORD} characters`,
                  met: password.length >= MIN_PASSWORD,
                }}
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                passwordRules={`minlength: ${MIN_PASSWORD};`}
                returnKeyType="go"
                onSubmitEditing={submit}
              />
            ) : null}
          </CodeStep>
        ) : (
          <>
            {form.formError ? (
              <Banner tone="error" title="Couldn't send the code" message={form.formError} />
            ) : null}
            <TextField
              ref={emailRef}
              label="Email"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                form.clear('email');
              }}
              error={form.errors.email}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="username"
              returnKeyType="send"
              onSubmitEditing={sendCode}
            />
            <Button label="Email me a code" size="form" onPress={sendCode} loading={busy} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, backgroundColor: colors.background } });
