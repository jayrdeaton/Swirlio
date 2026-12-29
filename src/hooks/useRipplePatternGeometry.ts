import { Skia, SkPath, SkPoint } from '@shopify/react-native-skia'
import { SharedValue, useDerivedValue } from 'react-native-reanimated'

import { PatternGeometry } from '@/components/Spiral'
import { MAX_RADIUS_TO_REFERENCE_RATIO, RIPPLE_BASE_COUNT, RIPPLE_OFFSCREEN_COUNT, rippleModulus, rippleProgress, rippleSpacing } from '@/constants/rippleMath'
import { DashStyle, skiaDashIntervalsFor } from '@/constants/strokeDash'
import { fitStrokeToSpacing } from '@/constants/strokeFit'
import { MAX_TIGHTNESS } from '@/hooks/useSwirlSettings'

// Shared by every ripple-based pattern (Flower/Polygon/Rings/Star - see PatternType/patterns.ts's own
// isZoomlessPattern comment for why Spiral/Starburst don't go through this at all): a pool of
// concentric shapes wrapping outward from the epicenter, merged into one Skia Path so every
// kaleidoscope copy can reuse the exact same computed geometry (see PatternGeometry's own comment in
// Spiral.tsx) instead of each of up to 12 copies re-running this same pool's math independently. Sized
// for the tightest setting (ceil(RIPPLE_BASE_COUNT * MAX_TIGHTNESS) + RIPPLE_OFFSCREEN_COUNT) - that's
// the most ripple-widths rippleModulus's wrap ever spans. At looser settings, the spares land exactly
// on an earlier ripple's position (rippleModulus is always an exact multiple of spacing, so that
// overlap is exact, not approximate) and show nothing extra.
const RIPPLE_POOL = Math.ceil(RIPPLE_BASE_COUNT * MAX_TIGHTNESS) + RIPPLE_OFFSCREEN_COUNT
// fixedSpacing (see useSwirlSettings) positions ripples at a multiple of referenceRadius rather than
// the live radius, which can reach nearly MAX_RADIUS_TO_REFERENCE_RATIO times referenceRadius once the
// epicentre is dragged into a corner - the pool needs that many more ripple-widths of reach to still
// cover the screen there, not just at a centered epicentre.
// See `levels` in useRipplePatternGeometry.
const SHAPE_LEVELS = 4
const SHAPE_LEVEL_RATIO = 4
const FIXED_SPACING_RIPPLE_POOL = Math.ceil(MAX_RADIUS_TO_REFERENCE_RATIO * RIPPLE_BASE_COUNT * MAX_TIGHTNESS) + RIPPLE_OFFSCREEN_COUNT

export type RipplePatternGeometryProps = {
  radius: SharedValue<number>
  pulse: SharedValue<number>
  tightness: SharedValue<number>
  reversed: SharedValue<boolean>
  strokeWidth: SharedValue<number>
  dashStyle: SharedValue<DashStyle>
  // See useSwirlSettings' fixedSpacing field. referenceRadius is only read when it's on.
  fixedSpacing: boolean
  referenceRadius: number
  // The pattern's shape at a radius, as a closed point list (see buildFlowerPoints/buildPolygonPoints/
  // buildStarPoints/buildHeartPoints), or null for Rings, whose rings are plain circles. Every shape
  // scales linearly with its radius, so it's built only at SHAPE_LEVELS sizes, when the radius, the
  // tightness or the side count changes, and each ripple adds a scaled copy (see `levels` below). A
  // 'worklet'-tagged callback rather than a fixed shape enum, the same "worklet passed into a hook"
  // shape useDragPointPhysics.ts's own defaultClamp already establishes.
  shapePoints: ((radius: number, sides: number) => SkPoint[]) | null
  // Polygon's sides, Star's points or Flower's petals, handed to shapePoints. It has to come in
  // here rather than be read inside shapePoints: Reanimated finds a derived value's inputs in its own
  // closure only, not in the closures of the functions it calls, so a side count read there wouldn't
  // rebuild the shape when it changed.
  sides?: SharedValue<number>
}

// Fade-near-the-edge is no longer per-ripple opacity here - it's a single circular crop clip applied
// once, over whichever pattern is active, up in Spiral.tsx. That's what lets it work uniformly across
// every pattern, including Spiral/Starburst which aren't ripple-based at all and have no per-instance
// value an opacity approach here could have hooked into.
export function useRipplePatternGeometry({ radius, pulse, tightness, reversed, strokeWidth, dashStyle, fixedSpacing, referenceRadius, shapePoints, sides }: RipplePatternGeometryProps): PatternGeometry {
  const poolSize = fixedSpacing ? FIXED_SPACING_RIPPLE_POOL : RIPPLE_POOL
  // The shape at SHAPE_LEVELS sizes, largest first: the farthest a ripple reaches (progress runs up to
  // the modulus), then each a SHAPE_LEVEL_RATIO smaller. A ripple copies the smallest level at least
  // its own size, so it's never sampled coarser than shapePoints would sample it, and (the shapes add
  // points with the square root of the radius at most, see flowerSamplesPerPetal) at most twice as
  // finely, but for the smallest ripples by the epicenter. Building every ripple's points in JavaScript each frame and handing them to
  // Skia a point at a time cost about 22 ms a frame on an LG Stylo 6 (flower, 2026-12-16).
  const levels = useDerivedValue(() => {
    if (!shapePoints) return null
    const spacing = rippleSpacing(RIPPLE_BASE_COUNT, tightness.value)
    const modulus = rippleModulus(spacing, fixedSpacing ? MAX_RADIUS_TO_REFERENCE_RATIO : 1)
    const top = (fixedSpacing ? referenceRadius : radius.value) * modulus
    const sideCount = sides ? sides.value : 0
    const built: { radius: number; path: SkPath | null }[] = []
    for (let k = 0; k < SHAPE_LEVELS; k++) {
      const levelRadius = top / SHAPE_LEVEL_RATIO ** k
      const points = shapePoints(levelRadius, sideCount)
      built.push({ radius: levelRadius, path: points.length > 0 ? Skia.PathBuilder.Make().addPoly(points, true).detach() : null })
    }
    return built
  })
  // Every shape in the pool merged into one Path (its own contour per shape)
  // rather than each one staying its own <Path>/<Circle> - a single merged path is what lets every
  // kaleidoscope copy share this same computed geometry (see PatternGeometry's own comment) instead of
  // each of up to 12 copies re-running this same pool's trig/PathBuilder work independently.
  const path = useDerivedValue(() => {
    const spacing = rippleSpacing(RIPPLE_BASE_COUNT, tightness.value)
    const modulus = rippleModulus(spacing, fixedSpacing ? MAX_RADIUS_TO_REFERENCE_RATIO : 1)
    // pulse's own lap duration (useSwirlZoom.ts) is scaled by this same modulus, so this still reaches
    // progress 1 - the visible radius - in the same wall-clock time regardless of tightness; only the
    // off-screen room beyond it grows or shrinks.
    const activePulse = pulse.value * modulus
    const effectiveRadius = fixedSpacing ? referenceRadius : radius.value
    const shapes = levels.value
    const builder = Skia.PathBuilder.Make()
    for (let i = 0; i < poolSize; i++) {
      // Negating pulse runs the same wrap-at-the-edge math backwards, so ripples shrink toward the
      // epicenter instead of growing out of it - rippleProgress's own negative-input guard already
      // handles the wrap, so no other math here needs to change.
      const progress = rippleProgress(reversed.value ? -activePulse : activePulse, i, spacing, modulus)
      const rippleRadius = progress * effectiveRadius
      if (!shapes) {
        builder.addCircle(0, 0, rippleRadius)
      } else if (rippleRadius > 0) {
        let level = shapes[0]
        for (let k = 1; k < shapes.length && shapes[k].radius >= rippleRadius; k++) level = shapes[k]
        if (level.path) builder.addPath(level.path, Skia.Matrix().scale(rippleRadius / level.radius))
      }
    }
    return builder.detach()
  })
  const width = useDerivedValue(() => {
    const spacing = rippleSpacing(RIPPLE_BASE_COUNT, tightness.value)
    const effectiveRadius = fixedSpacing ? referenceRadius : radius.value
    return fitStrokeToSpacing(strokeWidth.value, spacing * effectiveRadius)
  })
  const intervals = useDerivedValue(() => skiaDashIntervalsFor(dashStyle.value, width.value))

  return { path, width, intervals }
}
