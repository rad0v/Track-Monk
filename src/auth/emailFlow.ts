import type { useUser } from '@clerk/expo';

import { AuthMessage, toAuthMessage } from './clerkFlows';

/**
 * Adding or changing the account's email from Profile. Clerk emails a 6-digit code to
 * the new address; once it is confirmed the address becomes the account's email and the
 * old one is removed, so an account has one email. Works for phone-only accounts too.
 */

export type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>;
export type PendingEmail = Awaited<ReturnType<ClerkUser['createEmailAddress']>>;

/** Starts the change: creates the address (or reuses one that wasn't confirmed) and sends a code. */
export async function sendEmailCode(user: ClerkUser, email: string): Promise<PendingEmail> {
  const wanted = email.trim().toLowerCase();
  const existing = user.emailAddresses.find((e) => e.emailAddress.toLowerCase() === wanted);
  if (existing && existing.id === user.primaryEmailAddressId) {
    throw new AuthMessage('This is already your email.', 'email');
  }
  try {
    const address = existing ?? (await user.createEmailAddress({ email: email.trim() }));
    await address.prepareVerification({ strategy: 'email_code' });
    return address;
  } catch (e) {
    throw toAuthMessage(e, 'email');
  }
}

/** Sends a fresh code for the address being confirmed. */
export async function resendEmailCode(address: PendingEmail): Promise<void> {
  try {
    await address.prepareVerification({ strategy: 'email_code' });
  } catch (e) {
    throw toAuthMessage(e, 'code');
  }
}

/** Confirms the code, makes the address the account's email and removes the old one. */
export async function confirmEmail(
  user: ClerkUser,
  address: PendingEmail,
  code: string,
): Promise<void> {
  const previousId = user.primaryEmailAddressId;
  try {
    const checked = await address.attemptVerification({ code: code.trim() });
    if (checked.verification.status !== 'verified') {
      throw new AuthMessage('That code is incorrect. Check it and try again.', 'code');
    }
    await user.update({ primaryEmailAddressId: address.id });
    if (previousId && previousId !== address.id) {
      // Best effort: if Clerk keeps the old address, it is only a spare one.
      await user.emailAddresses
        .find((e) => e.id === previousId)
        ?.destroy()
        .catch(() => undefined);
    }
    await user.reload();
  } catch (e) {
    throw toAuthMessage(e, 'code');
  }
}
