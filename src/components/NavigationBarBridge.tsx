import { NavigationBar } from 'expo-navigation-bar'
import { useTheme } from 'react-native-paper'

import { navigationBarButtonStyle } from '@/constants/navigationBar'
import { useControlGroupSheetDrawer } from '@/hooks/controlGroups'
import { useSwirlSettings } from '@/hooks/useSwirlSettings'

// Keeps Android's 3-button navigation bar readable now that it sits straight over the app with no
// scrim (see navigationBarButtonStyle). isOpen, not isVisible: the buttons flip as the sheets start
// to slide in or out, not after. Renders nothing on iOS and web (expo-navigation-bar's component is a
// no-op there), and has no effect under gesture navigation, whose handle picks its own color.
// Mounted inside both sheet providers in _layout.tsx, next to RootStack, since it reads the sheets.
export function NavigationBarBridge() {
  const { settings } = useSwirlSettings()
  const { dark } = useTheme()
  const { isOpen } = useControlGroupSheetDrawer()
  return <NavigationBar style={navigationBarButtonStyle({ backgroundColors: settings.backgroundColors, darkTheme: dark, sheetOpen: isOpen })} />
}
