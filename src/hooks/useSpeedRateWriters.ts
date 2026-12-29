import { useCallback, useMemo } from 'react'
import { SharedValue } from 'react-native-reanimated'

import { gravityParticleFrictionSpeed } from '@/constants/gravityWellMath'
import { BASE_CYCLE_DURATION_MS, BASE_ROTATION_DURATION_MS, GRAVITY_PARTICLE_BASE_DURATION_MS, GRAVITY_PARTICLE_FRICTION_MAX_SPEED, GRAVITY_PARTICLE_FRICTION_MIN_SPEED } from '@/constants/swirlMotion'
import { MAX_BOUNCE_FRICTION } from '@/constants/swirlSettingsRanges'

import { SpeedRateWriters, useRegisterSpeedRateWriters } from './speedRateBridge'

const ignoreLiveSpeed = () => {}

type SpeedRateTargets = {
  backgroundCycleRate: SharedValue<number>
  baseRotationRate: SharedValue<number>
  foregroundCycleRate: SharedValue<number>
  // Paused (useEffectiveSwirlValues.ts)
  frozen: boolean
  gravityParticleRate: SharedValue<number>
  mirrorRotationRate: SharedValue<number>
  mirrorRotationSign: SharedValue<number>
  reversed: SharedValue<boolean>
  zoomBaseDurationMs: number
  zoomRate: SharedValue<number>
}

// The speed-rate bridge (see speedRateBridge.tsx) - a low-latency fast path alongside the settings to
// effect sync in the hooks that own each clock (useSwirlRotation, useSwirlZoom, useColorCycles,
// useGravityWell), letting the 6 speed-driving sliders in ControlGroupBottomSheetContent
// (a sibling of SwirlScreen, not a descendant - see _layout.tsx) write straight to these rate
// SharedValues from their own onUpdate, instead of waiting for a settings state update to round-trip
// through a full re-render of the screen and back out through those effects. Each callback
// below replicates exactly what its own authoritative effect already computes - never a *replacement*
// for that effect, which stays the sole source of truth and silently overwrites whatever these write
// on its own next pass regardless. Rotation/mirror rotation/zoom can also be set live from the
// canvas's own outer-field drag (see useEpicenter.ts) - a separate write path straight into the real
// settings, not this bridge, which exists purely for the sliders.
//
// While paused, every clock but Friction's ignores its slider: the effects are holding those speeds at 0,
// and since that 0 doesn't change as a slider moves, none of them would run again to overwrite a live
// write, which would set the pattern going with the button still on Play. The slider still saves its
// value, and Play's own change of speed is what starts the clock at it.
export function useSpeedRateWriters({ backgroundCycleRate, baseRotationRate, foregroundCycleRate, frozen, gravityParticleRate, mirrorRotationRate, mirrorRotationSign, reversed, zoomBaseDurationMs, zoomRate }: SpeedRateTargets) {
  const writeRotationRateLive = useCallback(
    (speed: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      baseRotationRate.value = (360 / BASE_ROTATION_DURATION_MS) * speed
    },
    [baseRotationRate]
  )

  const writeMirrorRotationRateLive = useCallback(
    (speed: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      mirrorRotationRate.value = Math.abs(speed) / BASE_ROTATION_DURATION_MS
      // Skips the sign write at exactly 0 - same -0 reasoning as mirrorRotationSign's own sync effect in
      // useSwirlRotation.ts.
      if (speed !== 0) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        mirrorRotationSign.value = speed < 0 ? -1 : 1
      }
    },
    [mirrorRotationRate, mirrorRotationSign]
  )

  const writeZoomRateLive = useCallback(
    (speed: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      zoomRate.value = Math.abs(speed) / zoomBaseDurationMs
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      reversed.value = speed < 0
    },
    [zoomRate, reversed, zoomBaseDurationMs]
  )

  const writeForegroundCycleRateLive = useCallback(
    (speed: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      foregroundCycleRate.value = speed / BASE_CYCLE_DURATION_MS
    },
    [foregroundCycleRate]
  )

  const writeBackgroundCycleRateLive = useCallback(
    (speed: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      backgroundCycleRate.value = speed / BASE_CYCLE_DURATION_MS
    },
    [backgroundCycleRate]
  )

  // gravityParticleProgress's own useLoopingProgress call (useGravityWell.ts) passes a literal `false` (see
  // its own comment): the well's swirl is gravity's effect, not a speed-mode control, so nothing gates this.
  // Takes the raw bounceFriction value straight off the slider and applies the same transform the
  // authoritative gravityParticleSpeed computation there uses, so this can never drift from it.
  const writeGravityParticleRateLive = useCallback(
    (bounceFriction: number) => {
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      gravityParticleRate.value = gravityParticleFrictionSpeed(bounceFriction, MAX_BOUNCE_FRICTION, GRAVITY_PARTICLE_FRICTION_MIN_SPEED, GRAVITY_PARTICLE_FRICTION_MAX_SPEED) / GRAVITY_PARTICLE_BASE_DURATION_MS
    },
    [gravityParticleRate]
  )

  // Bundled once so useRegisterSpeedRateWriters only actually re-registers when Pause or one of the 6
  // individual write callbacks above changed, not on every unrelated SwirlScreen render - see
  // speedRateBridge.tsx's own comment on why this is a single object rather than 6 separate params.
  const speedRateWriters = useMemo<SpeedRateWriters>(
    () => ({
      writeRotationRate: frozen ? ignoreLiveSpeed : writeRotationRateLive,
      writeMirrorRotationRate: frozen ? ignoreLiveSpeed : writeMirrorRotationRateLive,
      writeZoomRate: frozen ? ignoreLiveSpeed : writeZoomRateLive,
      writeForegroundCycleRate: frozen ? ignoreLiveSpeed : writeForegroundCycleRateLive,
      writeBackgroundCycleRate: frozen ? ignoreLiveSpeed : writeBackgroundCycleRateLive,
      writeGravityParticleRate: writeGravityParticleRateLive
    }),
    [frozen, writeRotationRateLive, writeMirrorRotationRateLive, writeZoomRateLive, writeForegroundCycleRateLive, writeBackgroundCycleRateLive, writeGravityParticleRateLive]
  )
  useRegisterSpeedRateWriters(speedRateWriters)
}
