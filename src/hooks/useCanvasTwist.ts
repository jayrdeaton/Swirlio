import { callWorkletCallback } from '@rific/core'
import { Gesture } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { clamp } from '@/constants/clamp'
import { MAX_MIRROR_LINES, MIN_MIRROR_LINES } from '@/constants/kaleidoscope'
import { MAX_BOUNCE_FRICTION, MAX_HOLE_RADIUS, MAX_PARTICLE_COUNT, MAX_STROKE_WIDTH, MIN_BOUNCE_FRICTION, MIN_HOLE_RADIUS, MIN_PARTICLE_COUNT, MIN_STROKE_WIDTH } from '@/constants/swirlSettingsRanges'

import { GestureTarget } from './useEpicenter'
import { useSwirlSettings } from './useSwirlSettings'
import { SwirlSharedValues } from './useSwirlSharedValues'

// The twist/rotation gesture's own job now: "Focus" rather than spin - see rotationGesture's own
// comment for the full reasoning. How many degrees of twist move the pattern's own line thickness
// (strokeWidth) through its whole range - live 1:1-tracked the same way every pinch-driven value
// (useCanvasPinch.ts) is, just keyed off event.rotation (radians, converted to degrees) instead of event.scale.
// 180° (a comfortable half-turn) sweeps the whole MIN_STROKE_WIDTH..MAX_STROKE_WIDTH range; retune by
// feel on a real device, same disclaimer as every other gesture-derived scale in this file.
const ROTATION_DEGREES_TO_STROKE_WIDTH_SCALE = (MAX_STROKE_WIDTH - MIN_STROKE_WIDTH) / 180
// The same twist/Focus gesture's gravity-mode job: pairs with the gravity-targeting pinch
// (strength, useCanvasPinch.ts) the way pattern's own pinch+twist pair (zoom+density) already do - twist
// dials friction live while pinch dials strength, so both of gravity's two numbers sit under one
// two-finger gesture. Continuous, not click-stop, the same shape as tightness (useCanvasPinch.ts, not
// mirrorLines' discrete dial): bounceFriction is a smooth 0..5 range with a meaningful in-between, same
// as tightness. 180° sweeps the whole MIN_BOUNCE_FRICTION..MAX_BOUNCE_FRICTION range; retune by feel on a
// real device, same disclaimer as every other gesture-derived scale in this file.
const ROTATION_DEGREES_TO_FRICTION_SCALE = -(MAX_BOUNCE_FRICTION - MIN_BOUNCE_FRICTION) / 180
// The crop target's own Focus job: holeRadius, live 1:1-tracked the same continuous way tightness/
// bounceFriction are - a plain scrub, no click-stops needed (unlike mirrorLines below), pairing with
// the crop-targeting pinch's own cropRadius control the same way gravity's pinch+twist pair (strength+
// friction) already does. Same 180°-sweeps-the-whole-range calibration as every other continuous twist
// value above; retune by feel on a real device, same disclaimer as every other gesture-calibration
// constant in this file.
const ROTATION_DEGREES_TO_HOLE_RADIUS_SCALE = (MAX_HOLE_RADIUS - MIN_HOLE_RADIUS) / 180
// The same twist/Focus gesture's mirror-mode job: dial mirrorLines up/down a whole step per this many
// degrees of twist, like a click-stop dial rather than a smooth scrub - mirrorLines is a whole-number
// count with no meaningful "in between" (see PINCH_SCALE_TO_MIRROR_GAP_SCALE's own comment on the
// same distinction), so unlike density this steps discretely, live, with its own haptic tick per step
// (see rotationGesture's onUpdate) rather than a continuous drag. 30° per line means a full lap
// crosses the whole MIN_MIRROR_LINES..MAX_MIRROR_LINES range with room to spare; retune by feel.
// Dialing past 0 doesn't dead-end at the boundary either - see rotationGesture's own
// mirrorLinesBelowZero comment for the "bonus gear" that keeps counting from there.
const ROTATION_DEGREES_PER_MIRROR_LINE = 30
// The particles target's own Focus job: particleCount, dialed like mirrorLines' own click-stop dial
// rather than scrubbed continuously - a bead count is a whole number with no meaningful "in between,"
// the same category as mirrorLines (see ROTATION_DEGREES_PER_MIRROR_LINE's own comment on that
// distinction). A much coarser step than mirrorLines' own 30°/line: MAX_PARTICLE_COUNT is roughly 25x
// MAX_MIRROR_LINES, so reusing that same step size would take an unreasonably long twist to reach the
// top of the range - this steps 5 particles at a time instead of 1, so the same rough twist distance
// covers a comparably-sized fraction of its own, much larger range. Retune by feel on a real device,
// same disclaimer as every other gesture-calibration constant in this file.
const ROTATION_DEGREES_PER_PARTICLE_COUNT_STEP = 6
const PARTICLE_COUNT_STEP = 5

export type CanvasTwistOptions = Pick<SwirlSharedValues, 'bounceFriction' | 'holeRadius' | 'strokeWidth'> & {
  activeTargets: Set<GestureTarget>
  // useCanvasGestures.ts's key: the only way these worklets may call back to JS
  jsBridge: string
}

// The twist/rotation gesture's job is Focus now, not "spin the pattern": rotationSpeed/
// mirrorRotationSpeed live on the canvas's own outer-field drag instead (see useEpicenter.ts). Pattern
// gets a live, continuous line-thickness scrub; mirror gets a discrete, click-stop dial over
// mirrorLines; gravity gets a live, continuous friction scrub, pairing with the gravity-targeting
// pinch's own strength control - each reuses the same physical twist, mapped independently per active
// target, the same shape every other canvas gesture already uses.
export function useCanvasTwist({ activeTargets, bounceFriction, holeRadius, jsBridge, strokeWidth }: CanvasTwistOptions) {
  const { settings } = useSwirlSettings()

  // Captured at Focus-gesture-start the same way startTightness/startBounceFriction are, for the crop
  // target's own twist-driven holeRadius (see ROTATION_DEGREES_TO_HOLE_RADIUS_SCALE's own comment).
  const startHoleRadius = useSharedValue(0)
  // Captured at Focus-gesture-start (rotationGesture's onStart) instead - see
  // ROTATION_DEGREES_TO_STROKE_WIDTH_SCALE's own comment for why line thickness lives on the twist
  // now, not the pinch.
  const startStrokeWidth = useSharedValue(0)
  // Captured at Focus-gesture-start the same way startTightness is - the gravity-targeting twist
  // below reads this for its own starting friction, see ROTATION_DEGREES_TO_FRICTION_SCALE's own
  // comment.
  const startBounceFriction = useSharedValue(0)
  // Mirror's own Focus target: the mirrorLines count the twist started from, and the count it's
  // currently live-dialed to - two separate values (not just one "start" the way startTightness is)
  // because mirrorLines steps discretely rather than tracking continuously, so onUpdate needs to know
  // the *last already-applied* step to detect crossing into a new one, not just the gesture's origin.
  // See ROTATION_DEGREES_PER_MIRROR_LINE's own comment for the full mechanism.
  const startMirrorLines = useSharedValue(0)
  const mirrorLinesLive = useSharedValue(0)
  // Whether continuing to dial mirrorLines down past 0 has crossed into the "bonus gear" - see
  // rotationGesture's own comment. Seeded from mirrorAlternateColors' own current value every gesture
  // (not hardcoded false) via startMirrorLinesBelowZero below, so a fresh twist that starts already
  // past zero picks up exactly where the last one left off instead of assuming it's starting fresh
  // above zero - otherwise continuing to twist the same direction across a release-and-regrab would
  // immediately read as a brand new crossing and flip alternate colors straight back off. Flipped each
  // time the raw count crosses the zero line in either direction, live during the hold.
  // mirrorAlternateColorsLive is the mirrorAlternateColors value being flipped - mirrored into a
  // SharedValue for the same reason mirrorLinesLive is: the gesture needs to flip it repeatedly within
  // one hold without waiting on a re-render to see its own previous flip.
  const mirrorLinesBelowZero = useSharedValue(false)
  // Snapshot of mirrorLinesBelowZero's own starting value, captured once at onStart and never mutated
  // again during the gesture (unlike mirrorLinesBelowZero itself, which flips live) - onUpdate needs
  // this fixed reference point to reconstruct a *signed* starting mirrorLines count (see its own
  // comment below), since mirrorLinesBelowZero flipping mid-gesture is exactly the event being detected.
  const startMirrorLinesBelowZero = useSharedValue(false)
  const mirrorAlternateColorsLive = useSharedValue(false)
  // Mirror lines' own click-stop-dial shape (startMirrorLines/mirrorLinesLive) - particleCount steps
  // discretely too, so onUpdate needs to know the gesture's own starting count and the last
  // already-applied step, not just a continuous offset. See ROTATION_DEGREES_PER_PARTICLE_COUNT_STEP's
  // own comment.
  const startParticleCount = useSharedValue(0)
  const particleCountLive = useSharedValue(0)

  // Captured once per render, same as every other settings-derived value the gestures below close
  // over - see useEpicenter.ts's identical targetsPattern/targetsMirror for the drag side of this
  // same mode. Independent Set membership checks, matching activeTargets' own shape (see
  // useEpicenter.ts's GestureTarget comment), rather than a single equality check against whichever
  // target happens to be "current."
  const targetsPatternRotation = activeTargets.has('pattern')
  const targetsMirrorRotation = activeTargets.has('mirror')
  const targetsGravityRotation = activeTargets.has('gravity')
  const targetsCropRotation = activeTargets.has('crop')
  const targetsParticlesRotation = activeTargets.has('particles')

  const rotationGesture = Gesture.Rotation()
    .onStart(() => {
      startStrokeWidth.value = strokeWidth.value
      startBounceFriction.value = bounceFriction.value
      startHoleRadius.value = holeRadius.value
      startMirrorLines.value = settings.mirrorLines
      mirrorLinesLive.value = settings.mirrorLines
      // Seeded from the real, current mirrorAlternateColors - not hardcoded false - so a gesture that
      // starts while alternate colors is already on correctly treats itself as starting past zero (see
      // startMirrorLinesBelowZero's own comment, read below in onUpdate).
      mirrorLinesBelowZero.value = settings.mirrorAlternateColors
      startMirrorLinesBelowZero.value = settings.mirrorAlternateColors
      mirrorAlternateColorsLive.value = settings.mirrorAlternateColors
      startParticleCount.value = settings.particleCount
      particleCountLive.value = settings.particleCount
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })
    .onUpdate((event) => {
      const degrees = (event.rotation * 180) / Math.PI
      // Live 1:1 tracking while the fingers move - same shape as every pinch-driven value in this
      // file (mirrorGap, tightness, gravity's strength): recomputed from startStrokeWidth each event
      // rather than accumulated onto the previous frame's value, since event.rotation is already
      // relative to gesture start.
      if (targetsPatternRotation) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        strokeWidth.value = clamp(startStrokeWidth.value + degrees * ROTATION_DEGREES_TO_STROKE_WIDTH_SCALE, MIN_STROKE_WIDTH, MAX_STROKE_WIDTH)
      }
      // Gravity's own Focus job: friction, live 1:1-tracked the same continuous way tightness is
      // above - see ROTATION_DEGREES_TO_FRICTION_SCALE's own comment for why this pairs with the
      // gravity-targeting pinch's strength control.
      if (targetsGravityRotation) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        bounceFriction.value = clamp(startBounceFriction.value + degrees * ROTATION_DEGREES_TO_FRICTION_SCALE, MIN_BOUNCE_FRICTION, MAX_BOUNCE_FRICTION)
      }
      // The crop target's own Focus job: holeRadius, live 1:1-tracked the same continuous way
      // strokeWidth/bounceFriction are above - see ROTATION_DEGREES_TO_HOLE_RADIUS_SCALE's own comment.
      if (targetsCropRotation) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        holeRadius.value = clamp(startHoleRadius.value + degrees * ROTATION_DEGREES_TO_HOLE_RADIUS_SCALE, MIN_HOLE_RADIUS, MAX_HOLE_RADIUS)
      }
      // Discrete rather than continuous: mirrorLines is a whole-number count, so this steps like a
      // click-stop dial instead of a smooth scrub - one line per ROTATION_DEGREES_PER_MIRROR_LINE of
      // twist, live during the hold (not just on release), with its own haptic tick and immediate
      // commit per step so it feels and sounds like turning a real dial. mirrorLinesLive is what
      // actually gates that: only fires when crossing into a genuinely new step, not every frame.
      if (targetsMirrorRotation) {
        // Unclamped on purpose: dialing past 0 keeps counting into negative territory rather than
        // stopping dead at the boundary the way the positive side's own MAX_MIRROR_LINES clamp does -
        // that's what lets continuing past 0 mean something (see below) instead of just going numb.
        // startMirrorLines is always a plain, non-negative magnitude (it's read straight from
        // settings.mirrorLines), so it has to be re-signed here using where *this* gesture actually
        // started (startMirrorLinesBelowZero) before degrees can be added to it - otherwise a gesture
        // that starts already past zero would have its magnitude misread as a positive count sitting
        // just above zero, instead of a negative one sitting just below it, and continuing to twist the
        // same direction would immediately misread as a fresh crossing back the other way.
        const signedStartMirrorLines = startMirrorLinesBelowZero.value ? -startMirrorLines.value : startMirrorLines.value
        const rawSteps = signedStartMirrorLines + Math.round(degrees / ROTATION_DEGREES_PER_MIRROR_LINE)
        const belowZero = rawSteps < 0
        // Crossing the zero line itself, either direction, is a little "bonus gear" on the dial:
        // flips mirrorAlternateColors live, the same one-tap toggle the Mirror sheet's own Alternate
        // colors button means, just triggered by a threshold crossing instead of a press. Flips back
        // the instant you dial back past 0 the other way, so the whole thing stays reversible - twist
        // far enough either direction and you're back exactly where you started.
        if (belowZero !== mirrorLinesBelowZero.value) {
          mirrorLinesBelowZero.value = belowZero
          mirrorAlternateColorsLive.value = !mirrorAlternateColorsLive.value
          scheduleOnRN(callWorkletCallback, jsBridge, 'setMirrorAlternateColors', mirrorAlternateColorsLive.value)
          scheduleOnRN(callWorkletCallback, jsBridge, 'medium')
        }
        // Past 0, the count itself keeps climbing again from 0 (abs), same rate and step size as the
        // positive side - "focusing out" past the minimum doesn't dead-end, it rolls into counting
        // back up with the bonus gear engaged instead.
        const nextMirrorLines = clamp(Math.abs(rawSteps), MIN_MIRROR_LINES, MAX_MIRROR_LINES)
        if (nextMirrorLines !== mirrorLinesLive.value) {
          mirrorLinesLive.value = nextMirrorLines
          scheduleOnRN(callWorkletCallback, jsBridge, 'setMirrorLines', nextMirrorLines)
          scheduleOnRN(callWorkletCallback, jsBridge, 'selection')
        }
      }
      // The particles target's own Focus job: particleCount, dialed the same click-stop way
      // mirrorLines is above - a bead count is a whole number with no meaningful in-between (see
      // ROTATION_DEGREES_PER_PARTICLE_COUNT_STEP's own comment) - just without mirrorLines' own
      // "bonus gear past 0" concept, since particleCount has no sign of its own to flip: it clamps
      // flat at MIN_PARTICLE_COUNT instead of rolling into anything past it.
      if (targetsParticlesRotation) {
        const nextParticleCount = clamp(startParticleCount.value + Math.round(degrees / ROTATION_DEGREES_PER_PARTICLE_COUNT_STEP) * PARTICLE_COUNT_STEP, MIN_PARTICLE_COUNT, MAX_PARTICLE_COUNT)
        if (nextParticleCount !== particleCountLive.value) {
          particleCountLive.value = nextParticleCount
          scheduleOnRN(callWorkletCallback, jsBridge, 'setParticleCount', nextParticleCount)
          scheduleOnRN(callWorkletCallback, jsBridge, 'selection')
        }
      }
    })
    .onEnd((event) => {
      if (targetsPatternRotation) {
        // Recomputed from event.rotation rather than trusting strokeWidth.value already landed here
        // from the last onUpdate - same "onEnd's own event is authoritative" reasoning every other
        // gesture-driven commit in this file uses.
        const degrees = (event.rotation * 180) / Math.PI
        const nextStrokeWidth = clamp(startStrokeWidth.value + degrees * ROTATION_DEGREES_TO_STROKE_WIDTH_SCALE, MIN_STROKE_WIDTH, MAX_STROKE_WIDTH)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        strokeWidth.value = nextStrokeWidth
        scheduleOnRN(callWorkletCallback, jsBridge, 'setStrokeWidth', nextStrokeWidth)
      }
      if (targetsGravityRotation) {
        // Recomputed from event.rotation rather than trusting bounceFriction.value already landed
        // here from the last onUpdate - same "onEnd's own event is authoritative" reasoning as
        // tightness's own commit above.
        const degrees = (event.rotation * 180) / Math.PI
        const nextBounceFriction = clamp(startBounceFriction.value + degrees * ROTATION_DEGREES_TO_FRICTION_SCALE, MIN_BOUNCE_FRICTION, MAX_BOUNCE_FRICTION)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        bounceFriction.value = nextBounceFriction
        scheduleOnRN(callWorkletCallback, jsBridge, 'setBounceFriction', nextBounceFriction)
      }
      if (targetsCropRotation) {
        // Recomputed from event.rotation rather than trusting holeRadius.value already landed here
        // from the last onUpdate - same "onEnd's own event is authoritative" reasoning as
        // bounceFriction's own commit above.
        const degrees = (event.rotation * 180) / Math.PI
        const nextHoleRadius = clamp(startHoleRadius.value + degrees * ROTATION_DEGREES_TO_HOLE_RADIUS_SCALE, MIN_HOLE_RADIUS, MAX_HOLE_RADIUS)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        holeRadius.value = nextHoleRadius
        scheduleOnRN(callWorkletCallback, jsBridge, 'setHoleRadius', nextHoleRadius)
      }
      // mirrorLines/particleCount have nothing left to commit here - every step already went through
      // setMirrorLines/setParticleCount live, in onUpdate, the instant it crossed each threshold.
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })

  return rotationGesture
}
