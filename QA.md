# QA checklist (Phase 10)

What the automated checks already cover, and what only a phone can show. Run through the phone
list on a build you installed yourself (see README "Install on your phone"), once on a small
phone (375px wide) and once on a larger one if you can.

## Already checked by `npm run check`

- **Sync:** nothing logged on the phone is lost or duplicated when a sync fails part-way, when the
  connection drops after the server accepted a batch, when a download stops mid-way, or on a
  patchy connection (`src/sync/__tests__/engine.test.ts`, `interruptions.test.ts`,
  `serverSchema.server.test.ts`).
- **Reduce Motion:** every file that uses an animation directly reads the setting, and a new one
  can't be added without being reviewed (`src/motion/__tests__/reducedMotionAudit.test.ts`).
- **Accessibility:** every pressable has an accessible name, and no text is under 10px
  (`src/components/__tests__/accessibilityAudit.test.ts`).
- **Units, profile, insights, screens:** conversion, validation, storage and rendering in kg and lb.

## On the phone

### Offline and sync

- [ ] Turn on airplane mode, log a workout with several sets, finish it. Profile → Sync shows the
      records waiting. Turn airplane mode off, tap Sync now: the count drops to 0.
- [ ] Log sets, then force-close the app mid-workout and reopen it: the workout and every set are
      still there.
- [ ] Start a sync and switch airplane mode on halfway: you see a clear error, the records are
      still counted, and the next sync finishes them.
- [ ] Sign in on a second phone (or after reinstalling): your workouts download once, with no
      duplicates.
- [ ] Sign out with unsynced records: the warning shows the number, and the records are still
      there after you sign back in.

### Text size, small screens, landscape

Check Workout (idle and logging), Add exercise, Finish, a past session, an exercise's history,
Analysis, Profile and sign-in.

- [ ] Set the system text size to the largest. Nothing is cut off, no button text is clipped, and
      the set row (set, weight, reps, check) is still usable.
- [ ] On a 375px-wide phone, nothing scrolls sideways and no control is hidden.
- [ ] Rotate to landscape. In the logging screen the "Log next set" panel scrolls with the list
      instead of covering it.
- [ ] Every button is easy to hit with a thumb; none needs a second try.

### Screen readers

- [ ] With TalkBack (Android) or VoiceOver (iOS) on, every button is announced with a name, a set
      row reads as "Set 2, 80 kg by 8 reps, …", and the charts read out their values.

### Motion

- [ ] Turn on Reduce Motion in the system settings: screens fade instead of sliding, the charts
      appear without drawing, spinners stay still.
- [ ] With motion on, compare the feel of the main moments with `DESIGN.md` section 10 and note
      anything that feels slow or abrupt.

### Account and settings

- [ ] Create an account with email, confirm the code, and sign in again after closing the app.
- [ ] "Explore the demo account" opens a filled Analysis screen.
- [ ] Profile: save a bodyweight and height, change the email with a code, switch kg and lb and
      check Workout, a past session and Analysis all follow it.
- [ ] Insights load on Analysis, and are worded in the unit you chose.

Write down anything that fails, with the screen and what you did, and send it over to be fixed.
