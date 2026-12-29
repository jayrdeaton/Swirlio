import { useCallback, useMemo, useState } from 'react'

import { computeEffectiveSwirlValues } from '@/constants/effectiveSwirlValues'

import { useSwirlSettings } from './useSwirlSettings'

// What the canvas actually runs on: the sliders' own values, or audio-reactive mode's stand-ins for them
// (computeEffectiveSwirlValues has the full band-to-property mapping), with Pause on top of either.
export function useEffectiveSwirlValues(audioRotationReversed: boolean, treble: number, mid: number, loudness: number) {
  const { settings } = useSwirlSettings()

  // Backs the corner Pause/Play FAB (see OnScreenControls' own pauseFab) - forces every speed-driven
  // effective value to 0 below (see the frozen-aware override right after effectiveSwirlValues) without
  // touching a single slider, so Play always resumes exactly what the sliders already said. Session-
  // only, same as useControlsVisibility.ts's gestureFanOpen: a "stop the show for now" toggle, not a
  // standing preference worth persisting across launches. toggleFrozen is the only way this turns ON; it
  // turns back OFF either via the same toggle, or automatically the moment a live
  // rotation/mirror-rotation/zoom/ mirror-cycle drag actually releases (see
  // applyPatternRotationRelease/applyMirrorRotationRelease in useSwirlRotation.ts, applyZoomRelease in
  // useSwirlZoom.ts, applyMirrorCycleRelease in useColorCycles.ts) - a screen gesture always wins over a
  // stale pause.
  const [frozen, setFrozen] = useState(false)
  const toggleFrozen = useCallback(() => setFrozen((current) => !current), [])
  // The top-left EdgeRevealZone's own bonus (see its own onPause prop comment) - forces frozen on
  // rather than toggling it like the pauseFab's ordinary tap does, since revealing the controls should
  // always land on a deliberate pause, never accidentally resume one already in flight.
  const pause = useCallback(() => setFrozen(true), [])

  // frozen (see the corner Pause/Play FAB above) forces every speed-driven value to a hard 0 here, on
  // top of whatever computeEffectiveSwirlValues already resolved (slider-driven or audio-reactive
  // alike) - an override, not a replacement of that function's own logic, the same "override, not
  // boost" shape audio-reactive mode itself already uses (see that function's own comment). Only the
  // actual rates get zeroed - crop/hole radius, mirror gap, and tightness are shape parameters, not
  // speeds, so pausing leaves them exactly where computeEffectiveSwirlValues already put them.
  //
  // patternVisible off gets its own, narrower override rather than reusing frozen's full one: there's
  // no point spending a frame computing a rotation/zoom nobody can see (see Spiral.tsx's own
  // patternVisible prop - hidden means the pattern's stroked Path doesn't even mount), but
  // mirrorRotation and the two color-cycle speeds don't get the same treatment here, unlike frozen's
  // own override above. mirrorRotation spins the *whole* kaleidoscope assembly (Spiral.tsx's own
  // kaleidoscopeMatrix, shared by every KaleidoscopeCopy) - beads render inside that exact same Group,
  // so stopping it while only the pattern's own linework is hidden would also freeze beads' own
  // wedge-mirrored position, which have nothing to do with this toggle. The cycle speeds drive
  // `background`, which also feeds the mirror's own alternating-color fill (Spiral.tsx's
  // backgroundFill) - a separate, still-visible feature this toggle was never meant to touch either.
  // rotationSpeed and zoomSpeed are the two genuinely exclusive to the pattern's own linework:
  // rotationSpeed only ever reaches innerTransform (never particleTransform, which is deliberately
  // rotation-free - see Spiral.tsx's own comment), and zoomSpeed's pulse only ever feeds pattern
  // geometry, nothing beads read.
  const effectiveSwirlValues = useMemo(() => {
    const raw = computeEffectiveSwirlValues(settings, audioRotationReversed, treble, mid, loudness)
    if (frozen) return { ...raw, effectiveRotationSpeed: 0, effectiveMirrorRotationSpeed: 0, effectiveZoomSpeed: 0, effectiveForegroundCycleSpeed: 0, effectiveBackgroundCycleSpeed: 0 }
    if (!settings.patternVisible) return { ...raw, effectiveRotationSpeed: 0, effectiveZoomSpeed: 0 }
    return raw
  }, [settings, audioRotationReversed, treble, mid, loudness, frozen])

  return { ...effectiveSwirlValues, frozen, pause, setFrozen, toggleFrozen }
}
