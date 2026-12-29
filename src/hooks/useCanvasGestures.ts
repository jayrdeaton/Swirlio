import { callWorkletCallback, useWorkletCallback } from '@rific/core'
import { useCallback } from 'react'
import { Gesture } from 'react-native-gesture-handler'
import { scheduleOnRN } from 'react-native-worklets'

import { CanvasPinchOptions, useCanvasPinch } from './useCanvasPinch'
import { CanvasTwistOptions, useCanvasTwist } from './useCanvasTwist'
import { useEpicenter } from './useEpicenter'
import { useParticleField } from './useParticleField'
import { useSwirlSettings } from './useSwirlSettings'

const LONG_PRESS_MS = 400

type CanvasGesturesOptions = Omit<CanvasPinchOptions & CanvasTwistOptions, 'jsBridge'> &
  Pick<ReturnType<typeof useEpicenter>, 'longPressGesture' | 'panGesture'> &
  Pick<ReturnType<typeof useParticleField>, 'particleGatherGesture' | 'particlePanGesture'> & {
    closeControlGroupSheet: () => void
    gestureFanOpen: boolean
    groupSheetOpen: boolean
    medium: () => void
    nextPattern: () => void
    setAudioRotationReversed: (update: (reversed: boolean) => boolean) => void
    setGestureFanOpen: (open: boolean) => void
    swapColorsWithFeedback: () => void
    trySnapMirrorRotation: () => void
    trySnapPatternRotation: () => void
  }

// Every gesture on the canvas, composed: the taps and the two-finger long press built here, the pinch
// (useCanvasPinch.ts) and twist (useCanvasTwist.ts), and the one-finger drags and holds that useEpicenter.ts
// and useParticleField.ts own.
export function useCanvasGestures({ activeTargets, basePulse, bounceFriction, closeControlGroupSheet, cropRadius, gestureFanOpen, gravity, groupSheetOpen, hideControls, holeRadius, longPressGesture, manualPulseOffset, medium, mirrorGap, nextPattern, panGesture, particleGatherGesture, particlePanGesture, particleSize, reversed, selection, setAudioRotationReversed, setGestureFanOpen, strokeWidth, swapColorsWithFeedback, tightness, trySnapMirrorRotation, trySnapPatternRotation }: CanvasGesturesOptions) {
  const { setBounceFriction, setCropRadius, setGravity, setHoleRadius, setMirrorAlternateColors, setMirrorGap, setMirrorLines, setMirrorRotationSpeed, setParticleCount, setParticleSize, setRotationSpeed, setStrokeWidth, setTightness, setZoomSpeed } = useSwirlSettings()

  // A tap always swaps colors now - the controls row fades out on its own after its own configurable
  // delay (see the idle-fade effect in useControlsVisibility.ts) instead of being spent dismissing
  // chrome, so there's no longer a "first tap hides, second tap swaps" split to preserve here. Only the
  // gesture-target fan and an open group sheet still take priority: those are their own chrome that a
  // canvas tap should close first, same "press away" dismissal as before, rather than closing them and
  // swapping colors underneath in the same tap. Recentring used to also live here (a tap near the
  // epicentre/mirror anchor), but that's gone now - see resetPattern/resetMirror in useResetActions.ts
  // for where it moved, and why a proximity tap was a bad way to reach it in the first place (there's no
  // fixed visual marker for either point once the pattern is mirrored, so "near" was a guess).
  const handleCanvasTap = useCallback(() => {
    if (gestureFanOpen) {
      setGestureFanOpen(false)
      return
    }
    if (groupSheetOpen) {
      closeControlGroupSheet()
      return
    }
    swapColorsWithFeedback()
  }, [closeControlGroupSheet, gestureFanOpen, groupSheetOpen, setGestureFanOpen, swapColorsWithFeedback])

  // The two-finger long press's action: hard-stops whichever signed speed(s) are currently active and
  // snaps their orientation to the nearest valid angle if it's close enough (see trySnapPatternRotation/
  // trySnapMirrorRotation in useSwirlRotation.ts) - the deliberate, explicit counterpart to a slow
  // release doing the same thing (see applyPatternRotationRelease/applyMirrorRotationRelease there), for
  // whenever you want to kill an ongoing spin outright rather than coast it down by hand. 'gravity' has
  // nothing to stop here (its own strength slider isn't a speed the way rotation/zoom are), so it has no
  // branch of its own.
  //
  // Also unconditionally flips audioRotationReversed on the pattern branch, exactly as this gesture
  // always did before it meant "stop" - audio-reactive mode's own rotation speed is always non-negative
  // on its own (mapped straight from treble), so there's no settings value here for a stop to actually
  // zero, and flipping audioRotationReversed is the only way this gesture (or anything else) can still
  // change which way audio-reactive rotation spins. Kept unconditional (not gated on audio-reactive
  // currently being on) so it's pre-armed the same way it always was - see useAudioRotationReversed.ts.
  // mirror rotation has no independent lever to flip while audio-reactive, since
  // effectiveMirrorRotationSpeed is already always the negation of effectiveRotationSpeed then (see
  // computeEffectiveSwirlValues), so the pattern branch already covers the mirror's effective speed too.
  const stopAndSnapGesture = useCallback(() => {
    if (activeTargets.has('pattern')) {
      setRotationSpeed(0)
      setZoomSpeed(0)
      setAudioRotationReversed((prev) => !prev)
      trySnapPatternRotation()
    }
    if (activeTargets.has('mirror')) {
      setMirrorRotationSpeed(0)
      trySnapMirrorRotation()
    }
    medium()
  }, [activeTargets, medium, setAudioRotationReversed, setMirrorRotationSpeed, setRotationSpeed, setZoomSpeed, trySnapMirrorRotation, trySnapPatternRotation])

  // The gestures below are rebuilt every render and call back to JS only through this one key:
  // react-native-worklets keeps a native strong reference to every scheduleOnRN target for as long as the
  // calling worklet's copy lives, so handing it this component's own callbacks would pin the component
  // forever (see @rific/core's useWorkletCallback).
  type JsBridgeCall = 'hideControls' | 'selection' | 'setTightness' | 'setMirrorGap' | 'setGravity' | 'setCropRadius' | 'setParticleSize' | 'setMirrorAlternateColors' | 'medium' | 'setMirrorLines' | 'setParticleCount' | 'setStrokeWidth' | 'setBounceFriction' | 'setHoleRadius' | 'handleCanvasTap' | 'stopAndSnapGesture' | 'nextPattern'
  const jsBridge = useWorkletCallback((name: JsBridgeCall, value?: number | boolean) => {
    switch (name) {
      case 'hideControls':
        return hideControls()
      case 'selection':
        return selection()
      case 'medium':
        return medium()
      case 'handleCanvasTap':
        return handleCanvasTap()
      case 'stopAndSnapGesture':
        return stopAndSnapGesture()
      case 'nextPattern':
        return nextPattern()
      case 'setTightness':
        return setTightness(value as number)
      case 'setMirrorGap':
        return setMirrorGap(value as number)
      case 'setGravity':
        return setGravity(value as number)
      case 'setCropRadius':
        return setCropRadius(value as number)
      case 'setParticleSize':
        return setParticleSize(value as number)
      case 'setMirrorAlternateColors':
        return setMirrorAlternateColors(value as boolean)
      case 'setMirrorLines':
        return setMirrorLines(value as number)
      case 'setParticleCount':
        return setParticleCount(value as number)
      case 'setStrokeWidth':
        return setStrokeWidth(value as number)
      case 'setBounceFriction':
        return setBounceFriction(value as number)
      case 'setHoleRadius':
        return setHoleRadius(value as number)
    }
  })

  const { canvasRef, pinchGesture } = useCanvasPinch({ activeTargets, basePulse, cropRadius, gravity, hideControls, jsBridge, manualPulseOffset, mirrorGap, particleSize, reversed, selection, tightness })
  const rotationGesture = useCanvasTwist({ activeTargets, bounceFriction, holeRadius, jsBridge, strokeWidth })

  // maxDistance matters a lot more here than it looks: RNGH's Tap gesture has NO distance limit by
  // default (unlike Pan, which already has a small built-in touch-slop threshold), so without this, a
  // full drag of the epicentre across the screen still counts as a completed "tap" the instant the
  // finger lifts - running handleCanvasTap (a stray colour swap) right on top of whatever the drag
  // itself just did. Keeping it tight and explicit is what actually makes tap and drag mutually
  // exclusive, rather than both firing off the same touch.
  const TAP_MAX_DISTANCE = 10

  // No double-tap to share this screen's real estate with anymore - that used to mean every single
  // tap had to sit through requireExternalGestureToFail, waiting out the platform's double-tap window
  // (500ms on web, 200ms on Android) before the colour swap was allowed to fire. Now that the Play/
  // pause FAB covers pausing, a tap can resolve the instant it lifts.
  const tapGesture = Gesture.Tap()
    .maxDistance(TAP_MAX_DISTANCE)
    .onEnd((_event, success) => {
      if (!success) return
      scheduleOnRN(callWorkletCallback, jsBridge, 'handleCanvasTap')
    })

  const twoFingerLongPressGesture = Gesture.LongPress()
    .numberOfPointers(2)
    .minDuration(LONG_PRESS_MS)
    .onStart(() => {
      // stopAndSnapGesture already fires its own medium() haptic internally, so nothing extra is needed here.
      scheduleOnRN(callWorkletCallback, jsBridge, 'stopAndSnapGesture')
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })

  const twoFingerTapGesture = Gesture.Tap()
    .minPointers(2)
    .maxDistance(TAP_MAX_DISTANCE)
    .onEnd((_event, success) => {
      if (!success) return
      scheduleOnRN(callWorkletCallback, jsBridge, 'nextPattern')
      // Same reasoning as the freeze long-press above: kept separate from nextPattern so the
      // next-pattern FAB (which calls nextPattern directly) doesn't also hide the controls.
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })

  // The canvas's own one-finger long press (useEpicenter.ts's longPressGesture - pulls whichever
  // point(s) are active to wherever you're pressing, ready to drag from there) gets first dibs over
  // the plain tap, same reasoning as the two-finger family below: it's time-based, so a held touch
  // should always win over a tap, and Exclusive is what stops a long press that resolves into a quick,
  // still release from also firing the canvas's own colour-swap tap underneath it.
  const oneFingerGesture = Gesture.Exclusive(longPressGesture, tapGesture)
  // The two-finger family is its own Exclusive chain, kept separate from the one-finger one above: a
  // shared chain would make a plain tap wait for the two-finger gestures to fail before the colour
  // swap lands.
  const twoFingerGesture = Gesture.Exclusive(twoFingerLongPressGesture, twoFingerTapGesture)
  // particlePanGesture/particleGatherGesture are siblings watching the same physical touch as every
  // other one-finger recognizer here, not exclusive with any of them - see useParticleField.ts's own
  // top comment for why this needs no new exclusivity relationships: useEpicenter's own panGesture/
  // longPressGesture are already confirmed inert while 'particles' is the active target (every one of
  // their own target-membership checks stays false), and a real drag/hold past tapGesture's own
  // threshold already makes it fail on its own terms regardless of how many other Pan/LongPress
  // recognizers are also watching.
  const composedGesture = Gesture.Simultaneous(panGesture, pinchGesture, rotationGesture, oneFingerGesture, twoFingerGesture, particlePanGesture, particleGatherGesture)

  return { canvasRef, composedGesture }
}
