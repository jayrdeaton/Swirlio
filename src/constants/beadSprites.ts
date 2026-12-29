// The beads' sprite sheet (see useBeadAtlas): every shape in use drawn once, white, as a fill and as
// its outline, in square cells. These are the parts with no Skia in them.

// Clear room around a bead in its cell, in points, so the sprite's antialiased edge and the
// sampling between pixels never reach the next cell.
export const BEAD_SPRITE_PADDING = 1

type Point = { x: number; y: number }

// How far a bead's shape reaches from its center, in points: its radius for a circle (no points,
// see baseShapePoints), the farthest point otherwise.
export function beadShapeReach(points: Point[], size: number): number {
  'worklet'
  if (points.length === 0) return size
  let reach = 0
  for (const p of points) reach = Math.max(reach, Math.hypot(p.x, p.y))
  return reach
}

// One cell's side, in sprite pixels: the widest shape, half its outline past the edge, the padding
// on both sides, at the screen's pixel ratio.
export function beadSpriteCell(reach: number, borderWidth: number, pixelRatio: number): number {
  'worklet'
  return Math.max(1, Math.ceil(2 * (reach + borderWidth / 2 + BEAD_SPRITE_PADDING) * pixelRatio))
}

// A color as one 32-bit ARGB number, what React Native Skia's native Atlas reads fastest (an array
// costs it a property read per channel, per sprite, per frame).
export function argbColor(rgba: ArrayLike<number>): number {
  'worklet'
  const channel = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  return ((channel(rgba[3]) << 24) | (channel(rgba[0]) << 16) | (channel(rgba[1]) << 8) | channel(rgba[2])) >>> 0
}
