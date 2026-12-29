import { pastWindowButtons } from '@/components/WindowSafeArea'

const insets = { bottom: 20, left: 0, right: 0, top: 32 }

// The numbers are what an iPad Pro 13-inch reported on iPadOS 27 (2026-12-29).
describe('pastWindowButtons', () => {
  it("starts the safe area under the window's buttons, and leaves its other sides alone", () => {
    expect(pastWindowButtons(insets, { bottom: 30, left: 9, right: 9, top: 75 })).toEqual({ bottom: 20, left: 0, right: 0, top: 75 })
  })

  it('changes nothing in full screen, where there are none', () => {
    expect(pastWindowButtons(insets, { ...insets })).toBe(insets)
  })

  it("changes nothing for the screen's rounded corners", () => {
    const hidden = { ...insets, top: 0 }
    expect(pastWindowButtons(hidden, { ...hidden, top: 9 })).toBe(hidden)
  })
})
