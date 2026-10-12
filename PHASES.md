# Track-Monk: Implementation Phases

Each phase ends in a working, testable state. Do not start a phase until the user says so.

**Decided order for the remaining phases:** 9 (Demo account) → 6 (Analysis) → 7 (AI insights) → 8 (Profile) → 10 → 11. Phase 9 comes first so the Phase 6 charts can be checked against the seeded data set. Phases 6–9 use Sonnet 5.5 at medium effort.

**Charts (Phase 6):** drawn by hand with react-native-svg and plain views (the first version used react-native-gifted-charts).

**Status:** Phases 0–7, 8 and 9 are built (7 needs the Gemini key and deploy before it works end to end; see `README.md`). Phase 10 (QA and polish) is in progress: the automated checks are done and the device checks are in `QA.md`. Phase 11 (store release) is on hold; for now the app is tested locally and installed from a build you make yourself (README "Install on your phone").

Model and effort per phase: phases 2, 3, and 5 use **Claude Opus 5.5 at high effort** (offline data, auth, sync, and row-level security, where a bug can lose logged sets). All other phases use **Claude Sonnet 5.5 at medium effort**. The Phase 6 fixes use Sonnet 5.5 at medium effort.

## Phase 0: Project setup
- Expo app with TypeScript.
- Expo Router with three tabs: Workout, Analysis, Profile.
- Lint, formatting, and EAS configuration.
- Supabase project, with environment variables kept out of the repo.
- **Done when:** the app runs on a device or simulator and shows the three empty tabs.

## Phase 1: Design system in code
- Color, type, spacing, and motion tokens from `DESIGN.md` (sections 2, 3, 4, 10).
- Montserrat and Poppins fonts loaded.
- Shared components: buttons, chips, set row, exercise card, tab bar, banners (error, warning, success).
- Haptic helpers and a reduced-motion hook.
- **Done when:** a component gallery screen renders every component in both states, and the Reduce Motion setting changes the motion.

## Phase 2: Local data layer
- `expo-sqlite` schema for workouts, exercises, sets, and an outbox table.
- Client-generated UUIDs on every record.
- Repository functions for create, read, update, and delete, with no network calls.
- **Done when:** unit tests pass for logging, editing, and deleting sets, and data survives an app restart.

## Phase 3: Authentication
- Supabase email and password sign-in and sign-up.
- Google native sign-in.
- Session persistence across launches.
- Sign-in and create-account screens from the export, with paste and autofill support.
- "Explore the demo account" entry point.
- **Done when:** a new account can be created, signed out, and signed back in with both methods.

## Phase 4: Workout feature
- Idle screen with the weekly strip, "Start empty workout", and "Repeat last workout".
- Live logging with set rows, the Log set button, and the session timer.
- Add exercise screen with search, muscle-group chips, and multi-select.
- Finish workout screen with the swipe-to-save track and the visible "Save workout" button.
- Past session and exercise history screens.
- Everything works offline, and each saved session shows "Saved on this phone".
- **Done when:** a full workout can be logged, saved, and reviewed with the phone in airplane mode.

## Phase 5: Backend and sync
- Supabase tables, migrations, and row-level security so users see only their own rows.
- Outbox push and pull.
- Manual "Sync now" button and the autosync toggle.
- Unsynced record count and last sync time.
- Sync failures show what failed and keep the records on the device.
- **Done when:** records logged offline sync to Supabase once the device is online, with no duplicates or losses, and a second device sees them.

## Phase 6: Analysis
- Aggregate queries for volume, sessions, estimated 1RM, and weekly volume.
- Two charts with the opening motion from section 10 (moment 18): estimated 1RM line and weekly volume bars. A third chart is not included.
- 4W, 12W, and 6M range selector.
- Recent records and the new-user empty state.
- **Done when:** the charts match hand-calculated values for a seeded data set.

### Phase 6 fixes (done; from the device screenshot in `issues/1.jpeg`)
- **Strength line chart:** the y-axis shows default labels (24, 12, 0, 98 …) instead of the lift's range, the line is clipped at the left edge, and the scale does not match the value shown. Replace the library axis with the computed ticks, and check the line against the data.
- **Summary tiles:** the labels "Volume" and "Sessions" are cut off at the left and the delta text ("vs prior 4 wk") overflows its tile. Tiles need room for their text, and long captions must wrap or shorten.
- **Lift chips:** the last chip (OHP) is clipped at the right edge. Chips must wrap or scroll inside the screen width.
- **Chart header row:** the "Epley, best set per week" caption overlaps the "ESTIMATED 1RM" heading. Put the caption on its own line.
- **Weekly volume:** the x-labels sit tight against the bars. Give them space below the chart.
- **New PR definition (replaces the current rule):** a set is a new PR when it is (a) a weight heavier than any weight ever lifted for that exercise, or (b) more reps than before at the current highest weight for that exercise. Other sets do not count. Affects the PR badge while logging, the finish screen, Analysis tiles and the recent records list.
- **Demo account:** nothing a visitor enters is saved to the database. The demo account's sync is download-only, its local data is cleared each time the app opens, and only the seed script writes to it, so the seeded data stays the same.
- **Done when:** the screenshot checks pass on the device, and the PR rule matches the examples above in unit tests. (Rule tests pass. The layout fixes are built but still need a look on the device.)

## Phase 7: AI insights
- Provider: **Google Gemini API** (chosen over Claude because it has a free tier).
- **Model:** one model for everything, `gemini-3.5-flash-lite`, set on the server (`GEMINI_MODEL` secret) so it can change without an app update. **Future option:** use a stronger model (such as `gemini-3.8-flash`) for full insights and keep the lighter one for highlights; the function currently uses one model for both.
- Edge Function sends only aggregated stats (never raw set rows) to Gemini.
- Two levels:
  - **Highlights:** the top one or two insights shown on the Analysis screen without any extra step.
  - **Full insights:** generated only when the user asks for them ("See full insights"). Shows the complete list (progress, plateau, balance) with the loading pulse from section 10 (moments 19 and 20).
- Insights cached per user, week and range. A repeat request within the same week returns the saved result, and the cache is shared by the two levels (highlights are the first two of the full set).
- Users can ask for fresh full insights **2 times per day** (UTC); the first full set of a week is free, a failed attempt gives the try back. Highlights never count. The demo account cannot refresh.
- API key kept on the server only, stored as a Supabase Edge Function secret.
- **Done when:** highlights appear for a seeded account, full insights generate on request, a repeat request uses the cache, and the key is absent from the app bundle.
- **Model and effort for this phase:** Sonnet 5.5 at medium effort, as set below.

## Phase 8: Profile
- Basic info: name, email, bodyweight (kg), height (cm). Bodyweight and height are stored on the server (`profiles` table, saved directly, needs a connection). Weights are stored in kg; a kg / lb switch changes how every weight is shown and typed (workout logging, history, Analysis, Profile). Height is always cm. The choice is kept on the phone and saved with the profile.
- Email: shown, and added or changed with a 6-digit code sent to the new address (works for accounts created with a phone number). Email is the main way to create an account; phone sign-in stays available but is not the focus.
- Sync block with the autosync toggle.
- Sign-out and account actions.
- **Done when:** edits save, the kg and lb switch changes every screen, and sign-out clears the session.

## Phase 9: Demo account
- Seeded Supabase account with realistic workout history. **Status: seeded.**
- Seed script that can be re-run. The seed is the only writer; the app does not store anything new on the demo account, so the seeded data stays the same.
- **Done when:** "Explore the demo account" opens a populated Analysis screen. (Met.)

## Phase 10: QA and polish
- Offline and sync tests, including interrupted syncs. **Done** (`src/sync/__tests__/interruptions.test.ts`).
- Accessibility at the largest system text size. Code audit **done** (text scaling is capped at 2x, set-row columns scale, every pressable is named, nothing under 10px); on-device check in `QA.md`.
- Checks at 375px width and in landscape. Code audit **done** (no fixed widths; in landscape the logging panel scrolls with the list); on-device check in `QA.md`.
- Reduce Motion checks on every screen. **Done** by audit (`src/motion/__tests__/reducedMotionAudit.test.ts`); on-device check in `QA.md`.
- Motion tuned on a real device against the values in `DESIGN.md` section 10. **Needs a phone** (`QA.md`).
- **Done when:** the checks in `DESIGN.md` section 9 pass on iOS and Android.

## Phase 11: Release (on hold: the app is tested locally first)
- EAS builds for iOS and Android.
- Store listings, screenshots, and privacy details.
- App Store and Google Play submission through EAS Submit.
- **Done when:** both builds are submitted for review.

## Backlog (deferred, to do after the core product)

### Analysis layout changes
- The Analysis section works and has been checked on the device. Layout changes still to do (details to be listed):
  - (to be added)

### Google sign-in: fix the localhost redirect (superseded)
- Replaced by the move to Clerk (2026-10-12): sign-in no longer goes through Supabase Auth, so its redirect settings no longer apply. Google's return address is now set in Clerk (README "Clerk", step 5).
- Still to do: test Google sign-in from Expo Go and from a development build.

