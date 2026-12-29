import { argbColor, beadShapeReach, beadSpriteCell } from '@/constants/beadSprites'

describe('beadShapeReach', () => {
  it('is the size for a circle (no points)', () => {
    expect(beadShapeReach([], 7)).toBe(7)
  })

  it('is the farthest point from the center otherwise', () => {
    expect(
      beadShapeReach(
        [
          { x: 1, y: 0 },
          { x: 3, y: -4 },
          { x: 0, y: 2 }
        ],
        10
      )
    ).toBe(5)
  })
})

describe('beadSpriteCell', () => {
  it('fits the shape, half its outline and the padding on both sides, in pixels', () => {
    expect(beadSpriteCell(6, 2, 2)).toBe(32)
  })

  it('rounds up to whole pixels', () => {
    expect(beadSpriteCell(5.1, 0, 1)).toBe(13)
  })

  it('is never empty', () => {
    expect(beadSpriteCell(0, 0, 0)).toBe(1)
  })
})

describe('argbColor', () => {
  it('packs alpha, red, green and blue into one unsigned number', () => {
    expect(argbColor([1, 0, 0, 1])).toBe(0xffff0000)
    expect(argbColor([0, 0, 1, 0.5])).toBe(0x800000ff)
  })

  it('clamps channels outside 0 to 1', () => {
    expect(argbColor([2, -1, 0.5, 1])).toBe(0xffff0080)
  })
})
