import { isClerkAPIResponseError, type useSignIn, type useSignUp } from '@clerk/expo';

/**
 * The email, phone and password-reset flows on top of Clerk's sign-in and sign-up
 * resources (custom flows: docs at clerk.com/docs, "custom flows" for Expo). Every
 * step is a code typed into the app, so no flow depends on a link or a redirect.
 *
 * Each function throws an AuthMessage with plain copy (DESIGN.md section 7) and, when
 * the problem is about one field, the field it belongs to.
 */

export type SignInResource = ReturnType<typeof useSignIn>['signIn'];
export type SignUpResource = ReturnType<typeof useSignUp>['signUp'];

export type AuthField = 'name' | 'email' | 'password' | 'phone' | 'code';

export class AuthMessage extends Error {
  /** Field the message belongs to, so the form can show it next to that field. */
  constructor(
    message: string,
    public field?: AuthField,
  ) {
    super(message);
    this.name = 'AuthMessage';
  }
}

/** Where a one-time code was sent. `to` is Clerk's masked email or number, if known. */
export type CodeSent = { channel: 'email' | 'phone'; to: string | null };

/** The sign-in either finished, or needs a code from the user first. */
export type SignInStep = { done: true } | { done: false; code: CodeSent };

export const PHONE_EXAMPLE = '+91 98765 43210';

/** E.164 number from what the user typed ("+91 98765-43210" → "+919876543210"), or null. */
export function toE164(input: string): string | null {
  const digits = input.trim().replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

// ---------------------------------------------------------------------------
// Errors

/** Turns a Clerk error into copy that says what to do next. */
export function toAuthMessage(error: unknown, field?: AuthField): AuthMessage {
  if (error instanceof AuthMessage) return error;
  const first = isClerkAPIResponseError(error) ? error.errors[0] : undefined;
  const code = first?.code ?? (error as { code?: string } | null)?.code;
  const param = first?.meta?.paramName as string | undefined;
  const status = isClerkAPIResponseError(error) ? error.status : undefined;
  const contact = field === 'phone' ? 'number' : 'email';

  switch (code) {
    case 'form_password_incorrect':
      return new AuthMessage('Email or password is incorrect.', 'password');
    case 'form_identifier_not_found':
      return new AuthMessage(
        `No account uses this ${contact}. Check it, or create an account.`,
        field ?? 'email',
      );
    case 'form_identifier_exists':
      return new AuthMessage(
        `An account with this ${contact} exists. Sign in instead.`,
        param === 'phone_number' ? 'phone' : (field ?? 'email'),
      );
    case 'form_password_pwned':
      return new AuthMessage(
        'This password has appeared in a data breach. Choose a different one.',
        'password',
      );
    case 'form_password_length_too_short':
    case 'form_password_validation_failed':
    case 'form_password_not_strong_enough':
      return new AuthMessage(first?.longMessage ?? 'Choose a stronger password.', 'password');
    case 'form_code_incorrect':
      return new AuthMessage('That code is incorrect. Check it and try again.', 'code');
    case 'verification_expired':
      return new AuthMessage('This code has expired. Send a new one.', 'code');
    case 'verification_failed':
      return new AuthMessage('Too many wrong codes. Send a new one.', 'code');
    case 'form_param_format_invalid':
      if (param === 'phone_number')
        return new AuthMessage(
          `Enter the number with its country code, like ${PHONE_EXAMPLE}.`,
          'phone',
        );
      if (param === 'email_address')
        return new AuthMessage('Enter a valid email address.', 'email');
      break;
    case 'strategy_for_user_invalid':
      return new AuthMessage(
        'This account has no password. Sign in with your phone number instead.',
      );
    case 'session_reverification_required':
      return new AuthMessage('For your security, sign out and sign in again, then try once more.');
    case 'user_locked':
      return new AuthMessage('Too many failed attempts. Try again in an hour.');
    case 'too_many_requests':
      return new AuthMessage('Too many attempts. Wait a minute and try again.');
    case 'network_error':
      return new AuthMessage('No connection. Check your internet and try again.');
  }
  if (status === 429) return new AuthMessage('Too many attempts. Wait a minute and try again.');
  const message = first?.longMessage ?? first?.message ?? (error as Error | null)?.message ?? '';
  if (/network request failed|failed to fetch|network/i.test(message)) {
    return new AuthMessage('No connection. Check your internet and try again.');
  }
  return new AuthMessage(message || 'Something went wrong. Try again.', field);
}

function check(result: { error: unknown }, field?: AuthField) {
  if (result.error) throw toAuthMessage(result.error, field);
}

// ---------------------------------------------------------------------------
// Sign in

/** After the first factor: finish, or ask for the code Clerk wants next. */
async function afterFirstFactor(signIn: SignInResource): Promise<SignInStep> {
  if (signIn.status === 'complete') {
    check(await signIn.finalize());
    return { done: true };
  }
  // A new device (client trust) or two-step verification: a code by email or SMS.
  if (signIn.status === 'needs_client_trust' || signIn.status === 'needs_second_factor') {
    const factors = signIn.supportedSecondFactors;
    const email = factors.find((f) => f.strategy === 'email_code');
    if (email) {
      check(await signIn.mfa.sendEmailCode());
      return { done: false, code: { channel: 'email', to: email.safeIdentifier ?? null } };
    }
    const phone = factors.find((f) => f.strategy === 'phone_code');
    if (phone) {
      check(await signIn.mfa.sendPhoneCode());
      return { done: false, code: { channel: 'phone', to: phone.safeIdentifier ?? null } };
    }
  }
  throw new AuthMessage("This account needs a sign-in step the app doesn't support yet.");
}

export async function signInWithPassword(
  signIn: SignInResource,
  email: string,
  password: string,
): Promise<SignInStep> {
  check(await signIn.password({ emailAddress: email.trim(), password }), 'email');
  return afterFirstFactor(signIn);
}

/** Phone sign-in, step 1: text a code to the number. */
export async function sendPhoneSignInCode(signIn: SignInResource, phone: string) {
  check(await signIn.create({ identifier: phone }), 'phone');
  check(await signIn.phoneCode.sendCode({ phoneNumber: phone }), 'phone');
}

export async function resendPhoneSignInCode(signIn: SignInResource) {
  check(await signIn.phoneCode.sendCode());
}

/** Phone sign-in, step 2. */
export async function verifyPhoneSignIn(signIn: SignInResource, code: string) {
  check(await signIn.phoneCode.verifyCode({ code: code.trim() }), 'code');
  return afterFirstFactor(signIn);
}

/** The second-step code (new device or two-step verification). */
export async function verifySecondFactor(
  signIn: SignInResource,
  channel: CodeSent['channel'],
  code: string,
) {
  const params = { code: code.trim() };
  check(
    channel === 'email'
      ? await signIn.mfa.verifyEmailCode(params)
      : await signIn.mfa.verifyPhoneCode(params),
    'code',
  );
  if (signIn.status !== 'complete') throw new AuthMessage("Couldn't finish signing in. Try again.");
  check(await signIn.finalize());
}

export async function resendSecondFactor(signIn: SignInResource, channel: CodeSent['channel']) {
  check(channel === 'email' ? await signIn.mfa.sendEmailCode() : await signIn.mfa.sendPhoneCode());
}

// ---------------------------------------------------------------------------
// Password reset (email code, then a new password; signs the user in)

export async function sendResetCode(signIn: SignInResource, email: string) {
  check(await signIn.create({ identifier: email.trim() }), 'email');
  check(await signIn.resetPasswordEmailCode.sendCode(), 'email');
}

export async function resendResetCode(signIn: SignInResource) {
  check(await signIn.resetPasswordEmailCode.sendCode());
}

export async function resetPassword(signIn: SignInResource, code: string, password: string) {
  // A retry after a rejected password skips the code that was already accepted.
  if (signIn.status !== 'needs_new_password') {
    check(await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() }), 'code');
  }
  check(await signIn.resetPasswordEmailCode.submitPassword({ password }), 'password');
  return afterFirstFactor(signIn);
}

// ---------------------------------------------------------------------------
// Sign up

export async function startEmailSignUp(
  signUp: SignUpResource,
  { name, email, password }: { name: string; email: string; password: string },
): Promise<CodeSent> {
  check(
    await signUp.password({ emailAddress: email.trim(), password, firstName: name.trim() }),
    'email',
  );
  check(await signUp.verifications.sendEmailCode(), 'email');
  return { channel: 'email', to: email.trim() };
}

export async function startPhoneSignUp(
  signUp: SignUpResource,
  { name, phone }: { name: string; phone: string },
): Promise<CodeSent> {
  check(await signUp.create({ phoneNumber: phone, firstName: name.trim() }), 'phone');
  check(await signUp.verifications.sendPhoneCode(), 'phone');
  return { channel: 'phone', to: phone };
}

export async function resendSignUpCode(signUp: SignUpResource, channel: CodeSent['channel']) {
  check(
    channel === 'email'
      ? await signUp.verifications.sendEmailCode()
      : await signUp.verifications.sendPhoneCode(),
  );
}

const FIELD_NAMES: Record<string, string> = {
  email_address: 'an email address',
  phone_number: 'a phone number',
  password: 'a password',
  first_name: 'a first name',
  last_name: 'a last name',
  username: 'a username',
};

export async function verifySignUp(
  signUp: SignUpResource,
  channel: CodeSent['channel'],
  code: string,
) {
  const params = { code: code.trim() };
  check(
    channel === 'email'
      ? await signUp.verifications.verifyEmailCode(params)
      : await signUp.verifications.verifyPhoneCode(params),
    'code',
  );
  if (signUp.status === 'complete') {
    check(await signUp.finalize());
    return;
  }
  const missing = signUp.missingFields.map((f) => FIELD_NAMES[f] ?? f.replace(/_/g, ' '));
  throw new AuthMessage(
    missing.length > 0
      ? `This sign-up also needs ${missing.join(' and ')}. Create the account with email instead.`
      : "Couldn't finish creating the account. Try again.",
  );
}
