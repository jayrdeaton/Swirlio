// The pattern's mask (see usePatternMask): the cropped, dashed stroke drawn once into an alpha-only
// image, so a still pattern costs one turned image a frame instead of a stroked path. These are the
// parts with no Skia in them.

// How long the pattern's shape has to hold still before its mask is drawn. Drawing it takes a frame
// or so on a slow phone, so a slider drag or a pinch, which change the shape every frame, keep
// drawing the path itself until they pause.
export const PATTERN_MASK_SETTLE_MS = 300

// The longest side a mask gets, in pixels. Its area is the whole circle the pattern turns through,
// which reaches the farthest corner of the window, so with the epicenter near a corner a full
// resolution mask would be over 5000 pixels across on a phone. Past this it's drawn at less than the
// screen's resolution and scaled up, a little softer. 4096 is the largest texture GPUs from the last
// decade all take, and its alpha-only image is 16 MB.
export const PATTERN_MASK_MAX_SIDE = 4096

export type MaskRect = { x: number; y: number; width: number; height: number }

// The mask's area in the pattern's own units: the path's bounds grown by half the stroke (its round
// caps reach that far past an end), inside the crop's bounds. Null when they don't meet.
export function patternMaskBounds(pathBounds: MaskRect, strokeWidth: number, clipBounds: MaskRect): MaskRect | null {
  'worklet'
  const reach = strokeWidth / 2
  const left = Math.max(pathBounds.x - reach, clipBounds.x)
  const top = Math.max(pathBounds.y - reach, clipBounds.y)
  const right = Math.min(pathBounds.x + pathBounds.width + reach, clipBounds.x + clipBounds.width)
  const bottom = Math.min(pathBounds.y + pathBounds.height + reach, clipBounds.y + clipBounds.height)
  if (!(right > left && bottom > top)) return null
  return { x: left, y: top, width: right - left, height: bottom - top }
}

// Mask pixels per pattern unit: the screen's own pixel ratio, or less when that would make a side
// longer than maxSide.
export function patternMaskScale(bounds: MaskRect, pixelRatio: number, maxSide: number): number {
  'worklet'
  const longest = Math.max(bounds.width, bounds.height) * pixelRatio
  return longest > maxSide ? (pixelRatio * maxSide) / longest : pixelRatio
}
