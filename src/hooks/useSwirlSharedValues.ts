import { useEffect } from 'react'
import { SharedValue, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'

import { mapAudioBand } from '@/constants/audioMapping'
import { MAX_POLYGON_SIDES, MAX_STROKE_WIDTH, MIN_POLYGON_SIDES, MIN_STROKE_WIDTH } from '@/constants/swirlSettingsRanges'

import { useSwirlSettings } from './useSwirlSettings'

// How long cropRadius/holeRadius/mirrorGap ease toward a new audio-reactive target, in ms - unlike
// rotation/zoom/cycle speed (rates, already smooth in motion regardless of how choppy their own
// target updates are - see effectiveRotationSpeed's own comment) or bass-driven stroke width/sides
// (read live off an unthrottled SharedValue every buffer), these three are plain point-in-time
// positions with nothing animating them at all by default: without an explicit tween, each of
// loudness's own throttled updates (~every 150ms, see BAND_STATE_THROTTLE_MS in useAudioReactive.ts)
// would hard-cut the shape straight to the new value instead of visibly growing/shrinking into it.
// Set close to that same throttle interval so each ease has just about finished by the time the next
// target arrives - long enough to read as motion, short enough not to lag behind the beat driving it.
const AUDIO_SHAPE_TWEEN_MS = 180

type SwirlSharedValuesOptions = {
  bass: SharedValue<number>
  effectiveCropRadius: number
  effectiveHoleRadius: number
  effectiveMirrorGap: number
  effectiveTightness: number
}

// The settings the canvas draws and gestures drive, mirrored into SharedValues, each next to the effect
// that keeps it in step. A gesture writes one live, then commits the setting when it lands.
export function useSwirlSharedValues({ bass, effectiveCropRadius, effectiveHoleRadius, effectiveMirrorGap, effectiveTightness }: SwirlSharedValuesOptions) {
  const { settings } = useSwirlSettings()

  // Mirrored from effectiveTightness (persisted settings, or mid's own live reading while
  // audio-reactive) so the on-screen slider/drawer and the actual render agree on the same value.
  const tightness = useSharedValue(effectiveTightness)
  const strokeWidth = useSharedValue(settings.strokeWidth)
  // Same override (not boost) shape as effectiveRotationSpeed/effectiveZoomSpeed/effective*CycleSpeed
  // (computeEffectiveSwirlValues) - bass replaces the slider's own value entirely while audio-reactive
  // mode is on, rather than adding to it, so turning the mode off snaps stroke width right back to the
  // slider's value with nothing left over. Unlike those three, this reads bass.value directly inside the
  // derived value instead of going through an "effective" plain-number variable first: stroke width has no
  // rate to re-sync (see useLoopingProgress's own comment on why the other three need throttling and
  // quantizing at all), so there's no reason not to let it track bass at full, unthrottled,
  // per-frame precision the same way it already did before audio-reactive mode existed.
  const reactiveStrokeWidth = useDerivedValue(() => (settings.audioReactiveEnabled ? mapAudioBand(bass.value, MIN_STROKE_WIDTH, MAX_STROKE_WIDTH) : strokeWidth.value))
  const dashStyle = useSharedValue(settings.dashStyle)
  const sides = useSharedValue(settings.polygonSides)
  // Paired with stroke width above - bass driving both is the "thickness and complexity move
  // together" half of the design (tightness/zoom speed under mid is the other half, see
  // effectiveTightness's own comment). Same live, unthrottled, per-frame shape as reactiveStrokeWidth
  // for the same reason: sides doesn't feed into any duration/wrap-around math the way tightness
  // does, so there's no seam risk to throttle against. Only meaningful for polygon/star/flower (see
  // hasPolygonSides) - the other three patterns just ignore it, the same as they already ignore the
  // Sides/Points/Petals slider today. Rounded since a side count is only ever meaningful as a whole
  // number - a fractional side isn't a shape vertex.
  const reactiveSides = useDerivedValue(() => (settings.audioReactiveEnabled ? Math.round(mapAudioBand(bass.value, MIN_POLYGON_SIDES, MAX_POLYGON_SIDES)) : sides.value))
  // Genuine SharedValues now (not the plain numbers Spiral.tsx's own cropClip/wedgeClip used to read
  // them as) specifically so loudness's throttled updates can be eased with withTiming below instead
  // of hard-cutting the shape - see AUDIO_SHAPE_TWEEN_MS's own comment. Seeded from effective* rather
  // than settings.* directly so audio-reactive mode already being on at mount doesn't flash the
  // slider's own value for one frame first.
  const cropRadius = useSharedValue(effectiveCropRadius)
  const holeRadius = useSharedValue(effectiveHoleRadius)
  const mirrorGap = useSharedValue(effectiveMirrorGap)

  // Read live by the bounce frame callback every frame while it's running, so dragging the slider
  // mid-bounce changes the feel immediately instead of only applying to the next flick.
  const bounceFriction = useSharedValue(settings.bounceFriction)
  const gravity = useSharedValue(settings.gravity)
  // How quickly glideTo/recenter catch up - see useDragPointPhysics.ts's own springConfig and
  // useSwirlSettings.tsx's MIN_FOLLOW_SPEED/MAX_FOLLOW_SPEED comment. Read live the same way
  // bounceFriction/gravity are, and passed to gravityHandle (useGravityWell.ts) as its actual live value
  // too, same as bounceFriction now is (see gravityHandle's own comment) - only the ambient gravity-pull
  // argument stays permanently zeroed there.
  const followSpeed = useSharedValue(settings.followSpeed)

  // Read live by useParticleField.ts's own frame callback, the same "settings synced into a
  // SharedValue via an effect below, read fresh every frame" shape bounceFriction/gravity above
  // already use - see useSwirlSettings.tsx's own particle* field comments for what each one means.
  // particleCount doubles as the simulation's own on/off switch (0 means off - see
  // swirlSettingsRanges.ts's own MIN_PARTICLE_COUNT comment), read directly by useParticleField.ts's
  // frame callback; index.tsx's own particlesActive prop derives the same on/off signal
  // from settings.particleCount for the plain-JS "mount the bead components at all" decision. No
  // dedicated particleGravity/particleFriction SharedValues here - useParticleField.ts reads the
  // bounceFriction/gravity SharedValues declared above directly (see its own gravity/bounceFriction
  // param comments), and no dedicated particleSides either - Spiral.tsx's own particleBucketPaths
  // piggybacks on reactiveSides above instead (see its own sides prop comment).
  const particleCount = useSharedValue(settings.particleCount)
  const particleSize = useSharedValue(settings.particleSize)
  // Only the count, not the actual enabled shapes - Spiral.tsx's own particleBucketPaths derivation
  // only ever needs to know how many buckets are in play (see its own effectiveShapeCount), resolving
  // an index to an actual ParticleShape only from the plain particleShapes prop passed straight
  // through - the exact same "count SharedValue, plain array prop" split particleColorCount/
  // particleColors already use just below, for the same reason.
  const particleShapeCount = useSharedValue(settings.particleShapes.length)
  // Only the count, not the actual color strings - useParticleField.ts's own frame callback only ever
  // needs to know how many buckets are in play (see its own effectiveBucketCount), never resolves an
  // index to a hex string itself (that happens at render time, in KaleidoscopeCopy's own
  // ParticleColorBucket, from the plain particleColors prop) - see useSwirlSettings.tsx's own
  // particleColors field comment for why that split is what makes recoloring live beads instant.
  const particleColorCount = useSharedValue(settings.particleColors.length)
  // Same "count SharedValue, plain array prop" split as particleColorCount/particleColors just above,
  // for each bead's own outline instead of its fill - see useSwirlSettings.tsx's own
  // particleBorderColors comment for why this is a fully independent list/count from the fill one.
  const particleBorderColorCount = useSharedValue(settings.particleBorderColors.length)
  // Direct px width, read straight into Spiral.tsx's own particleBucketPaths derivation (see that
  // file's own particleBorderWidth prop comment) - no computed per-size scaling here anymore now that
  // this is a user-facing slider (see MIN_PARTICLE_BORDER_WIDTH's own comment in
  // swirlSettingsRanges.ts), the same plain "SharedValue mirrors the setting" shape particleSize
  // itself already uses.
  const particleBorderWidth = useSharedValue(settings.particleBorderWidth)

  const audioReactiveEnabled = settings.audioReactiveEnabled

  useEffect(() => {
    tightness.value = effectiveTightness
  }, [effectiveTightness, tightness])

  // Only the audio-reactive branch eases with withTiming - a manual slider drag should feel exactly
  // as direct/immediate as it always has (and already arrives as a rapid sequence of onChange values
  // of its own while dragging, which reads as smooth without needing any animation layered on top);
  // it's specifically loudness's own throttled, infrequent updates that need something to visibly
  // travel between them. See AUDIO_SHAPE_TWEEN_MS's own comment for why this duration.
  useEffect(() => {
    cropRadius.value = audioReactiveEnabled ? withTiming(effectiveCropRadius, { duration: AUDIO_SHAPE_TWEEN_MS }) : effectiveCropRadius
  }, [audioReactiveEnabled, cropRadius, effectiveCropRadius])

  useEffect(() => {
    holeRadius.value = audioReactiveEnabled ? withTiming(effectiveHoleRadius, { duration: AUDIO_SHAPE_TWEEN_MS }) : effectiveHoleRadius
  }, [audioReactiveEnabled, holeRadius, effectiveHoleRadius])

  useEffect(() => {
    mirrorGap.value = audioReactiveEnabled ? withTiming(effectiveMirrorGap, { duration: AUDIO_SHAPE_TWEEN_MS }) : effectiveMirrorGap
  }, [audioReactiveEnabled, mirrorGap, effectiveMirrorGap])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
    strokeWidth.value = settings.strokeWidth
  }, [settings.strokeWidth, strokeWidth])

  useEffect(() => {
    dashStyle.value = settings.dashStyle
  }, [dashStyle, settings.dashStyle])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- SharedValue, see useSwirlRotation.ts's resetRotation
    sides.value = settings.polygonSides
  }, [settings.polygonSides, sides])

  useEffect(() => {
    bounceFriction.value = settings.bounceFriction
  }, [bounceFriction, settings.bounceFriction])

  useEffect(() => {
    gravity.value = settings.gravity
  }, [gravity, settings.gravity])

  useEffect(() => {
    followSpeed.value = settings.followSpeed
  }, [followSpeed, settings.followSpeed])

  useEffect(() => {
    particleCount.value = settings.particleCount
  }, [particleCount, settings.particleCount])

  useEffect(() => {
    particleSize.value = settings.particleSize
  }, [particleSize, settings.particleSize])

  useEffect(() => {
    particleShapeCount.value = settings.particleShapes.length
  }, [particleShapeCount, settings.particleShapes.length])

  useEffect(() => {
    particleColorCount.value = settings.particleColors.length
  }, [particleColorCount, settings.particleColors.length])

  useEffect(() => {
    particleBorderColorCount.value = settings.particleBorderColors.length
  }, [particleBorderColorCount, settings.particleBorderColors.length])

  useEffect(() => {
    particleBorderWidth.value = settings.particleBorderWidth
  }, [particleBorderWidth, settings.particleBorderWidth])

  return { bounceFriction, cropRadius, dashStyle, followSpeed, gravity, holeRadius, mirrorGap, particleBorderColorCount, particleBorderWidth, particleColorCount, particleCount, particleShapeCount, particleSize, reactiveSides, reactiveStrokeWidth, strokeWidth, tightness }
}

export type SwirlSharedValues = ReturnType<typeof useSwirlSharedValues>
