import { useCallback, useEffect } from 'react'
import { useDerivedValue, useSharedValue } from 'react-native-reanimated'

import { MAX_RADIUS_TO_REFERENCE_RATIO, RIPPLE_BASE_COUNT, rippleModulus, rippleSpacing } from '@/constants/rippleMath'
import { MIN_FLICK_SPEED, PULSE_DURATION_MS } from '@/constants/swirlMotion'

import { useLoopingProgress } from './useLoopingProgress'
import { useSwirlSettings } from './useSwirlSettings'

type SwirlZoomOptions = {
  effectiveTightness: number
  effectiveZoomSpeed: number
  selection: () => void
  setFrozen: (frozen: boolean) => void
}

// The pattern's zoom: the pulse clock, a pinch's or drag's live nudge on top of it, and a drag's release.
export function useSwirlZoom({ effectiveTightness, effectiveZoomSpeed, selection, setFrozen }: SwirlZoomOptions) {
  const { settings, setZoomSpeed } = useSwirlSettings()

  // Ripples always travel rippleModulus's off-screen buffer past the visible radius before
  // wrapping, regardless of the crop radius - cropping is now a single clip drawn over the whole
  // pattern group in Spiral.tsx, entirely independent of ripple position. Making cropRadius affect
  // this instead (as an earlier version of this did for its old boolean fadeEdges) meant every
  // ripple's already-in-flight position jumped the instant you changed it.
  //
  // The lap is stretched by that same modulus so a ripple still reaches the visible radius - progress
  // 1 - in the same wall-clock time a plain PULSE_DURATION_MS lap would give it; only the off-screen
  // room takes the rest of the lap. rippleModulus depends on tightness (spacing), so this has to be
  // recomputed from effectiveTightness here too, not settings.tightness - matching what the patterns
  // compute from their own tightness SharedValue every frame (which mirrors effectiveTightness too,
  // see its own sync effect in useSwirlSharedValues.ts) is what keeps the wrap an exact multiple of
  // spacing at any tightness, with zero seam, audio-reactive or not. useLoopingProgress's own per-frame
  // accumulator just reads whatever duration is current each frame, so retuning this as tightness changes
  // doesn't jump either.
  // zoomSpeed is bipolar (negative reverses, 0 stops), but useLoopingProgress expects a plain
  // positive rate and handles its own stopping via a paused flag - so direction is split off into the
  // `reversed` shared value below (which the zoom patterns read to negate their pulse), and 0 is
  // routed through as "paused" here rather than reaching baseDurationMs/speed as an actual divide.
  // fixedSpacing widens the same modulus the ripple patterns compute for themselves (see
  // RingsPattern/PolygonPattern/StarPattern) to MAX_RADIUS_TO_REFERENCE_RATIO laps instead of 1 - has
  // to match exactly, or the pulse clock and what the patterns actually render fall out of sync.
  // `paused` (basePulsePaused) goes unused for its own reset-spring purposes here (unlike
  // useSwirlRotation.ts's baseRotationPaused/mirrorPaused) - zoom has no reset spring of its own to
  // protect from the per-frame accumulator. It's still threaded into useEpicenter, though, for a second,
  // unrelated reason: suspending the ambient accumulator for the duration of an outer-field drag targeting
  // pattern, same as baseRotationPaused - see useEpicenter.ts's own onStart/onEnd comment for why.
  // Named (not inlined into the useLoopingProgress call below) so the speed-rate bridge's own
  // writeZoomRateLive fast path (useSpeedRateWriters.ts) can divide by the exact same value rather than
  // recomputing a second, possibly-drifting copy of this formula.
  const zoomBaseDurationMs = PULSE_DURATION_MS * rippleModulus(rippleSpacing(RIPPLE_BASE_COUNT, effectiveTightness), settings.fixedSpacing ? MAX_RADIUS_TO_REFERENCE_RATIO : 1)
  const { progress: basePulse, paused: basePulsePaused, rate: zoomRate } = useLoopingProgress(zoomBaseDurationMs, Math.abs(effectiveZoomSpeed), effectiveZoomSpeed === 0)
  // Zoom direction only - rotation direction is handled entirely within useSwirlRotation.ts's own effect,
  // it doesn't need a shared value since nothing reads it inside a pattern's own render/worklet code.
  // effectiveZoomSpeed is never negative in audio-reactive mode (mid maps onto 0..MAX_ZOOM_SPEED, no
  // direction of its own to carry), so this reads correctly as "always growing" in that mode with no
  // special-casing needed here.
  const reversed = useSharedValue(effectiveZoomSpeed < 0)
  // basePulse (above) is the auto-cycling clock useLoopingProgress owns, and manualPulseOffset is a
  // live, gesture-owned nudge layered on top of it while a pinch targeting the pattern is in
  // progress - see useCanvasPinch.ts's onUpdate/onEnd for how each is written. pulse (derived
  // from the two) is what actually reaches Spiral, so live pinch feedback shows up on screen without
  // basePulse itself ever leaving useLoopingProgress's own care.
  const manualPulseOffset = useSharedValue(0)
  const pulse = useDerivedValue(() => basePulse.value + manualPulseOffset.value)

  // Same fast-flick/slow-deliberate-stop split as useSwirlRotation.ts's own releases, for pattern's own
  // zoom - no snap check on the slow path, though: zoom has no orientation the way rotation does (see
  // trySnapPatternRotation's own comment), so a full stop is the whole story here. lapsPerSecond is
  // already unit-converted by useEpicenter.ts's own RADIAL_PIXELS_TO_PULSE_SCALE (radial screen pixels
  // -> fraction of a zoom lap); this just carries that through zoomBaseDurationMs -> zoomSpeed's own
  // unit, the same way DEGREES_PER_SECOND_TO_ROTATION_SPEED does for rotation, inverting basePulse's
  // own rate = zoomSpeed / zoomBaseDurationMs relationship (see its own useLoopingProgress call above).
  // Same take-over-not-snap-back fix as applyPatternRotationRelease there, for basePulse instead of
  // baseRotation.
  const applyZoomRelease = useCallback(
    (lapsPerSecond: number) => {
      const nextZoomSpeed = (lapsPerSecond * zoomBaseDurationMs) / 1000
      if (Math.abs(nextZoomSpeed) < MIN_FLICK_SPEED) {
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        zoomRate.value = 0
        setZoomSpeed(0)
      } else {
        zoomRate.value = Math.abs(nextZoomSpeed) / zoomBaseDurationMs
        // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
        reversed.value = nextZoomSpeed < 0
        setZoomSpeed(nextZoomSpeed)
      }
      // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
      basePulsePaused.value = false
      // See useSwirlRotation.ts's applyPatternRotationRelease - same "a completed drag always wins over a
      // stale Pause" reasoning, just for zoom instead of rotation.
      setFrozen(false)
      selection()
    },
    [basePulsePaused, reversed, selection, setFrozen, setZoomSpeed, zoomBaseDurationMs, zoomRate]
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
    reversed.value = effectiveZoomSpeed < 0
  }, [effectiveZoomSpeed, reversed])

  return { applyZoomRelease, basePulse, basePulsePaused, manualPulseOffset, pulse, reversed, zoomBaseDurationMs, zoomRate }
}
