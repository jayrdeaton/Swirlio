import { navigationBarButtonStyle, relativeLuminance } from '@/constants/navigationBar'

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1)
  })

  it('weighs green over red over blue', () => {
    expect(relativeLuminance('#00FF00')).toBeGreaterThan(relativeLuminance('#FF0000'))
    expect(relativeLuminance('#FF0000')).toBeGreaterThan(relativeLuminance('#0000FF'))
  })
})

describe('navigationBarButtonStyle', () => {
  const canvas = (backgroundColors: string[]) => navigationBarButtonStyle({ backgroundColors, darkTheme: false, sheetOpen: false })

  it('uses light buttons over the default black canvas', () => {
    expect(canvas(['#000000'])).toBe('light')
  })

  it('uses dark buttons over a light canvas', () => {
    expect(canvas(['#FFFFFF'])).toBe('dark')
    expect(canvas(['#FFFF00'])).toBe('dark')
  })

  it('uses light buttons over a dark, saturated canvas', () => {
    expect(canvas(['#0000FF'])).toBe('light')
    expect(canvas(['#800000'])).toBe('light')
  })

  it('judges cycling backgrounds by their average luminance', () => {
    expect(canvas(['#000000', '#FFFFFF'])).toBe('dark')
    expect(canvas(['#000000', '#000000', '#333333'])).toBe('light')
  })

  it('ignores entries that are not hex colors, and falls back to light buttons with none left', () => {
    expect(canvas(['#FFFFFF', undefined as unknown as string, ''])).toBe('dark')
    expect(canvas([])).toBe('light')
  })

  it('follows the theme while the sheets are open, whatever the canvas', () => {
    expect(navigationBarButtonStyle({ backgroundColors: ['#000000'], darkTheme: false, sheetOpen: true })).toBe('dark')
    expect(navigationBarButtonStyle({ backgroundColors: ['#FFFFFF'], darkTheme: true, sheetOpen: true })).toBe('light')
  })
})
