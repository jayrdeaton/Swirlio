import { hexToRgb } from '@/constants/colorBlend'

// expo-navigation-bar's NavigationBarStyle, narrowed to the two this app sets: the color of the
// 3-button navigation bar's buttons ('dark' buttons for a light background, 'light' for a dark one).
export type NavigationBarButtonStyle = 'dark' | 'light'

// WCAG's relative luminance of a '#RRGGBB' color: 0 for black, 1 for white.
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const linear = (channel: number) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

// The luminance where black and white have the same WCAG contrast against a background: above it
// dark buttons read better, below it light ones.
const EQUAL_CONTRAST_LUMINANCE = 0.179

// Android's 3-button navigation bar draws its buttons straight over the app (app.json turns off the
// system's contrast scrim, which was a 90% white bar across the bottom of the canvas in light mode),
// so their color has to follow what's under them. That's the bottom control sheet while the sheets
// are open (a solid theme surface on Android, where BlurView doesn't blur), and otherwise the canvas,
// judged by its background colors' average luminance (they cycle, so no one color is always there).
// The pattern draws over the background too, so this is a best guess, not a guarantee.
export function navigationBarButtonStyle({ backgroundColors, darkTheme, sheetOpen }: { backgroundColors: string[]; darkTheme: boolean; sheetOpen: boolean }): NavigationBarButtonStyle {
  if (sheetOpen) return darkTheme ? 'light' : 'dark'
  const valid = backgroundColors.filter((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))
  if (valid.length === 0) return 'light'
  const luminance = valid.reduce((sum, color) => sum + relativeLuminance(color), 0) / valid.length
  return luminance > EQUAL_CONTRAST_LUMINANCE ? 'dark' : 'light'
}
