import { useCallback, useEffect, useState } from 'react'

import { controlsAutoHideDelayMs } from '@/constants/swirlSettingsRanges'

import { usePlayedGoodMoment } from './reviewPrompt'
import { useSwirlSettings } from './useSwirlSettings'

// Whether the on-screen controls are showing: hidden after a stretch of doing nothing, brought back from
// an edge, and held up while a sheet or the gesture-target fan is open.
export function useControlsVisibility(groupSheetVisible: boolean) {
  const { settings, setTriggerStackExpanded } = useSwirlSettings()

  const [controlsVisible, setControlsVisible] = useState(true)
  usePlayedGoodMoment(controlsVisible)
  // Bumped by revealControls (an edge hover/press - the only way the controls come back once hidden)
  // - this is what the idle-fade-out effect keys off, so it restarts the countdown to fading away
  // every time the controls come back up.
  const [activityEpoch, setActivityEpoch] = useState(0)

  const hideControls = useCallback(() => {
    setControlsVisible(false)
  }, [])

  // An edge hover/press (EdgeRevealZones) is the main way to bring the controls back once hidden -
  // OnScreenControls' own fanGesture calls this too now (see its own onReveal prop), the moment a
  // press-drag-release on the primary FAB begins, so picking a target is visible even starting from
  // fully hidden rather than a blind haptics-only guess; the idle-hide effect below (gated on
  // gestureFanOpen) keeps it up for the duration of the pick, then fades it back out on its own once
  // released, same as any other reveal. There used to also be a passive path: any gesture-triggered hide
  // would auto-reveal the controls again a couple of seconds later on its own, a leftover from before
  // edge-reveal existed (so controls hidden by a gesture weren't lost for good). Now that edge-reveal
  // covers that, the passive timer was pure downside - since hideControls fires on every ordinary tap
  // too, it meant the controls would silently pop back up ~2s after nearly anything you did, for no
  // visible reason.
  const revealControls = useCallback(() => {
    setControlsVisible(true)
    setActivityEpoch((epoch) => epoch + 1)
  }, [])

  // The top-right EdgeRevealZone's own bonus (see its own onExpandTriggerStack prop comment) - force-
  // expands the trigger stack rather than toggling it, since EdgeRevealZones itself only ever calls this
  // while triggerStackExpanded is already false.
  const expandTriggerStack = useCallback(() => setTriggerStackExpanded(true), [setTriggerStackExpanded])

  // Whether the gesture-target fan (see OnScreenControls' GestureFanItem) is currently spread out -
  // mirrored up from OnScreenControls' own local state (via onGestureFanOpenChange) purely so the
  // idle-fade effect below can see it, and so a canvas tap closes the fan first (useCanvasGestures.ts).
  // The fan's own primary-FAB toggle is still the only thing that ever changes it.
  const [gestureFanOpen, setGestureFanOpen] = useState(false)

  // Fade away again after a long stretch of doing nothing at all, once visible - keyed on activityEpoch
  // so this restarts from a fresh delay every time the controls come back up. Coming back from a hide
  // is always a deliberate gesture, never just waiting: hovering or pressing near an edge (see
  // EdgeRevealZones) is the only way, and doing so also resets this same clock so the controls don't
  // fade out again the instant they've reappeared. Suspended entirely while a sheet is open: reading
  // sliders inside one is exactly the kind of "not touching the FAB row" stretch this timer would
  // otherwise read as idle, and the row is meant to stay put the whole time a sheet is up (see
  // OnScreenControls' Portal) - fading it out from underneath defeats that regardless of how correctly
  // the portal itself is working. Also suspended while the gesture-target fan is open, for the same
  // reason: picking a target is deliberate, "not touching anything" time that shouldn't read as idle
  // either. Closing the fan re-runs this effect and starts a fresh window from that point, same as any
  // other activity would. The delay itself is user-configurable (see settings.controlsAutoHideSpeed's
  // own field comment and controlsAutoHideDelayMs) - null means "off," the settings speed dial's own 0
  // extreme, so the timer just never gets scheduled at all rather than firing with some enormous delay.
  useEffect(() => {
    const delayMs = controlsAutoHideDelayMs(settings.controlsAutoHideSpeed)
    if (!controlsVisible || groupSheetVisible || gestureFanOpen || delayMs == null) return
    const timer = setTimeout(() => setControlsVisible(false), delayMs)
    return () => clearTimeout(timer)
  }, [controlsVisible, activityEpoch, groupSheetVisible, gestureFanOpen, settings.controlsAutoHideSpeed])

  return { controlsVisible, expandTriggerStack, gestureFanOpen, hideControls, revealControls, setGestureFanOpen }
}
