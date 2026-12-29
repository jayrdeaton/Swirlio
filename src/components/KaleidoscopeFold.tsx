import { Group, Skia, TileMode } from '@shopify/react-native-skia'
import { ReactNode } from 'react'
import { PixelRatio, useWindowDimensions } from 'react-native'
import { SharedValue, useDerivedValue } from 'react-native-reanimated'

import { AffineMatrix, farthestCornerDistance, foldSourceBounds, MAX_MIRROR_LINES } from '@/constants/kaleidoscope'

// For each pixel: the point of the first wedge whose content it shows, found by reflecting it across
// the first wedge's two edges (the mirrors at 0 and at one wedge, in the kaleidoscope's own turned
// frame) until it lands inside, which is the turn back for a direct copy and the reflection for a
// mirrored one that wedgeContentTransform places. An odd number of reflections is a mirrored wedge.
// Everything is in the layer's own pixels. With `alternate`, a mirrored wedge takes the foreground as
// its fill and the background as its stroke, as KaleidoscopeCopy's backgroundFill and swapped
// strokeColor did. `inset` is on while there's a mirror gap, whose edges (`nearEdge` and `farEdge`,
// the inward normals of the lines half the gap in from each mirror) are antialiased over one pixel.
//
// No trigonometry per pixel: an atan, a cos and a sin for each of the 2.7 million pixels of an LG
// Stylo 6's screen took its PowerVR GE8320 about 25 ms a frame, more than everything else together.
// Each pair of reflections turns the point back by two wedges, so `steps` pairs (FOLD_STEPS at
// MAX_MIRROR_LINES) bring in a point from straight across; once inside, a step changes nothing. No
// branches but the loop's, which every pixel takes alike.
const FOLD_STEPS = Math.ceil(MAX_MIRROR_LINES / 2)
const FOLD = Skia.RuntimeEffect.Make(`
uniform shader image;
uniform float2 origin;
uniform float2 turn;
uniform float2 mirror;
uniform float steps;
uniform float inset;
uniform float2 nearEdge;
uniform float2 farEdge;
uniform float alternate;
uniform half4 foreground;
uniform half4 background;

half4 main(float2 xy) {
  float2 d = xy - origin;
  float2 p = float2(turn.x * d.x + turn.y * d.y, turn.x * d.y - turn.y * d.x);
  float2 n = float2(-mirror.y, mirror.x);
  float flips = 0.0;
  for (int i = 0; i < ${FOLD_STEPS}; i++) {
    if (float(i) >= steps) {
      break;
    }
    flips += float(p.y < 0.0);
    p.y = abs(p.y);
    float s = dot(p, n);
    flips += float(s > 0.0);
    p -= 2.0 * max(s, 0.0) * n;
  }
  flips += float(p.y < 0.0);
  p.y = abs(p.y);
  bool odd = mod(flips, 2.0) >= 1.0;
  half4 color = image.eval(origin + float2(turn.x * p.x - turn.y * p.y, turn.y * p.x + turn.x * p.y));
  if (odd && alternate > 0.5) {
    color = background * color.a + foreground * (1.0 - color.a);
  }
  if (inset > 0.5) {
    float margin = min(dot(p, nearEdge), dot(p, farEdge));
    color *= half(clamp(margin + 0.5, 0.0, 1.0));
  }
  return color;
}
`)!

// How far past what the fold reads the source is drawn, in points, so the edge pixels sample real
// content.
const SOURCE_MARGIN = 2

function premultiplied(color: string): number[] {
  'worklet'
  const c = Skia.Color(color)
  return [c[0] * c[3], c[1] * c[3], c[2] * c[3], c[3]]
}

type KaleidoscopeFoldProps = {
  wedgeAngleDeg: number
  copyCount: number
  // Mirrored wedges swap the foreground and background (mirrorAlternateColors). Only for what
  // takes the swap: the pattern, not the beads.
  alternate: boolean
  mirrorGap: SharedValue<number>
  mirrorRotation: SharedValue<number>
  mirrorOriginX: SharedValue<number>
  mirrorOriginY: SharedValue<number>
  kaleidoscopeMatrix: SharedValue<AffineMatrix>
  foreground: SharedValue<string>
  background: SharedValue<string>
  // The first wedge's content, drawn as is (foreground stroke, no clip).
  children: ReactNode
}

// The kaleidoscope in one pass, on iOS and Android: the first wedge's content is drawn once into a
// layer, and a runtime shader folds that layer into every wedge. Drawing every layer again inside
// each wedge (KaleidoscopeCopy, still what the web draws) made Skia rasterize every path once per
// copy on Android's CPU (see CLAUDE.md, Performance on an LG Stylo 6): 12 copies at 6 mirror lines.
//
// Skia sizes a filtered layer to what its filter reads. The shader reads up to twice the window's
// reach from any pixel (the sample radius), and the Crop below bounds that to foldSourceBounds, so
// the layer holds just the first wedge's share, including the parts off screen that far wedges show.
// A runtime shader filter works in the layer's own units (one pixel per unit, whatever the scale),
// so the layer is drawn scaled up by the pixel ratio inside and back down outside, for a layer at
// the screen's own resolution.
export function KaleidoscopeFold({ wedgeAngleDeg, copyCount, alternate, mirrorGap, mirrorRotation, mirrorOriginX, mirrorOriginY, kaleidoscopeMatrix, foreground, background, children }: KaleidoscopeFoldProps) {
  const { width, height } = useWindowDimensions()
  const scale = PixelRatio.get()
  const layer = useDerivedValue(() => {
    const ox = mirrorOriginX.value
    const oy = mirrorOriginY.value
    const bounds = foldSourceBounds(width, height, ox, oy, mirrorRotation.value, wedgeAngleDeg, copyCount, SOURCE_MARGIN)
    const wedge = (wedgeAngleDeg * Math.PI) / 180
    const rotation = (mirrorRotation.value * Math.PI) / 180
    const inset = (mirrorGap.value * wedge) / 2
    const builder = Skia.RuntimeShaderBuilder(FOLD)
    builder.setUniform('origin', [ox * scale, oy * scale])
    builder.setUniform('turn', [Math.cos(rotation), Math.sin(rotation)])
    builder.setUniform('mirror', [Math.cos(wedge), Math.sin(wedge)])
    builder.setUniform('steps', [Math.ceil((copyCount / 2 - 1) / 2)])
    builder.setUniform('inset', [inset > 0 ? 1 : 0])
    builder.setUniform('nearEdge', [-Math.sin(inset), Math.cos(inset)])
    builder.setUniform('farEdge', [Math.sin(wedge - inset), -Math.cos(wedge - inset)])
    builder.setUniform('alternate', [alternate ? 1 : 0])
    builder.setUniform('foreground', premultiplied(foreground.value))
    builder.setUniform('background', premultiplied(background.value))
    const reach = 2 * farthestCornerDistance(ox, oy, width, height) * scale
    const source = Skia.ImageFilter.MakeCrop(Skia.XYWHRect(bounds.x * scale, bounds.y * scale, bounds.width * scale, bounds.height * scale), TileMode.Decal, null)
    const paint = Skia.Paint()
    paint.setImageFilter(Skia.ImageFilter.MakeRuntimeShaderWithChildren(builder, reach, ['image'], [source]))
    return paint
  })
  return (
    <Group transform={[{ scale: 1 / scale }]}>
      <Group layer={layer} transform={[{ scale }]}>
        <Group matrix={kaleidoscopeMatrix}>{children}</Group>
      </Group>
    </Group>
  )
}
