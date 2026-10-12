import { useSignUp } from '@clerk/expo';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, type TextInput } from 'react-native';

import { AuthMessage } from '@/auth/AuthProvider';
import {
  PHONE_EXAMPLE,
  resendSignUpCode,
  startEmailSignUp,
  startPhoneSignUp,
  toAuthMessage,
  toE164,
  verifySignUp,
  type CodeSent,
} from '@/auth/clerkFlows';
import { CodeStep, ErrorSummary, isEmail, METHODS, type Method } from '@/components/auth/AuthParts';
import { useFormErrors } from '@/components/auth/useFormErrors';
import { Banner } from '@/components/ui/Banner';
import { Button, TextButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Layout';
import { PressableDim } from '@/components/ui/Pressable';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { haptic } from '@/motion/haptics';
import { colors } from '@/theme/tokens';

type Field = 'name' | 'email' | 'password' | 'phone' | 'code';
const LABELS: Record<Field, string> = {
  name: 'Name',
  email: 'Email',
  password: 'Password',
  phone: 'Phone number',
  code: 'Code',
};
const MIN_PASSWORD = 8;

export default function CreateAccount() {
  const { signUp } = useSignUp();
  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  const summaryRef = useRef<View>(null);
  const form = useFormErrors<Field>(
    { name: nameRef, email: emailRef, password: passwordRef, phone: phoneRef, code: codeRef },
    summaryRef,
  );
  const [method, setMethod] = useState<Method>('Email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'form'>(null);

  /** Runs one step. `true` from the step means the account exists and is signed in. */
  async function run(kind: 'form', fn: () => Promise<boolean>) {
    setBusy(kind);
    form.setFormError(null);
    setNotice(null);
    try {
      if (await fn()) haptic.success();
    } catch (e) {
      const msg = e instanceof AuthMessage ? e : toAuthMessage(e);
      form.fail(msg.message, msg.field);
    } finally {
      setBusy(null);
    }
  }

  function submit() {
    const found: Partial<Record<Field, string>> = {};
    if (!name.trim()) found.name = 'Enter your first name.';
    if (method === 'Email') {
      if (!email.trim()) found.email = 'Enter your email.';
      else if (!isEmail(email)) found.email = 'Enter a valid email address.';
      if (password.length < MIN_PASSWORD)
        found.password = `Use at least ${MIN_PASSWORD} characters.`;
      if (!form.check(found)) return;
      void run('form', async () => {
        setSent(await startEmailSignUp(signUp, { name, email, password }));
        setCode('');
        return false;
      });
      return;
    }
    const number = toE164(phone);
    if (!number) found.phone = `Enter the number with its country code, like ${PHONE_EXAMPLE}.`;
    if (!form.check(found)) return;
    void run('form', async () => {
      setSent(await startPhoneSignUp(signUp, { name, phone: number! }));
      setCode('');
      return false;
    });
  }

  function verify() {
    if (!sent) return;
    if (!form.check(code.length === 6 ? {} : { code: 'Enter the 6-digit code.' })) return;
    void run('form', async () => {
      await verifySignUp(signUp, sent.channel, code);
      return true;
    });
  }

  function resend() {
    if (!sent) return;
    void run('form', async () => {
      await resendSignUpCode(signUp, sent.channel);
      setNotice('Check for the newest code; earlier ones no longer work.');
      return false;
    });
  }

  function back() {
    setSent(null);
    setCode('');
    setNotice(null);
    form.check({});
  }

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/sign-in'));

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen topPadding={44} bottomInset={40} contentStyle={styles.content}>
        <PressableDim
          onPress={sent ? back : goBack}
          accessibilityLabel={sent ? 'Back to account details' : 'Back to sign in'}
          style={styles.back}
        >
          <Icon name="chevronLeft" size={20} />
        </PressableDim>
        <View style={styles.intro}>
          <Text variant="title" accessibilityRole="header">
            {sent ? 'Confirm it’s you' : 'Create account'}
          </Text>
          {sent ? null : (
            <Text variant="body" color={colors.textMuted}>
              Your workouts stay on this phone until you&apos;re signed in. After that they sync to
              your account.
            </Text>
          )}
        </View>

        {sent ? (
          <View style={styles.form}>
            <CodeStep
              ref={codeRef}
              sent={sent}
              code={code}
              onChangeCode={(v) => {
                setCode(v);
                form.clear('code');
              }}
              error={form.errors.code}
              formError={form.formError}
              errorTitle="Couldn't create the account"
              notice={notice}
              submitLabel="Create account"
              busy={busy === 'form'}
              onSubmit={verify}
              onResend={resend}
              backLabel={sent.channel === 'email' ? 'Change email' : 'Change number'}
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
                accessibilityLabel="Create the account with"
                segmentHeight={36}
                stretch
              />
              {form.hasSummary ? (
                <ErrorSummary ref={summaryRef} errors={form.summary(LABELS)} />
              ) : null}
              {form.formError ? (
                <Banner tone="error" title="Couldn't create the account" message={form.formError} />
              ) : null}
              <TextField
                ref={nameRef}
                label="Name"
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  form.clear('name');
                }}
                error={form.errors.name}
                placeholder="First name"
                autoComplete="name"
                textContentType="givenName"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => form.focus(method === 'Email' ? 'email' : 'phone')}
              />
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
                    blurOnSubmit={false}
                    onSubmitEditing={() => form.focus('password')}
                  />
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
                    hint={{
                      text: `At least ${MIN_PASSWORD} characters`,
                      met: password.length >= MIN_PASSWORD,
                    }}
                    placeholder="Choose a password"
                    autoCapitalize="none"
                    autoComplete="new-password"
                    textContentType="newPassword"
                    passwordRules={`minlength: ${MIN_PASSWORD};`}
                    returnKeyType="go"
                    onSubmitEditing={submit}
                  />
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
                label={method === 'Email' ? 'Create account' : 'Text me a code'}
                size="form"
                onPress={submit}
                loading={busy === 'form'}
                style={{ marginTop: 6 }}
              />
            </View>

            <View style={styles.footer}>
              <Text variant="meta">Already have an account? </Text>
              <TextButton label="Sign in" size={13} onPress={goBack} />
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
  back: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  intro: { marginTop: 20, gap: 8 },
  form: { marginTop: 32, gap: 14 },
  footer: {
    marginTop: 'auto',
    paddingTop: 24,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
