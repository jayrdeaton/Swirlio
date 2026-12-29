import { render } from '@testing-library/react-native'
import { NavigationBar } from 'expo-navigation-bar'
import { useTheme } from 'react-native-paper'

import { NavigationBarBridge } from '@/components/NavigationBarBridge'
import { useControlGroupSheetDrawer } from '@/hooks/controlGroups'
import { useSwirlSettings } from '@/hooks/useSwirlSettings'

jest.mock('expo-navigation-bar', () => ({ NavigationBar: jest.fn(() => null) }))
jest.mock('react-native-paper', () => ({ useTheme: jest.fn() }))
jest.mock('@/hooks/controlGroups', () => ({ useControlGroupSheetDrawer: jest.fn() }))
jest.mock('@/hooks/useSwirlSettings', () => ({ useSwirlSettings: jest.fn() }))

const mockedNavigationBar = NavigationBar as unknown as jest.Mock
const mockedUseTheme = useTheme as jest.Mock
const mockedUseSheets = useControlGroupSheetDrawer as jest.Mock
const mockedUseSwirlSettings = useSwirlSettings as jest.Mock

function mockState({ backgroundColors = ['#000000'], dark = false, isOpen = false }: { backgroundColors?: string[]; dark?: boolean; isOpen?: boolean }) {
  mockedUseSwirlSettings.mockReturnValue({ settings: { backgroundColors } })
  mockedUseTheme.mockReturnValue({ dark })
  mockedUseSheets.mockReturnValue({ isOpen })
}

function lastStyle() {
  return mockedNavigationBar.mock.calls[mockedNavigationBar.mock.calls.length - 1][0].style
}

describe('NavigationBarBridge', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('sets light buttons over the default black canvas, even in light mode', async () => {
    mockState({ dark: false })
    await render(<NavigationBarBridge />)
    expect(lastStyle()).toBe('light')
  })

  it('sets dark buttons over a white canvas', async () => {
    mockState({ backgroundColors: ['#FFFFFF'] })
    await render(<NavigationBarBridge />)
    expect(lastStyle()).toBe('dark')
  })

  it('follows the theme while the sheets are open, and the canvas again once they close', async () => {
    mockState({ dark: false, isOpen: true })
    const screen = await render(<NavigationBarBridge />)
    expect(lastStyle()).toBe('dark')

    mockState({ dark: true, isOpen: true })
    await screen.rerender(<NavigationBarBridge />)
    expect(lastStyle()).toBe('light')

    mockState({ backgroundColors: ['#FFFFFF'], dark: true, isOpen: false })
    await screen.rerender(<NavigationBarBridge />)
    expect(lastStyle()).toBe('dark')
  })
})
