# TODO

## One-word actions

Fleet rule: actions are one word where possible. The Title Case pass is done, but three two-word actions were left as they are: "Reset All" (plain "Reset" would read as scoped to the open group, like each group's own Reset), "Add Color", and the photosensitivity warning's "I Understand". Decide whether any should shorten.

## Onboarding follow-ups

The first-run guide is built (see CLAUDE.md, "How-to-play guide"). It was kept to five cards, so these items from the original wish list are not in it: Audio Reactive and its mic prompt, randomize and undo (per-group Randomize, the forward tweak, back through look history), the two-finger long press (stop and snap), throwing, and Edge Guard. Add a card only if one of these turns out to need teaching; a new card alone is not a reason to bump `GUIDE_VERSION`.

## Expo SDK 58 follow-ups (2026-10-18)

- **Check it on a device.** Verify, an iOS prebuild and the web build pass, and a settings slider drags on web, but nothing ran on hardware: launch (SDK 58's scene life cycle), the canvas gestures (pan, pinch, rotate, long press, the two-finger family, particle drag and gather, all on gesture-handler 3's deprecated `Gesture.*` builders), tilt, shake, audio reactive (on `react-native-audio-api` 1.0 since 2026-11-06, a new major) and the Edge Guard toggle. The canvas didn't repaint in Claude's hidden browser pane on SDK 57 either, so canvas motion on web wasn't checked by eye.
- **React Native 0.88 strict types.** `@infinitetoken/tsconfig` 0.6 resolves React Native 0.88's legacy types, and React Native drops them after 0.88. Under the strict types (type-check with `customConditions: ["react-native"]` only) this app's own code has one error, the canvas View's ref (`canvasRef`, from `src/hooks/useCanvasPinch.ts`, attached in `src/app/index.tsx`), plus 7 in package source it type-checks (`@rific/auto-paper` 3, `@tastic/hud` 2, `@tastic/core` 1, `@rific/updater` 1). Fix those packages first, then drop the deferral.
- **gesture-handler 3's hook API.** `Gesture.Pan()` and the other builders are deprecated in favor of `usePanGesture` and friends. They still work in 3.3; move when a later version removes them, and update `src/__mocks__/react-native-gesture-handler.ts`'s builder double at the same time.

## Rotation on a device (2026-11-05)

The interface now rotates with the device (see CLAUDE.md, "Rotates with the device"). Layout was checked in every orientation on the iPad and iPhone simulators, but the simulator has no DeviceMotion, so tilt was only unit-tested. On an iPad and an iPhone, check that tilt rolls the swirl downhill in portrait, both landscapes and (iPad) upside down, with the rotation lock off and with it on in a non-portrait orientation; that holding a phone upright, and tipping it just past vertical, keeps the swirl centered across (the 2026-11-15 `edgeDip` fix, CLAUDE.md "Tilt held upright"); that a launch straight into landscape tilts the right way before the first turn (the `interfaceOrientationFromHold` stand-in); and that a quick 180 degree flip on iPad (portrait straight to upside down) still updates it: expo-screen-orientation's docs say its change listener doesn't fire for that turn. Also try Split View, Slide Over and a small Stage Manager window on iPad, which weren't tried at all.

## Android performance (2026-12-16)

Mirror lines and beads are fixed (CLAUDE.md, "Android performance fix"): on Jay's LG Stylo 6 the flower look went from 2 to 4 fps to 31, beads from 1 to 3 fps to 25. Still open:

- **The default look: fix 2 is in progress, and switched off (2026-12-29)** for the first Play release, since its memory isn't settled: `PATTERN_MASKS` in `Spiral.tsx` is `false`, so the default look still runs at 25 fps on the Stylo. It's JavaScript only, so it can follow as an OTA update: set it back to `Platform.OS === 'android'`. `hooks/usePatternMask.ts`, `constants/patternMask.ts`, `PatternLayer`'s `mask` prop and `PatternMaskSource` in `Spiral.tsx` (Android only): once the pattern's shape has held still 300 ms, it's drawn once as an alpha-only image on the React Native JS thread and drawn each frame turned and tinted. Measured on the Stylo: the default look at rest went from 25 fps (UI 68 ms) to 60 fps (UI 5.5 ms). A frozen frame differs from the path in 0.37% of pixels, along stroke edges.
  - Where the build runs: on the UI thread it froze the screen 140 ms (centered) to 300 ms (near a corner) each time a drag came to rest. A worklet runtime of its own (`createWorkletRuntime`) aborted the app as soon as Skia made a surface there (a Java exception from that thread, message unreadable). So it's on the JS thread, idle while Swirlio animates, which now stalls 150 to 510 ms per build instead (React work waits, animation doesn't).
  - **Open: memory.** At rest after corner drags the app sat at about 335 MB PSS against 202 MB with masks off (native heap 132 MB vs 42, graphics 90 MB vs 51), steady across rounds. Skia 2.14's `surface.getCanvas()` keeps its own reference to the surface (for Graphite readback) and has no dispose, so `surface.dispose()` frees nothing and each build's raster surface (28 MB centered, 66 MB at a corner) waits for a JS garbage collection. A build that skips `surface.dispose()` (so the surface's wrapper reports its size to Hermes, which then collects sooner) settled at about 297 MB (native heap 91 MB) under the same drags; not applied yet. Other ideas: reuse one surface, draw in tiles, or report it upstream.
  - **Also done today:** the fold shader reflects across the wedge edges instead of `atan`/`cos`/`sin` per pixel (`KaleidoscopeFold.tsx`), which was costing the GE8320 about 25 ms a frame. Stylo, with the mask: spiral look (2 lines) 43 fps, beads 42 fps, flower and star 30 fps. A frozen flower against the old per-wedge copies: 0.28% of pixels differ.
  - **Still to do:** settle the memory, then check the looks (mask plus fold on the dashed spiral, a crop and a hole, a corner origin, iOS and web unchanged), tests for `patternMask.ts`, `npm run verify`, the CLAUDE.md "Android performance fix" section and this entry, and cleanup (`.expo/perf-harness/`, scratch).
  - **Drags are unchanged:** dragging the default spiral still draws the path every frame, 100 to 130 ms a frame on the Stylo with or without masks (each move rebuilds the path). A scaled mask can't stand in, because the stroke width doesn't scale with the radius.
- **Not checked by hand:** gestures and settings changes on the fold (a drag, a twist through the line counts, the gap slider, Petals on Flower), only seeded looks were.

## Code review (2026-12-24)

From the 2026-12-24 review of all eleven released apps. The review read the working tree, uncommitted pattern-mask work included. Everything here was found by reading the code, and none of it was reproduced on a device or a simulator. "Reported" marks an item from a reviewer pass that wasn't re-read line by line. `tsc`, ESLint and Jest pass locally (42 suites, 735 tests passed and 22 skipped, the one `describe.skip` that CLAUDE.md records). The Android performance work is in "Android performance (2026-12-16)" above and isn't repeated here.

### Bugs, worst first

- **Rotation could stay frozen (medium).** Fixed 2026-12-29, not released (1.1.2 still has it): a slow release or a two-finger hold sets the rotation speed to 0 and starts the snap in the same call, and `useSwirlRotation.ts`'s rate effect then cancelled that spring. The pattern stopped short of its angle, and `baseRotationPaused` stayed set, so no later speed turned it until another drag or reset. The effect no longer cancels anything. Seen on web before the fix and gone after it; tests in `src/__tests__/hooks/useSwirlRotation.test.tsx`. Not checked on a device.
- **A speed slider dragged during Pause started the motion (low).** Fixed 2026-12-29, not released (1.1.2 still has it): the slider's live write (`src/hooks/useSpeedRateWriters.ts`) set the clock's rate whatever `frozen` said, and the effective speed stayed 0, so no effect set it back. Rotation, mirror rotation, zoom and both color cycles now ignore their sliders while paused, and Play starts them at the new speed; Friction still writes, since Pause leaves its clock running. Checked on web with rotation and zoom, and in "while paused" in `swirlScreen.gesture.test.tsx`. Not checked on a device.
- **The splash could hang if the icon font failed (medium, rare).** Fixed 2026-12-27, not released: `src/app/_layout.tsx` opens the gate when the font fails too, as HowBig does. `@rific/splash-gate` 0.3.0's 2 second `ceilingMs` (2026-12-27) covers anything else that never opens its gate.
- **Drag physics take an unclamped time step after a pause (low).** `deltaSeconds` in `src/hooks/useDragPointPhysics.ts:332-357`.
- **Invisible walls at 0 mirror lines (low, reported).** `dragCopyIndex` in `src/hooks/useEpicenter.ts:409,459,508`.
- **Shake and tilt listeners aren't removed on an early cleanup (low, reported).**

### Copies of shared code

- **Audio gating.** `src/hooks/useMechanicalSounds.ts:20` gates audio by hand, where `@rific/feedback-press` has `useGatedAudioPool`.
- **`clamp`.** Defined in two files here. `@tastic/core` exports one, and `@rific/core` doesn't.
- **Jest mocks.** The reanimated, gesture-handler, expo-router and worklets mocks are written per app (seven to nine variants of each across the fleet). They belong in `@infinitetoken/jest-config`.
- **Metro config.** The `cacheVersion` block in the untracked `metro.config.js` is the copy nine apps carry. It belongs in an `@infinitetoken/metro-config`.
- **Skia web loader.** `src/hooks/loadSkiaWeb.web.ts` calls `LoadSkiaWeb()` bare, while hud's passes `locateFile`. A private copy, not a confirmed bug.

### Drift from the fleet, and config

- **Deploy workflow.** `deploy.yml` comes in two variants across the seven apps that have one, runs the tests twice per deploy, and runs on Node 22 while Vercel builds on a newer Node (there is no `engines` field or `.nvmrc`). One reusable workflow would cover all seven.
- **ESLint plugin placement.** `eslint-plugin-package-json` sits under dependencies (reported).
- **`.gitignore`.** One of eleven variants across the fleet. It is a fingerprint input, so align it only alongside a native build.
- **Gradle memory guard.** `eas.json:26` runs `:app:bundleRelease --max-workers=2` with no `--init-script ../gradle/eas.init.gradle`, and there is no `gradle/` folder. AtlasTastic, DuelTastic, HexFleet and PuckTastic have the guard.
- **Lint rules.** The feedback-press rule is off here. See the decision below.
- **`react-test-renderer`.** Still a dependency here (reported).

### Decided by Jay (2026-12-27)

- **Feedback-press lint rule: on for every app, through `@infinitetoken/eslint-config`.** It is on in AtlasTastic and Lumber only today.
