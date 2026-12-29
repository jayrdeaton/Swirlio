import { PaintStyle, SkColor, Skia, SkImage, SkRect, SkRSXform } from '@shopify/react-native-skia'
import { useMemo } from 'react'
import { PixelRatio, Platform } from 'react-native'
import { makeMutable, SharedValue, useDerivedValue } from 'react-native-reanimated'

import { argbColor, beadShapeReach, beadSpriteCell } from '@/constants/beadSprites'
import { ParticleShape } from '@/constants/particleShapes'
import { MAX_PARTICLE_COUNT } from '@/constants/swirlSettingsRanges'
import { baseShapePoints, MAX_PARTICLE_COLOR_BUCKETS } from '@/hooks/useParticleField'

type BeadAtlasInputs = {
  particleCount: SharedValue<number>
  particleSize: SharedValue<number>
  // The polygon, star and flower shapes' side count (Spiral's `sides`).
  sides: SharedValue<number>
  particleShapeCount: SharedValue<number>
  particleShapeIndex: SharedValue<Float32Array>
  particleShapes: ParticleShape[]
  particleColorCount: SharedValue<number>
  particleColorIndex: SharedValue<Float32Array>
  particleColors: string[]
  particleBorderColorCount: SharedValue<number>
  particleBorderColorIndex: SharedValue<Float32Array>
  particleBorderColors: string[]
  particleBorderWidth: SharedValue<number>
  particlePositionX: SharedValue<Float32Array>
  particlePositionY: SharedValue<Float32Array>
  particleFrameTick: SharedValue<number>
}

type BeadSheet = {
  image: SkImage
  // Per shape bucket: its fill's cell and its outline's.
  cells: { fill: SkRect; border: SkRect }[]
  cell: number
}

// What BeadLayer hands Skia's Atlas, every frame.
export type BeadAtlas = {
  image: SharedValue<SkImage | null>
  sprites: SharedValue<SkRect[]>
  transforms: SharedValue<SkRSXform[]>
  colors: SharedValue<SkColor[]>
}

// The native Atlas reads a color fastest as one ARGB number (its converter takes a number as is),
// though SkColor is typed as the [r, g, b, a] array the web's Atlas needs.
function atlasColor(color: string): SkColor {
  const rgba = Skia.Color(color)
  return Platform.OS === 'web' ? rgba : (argbColor(rgba) as unknown as SkColor)
}

// The beads as one Atlas draw: every shape in use is drawn once, white, onto a CPU surface (a fill
// and its outline per shape), and each frame places a sprite per bead, tinted with its color. They
// used to be one merged path per color bucket, rebuilt in JavaScript every frame and rasterized on
// the CPU by Skia on Android, once per kaleidoscope copy (see CLAUDE.md, Performance on an LG Stylo
// 6). Fills come first and outlines after, as the buckets were, so every bead's outline sits over
// every bead's fill. The sheet is drawn on a CPU surface, never a GPU one (HexFleet's rule: a GPU
// surface freed on Hermes' finalizer thread corrupts Skia's GPU cache), and only again when a shape,
// the size, the outline width or the side count changes.
export function useBeadAtlas({ particleCount, particleSize, sides, particleShapeCount, particleShapeIndex, particleShapes, particleColorCount, particleColorIndex, particleColors, particleBorderColorCount, particleBorderColorIndex, particleBorderColors, particleBorderWidth, particlePositionX, particlePositionY, particleFrameTick }: BeadAtlasInputs): BeadAtlas {
  const pixelRatio = PixelRatio.get()
  const fillColors = useMemo(() => particleColors.slice(0, MAX_PARTICLE_COLOR_BUCKETS).map(atlasColor), [particleColors])
  const borderColors = useMemo(() => particleBorderColors.slice(0, MAX_PARTICLE_COLOR_BUCKETS).map(atlasColor), [particleBorderColors])
  // One placement per bead, set in place every frame rather than made anew; a bead's fill and its
  // outline share it.
  const placements = useMemo(() => makeMutable(Array.from({ length: MAX_PARTICLE_COUNT }, () => Skia.RSXform(1, 0, 0, 0))), [])

  const sheet = useDerivedValue((): BeadSheet | null => {
    const shapeCount = Math.max(1, Math.min(Math.round(particleShapeCount.value), particleShapes.length))
    const size = particleSize.value
    const borderWidth = particleBorderWidth.value
    const sidesValue = sides.value
    const shapes = []
    let reach = 0
    for (let s = 0; s < shapeCount; s++) {
      const points = baseShapePoints(particleShapes[s], sidesValue, size)
      reach = Math.max(reach, beadShapeReach(points, size))
      shapes.push(points)
    }
    const cell = beadSpriteCell(reach, borderWidth, pixelRatio)
    const surface = Skia.Surface.Make(cell * 2, cell * shapeCount)
    if (!surface) return null
    const canvas = surface.getCanvas()
    const fill = Skia.Paint()
    fill.setColor(Skia.Color('white'))
    fill.setAntiAlias(true)
    const outline = fill.copy()
    outline.setStyle(PaintStyle.Stroke)
    outline.setStrokeWidth(borderWidth)
    const cells = []
    for (let s = 0; s < shapeCount; s++) {
      const points = shapes[s]
      const builder = Skia.PathBuilder.Make()
      if (points.length > 0) builder.addPoly(points, true)
      else builder.addCircle(0, 0, size)
      const path = builder.detach()
      canvas.save()
      canvas.translate(cell / 2, s * cell + cell / 2)
      canvas.scale(pixelRatio, pixelRatio)
      canvas.drawPath(path, fill)
      canvas.restore()
      if (borderWidth > 0) {
        canvas.save()
        canvas.translate(cell + cell / 2, s * cell + cell / 2)
        canvas.scale(pixelRatio, pixelRatio)
        canvas.drawPath(path, outline)
        canvas.restore()
      }
      cells.push({ fill: Skia.XYWHRect(0, s * cell, cell, cell), border: Skia.XYWHRect(cell, s * cell, cell, cell) })
    }
    surface.flush()
    const image = surface.makeImageSnapshot()
    surface.dispose()
    return { image, cells, cell }
  })

  const frame = useDerivedValue(() => {
    // See particleFrameTick's own comment in Spiral: the positions are mutated in place, so this is
    // what says they moved.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    particleFrameTick.value
    const current = sheet.value
    const transforms: SkRSXform[] = []
    const sprites: SkRect[] = []
    const colors: SkColor[] = []
    if (!current || fillColors.length === 0) return { transforms, sprites, colors }

    const px = particlePositionX.value
    const py = particlePositionY.value
    const ci = particleColorIndex.value
    const si = particleShapeIndex.value
    const bi = particleBorderColorIndex.value
    const count = Math.min(Math.round(particleCount.value), px.length, MAX_PARTICLE_COUNT)
    const shapeCount = current.cells.length
    const fillBuckets = Math.max(1, Math.min(Math.round(particleColorCount.value), fillColors.length))
    const outlined = particleBorderWidth.value > 0 && borderColors.length > 0
    const borderBuckets = Math.max(1, Math.min(Math.round(particleBorderColorCount.value), borderColors.length))
    const scale = 1 / pixelRatio
    const half = (current.cell / 2) * scale
    const pool = placements.value

    for (let i = 0; i < count; i++) {
      const placement = pool[i]
      placement.set(scale, 0, px[i] - half, py[i] - half)
      transforms.push(placement)
      sprites.push(current.cells[si[i] % shapeCount].fill)
      colors.push(fillColors[ci[i] % fillBuckets])
    }
    if (outlined) {
      for (let i = 0; i < count; i++) {
        transforms.push(pool[i])
        sprites.push(current.cells[si[i] % shapeCount].border)
        colors.push(borderColors[bi[i] % borderBuckets])
      }
    }
    return { transforms, sprites, colors }
  })

  const image = useDerivedValue(() => sheet.value?.image ?? null)
  const sprites = useDerivedValue(() => frame.value.sprites)
  const transforms = useDerivedValue(() => frame.value.transforms)
  const colors = useDerivedValue(() => frame.value.colors)
  return { image, sprites, transforms, colors }
}
