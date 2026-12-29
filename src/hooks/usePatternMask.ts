import { AlphaType, ClipOp, ColorType, PaintStyle, Skia, SkImage, SkPath, SkRect, StrokeCap, StrokeJoin } from '@shopify/react-native-skia'
import { useState } from 'react'
import { PixelRatio } from 'react-native'
import { SharedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'
import { createSynchronizable, scheduleOnRN, Synchronizable } from 'react-native-worklets'

import type { PatternGeometry } from '@/components/Spiral'
import { PATTERN_MASK_MAX_SIDE, PATTERN_MASK_SETTLE_MS, patternMaskBounds, patternMaskScale } from '@/constants/patternMask'

// The pattern drawn once, white, as an alpha-only image (PatternLayer tints it with the stroke color
// and turns it with the pattern), or null while there's none: the pattern's shape changed less than
// PATTERN_MASK_SETTLE_MS ago, its image is still being drawn, or masks are off. `rect` is where the
// image goes, in the pattern's own units (before innerTransform).
export type PatternMask = {
  image: SharedValue<SkImage | null>
  rect: SharedValue<SkRect>
}

type DrawnMask = { image: SkImage; rect: SkRect }

// What the JS thread hands back: the shape it was asked for (`shape`, see Seen) and the image, or
// null when there was nothing to draw.
type Delivery = { shape: number; mask: DrawnMask | null } | null

type Seen = {
  path: SkPath | null
  width: number
  intervals: number[] | null
  clip: SkPath | null
  // Counts shape changes, so a delivery for a shape that has changed since is thrown away.
  shape: number
  changedAt: number
  // This shape has been sent to the JS thread (whatever came of it).
  requested: boolean
  // A drawing is in flight. Only one at a time: a change while it draws waits for it to come back.
  drawing: boolean
}

const PIXEL_RATIO = PixelRatio.get()

const UNSEEN: Seen = { path: null, width: 0, intervals: null, clip: null, shape: 0, changedAt: 0, requested: false, drawing: false }

// Why: on a GPU that can't antialias paths (the PowerVR GE8320 in an LG Stylo 6), Skia fills every
// stroked path into a mask on the CPU each frame, and Ganesh only keeps such a mask while the path
// isn't turned and mostly on screen. The spiral is always turning and reaches past every edge, so
// drawing its path took 65 ms of every frame there. Its shape only changes with settings and with
// how far the epicenter sits from the farthest corner (the radius), so this draws it once while that
// holds still and the turning costs a textured quad. Patterns whose shape changes every frame (the
// ripples, while they pulse) never settle and keep drawing the path.
//
// The image is drawn on React Native's JS thread, which sits idle while Swirlio animates (every
// animation and gesture runs on the UI thread): on the Stylo it took 140 ms with the epicenter
// centered and 300 ms near a corner, a visible freeze each time a drag or a slider came to rest when
// it ran on the UI thread. The path keeps drawing until the image arrives. Not a worklet runtime of
// its own: making a Skia surface on one aborted the app on the Stylo (a Java exception from that
// thread, react-native-worklets 0.13 and Skia 2.14).
//
// A frame callback rather than a derived value: settling needs time to pass with nothing changing,
// which no input of a derived value would report, and its own bookkeeping (`seen`) would be one of
// its inputs. It also picks up the JS thread's delivery, which arrives outside any frame.
export function usePatternMask(geometry: PatternGeometry | null, cropClip: SharedValue<SkPath>, enabled: boolean): PatternMask {
  const image = useSharedValue<SkImage | null>(null)
  const rect = useSharedValue<SkRect>({ x: 0, y: 0, width: 0, height: 0 })
  const seen = useSharedValue<Seen>(UNSEEN)
  const [delivery] = useState(() => (enabled ? createSynchronizable<Delivery>(null) : null))
  const path = geometry?.path
  const width = geometry?.width
  const intervals = geometry?.intervals

  useFrameCallback((frame) => {
    'worklet'
    if (!delivery) return
    const delivered = delivery.getDirty()
    if (delivered) {
      delivery.setBlocking(null)
      const current = seen.value
      seen.value = { ...current, drawing: false }
      if (delivered.mask && delivered.shape === current.shape) {
        rect.value = delivered.mask.rect
        swapImage(image, delivered.mask.image)
      } else if (delivered.mask) {
        delivered.mask.image.dispose()
      }
    }
    if (!path || !width || !intervals) {
      swapImage(image, null)
      return
    }
    const currentPath = path.value
    const currentWidth = width.value
    const currentIntervals = intervals.value
    const clip = cropClip.value
    const last = seen.value
    if (last.path !== currentPath || last.width !== currentWidth || last.intervals !== currentIntervals || last.clip !== clip) {
      seen.value = { path: currentPath, width: currentWidth, intervals: currentIntervals, clip, shape: last.shape + 1, changedAt: frame.timestamp, requested: false, drawing: last.drawing }
      swapImage(image, null)
      return
    }
    if (last.requested || last.drawing || frame.timestamp - last.changedAt < PATTERN_MASK_SETTLE_MS) return
    seen.value = { ...last, requested: true, drawing: true }
    scheduleOnRN(drawPatternMaskFor, delivery, last.shape, currentPath, currentWidth, currentIntervals, clip)
  }, enabled)

  return { image, rect }
}

// Frees the image it replaces at once rather than at the next garbage collection (up to 16 MB each).
// The Image node keeps its own reference to what it's drawing until it takes the new value.
function swapImage(image: SharedValue<SkImage | null>, next: SkImage | null) {
  'worklet'
  const previous = image.value
  if (previous === next) return
  image.value = next
  previous?.dispose()
}

// Runs on the JS thread. A module function, so the UI runtime's reference to it pins nothing.
function drawPatternMaskFor(delivery: Synchronizable<Delivery>, shape: number, path: SkPath, width: number, intervals: number[], clip: SkPath) {
  delivery.setBlocking({ shape, mask: drawPatternMask(path, width, intervals, clip) })
}

// The stroke exactly as PatternLayer draws it (round caps and joins, the same dash), clipped to the
// crop, on a CPU surface (never MakeOffscreen: HexFleet found GPU surfaces freed on Hermes's
// finalizer thread corrupt Ganesh's cache), then read back as alpha only: a quarter of the memory of
// a color image, and drawing it with a color paints that color through its alpha. Read from the
// canvas, not from a snapshot: an image's readPixels asks for the GPU context, which on Android is
// one per thread, so on the JS thread it would make one of its own.
function drawPatternMask(path: SkPath, width: number, intervals: number[], clip: SkPath): DrawnMask | null {
  const bounds = patternMaskBounds(path.computeTightBounds(), width, clip.computeTightBounds())
  if (!bounds) return null
  const scale = patternMaskScale(bounds, PIXEL_RATIO, PATTERN_MASK_MAX_SIDE)
  const pixelWidth = Math.max(1, Math.ceil(bounds.width * scale))
  const pixelHeight = Math.max(1, Math.ceil(bounds.height * scale))
  const surface = Skia.Surface.Make(pixelWidth, pixelHeight)
  if (!surface) return null
  const canvas = surface.getCanvas()
  canvas.scale(scale, scale)
  canvas.translate(-bounds.x, -bounds.y)
  canvas.clipPath(clip, ClipOp.Intersect, true)
  const paint = Skia.Paint()
  paint.setAntiAlias(true)
  paint.setColor(Skia.Color('white'))
  paint.setStyle(PaintStyle.Stroke)
  paint.setStrokeWidth(width)
  paint.setStrokeCap(StrokeCap.Round)
  paint.setStrokeJoin(StrokeJoin.Round)
  paint.setPathEffect(Skia.PathEffect.MakeDash(intervals, 0))
  canvas.drawPath(path, paint)
  const info = { width: pixelWidth, height: pixelHeight, colorType: ColorType.Alpha_8, alphaType: AlphaType.Premul }
  const alpha = canvas.readPixels(0, 0, info)
  surface.dispose()
  if (!alpha) return null
  const image = Skia.Image.MakeImage(info, Skia.Data.fromBytes(alpha as Uint8Array), pixelWidth)
  if (!image) return null
  return { image, rect: { x: bounds.x, y: bounds.y, width: pixelWidth / scale, height: pixelHeight / scale } }
}
