import { useAudioPool, useGatedAudioPool } from '@rific/feedback-press/audio'
import { useMemo } from 'react'

import { useSwirlSettings } from '@/hooks/useSwirlSettings'

// Relative, not the @/ alias - Metro resolves static asset requires against the file's own
// location, so these have to stay relative regardless of the rest of this file's import style.
const TYPEWRITER_SOUND = require('../../assets/sounds/mechanical-typewriter.wav')
const SHUTTER_SOUND = require('../../assets/sounds/mechanical-shutter.wav')
const RELAY_SOUND = require('../../assets/sounds/mechanical-relay.wav')

// The sounds the app plays itself (canvas gestures, the target fan, wall bounces). useGatedAudioPool
// checks @rific/feedback-press's Sound setting, which FeedbackBridge keeps equal to
// settings.soundEnabled, so callers never check it. One hook per clip, so a caller only makes players
// for the clips it plays.
export const useTypewriterSound = () => useGatedAudioPool(TYPEWRITER_SOUND)
export const useShutterSound = () => useGatedAudioPool(SHUTTER_SOUND)
export const useRelaySound = () => useGatedAudioPool(RELAY_SOUND)

// The sounds every button press plays, for FeedbackPressProvider's `sound`. useAudioPool with this app's
// own setting, not useGatedAudioPool: this runs above the provider it feeds, where useGatedAudioPool
// would read the package's default setting. The provider checks the setting again before each press.
export function usePressSounds() {
  const { settings } = useSwirlSettings()
  const selection = useAudioPool(TYPEWRITER_SOUND, { enabled: settings.soundEnabled })
  const notification = useAudioPool(SHUTTER_SOUND, { enabled: settings.soundEnabled })
  return useMemo(() => ({ selection, notification }), [selection, notification])
}
