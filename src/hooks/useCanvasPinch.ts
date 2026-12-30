import { callWorkletCallback } from '@rific/core'
import { type ComponentRef, useEffect, useRef } from 'react'
import { Platform, View } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { clamp } from '@/constants/clamp'
import { MAX_CROP_RADIUS, MAX_GRAVITY, MAX_MIRROR_GAP, MAX_PARTICLE_SIZE, MAX_TIGHTNESS, MIN_CROP_RADIUS, MIN_GRAVITY, MIN_MIRROR_GAP, MIN_PARTICLE_SIZE, MIN_TIGHTNESS } from '@/constants/swirlSettingsRanges'

import { GestureTarget } from './useEpicenter'
import { useSwirlSettings } from './useSwirlSettings'
import { SwirlSharedValues } from './useSwirlSharedValues'

// How much relative pinch scale (event.scale - always measured relative to 1 at gesture start, not
// a per-frame delta) moves mirrorGap, when the pinch targets the mirror - see targetsMirrorPinch
// below. Unlike mirror lines (a whole-number count with no meaningful "in between"), a gap is a
// smooth fraction, so this drives it the same live, 1:1-tracked way every other pinch-driven value
// below does - mirrorGap.value gets written every frame the fingers move, not just once on release.
// Untestable-in-this-environment disclaimer applies to every pinch/twist-derived scale in this file:
// calibrated so a full, arm's-length pinch spread (scale ~2.5) sweeps close to the whole
// MIN_MIRROR_GAP..MAX_MIRROR_GAP range; retune by feel on a real device.
const PINCH_SCALE_TO_MIRROR_GAP_SCALE = 0.6
// The crop-targeting pinch's own job: cropRadius, live 1:1-tracked the same continuous way
// mirrorGap/tightness are above - spread grows it toward MAX_CROP_RADIUS (reveal more of the canvas),
// squeeze shrinks it toward MIN_CROP_RADIUS (crop in tighter), same "spread = more, squeeze = less"
// direction mirrorGap's own pinch already uses. Calibrated the same way as PINCH_SCALE_TO_TIGHTNESS_SCALE
// above (a full, arm's-length pinch spread sweeps close to the whole range); retune by feel on a real
// device, same disclaimer as every other gesture-calibration constant in this file.
const PINCH_SCALE_TO_CROP_RADIUS_SCALE = (MAX_CROP_RADIUS - MIN_CROP_RADIUS) / 1.5
// How much relative pinch scale nudges the pattern's own pulse phase live, while the pinch is
// targeting the pattern - see manualPulseOffset's own comment in useSwirlZoom.ts for the full mechanism.
// Deliberately NOT also driven by the pinch's release velocity - an earlier version fed
// event.velocity into zoomSpeed the same "give it a spin" way the old twist-sets-speed gesture did,
// but pinch velocity reads far noisier than a twist's does (a spread/pinch has a lot less room for a
// clean, consistent release swing than a rotation does), so that momentum landed as janky,
// unpredictable zoomSpeed jumps rather than a satisfying flick - worse than just leaving zoomSpeed to
// the slider alone. Same rough magnitude as PINCH_SCALE_TO_MIRROR_GAP_SCALE above (both are "how far
// a pinch's scale delta pushes something," just onto a different destination) - a full, arm's-length
// pinch spread sweeps the ripples through roughly half a lap; retune by feel on a real device.
const PINCH_SCALE_TO_PULSE_OFFSET_SCALE = 0.5
// A pinch targeting the pattern moves density together with zoom (see targetsPatternZoom's pinch
// handling further down) - pinching in thins the pattern out on top of the pulse's own shrink, so
// both read as one "zooming in" motion; line thickness lives on the twist/Focus gesture instead (see
// ROTATION_DEGREES_TO_STROKE_WIDTH_SCALE in useCanvasTwist.ts). Live 1:1-tracked the same way
// PINCH_SCALE_TO_MIRROR_GAP_SCALE drives mirrorGap - calibrated the same way too (a full, arm's-length
// pinch spread sweeps close to the whole MIN_TIGHTNESS..MAX_TIGHTNESS range), divided by 1.5
// (scale ~2.5 at full spread, so event.scale - 1 tops out around 1.5).
const PINCH_SCALE_TO_TIGHTNESS_SCALE = (MAX_TIGHTNESS - MIN_TIGHTNESS) / 1.5
// How much relative pinch scale nudges gravity's own strength, while the pinch is targeting gravity -
// against gravity's own *signed, absolute* value, unlike every other pinch-driven value in this file
// (mirrorGap, strokeWidth, pulse), which move relative to whichever direction was already current.
// Gravity instead maps onto the physical gesture itself: squeezing (fingers drawing in toward each
// other) always pulls gravity toward MAX_GRAVITY - "drawing things in" reads as more pull - and
// spreading always pushes it toward MIN_GRAVITY - "pushing things apart" reads as more repel -
// regardless of gravity's sign when the gesture began. That absolute mapping (not gesture-start-
// relative) is what lets repeated separate squeezes actually walk all the way to MAX_GRAVITY, through
// 0 and out the other side, rather than a second squeeze right after the first crossed 0 reading as
// "shrink the now-negative value" and walking straight back toward 0 instead of continuing on - see
// GRAVITY_ZERO_STICKY_ZONE below for what makes landing exactly on 0 along the way actually practical
// by feel, and reverseGravity for the other, one-tap way to flip polarity outright - native's own
// gravity-mode slotA is free for tilt control precisely because this pinch already covers polarity
// there; reverseGravity itself only ever renders as web's fallback for that same slot (see
// OnScreenControls' own gravity-mode slotA/slotB). Calibrated the same
// way as PINCH_SCALE_TO_TIGHTNESS_SCALE above: a full, arm's-length pinch spread or squeeze sweeps
// close to the whole [0, MAX_GRAVITY] magnitude range on either side of 0. Same untestable-without-a-
// device disclaimer as every other pinch-derived scale above.
const PINCH_SCALE_TO_GRAVITY_SCALE = MAX_GRAVITY / 1.5
// How wide a dead zone (in gravity's own units, symmetric around 0) a gravity-targeting pinch holds
// dead-on-0 before letting the gesture continue on into the new polarity - the value-space counterpart
// to ControlGroupBottomSheetContent's own snapToZero slider magnet (sliderMath.ts's ZERO_SNAP_PX),
// adapted from pixel distance to gravity units since a pinch has no fixed track to measure pixels
// against, just a relative scale delta from wherever the gesture started. Small relative to
// PINCH_SCALE_TO_GRAVITY_SCALE's own full sweep (about 6% of one side's [0, MAX_GRAVITY] span) so 0
// reads as a real, findable-by-feel detent without turning the middle of the gesture numb.
const GRAVITY_ZERO_STICKY_ZONE = MAX_GRAVITY * 0.06
// The particles target's own pinch job: particleSize, live 1:1-tracked the same continuous way
// mirrorGap/tightness are - see PINCH_SCALE_TO_MIRROR_GAP_SCALE's own comment for the shape this
// follows. Calibrated the same way too (a full, arm's-length pinch spread sweeps close to the whole
// MIN_PARTICLE_SIZE..MAX_PARTICLE_SIZE range); retune by feel on a real device, same disclaimer as
// every other gesture-calibration constant in this file.
const PINCH_SCALE_TO_PARTICLE_SIZE_SCALE = (MAX_PARTICLE_SIZE - MIN_PARTICLE_SIZE) / 1.5
// Web has no touch pinch to speak of: a trackpad reports an actual pinch as a single wheel event
// with ctrlKey true (the standard browser convention), never as two separate touches, so RNGH's
// Gesture.Pinch() below (pointer-based only, tracking real multi-touch) never fires for it. Rather
// than requiring that exact pinch motion, every wheel tick over the canvas - ctrlKey or not - drives
// this the same way: this is a single immersive canvas with nothing to scroll (see the "not a
// document to scroll" comment on the root View), so there's no competing scroll behavior to
// preserve, and treating any two-finger wheel gesture as the zoom control makes it discoverable
// without anyone needing to know to specifically pinch. ctrlKey-true ticks still get preventDefault
// (see onWheel below) so a real pinch also stops the browser's own native page-zoom. webWheelPinch
// (further down) reuses the exact same (scale - 1) * PINCH_SCALE_TO_*_SCALE formulas pinchGesture
// uses, fed by a scale accumulated from repeated wheel ticks instead of RNGH's own event.scale. Same
// untestable-without-a-device disclaimer as every other pinch-derived scale above - retune by feel
// on a real trackpad.
const WHEEL_PINCH_DELTA_TO_SCALE = 0.01
// Wheel delivers a stream of discrete ticks, not a continuous press with its own up/down signal, so
// "gesture end" has to be inferred: no further wheel tick within this window after the last one
// means the pinch is over.
const WHEEL_PINCH_IDLE_MS = 150

export type CanvasPinchOptions = Pick<SwirlSharedValues, 'cropRadius' | 'gravity' | 'mirrorGap' | 'particleSize' | 'tightness'> & {
  activeTargets: Set<GestureTarget>
  basePulse: SharedValue<number>
  hideControls: () => void
  // useCanvasGestures.ts's key: the only way these worklets may call back to JS
  jsBridge: string
  manualPulseOffset: SharedValue<number>
  reversed: SharedValue<boolean>
  selection: () => void
}

// The two-finger pinch, and the web's wheel standing in for it: zoom and density, mirror gap, gravity's
// strength, crop size or bead size, whichever the active target calls for.
export function useCanvasPinch({ activeTargets, basePulse, cropRadius, gravity, hideControls, jsBridge, manualPulseOffset, mirrorGap, particleSize, reversed, selection, tightness }: CanvasPinchOptions) {
  const { setCropRadius, setGravity, setMirrorGap, setParticleSize, setTightness } = useSwirlSettings()

  // Captured at pinch-start - lets the pinch's onUpdate/onEnd compute each event's gap as an absolute
  // offset from wherever the gesture began, rather than an accumulating per-frame delta, which would
  // double-count movement the fingers already made earlier in the same gesture. Same shape every
  // other gesture-driven value in this file uses (see startStrokeWidth/startMirrorLines in
  // useCanvasTwist.ts for the twist's own version of this).
  const startMirrorGap = useSharedValue(0)
  // Captured at pinch-start the same way startMirrorGap is, for the crop target's own pinch-driven
  // cropRadius (see PINCH_SCALE_TO_CROP_RADIUS_SCALE's own comment).
  const startCropRadius = useSharedValue(0)
  // Captured at pinch-start the same way startMirrorGap is - the gravity-targeting pinch below reads
  // this as its own starting *signed* value (see PINCH_SCALE_TO_GRAVITY_SCALE's own comment).
  const startGravity = useSharedValue(0)
  // Whether a gravity-targeting pinch is currently holding inside GRAVITY_ZERO_STICKY_ZONE - seeded
  // fresh from the live magnitude at the start of every pinch (not carried over from a previous
  // gesture) so a pinch that starts already inside the zone doesn't misread itself as "just arrived"
  // and fire a redundant haptic on its very first update. Diffed each frame purely to catch that one
  // transition (see the pinch's own onUpdate/onEnd) - nothing downstream reads this as a value.
  const gravityStuckAtZero = useSharedValue(false)
  // Captured at pinch-start the same way startMirrorGap is, for the one other property a
  // pattern-targeting pinch drives alongside zoom - see PINCH_SCALE_TO_TIGHTNESS_SCALE's own
  // comment for why density moves together with zoom.
  const startTightness = useSharedValue(0)
  // Captured at pinch-start, the same shape startMirrorGap/startTightness use - the particles
  // target's own pinch-driven particleSize (see PINCH_SCALE_TO_PARTICLE_SIZE_SCALE's own comment).
  const startParticleSize = useSharedValue(0)
  // Captured at pinch-start so onUpdate can compute each event's offset as an absolute delta from
  // wherever the gesture began, not an accumulating per-frame one - same shape startMirrorGap above uses.
  const startPulseOffset = useSharedValue(0)

  // Captured once per render, same as every other settings-derived value the gestures below close
  // over - see useEpicenter.ts's identical targetsPattern/targetsMirror for the drag side of this
  // same mode. Independent Set membership checks, matching activeTargets' own shape (see
  // useEpicenter.ts's GestureTarget comment), rather than a single equality check against whichever
  // target happens to be "current."
  const targetsPatternZoom = activeTargets.has('pattern')
  const targetsMirrorPinch = activeTargets.has('mirror')
  const targetsGravityPinch = activeTargets.has('gravity')
  const targetsCropPinch = activeTargets.has('crop')
  const targetsParticlesPinch = activeTargets.has('particles')

  // Scoped to this same ref (not window) so the web wheel-pinch effect below only ever fires over
  // the canvas - never while the pointer is over the on-screen FAB controls or the settings sheets,
  // which are separate elements outside this subtree. Matches where pinchGesture itself is scoped.
  const canvasRef = useRef<ComponentRef<typeof View>>(null)

  const pinchGesture = Gesture.Pinch()
    .onStart(() => {
      startMirrorGap.value = mirrorGap.value
      startPulseOffset.value = manualPulseOffset.value
      startTightness.value = tightness.value
      startGravity.value = gravity.value
      startCropRadius.value = cropRadius.value
      startParticleSize.value = particleSize.value
      gravityStuckAtZero.value = Math.abs(gravity.value) <= GRAVITY_ZERO_STICKY_ZONE
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })
    .onUpdate((event) => {
      // Live 1:1 tracking while the fingers move - the mirror-side counterpart to rotationGesture's
      // own onUpdate (useCanvasTwist.ts), now that mirrorGap (unlike mirror lines) has a meaningful
      // in-between to track. Recomputed from startMirrorGap each event rather than accumulated onto the
      // previous frame's value, since event.scale is already relative to gesture start - adding it on top of
      // the last frame's gap would double-count how far the fingers have already spread.
      if (targetsMirrorPinch) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        mirrorGap.value = clamp(startMirrorGap.value + (event.scale - 1) * PINCH_SCALE_TO_MIRROR_GAP_SCALE, MIN_MIRROR_GAP, MAX_MIRROR_GAP)
      }
      // The pattern-zoom counterpart to the mirrorGap tracking above - nudges the live pulse phase
      // (see manualPulseOffset's own comment in useSwirlZoom.ts) so spreading or pinching fingers visibly
      // grows or shrinks the ripples immediately. Folded into basePulse on release (see onEnd below) rather
      // than left to reset, but doesn't also turn into a new sustained zoomSpeed there; see
      // PINCH_SCALE_TO_PULSE_OFFSET_SCALE's own comment above for why. The reversed.value sign flip
      // keeps "spread = grow, pinch = shrink"
      // true regardless of which way the pattern already happens to be zooming - without it, this
      // would visually run backwards whenever zoomSpeed is currently negative, which is an ordinary
      // state, not an edge case.
      // Density rides along live too, the same direct way mirrorGap does above - see
      // PINCH_SCALE_TO_TIGHTNESS_SCALE's own comment for why: unlike pulse (bipolar via zoomSpeed's
      // own sign), it's a plain unsigned magnitude with no "reversed" concept of its own, so spreading
      // always grows it and pinching always shrinks it, no sign flip needed - pinching in thins the
      // pattern out on top of the pulse's own shrink, so both read as one "zooming in" motion.
      if (targetsPatternZoom) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        manualPulseOffset.value = startPulseOffset.value + (reversed.value ? -1 : 1) * (event.scale - 1) * PINCH_SCALE_TO_PULSE_OFFSET_SCALE
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        tightness.value = clamp(startTightness.value + (event.scale - 1) * PINCH_SCALE_TO_TIGHTNESS_SCALE, MIN_TIGHTNESS, MAX_TIGHTNESS)
      }
      // Signed, unclamped-through-zero, and - unlike every other pinch-driven value in this file - not
      // anchored to whichever direction was already current at gesture-start either. See
      // PINCH_SCALE_TO_GRAVITY_SCALE's own comment for why: squeezing always pulls the value toward
      // MAX_GRAVITY and spreading always pushes it toward MIN_GRAVITY, full stop, regardless of gravity's
      // sign when this particular gesture began. That absolute mapping is what makes repeated separate
      // pinches (release, re-grab, squeeze again) keep walking the same direction instead of the old
      // sign-relative version, where a second squeeze right after the first crossed zero read as
      // "shrink the newly-negative value" and walked straight back toward 0 instead of continuing on.
      if (targetsGravityPinch) {
        const rawGravity = startGravity.value - (event.scale - 1) * PINCH_SCALE_TO_GRAVITY_SCALE
        const stuckAtZero = Math.abs(rawGravity) <= GRAVITY_ZERO_STICKY_ZONE
        // Fires once, right on arrival - not on every frame spent held inside the zone, and not again
        // on the way back out (leaving is silent; see GRAVITY_ZERO_STICKY_ZONE's own comment for why
        // landing here is the moment worth confirming, the same as reverseGravity's own tap).
        if (stuckAtZero && !gravityStuckAtZero.value) scheduleOnRN(callWorkletCallback, jsBridge, 'selection')
        gravityStuckAtZero.value = stuckAtZero
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        gravity.value = stuckAtZero ? 0 : clamp(rawGravity, MIN_GRAVITY, MAX_GRAVITY)
      }
      // The crop target's own zoom: cropRadius, live 1:1-tracked the same direct way mirrorGap is
      // above - see PINCH_SCALE_TO_CROP_RADIUS_SCALE's own comment for the spread-grows/squeeze-
      // shrinks direction.
      if (targetsCropPinch) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        cropRadius.value = clamp(startCropRadius.value + (event.scale - 1) * PINCH_SCALE_TO_CROP_RADIUS_SCALE, MIN_CROP_RADIUS, MAX_CROP_RADIUS)
      }
      // The particles target's own zoom: particleSize, live 1:1-tracked the same direct way mirrorGap/
      // cropRadius are above - see PINCH_SCALE_TO_PARTICLE_SIZE_SCALE's own comment.
      if (targetsParticlesPinch) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        particleSize.value = clamp(startParticleSize.value + (event.scale - 1) * PINCH_SCALE_TO_PARTICLE_SIZE_SCALE, MIN_PARTICLE_SIZE, MAX_PARTICLE_SIZE)
      }
    })
    .onEnd((event) => {
      if (targetsPatternZoom) {
        // Fold the live pulse nudge into the auto-cycling clock (rather than resetting
        // manualPulseOffset to 0 and letting basePulse jump to a new starting phase) so release is
        // seamless - see manualPulseOffset's own comment in useSwirlZoom.ts. Wrapped into [0, 1) since
        // basePulse feeds useLoopingProgress's own "ride out the remaining fraction of this lap" duration math
        // (see its own comment), which expects a plain lap fraction, not an arbitrary real number.
        const foldedPulse = basePulse.value + manualPulseOffset.value
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        basePulse.value = ((foldedPulse % 1) + 1) % 1
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        manualPulseOffset.value = 0
        // zoomSpeed itself is deliberately left alone here - see PINCH_SCALE_TO_PULSE_OFFSET_SCALE's
        // own comment above for why a pinch doesn't feed its release velocity into it. The live pulse
        // nudge above is still the pinch's own zoom feedback, it just doesn't outlive the gesture as a
        // new sustained speed. Recomputed from event.scale rather than trusting tightness.value
        // already landed here from the last onUpdate - same "onEnd's own event is authoritative"
        // reasoning as mirrorGap's own commit below, and the same dual-write (SharedValue and setting
        // agree immediately) shape too.
        const nextTightness = clamp(startTightness.value + (event.scale - 1) * PINCH_SCALE_TO_TIGHTNESS_SCALE, MIN_TIGHTNESS, MAX_TIGHTNESS)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        tightness.value = nextTightness
        scheduleOnRN(callWorkletCallback, jsBridge, 'setTightness', nextTightness)
      }
      if (targetsMirrorPinch) {
        // Recomputed from event.scale with the same formula as onUpdate above, rather than trusting
        // mirrorGap.value already landed here from the last onUpdate - onEnd's own event is the
        // authoritative final scale regardless of whether an onUpdate ever fired with it, so release
        // still commits the right value even for a pinch too quick to generate one. Written back to
        // mirrorGap.value too (not just handed to setMirrorGap) so the live SharedValue and the
        // eventually-committed setting agree immediately, instead of waiting one render for the
        // audio-reactive sync effect (useSwirlSharedValues.ts) to catch up.
        const nextMirrorGap = clamp(startMirrorGap.value + (event.scale - 1) * PINCH_SCALE_TO_MIRROR_GAP_SCALE, MIN_MIRROR_GAP, MAX_MIRROR_GAP)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        mirrorGap.value = nextMirrorGap
        scheduleOnRN(callWorkletCallback, jsBridge, 'setMirrorGap', nextMirrorGap)
      }
      if (targetsGravityPinch) {
        // Recomputed from event.scale rather than trusting gravity.value already landed here from the
        // last onUpdate - same "onEnd's own event is authoritative" reasoning as mirrorGap's commit
        // above. Same absolute, sticky-through-zero math as onUpdate's own gravity block - duplicated
        // rather than shared for the same reason every other value in this handler recomputes from the
        // event instead of trusting onUpdate already ran (a pinch too quick to generate one still needs
        // to commit the right value here).
        const rawGravity = startGravity.value - (event.scale - 1) * PINCH_SCALE_TO_GRAVITY_SCALE
        const stuckAtZero = Math.abs(rawGravity) <= GRAVITY_ZERO_STICKY_ZONE
        if (stuckAtZero && !gravityStuckAtZero.value) scheduleOnRN(callWorkletCallback, jsBridge, 'selection')
        gravityStuckAtZero.value = stuckAtZero
        const nextGravity = stuckAtZero ? 0 : clamp(rawGravity, MIN_GRAVITY, MAX_GRAVITY)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        gravity.value = nextGravity
        scheduleOnRN(callWorkletCallback, jsBridge, 'setGravity', nextGravity)
      }
      if (targetsCropPinch) {
        // Recomputed from event.scale rather than trusting cropRadius.value already landed here from
        // the last onUpdate - same "onEnd's own event is authoritative" reasoning as mirrorGap's own
        // commit above.
        const nextCropRadius = clamp(startCropRadius.value + (event.scale - 1) * PINCH_SCALE_TO_CROP_RADIUS_SCALE, MIN_CROP_RADIUS, MAX_CROP_RADIUS)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        cropRadius.value = nextCropRadius
        scheduleOnRN(callWorkletCallback, jsBridge, 'setCropRadius', nextCropRadius)
      }
      if (targetsParticlesPinch) {
        // Recomputed from event.scale rather than trusting particleSize.value already landed here
        // from the last onUpdate - same "onEnd's own event is authoritative" reasoning as
        // cropRadius's own commit above.
        const nextParticleSize = clamp(startParticleSize.value + (event.scale - 1) * PINCH_SCALE_TO_PARTICLE_SIZE_SCALE, MIN_PARTICLE_SIZE, MAX_PARTICLE_SIZE)
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        particleSize.value = nextParticleSize
        scheduleOnRN(callWorkletCallback, jsBridge, 'setParticleSize', nextParticleSize)
      }
      // Fired again on release (not just on start) so the on-screen controls get a full,
      // uninterrupted hide window measured from the end of the pinch - same reasoning as the
      // epicenter's onDragChange in useEpicenter.ts.
      scheduleOnRN(callWorkletCallback, jsBridge, 'hideControls')
    })

  // The web-only equivalent of pinchGesture above - see WHEEL_PINCH_DELTA_TO_SCALE's own comment
  // for why RNGH's own Pinch gesture never fires on web at all. react-native-web forwards a View's
  // ref straight to its underlying DOM node, so canvasRef.current.addEventListener works directly;
  // the cast through unknown is because RN's own View ref type doesn't know that, the same reason
  // SettingSlider's webPointerCursor casts through a plain object for a web-only style prop RN's own
  // types don't know about either. Reanimated has no separate UI thread on web, so this sets
  // SharedValue .value and calls the setters directly - no worklet, no scheduleOnRN needed, unlike the
  // native gesture above which must cross that thread boundary.
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const node = canvasRef.current as unknown as {
      addEventListener?: (type: 'wheel', listener: (event: WheelEvent) => void, options?: AddEventListenerOptions) => void
      removeEventListener?: (type: 'wheel', listener: (event: WheelEvent) => void) => void
    } | null
    if (!node?.addEventListener) return

    // Plain closure state, not SharedValues - this all runs on the JS thread already (this whole
    // effect is web-only), and none of it needs to survive past the next gesture the way the
    // SharedValues driven below do.
    let scale = 1
    let idleTimer: ReturnType<typeof setTimeout> | null = null

    // Mirrors pinchGesture's own onEnd above, except reading back mirrorGap/strokeWidth's already-live
    // .value rather than recomputing from an event - endGesture only ever runs after at least one
    // onWheel tick already applied an update (it's scheduled from inside onWheel itself), so there's
    // no "pinch too quick to generate an update" case here the way there is on native.
    const endGesture = () => {
      idleTimer = null
      if (targetsPatternZoom) {
        const foldedPulse = basePulse.value + manualPulseOffset.value
        basePulse.value = ((foldedPulse % 1) + 1) % 1
        manualPulseOffset.value = 0
        setTightness(tightness.value)
      }
      if (targetsMirrorPinch) setMirrorGap(mirrorGap.value)
      if (targetsGravityPinch) setGravity(gravity.value)
      if (targetsCropPinch) setCropRadius(cropRadius.value)
      if (targetsParticlesPinch) setParticleSize(particleSize.value)
      hideControls()
    }

    const onWheel = (event: WheelEvent) => {
      // Every tick drives this, ctrlKey or not - see WHEEL_PINCH_DELTA_TO_SCALE's own comment for
      // why: there's nothing on this screen for a plain scroll to do anyway, so a two-finger swipe
      // is just as valid a way to reach for the zoom control as an actual pinch. preventDefault still
      // matters even for the non-ctrlKey ticks - it's what stops Safari from reading a sustained
      // two-finger swipe over the canvas as a swipe-to-navigate-back/forward gesture. Called on every
      // tick - there's no "once per gesture" API.
      event.preventDefault()
      if (idleTimer === null) {
        // First tick since going idle - the wheel equivalent of onStart above.
        startMirrorGap.value = mirrorGap.value
        startPulseOffset.value = manualPulseOffset.value
        startTightness.value = tightness.value
        startGravity.value = gravity.value
        startCropRadius.value = cropRadius.value
        startParticleSize.value = particleSize.value
        gravityStuckAtZero.value = Math.abs(gravity.value) <= GRAVITY_ZERO_STICKY_ZONE
        scale = 1
        hideControls()
      } else {
        clearTimeout(idleTimer)
      }
      scale *= 1 - event.deltaY * WHEEL_PINCH_DELTA_TO_SCALE
      if (targetsMirrorPinch) {
        mirrorGap.value = clamp(startMirrorGap.value + (scale - 1) * PINCH_SCALE_TO_MIRROR_GAP_SCALE, MIN_MIRROR_GAP, MAX_MIRROR_GAP)
      }
      if (targetsPatternZoom) {
        manualPulseOffset.value = startPulseOffset.value + (reversed.value ? -1 : 1) * (scale - 1) * PINCH_SCALE_TO_PULSE_OFFSET_SCALE
        tightness.value = clamp(startTightness.value + (scale - 1) * PINCH_SCALE_TO_TIGHTNESS_SCALE, MIN_TIGHTNESS, MAX_TIGHTNESS)
      }
      if (targetsGravityPinch) {
        const rawGravity = startGravity.value - (scale - 1) * PINCH_SCALE_TO_GRAVITY_SCALE
        const stuckAtZero = Math.abs(rawGravity) <= GRAVITY_ZERO_STICKY_ZONE
        if (stuckAtZero && !gravityStuckAtZero.value) selection()
        gravityStuckAtZero.value = stuckAtZero
        gravity.value = stuckAtZero ? 0 : clamp(rawGravity, MIN_GRAVITY, MAX_GRAVITY)
      }
      if (targetsCropPinch) {
        cropRadius.value = clamp(startCropRadius.value + (scale - 1) * PINCH_SCALE_TO_CROP_RADIUS_SCALE, MIN_CROP_RADIUS, MAX_CROP_RADIUS)
      }
      if (targetsParticlesPinch) {
        particleSize.value = clamp(startParticleSize.value + (scale - 1) * PINCH_SCALE_TO_PARTICLE_SIZE_SCALE, MIN_PARTICLE_SIZE, MAX_PARTICLE_SIZE)
      }
      idleTimer = setTimeout(endGesture, WHEEL_PINCH_IDLE_MS)
    }

    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener?.('wheel', onWheel)
      if (idleTimer !== null) clearTimeout(idleTimer)
    }
  }, [targetsMirrorPinch, targetsPatternZoom, targetsGravityPinch, targetsCropPinch, targetsParticlesPinch, hideControls, setMirrorGap, setTightness, setGravity, setCropRadius, setParticleSize, selection, basePulse, manualPulseOffset, mirrorGap, gravity, cropRadius, particleSize, reversed, startMirrorGap, startPulseOffset, startTightness, startGravity, startCropRadius, startParticleSize, tightness, gravityStuckAtZero])

  return { canvasRef, pinchGesture }
}
