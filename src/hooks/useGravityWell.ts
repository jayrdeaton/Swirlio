import { useCallback, useEffect } from 'react'
import { Platform } from 'react-native'
import { SharedValue, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated'

import { gravityParticleFrictionSpeed } from '@/constants/gravityWellMath'
import { GRAVITY_PARTICLE_BASE_DURATION_MS, GRAVITY_PARTICLE_FRICTION_MAX_SPEED, GRAVITY_PARTICLE_FRICTION_MIN_SPEED } from '@/constants/swirlMotion'
import { MAX_BOUNCE_FRICTION } from '@/constants/swirlSettingsRanges'

import { useDragPointPhysics } from './useDragPointPhysics'
import { GestureTarget } from './useEpicenter'
import { useLoopingProgress } from './useLoopingProgress'
import { useSwirlSettings } from './useSwirlSettings'
import { TILT_EASE_SPRING } from './useTiltGravityCenter'

type GravityWellOptions = {
  activeTargets: Set<GestureTarget>
  bounceFriction: SharedValue<number>
  followSpeed: SharedValue<number>
  handleBounce: () => void
  tiltX: SharedValue<number>
  tiltY: SharedValue<number>
}

// The gravity center: its draggable handle, and who owns it at any moment, touch or tilt.
export function useGravityWell({ activeTargets, bounceFriction, followSpeed, handleBounce, tiltX, tiltY }: GravityWellOptions) {
  const { settings } = useSwirlSettings()

  // The gravity center's own draggable handle - created here (not inside useEpicenter) because the
  // *combined* gravityCenterX/Y below feeds back into useEpicenter as the pull target pattern/mirror
  // physics actually use, so it has to exist before that call, not come back out of it. Real
  // bounceFriction (so a throw actually decays and settles, same feel as pattern/mirror) but a
  // permanently-zeroed SharedValue stands in for the ambient gravity-pull argument - this point *is*
  // the gravity source, so nothing should pull it toward another center the way gravity pulls
  // pattern/mirror toward it (see useEpicenter.ts's own gravityHandle comment for the same reasoning).
  // useDragPointPhysics takes no frozen/pause flag at all - a two-finger long press stopping rotation/
  // zoom/mirror rotation (see stopAndSnapGesture in useCanvasGestures.ts) has nothing to do with
  // gravity's own pull or the well's dust, so neither is ever gated on it; gravity keeps doing whatever
  // it was already doing regardless.
  const gravityHandleZero = useSharedValue(0)
  const gravityHandle = useDragPointPhysics(bounceFriction, gravityHandleZero, followSpeed, handleBounce)
  // True only for the duration of an actual one-finger drag while 'gravity' is one of the active
  // targets - purely a "is a finger down on it right now" signal (see useEpicenter.ts's gravityActive).
  // gravityManualControl below is the one effectiveGravityCenterX/Y actually keys off, since a released
  // throw has to keep outliving this the whole time it's still bouncing/settling.
  const isDraggingGravity = useSharedValue(false)
  // Whether touch currently owns the gravity center over tilt - see its own comment in useEpicenter.ts
  // (which is what actually sets/clears this: true from the moment a gravity drag starts, cleared only
  // by the center-well snap or an explicit reset) and effectiveGravityCenterX/Y below, which is what
  // this actually gates.
  const gravityManualControl = useSharedValue(false)
  // Mirrored into a SharedValue for the same reason frozenShared exists in useDragPointPhysics.ts:
  // read inside a useAnimatedReaction worklet, a plain prop risks a stale capture rather than picking
  // up later changes. Gated on more than just the setting itself: web never gets real DeviceMotion
  // data (useTiltGravityCenter.ts bails out on Platform.OS === 'web' before ever subscribing, the same
  // check ControlGroupTopSheetContent.tsx already uses to hide the toggle there), so tiltX/tiltY sit
  // pinned at (0, 0) forever on web - treating tiltEnabled as "on" there would mean gravity permanently
  // loses to a fixed center the instant manual control lets go, exactly the teleport this whole
  // reworked handoff exists to avoid. Shared by every tilt-driven target now, not just gravity - passed
  // into useEpicenter for pattern/mirror's own version of this same gate.
  const tiltEnabledShared = useSharedValue(Platform.OS !== 'web' && settings.tiltEnabled)
  useEffect(() => {
    tiltEnabledShared.value = Platform.OS !== 'web' && settings.tiltEnabled
  }, [settings.tiltEnabled, tiltEnabledShared])
  // Whether 'gravity' is the currently active gesture target - gates effectiveGravityCenterX/Y below,
  // the same "worklet needs a SharedValue, not a stale-capturable plain prop" reasoning as
  // tiltEnabledShared just above. Tilt only ever moves the gravity well while gravity mode itself is
  // selected now; picking pattern, mirror, or speed instead leaves the well exactly where it was
  // (gravityHandle's own resting position) for the whole time you're tilt-controlling something else.
  const gravityTargetActiveShared = useSharedValue(activeTargets.has('gravity'))
  useEffect(() => {
    gravityTargetActiveShared.value = activeTargets.has('gravity')
  }, [activeTargets, gravityTargetActiveShared])

  // The single effective gravity center: gravityHandle's own live position while touch owns it
  // (gravityManualControl, tilt unavailable/off, or gravity simply isn't the active gesture target right
  // now - tracked 1:1, with no extra lag layered on top of whatever glideTo/startBounce is already doing
  // to it), or tilt's own output once gravity mode is selected and tilt takes back over. Gating on
  // gravityTargetActiveShared is what keeps the well parked exactly where it was while you're tilt-
  // controlling pattern/mirror instead - picking gravity mode is the only thing that ever moves it
  // again, same as picking pattern/mirror is the only thing that ever drags it by hand. withSpring called
  // directly inside the derivation (not a plain passthrough switch) is what lets a manual-to-tilt handoff
  // actually animate: Reanimated keeps a derived value's own animation state across re-evaluations, so
  // calling withSpring again the instant this flips to the tilt branch eases from wherever the value
  // currently sits (the dropped/thrown position) into tilt's live one, instead of popping straight there
  // - same spring feel useTiltGravityCenter.ts already uses internally for tilt's own raw-to-eased
  // motion. Feeds both the physics (via useEpicenter) and the marker's own on-screen position (see
  // SpiralHost's gravityCenterX/Y prop), so what you see is always exactly what pattern/
  // mirror are actually being pulled toward.
  const effectiveGravityCenterX = useDerivedValue(() => (!gravityTargetActiveShared.value || gravityManualControl.value || !tiltEnabledShared.value ? gravityHandle.x.value : withSpring(tiltX.value, TILT_EASE_SPRING)))
  const effectiveGravityCenterY = useDerivedValue(() => (!gravityTargetActiveShared.value || gravityManualControl.value || !tiltEnabledShared.value ? gravityHandle.y.value : withSpring(tiltY.value, TILT_EASE_SPRING)))

  // No rotation of its own to square up (the well has no orientation) - just springs the gravity
  // handle back to center and hands control back to tilt. The gravity group's own Reset
  // button (ControlGroupTopSheetContent) combines this with
  // setGravity(DEFAULT_GRAVITY)/setBounceFriction(DEFAULT_BOUNCE_FRICTION) on its own side - the same
  // "ephemeral half here, persisted half in the sheet's own onPress" split resetPattern/resetMirror
  // use, bridged the same way via useRegisterSwirlReset (all three in useResetActions.ts).
  const resetGravityPosition = useCallback(() => {
    gravityHandle.recenter()
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
    gravityManualControl.value = false
  }, [gravityHandle, gravityManualControl])

  return { effectiveGravityCenterX, effectiveGravityCenterY, gravityHandle, gravityManualControl, isDraggingGravity, resetGravityPosition, tiltEnabledShared }
}

// Drives GravityWell's particles (Spiral.tsx) - bounceFriction's own speed, full stop (see
// gravityParticleFrictionSpeed's own comment and GRAVITY_PARTICLE_FRICTION_MIN/MAX_SPEED in swirlMotion.ts).
// Gravity's own strength deliberately plays NO part in this: an earlier version added |gravity| on
// top of friction's baseline, on the theory that a stronger pull should also feel more urgent, but
// that swamped friction's own effect - at any real gravity value, gravity's contribution dominated
// the sum, so dragging Friction barely visibly changed anything. Gravity's strength already has its
// own indicator (the hole/particle size - see gravityParticleSizeScale in Spiral.tsx); size is
// gravity's job, speed is friction's, and mixing the two into one number just diluted both signals
// into one muddy one. Never gated on anything rotation/zoom/mirror-rotation-related - the well's
// swirl is gravity's own effect, not a speed control, so stopping those shouldn't also stop gravity
// from visibly doing its own thing. There's also no zero-speed case to guard against the way basePulse/
// foregroundCycleProgress need for their own: gravityParticleFrictionSpeed never reaches 0 on
// its own, so the well always has some visible flow regardless of where gravity's slider sits.
// Direction (falling in vs. emanating out) isn't this clock's job either - GravityParticle reads
// gravity's sign live, off the same `gravity` SharedValue already passed to Spiral. Its own
// hook, called after useEpicenter rather than from useGravityWell above, deliberately: every clock
// registers its own frame callback (via useLoopingProgress), and swirlScreen.gesture.test.tsx
// hardcodes the resulting registration order (indices 0-7, see its own comment on
// patternFrameCallback) to step gravity/mirror/pattern bounce physics directly - inserting a ninth
// ahead of any of those would silently shift every index after it and break those tests. Appending
// this one after useEpicenter's own two (indices 6-7) keeps it last instead.
export function useGravityParticleClock() {
  const { settings } = useSwirlSettings()
  const gravityParticleSpeed = gravityParticleFrictionSpeed(settings.bounceFriction, MAX_BOUNCE_FRICTION, GRAVITY_PARTICLE_FRICTION_MIN_SPEED, GRAVITY_PARTICLE_FRICTION_MAX_SPEED)
  const { progress: gravityParticleProgress, rate: gravityParticleRate } = useLoopingProgress(GRAVITY_PARTICLE_BASE_DURATION_MS, gravityParticleSpeed, false)

  return { gravityParticleProgress, gravityParticleRate }
}
