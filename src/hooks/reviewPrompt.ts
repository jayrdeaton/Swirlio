import { createReviewPrompt } from '@rific/review-prompt'
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'

// Asks for a store rating after a few good moments. There's nothing to win here, so a good moment is a stretch of
// playing with the canvas, its controls hidden, reported as the controls come back (useControlsVisibility.ts).
// The package decides when: three of them, three days after the app was first opened, once a version and 120 days apart.
// Never on the web, and never from a button. The root layout imports this file, since creating it notes that first day.
export const reviewPrompt = createReviewPrompt()

// How long the canvas has to have been played with.
const PLAYED_MS = 60_000
// How long the controls have to stay back, so the prompt doesn't come up under a finger still on the canvas.
const SETTLE_MS = 1000

export function usePlayedGoodMoment(controlsVisible: boolean): void {
  const playingSince = useRef<number | null>(null)
  useEffect(() => {
    if (!controlsVisible) {
      playingSince.current = Date.now()
      // Time in the background isn't playing, so coming back starts the stretch over.
      const subscription = AppState.addEventListener('change', (state) => {
        playingSince.current = state === 'active' ? Date.now() : null
      })
      return () => subscription.remove()
    }
    const since = playingSince.current
    playingSince.current = null
    if (since === null || Date.now() - since < PLAYED_MS) return
    const timer = setTimeout(() => void reviewPrompt.goodMoment(), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [controlsVisible])
}
