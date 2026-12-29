import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import * as AutoPaper from '@rific/auto-paper'
import { Provider as AutoPaperProvider, useThemeSettings } from '@rific/auto-paper'
import { DrawerProvider } from '@rific/drawer'
import { FeedbackPressProvider, useHapticSettings } from '@rific/feedback-press'
import { setReloadSplash } from '@rific/updater'
import * as ExpoBlur from 'expo-blur'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import React, { useEffect, useMemo } from 'react'
import { Appearance, LogBox, Platform, StyleSheet, useColorScheme } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import * as RNPaper from 'react-native-paper'
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated'
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context'

import { ControlGroupBottomSheetContent } from '@/components/ControlGroupBottomSheetContent'
import { ControlGroupTopSheetContent } from '@/components/ControlGroupTopSheetContent'
import { EdgeGuardBridge } from '@/components/EdgeGuardBridge'
import { GuideHost } from '@/components/GuideHost'
import { NavigationBarBridge } from '@/components/NavigationBarBridge'
import { WindowSafeArea } from '@/components/WindowSafeArea'
import { MONOCHROME_BLACK, MONOCHROME_WHITE } from '@/constants/fabTheme'
import { ControlGroupBottomSheetProvider, ControlGroupProvider, ControlGroupTopSheetProvider, useControlGroupSheetDrawer } from '@/hooks/controlGroups'
import { SpeedRateBridgeProvider } from '@/hooks/speedRateBridge'
import { useReady } from '@/hooks/splashGate'
import { SwirlRandomizeProvider } from '@/hooks/swirlRandomize'
import { SwirlResetProvider } from '@/hooks/swirlReset'
import { useShutterSound, useTypewriterSound } from '@/hooks/useMechanicalSounds'
import { SwirlSettingsProvider, useSwirlSettings } from '@/hooks/useSwirlSettings'

// Held open until every named gate in splashGate.ts reports ready - saved settings hydrating from
// AsyncStorage (see useSwirlSettings' 'persistence' gate) and the MaterialCommunityIcons font every
// on-screen icon renders through (see FontsGate below) - so the first frame we ever paint is the
// real one instead of defaults-then-a-sudden-jump, or icons popping in a moment late.
SplashScreen.preventAutoHideAsync()
// An OTA update restarts the app behind its splash (app.json's splash images), not expo-updates' white loading
// screen. @rific/updater takes the colors from app.json itself.
setReloadSplash({ image: require('../../assets/images/light-splash.png'), darkImage: require('../../assets/images/dark-splash.png') })

// Monochrome to match the swirl itself (black/white by default) rather than a stock accent hue -
// black on the light background, white on the dark one, so the controls always read clearly instead
// of risking a black-on-near-black (or white-on-near-white) FAB. The theme package's "seed color"
// only sets the accent once; it doesn't itself react to a live OS appearance change (only the base
// light/dark colors do), so this bridges the two using the package's own public settings API rather
// than touching the shared package.
//
// Keyed on the settings' own resolved appearance, not the raw OS scheme directly: once the user can
// override appearance to 'light' or 'dark' regardless of the device's own setting (see
// SettingsDrawerContent's AppearancePicker), trusting scheme alone here would force the *wrong*
// monochrome accent whenever that override disagrees with the OS - e.g. an explicit 'dark' pick on a
// light-mode device would still compute black (from scheme), landing black-on-black against the
// resulting dark background. 'system' is the only case where the OS scheme is what actually decides.
function MonochromeThemeBridge() {
  const scheme = useColorScheme()
  const { settings, set } = useThemeSettings()
  const isDark = settings.appearance === 'system' ? scheme === 'dark' : settings.appearance === 'dark'

  useEffect(() => {
    set({ color: isDark ? MONOCHROME_WHITE : MONOCHROME_BLACK })
  }, [isDark, set])

  return null
}

// Loads the icon font every MdIcon (and every react-native-paper icon) renders through, and reports
// into the shared splash gate once it resolves - without this, MaterialCommunityIcons has
// historically been loaded lazily on first use, letting the splash hide before the font is ready and
// icons pop in blank-then-glyph a moment later. Rendered outside SwirlSettingsProvider (nothing here
// depends on it) so the font load can run in parallel with settings hydration rather than after it.
// A font that fails opens the gate too: missing icons, rather than a splash that never leaves.
function FontsGate() {
  const [fontsLoaded, fontsError] = useFonts(MaterialCommunityIcons.font)
  useReady('fonts', fontsLoaded || fontsError !== null)
  return null
}

// Bridges the persisted hapticsEnabled setting into @rific/feedback-press's own runtime context -
// every haptic call site in the app (manual useVibration() calls and every auto-haptic FAB/button)
// already gates on HapticSettingsContext.settings.vibrate, so this is the only place the toggle
// needs to be wired in. Same shape as MonochromeThemeBridge above: read one context, push into
// another's setter in an effect.
function HapticsSettingsBridge() {
  const { settings } = useSwirlSettings()
  const { set } = useHapticSettings()

  useEffect(() => {
    set({ vibrate: settings.hapticsEnabled })
  }, [settings.hapticsEnabled, set])

  return null
}

// Wraps FeedbackPressProvider (rather than a HapticsSettingsBridge-style child pushing into a
// settable context) because SoundContext has no such setter - FeedbackPressProvider's own `sound`
// prop is a plain, always-live React prop (see its SoundContext.Provider value={sound ?? EMPTY_SOUND}),
// unlike `initialValue`, which only ever seeds vibrate once. That means whatever computes `sound`
// has to sit above FeedbackPressProvider in the tree, which in turn has to sit below
// SwirlSettingsProvider to read useSwirlSettings() - hence this wrapper taking over
// FeedbackPressProvider's own spot in RootLayout below, one level further in than before.
// playTypewriter/playShutter self-gate on settings.soundEnabled already (see
// useMechanicalSounds.ts) - same "caller doesn't check the setting" shape medium()/selection() give
// HapticsSettingsBridge above, so this never needs its own soundEnabled branch the way
// Expo-Starter's own FeedbackBridge does.
function FeedbackSoundBridge({ children }: { children: React.ReactNode }) {
  const playTypewriter = useTypewriterSound()
  const playShutter = useShutterSound()
  const sound = useMemo(() => ({ selection: playTypewriter, notification: playShutter }), [playTypewriter, playShutter])

  return (
    <FeedbackPressProvider initialValue={{ vibrate: true }} paper={RNPaper} sound={sound}>
      <HapticsSettingsBridge />
      {children}
    </FeedbackPressProvider>
  )
}

// The one screen's status bar, set as screen options rather than a <StatusBar> component: an app
// linked against the iOS 27 SDK can't hide the bar app-wide any more, so app.json's infoPlist turns on
// UIViewControllerBasedStatusBarAppearance and each screen sets it (react-native-screens only applies
// these options with that key on, and with it on every React Native <StatusBar> logs an error).
// Immersive by default (a full-screen canvas, not a document to scroll past a status bar), surfaced
// only while a control sheet is up so the clock/battery don't fight the art the rest of the time.
// isVisible (not isOpen) tracks the sheets' own slide-out, not controlsVisible/EdgeRevealZones' idle
// fade.
function RootStack() {
  const { isVisible: groupSheetVisible } = useControlGroupSheetDrawer()
  return <Stack screenOptions={{ headerShown: false, statusBarHidden: !groupSheetVisible, statusBarAnimation: 'fade' }} />
}

export default function RootLayout() {
  if (__DEV__ && Platform.OS === 'web') {
    LogBox.ignoreLogs(['Animated: `useNativeDriver` is not supported because the native animated module is missing.'])
  }
  // ReducedMotionConfig's own dev-only notice, on every launch - the override below is deliberate
  if (__DEV__) {
    LogBox.ignoreLogs(['Reduced motion setting is overwritten'])
  }

  // A plain (non-reactive) read here, not the useColorScheme hook - this only seeds the very first
  // paint, avoiding a flash of the old accent color before MonochromeThemeBridge's effect runs; the
  // provider's initialValue is a one-time lazy-init and ignores prop changes after that, so live
  // updates already have to go through the bridge above regardless.
  const initialScheme = Appearance.getColorScheme()

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* Every withSpring/withTiming in the app (and in the fleet packages: the sheets, the FAB fan)
      animates even with the system's Reduce Motion on. Reanimated's default under Reduce Motion skips
      an animation straight to its end value, so the long-press pull, every drag's catch-up, the snap
      home and the sheets all teleported instead of moving, in an app whose whole point is smooth
      motion (and whose ambient rotation and physics never honored the setting anyway, so nothing was
      actually calmer, just jumpier). useReducedMotion still reads the system setting, so the guide's
      own reduced-motion art (GuideArt, @tastic/hud's SwipeHint) is unaffected. */}
      <ReducedMotionConfig mode={ReduceMotion.Never} />
      {/* initialMetrics seeds the very first paint with the native module's synchronously-cached
      frame/insets instead of {top:0,...} - react-native-safe-area-context's own documented fix for
      the first-render-zero-insets race. Without it, anything reading insets.top/insets.bottom on
      mount (ControlGroupTopSheetContent's paddingTop, OnScreenControls' trigger-stack/dice-FAB
      top offset, both sheets' contentSize height measurement) can measure/position itself against a
      transient zero before the real frame lands. On a notch/Dynamic-Island device that shows up far
      more obviously for the top inset (~47-59px) than the bottom (~0-34px, often genuinely ~0), and
      the race is far more likely to actually be hit on a fast-starting release/Hermes JS bundle
      (preview/production builds) than over Metro during dev, where bundle eval is slow enough that
      the native frame usually already landed before first paint. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <WindowSafeArea>
          <FontsGate />
          <SwirlSettingsProvider>
            <EdgeGuardBridge />
            {/* Wraps AutoPaperProvider (not the reverse - see git history), rather than nested inside
          it: AutoPaperProvider renders react-native-paper's own Provider internally, which mounts a
          PortalHost near its own root - react-native-paper's Portal (used by OnScreenControls' trigger
          stack while a sheet is open, and by @rific/auto-paper's own Dialog) renders its content as a
          child of THAT PortalHost in the fiber tree, not as a child of wherever <Portal> was written.
          With FeedbackPressProvider nested inside AutoPaperProvider, portaled content sat outside
          FeedbackPressProvider's own subtree entirely, so useFeedbackPressPaper() saw no injected `paper`
          there and every feedback-press Paper wrapper (FAB, etc.) silently rendered its bare-RN
          fallback - letters instead of icons - the instant its content got portaled. Hoisting
          FeedbackPressProvider above AutoPaperProvider makes it an ancestor of PortalHost too, so
          portaled content stays inside its context regardless of where react-native-paper decides to
          mount the host. FeedbackPressProvider itself has no dependency on AutoPaperProvider being an
          ancestor (paper is a static import, not read from AutoPaper's own context), so this reorder
          is free. */}
            <FeedbackSoundBridge>
              {/* statusBar={false}: RootStack sets the bar per screen instead (see its comment). */}
              <AutoPaperProvider statusBar={false} initialValue={{ appearance: 'system', color: initialScheme === 'dark' ? MONOCHROME_WHITE : MONOCHROME_BLACK }} expoBlur={ExpoBlur}>
                <MonochromeThemeBridge />
                <DrawerProvider autoPaper={AutoPaper}>
                  <SwirlResetProvider>
                    <SwirlRandomizeProvider>
                      <ControlGroupProvider>
                        {/* SwirlScreen (the Stack's own screen) and ControlGroupBottomSheetContent are siblings
                      here, not ancestor/descendant - see speedRateBridge.tsx's own comment for why the 6 speed
                      sliders living in the latter need this bridge to reach rate SharedValues owned by the
                      former. */}
                        <SpeedRateBridgeProvider>
                          {/* enabled={false} on both: these two sheets only ever open via their own trigger FABs
                        (see OnScreenControls' openGroup) - @rific/drawer's own edge-swipe-to-open gesture isn't a
                        feature this app uses. enabled only gates DrawerEdgeSwipe itself (see createDrawer.tsx),
                        so open()/close() (and every trigger FAB that calls them) are completely unaffected; this
                        just removes the swipe gesture's own always-on 24px hit-band along the true top/bottom
                        edges, which otherwise sits above (and steals touches from) any FAB placed within it. */}
                          {/* GuideHost also mounts the first-launch PhotosensitivityWarning, so it can hold the
                        how-to-play guide back until that's cleared. Wraps both sheet providers, not just the
                        Stack: the Settings sheet's "How to Play" FAB renders inside the top sheet's own
                        provider, which would otherwise sit outside GuideProvider's context. */}
                          <GuideHost>
                            <ControlGroupTopSheetProvider content={<ControlGroupTopSheetContent />} enabled={false}>
                              <ControlGroupBottomSheetProvider content={<ControlGroupBottomSheetContent />} enabled={false}>
                                <NavigationBarBridge />
                                <RootStack />
                              </ControlGroupBottomSheetProvider>
                            </ControlGroupTopSheetProvider>
                          </GuideHost>
                        </SpeedRateBridgeProvider>
                      </ControlGroupProvider>
                    </SwirlRandomizeProvider>
                  </SwirlResetProvider>
                </DrawerProvider>
              </AutoPaperProvider>
            </FeedbackSoundBridge>
          </SwirlSettingsProvider>
        </WindowSafeArea>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#000000',
    flex: 1
  }
})
