import { useSignIn } from '@clerk/expo';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, type TextInput } from 'react-native';

import { AuthMessage, useAuth } from '@/auth/AuthProvider';
import {
  PHONE_EXAMPLE,
  resendPhoneSignInCode,
  resendSecondFactor,
  sendPhoneSignInCode,
  signInWithPassword,
  toAuthMessage,
  toE164,
  verifyPhoneSignIn,
  verifySecondFactor,
  type CodeSent,
  type SignInStep,
} from '@/auth/clerkFlows';
import {
  CodeStep,
  DemoButton,
  ErrorSummary,
  isEmail,
  METHODS,
  OrDivider,
  type Method,
} from '@/components/auth/AuthParts';
import { useFormErrors } from '@/components/auth/useFormErrors';
import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Layout';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import { colors, em, fonts } from '@/theme/tokens';

type Field = 'email' | 'password' | 'phone' | 'code';
const LABELS: Record<Field, string> = {
  email: 'Email',
  password: 'Password',
  phone: 'Phone number',
  code: 'Code',
};

/** The code being asked for: the phone sign-in code, or a second step after it. */
type CodeAsk = { kind: 'phone' | 'second'; sent: CodeSent };

export default function SignIn() {
  const auth = useAuth();
  const { signIn } = useSignIn();
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  const summaryRef = useRef<View>(null);
  const form = useFormErrors<Field>(
    { email: emailRef, password: passwordRef, phone: phoneRef, code: codeRef },
    summaryRef,
  );
  const [method, setMethod] = useState<Method>('Email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [ask, setAsk] = useState<CodeAsk | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'form' | 'demo'>(null);

  /** Runs one step. `true` from the step means the user is now signed in. */
  async function run(kind: 'form' | 'demo', fn: () => Promise<boolean>) {
    setBusy(kind);
    form.setFormError(null);
    setNotice(null);
    try {
      if (await fn()) haptic.success(); // moment 31
    } catch (e) {
      const msg = e instanceof AuthMessage ? e : toAuthMessage(e);
      // A field this screen doesn't have is shown as a form error (useFormErrors.fail).
      form.fail(msg.message, msg.field as Field | undefined);
    } finally {
      setBusy(null);
    }
  }

  /** After a step: signed in, or show the code Clerk asked for. */
  function next(step: SignInStep): boolean {
    if (step.done) return true;
    setCode('');
    setAsk({ kind: 'second', sent: step.code });
    return false;
  }

  function submit() {
    if (method === 'Email') {
      const found: Partial<Record<Field, string>> = {};
      if (!email.trim()) found.email = 'Enter your email.';
      else if (!isEmail(email)) found.email = 'Enter a valid email address.';
      if (!password) found.password = 'Enter your password.';
      if (!form.check(found)) return;
      void run('form', async () => next(await signInWithPassword(signIn, email, password)));
      return;
    }
    const number = toE164(phone);
    if (
      !form.check(
        number ? {} : { phone: `Enter the number with its country code, like ${PHONE_EXAMPLE}.` },
      )
    )
      return;
    void run('form', async () => {
      await sendPhoneSignInCode(signIn, number!);
      setCode('');
      setAsk({ kind: 'phone', sent: { channel: 'phone', to: number } });
      return false;
    });
  }

  function verify() {
    if (!ask) return;
    if (!form.check(code.length === 6 ? {} : { code: 'Enter the 6-digit code.' })) return;
    void run('form', async () => {
      if (ask.kind === 'phone') return next(await verifyPhoneSignIn(signIn, code));
      await verifySecondFactor(signIn, ask.sent.channel, code);
      return true;
    });
  }

  function resend() {
    if (!ask) return;
    void run('form', async () => {
      if (ask.kind === 'phone') await resendPhoneSignInCode(signIn);
      else await resendSecondFactor(signIn, ask.sent.channel);
      setNotice('Check for the newest code; earlier ones no longer work.');
      return false;
    });
  }

  function back() {
    setAsk(null);
    setCode('');
    setNotice(null);
    form.check({});
    void signIn.reset();
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen topPadding={96} bottomInset={40} contentStyle={styles.content}>
        <View style={styles.intro}>
          <View
            style={styles.brand}
            accessible
            accessibilityRole="header"
            accessibilityLabel="Track-Monk"
          >
            <Icon name="logo" size={28} />
            <Text style={styles.brandName}>TRACK-MONK</Text>
          </View>
          <Text variant="hero" style={{ marginTop: 24 }} accessibilityRole="header">
            {'Log the set.\nRead the trend.'}
          </Text>
          <Text variant="body" color={colors.textMuted}>
            Sets, reps and weight, saved on your phone first — then a clear read on how you&apos;re
            progressing.
          </Text>
        </View>

        {ask ? (
          <View style={styles.form}>
            <CodeStep
              ref={codeRef}
              sent={ask.sent}
              code={code}
              onChangeCode={(v) => {
                setCode(v);
                form.clear('code');
              }}
              error={form.errors.code}
              formError={form.formError}
              errorTitle="Couldn't sign in"
              notice={notice}
              submitLabel="Sign in"
              busy={busy === 'form'}
              onSubmit={verify}
              onResend={resend}
              backLabel={ask.kind === 'phone' ? 'Change number' : 'Start over'}
              onBack={back}
            />
          </View>
        ) : (
          <>
            <View style={styles.form}>
              <Segmented
                options={METHODS}
                value={method}
                onChange={(m) => {
                  setMethod(m);
                  form.check({});
                }}
                accessibilityLabel="Sign in with"
                segmentHeight={36}
                stretch
              />
              {form.hasSummary ? (
                <ErrorSummary ref={summaryRef} errors={form.summary(LABELS)} />
              ) : null}
              {form.formError ? (
                <Banner tone="error" title="Couldn't sign in" message={form.formError} />
              ) : null}
              {method === 'Email' ? (
                <>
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
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="username"
                    returnKeyType="next"
                    onSubmitEditing={() => form.focus('password')}
                    blurOnSubmit={false}
                  />
                  <View>
                    <View style={styles.forgot}>
                      <TextButton
                        label="Forgot?"
                        muted
                        onPress={() => router.push('/forgot-password')}
                        accessibilityLabel="Forgot password?"
                      />
                    </View>
                    <TextField
                      ref={passwordRef}
                      label="Password"
                      password
                      value={password}
                      onChangeText={(v) => {
                        setPassword(v);
                        form.clear('password');
                      }}
                      error={form.errors.password}
                      placeholder="••••••••"
                      autoCapitalize="none"
                      autoComplete="current-password"
                      textContentType="password"
                      returnKeyType="go"
                      onSubmitEditing={submit}
                    />
                  </View>
                </>
              ) : (
                <TextField
                  ref={phoneRef}
                  label="Phone number"
                  value={phone}
                  onChangeText={(v) => {
                    setPhone(v);
                    form.clear('phone');
                  }}
                  error={form.errors.phone}
                  hint={{ text: 'Include the country code', met: !!toE164(phone) }}
                  placeholder={PHONE_EXAMPLE}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  returnKeyType="go"
                  onSubmitEditing={submit}
                />
              )}
              <Button
                label={method === 'Email' ? 'Sign in' : 'Text me a code'}
                size="form"
                onPress={submit}
                loading={busy === 'form'}
                disabled={!!busy && busy !== 'form'}
                style={{ marginTop: 6 }}
              />
            </View>

            <OrDivider />
            <DemoButton
              disabled={!!busy}
              onPress={() =>
                void run('demo', async () => {
                  await auth.signInDemo();
                  return true;
                })
              }
            />

            <View style={styles.footer}>
              <Text variant="meta">New here? </Text>
              <TextButton
                label="Create an account"
                size={13}
                onPress={() => router.push('/create-account')}
              />
            </View>
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  intro: { gap: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandName: { fontFamily: fonts.display700, fontSize: 15, letterSpacing: em(0.14, 15) },
  form: { marginTop: 40, gap: 14 },
  forgot: { position: 'absolute', right: 0, top: -4, zIndex: 1 },
  footer: {
    marginTop: 'auto',
    paddingTop: 24,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
