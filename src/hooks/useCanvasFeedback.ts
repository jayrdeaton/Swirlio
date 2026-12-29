import { useVibration } from '@rific/feedback-press'
import { useCallback } from 'react'

import { useRelaySound, useShutterSound, useTypewriterSound } from './useMechanicalSounds'

// The canvas's own haptics, each paired with the sound that goes with it.
export function useCanvasFeedback() {
  const { medium, notification: hapticNotification, selection: hapticSelection } = useVibration()
  const playTypewriter = useTypewriterSound()
  const playShutter = useShutterSound()
  // useVibration() only ever fires the haptic half of feedback - Pressable/FAB get the matching
  // typewriter/shutter sound for free via FeedbackSoundBridge's SoundContext, but every gesture
  // handler on the canvas (tap, gesture-target picks, transport resets, etc.) calls
  // selection()/notification() directly, bypassing that wiring entirely. Wrapping both once here,
  // with the same selection->typewriter/notification->shutter mapping FeedbackSoundBridge already
  // uses, covers every one of those call sites without touching each individually.
  const selection = useCallback(() => {
    hapticSelection()
    playTypewriter()
  }, [hapticSelection, playTypewriter])
  const notification = useCallback(() => {
    hapticNotification()
    playShutter()
  }, [hapticNotification, playShutter])
  // Every point's onBounce callback (gravityHandle in useGravityWell.ts, plus pattern/mirror inside
  // useEpicenter) already meant "fire a haptic on every wall hit" - this adds the relay sound to
  // that same moment rather than introducing a second, parallel callback plumbed through both call
  // sites. playRelay self-gates on settings.soundEnabled already (see useMechanicalSounds.ts), the
  // same way medium() self-gates on hapticsEnabled, so neither needs an extra check here.
  const playRelay = useRelaySound()
  const handleBounce = useCallback(() => {
    medium()
    playRelay()
  }, [medium, playRelay])

  return { handleBounce, medium, notification, selection }
}
