# Track-Monk: UI/UX Design Guidelines

Source of truth: the design export in `design-context/` (`Track-Monk.html` and `Track-Monk.pdf`). The app's UI should match these screens. Where this document and the export disagree, the export wins, and this document should be updated.

The app is a native mobile store app (React Native + Expo), designed on a 390 × 844 phone screen.

## 1. Design direction

- **Dark, monochrome, and quiet.** The interface is pure black with white text and grey secondary text. One muted sage accent is used sparingly for progress and success. Most information is still shown by numbers, lines, and labels, not by color.
- **Data first.** Sets, reps, weights, and trends are the most prominent elements on every screen. Decoration is absent.
- **Plain, direct copy.** Headlines are short statements ("Log the set.", "Read the trend."). Labels say what things are. Buttons name the action ("Log set 3 · 80 kg · 7", "Save workout").
- **Calm feedback.** Status is shown in text ("Saved on this phone only", "Synced") rather than in colored badges.

## 2. Color tokens

| Token | Hex | Use |
|---|---|---|
| `background` | `#000000` | Screen background |
| `surface` | `#161618` | Cards, input fields, the tab bar, grouped rows |
| `border` | `#212124` | Dividers, card outlines, the top border of bars |
| `text-primary` | `#ffffff` | Headings, values, primary text, primary buttons |
| `text-muted` | `#818181` | Secondary text, labels, captions, empty-state hints, icons |
| `text-disabled` | `#999999` | Disabled states and placeholder hints (used sparingly) |
| `canvas` | `#faf9f5` | Outside the phone frame in the design export only. Not used in the app. |
| `accent` | `#8fc4a8` | Muted sage. Progress, success, selected and on states. Contrast on `background` is about 10:1. |
| `accent-surface` | `#132219` | Background for success messages |
| `accent-border` | `#25473a` | Border for success messages |
| `error` | `#ff8a80` | Error text and icons: form errors, sync failures. Contrast on `background` is about 9:1. |
| `error-surface` | `#2a1215` | Background for error banners and inline error boxes |
| `error-border` | `#5c2b2e` | Border for error banners and inline error boxes |
| `warning` | `#ffd479` | Warning text and icons: unsaved changes, sync paused, a record that will be discarded |
| `warning-surface` | `#2a2412` | Background for warning messages |
| `warning-border` | `#5a4a22` | Border for warning messages |

Rules:
- Primary buttons are white (`#ffffff`) with black text. Secondary buttons are `surface` with white text and a `border` outline.
- The accent is used only for: the autosync toggle when on, a completed exercise count ("3/3"), a success check (saved, synced, PR earned), and the Analysis change arrows when a value improved. Charts keep their monochrome style.
- Errors and warnings always pair color with an icon or a word ("Sync failed", "Not saved"). Color alone never carries the meaning.
- Error and warning styles appear only on the error or warning message itself, not on whole screens or cards.
- Light mode is not part of this version. The tokens above are for the dark theme only.
- Contrast check: `text-muted` (`#818181`) on `surface` (`#161618`) is about 4.7:1, which passes WCAG AA for normal text but only just. Do not use `text-muted` for text smaller than 12px, and do not place it on anything darker than `surface`.

## 3. Typography

Two families, as in the export:

- **Montserrat** for headings and display text. Weight 600. Letter spacing `-0.02em`.
- **Poppins** for body text, labels, numbers in tables, and UI controls. Weights 400, 500, and 600.

Type scale (sizes taken from the export):

| Role | Family | Size | Weight | Notes |
|---|---|---|---|---|
| Hero headline | Montserrat | 30px / line-height 1.15 | 600 | Onboarding and sign-in, e.g. "Log the set." |
| Screen title | Montserrat | 28px | 600 | "Workout", "Analysis", "Profile" |
| Section title | Montserrat | 20–22px | 600 | Section headers within a screen |
| Card value | Poppins | 22–24px | 600 | Key numbers such as volume or 1RM |
| Body | Poppins | 14–15px / line-height 1.55 | 400 | Descriptions and insight text |
| Control text | Poppins | 14–15px | 600 | Buttons and tab labels |
| Caption and meta | Poppins | 11–13px | 400–500 | Dates, durations, "Last done …" |
| Eyebrow label | Poppins | 10–11px, uppercase | 600 | Letter spacing `0.08em`. Used for "SUNDAY · 11 OCT" and table headers. |

Rules:
- Line length should stay within the phone width with 20px side margins. Do not write long paragraphs.
- Numbers in tables and set rows use tabular figures so columns line up.
- Use the export's sizes as the starting point. Avoid adding new sizes unless a screen needs one.

## 4. Spacing, layout, and shape

- **Screen padding:** 20px on the sides. The top padding under the status bar is 52px on the main screens.
- **Stacking:** 8px, 12px, 16px, and 24px steps. Use the smallest step that separates the items clearly.
- **Corner radius:** 4px for small chips and tags, 6–8px for inputs and buttons, and 8px for cards. Keep one radius per component type.
- **Dividers:** thin 1px `border` lines separate list rows and sections. Use them instead of boxes around every item.
- **Grids:** three-column grids for the Analysis range selector and the weekly strip. Set rows use a fixed column grid so reps and weight stay aligned while typing.
- **Control heights:** 36px for compact controls and chips, 56–64px for primary actions. Set-entry inputs and the Log set button are large enough to tap mid-workout. A 36px control keeps a hit area of at least 44pt on iOS and 48dp on Android, so the visible size can stay small.
- **Safe areas:** the tab bar and the bottom action button sit above the home indicator and gesture area. Headers stay below the status bar. Scrolling content is never hidden behind the tab bar or a bottom button.
- **Tab bar:** three tabs (Workout, Analysis, Profile) at the bottom of the screen, on a `surface` background.

## 5. Navigation and screens

Three main tabs, as in the export: **Workout**, **Analysis**, and **Profile**. The tab bar stays visible on the main screens and hides during a focused flow such as adding an exercise.

Screens in the export (use these as the reference for each one):

| Screen | Export title | Purpose |
|---|---|---|
| Sign in | "Sign in" | Email and password, or phone number with a texted code (Email / Phone switch), "Explore the demo account", create-account link |
| Create account | "Create account" | Name, then email and password (min. 8 characters) or a phone number; a 6-digit code confirms either. "Your workouts stay on this phone until you're signed in" |
| Workout, idle | "Workout — idle" | Weekly strip, "Start empty workout", "Repeat [last workout]", recent sessions list |
| Workout, logging | "Workout — logging" | Live session with timer, exercise cards, set rows, "+ Add set", "Log set" button, "+ Add exercise" |
| Add exercise | "Add exercise" | Search, muscle-group filter chips (All, Chest, Back, Legs, Shoulders, Arms), recent and A–Z lists, multi-select, "Add N exercises" |
| Finish workout | "Finish workout" | Summary of duration, volume, sets, PRs, exercise breakdown, "Save workout" and "Discard workout" |
| Past session | "Past session" | Read-only summary of a saved workout, with a "Synced" status |
| Exercise history | "Exercise history" | Past sets for one exercise |
| Analysis | "Analysis" | Range selector (4W, 12W, 6M), volume and sessions stats, estimated 1RM chart, weekly volume chart, AI insights, recent records |
| Analysis, new user | "Analysis — new user" | Empty-state version with guidance on what appears after a few sessions |
| Profile and sync | "Profile and sync" | Basic info (name, bodyweight in kg, height in cm, email with add or change by code), sync status, autosync toggle, sync now, account actions. A kg / lb switch (moment 28) changes every weight in the app; height is always in cm. Volume on the Analysis charts is tonnes in kg and thousands of pounds ("klb") in lb |

## 6. Components

**Set row** (the most-used component):
- Columns: set number, previous performance, weight (kg), reps, and a completion control.
- The previous performance is shown in `text-muted` so the user can match or beat it.
- Weight and reps inputs use large numeric keypads and clear on focus.
- "+ Add set" appears under the last set.

**Exercise card:**
- Header with exercise number, name, equipment and last time ("Barbell · Last time 80 × 8"), and a progress count (for example "0/3").
- Set rows follow the header. Cards are separated by dividers, not heavy boxes.

**Primary action button:**
- Full width, white background, black text, 56px tall.
- Label states the exact action ("Log set 3 · 80 kg · 7", "Save workout").
- Exception: "Save workout" is confirmed by a swipe track, not a tap (section 10, moment 14). The label and the swipe track are shown together.
- The swipe track sits at least 20px in from each screen edge, so it does not clash with the iOS back gesture.
- Swipe is the only visible way to save. It is not the only way: screen readers get a custom action named "Save workout" on the swipe control that saves directly. There is no separate text button, so the Save screen has one save control.

**Secondary button:** `surface` background, white text, `border` outline.

**Text button:** white text, used for "See all", "Forgot?", and "Explore the demo account".

**Chips and filters:** 36px tall, `surface` background, 8px radius. The active chip is white with black text.

**PR badge:** text-based. A small uppercase "PR" label next to the record. Do not use color for it.

**Sync status:** a text line with the count and time ("3 records", "Last synced Today, 07:12"). Autosync is a labeled toggle row with a one-line description.

**Insight card:** a numbered label (01 PROGRESS, 02 PLATEAU, 03 BALANCE). This works here because the insights are a short ordered list. Each insight is a short paragraph in body text, with a "Run deeper analysis" text button at the end.

**Chart:** monochrome lines and bars. The current period uses white, past periods use `text-muted`, and labels sit on the axes ("12 wk ago", "Deload · wk 9", "Now 5.9 t"). Grid lines use `border`. Meaning never depends on color alone: past periods are also shown with a lighter, dashed line or a lighter bar outline, and every value is readable as a label or in a text summary. The accent is not used for chart series.

**Empty state:** a short line of guidance and one action. For example: "Your workouts stay on this phone until you're signed in."

## 7. Copy and tone

- Sentence case for body copy and button labels. Uppercase is used only for eyebrow labels and table headers.
- Verbs first, in the active voice. "Save workout", "Discard workout", "Sync now", "Start empty workout".
- Say where the data is. Use the export's phrasing: "Saved on this phone only", "Syncs to your account when you're online".
- Errors say what happened and what to do next. They do not apologize.
- Insights are plain and specific: name the lift, the number, and the next step. No hype.
- Use the same name for an action throughout. If a button says "Save workout", the confirmation says "Workout saved".

## 8. Offline and sync states

These states must be visible in the UI, because logging works offline:

- A saved session shows "Saved on this phone" until it syncs.
- The Profile sync block shows the number of unsynced records, the last sync time, and the autosync toggle.
- "Sync now" is always available. With autosync on, sync runs whenever the device is online.
- Sync failures show what failed and keep the records on the device.

## 9. Accessibility and quality floor

- Minimum touch target: 44 × 44px. Set-row controls and chips meet this, and smaller visual elements keep a larger tappable area.
- Text remains readable at larger system font sizes. Test the set row with the largest accessibility text size.
- Every icon-only button has an accessibility label.
- Focus and selection states are visible without color alone: use an outline or weight change in addition to color.
- The export's smallest text (10px eyebrow labels) is at the lower limit. Do not go smaller than 10px, and keep important information at 12px or larger.
- Respect the system Reduce Motion setting (see section 10.4).
- Touch targets are at least 44pt on iOS and 48dp on Android. A visible control smaller than that gets an expanded hit area (`hitSlop`).
- Press feedback changes color or opacity, never size or layout. Buttons dim on press (section 10.1).
- Forms: every field has a visible label (not placeholder only). Errors appear next to the field. If a submit has several errors, focus moves to a summary at the top that links to each field.
- Sign-in and create-account accept paste and password-manager autofill. The password field has a show/hide control with an accessible label.
- Every swipe or drag action has a non-gesture alternative: the screen-reader action on the "Save workout" swipe control (section 6).
- Test each main screen at 375px wide (small phone) and in landscape, as well as at the 390px design width, with the largest system text size and with Reduce Motion on.

## 10. Motion

Motion uses React Native Reanimated for animation and gestures, and `expo-haptics` for haptic feedback. Motion responds to user actions and shows what changed. Nothing animates decoratively on load or on every card. The one load-time exception is the chart opening (moment 18), because the chart presents data.

The values below are starting points chosen for the app's needs. Tune them on a device before release.

### 10.1 Timing and easing tokens

Transitions use the same values on iOS and Android. Platform-default navigation animations are not used, so every screen moves the same way on both platforms.

| Token | Value | Use |
|---|---|---|
| `duration.instant` | 100ms | Press feedback, focus outlines, checkmark fills |
| `duration.fast` | 160ms | Crossfades, chip and toggle changes, tab bar hide |
| `duration.base` | 250ms | Screen transitions, card expand, banners |
| `duration.slow` | 400ms | Morphs (patterns A and B), the save success sequence |
| `duration.chart` | 600ms | First chart draw |
| `duration.pulse` | 1200ms | One loop of the loading pulse |
| `ease.standard` | bezier(0.2, 0, 0, 1) | Most movement |
| `ease.enter` | bezier(0, 0, 0.2, 1) | Things arriving on screen |
| `ease.exit` | bezier(0.4, 0, 1, 1) | Things leaving the screen |
| `ease.inOut` | bezier(0.45, 0, 0.55, 1) | The looping pulse and spinner |
| `spring.morph` | damping 24, stiffness 220, mass 1 | Morphs, sheets, drag release. Settles with a slight overshoot. |
| `spring.snap` | damping 30, stiffness 400, mass 1 | Checkmarks, set completion, press release. No overshoot. |

Other values:
- **Stagger:** 40ms between items in a list, capped at 200ms in total.
- **Press feedback:** buttons and tappable rows dim to 85% opacity on press (`instant`), then return to full opacity (`fast`). Size and position do not change.
- **One main motion per moment:** each user action has one primary motion. Other elements in the same view change by fade only. This keeps each screen calm.
- **Travel distance:** arrivals move 8px (controls and rows) or 12px (insight text). Screen transitions move 16px and fade.

### 10.2 Haptics

Haptics are on both platforms and follow the device's own haptic setting. The app has no separate haptics toggle unless one is asked for.

| Haptic | Used for |
|---|---|
| Light impact | Primary button press, "Explore the demo account", starting a session |
| Medium impact | Log set. Also the swipe-to-save threshold (moment 14). |
| Selection tick | Chip change, multi-select toggle, autosync toggle, units switch, range switch, card expand |
| Success notification | PR earned, workout saved, sync complete, sign-in complete |
| Warning notification | Discard confirmed, sync failed, form submit error |

### 10.3 Motion moments

Each moment uses the timing tokens above. The "Pattern" column refers to the reference patterns in section 10.5.

**Workout**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 1 | Start session | Screen moves in from the right 16px and fades in | `base`, `enter` | Light |
| 2 | Log set | Completed row fills, then the check draws in | `instant` fill, `snap` check | Medium |
| 3 | Add set | The new row slides up 8px and fades in | `fast`, `enter` | None |
| 4 | Progress count ("0/3") | The number crossfades | `fast`, `standard` | None |
| 5 | PR earned | The PR badge scales from 0.9 to 1 and fades in | `fast`, `snap` | Success |
| 6 | Set-row focus | A focus outline fades in on the active field | `instant`, `standard` | None |
| 7 | Session timer | No animation. Digits update in place. | None | None |
| 8 | Exercise card expand or collapse | Height animates and content fades (pattern A) | `base`, `morph` | Selection |

**Add exercise**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 9 | Open and close add exercise | Opens as a morph from the "+ Add exercise" control (pattern A). Closing reverses the morph. | Open: `slow`, `morph`. Close: `base`, `exit` | None. Closing is with the X button only: a swipe-to-dismiss would take the list's scroll. |
| 10 | Muscle-group chip switch | Active chip fades to white, and its label fades to black | `fast`, `standard` | Selection |
| 11 | Multi-select | Check fills on select, and the "Add N exercises" label crossfades | `instant`, `snap`; label `fast` | Selection |
| 12 | Tab bar hide and show | Slides down out of view when the flow opens, and slides back up when it closes | Hide: `fast`, `exit`. Show: `base`, `enter` | None |

**Finish and past sessions**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 13 | Finish workout summary | Opens as a morph from the Finish button (pattern A). Summary items stagger in. | `slow`, `morph`; stagger 40ms | None |
| 14 | Save workout, swipe to confirm (pattern C) | The knob follows the finger 1:1. A fill follows it across the track. Past 80% of the track: controls fade (`fast`), a glow spreads (`slow`), the check draws (`slow`, `snap`), and "Workout saved" crossfades (`fast`). Released short of 80%: the knob returns with `morph`. Non-gesture alternative: the screen-reader action and the visible text button in section 6. | As described | Medium at the threshold. Success when saved. None on return. |
| 15 | Discard workout (pattern B) | The text button is replaced by a confirmation sheet, and back on Keep. It is not animated: a morph and fade here left the button invisible on Android after Keep. The button text is red. | None | Light on open. Warning on confirm. |
| 16 | Open a past session or exercise history | Screen transition, as in moment 1 | `base`, `standard` | None |

**Analysis**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 17 | Range switch (4W, 12W, 6M) | Charts redraw from the current values to the new ones | `base`, `standard` | Selection |
| 18 | Chart opening, first load | Lines draw left to right. Bars grow from the baseline, with a 30ms stagger capped at 300ms. Axis labels fade in after the draw. | Draw: `chart`, `standard`. Labels: `fast` | None |
| 19 | Insight generating (pattern D) | A pulse loops on an orb (scale 0.96 to 1.04). When the insight arrives, its paragraphs rise 12px and fade in, 80ms apart. | Pulse: `pulse`, `inOut`. Reveal: `slow`, `enter`. | Light on reveal |
| 20 | "Run deeper analysis" | The button label crossfades to the pulse state, then the reveal runs as in moment 19 | `fast`; then as 19 | Light on press |
| 21 | New user becomes active | Empty guidance fades out. The first content fades in and grows from 0.98. | `base`, `enter` | None |

**Sync and profile**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 22 | Sync now | The label crossfades to a spinner (linear rotation, 800ms per turn). On completion, a check draws. | `fast`; check `slow`, `snap` | Success on done. Warning on failure. |
| 23 | Unsynced record count changes | The number crossfades | `fast` | None |
| 24 | Autosync toggle | Thumb slides and the track fades | `fast`, `standard` | Selection |
| 25 | Sync failure banner | Slides down 8px and fades in. Dismisses by fading out. | In: `base`, `enter`. Out: `fast`, `exit` | Warning |
| 26 | Offline indicator | Fades in and out | In: `base`. Out: `fast` | None |
| 27 | Profile saved | The button label crossfades to "Saved", with a check that draws | `fast`; check `snap` | Success |
| 28 | Units switch (kg, lb) | The segment highlight slides to the new option | `fast`, `standard` | Selection |

**Sign-in and account**

| # | Moment | Motion | Timing | Haptic |
|---|---|---|---|---|
| 29 | Validation errors | The field border and error text fade in. The error line moves 8px. | `fast`, `enter` | Warning on failed submit |
| 31 | Sign-in success | The sign-in screen crossfades into the Workout tab | `base`, `standard` | Success |
| 32 | "Explore the demo account" | Press dim (section 10.1), then the transition from moment 31 | `instant`, then `base` | Light |
| 33 | Email / Phone switch (sign in, create account) | The segment highlight slides to the new option, as in moment 28; the fields swap without motion | `fast`, `standard` | Selection |
| 34 | Code step (phone sign-in, sign-up, new-device check, password reset) | The code form fades in and moves up 8px in place of the first form | `fast`, `enter` | None; Success when it signs the user in (moment 31) |
| 35 | Chart inspection (Estimated 1RM line, weekly volume bars) | Dragging a finger along the chart, or tapping a week, selects it: a dashed guide line and a filled dot on the line, or a highlighted column on the bars. The value shown above the chart switches to that week (value, how long ago, the change from the week before, sessions) with no animation. Tapping the selected week again clears it. Changing lift, range or unit clears it. | Instant (no motion) | Selection on each newly selected week |
| 36 | Loading note ("Loading your data", "Loading demo data") | A card with a turning spinner fades in while the account's history downloads for the first time, and fades out when it is done. It replaces the empty state, so empty is never mistaken for "no data". With Reduce Motion the spinner stays still. | In: `base`. Out: `fast`. Spinner: 800ms linear | None |
| 37 | Startup splash | The logo fades in, then the wordmark rises 8px after 120ms. It stays for a fixed 1.2 seconds and until the app is ready, then fades out and the sign-in or Workout screen is shown. With Reduce Motion only the fades remain. | In: `base`. Wordmark: `base`, `enter`. Out: `fast` | None |

### 10.4 Reduced motion

When the system Reduce Motion setting is on:
- Springs, morphs, staggers, the pulse, slides, and the chart draw are replaced by a `fast` opacity fade.
- The chart appears in its final state without drawing.
- Haptics are unchanged, because they are not visual motion.

### 10.5 Reference patterns

These four patterns come from `motions-reference.txt`, taken as direction only. The values above implement them.

- **A. Pill-to-card morph** (circle-menu shot). A control grows into a floating card, its items stagger in, and closing reverses the path back to the control. Used for moments 8, 9, and 13.
- **B. Button-to-sheet morph** (family-button shot). A button becomes a confirmation sheet, and Cancel shrinks it back. Used for moment 15 and any delete action added later.
- **C. Drag-to-confirm** (cred-swipe shot). A drag fills behind the handle, passing the threshold completes the action, and a success check draws in. Used for moment 14, and it is the confirmed way to save a workout.
- **D. Pulse and reveal** (monogram shot). A pulse shows that work is running, then the answer rises into view. Used for moments 19 and 20.

Future motions can be added to this section. Add each one to the moment tables with the same columns.

## 11. Open items to confirm

Decided:

1. **Accent color.** Added: muted sage `#8fc4a8`, used under the rules in section 2. The primary button stays white. Change the accent in the token table if a different tone is wanted.
2. **Error colors.** Added a set of error and warning colors (section 2). The export's error values are kept for errors. Warning and success tokens were added alongside them.
3. **Light mode.** Not in this version. Planned for later. The tokens are dark-theme only for now.
4. **Eyebrow labels.** Kept. An eyebrow label is a short, all-caps line of small text placed above a heading or value. In the export it is the date line above the Workout title ("SUNDAY · 11 OCT") and the column headers in tables and set rows. It sets context without competing with the heading.

## 12. Design review

Checked against the `ui-ux-pro-max` mobile checklist (touch targets, safe areas, pressed states, reduced motion, forms, accessibility) and the `frontend-design` skill (a deliberate direction, not generic defaults).

- **Changed after review:** the swipe-to-save action now has a non-gesture alternative. Press feedback uses opacity instead of scale. Touch targets meet 44pt (iOS) and 48dp (Android). Charts do not rely on color alone. Safe areas and form error handling are specified.
- **Kept from the export:** the 14–15px body size, which is below the 16px base the checklist suggests. The export's sizes take priority over the generic rule.
- **Not adopted:** the `ui-ux-pro-max` design-system output (orange and green, a landing-page pattern). It targets websites, and it conflicts with the export's monochrome direction.

Design phase: complete, pending no further open items.
