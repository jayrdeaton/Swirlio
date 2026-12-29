import { Atlas, Group } from '@shopify/react-native-skia'
import { SharedValue } from 'react-native-reanimated'

import { AffineMatrix } from '@/constants/kaleidoscope'
import { BeadAtlas } from '@/hooks/useBeadAtlas'

type BeadLayerProps = {
  particleTransform: SharedValue<AffineMatrix>
  // Made once in Spiral (useBeadAtlas), not here: on the web this layer is drawn once per
  // kaleidoscope copy.
  beadAtlas: BeadAtlas
}

// The beads, drawn inside the kaleidoscope's first wedge (or, on the web, inside each copy). Spiral
// only mounts this while particleCount > 0 (its particlesActive).
//
// Its own Group using particleTransform (translate to the fixed window center, no rotation), not
// nested inside the pattern's own innerTransform Group, and no cropClip: that clip is sized and
// positioned around the pattern's own live radius and epicentre (see Spiral.tsx's own cropClip
// comment), which has nothing to do with where beads actually are now that their whole coordinate
// space is independent of the epicentre (see useParticleField.ts's own top comment). Beads stay
// on-screen purely through their own physics, which bounces them off the window's edges (see
// useParticleField.ts's own reflectOffAxis comment), not an additional visual clip.
//
// One Atlas: white sprites tinted per bead ('modulate' multiplies the sprite by the bead's color), the
// fills first and the outlines after (see useBeadAtlas).
export function BeadLayer({ particleTransform, beadAtlas }: BeadLayerProps) {
  return (
    <Group matrix={particleTransform}>
      <Atlas image={beadAtlas.image} sprites={beadAtlas.sprites} transforms={beadAtlas.transforms} colors={beadAtlas.colors} colorBlendMode='modulate' />
    </Group>
  )
}
