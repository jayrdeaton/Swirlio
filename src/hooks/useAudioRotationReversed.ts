import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'

// audioRotationReversed's own persistence - see the hydrate/save effects below. Versioned/named the
// same way useSwirlSettings.tsx's own SETTINGS_STORAGE_KEY is (and useLookHistory.tsx's own
// LOOK_HISTORY_STORAGE_KEY), kept as its own separate key since this is this screen's own local
// state, not part of the SwirlSettings context.
const AUDIO_ROTATION_REVERSED_STORAGE_KEY = 'swirlio.audioRotationReversed.v1'
// Same 400ms debounce useSwirlSettings.tsx's own settings writer (and useLookHistory.tsx's own) uses
// - see that file's PERSIST_DEBOUNCE_MS for why (a hot key can flip this dozens of times a second;
// only the value it settles on is worth a write).
const SESSION_STATE_PERSIST_DEBOUNCE_MS = 400

// Exists purely so useCanvasGestures.ts's stopAndSnapGesture has something to act on while audio-
// reactive mode is driving rotation instead of the rotationSpeed/zoomSpeed sliders: effectiveRotationSpeed's
// audio-reactive branch is always non-negative on its own (mapped straight from treble via
// mapAudioBand, whose own min is 0), so negating settings.rotationSpeed there has nothing to flip.
// PERSISTENT across the mic turning off and back on (see the hydrate/save effects below, the same
// shape useLookHistory.tsx's own lookHistory uses) - flipping direction is a deliberate choice about
// which way the art should spin, not a transient tool mode, so there's no reason turning the mic off
// and back on, or relaunching the app entirely, should silently discard it. Kept as its own local,
// self-persisted piece of state rather than folded into useSwirlSettings: unlike gestureTarget,
// this is read continuously (every render feeds it straight into effectiveRotationSpeed), not just
// seeded once, so it has to stay real component state that setAudioRotationReversed can update
// synchronously - a context round-trip would only add a layer with nothing to gain here.
export function useAudioRotationReversed() {
  const [audioRotationReversed, setAudioRotationReversed] = useState(false)

  // Gates the debounced save effect below (not this screen's own first paint - see its own comment) so
  // it doesn't fire its very first write with audioRotationReversed still at its freshly-mounted
  // default, clobbering whatever a previous launch actually saved before the read below has resolved.
  const [audioRotationReversedHydrated, setAudioRotationReversedHydrated] = useState(false)

  // Restores audioRotationReversed from a previous launch, and keeps saving it back as it changes -
  // the same "read once on mount, debounce writes" shape useSwirlSettings.tsx (and useLookHistory.tsx's
  // own lookHistory) uses, just kept local to this component instead of routed through that context
  // (see audioRotationReversed's own comment above for why it stayed out of there). Deliberately NOT
  // gating this screen's own first paint on hydration finishing the way useSwirlSettings.tsx's `ready`
  // does for settings - SwirlScreen already only mounts once settings are hydrated, and blocking it a
  // second time here just to avoid a mic-reactive spin briefly reading forward for a frame isn't worth
  // another splash-screen-style gate; nothing about the art itself flashes.
  useEffect(() => {
    let isMounted = true

    AsyncStorage.getItem(AUDIO_ROTATION_REVERSED_STORAGE_KEY)
      .then((rawAudioRotationReversed) => {
        if (!isMounted) return
        if (rawAudioRotationReversed === 'true') setAudioRotationReversed(true)
        setAudioRotationReversedHydrated(true)
      })
      .catch(() => {
        if (isMounted) setAudioRotationReversedHydrated(true)
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Debounced the same way useSwirlSettings.tsx's own settings writer is (see PERSIST_DEBOUNCE_MS
  // there) - stopAndSnapGesture can fire this dozens of times in quick succession.
  useEffect(() => {
    if (!audioRotationReversedHydrated) return

    const id = setTimeout(() => {
      AsyncStorage.setItem(AUDIO_ROTATION_REVERSED_STORAGE_KEY, String(audioRotationReversed)).catch(() => {
        // ignore persistence errors and keep app responsive
      })
    }, SESSION_STATE_PERSIST_DEBOUNCE_MS)

    return () => clearTimeout(id)
  }, [audioRotationReversedHydrated, audioRotationReversed])

  return [audioRotationReversed, setAudioRotationReversed] as const
}
