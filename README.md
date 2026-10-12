# Track-Monk

Gym workout tracker: React Native + Expo (SDK 57), Expo Router, offline-first SQLite, Clerk for
sign-in, Supabase for data.
Product context: `CLAUDE.md`. Design: `DESIGN.md`. Build order: `PHASES.md` (phases 0–9 done; 10 in
progress, device checks in `QA.md`).

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in the values (see "Supabase" and "Clerk" below)
npx expo start               # scan the QR code with Expo Go, or press a / i
```

Everything used so far ships in Expo Go (SQLite, Reanimated, Gesture Handler, haptics, NetInfo,
secure store, web browser auth). A development build (`eas build --profile development`) is only
needed once a library outside Expo Go is added.

Without the keys in `.env.local` the app opens a "Connect Supabase and Clerk" screen instead of
crashing.

## Checks

```bash
npm run check        # typecheck + lint + format check + all tests
npm run test:unit    # data layer, sync, analysis, demo data, screen rendering
npm run test:server  # the Supabase migrations on PGlite: row-level security, last-write-wins
```

The server tests run the real files in `supabase/migrations` on PGlite (Postgres in WASM), so
row-level security and last-write-wins are verified without Docker. They are a separate Jest run
(`*.server.test.ts`) because PGlite needs Node's `--experimental-vm-modules` flag, which breaks
React Native packages in the other tests. Jest runs in UTC so week boundaries are exact.

## Supabase

1. Create a project at supabase.com. Copy **Project URL** and the **publishable key**
   (Project Settings → API) into `.env.local`. Never put the secret/service-role key in the app.
2. Apply the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
3. Authentication → Sign In / Providers → **Add provider** → **Clerk**, with the Clerk domain
   (`flowing-oarfish-7983.clerk.accounts.dev` for the development instance). Supabase then
   accepts Clerk session tokens, and row-level security uses the token's `sub`, the Clerk user
   ID (`public.requesting_user_id()`). Supabase Auth itself is not used.

## Clerk

Clerk handles sign-in: email and password, phone number (SMS code), and the demo account. Google
sign-in was removed. Every step is a code typed into the app (email confirmation, phone sign-in,
password reset), so no flow depends on an email link or a redirect coming back to the app.

1. Link the project and pull the keys (writes `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` and
   `CLERK_SECRET_KEY` to `.env.local`; the secret key is only read by `npm run seed:demo`):
   ```bash
   npm install -g clerk
   clerk auth login
   clerk link --app app_3KafenO88CCERTpyEOGy8tZiCqd
   clerk env pull
   ```
2. Clerk Dashboard → **Integrations → Supabase**: activate. This adds `"role": "authenticated"`
   to session tokens, which Supabase needs. (Already set on the development instance.)
3. **User & authentication**:
   - Email: on, with a password and email code verification. Not required for sign-up, so
     phone-only accounts work.
   - Phone: on for sign-up and sign-in (SMS code). Not required for sign-up, and not used as a
     second factor (a required second factor makes Clerk reject users the seed creates).
   - Password: not required (phone accounts have none); minimum length 8 to match the app.
   - Password → **Client trust** (device trust): off, otherwise a sign-in on a new phone asks
     for an email code, which the demo account can never receive.
4. **SSO connections → Google**: off. The app no longer offers Google sign-in.

Development instances send SMS to real numbers with limits; Clerk's test numbers
(`+15555550100` to `+15555550199`) always accept the code `424242`.

### Moving to Clerk

The `20261012120000_clerk_auth` migration turns every `user_id` into the Clerk user ID (text).
Rows written while Supabase Auth was in use keep their old IDs and are no longer visible to anyone.
They were test data; to remove them, run this in the SQL editor:

```sql
-- user_id values from Supabase Auth are uuids; Clerk IDs start with "user_".
delete from public.sets where user_id not like 'user\_%';
delete from public.workout_exercises where user_id not like 'user\_%';
delete from public.workouts where user_id not like 'user\_%';
delete from public.exercises where user_id is not null and user_id not like 'user\_%';
delete from public.insights where user_id not like 'user\_%';
delete from public.insight_usage where user_id not like 'user\_%';
```

The old accounts in Supabase → Authentication → Users can be deleted too. Deleting a user in Clerk
does not delete their rows in Supabase.

### AI insights (Gemini)

The Analysis screen has an Insights card. **Highlights** (one or two insights) load by themselves; **full insights** (three to five) are made only when the user taps "See full insights". Both are saved per user, week and range, so repeat views never call the model again, and a user can ask for fresh full insights **twice a day** (it resets at midnight UTC; the first set each week is free).

Only an aggregated summary is sent (totals, weekly volume, the main lifts and the muscle-group balance), never individual sets. The Gemini key lives only on the server, as a Supabase secret.

1. Create a key at <https://aistudio.google.com/apikey> (the free tier is enough).
2. Store it as a secret, and apply the new migration and deploy the function:

   ```bash
   npx supabase secrets set GEMINI_API_KEY=your-key
   npx supabase db push
   npx supabase functions deploy insights
   ```

3. Optional: change the model without an app update with `npx supabase secrets set GEMINI_MODEL=<model>`. The default is `gemini-3.5-flash-lite`. If full insights need to be stronger later, `gemini-3.8-flash` is the next option on Google's list; check <https://ai.google.dev/gemini-api/docs/models> for current names, since Google retires models regularly.

To try it locally (`npx supabase start` needs Docker): put `GEMINI_API_KEY=...` in `supabase/functions/.env` (git-ignored) and run `npx supabase functions serve insights`.

The free tier has daily request limits that apply to the whole project, not each user, and Google may use free-tier prompts to improve its products. If the project is busy the app shows "Insights are busy right now" and the saved insights stay available.

### Demo account

"Explore the demo account" signs in with `EXPO_PUBLIC_DEMO_EMAIL` / `EXPO_PUBLIC_DEMO_PASSWORD`.
Seed 12 weeks of realistic training (about 45 workouts, 640 sets, a deload in week 9):

```bash
npm run seed:demo -- --dry-run   # show what would be written
npm run seed:demo                # write it
```

The script creates the demo user in Clerk if it doesn't exist (email verified, named Arjun
Kapoor, password from `.env.local`), opens a short-lived Clerk session for it, and writes through
row-level security like the app does. It needs `CLERK_SECRET_KEY` but no Supabase secret key. It is
safe to re-run: rows have stable ids, so a re-run moves the history forward to the current week,
and anything else in the account (workouts people logged while exploring) is cleared. Re-run it
before a demo.

In the app the demo account is download-only: whatever a visitor logs stays on their phone, is never uploaded, and is cleared the next time the app opens, so the seeded data stays the same for everyone. (Insights for the demo account are saved on the server like any other account's, but visitors can't ask for fresh ones.)

### Local Supabase (optional)

`npx supabase start` (needs Docker) runs the stack locally with the same migrations; point
`.env.local` at the printed API URL and publishable key.

## How data flows

- Every write goes to the account's own SQLite file on the phone first (`trackmonk-<user-id>.db`),
  with a client UUID, and is queued in an `outbox` table **in the same transaction**. Signing out
  keeps the file, so unsynced sets are never lost; signing back in resumes syncing them.
- Sync (`src/sync/engine.ts`) pushes outbox rows parent-first, then pulls changes by
  `server_updated_at`. The server keeps the newest `updated_at` (last-write-wins) and stamps each
  write. Deletes are tombstones. Re-sending after an interrupted sync never creates duplicates.
- Bodyweight and height (kg and cm) are not part of the offline outbox: Profile reads and writes the `profiles` row directly (`src/profile/`), so saving needs a connection. Name and email live in Clerk; changing the email sends a code to the new address first.
- Weights are always stored and synced in kilograms. The kg / lb switch (Profile → Details) only changes how weights are shown and typed: workout logging, history, Analysis and Profile all follow it, and volume reads in tonnes (kg) or thousands of pounds (lb). The choice is kept in the account's database on the phone, so it works offline, and is also saved to the `profiles` row so a new phone starts with it. AI insights follow the unit too: the app sends it with the request, the server function converts the numbers and words the insights in that unit, and each unit has its own saved set per week.
- Profile → Sync shows unsynced records, last sync time, the autosync toggle and **Sync now**.
  Failures say what failed and leave the records on the phone.

## Layout

```
src/app/            routes (Expo Router): (auth) sign-in flow, (app) signed-in area, (tabs)
src/components/ui/  design-system components (DESIGN.md §6)
src/theme/          color, type, spacing and motion tokens (DESIGN.md §2–4, §10)
src/motion/         haptics and the Reduce Motion hook
src/db/             SQLite schema, migrations, repositories, outbox
src/sync/           sync engine, Supabase remote, sync service/provider
src/auth/           Clerk sign-in (email/password, phone, demo, reset) and its flows
supabase/           config and migrations (schema, RLS, catalog seed)
```

The component gallery (Profile → Component gallery, development builds only) shows every shared
component in each state and reflects the system Reduce Motion setting live.

## Patched dependency

`patches/expo-router+57.0.25.patch` (applied by `patch-package` after every `npm install`) removes
Expo Router's use of React Native's deprecated `InteractionManager`, which logged
"InteractionManager has been deprecated" on every screen change. It only held other deferred
tasks back during a screen slide, so the transition is unchanged. After changing Expo Router's
version, check whether the patch still applies (`npx patch-package`) and whether it is still
needed. After the patch is first applied, restart Metro with `npx expo start --clear`.

## Install on your phone (no store)

The app isn't being published yet. To test it as a real installed app instead of in Expo Go,
build an APK and install it yourself.

**Android, with an Expo account (works from Windows):**

1. One-time setup: `npx eas-cli@latest login`, then `npx eas-cli@latest init` to link the project.
2. Give the cloud build the app's public settings. These are bundled into the app, so use only the
   `EXPO_PUBLIC_*` values from `.env.local`, never `CLERK_SECRET_KEY` or any Supabase secret key:
   ```bash
   npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value <url> --visibility plaintext
   # repeat for EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
   # EXPO_PUBLIC_DEMO_EMAIL and EXPO_PUBLIC_DEMO_PASSWORD
   ```
3. Build: `npm run build:android` (the `preview` profile makes an installable `.apk`). When it
   finishes, EAS prints a link and a QR code. Open the link on the phone, download the APK, and
   allow "install from this source" when Android asks.
4. `npm run build:android:dev` makes a development build instead: it installs the same way and
   then loads your code from `npx expo start`, like Expo Go but with the app's own name and icon.

**Android, built on your own computer:** `npx expo run:android` with a phone connected by USB (USB
debugging on) needs Android Studio and its SDK installed.

**iPhone:** installing outside the App Store needs a paid Apple Developer account (an ad hoc
build with the phone's ID registered), so Expo Go is the practical way to test on iOS for now.

Run the checks in `QA.md` on the installed build.

## Releases

Not in use yet. `eas.json` also has a `production` profile and `app.json` has the store
identifiers (`app.trackmonk`) for when the app is published (Phase 11).
