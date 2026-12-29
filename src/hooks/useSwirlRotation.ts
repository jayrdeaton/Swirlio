import { useCallback, useEffect } from 'react'
import { cancelAnimation, useDerivedValue, useFrameCallback, useSharedValue, withSpring } from 'react-native-reanimated'

import { BASE_ROTATION_DURATION_MS, MIN_FLICK_SPEED } from '@/constants/swirlMotion'

import { useLoopingProgress } from './useLoopingProgress'
import { useSwirlSettings } from './useSwirlSettings'

// Same spring feel as useEpicenter's own recenter snap - a consistent "settles back to its resting
// spot" language for every reset-style action in the app, not just epicenter drags. energyThreshold
// is bumped way up from Reanimated's own default (6e-9, tuned for small values like opacity/scale) -
// resetRotation/resetMirrorRotation below both resume spinning off this spring's `finished` callback,
// and at the default threshold that callback doesn't actually fire until roughly a full second after
// the spring is already visually indistinguishable from settled (it keeps simulating imperceptible
// residual oscillation well past the point your eye calls it "done"), which read as rotation just
// sitting there dead for a beat before picking back up. 1e-3 calls it finished, and hands off to the
// resumed spin, far closer to the moment it actually looks at rest.
const ROTATION_RESET_SPRING = { damping: 18, stiffness: 140, energyThreshold: 1e-3 }
// "Reset rotation" only means undoing manual/gesture drift once the pattern (or mirror) isn't actively
// spinning - see resetRotation/resetMirrorRotation below. At that point, springing all the way back to
// a literal 0 can mean a long, weird-looking unwind, since baseRotation accumulates without ever
// clamping back into [0, 360) and can be sitting on an arbitrarily large/awkward angle by the time
// something's paused. Any exact multiple of 360 looks visually identical to 0 - a full turn is the
// identity - so springing to whichever multiple is angularly closest gets the same "squared back up"
// look with the shortest possible travel. Generalized to an arbitrary increment (not just a full 360°
// lap) for trySnapPatternRotation/trySnapMirrorRotation below, which need the same "closest multiple"
// math against a much finer, shape-dependent increment.
function nearestMultipleOf(value: number, increment: number): number {
  return Math.round(value / increment) * increment
}
// The outer-field drag's own release (see useEpicenter.ts's panGesture onEnd, and
// applyPatternRotationRelease/applyMirrorRotationRelease below). Converts the release's own angular
// velocity (degrees per second - a physical screen-space quantity useEpicenter.ts's panGesture computes
// from the release event, with no notion of this app's own "speed" unit) into rotationSpeed/
// mirrorRotationSpeed's own unit - derived directly from how the ambient auto-spin itself already
// converts that same unit into motion (see baseRotationRate's own sync effect: rotationSpeed 1 means one
// full 360° lap every BASE_ROTATION_DURATION_MS), not a separate "retune by feel" scale of its own -
// releasing a live spin hands off to that exact same visual rate, by construction, rather than an
// approximation of it.
const DEGREES_PER_SECOND_TO_ROTATION_SPEED = BASE_ROTATION_DURATION_MS / 360 / 1000
// How close the current orientation has to land to a valid snap increment (see trySnapPatternRotation/
// trySnapMirrorRotation further down) to actually snap onto it, rather than just settling wherever a
// slow release left it. Retune by feel on a real device, same disclaimer as above.
const SNAP_ANGLE_TOLERANCE_DEG = 8

type SwirlRotationOptions = {
  // The line count the kaleidoscope actually draws (index.tsx's drawnMirrorLines), not settings.mirrorLines
  drawnMirrorLines: number
  effectiveMirrorRotationSpeed: number
  effectiveRotationSpeed: number
  selection: () => void
  setFrozen: (frozen: boolean) => void
}

// The pattern's own spin and the whole kaleidoscope's, each on its own clock, with everything that squares
// one back up, snaps it to an angle or hands it a drag's release.
export function useSwirlRotation({ drawnMirrorLines, effectiveMirrorRotationSpeed, effectiveRotationSpeed, selection, setFrozen }: SwirlRotationOptions) {
  const { setMirrorRotationSpeed, setRotationSpeed, settings } = useSwirlSettings()

  // At 0 drawn lines there's no wedge for the mirror anchor to move - a single, unmirrored copy has
  // no boundary to speak of (see Spiral.tsx's `active`). Mirror can still be the active target: it's
  // in the fan whenever its switch is on (0 lines included, so a twist can add them), and opening the
  // Mirror sheet points the canvas at it either way (see useGestureTargets.ts's sheet override). The live
  // drag/long-press it dispatches then redirects to pattern instead (see useEpicenter.ts's own
  // targetsPattern/targetsMirror fallback), since there'd otherwise be nothing visible for it to move
  // or spin. mirrorAvailable itself is a narrower, separate gate: only the ambient mirror-rotation
  // clock below (mirrorPaused) and the "mirrors going off" effect further down, both genuinely about
  // there being no wedge to animate on their own, independent of whatever a live gesture happens to
  // be doing.
  const mirrorAvailable = drawnMirrorLines > 0

  // No manual-twist overlay anymore - the twist/rotation gesture means Focus now (density/mirror
  // lines, see useCanvasTwist.ts), not "spin the pattern," so baseRotation is the whole
  // story: purely the ambient auto-spin driven by rotationSpeed (see the frame callback below).
  const baseRotation = useSharedValue(0)
  // Degrees per ms baseRotation accumulates by every frame (see the frame callback below) - signed,
  // since rotationSpeed itself is bipolar (negative reverses, 0 stops). Kept in sync with
  // effectiveRotationSpeed by the rate effect further down, the same "plain SharedValue mirroring a
  // prop so a worklet always sees the latest value" shape useGravityWell.ts's
  // tiltEnabledShared uses - a frame callback's closure over a plain JS value is captured once, when it's
  // sent to the UI thread, and isn't guaranteed to pick up a later JS-thread change the way a SharedValue
  // read does.
  const baseRotationRate = useSharedValue(0)
  // Suspends accumulation while resetRotation's spring is in flight, so the frame callback below
  // doesn't fight it for control of baseRotation on the very next frame - see resetRotation.
  const baseRotationPaused = useSharedValue(false)
  // Continuous accumulation (baseRotation += rate * elapsed every frame) rather than a restarted
  // withTiming/withRepeat animation: baseRotationRate is a plain SharedValue, so a rotationSpeed change
  // takes effect on the very next frame from wherever baseRotation already sits - there's no
  // target/duration to recompute and no animation to tear down and restart, so a rapid run of
  // intermediate values (dragging the rotation-speed slider) has nothing to visibly stutter or snap on.
  // See useLoopingProgress's own comment for the fuller version of this reasoning - mirrorRotation
  // below uses that hook directly; baseRotation can't, since it also has to carry an unbounded,
  // directly-writable accumulator for resetRotation to spring, so it runs the same
  // continuous-accumulation idea by hand instead.
  useFrameCallback((frameInfo) => {
    if (baseRotationPaused.value || baseRotationRate.value === 0) return
    const elapsed = frameInfo.timeSincePreviousFrame
    if (elapsed === null) return
    baseRotation.value += baseRotationRate.value * elapsed
  })

  // A second, independent rotation clock for the whole kaleidoscope assembly (see Spiral.tsx's outer
  // AnimatedG) - just the auto-spin half of that mechanism, no gesture overlay of its own (mirror's
  // own Focus mapping dials mirrorLines instead of touching this - see useCanvasTwist.ts). Built on
  // useLoopingProgress (like the pulse and cycle clocks) - see its own comment for why continuous
  // per-frame accumulation, rather than baseRotation's shape directly: mirrorRotation has no unbounded
  // accumulator of its own to carry, so it can just use the shared hook outright. mirrorPaused mirrors
  // baseRotationPaused's role, just for resetMirrorRotation instead of resetRotation.
  const mirrorRotationSign = useSharedValue(effectiveMirrorRotationSpeed < 0 ? -1 : 1)
  const { progress: mirrorProgress, paused: mirrorPaused, rate: mirrorRotationRate } = useLoopingProgress(BASE_ROTATION_DURATION_MS, Math.abs(effectiveMirrorRotationSpeed), effectiveMirrorRotationSpeed === 0 || !mirrorAvailable)
  const mirrorRotation = useDerivedValue(() => mirrorProgress.value * 360 * mirrorRotationSign.value)

  // Only actually does anything once rotation ISN'T actively spinning (effectiveRotationSpeed exactly
  // 0) - while actively spinning, this is a deliberate no-op. Reset used to always undo an in-progress
  // twist regardless of spin state; now a live spin is left running untouched, and only a stopped one
  // gets squared back up - the button's own placement next to each speed slider always meant "put the
  // orientation back," not "stop the spin to do it."
  //
  // Once stopped, snaps to the nearest multiple of 360 (see nearestMultipleOf's own comment) rather
  // than a literal 0. baseRotationPaused holds the per-frame accumulator off baseRotation for the
  // duration of the spring (it would otherwise fight the spring for control on the very next frame,
  // since it runs unconditionally once rotationSpeed says it should), same "stop whatever's animating
  // and settle at the target" shape as useEpicenter's own recenter for the settle itself, but unlike
  // recenter this doesn't leave things parked afterward: the spring's `finished` callback lifts the
  // pause, and accumulation just continues from wherever the spring settled, at whatever rate is
  // current by then - no separate "resume" call needed the way a restarted animation would. The
  // `finished` check (real only when the spring wasn't itself interrupted, e.g. by another reset)
  // matches resetMirrorRotation below. Also reused, with a different target, by
  // trySnapPatternRotation/trySnapMirrorRotation further down - see their own comment.
  //
  // react-hooks/immutability flags the SharedValue writes here for the same known-false-positive
  // reason as bounceFriction/gravity in useEpicenter.ts.
  const resetRotation = useCallback(() => {
    if (effectiveRotationSpeed !== 0) return
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see comment above
    baseRotationPaused.value = true
    cancelAnimation(baseRotation)
    const target = nearestMultipleOf(baseRotation.value, 360)
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see comment above
    baseRotation.value = withSpring(target, ROTATION_RESET_SPRING, (finished) => {
      if (finished) {
        baseRotationPaused.value = false
      }
    })
  }, [baseRotation, baseRotationPaused, effectiveRotationSpeed])
  const resetMirrorRotation = useCallback(() => {
    if (effectiveMirrorRotationSpeed !== 0) return
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see comment above
    mirrorPaused.value = true
    cancelAnimation(mirrorProgress)
    // mirrorProgress is a 0..1 loop (see useLoopingProgress/mirrorRotation above) where each whole unit
    // is one full 360° lap - so "nearest multiple of 360" in this space is just whichever of {0, 1} is
    // closer to wherever it currently sits.
    const target = mirrorProgress.value < 0.5 ? 0 : 1
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see comment above
    mirrorProgress.value = withSpring(target, ROTATION_RESET_SPRING, (finished) => {
      if (finished) {
        mirrorPaused.value = false
      }
    })
  }, [effectiveMirrorRotationSpeed, mirrorPaused, mirrorProgress])

  // Settles a fully-stopped rotation onto the nearest valid snap angle, if it's close enough - see
  // applyPatternRotationRelease/applyMirrorRotationRelease below and useCanvasGestures.ts's
  // stopAndSnapGesture for the two places a rotation actually reaches a hard stop. 90° ÷ N, where N is
  // however many-fold symmetry the current shape already has (polygonSides for pattern, mirrorLines for
  // mirror) - e.g. a 4-sided pattern snaps every 22.5°, a single mirror line every 90° (so it can lock
  // horizontal or vertical), two mirror lines every 45° (the "+" and the "X" in between). Reuses
  // resetRotation's own exact pause-the-accumulator / cancelAnimation / withSpring-to-target /
  // un-pause-on-finished idiom - see its comment above - just against a computed nearby target instead of
  // always the nearest multiple of a full 360° lap.
  const trySnapPatternRotation = useCallback(() => {
    const increment = 90 / settings.polygonSides
    if (!Number.isFinite(increment) || increment <= 0) return
    const target = nearestMultipleOf(baseRotation.value, increment)
    if (Math.abs(baseRotation.value - target) > SNAP_ANGLE_TOLERANCE_DEG) return
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    baseRotationPaused.value = true
    cancelAnimation(baseRotation)
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    baseRotation.value = withSpring(target, ROTATION_RESET_SPRING, (finished) => {
      if (finished) {
        baseRotationPaused.value = false
      }
    })
  }, [baseRotation, baseRotationPaused, settings.polygonSides])

  // Same idea as trySnapPatternRotation above, for the mirror assembly. mirrorProgress is an unsigned
  // 0..1 loop (see mirrorRotation's own comment above), but the snap increments are naturally defined in
  // signed, visual degrees (mirrorProgress * 360 * sign) - a "90° apart" increment means something
  // different in progress-space depending on which way it's currently spinning - so both the current
  // angle and the eventual spring target round-trip through that signed space. mirrorRotationSign is
  // always exactly ±1, so dividing back out by it is safe.
  const trySnapMirrorRotation = useCallback(() => {
    if (drawnMirrorLines < 1) return
    const increment = 90 / drawnMirrorLines
    const currentAngle = mirrorProgress.value * 360 * mirrorRotationSign.value
    const nearestAngle = nearestMultipleOf(currentAngle, increment)
    if (Math.abs(currentAngle - nearestAngle) > SNAP_ANGLE_TOLERANCE_DEG) return
    const target = nearestAngle / 360 / mirrorRotationSign.value
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    mirrorPaused.value = true
    cancelAnimation(mirrorProgress)
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    mirrorProgress.value = withSpring(target, ROTATION_RESET_SPRING, (finished) => {
      if (finished) {
        mirrorPaused.value = false
      }
    })
  }, [drawnMirrorLines, mirrorPaused, mirrorProgress, mirrorRotationSign])

  // The outer-field drag's own release (see useEpicenter.ts's panGesture onEnd, which computes this
  // angular velocity around the active target's own center from the release event) - a fast flick hands
  // off to that exact rate as the new sustained rotationSpeed, the natural release of the same live
  // "grab and spin" drag the pattern already followed throughout the gesture (see panGesture's own
  // onUpdate). A slow, deliberate release (below MIN_FLICK_SPEED) instead commits to a hard, exact 0 -
  // rather than whatever barely-perceptible residual rate the release velocity happened to carry - and
  // checks whether the resulting orientation is close enough to a valid angle to snap onto. No manual
  // clamping on the fast path - setRotationSpeed/setMirrorRotationSpeed already clamp to their own
  // MIN/MAX internally, same as every other setter call on the canvas.
  //
  // baseRotationRate.value is written directly here, synchronously, alongside baseRotationPaused.value
  // = false - not left to setRotationSpeed's own round-trip (a state update, a re-render, then the
  // baseRotationRate sync effect further down) to eventually catch up. useEpicenter.ts's own onStart
  // paused the ambient accumulator the moment this drag took over (see baseRotationPaused's own param
  // comment there); if onEnd here left it paused=false before the new rate had actually landed, the very
  // next frame would resume accumulating at whatever STALE rate baseRotationRate still held from before
  // the drag - often the old direction - for the handful of frames the settings round-trip takes,
  // reading as a visible snap backward that then corrects itself once the real rate arrives. Writing the
  // rate first and unpausing in the same synchronous call closes that gap: there's no frame where
  // paused=false and the rate is still stale. The setRotationSpeed call right after is what makes this
  // stick (persisted, reflected in the slider) rather than just a one-off live nudge - same "authoritative
  // effect, this is just the fast path" split the speed-rate bridge's own writeRotationRateLive
  // (useSpeedRateWriters.ts) already uses, just inlined here rather than calling out to it (that hook runs
  // after this one, from the rates this one returns).
  const applyPatternRotationRelease = useCallback(
    (angularVelocityDegPerSec: number) => {
      const nextSpeed = angularVelocityDegPerSec * DEGREES_PER_SECOND_TO_ROTATION_SPEED
      if (Math.abs(nextSpeed) < MIN_FLICK_SPEED) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
        baseRotationRate.value = 0
        setRotationSpeed(0)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
        baseRotationPaused.value = false
        trySnapPatternRotation()
      } else {
        baseRotationRate.value = (360 / BASE_ROTATION_DURATION_MS) * nextSpeed
        setRotationSpeed(nextSpeed)

        baseRotationPaused.value = false
      }
      // A completed drag always wins over a stale Pause - see frozen's own comment in
      // useEffectiveSwirlValues.ts. Clearing it here (rather than leaving Pause to silently zero this
      // release right back out) is what makes "any screen gesture" the other, gesture-driven way to
      // resume, alongside the corner FAB itself.
      setFrozen(false)
      selection()
    },
    [baseRotationPaused, baseRotationRate, selection, setFrozen, setRotationSpeed, trySnapPatternRotation]
  )

  // Same take-over-not-snap-back fix as applyPatternRotationRelease above, for mirror's own rotation.
  const applyMirrorRotationRelease = useCallback(
    (angularVelocityDegPerSec: number) => {
      const nextSpeed = angularVelocityDegPerSec * DEGREES_PER_SECOND_TO_ROTATION_SPEED
      if (Math.abs(nextSpeed) < MIN_FLICK_SPEED) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
        mirrorRotationRate.value = 0
        setMirrorRotationSpeed(0)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
        mirrorPaused.value = false
        trySnapMirrorRotation()
      } else {
        mirrorRotationRate.value = Math.abs(nextSpeed) / BASE_ROTATION_DURATION_MS
        const newSign = nextSpeed < 0 ? -1 : 1
        if (newSign !== mirrorRotationSign.value) {
          // mirrorRotation is mirrorProgress * 360 * sign (see its own comment) - flipping sign alone
          // jumps that product by a full swing of whatever fraction mirrorProgress currently holds,
          // the same "hard jerk" mirrorRotationSign's own sync effect already calls out for the
          // exactly-0 case, just for a genuine direction reversal instead (reachable here, not there,
          // since a released flick can jump straight from one sign to the other with no in-between
          // steps the way dragging a slider through 0 naturally has). Re-deriving mirrorProgress from
          // the CURRENT visual angle through the NEW sign keeps that angle exactly where it already
          // was the instant the sign flips, so only the direction of further spin changes - nothing
          // about where the pattern is already sitting.
          const currentVisualAngle = mirrorProgress.value * 360 * mirrorRotationSign.value
          // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
          mirrorProgress.value = (((currentVisualAngle / 360 / newSign) % 1) + 1) % 1
          // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
          mirrorRotationSign.value = newSign
        }
        setMirrorRotationSpeed(nextSpeed)

        mirrorPaused.value = false
      }
      // See applyPatternRotationRelease's own comment - same "a completed drag always wins over a
      // stale Pause" reasoning, just for the mirror's own rotation instead of the pattern's.
      setFrozen(false)
      selection()
    },
    [mirrorPaused, mirrorProgress, mirrorRotationRate, mirrorRotationSign, selection, setFrozen, setMirrorRotationSpeed, trySnapMirrorRotation]
  )

  useEffect(() => {
    // Neither depends on pattern anymore: rotationSpeed means the same thing (a plain rate) for every
    // pattern, so there's no more spinning/opt-in split to branch on here. effectiveRotationSpeed, not
    // settings.rotationSpeed directly, so a quiet stretch of audio (treble mapping to 0) stops the spin
    // the same way a zeroed slider already does.
    //
    // A spring still in flight on baseRotation is left to land, never cancelled here: it's a reset or a
    // snap, and a stop is what starts a snap (a slow release or a two-finger hold sets the speed to 0 and
    // snaps in the same call, so this effect always runs mid-spring). Cancelling it left the pattern short
    // of its angle, and left baseRotationPaused set for good, since only a spring that finishes clears it:
    // no later speed could turn the pattern until another drag or reset.
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    baseRotationRate.value = (360 / BASE_ROTATION_DURATION_MS) * effectiveRotationSpeed
  }, [baseRotationRate, effectiveRotationSpeed])

  useEffect(() => {
    // A speed of exactly 0 means mirrorProgress is frozen (see its own useLoopingProgress call
    // above), not "now spinning positive" - skipping the update rather than resolving it to +1 keeps
    // whatever direction it was already spinning in. Without this, effectiveMirrorRotationSpeed
    // landing on -0 (JS's -effectiveRotationSpeed, when effectiveRotationSpeed is itself exactly 0 -
    // very reachable in audio-reactive mode, where treble quantizes onto a coarse grid that includes
    // 0) satisfies `=== 0` for the freeze but not `< 0` for the sign, since -0 < 0 is false. That
    // flips the sign to +1 while the frozen progress is still sitting at whatever fraction it was
    // spinning negative - mirrorRotation (progress * 360 * sign) jumps by that fraction's full
    // negative-to-positive swing the instant speed bottoms out, reading as a hard jerk backward right
    // as the spin was slowing down.
    if (effectiveMirrorRotationSpeed === 0) return
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    mirrorRotationSign.value = effectiveMirrorRotationSpeed < 0 ? -1 : 1
  }, [effectiveMirrorRotationSpeed, mirrorRotationSign])

  // Mirrors going off (mirrorLines back to 0) leaves nothing to actually mirror, but
  // kaleidoscopeMatrix (Spiral.tsx) keeps wrapping even the single unmirrored copy in
  // mirrorRotation regardless of mirrorLines - so a still-spinning mirrorRotationSpeed silently
  // keeps rotating the whole pattern out from under gesture/tilt input, which both assume a
  // static, unrotated frame (see useEpicenter.ts/useTiltGravityCenter.ts, neither of which reads
  // mirrorRotation at all). Forced back to identity the instant mirrors go off, and held there via
  // mirrorPaused (not resetMirrorRotation's own spring, which deliberately no-ops while actively
  // spinning - see its own comment): mirrors going off isn't a "square up the orientation" request,
  // it's turning the whole effect off, so this has to win over an in-flight spin rather than wait
  // for one to stop on its own.
  useEffect(() => {
    if (mirrorAvailable) {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
      mirrorPaused.value = false
      return
    }
    mirrorPaused.value = true
    cancelAnimation(mirrorProgress)
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see resetRotation's comment above
    mirrorProgress.value = 0
  }, [mirrorAvailable, mirrorPaused, mirrorProgress])

  return { applyMirrorRotationRelease, applyPatternRotationRelease, baseRotation, baseRotationPaused, baseRotationRate, mirrorPaused, mirrorProgress, mirrorRotation, mirrorRotationRate, mirrorRotationSign, resetMirrorRotation, resetRotation, trySnapMirrorRotation, trySnapPatternRotation }
}
