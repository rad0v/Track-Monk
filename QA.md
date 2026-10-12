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

### Interaction

- [ ] Workout → Finish → "Discard workout" is red. Tap it, then Keep: the red button comes back,
      and still does after opening and closing it a few times. Sign out, Delete set and
      "Delete workout" are red too.
- [ ] Analysis → drag a finger along the Estimated 1RM line: a guide line and dot follow it, and the
      big number and the "x wk ago" text change to that week. Tap a week to pin it, tap again to
      clear it. Scrolling the screen up and down still works.
- [ ] Do the same on the Weekly volume bars: the column highlights and the header shows its
      volume and sessions.
- [ ] Open the demo account: while the data downloads, you see "Loading demo data" (Workout) and
      "Loading your data" (Analysis) with a spinner, then the screens fill in.
- [ ] Workout → Add exercise: the list scrolls all the way down to the last exercise, and the X button
      closes it. Do the same in Finish: its contents scroll.
- [ ] Launch the app cold: the logo and TRACK-MONK wordmark appear, stay for about 1.2 seconds, then
      sign-in (signed out) or Workout (signed in) appears with no blank frame.
- [ ] Workout → Add exercise or Finish: the bottom tab bar slides down out of view. Closing it slides
      the bar back up. On Analysis and Profile the bar stays put and each tab still switches.
- [ ] With Reduce Motion on: the splash and the tab bar fade instead of moving.
- [ ] The Metro log no longer shows the "InteractionManager has been deprecated" warning.
- [ ] Big numbers show in full, with nothing cut off at the bottom: the Estimated 1RM value and its
      "kg", and the record count in Profile → Sync ("0 records").
- [ ] On the volume bars, the highlighted week is exactly the bar under your finger, and all
      bars are evenly spaced. The selected deload week stays hollow with a white outline.

### Account and settings

- [ ] Create an account with email, confirm the code, and sign in again after closing the app.
- [ ] "Explore the demo account" opens a filled Analysis screen.
- [ ] Profile: save a bodyweight and height, change the email with a code, switch kg and lb and
      check Workout, a past session and Analysis all follow it.
- [ ] Insights load on Analysis, and are worded in the unit you chose.

Write down anything that fails, with the screen and what you did, and send it over to be fixed.
