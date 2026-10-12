import { useAuth as useClerkAuth, useSignIn, useUser } from '@clerk/expo';
import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';

import { setSupabaseTokenGetter } from '@/lib/supabase';
import { splitName } from '@/profile/profile';

import { AuthMessage, toAuthMessage } from './clerkFlows';
import { confirmEmail, resendEmailCode, sendEmailCode, type PendingEmail } from './emailFlow';

export { AuthMessage } from './clerkFlows';

export const DEMO_EMAIL = process.env.EXPO_PUBLIC_DEMO_EMAIL ?? 'demo@trackmonk.app';
const DEMO_PASSWORD = process.env.EXPO_PUBLIC_DEMO_PASSWORD ?? '';

/** What the screens show about the signed-in person. */
export type AuthUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  provider: 'Email' | 'Phone';
};

type AuthContextValue = {
  /** Clerk user ID, or null when signed out. Owns the local database and server rows. */
  userId: string | null;
  /** Profile details; can arrive a moment after userId. */
  user: AuthUser | null;
  initializing: boolean;
  isDemo: boolean;
  signInDemo(): Promise<void>;
  signOut(): Promise<void>;
  /** Saves the account's name (first word is the first name, the rest the last name). */
  updateName(name: string): Promise<void>;
  /** Email change, step 1: sends a code to the new address. */
  sendEmailCode(email: string): Promise<void>;
  resendEmailCode(): Promise<void>;
  /** Email change, step 2: the code makes the address the account's email. */
  confirmEmail(code: string): Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Sign-in state from Clerk, plus the demo account and sign-out. The email and phone
 * forms use the flows in clerkFlows.ts directly. Must be rendered inside ClerkProvider.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { isLoaded, userId, getToken, signOut } = useClerkAuth();
  const { user: clerkUser } = useUser();
  const { signIn } = useSignIn();
  /** The address whose code the user is entering. */
  const pendingEmail = useRef<PendingEmail | null>(null);

  // Every Supabase request carries the current Clerk session token. Set during render
  // so it is in place before any child (sync, insights) makes its first request.
  setSupabaseTokenGetter(() => getToken());

  const user = useMemo<AuthUser | null>(() => {
    if (!clerkUser) return null;
    const email = clerkUser.primaryEmailAddress?.emailAddress ?? null;
    const phone = clerkUser.primaryPhoneNumber?.phoneNumber ?? null;
    return {
      id: clerkUser.id,
      name: clerkUser.fullName || clerkUser.firstName || email?.split('@')[0] || phone || 'You',
      email,
      phone,
      provider: email ? 'Email' : 'Phone',
    };
    // The Clerk user object is updated in place after an edit, so watch what we show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    clerkUser,
    clerkUser?.fullName,
    clerkUser?.primaryEmailAddress?.emailAddress,
    clerkUser?.primaryPhoneNumber?.phoneNumber,
  ]);

  const value = useMemo<AuthContextValue>(
    () => ({
      userId: userId ?? null,
      user,
      initializing: !isLoaded,
      isDemo: user?.email?.toLowerCase() === DEMO_EMAIL.toLowerCase(),

      async signInDemo() {
        if (!DEMO_PASSWORD) {
          throw new AuthMessage("The demo account isn't set up on this build yet.");
        }
        const { error } = await signIn.password({
          emailAddress: DEMO_EMAIL,
          password: DEMO_PASSWORD,
        });
        if (error || signIn.status !== 'complete') {
          if (__DEV__ && signIn.status === 'needs_client_trust') {
            console.warn(
              '[auth] The demo sign-in asked for a new-device code. Turn off Clerk → ' +
                'User & authentication → Password → "Client trust" (device trust).',
            );
          }
          throw new AuthMessage("The demo account isn't available right now. Try again later.");
        }
        const done = await signIn.finalize();
        if (done.error) throw toAuthMessage(done.error);
      },

      async signOut() {
        // Local data stays in this account's database file; nothing unsynced is lost.
        try {
          await signOut();
        } catch (e) {
          throw toAuthMessage(e);
        }
      },

      async updateName(name) {
        if (!clerkUser) throw new AuthMessage('Sign in again to change your name.');
        try {
          await clerkUser.update(splitName(name));
        } catch (e) {
          throw toAuthMessage(e);
        }
      },

      async sendEmailCode(email) {
        if (!clerkUser) throw new AuthMessage('Sign in again to change your email.');
        pendingEmail.current = await sendEmailCode(clerkUser, email);
      },

      async resendEmailCode() {
        if (!pendingEmail.current) throw new AuthMessage('Enter your email again to get a code.');
        await resendEmailCode(pendingEmail.current);
      },

      async confirmEmail(code) {
        if (!clerkUser || !pendingEmail.current) {
          throw new AuthMessage('Enter your email again to get a code.', 'email');
        }
        await confirmEmail(clerkUser, pendingEmail.current, code);
        pendingEmail.current = null;
      },
    }),
    [userId, user, isLoaded, signIn, signOut, clerkUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
