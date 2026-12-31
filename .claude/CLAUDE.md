# CLAUDE.md

This file provides guidance to Claude Code when working in this repository.

# Swirlio

An interactive kaleidoscope toy driven by touch, tilt, and gravity physics (Expo/React Native, Skia-rendered). Part of the `@rific`/InfiniteToken app ecosystem - depends on `@rific/auto-paper`, `@rific/drawer`, `@rific/feedback-press`, `@rific/splash-gate`, `@rific/updater`, `@tastic/edge-guard`, `@tastic/sprites`.

**Expo has changed.** Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code - don't rely on general Expo knowledge, this app is on SDK 58 specifically.

## Commands

```bash
npm run lint          # expo lint .
npm run fix            # expo lint . --fix
npm test               # Jest (45 suites, 772 tests: 750 run, 22 skipped)
npm run test:watch     # Jest --watchAll
npm run typecheck      # tsc
npm run verify         # lint + test + typecheck
npm run doctor         # expo install --fix && expo-doctor
npm start              # Expo dev server
npm run client          # Expo dev server (dev client build)
npm run build:web       # expo export -p web
```

Always run `npm run lint` before finishing any task. This is an app (`"private": true`, no publish scripts) - `verify` doesn't include a build step.

`build:development`/`build:preview`/`build:production`/`build:web`, and `update` (which `update:development`/`update:preview`/`update:production` all delegate to via `npm run update -- --branch ...`), are each gated behind `verify` by prefixing `npm run verify && ` directly onto the script's own definition - e.g. `"build:development": "npm run verify && expo prebuild --clean && eas build --profile development --local"`. Not redundant with CI: `npm-ci.yml` only runs after a push, and EAS builds/OTA updates aren't triggered through a GitHub Action at all (unlike npm packages' tag-triggered `publish.yml`) - this local gate is the *only* checkpoint that exists for this app, not a second layer behind one that already runs earlier.

An earlier pass implemented this via a separate `npm` `pre<script>` hook per target (`"prebuild:development": "npm run verify"` sitting before `"build:development"`, mirroring how npm library packages gate `npm version` behind `preversion`) and was deliberately reverted. The hook mechanism exists to intercept *builtin* npm commands you don't control the invocation of - `npm version` isn't a script you write, so `preversion` is the only way to gate it. `build:development` and `update` are scripts we author ourselves; there's no builtin invocation to intercept, so wrapping them in a same-named hook is pure indirection (3 build targets + `update` = 4 extra hook scripts doing nothing a direct `&&` prefix doesn't already do). Inline chaining is the correct form here - reserve the `pre<script>`/`post<script>` mechanism for actual npm lifecycle commands.

**iOS 27 / Xcode 27:** SDK 58 builds with Xcode 27 as-is (see "Expo SDK 58" at the end of this file). `pod install` from a non-UTF-8 shell fails with a Unicode normalization error: set `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

## Tooling

Onboarded onto the shared `@infinitetoken` config packages (`eslint-config`, `jest-config`, `tsconfig`) - previously hand-rolled its own `eslint-config-expo`-based config, `jest-expo`-preset-direct config, and `expo/tsconfig.base`-extending tsconfig.

`npx expo install --fix` + `npm update` were run as part of this pass (not just the config swap) - confirmed clean afterward: `npx expo install --check` reports up to date, `npm outdated` shows `Current === Wanted` for every dependency (remaining `Latest` values are all major bumps outside declared ranges, a deliberate-upgrade decision, not routine maintenance).

- `eslint.config.cjs` - `@infinitetoken/eslint-config/expo`, no local override
- `tsconfig.json` - `extends: "@infinitetoken/tsconfig/expo"`, keeps only the path-valued local bits (`paths`, `include`), plus two narrow `@shopify/react-native-skia` redirects (see below)
- `jest.config.cjs` - `@infinitetoken/jest-config/expo`, no options at all - `jest.setup.cjs` and `roots` are both auto-detected/defaulted (see below); no `moduleNameMapper` override either (tsconfig `paths` auto-derive cleanly)

**`jest.config.ts` became `jest.config.cjs`, matching every non-Expo project in the fleet - no more `ts-node` gotchas.** This app (like every other Expo app) originally had `jest.config.ts` while every library/kit package used `.cjs` - a real divergence, not a justified one. `.ts` needed `import type {Config} from 'jest'` + a typed `const config: Config = ...` (a bare `export default createExpoJestConfig(...)` fails `tsc`'s declaration-emit check), plus a separate non-extending `tsconfig.jest.json` wired in via `TS_NODE_PROJECT=./tsconfig.jest.json` on `test`/`test:watch` (`ts-node`, Jest's `.ts`-config loader, can't resolve a tsconfig `extends` through a package's `exports` map at all). None of that exists for `.cjs` - plain `require()`, no transpilation, nothing to typecheck. Converting removed `tsconfig.jest.json`, the `TS_NODE_PROJECT` prefix on both scripts, and the `ts-node` devDependency entirely - see `@infinitetoken/jest-config`'s own README ("Why `.cjs`, not `.ts`") for the full history.

**`prettier.config.js` was deleted - `package.json` now has `"prettier": "@infinitetoken/eslint-config/prettier"` instead**, same as every library/kit package. The local file was a byte-for-byte duplicate of the shared package's own `prettier.cjs`; every Expo app had independently copy-pasted it rather than referencing the shared one.

**`@shopify/react-native-skia` needs an explicit `paths` redirect to its compiled `.d.ts`, or typecheck fails inside the package's own source.** It has no `exports` map - a classic top-level `"react-native"` field points bare imports at raw, untranspiled `src/index.ts`, which this preset's `customConditions: ["react-native"]` (inherited, matching Metro's real resolution) correctly follows. That pulls the package's own `web/WithSkiaWeb.tsx` into the typecheck program, and it has a genuine unused `React` import upstream (confirmed present in the latest published version too, not just the pinned 2.6.2 - an upstream code-quality issue, not something fixable here) that only fails once `noUnusedLocals` turns on for the first time via this migration. Fixed with two `paths` entries in `tsconfig.json`: the bare `@shopify/react-native-skia` specifier, and the separate `@shopify/react-native-skia/src/web` deep path `src/hooks/loadSkiaWeb.web.ts` imports directly to lazy-load the CanvasKit WASM runtime - both redirected to their `lib/typescript/...` compiled counterparts. Deliberately a narrow, package-specific redirect rather than relaxing `customConditions` (which other real deps' exports-map `"react-native"` conditions still need) or `noUnusedLocals` (doing its job everywhere else) globally.

**All tests were consolidated into `src/__tests__/`** (previously `src/tests/` plus colocated `*.test.ts(x)` files next to their source - unintentional drift from the fleet convention, not a deliberate choice). Now matches every other migrated/hand-rolled app in the fleet except Molkky (single `src/__tests__/`, mirroring the source subfolder structure, vs. Molkky's per-folder `__tests__/`). This means the shared preset's own `**/__tests__/**` exemption for `@typescript-eslint/no-explicit-any` now applies directly - no local override needed for test files.

**Native/Expo module mocks moved from inline `jest.mock()` calls in `jest.setup.cjs` into individual `src/__mocks__/*.ts` files** - `react-native-reanimated`, `react-native-worklets`, `@expo/vector-icons`, `expo-splash-screen`, `expo-sensors`, `react-native-gesture-handler`, `react-native-safe-area-context`, `expo-router`, `react-native-audio-api`, `expo-audio`, `expo-blur`. A fleet-wide convention change, not Swirlio-specific - see `@infinitetoken/jest-config`'s own CLAUDE.md for the full reasoning. `jest.setup.cjs` now holds only genuine setup-file content (the `IS_REACT_ACT_ENVIRONMENT` flag and `unhandledRejection`/`uncaughtException` handlers; the RAF/cancelAnimationFrame polyfills and no-factory `NativeAnimatedHelper` automock also carried over at the time were removed on 2026-10-02 as no-ops, see Testing) and is auto-detected by `@infinitetoken/jest-config/expo` - no `setupFilesAfterEnv` option needed. Also renamed from `.ts` to `.cjs` - a later, separate cleanup: auto-detection genuinely supports either (a `.ts` setup file goes through Jest's own test transform same as any other `setupFilesAfterEnv` entry, unlike `jest.config.cjs` itself, which Jest loads directly before any transform exists), but once its content shrank to thin boilerplate with the mock factories gone, there was no remaining reason for this one hand-authored config file to use a different extension than every other one in the app - see `@infinitetoken/jest-config`'s README, "Why `.cjs`, not `.ts`." With the mock factories' `any` usage gone, `jest.setup.cjs` no longer needs a `no-explicit-any` eslint override - `eslint.config.cjs` is back to the plain one-liner. Test files that reach into a mock's own test-utility exports (`__gestureTestUtils`, `__frameCallbackTestUtils`, `__animatedReactionTestUtils` - see below) needed no changes at all: they already imported the module by its plain specifier (`import * as reanimatedModule from 'react-native-reanimated'`), which resolves to the manual mock automatically either way.

**Moving `useAnimatedReaction`/`useFrameCallback` out of `react-native-reanimated`'s mock factory into `src/__mocks__/react-native-reanimated.ts` surfaced 4 new `react-hooks/refs` warnings, purely from the move itself - the code didn't change.** As a deeply nested `const` inside an anonymous `jest.mock()` callback, the React Compiler linter apparently didn't recognize these `useXxx`-named functions as hook-shaped; as top-level module bindings in their own file, it does, and flags the same `ref.current` mutations the file's own comments already explain are safe (this is a test double, never a real component render). Fixed with 4 targeted `eslint-disable-next-line react-hooks/refs` comments, same convention as the section below - not a blanket suppression.

**Migrating onto `@infinitetoken/tsconfig/expo` turns on real strictness for the first time** (`strict`/`noUnusedLocals`/`noUnusedParameters`/`noImplicitReturns` - `expo/tsconfig.base` sets none of these). Surfaced 18 dead `React` imports (leftover from before the `react-jsx` transform made them unnecessary) and one unused constant, all removed - the same pattern found and documented in `@infinitetoken/tsconfig`'s own CLAUDE.md from migrating Solitaire.

## React Compiler-era lint rules (`react-hooks/purity`, `react-hooks/refs`, `react-hooks/immutability`)

These flagged several genuinely correct patterns this codebase already relies on, where the rule's static analysis can't see far enough to prove safety. Each is a targeted, commented `eslint-disable-next-line`, not a blanket suppression:

- **`useSharedValue`'s initial-value argument calling `Math.random()`** (`useParticleField.ts`) - Reanimated's `useSharedValue` has no lazy-initializer form the way `useState(() => ...)` does; its argument is evaluated every render but only the first result is kept. No pure-render alternative exists in the API for "assign once, at mount."
- **Reading a plain ref, or calling a function that reads one, from inside a gesture-builder callback** (`SettingSlider.tsx`'s `.onStart`/`.onUpdate`/`.onEnd`) - the compiler can't prove these callbacks only ever run as event handlers (they provably do, traced every call site), so it flags `Date.now()` calls and ref reads inside them the same conservative way it already flagged `SharedValue` writes there (that suppression predates this migration).
- **A bare `sharedValue.value` read used only to register a `useDerivedValue` dependency** (`Spiral.tsx`) - the standard Reanimated idiom for "recompute when X changes" without needing X's value in the computation; `@typescript-eslint/no-unused-expressions` doesn't know this pattern exists.

`@infinitetoken/jest-config` (`^0.4.0`) and `@infinitetoken/tsconfig` (`^0.5.0`) are both on real published versions now - neither is yalc-linked (that was a temporary state during development for both, resolved once each package was actually published).

**2026-09-19 - dependency catch-up onto the latest published `@rific` and `@infinitetoken` versions, no source changes beyond one deleted mock.** `@rific/core` `^0.1.1` -> `^0.2.1`, `@rific/auto-paper` `^0.11.0` -> `^0.12.0`, `@rific/feedback-press` `^0.11.1` -> `^0.12.0`, `@infinitetoken/jest-config` `^0.2.3` -> `^0.4.0`, `@infinitetoken/tsconfig` `^0.4.1` -> `^0.5.0` (a 0.x caret range never picks up a new minor, so each needed an explicit range bump). Confirmed by an audit of the fleet's new shared extractions (`safeBack`, `useQuitConfirmation`, `ProfilesScreen`, `useThemedRootBackground`, `useFeedbackBridgeProps`, etc.) that none apply to this app: it is a single-screen app with no Redux, profiles, achievements, toasts or navigation stack to speak of, and its `FeedbackSoundBridge` never passes an `onChange`, so the `@rific/core` settings-context render-purity fix never fired here either - this bump is just staying current.
- `src/__mocks__/@react-native-async-storage/async-storage.ts` was deleted: it was a one-line re-export of the package's own official Jest mock, which `@infinitetoken/jest-config@0.4.0`'s `asyncStorageMock` option now maps in by default via `moduleNameMapper`. Behavior is identical; one fewer file to maintain.
- `@tastic/core` (now `^0.13.0`) is declared only because `@tastic/sprites` lists it as a peer; nothing in `src/` imports it. `@tastic/edge-guard` was still in `dependencies` from when older `@tastic/core` versions peered it; it was unused at the time, but is now consumed directly (see Edge Guard below).
- `tsconfig.json`'s inline `@shopify/react-native-skia` redirect is byte-for-byte what `@infinitetoken/tsconfig@0.5.0`'s new `skia-paths` fragment ships, so it was left as-is (a plain-JSON tsconfig can't `require()` the fragment anyway; see that package's README).
- `npm run verify` before and after: identical (32 suites, 642 passed, 22 skipped - the CI-quarantined "on-screen controls visibility" block - 0 lint warnings, clean typecheck).

**`tsconfig.json`'s `types` array was removed - `@infinitetoken/tsconfig/expo` now defaults `types: ["jest", "node", "react-native"]` itself.** Every real Expo app had been restating an identical `types` array locally; that used to look unavoidable (TypeScript's `types` option is fully replaced, not merged, by whatever the most-derived config sets, so a shared default seemed pointless if apps needed genuinely different arrays), until checking the actual devDependencies across the first three migrated apps showed the "different arrays" were mostly drift, not real differing need - this app's own `"node"` entry was resolving with no `@types/node` actually installed (surviving purely on a transitive hoist from jest/expo's own dependency tree), fixed by adding it as an explicit devDependency. See `@infinitetoken/tsconfig`'s own CLAUDE.md for the full correction.

## Edge Guard

`@tastic/edge-guard` is wired the same way the fleet games (AirHockey, LightCycles, etc.) wire it, adapted to this app having no Redux or `@tastic/hud`:

- `app.json` lists the `"@tastic/edge-guard"` config plugin. It patches iOS's `AppDelegate.swift`, so adding/removing it needs a native rebuild (`expo prebuild` + a fresh build); an OTA/JS reload won't pick it up.
- The setting is `deferBottomEdgeGestures` (fleet name), default `false` (opt-in), persisted with every other field in `useSwirlSettings` (`setDeferBottomEdgeGestures`, validated as a boolean in `swirlSettingsMigration.ts`). `resetSettings` carries it over like the other device-capability toggles (shake, tilt, haptics).
- `src/components/EdgeGuardBridge.tsx` is the one `useEdgeGestureGuard` call, mounted once in `_layout.tsx` as a null-rendering sibling inside `SwirlSettingsProvider` (same shape as `HapticsSettingsBridge`). Unlike the games' bridge, there's no `liveplay.activelyPlaying` to AND with: the whole screen is the touch canvas for as long as the app is open.
- The toggle is a `SettingToggleFab` labeled "Edge Guard" (shield icon) in the Settings group's top sheet, iOS-only (`isIOS`, hidden on Android and web). The games' "Requires a second swipe" description has no slot in a FAB, so it lives in the README and the toggle's own comment.
- Tests: `src/__tests__/components/EdgeGuardBridge.test.tsx` (bridge passes the setting through, follows live toggles) and `useSwirlSettings.test.tsx` (default off, hydration, non-boolean rejected, setter, reset carve-out).

## How-to-play guide

The first-run onboarding is the fleet games' shared one, `@tastic/hud/guide` (`GuideProvider` + `HowToPlayDialog`), imported only through that entry point (it's built to stay free of the package's optional peers, so nothing else from `@tastic/hud` is needed). Wired like the games' own guides, adapted to having no Redux and one screen:

- `src/components/GuideHost.tsx` wraps both control-group sheet providers in `_layout.tsx` (not just the Stack: the top sheet's content renders inside its own provider, and the Settings "How to play" FAB there needs `useGuide()`). The seen version lives under its own AsyncStorage key (`constants/guide.ts`), not in `useSwirlSettings`, so Reset All never re-shows it.
- GuideHost also mounts `PhotosensitivityWarning` and holds auto-show until that's cleared (its `onCleared`) and the stored version has loaded, so the two never stack on a fresh install.
- Cards are `constants/guideSteps.tsx` (pure, varies by touch vs. desktop and native vs. web; its own comment records the code each sentence was checked against), illustrated by `components/GuideArt.tsx` (Views, icons and Reanimated only, no Skia).
- Bump `GUIDE_VERSION` only when a gesture change makes a card wrong; a bump re-shows the guide to everyone.

## Testing

- Framework: Jest (`@infinitetoken/jest-config/expo`, `jest-expo` preset)
- Tests live in `src/__tests__/`, mirroring the source subfolder structure (`src/__tests__/components/`, `src/__tests__/hooks/`, `src/__tests__/constants/`), plus dedicated suites at its top level (including the large `swirlScreen.gesture.test.tsx`)
- Native/Expo module mocks live in `src/__mocks__/`, one file per module, picked up automatically (no `jest.mock()` call needed) - see Tooling above. `react-native-gesture-handler`'s mock exposes a full gesture-builder double (`__gestureTestUtils`) that records handlers/config per gesture type for tests to drive directly - its `chainable` methods list needs to track every real RNGH builder method actually used in `src/`; `hitSlop` was missing (a genuine pre-existing gap) and broke `SettingSlider`'s gesture tests the moment its own test file actually exercised that code path - added. `react-native-reanimated`'s mock similarly exposes `__frameCallbackTestUtils`/`__animatedReactionTestUtils`
- `jest.setup.cjs` holds only genuine setup-file concerns: the explicit subpath-mock registrations (`@expo/vector-icons/MaterialCommunityIcons`, `@rific/feedback-press/audio`), process-level error handlers, and the `IS_REACT_ACT_ENVIRONMENT` flag. The RAF polyfills and no-factory `NativeAnimatedHelper` automock it used to carry were removed on 2026-10-02 as no-ops: `@react-native/jest-preset`'s own setup (pulled in by `jest-expo`, and run before this file) already defines `requestAnimationFrame`/`cancelAnimationFrame`, so the `typeof ... === 'undefined'` guards never fired, and `react-native/Libraries/Animated/NativeAnimatedHelper` doesn't exist in RN 0.86 (it moved to `src/private/animated/`), so that `jest.mock()` call always threw into a bare `catch` and never applied

## Architecture

```
src/
  app/          - expo-router routes
  components/   - UI components (kaleidoscope rendering, controls, sliders)
  constants/    - math/geometry helpers, theming, static config
  hooks/        - custom hooks (particle field, gesture physics, settings)
  __tests__/    - test suites
  __mocks__/    - manual Jest mocks for native/Expo modules
```

### The canvas screen (2026-12-29)

`SwirlScreen` (`src/app/index.tsx`) composes hooks and renders. Each piece of the screen has one owner in `src/hooks/`, and the screen passes one hook's results to the next:

| File | Owns |
|---|---|
| `useCanvasFeedback.ts` | the haptics and the bounce sound |
| `useAudioRotationReversed.ts` | the spin direction Audio Reactive uses, saved under its own key |
| `useGestureTargets.ts` | the active gesture target, and an open sheet's override of it |
| `useControlsVisibility.ts` | showing, hiding and the idle fade of the controls |
| `useEffectiveSwirlValues.ts` | Pause (`frozen`), and the values the canvas runs on once Pause and Audio Reactive have had their say |
| `useSwirlRotation.ts` | the pattern's and the mirror's spin: clocks, releases, resets, snapping to an angle |
| `useSwirlZoom.ts`, `useColorCycles.ts` | the zoom pulse and the two color cycles, with their releases |
| `useSwirlSharedValues.ts` | the SharedValue copies of the settings the canvas reads every frame |
| `useGravityWell.ts` | the gravity handle, tilt and the well's position; `useGravityParticleClock` is its particles' clock |
| `useSpeedRateWriters.ts` | the sliders' live rate writes (`speedRateBridge.tsx`), ignored while paused |
| `useResetActions.ts`, `useRandomizeActions.ts`, `useLookHotKeys.ts` | what the buttons do: resets, rerolls, and the one-tap changes to the look |
| `useCanvasGestures.ts` | the taps, the long press, `jsBridge` and how every gesture composes; it calls the next two |
| `useCanvasPinch.ts`, `useCanvasTwist.ts` | the pinch (and the web's scroll wheel) and the twist, with their scale constants |

The older `useEpicenter.ts` (drag and long press), `useParticleField.ts`, `useLookHistory.tsx` and `useRerollUnits.tsx` sit alongside them. `constants/swirlMotion.ts` holds the lap durations and the flick threshold more than one of them reads.

- **The order of the hook calls in `index.tsx` matters.** Reanimated runs frame callbacks in the order they register, and `swirlScreen.gesture.test.tsx` finds them by index: pattern rotation, mirror rotation, zoom, foreground cycle, background cycle, gravity handle, mirror anchor, pattern epicenter, then the gravity particles. That's why `useGravityParticleClock` is a hook of its own, called after `useEpicenter`. A new clock goes last.
- **The pinch, twist and tap worklets reach JavaScript only through `jsBridge`** (see "runOnJS leak" below). A new callback for the pinch, twist or taps is a new name in `useCanvasGestures.ts`'s bridge, never a function handed to `scheduleOnRN`.

## CI

`.github/workflows/ci.yml` uses the shared reusable workflow (`infinitetoken/Workflows/.github/workflows/npm-ci.yml@v1`, defaults to `npm run verify`) - previously a hand-rolled workflow running `npm ci && npm run ci`. The `ci` npm script was renamed to `verify` to match.

## Expo SDK 58 (2026-10-18)

Moved from SDK 57 (React Native 0.88, React 19.3, Reanimated 4.7, gesture-handler 3.3, Skia 2.14), following Solitaire and Snake. SDK 58's native template adopts the UIScene life cycle that apps linked against the iOS 27 SDK need, so the SDK 57 workarounds are gone: `plugins/withSceneDelegate.js` (and its `app.json` entry) and the `macos-tahoe-26.5-xcode-26.6` image pins in `eas.json`. Builds use EAS's default image for SDK 58 and, locally, this Mac's Xcode 27. An iOS prebuild generates `SceneDelegate.swift` and the scene manifest itself, and `@tastic/edge-guard`'s `_ = tastic_edgeGuardSwizzle` still lands in the new `AppDelegate.swift`. `npx expo install --fix` also added `expo-status-bar` to `app.json`'s plugins (it has a config plugin now; with no options it writes nothing).

- **gesture-handler 3:** `Gesture.Pan()`/`Gesture.LongPress()` etc. still work but are deprecated in favor of hooks (`usePanGesture`), and the bare `PanGesture`/`LongPressGesture` type names now mean the hook API's types. The builder results are typed with `LegacyPanGesture`/`LegacyLongPressGesture` (`useEpicenter.ts`, `useParticleField.ts`). Moving to the hook API is not done (see TODO.md).
- **Web tab title:** since SDK 58, `expo-router/head`'s `<Head>` only sets the title after hydration, so the static export's HTML had none. `src/app/index.tsx` exports `generateMetadata()` (route-level metadata, rendered into the HTML), and the `<Head>` in `_layout.tsx` is gone. It only covers `index.html`; the generated `+not-found`/`_sitemap` pages have no title. The same metadata carries `itunes: { appId }` (2026-12-29), the `apple-itunes-app` tag, so Safari on an iPhone or iPad offers the App Store's Swirlio in a banner: only Safari on a device shows it.
- **Tests:** need `@react-native/jest-preset` `^0.88.0` installed (jest-expo 58's peer; the fleet's `legacy-peer-deps` means npm never adds it). `npx expo install --fix` moved Jest to 30 (`jest` `~30.5.2`, `@types/jest` `30.0.0`), which jest-expo 58 itself depends on; same suite counts as on SDK 57.
- **React Native 0.88 strict types** are deferred fleet-wide through `@infinitetoken/tsconfig` 0.6 (see TODO.md).

## runOnJS leak (2026-10-18)

react-native-worklets 0.13 keeps a native strong reference (a Hermes GC root) to every `runOnJS`/`scheduleOnRN` target for as long as the calling worklet's serialized copy lives. Swirlio's gestures are rebuilt bare every render, so each render made new copies pinning the component's own callbacks, and the screen could never be collected. The fix is `@rific/core` 0.5.0's `useWorkletCallback(cb)` (a key, registered at the hook top level) plus `scheduleOnRN(callWorkletCallback, key, ...args)` in the worklet: `hooks/useCanvasGestures.ts` (one `jsBridge` key dispatching by name for the tap and long-press gestures, and handed to `useCanvasPinch.ts` and `useCanvasTwist.ts` for theirs; all of it was in `app/index.tsx` until 2026-12-29), `components/OnScreenControls.tsx` (the fan gesture), `hooks/useEpicenter.ts` (a key per callback it receives) and `hooks/useDragPointPhysics.ts` (`onBounce`). The same day every call moved from the deprecated `runOnJS` to `scheduleOnRN` from `react-native-worklets`, including one-shot animation completions (which need no key); `.runOnJS(true)` gestures are a different API and are left alone. The gestures are still built every render (no `useMemo`), which is fine now that their copies pin nothing. JS only, so it can ship in an OTA. Not verified on a device or with a heap snapshot.

## Web and App Store (2026-10-18)

- **Web lives at https://swirlio.infinitetoken.com, not games.infinitetoken.com/swirlio.** The games share one origin only so `@tastic/profile`'s player roster can live in one browser storage; Swirlio has no profiles and isn't a game, so it gets its own subdomain and builds at the root (no `WEB_BASE_URL`/`app.config.ts`, unlike the games). Vercel project `swirlio` in the Infinite Token team (`prj_f400IFpmK0K60phcH2zHCExD1kpW`), domain attached; DNS for `infinitetoken.com` is at DNSimple, where `swirlio` needs a CNAME to the target `vercel domains verify swirlio.infinitetoken.com --scope team_ZdxoV9u5tL6u8HSoIgNQuw1n` prints.
- `vercel.json`: `buildCommand` `npm run build:web` (which runs `verify`), output `dist`, `cleanUrls`, git deploys off. `.github/workflows/deploy.yml` is Solitaire's: deploys on `v*` tags, needs `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` repo secrets.
- `public/privacy.html`, `public/support.html` and `public/terms.html` are copied into the export as-is and served at `/privacy`, `/support` and `/terms` (the App Store's privacy and support URLs, and Google Play's terms of service URL). Plain HTML, web only, so they never reach the native app. Keep the privacy page in step with what the app reads (microphone for Audio Reactive, motion for tilt and shake, all processed in memory).
- **Settings links to `/support` and `/privacy`** (2026-12-29, `src/constants/links.ts`): two buttons after How to Play. App Store guideline 5.1.1(i) wants the privacy policy inside the app as well as in its listing, and nothing in Swirlio linked it. No link to Jay's other apps: apps link to their website, never to each other (Jay's yes, the same day).
- **Terms of use (2026-11-12):** `/terms` was added for Google Play, which asks for a terms of service URL. Swirlio isn't covered by games.infinitetoken.com/terms (the Tastic games' terms, in Games-Web), and the 2021 www.infinitetoken.com/terms calls all source code proprietary, so it has its own. Same sections as the Games-Web page, plus the photosensitivity warning in the app's own words (`PhotosensitivityWarning.tsx`); keep the two in step. Governing law is Nebraska, as on the games' terms (Jay, 2026-11-12), with no arbitration clause. No accounts, payments or user content sections; the $50 liability cap follows Lumber's terms. Change the date at the top with any change.
- `public/favicon.png` is `web.favicon` (`assets/images/dark-icon.png`) at 192px (`sips -z 192 192`), so the export serves the favicon at `/favicon.png` too, for crawlers and services that look for a PNG favicon (2026-10-25). Regenerate it if the icon changes.
- Bundle ID moved from `com.jayrdeaton.Swirlio` to `com.infinitetoken.Swirlio` (Android `com.infinitetoken.swirlio`) before the first submission, matching the fleet. The local `ios/`/`android/` folders predate it: `expo prebuild --clean` before the next local build.
- Listing text is `store.config.json` (EAS Metadata, Entertainment then Graphics & Design, title `Swirlio`), and `store/README.md` has everything set by hand in App Store Connect. Screenshots and how to redo them are in `store/README.md` (Jay's `app-store-prep` skill).
- **The root `.gitignore` is part of the EAS fingerprint** (`ios/` and `android/` are gitignored, so it decides what's generated): any edit there changes the runtime version, and OTA updates stop reaching builds already out. Seen 2026-10-19 when the screenshot output's ignore lines went there; they sat in `store/.gitignore` until the 2026-11-05 rotation change, which changed the fingerprint anyway, moved them back. Run `eas fingerprint:compare --build-id <id>` before committing anything that might touch native inputs.

## Primary FAB hold randomizes (2026-10-18)

Holding the bottom-center gesture-target FAB now randomizes whichever target is active (`onRandomizeGestureTarget`, the same reroll as long-pressing that target's wedge) instead of recentering it. It fires after `TRANSPORT_LONG_PRESS_MS` and then repeats every `RANDOMIZE_HOLD_REPEAT_MS` through `randomizeGestureTargetHold`, so each haptic tick lands with an actual reroll. The old per-target recenter cascade (`recenterGestureTarget`, `onRecenter`, `armRecenterRepeat`) is gone: it buzzed every 400ms for up to 8 ticks even after there was nothing left to recenter. The Pause FAB's long press (`recenterEverything`) is still the way to put everything back.

## Rotates with the device (2026-11-05)

The interface rotates like any other app, on every device, and follows the system rotation lock. This replaced the 2026-10-18 portrait lock, where the OS stayed portrait and only the buttons turned in place (`ButtonRotationProvider`, `@tastic/core`'s `OrientationProvider` and config plugin). That never worked well on iPad: since iPadOS 27 `ios.requireFullScreen` no longer stops an app from being resizable, so a landscape iPad showed the app as a portrait window in the middle of the screen, and upside down only the drawn buttons flipped while touches and tilt stayed in the old frame.

- `app.json`: `"orientation": "default"`, no `ios.requireFullScreen` (Split View, Slide Over and Stage Manager work, and the iPad list is all four orientations), and no `@tastic/core` config plugin, so Android has no `appCategory="game"` and gets `screenOrientation="unspecified"`. `UIViewControllerBasedStatusBarAppearance` is set directly in `ios.infoPlist` now (the plugin used to set it; react-native-screens' per-screen status bar options need it on an iOS 27 SDK build). Native change: prebuild and a new build.
- Nothing turns in place any more: `resolveIcon` takes one argument again, `LabeledFab`, the `SettingSlider` thumb and the guide card are plain, and `GlassToggleFab` has no `fixedIcon`. The status bar is just "hidden unless a control sheet is visible" (`RootStack`). `@tastic/core` is still a dependency (`useIsTouchPrimaryDevice`, and `@tastic/sprites` peers it).
- Tilt follows the interface orientation from `expo-screen-orientation` (`useTiltGravityCenter.ts`, through `@tastic/core/interface-orientation`'s `trackInterfaceOrientation` and `tiltToScreenAxes` since 2026-11-15; a local copy in `constants/tiltOrientation.ts` until then), not DeviceMotion's own `orientation` field: on iOS that field is the physical hold (UIDevice), which differs from the screen whenever the rotation lock is on, and its landscape signs are the opposite of Android's (where it's the display rotation). expo-screen-orientation's `LANDSCAPE_RIGHT` is the device turned counter-clockwise on both platforms. The app never calls its lock APIs; installing it also swaps in its own root view controller, which allows what the Info.plist lists.
- On iOS the module reports `UNKNOWN` from launch until the interface first turns (it reads the window scene before the scene connects; seen on the iPad simulator launching in landscape). Until then core's `interfaceOrientationFromHold` stands in (inside `trackInterfaceOrientation`): the window's shape for portrait or landscape, DeviceMotion's hold for which side.
- Layout: points already live in fraction-of-window units and web was always resizable, so the canvas and most controls needed nothing. Two things did, both for a landscape phone. The on-screen controls and both sheets now add `insets.left`/`insets.right` (the Dynamic Island or notch sits on a side there). And the trigger stack (`OnScreenControls`) no longer fits one column in 402pt: `triggerStackLayout` (`constants/sheetLayout.ts`) wraps it into a second column to the left when it would run off the bottom, and the top sheet, the bottom sheet (only when the stack actually reaches into it, from its measured height) and the top-right reveal zone all clear that real shape. Every group's two sheets still fit together on a landscape iPhone 18 Pro, Pattern (five sliders) included.
- Checked on the iPad and iPhone simulators in portrait, both landscapes and (iPad) upside down: launch straight into landscape, the photosensitivity warning, the guide, dialogs, every sheet. Not checked: tilt and the rotation lock (no DeviceMotion in the simulator), and Split View or Stage Manager windows. See TODO.md.
- Tests: `src/__tests__/hooks/useTiltGravityCenter.test.tsx`, `src/__tests__/constants/sheetLayout.test.ts`, and the stack tests in `src/__tests__/onScreenControls.test.tsx`.

## FAB icons centered (2026-11-06)

Every FAB's ring is an inset outline now (`fabRingStyle` in `constants/fabTheme.ts`: `outlineWidth`/`outlineOffset: -1`), not a 1pt `borderWidth`, and the flat -1,-1 `GLOBAL_NUDGE_X/Y` every icon carried (`MdIcon`, `PatternIcon`, `DashStyleIcon`, `ParticleIcon`) is gone, along with `MdIcon`'s `nudgeX`/`nudgeY` props.

- Why: react-native-paper's FAB lays its icon out in a box the button's full size (40 or 56). A border takes room inside the button, so it pushed that box 1pt right and down, and the nudge was hand-tuned to cancel it. The two only agreed while nothing turned the icon. In 1.0.2 the turn-in-place button rotation turned each icon (nudge included) but not the border under it, so on a device held sideways the trigger stack and canvas icons sat 2pt off, and upside down 2pt off both ways. That's what looked wrong on a tablet. `LabeledFab` turned its whole button, border included, so the sheet FABs stayed centered.
- Measured from Release-build screenshots on the iPad 13 (portrait and landscape) and iPhone 18 Pro: every symmetric glyph's box is centered in its fill within half a point, before and after this change on a build that doesn't turn its icons (the simulator has no motion sensor, so even 1.0.2 never turned them there). Glyphs that aren't symmetric (the reset arrow, the pointing hand, the spirals) sit where their own shapes put them.
- Tests: `fabRingStyle` in `fabTheme.test.ts`, every FAB on the canvas and in the trigger stack in `onScreenControls.test.tsx` (outline, no border or padding), and `MdIcon.test.tsx` (no offset). Web renders the outline through react-native-web as CSS `outline`, not checked by eye.

## Dependency catch-up (2026-11-06)

Every dependency moved to its latest release in the same native build as the rotation change, except where noted.

- `npx expo install --fix`: `expo` 58.0.14 to 58.0.23 (with `expo-modules-core` 58.0.30), `react-native` 0.88.1, `expo-router` 58.0.30, `jest-expo` 58.0.14, `react-native-screens` 4.30.1, `react-native-safe-area-context` 5.11.1 and the other Expo modules' patches. `expo-screen-orientation` is on its normal `~58.0.4`: that version's view controller subclasses `ExpoRootViewController`, which first ships in `expo-modules-core` 58.0.30, so it needs this `expo`.
- Jay's packages: `@rific/updater` `^0.8.0` (adds optional Wi-Fi-only checks through `expo-network`; Swirlio sets no `updates.checkAutomatically`, so nothing changes here) and `@tastic/hud` `^0.27.1` (the `guide` entry point is unchanged). Every other `@rific`, `@tastic` and `@infinitetoken` package was already on its latest.
- `react-native-audio-api` 0.13 to 1.0 (`useAudioReactive.ts`): the iOS session category moved from `setAudioSessionOptions({ iosCategory, ... })` to `setSystemOptions({ ios: { category, ... } })`, and `AudioRecorder.connect` now takes `(context, destination)` and builds the recorder adapter itself, so the adapter leads into a muted gain node that goes nowhere (the old adapter was simply left unconnected). The config plugin's options are unchanged. Not checked on a device.
- `@types/node` `^26`, plus in-range updates (`typescript-eslint`, `react-native-paper`, `@react-native/jest-preset` 0.88.1, `eslint-plugin-package-json`).
- Not moved: TypeScript 7 (`typescript-eslint` 8.72 supports TypeScript below 6.1), ESLint 10 (`eslint-plugin-react`, which `eslint-config-expo` brings, calls `context.getFilename`, which ESLint 10 removed; its latest release declares ESLint 9 at most), and what the SDK pins (`react`/`react-dom` 19.3.0, `react-native-gesture-handler` 3.3, `react-native-svg`, `react-native-worklets`, the slider, `@react-native-async-storage/async-storage` 2.2.0), which stay where `expo install` puts them.

## Long press then drag (2026-11-08)

Holding the canvas pulls the active target to the finger (`useEpicenter.ts`'s `longPressGesture`), and moving on from there is supposed to drag it. On iOS it didn't: the target came to the finger and then fell away under gravity as soon as the finger moved. Two things together, both in how the long press hands off to `panGesture`:

- RNGH's iOS long press fails the moment the finger moves past its slop, even while active, often before Pan activates for that same move. Its `onEnd` treated that as a lift and released the target to gravity with the finger still down. `onEnd` now releases only on `success`, and `panGesture`'s `onFinalize` releases a grab that ended with neither a drag nor a successful lift.
- `panGesture`'s `onStart` measured the outer field (spin/zoom) from wherever the target was at that moment, which after a long press is rarely under the finger (still springing in, or already falling). A pan that continues a long-press grab (`longPressGrabbed`) now always grabs.

Reproduced and checked on the iPhone 18 Pro simulator from a Release build with `touch_path` (hold, then drag), recorded with `simctl io recordVideo`; the Jest harness can't show it because its `withSpring` lands instantly. Tests: the long-press tests in `swirlScreen.gesture.test.tsx`.

## Animations ignore Reduce Motion (2026-11-08)

`_layout.tsx` mounts Reanimated's `<ReducedMotionConfig mode={ReduceMotion.Never} />`, so every `withSpring`/`withTiming` in the app and in the fleet packages it renders animates whatever the system's Reduce Motion setting says. Reanimated's default (`ReduceMotion.System`) skips an animation straight to its end value under Reduce Motion, which made the long-press pull, every drag's catch-up, the snap home and the sheets teleport. Jay's rule: everything in Swirlio moves smoothly, that's the point of the app. The ambient rotation and the bounce physics are frame callbacks and never honored the setting anyway. `useReducedMotion()` reads the system setting directly, not this override, so `GuideArt` and `@tastic/hud`'s guide still show their static art under Reduce Motion. Checked on the iPhone 18 Pro simulator, which has Reduce Motion on: the long-press pull went from a one-frame jump to a glide over about a third of a second.

## Default changes (2026-11-08)

After an audit of every default in `defaultSettings` (`constants/swirlSettingsRanges.ts`), three changed:

- **Tilt off** (`tiltEnabled: false`, was on). Turned on by the gravity group's Tilt Control toggle, or the tilt button on the canvas while Gravity is the target. The guide's fourth native card is now "Tap, Shake, Tilt" and names the toggle (no `GUIDE_VERSION` bump: existing players kept tilt on). The store description and README say tilt has to be turned on.
- **Tracking speed 2** (`followSpeed`, was 1): the glide settles in about 0.22s instead of 0.45s.
- **Gravity 0** (`DEFAULT_GRAVITY`, was 1): what you drag or throw stays where it lands. Reset All sets it to 0 too (the gravity group's own Reset keeps its switch, see "Layer switches" below). Tilt is its own pull and doesn't need gravity.

Defaults only reach fresh installs: the whole settings object is saved on every change, so existing installs keep their stored values, and Reset All keeps tilt and tracking speed by design. The store text change needs `eas metadata:push` to reach App Store Connect.

## Layer switches (2026-11-08)

Pattern, Mirror, Particles and Gravity each have an on/off switch in their top sheet, in the same slot right after Randomize and Reset, with the same `power` icon and the layer's name as its label (`ControlGroupTopSheetContent.tsx`). Plan: `/Users/jay/.claude/plans/replicated-dazzling-marble.md`.

- **Zero stays "off"** (for Particles and Gravity; Mirror has had its own `mirrorEnabled` flag since 2026-11-16, see "Mirror's own switch" below). Every consumer already treated `mirrorLines`, `particleCount` and `gravity` at 0 as off (render, physics, gesture fallbacks, the signed mirror twist dial that flips alternate colors past 0), so there's no separate on/off flag. A switch reads on when its value isn't 0; `setMirrorEnabled`/`setParticlesEnabled`/`setGravityEnabled` move the value between 0 and a remembered amount, `lastMirrorLines`/`lastParticleCount`/`lastGravity`. `setMirrorLines`/`setParticleCount`/`setGravity` record every nonzero value there, so a twist, pinch or slider through 0 keeps the last real amount, and touching a layer's controls turns it on by itself. Pattern keeps its boolean, `patternVisible` (nothing to turn down).
- **Starter amounts** (`STARTER_PARTICLE_COUNT` 40, `STARTER_GRAVITY` 1 in `swirlSettingsRanges.ts`; `STARTER_MIRROR_LINES` 3 until Mirror got its own flag) are the remembered amounts on a fresh install and after Reset All. `lastGravity` keeps its sign, so a repelling well comes back repelling.
- **Existing installs needed no migration:** the switches read their saved values, so people keep what they had. `mergePersistedSettings` only loads the three new fields (never 0, clamped like their values).
- **Randomize leaves switches alone.** Its mirror-lines, bead-count and gravity rerolls go through `setMirrorLinesKeepingSwitch`/`setParticleCountKeepingSwitch`/`setGravityKeepingSwitch` (`useRerollUnits.tsx`): the live value when the layer is on (mirror lines now 1 to 6, never 0), only the remembered amount when it's off. So shake, randomize-everything and the forward tweak never switch a layer on or off. A layer's own Randomize (its sheet button, trigger long-press, fan wedge or primary-FAB hold) then switches it on through `switchOnLayer` in `useRandomizeActions.ts`, like pattern randomize already forced `patternVisible` on. Undo restores the switch with the value, since those values are Look fields.
- **Resets:** a group's own Reset keeps its switch (the starter amount if on, only the remembered amount if off), through the same `*KeepingSwitch` setters. Reset All still resets every value, so only the pattern is on afterward.
- **Tests:** "layer switches" in `useSwirlSettings.test.tsx`, plus the switch-on and shake tests next to the pattern randomize tests in `swirlScreen.gesture.test.tsx`. The screen tests' look-history checks list the `*KeepingSwitch` setters alongside the plain ones.
- **Checked** on web: each sheet shows its switch, Mirror on from a fresh install draws 3 lines and off keeps them, Particles on draws 40 beads, Pattern off leaves the beads alone on screen, Gravity on is 1, and the Mirror sheet's Randomize switched mirror on. Not checked on a device.
- **Canvas layer stack:** the render restructure from the same plan; see "Layer-based canvas" below.

## Layer-based canvas (2026-11-08)

The canvas is one kaleidoscope wrapping a stack of layers, so new sources (a camera, touch ripples) can be drawn as layers instead of riding inside the pattern.

- `Spiral.tsx` renders the background Rect, then `PatternSource`, then `Kaleidoscope`, then `GravityWell`. `PatternSource` mounts the active pattern component and hands its geometry to a render function. With `patternVisible` off it mounts none and hands `null`, so a hidden pattern's geometry isn't computed.
- `Kaleidoscope` (in `KaleidoscopeCopy.tsx`) takes the pattern as a render function of its stroke color (alternate colors swap it) and the beads as a node. Since 2026-12-16 it draws them two ways (see "Android performance fix" below): on iOS and Android with mirror lines, `KaleidoscopeFold` draws them once and folds them into every wedge; on the web, and at 0 lines, it's the `kaleidoscopeMatrix` Group and one `KaleidoscopeCopy` per copy.
- Each copy draws `PatternLayer` (`components/layers/`, the cropped, dashed stroke) and `BeadLayer` (the beads' `Atlas`) inside one wedge clip. Keep one clip per copy around every layer: `WEDGE_SEAM_OVERLAP_DEG` was tuned against it.
- A new layer is a new `Kaleidoscope` prop, drawn in both: inside the fold (in the pattern's fold, or the beads' if alternate colors mustn't recolor it) and inside each copy. Anything that imports Skia must stay reachable only through `Spiral.tsx` (the web lazy loader).
- Toggling or switching the pattern remounts the kaleidoscope, which is cheap since everything it draws from is a SharedValue above it.
- Checked on the iPhone 18 Pro simulator from a Release build by swapping only the JS bundle: 12 seeded looks pixel-identical before and after, outside the Dynamic Island.

## Google Play (2026-11-11)

Swirlio is set up for its first Google Play release, from the Infinite Token organization account: `store/google-play.md` has Jay's steps, the listing (the App Store text with one Android line), App content, Data safety, the target audience (13 and over, Jay's call, outside the Families policy) and how the screenshots were made. Package `com.infinitetoken.swirlio`, an App (not a Game), category Entertainment.

- **Native, so it ships in a new build:** `app.json`'s `android.adaptiveIcon` and the blocked `ACTIVITY_RECOGNITION` move the fingerprint for iOS too (it hashes the whole config), so the next release is a new build on both platforms.
- **The adaptive icon** (`assets/images/android-icon-foreground.png`, `android-icon-monochrome.png`, background `#F0F0F0`): the iOS icon (`dark-icon.png`, `#111` arms on `#F0F0F0`) scaled to 700 of the layer's 1024 and centered, so Android's 72dp viewport (683px) shows the same square spiral iOS does, masked to the launcher's shape; the arms are its alpha (`(240 - grey) / 223`), drawn `#111` on the foreground and white on the monochrome (themed icons). Regenerate both if the icon changes:
  ```bash
  for c in 0x111111:android-icon-foreground 0xFFFFFF:android-icon-monochrome; do ffmpeg -y -i assets/images/dark-icon.png -f lavfi -i "color=c=${c%%:*}:s=700x700" -filter_complex "[0:v]scale=700:700:flags=lanczos,format=gray,lut=y=clip((240-val)*255/223\,0\,255)[a];[1:v]format=rgba[c];[c][a]alphamerge,pad=1024:1024:162:162:color=0x00000000,format=rgba" -frames:v 1 assets/images/${c#*:}.png; done
  ```
  Outside the viewport (the outer 18dp, only seen in launcher effects) the layer is the background color.
- **`ACTIVITY_RECOGNITION` is blocked:** expo-sensors' manifest asks for it for the pedometer, which Swirlio never uses (DeviceMotion and the accelerometer need no permission). It would have read as physical-activity access to Play.
- **First run on Android crashed, fixed:** `DashStyleIcon`'s `strokeDasharray={[]}` for Solid made Android's `DashPathEffect` throw on the first frame. The Line is keyed by its dash style now and Solid passes no dasharray; see `store/google-play.md`, First run on Android, for what else was and wasn't checked on the emulator.
- **Privacy answers moved with the fleet:** the update check's random installation ID and failed-update report are declared (Device or other IDs and Crash logs on Play; Device ID and Crash Data on the App Store, changed by hand), as CardTastic, DuelTastic and PuckTastic did the same day. `public/privacy.html` now mentions the failed-update report, live with the next web deploy.
- **Store art:** `store/screenshots/google-play/` (gitignored) holds `icon-512.png` (the iOS icon scaled, RGBA) and `feature-graphic.png` (the App Store header cropped to 1024 x 500, no alpha). The commands are in `store/google-play.md`.

## Tilt held upright (2026-11-15)

PuckTastic's tilt steering pinned its paddle at one end on Jay's Android: DeviceMotion's `rotation.gamma` is an Euler roll on both platforms (`atan2(-up.x, up.z)`, Android's `getOrientation`, iOS's `CMAttitude.roll`), so held upright it swings tens of degrees on a tremor, and past vertical it jumps by 180. Swirlio read it absolutely from flat (`gamma / (pi/4)`, no baseline), so a phone held upright and level threw the swirl at a side edge, and past vertical pinned it there.

- **The X input is the right edge's dip:** `edgeDip(rotation.beta, rotation.gamma)` from `@tastic/core/interface-orientation` (`asin(sin(gamma) cos(beta))`), `gamma` exactly lying flat, so nothing changes for a phone held flat or tilted. Upright and level the swirl now sits at the bottom edge's middle. Beta still reads absolutely from flat on purpose (upright, the swirl rolls to the bottom edge).
- **The local copy is gone:** `constants/tiltOrientation.ts` (and its test) duplicated core's `tiltToScreenAxes` and `interfaceOrientationFromHold`, and the hook's own orientation tracking duplicated core's `trackInterfaceOrientation()`. The hook uses core's three now (core's own tests cover them).
- **On `@tastic/core` ^0.17.0** (released 2026-11-15, the first with `edgeDip`). JS only, so it can ship as an OTA update.
- **Dependencies moved with it (2026-11-15):** `@tastic/hud` ^0.30.1, `@tastic/sprites` ^0.3.0, `@rific/auto-paper` ^0.15.0 and `@infinitetoken/tsconfig` ^0.7.0, all JS only; `npm run verify` green. **Held:** Expo's patch updates (`npx expo install --check` wants expo-haptics, expo-linking, expo-router, expo-sensors, expo-splash-screen and expo-updates a patch up). They're native, so they'd move the fingerprint, and a 1.1.1 production build may be out (couldn't confirm); they go in as step 1 of the next native build.
- Tests: `useTiltGravityCenter.test.tsx` builds what both platforms report from a hold (PuckTastic's `reported()`: the right edge's dip, the top edge's raise, the screen up or past vertical): held upright and level (centered across, at the bottom), past vertical where `gamma` has jumped (centered across), and a 10 degree dip either side of vertical (rolls by the dip). All three fail on the old hook. Not checked on a device (the simulator has no DeviceMotion).

## Fan shows only layers that are on (2026-11-16)

The bottom-center gesture-target fan (`OnScreenControls`) only offers targets whose layer is switched on: Pattern and Crop with `patternVisible` (Crop only cuts the pattern's stroke, so it has no switch of its own), Mirror with `mirrorEnabled`, Particles with `particleCount > 0`, Gravity with `gravity !== 0`. Same values the sheets' layer switches read; `isGestureTargetOn` and `gestureTargetOrFallback` in `hooks/useEpicenter.ts`. A fresh install (Pattern on, Mirror on at 0 lines) shows Pattern, Crop and Mirror.

- **Layout:** wedges keep a fixed 45 degree spacing (`FAN_STEP_DEG` in `GestureFanItem.tsx`), centered on straight up, so all five still fill the upper half and fewer bunch toward the top. Hidden targets stay mounted, retracted onto the primary FAB and untouchable. The drag's hit test reports a `GESTURE_TARGET_ORDER` index for whichever wedge is showing.
- **The active target keeps its wedge** even with its layer off, so twisting Particles to 0 beads or pinching Gravity to 0 keeps the target and the next twist or pinch can bring it back. The fan's list is frozen while it's open (`fanTargetsKey`), so live-selecting away from an off target mid-drag doesn't slide the other wedges under the finger.
- **The active target moves off a switched-off layer** (to the first target in fan order that's on, or stays when every layer is off) at three points: at launch (the saved `gestureTarget` is left as is) and when a control sheet closes (the sheet override's restore, which covers a layer switch, a slider to 0 and Reset All in Settings), both in `useGestureTargets.ts`, and on the transport hold's Reset All (`useResetActions.ts`). Never just because a value reads 0, which is what keeps canvas gestures through 0 working.
- **Tests:** the fan tests in `onScreenControls.test.tsx` (its settings mock carries the four layer values, all on by default) and "when its layer is switched off" in `swirlScreen.gesture.test.tsx`.
- Not checked on a device or by eye on web (the dev server ran out of memory, and the static export's page ran hidden, where animations and Gesture Handler presses don't run); JS only, so it can ship as an OTA update.

## Mirror's own switch (2026-11-16)

Mirror's switch is its own flag now, `mirrorEnabled`, like Pattern's `patternVisible`, instead of "on while `mirrorLines > 0`". So Mirror can be on at 0 lines: no wedges, but it stays in the fan, where picking it and twisting adds lines. Jay's call, the same day as the fan change, so the fresh-install fan wasn't just Pattern and Crop.

- **Default on at 0 lines** (`defaultSettings.mirrorEnabled: true`), which looks exactly like the old fresh install. A saved settings object without the flag loads as on too (Jay's choice: no migration), whatever its line count, so an existing install whose mirror was off at 0 lines now has it on at 0 lines (same look, Mirror back in its fan). `lastMirrorLines` and `STARTER_MIRROR_LINES` are gone; a saved `lastMirrorLines` is just ignored.
- **Drawing:** `index.tsx`'s `drawnMirrorLines` (`mirrorEnabled ? mirrorLines : 0`) feeds the canvas, the beads' reflections, `useEpicenter`'s 0-lines drag fallback, `mirrorAvailable` and the rotation snap. Only the mirror twist reads `settings.mirrorLines`, since it dials the saved count.
- **Setters:** `setMirrorEnabled` is the plain flag; switching off keeps the count. `setMirrorLines` (the Mirror Lines slider and the twist) also switches Mirror on, so changing the count shows it, and the twist through 0 stays on. `setMirrorLinesKeepingSwitch` sets the count (0 included) without touching the flag: randomize (still 1 to 6 lines), the Mirror sheet's Reset (now back to the default 0 lines, was 3) and undo's `restoreLook`.
- **Undo:** `mirrorEnabled` is an `ExtraResetFields` entry like `patternVisible`, carried by Reset All's entry and by a Mirror randomize's (the sheet button, trigger hold, fan wedge or primary-FAB hold all switch it on through `switchOnLayer`), so going back switches it off again.
- **Side effect:** with Mirror on at 0 lines, a shake, randomize-everything or forward tweak that rerolls the line count now shows wedges on a fresh install (the switch didn't move; it was already on).
- **Guide:** "Pick a Target" is back to "Pick Mirror and twist for a kaleidoscope" on touch. Desktop, which can't twist, says "Add Mirror Lines, top right, for a kaleidoscope" (it listed the five targets before 2026-11-16). No `GUIDE_VERSION` bump.
- **Tests:** "layer switches" in `useSwirlSettings.test.tsx` (default, off/on keeps the count, through 0 stays on, the count switches it on, the KeepingSwitch setters, Reset All, hydration with and without the flag), plus the Mirror undo and drawn-lines tests in `swirlScreen.gesture.test.tsx`.
- Not checked on a device or by eye on web; JS only, so it can ship as an OTA update.

## Android navigation bar and see-through FABs (2026-11-16)

Jay saw two things on Android: a white bar across the bottom, and a white square in the icons. Both reproduced on the Pixel_9 emulator from a local release APK in light mode with 3-button navigation, and both are fixed. `store/google-play.md`, Second run on Android, has the run itself.

- **The white bar was Android's navigation bar scrim.** React Native's edge-to-edge setup leaves `enforceNavigationBarContrast` on, so under 3-button navigation the system paints a 90% white bar (light mode; 50% dark grey in dark mode) behind the buttons, across the bottom of the default black canvas. Gesture navigation draws no scrim, which is why the 2026-11-11 emulator run (gesture navigation, dark mode) never showed it. `app.json` now lists `expo-navigation-bar` (a new dependency) with `enforceContrast: false`, which sets `android:enforceNavigationBarContrast` to false in the app theme. Native: prebuild and a new build, and it moves the fingerprint for iOS too.
- **With no scrim, the buttons need a color of their own:** `components/NavigationBarBridge.tsx`, mounted next to `RootStack` inside both sheet providers in `_layout.tsx`, renders expo-navigation-bar's `<NavigationBar style>` from `navigationBarButtonStyle` (`constants/navigationBar.ts`). While the sheets are open it follows the theme (the bottom sheet is a solid theme surface on Android, where BlurView doesn't blur); otherwise it's light buttons over a dark canvas and dark over a light one, judged by the background colors' average WCAG luminance against 0.179. A best guess: the pattern draws over the background too, so the buttons can be faint in places (on the default look the light buttons fade where they cross a white ring). It renders nothing on iOS and web. JS, but it needs the native module, so it ships with the new build; the fingerprint keeps an OTA from this code away from builds without the module.
- **The white squares were each FAB's own elevation shadow.** react-native-paper elevates every FAB (MD3 level 3, an Android elevation of 9). An off toggle (`GlassToggleFab` on the canvas, `LabeledFab` in the sheets) has a transparent fill so its blur backdrop shows, and Android draws an elevated view's shadow under the whole view, so it showed through the fill as a grey wash with hard-edged white squares around the icon. Plain in light mode; in dark mode the shadow is black on a near-black fill. `seeThroughFabMode()` (`constants/fabTheme.ts`) makes a see-through FAB `mode='flat'` on Android, so it has no elevation. Opaque FABs keep their shadow, and iOS (which shadows a see-through view only around what it draws, the ring and the icon) is unchanged. JS only: on its own it could go out as an OTA, but it's in the same change as the navigation bar.
- **The launcher icon is fine:** in the Pixel launcher's app drawer the adaptive icon is the full spiral in its circle, no square. Not checked on another launcher (Samsung's) or with themed icons.
- **Checked** on the emulator, release APKs before and after, 3-button navigation, light mode: the bar gone, with light buttons over the canvas, and the trigger stack's off toggles clean. **Not checked:** the sheets' toggles (taps from `adb shell input tap` on the trigger stack never opened a sheet on this emulator, before and after alike, so they're covered only by sharing the fixed pattern), the buttons flipping over a light canvas or an open sheet (unit tests only), dark mode, landscape (the 3-button bar moves to a side), a device. The emulator also froze on stale frames after its screen slept (Skia's "EGLConsumer is not attached" in logcat); a cold boot cleared it.
- **Checked on a device (2026-12-16):** Jay's LG Stylo 6 (Android 10, gesture navigation, light mode), from a local release build of the working tree: the trigger stack's and the settings sheet's off toggles are clean (no white squares) and there's no white bar. The 1.1.1 build Jay had from Play (installed 2026-11-16 at 10:08) predates the fix and has no `expo-navigation-bar` in it, so he still saw the squares. Why `adb shell input tap` never opened a sheet: the controls auto-hide after a few seconds, and while hidden the first tap lands on an edge-reveal zone (`edge-reveal-top-right` covers the trigger stack), which only brings them back. Tap once to reveal, then again to open. Still not checked: dark mode, 3-button navigation on a device, landscape.
- **Tests:** `src/__tests__/constants/navigationBar.test.ts`, `src/__tests__/components/NavigationBarBridge.test.tsx`, and `seeThroughFabMode` in `fabTheme.test.ts`.

## Web dev server memory (2026-11-16)

The web dev server (`npx expo start --web`) ran out of memory after a couple dozen page loads, the leak HexFleet found (its CLAUDE.md, "Web dev server memory", has the cause and how it was measured). With `"output": "static"`, Expo 58's dev server runs the whole server bundle again for every page request, and `@rific/updater` before 0.9.1 loaded expo-updates on web, which tied each run to the next, so none were freed. 0.9.1 never loads expo-updates on web, and on `^0.9.1` the server holds.

- **Measured** (20 loads of `/` with `curl`, memory as `top -l 1 -pid <pid> -stats mem` reports it, since resident memory swings with macOS's compression and says little): on 0.9.1 it stayed under 3.9 GB and was back to 2.0 GB idle (not measured on 0.9.0; PuckTastic, set up the same way, died on its 26th load).
- **No Metro shims:** HexFleet also needed a `resolveRequest` in its `metro.config.js` for Skia, whose renderer HexFleet loads during the server render. This app holds without them; if its dev server starts growing again after a change that draws Skia during the server render, that's where to look.
- **Checked in a browser:** the spiral draws with no console errors.

## Metro cache key (2026-11-16)

`metro.config.js` sets Metro's `cacheVersion` to a hash of this app's public config (`getConfig(__dirname, { isPublicConfig: true })`). It's the file's only job, so it isn't boilerplate. On the web, Expo writes the app config into expo-constants as it bundles (what `Constants.expoConfig` reads, the web tab title included), but Metro's cache key leaves the config out, and every app on this Mac shares one cache folder (`$TMPDIR/metro-cache`). So an app on the same package versions as another was served the other's config: Swirlio's dev server showed `<title>Labyrinth</title>` on 2026-11-16, and on 2026-10-14 every exported title read "LightCycles". The key keeps this app's cache apart from the others and refreshes it whenever the config changes (a version bump included), at the cost of one cold bundle after each change.

- The same lines are in HexFleet, Lumber, CardTastic, DuelTastic, PuckTastic, Hangman (`metro.config.cjs`) and Swirlio. Drop them once Expo puts the app config in its own cache key.
- Expo's fingerprint doesn't read Metro config, so this changes no runtime version and needs no native build.
- Checked in Swirlio: with Labyrinth's entries in the cache, its dev server got a key of its own and served its own title and config. In the other apps only loading the config was checked.

## Dependency catch-up (2026-12-16)

Before the first Play production release, in the same native build as the navigation bar fix. `npx expo install --fix`: `expo` 58.1.3, `react-native` 0.88.2, `expo-router` 58.1.0, `react-native-screens` 4.31.0, and the Expo patches held on 2026-11-15 (`expo-dev-client`, `expo-splash-screen`, `expo-updates`, `jest-expo`). Jay's packages to their latest: `@tastic/hud` ^0.46.0, `@tastic/core` ^0.19.0, `@tastic/edge-guard` ^0.2.1, `@tastic/sprites` ^0.5.0, `@rific/drawer` ^0.11.0, `@rific/auto-paper` ^0.16.0, `@rific/feedback-press` ^0.15.0, `@rific/core` ^0.5.2, `@rific/splash-gate` ^0.2.4, `@rific/updater` ^0.9.3. Also `react-native-audio-api` 1.0.2, `react-native-paper` 5.15.5 and in-range dev updates. No source changes were needed: `npm run verify` is green (41 suites, 723 passed, 22 skipped), and the Stylo perf build below ran on it. An Android prebuild and Gradle release build passed, and later the same day an iOS prebuild (`--clean`, so the local `ios/` carries the `com.infinitetoken.Swirlio` bundle ID now) and a Release build for the simulator; `@tastic/edge-guard` 0.2's swizzle line is in the new `AppDelegate.swift`. Not moved: what the SDK pins, TypeScript 7 and ESLint 10 (same reasons as 2026-11-06).

## Performance on an LG Stylo 6 (2026-12-16)

The first Swirlio-specific device check, before the first Play production release, done with Jay's `android-perf-usb` skill: a local Gradle release build as `com.infinitetoken.swirlio.perf` ("Swirlio Perf", profileable, updates off), seeded through a harness bundle with the screenshot looks in `store/seed/looks.json`. The phone has a Helio P35, a PowerVR GE8320, Android 10 and a 1080x2460 screen at 60 Hz. HexFleet's 2026-11 session had glimpsed the same thing (113 ms frames).

| Scenario | What the eye sees | Frame time (median) | UI thread (median) | RenderThread (median) |
|---|---|---|---|---|
| Default look, idle | 25 to 26 fps | 74 ms | 65 ms | 7 ms |
| Default, dragging the pattern | 23 fps | 76 ms | 67 ms | 6 ms |
| Default, idle a minute later | 25 fps | 77 ms | | |
| Flower look (6 mirror lines, alternate colors) | 2 to 4 fps | 620 ms | 613 ms | 5 ms |
| Beads look (150 beads, 3 mirror lines) | 1 to 3 fps | 821 ms | 807 ms | 10 ms |
| Settings sheet open and close, canvas still | 59 fps, no drops | | | |

"What the eye sees" counts frames that actually changed in a screen recording (the Skia surface posts unchanged frames too, so screenrecord's own rate says nothing here). Cold start was about 3.4 s (`am start -W`), memory about 205 MB PSS.

- **Why:** the UI thread, where React Native Skia draws on Android, spends 80 to 90% of its time rasterizing anti-aliased paths on the CPU: Ganesh's `SoftwarePathRenderer` (`GrSWMaskHelper`, `aaa_fill_path` and its blitters) under `RNSkia::PathCmd::draw`. This GPU can't anti-alias arbitrary paths, so every curved shape is filled into a mask on the CPU and uploaded, every frame. On the default look that's the one full-screen stroked spiral (65% of the thread): its path changes only with settings, but `innerTransform` rotates it, so the mask is redrawn every frame. Each kaleidoscope copy draws the whole layer stack again inside its wedge clip, so mirror lines multiply the cost: flower is 12 copies of the pattern, beads 6 copies of the pattern and of every bead bucket (each bucket one big combined path). The main thread was 90 to 98% busy in every profile.
- **What else it delays:** React Native's Android timers run off the UI thread's Choreographer, so on flower and beads every JS timer slips 200 to 700 ms, and touches queue behind 600 to 800 ms frames. Opening a sheet also stalls the JS thread 240 to 330 ms while it mounts (the slide itself stays smooth).
- **Ruled out:** `antiAlias={false}` on the pattern and bead paths (tried in a perf-only bundle, the files put back at once) made it worse: default 11 fps (165 ms on the UI thread), flower 533 ms, beads 2 s a frame, because Ganesh then triangulates the huge paths on the CPU every frame instead. React Native Skia's Android surface has no MSAA option (`android/cpp/rnskia-android/OpenGLContext.h`), so GPU anti-aliasing can't be reached from the app. There's no slowdown over time (the Android 10 elevation-shadow leak the skill warns about): 74 ms, then 77 ms a minute later.
- **Proposed fixes, most visible first** (Jay: fix it before the Play release; 1 and 3 are done, see "Android performance fix" below, 2 isn't):
  1. **Draw the source once a frame and stamp the copies from it.** Render the per-copy layers (pattern and beads) once into an image, then draw each wedge as a convex shape (which the GPU anti-aliases itself) filled with that image through the copy's matrix, or fold the whole kaleidoscope in one runtime shader. The CPU rasterizing drops from 2N times a frame to once, which is most of flower's and beads' cost.
  2. **Cache the pattern as an image while its geometry holds still.** The spiral's path changes only with settings and gestures, and rotation is a matrix: rasterize it once as a white mask (on a CPU surface, as HexFleet's `rasterize`, never `MakeOffscreen`) and draw it each frame with the rotation and the cycling color as a tint. Patterns whose zoom pulses rebuild their path every frame (rings, polygon, star, flower, heart), so they'd still rasterize once a frame.
  3. **Beads as sprites:** draw them with Skia's `Atlas` from one image per shape, instead of one combined path per color bucket.
  iOS shouldn't be hit the same way (Metal anti-aliases paths on the GPU), so these could be Android-only. Measure each with the same perf build before and after.
- **Sleep and wake are fine:** with Swirlio open, sleeping and waking the phone kept it animating. Launching it while the screen was already off (`am start` with the screen asleep) left a white screen and "EGLConsumer is not attached" until the next cold start; a player can't launch it that way, so it's only noted.
- "Swirlio Perf" is left installed on the Stylo for before-and-after runs (`adb uninstall com.infinitetoken.swirlio.perf` to remove it).

## Android performance fix (2026-12-16)

Fixes 1 and 3 from the section above, plus the ripple patterns' path building. Measured on the same Stylo 6 with the same perf build and seeded looks (`store/seed/looks.json`), "UI" being the main thread's median per frame, where Skia draws:

| Look | Before | After |
|---|---|---|
| Default (spiral, no mirror lines) | 25 fps, UI 65 ms | 25 fps, UI 68 ms (unchanged, see below) |
| Flower (6 mirror lines, alternate colors) | 2 to 4 fps, UI 613 ms | 31 fps, UI 49 ms |
| Beads (150 beads, 3 mirror lines) | 1 to 3 fps, UI 807 ms | 25 fps, UI 65 ms |
| Star (4 mirror lines, dashed) | | 30 fps, UI 53 ms |
| Spiral (2 mirror lines, dashed) | | 35 fps, UI 43 ms |

- **The fold** (`components/KaleidoscopeFold.tsx`): the first wedge's content (copy 0, drawn as is) goes once into a layer, a `Group` whose `layer` is an `SkPaint` carrying a runtime shader image filter, and the filter's SkSL folds it into every wedge: each pixel's angle is folded into the first wedge (reflected on odd wedges) and sampled from the layer at the same radius. The CPU rasterizing happens once a frame instead of once per copy.
  - `Skia.ImageFilter.MakeRuntimeShaderWithChildren` with a sample radius, its input a `MakeCrop` (decal) to `foldSourceBounds` (`constants/kaleidoscope.ts`): the window clipped to each wedge, carried back into the first. That makes Skia size the layer to what the fold reads, which can lie off screen (the mirror anchor near a corner), and nothing more.
  - A runtime shader filter works at one pixel per unit, so the layer is scaled up by `PixelRatio` inside and back down outside; without that it draws at one pixel per point.
  - Alternate colors recolor the odd wedges in the shader (the stroke becomes the background color over a foreground fill, as the copies drew it). Beads mustn't be recolored, so with alternate colors on they get a second fold of their own. `mirrorGap` insets each wedge in the shader, with an antialiased edge.
  - Not on the web: React Native Skia's web build doesn't implement `MakeRuntimeShaderWithChildren` or `MakeCrop` (they throw), so the web keeps the copies. Nor at 0 lines, where there's one copy anyway.
  - Against the copies, pixel by pixel (flower frozen, gap 0.15): 0.5% of pixels differ, centered, and 1.4% with the mirror dragged near a corner, all along wedge edges: the fold antialiases them and has no `WEDGE_SEAM_OVERLAP_DEG` overlap.
- **Beads as sprites** (`hooks/useBeadAtlas.ts`, `constants/beadSprites.ts`, `components/layers/BeadLayer.tsx`): every shape in use is drawn once, white, as a fill and as its outline, into a sprite sheet on a CPU surface (`Skia.Surface.Make`, never `MakeOffscreen`; HexFleet found GPU surfaces freed on Hermes's finalizer thread corrupt Ganesh's cache), only when the shapes, size or outline width change. Each frame is one `Atlas` with a fill sprite per bead, then an outline sprite per bead, tinted with `colorBlendMode='modulate'`. Colors go in as ARGB numbers on native (an array costs the native Atlas a property read per channel per sprite) and as `Float32Array`s on the web, which needs them.
- **Ripple shapes scaled, not rebuilt** (`hooks/useRipplePatternGeometry.ts`): Flower, Polygon, Star and Heart built every ripple's points in JavaScript each frame, and handing them to Skia a point at a time (`addPoly`) was about a fifth of the frame. Every shape scales with its radius, so each is now built at four sizes, a quarter apart, when the radius, tightness or side count changes, and each ripple adds a scaled copy of the next size up (`addPath` with a matrix). The side count comes into the hook as `sides`: Reanimated finds a derived value's inputs only in its own closure, not in the closures of functions it calls. Rings still adds circles.
- **What's left:** the default look. Its rotating spiral stroke is rasterized on the CPU every frame (65 ms of the frame). Ganesh keeps a software path mask only when the matrix keeps axis alignment and more than half the path's bounds are on screen (`SoftwarePathRenderer::onDrawPath`, Skia m154), and a turning, full-screen spiral is neither. Fix 2 above is the proposal; see TODO.md.
- **Checked** on the Stylo (the table, screenshots of every look, alternate colors with beads and with the pattern hidden), on the iPhone 18 Pro simulator from a Release build with the seeded bundle swapped in (flower, beads with alternate colors, star; the fold and the sprites draw the same as on Android, at full resolution), and on the web (copies, alternate colors, bead sprites, no console errors). Tests: `foldSourceBounds` in `kaleidoscope.test.ts`, `beadSprites.test.ts`. Not checked by hand: gestures and settings changes on the fold, only seeded looks.

## Before the first Play release (2026-12-29)

- **The pattern mask is off:** `PATTERN_MASKS` in `Spiral.tsx` is `false`, so `usePatternMask` runs no frame callback and every platform draws the path. Its memory isn't settled (TODO.md, Android performance).
- **Dependencies:** `@tastic/hud` ^0.53.0, `@tastic/core` ^0.19.1, `@rific/auto-paper` ^0.19.2, `@rific/drawer` ^0.12.0, `@rific/feedback-press` ^0.15.1, `@rific/updater` ^0.9.4, and `npx expo install --fix` (`expo` 58.1.5, `expo-router` 58.1.2, `expo-updates` 58.0.25, `react-native-worklets` 0.13.3 and patches). No source changes were needed. Native, so it ships in the next build of both platforms. Checked by lint, `tsc`, every test, `expo-doctor` and an Android bundle export; not run on a device, a simulator or the web.
- **The microphone is optional on Android:** `plugins/withOptionalFeatures.js` (as DuelTastic's, HexFleet's and PuckTastic's, for another feature) declares `android.hardware.microphone` not required, or Play hides the app from devices without one. Only Audio Reactive listens: with no microphone, react-native-audio-api's `start()` resolves to an error result rather than throwing, no readings arrive, and the swirl moves as in a silent room. Read in the library's source and in the introspected manifest (`npx expo config --type introspect`), not tried on such a device.
- **`eas submit -p android` goes to Production as a draft** (`eas.json`, as How Big's). What's left in Play Console is at the top of Jay's steps in `store/google-play.md`.

## iPad window buttons (2026-12-29)

In an iPad window (iPadOS 26 and later) the app starts under the system's own close, minimize and full screen dots, which cover the top left corner and take its taps: here, the pause button's. The plain safe area leaves them out; `useSafeAreaInsets({ cornerAdaptation: 'vertical' })` includes them. `src/components/WindowSafeArea.tsx`, just inside `SafeAreaProvider`, moves the safe area's top below them for every screen, the packages' included. It moves only for a difference of 24 points or more, since a full screen app is asked for about 9 for its rounded corners. **So place anything at the top by `useSafeAreaInsets`, never by a fixed number.** The measurements are in HexFleet's notes, where this came from.

- The FABs, the reveal zones and the top sheet already went by the safe area, so the wrapper was the whole fix.
- **Checked** in a Release build on the iPad simulator, portrait: unchanged full screen, and in a window one tap where the pause button sits, below the dots, brought the controls up and paused. Not checked in landscape.
- JavaScript only, so it can go out as an update.

## Asking for a rating (2026-12-30)

`@rific/review-prompt` asks for a store rating after three good moments, three days after the first launch, once a version and 120 days apart. Not released yet, and not seen in a build of this app.

- **What counts here:** there's nothing to win, so it's a minute or more of playing with the canvas while the controls are hidden, reported as they come back (`useControlsVisibility`). Time in the background isn't counted.
- **`usePlayedGoodMoment` (`src/hooks/reviewPrompt.ts`) waits a beat first,** and the controls hiding again before then drops it, so the prompt can't come up under a finger on the canvas.
- **Never from a button, and never a question first** ("Do you like this game?"): Google Play doesn't allow the question, and the system may show nothing.
- **The root layout imports `src/hooks/reviewPrompt.ts`,** since creating the prompt is what notes the day the app was first opened. On the web it does nothing.
- **`expo-store-review` is native,** so this needs a new build: an over-the-air update made after it doesn't reach the builds before it.
