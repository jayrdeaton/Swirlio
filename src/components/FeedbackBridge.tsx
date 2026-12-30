import { FeedbackPressProvider, useHapticSettings } from '@rific/feedback-press'
import { type ReactNode, useEffect } from 'react'
import * as RNPaper from 'react-native-paper'

import { usePressSounds } from '@/hooks/useMechanicalSounds'
import { useSwirlSettings } from '@/hooks/useSwirlSettings'

// Bridges the persisted hapticsEnabled setting into @rific/feedback-press's own runtime context -
// every haptic call site in the app (manual useVibration() calls and every auto-haptic FAB/button)
// already gates on HapticSettingsContext.settings.vibrate, so this is the only place the toggle
// needs to be wired in.
function HapticsSettingsBridge() {
  const { settings } = useSwirlSettings()
  const { set } = useHapticSettings()

  useEffect(() => {
    set({ vibrate: settings.hapticsEnabled })
  }, [settings.hapticsEnabled, set])

  return null
}

// @rific/feedback-press's provider, fed from this app's settings, so it sits below
// SwirlSettingsProvider. soundInitialValue is live, not only a seed: the provider adopts each change
// of settings.soundEnabled, which is what gates both button presses and every useGatedAudioPool
// (see useMechanicalSounds.ts).
export function FeedbackBridge({ children }: { children: ReactNode }) {
  const { settings } = useSwirlSettings()
  const sound = usePressSounds()

  return (
    <FeedbackPressProvider initialValue={{ vibrate: true }} soundInitialValue={{ enabled: settings.soundEnabled }} paper={RNPaper} sound={sound}>
      <HapticsSettingsBridge />
      {children}
    </FeedbackPressProvider>
  )
}
