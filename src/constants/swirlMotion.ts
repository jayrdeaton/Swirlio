// How long each of the canvas's own clocks takes per lap at speed 1, and the release threshold its spins and
// zooms share (useSwirlRotation, useSwirlZoom, useColorCycles, useGravityWell, useSpeedRateWriters). A
// constant only one hook needs lives in that hook's file.

export const BASE_ROTATION_DURATION_MS = 12000
// Matches BASE_ROTATION_DURATION_MS, not some pulse-specific number of its own: rotationSpeed and
// zoomSpeed share the exact same MIN/MAX (±10) and default (2) - see FREE_STEP's own comment in
// ControlGroupBottomSheetContent for how each one's own slider actually drags now - so nothing about
// either one's own scale suggests they should feel differently paced at the same speed value.
// This used to be 3000, a flat 4x shorter than rotation's lap - meaning the exact same slider
// position already pulsed 4x faster than the equivalent rotation felt, and at the top of the range
// (10) that was 300ms per lap, over three full pulses a second, which read as the whole effect
// "ramping up way too quickly" long before the slider itself reached anywhere near its own max.
export const PULSE_DURATION_MS = BASE_ROTATION_DURATION_MS
export const BASE_CYCLE_DURATION_MS = 6000
// One full fall/emanate lap for GravityWell's particles (Spiral.tsx) at a friction speed of 1 (see
// gravityParticleSpeed in useGravityWell.ts) - same rate math as every other useLoopingProgress call here
// (rate = speed/baseDurationMs).
export const GRAVITY_PARTICLE_BASE_DURATION_MS = 3500
// bounceFriction's own speed range for the particles' clock (see gravityParticleFrictionSpeed's own
// comment for why this is friction's relationship, not gravity's) - low friction reads as a livelier
// flow, high friction as more sluggish. This is the *entire* speed formula, deliberately: gravity's
// own strength already has its own indicator (the hole/particle size, via gravityParticleSizeScale -
// see Spiral.tsx), so folding gravity's magnitude into speed too (an earlier version added it on top
// of this) just diluted friction's own effect - at any real gravity value, gravity's contribution
// dominated the sum and speed barely visibly responded to dragging Friction at all. Speed is friction's
// job alone now, size is gravity's.
export const GRAVITY_PARTICLE_FRICTION_MIN_SPEED = 0.3
export const GRAVITY_PARTICLE_FRICTION_MAX_SPEED = 15
// The deadzone below which an outer-field release (see applyPatternRotationRelease/
// applyMirrorRotationRelease in useSwirlRotation.ts and applyZoomRelease in useSwirlZoom.ts) commits to a
// hard, exact stop instead of whatever small residual rate the release velocity happened to carry -
// without this, a slow, deliberate release can leave rotationSpeed/mirrorRotationSpeed/zoomSpeed crawling
// forever at some barely-perceptible non-zero rate rather than actually stopping, which reads as broken
// rather than "still spinning very slowly." Expressed in the settings' own ±10 speed units (shared by
// rotationSpeed/mirrorRotationSpeed/ zoomSpeed) rather than a raw physical unit, so it's tunable relative
// to values already meaningful elsewhere (the default rotationSpeed is 2). Retune by feel on a real
// device, same disclaimer as every other gesture-calibration constant.
export const MIN_FLICK_SPEED = 0.15
