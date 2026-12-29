import { useCallback } from 'react'

import { defaultSettings } from '@/constants/swirlSettingsRanges'

import { useRegisterSwirlReset } from './swirlReset'
import { GestureTarget, gestureTargetOrFallback } from './useEpicenter'
import { useLookHistory } from './useLookHistory'
import { useSwirlSettings } from './useSwirlSettings'

type ResetActionsOptions = Pick<ReturnType<typeof useLookHistory>, 'captureExtraResetFields' | 'pushHistory'> & {
  activeTargets: Set<GestureTarget>
  recenterMirror: () => void
  recenterPattern: () => void
  resetGravityPosition: () => void
  resetMirrorRotation: () => void
  resetRotation: () => void
  selection: () => void
  setActiveTargets: (targets: Set<GestureTarget>) => void
}

// Putting things back: each layer's own Reset (handed to the sheets through swirlReset.tsx), the transport
// row's Reset All, and the Pause button's recenter-everything.
export function useResetActions({ activeTargets, captureExtraResetFields, pushHistory, recenterMirror, recenterPattern, resetGravityPosition, resetMirrorRotation, resetRotation, selection, setActiveTargets }: ResetActionsOptions) {
  const { resetSettings } = useSwirlSettings()

  // What each sheet's own "Reset" button calls (see ControlGroupTopSheetContent) - rotation and
  // position together, not just rotation: a tap-to-recenter gesture used to cover position on its
  // own, but that had no fixed visual marker to aim at once the pattern was mirrored (you can't tell
  // where the epicentre is just by looking), so it's gone, and this button is now the one findable way
  // to reach either half. Bundled into one action rather than two separate buttons since there's no
  // real use for "just rotation" or "just position" on their own - square the pattern back up always
  // means both at once.
  const resetPattern = useCallback(() => {
    resetRotation()
    recenterPattern()
  }, [recenterPattern, resetRotation])
  const resetMirror = useCallback(() => {
    resetMirrorRotation()
    recenterMirror()
  }, [recenterMirror, resetMirrorRotation])
  useRegisterSwirlReset(resetPattern, resetMirror, resetGravityPosition)

  // Long-press on the transport row's skip-previous FAB (see OnScreenControls) - the same three calls
  // as the settings drawer's own "Reset All" button (see ControlGroupTopSheetContent's 'settings'
  // branch), reachable without opening that sheet at all: every persisted look/tuning setting (colors,
  // stroke width, dash style, and so on) via
  // resetSettings - which already carries over audioReactiveEnabled/shakeEnabled/showLabels/
  // tiltEnabled/followSpeed/controlsAutoHideSpeed/triggerStackExpanded rather than resetting them (see
  // resetSettings' own comment: 'Reset All' is scoped to visual items, not device-capability toggles,
  // chrome/interface preferences, or interaction feel), and never touches
  // themeSettings (appearance/blur), a separate persisted store this screen doesn't own at all.
  // pushHistory first so a "back" after an accidental long-hold restores the whole look this just
  // wiped, in one step - same as every other hot key, see pushHistory's own comment. Passes
  // captureExtraResetFields() along too (no other pushHistory caller does): resetSettings resets far
  // more of SwirlSettings than Look's own 16 fields cover - the speed sliders, fixedSpacing,
  // micSensitivity - so without this, "back" would restore the *look* correctly but silently leave
  // those extra fields stuck at their just-reset defaults.
  //
  // Reset All leaves only Pattern and Mirror (at 0 lines) switched on (the layer values go back to
  // defaultSettings), so an active Particles or Gravity target moves to Pattern here, the same move
  // closing a sheet makes (see the sheet override in useGestureTargets.ts), since the transport row's
  // hold never opens one.
  const resetAllSettings = useCallback(() => {
    pushHistory(captureExtraResetFields())
    resetSettings()
    resetPattern()
    resetMirror()
    const current = [...activeTargets][0]
    const next = gestureTargetOrFallback(current, defaultSettings)
    if (next !== current) setActiveTargets(new Set([next]))
  }, [activeTargets, captureExtraResetFields, pushHistory, resetMirror, resetPattern, resetSettings, setActiveTargets])

  // Long-press bonus on the corner Pause/Play FAB (see OnScreenControls' pauseFab) - recentres AND
  // reorients every point unconditionally, not just whichever gesture target(s) happen to be active.
  // Pause already means "stop everything at
  // once" regardless of mode (see frozen's own comment in useEffectiveSwirlValues.ts), so its long press
  // reads the same way: put everything back, not just whatever's currently selected. Position/rotation
  // resets only - same ephemeral-state-only scope resetPattern/resetMirror/resetGravityPosition already
  // have on their own, so this never touches a persisted setting (or pushes undo history) the way
  // resetAllSettings does.
  const recenterEverything = useCallback(() => {
    resetPattern()
    resetMirror()
    resetGravityPosition()
    selection()
  }, [resetGravityPosition, resetMirror, resetPattern, selection])

  return { recenterEverything, resetAllSettings }
}
