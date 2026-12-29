import { useCallback } from 'react'

import { BASE_CYCLE_DURATION_MS } from '@/constants/swirlMotion'
import { MAX_CYCLE_SPEED } from '@/constants/swirlSettingsRanges'

import { useLoopingProgress } from './useLoopingProgress'
import { useSwirlSettings } from './useSwirlSettings'

type ColorCyclesOptions = {
  effectiveBackgroundCycleSpeed: number
  effectiveForegroundCycleSpeed: number
  selection: () => void
  setFrozen: (frozen: boolean) => void
}

// The foreground and background color lists' own clocks, and the mirror drag that sets both speeds.
export function useColorCycles({ effectiveBackgroundCycleSpeed, effectiveForegroundCycleSpeed, selection, setFrozen }: ColorCyclesOptions) {
  const { setBackgroundCycleSpeed, setForegroundCycleSpeed } = useSwirlSettings()

  // Each list cycles on its own clock, independent of rotation, pulse, and each other - that
  // decoupling (and the fact there are two of them) is the whole point: colour cycling used to
  // piggyback on the rotation angle, so it was locked to the spin rate and shared between lists. Never
  // paused - see useGravityWell.ts's gravityParticleProgress's own identical literal-`false` for why:
  // neither has anything left to gate it on now that there's no app-wide "speed" stop concept.
  const { progress: foregroundCycleProgress, rate: foregroundCycleRate } = useLoopingProgress(BASE_CYCLE_DURATION_MS, effectiveForegroundCycleSpeed, false)
  const { progress: backgroundCycleProgress, rate: backgroundCycleRate } = useLoopingProgress(BASE_CYCLE_DURATION_MS, effectiveBackgroundCycleSpeed, false)
  // The bounds useEpicenter.ts's own outer-field radial fader clamps mirror's live cycle-rate write to
  // (see its own minCycleRate/maxCycleRate param comment), in foregroundCycleRate/backgroundCycleRate's
  // own laps-per-ms unit. Symmetric around 0, matching the setting's own bipolar MIN_CYCLE_SPEED (see
  // its own comment): sweeping the touch inward reads as a positive rate, outward as negative (see
  // useEpicenter.ts's onUpdate for the sign flip). Plain numbers, not SharedValues: neither bound ever
  // changes at runtime.
  const maxCycleRate = MAX_CYCLE_SPEED / BASE_CYCLE_DURATION_MS
  const minCycleRate = -maxCycleRate

  // Mirror's own outer-field radial axis (see useEpicenter.ts's onUpdate/onEnd) - a live fader, not a
  // flick: foreground/backgroundCycleSpeed is bipolar (see MIN_CYCLE_SPEED's own comment), and this
  // gesture matches it - it hands back a signed rate in minCycleRate..maxCycleRate's own [-max, max]
  // (see their declaration above), positive for a touch swept inward, negative for outward (see
  // useEpicenter.ts's onUpdate for the sign flip). rateLapsPerMs already sits at its final, clamped
  // value the moment a finger lifts, so this just carries it back through BASE_CYCLE_DURATION_MS into
  // foregroundCycleSpeed/backgroundCycleSpeed's own unit - both lists always move together off this one
  // gesture, since there's nothing on a single radial axis to tell them apart by. No MIN_FLICK_SPEED
  // deadzone or manual clamping needed either - setForegroundCycleSpeed/setBackgroundCycleSpeed already
  // clamp to MIN_CYCLE_SPEED/MAX_CYCLE_SPEED internally, same as every other setter call on the canvas.
  const applyMirrorCycleRelease = useCallback(
    (rateLapsPerMs: number) => {
      const nextSpeed = rateLapsPerMs * BASE_CYCLE_DURATION_MS
      setForegroundCycleSpeed(nextSpeed)
      setBackgroundCycleSpeed(nextSpeed)
      // See useSwirlRotation.ts's applyPatternRotationRelease - same "a completed drag always wins over a
      // stale Pause" reasoning, just for mirror cycle speed instead of rotation.
      setFrozen(false)
      selection()
    },
    [selection, setBackgroundCycleSpeed, setForegroundCycleSpeed, setFrozen]
  )

  return { applyMirrorCycleRelease, backgroundCycleProgress, backgroundCycleRate, foregroundCycleProgress, foregroundCycleRate, maxCycleRate, minCycleRate }
}
