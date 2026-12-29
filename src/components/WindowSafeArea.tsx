import { type ReactNode, useMemo } from 'react'
import { Platform } from 'react-native'
import { type EdgeInsets, SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'

// Only an iPad's windows have them. On Android the same measurement is about the display's rounded corners.
const IPAD = Platform.OS === 'ios' && Platform.isPad

// How much lower than its safe area a window has to ask things to start before it's for the window's own buttons. They
// ask for 43 points; a full screen's rounded corners ask for 9 with the status bar hidden (measured on an iPad Pro
// 13-inch on iPadOS 27, 2026-12-29), and nothing should move for those.
const BUTTONS_ASK = 24

// The safe area with its top moved below the window's buttons, or as it was when there are none to clear. `clear` is
// iPadOS's own answer: the safe area with whatever is in the window's corners left out.
export function pastWindowButtons(insets: EdgeInsets, clear: EdgeInsets): EdgeInsets {
  return clear.top - insets.top >= BUTTONS_ASK ? { ...insets, top: clear.top } : insets
}

// In a window smaller than the screen, iPadOS draws the window's own buttons (close, minimize, full screen) over the
// app's top left corner, which its safe area leaves out, so they covered whatever button is there and took its taps.
// This hands the whole app a safe area that starts under them. Full screen, and everywhere but an iPad, it changes nothing.
// HexFleet has the same one, and @tastic/shell its WindowControlsInsets.
export function WindowSafeArea({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const clear = useSafeAreaInsets({ cornerAdaptation: 'vertical' })
  const value = useMemo(() => (IPAD ? pastWindowButtons(insets, clear) : insets), [insets, clear])
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>
}
