import { ParticleShape } from '@/constants/particleShapes'
import { DashStyle } from '@/constants/strokeDash'
import type { SwirlSettings } from '@/hooks/useSwirlSettings'

// Every slider/toggle's own MIN/MAX range, its DEFAULT_* value where one is exported on its own (see
// each field's own comment for why), and the assembled defaultSettings object - split out of
// useSwirlSettings.tsx so that file can stay focused on the Context/Provider/hook plumbing itself. The
// only import from useSwirlSettings.tsx is the SwirlSettings type below, erased entirely at compile
// time (it's never referenced as a value here), so this doesn't actually create the runtime
// hook-dependency the "constants/*.ts stays a leaf" convention elsewhere in this codebase (see
// gravityWellMath.ts's own comment) is there to avoid.

// Bipolar, unlike the other speed-ish settings on this screen: negative is reverse, 0 is stopped,
// positive is forward. There's no separate boolean for direction anymore - it lives entirely in the
// sign of these two values, so rotation, zoom, and each colour list's own cycle speed can all run
// their own direction independently.
export const MIN_ZOOM_SPEED = -10
export const MAX_ZOOM_SPEED = 10
export const MAX_CYCLE_SPEED = 5
export const MIN_CYCLE_SPEED = -MAX_CYCLE_SPEED
export const MIN_STROKE_WIDTH = 1
export const MAX_STROKE_WIDTH = 36
export const MIN_TIGHTNESS = 0.4
export const MAX_TIGHTNESS = 2.5
export const MIN_ROTATION_SPEED = -10
export const MAX_ROTATION_SPEED = 10
export const MIN_MIRROR_ROTATION_SPEED = -10
export const MAX_MIRROR_ROTATION_SPEED = 10
// A fraction of each wedge's own angle (see kaleidoscope.ts's wedgeClipPath), not a fixed degree
// amount - 0 is no gap at all, the original edge-to-edge kaleidoscope. Stops short of 1 rather than
// reaching it: at gapFraction 1 the inset from each of a wedge's two edges would meet exactly in the
// middle and collapse it to nothing, so this leaves every wedge a visible sliver even at the slider's
// far end.
export const MIN_MIRROR_GAP = 0
export const MAX_MIRROR_GAP = 0.9
export const MIN_POLYGON_SIDES = 3
export const MAX_POLYGON_SIDES = 8
// The distance from the center (as a fraction of the full visible radius) at which the pattern is
// hard-clipped away - 1 reaches the true corner. Floored just above 0 rather than allowing it, since
// a cropRadius of exactly 0 has nothing left to show at all - not a useful "small" setting, just a
// blank canvas. There's no separate boolean for turning the crop off; that's cropRadius = 1.
export const MIN_CROP_RADIUS = 0.05
export const MAX_CROP_RADIUS = 1
// A fraction of cropRadius, not of the pattern's own radius - see the field's own comment above for
// why that keeps the hole from ever needing to be clamped against the crop separately. 0 and 1 are
// both meaningful ends (no hole; the whole crop circle hollowed out), so unlike MIN_CROP_RADIUS there's
// no need to floor this above 0.
export const MIN_HOLE_RADIUS = 0
export const MAX_HOLE_RADIUS = 1
// A per-second exponential decay rate applied to the epicentre's bounce velocity (see useEpicenter's
// frame callback) - velocity(t) = velocity0 * e^(-friction * t), not a plain 0-1 "amount". 0 is a
// perfectly elastic, never-settling bounce (left in as a deliberate toy extreme, not a bug); 5 kills
// nearly all velocity within a second, reading as barely a bounce at all before it comes to rest.
export const MIN_BOUNCE_FRICTION = 0
export const MAX_BOUNCE_FRICTION = 5
export const DEFAULT_BOUNCE_FRICTION = 1
// A rate dial, the same shape as bounceFriction just above - not a raw duration - so that "lower
// value, longer visible" holds smoothly all the way down to 0, rather than a plain seconds-of-delay
// field where 0 ("off") would have to sit right next to the shortest numeric delay and jump straight
// to the longest as the slider moves away from it. 0 is a deliberate toy extreme (never auto-hides at
// all, left visible until an explicit gesture dismisses it - see useControlsVisibility.ts's own
// hideControls call sites), not a bug; 5 hides as quickly as this control ever will. See
// controlsAutoHideDelayMs below for how this converts to an actual setTimeout duration.
export const MIN_CONTROLS_AUTO_HIDE_SPEED = 0
export const MAX_CONTROLS_AUTO_HIDE_SPEED = 5
export const DEFAULT_CONTROLS_AUTO_HIDE_SPEED = 1
// The delay, in ms, at controlsAutoHideSpeed's own default (1) - chosen so that default reproduces
// exactly this app's original fixed 5-second idle-fade behavior, unchanged, rather than picking some
// other "round" base and quietly shifting what a fresh install (or an existing save with no persisted
// controlsAutoHideSpeed) actually does.
export const CONTROLS_AUTO_HIDE_BASE_MS = 5000
// Shared by useControlsVisibility.ts (the actual idle-fade setTimeout) and the settings slider's own
// seconds readout, so both agree on exactly the same number rather than each reimplementing this
// division. null means "off" - the speed-0 extreme, where there's no delay to compute at all because the
// idle-fade timer never fires in the first place (see useControlsVisibility.ts's own effect).
export function controlsAutoHideDelayMs(speed: number): number | null {
  return speed > 0 ? CONTROLS_AUTO_HIDE_BASE_MS / speed : null
}
// A spring constant (acceleration = -gravity * (position - gravityCenter), both in fraction-of-window
// units) applied every frame gravity is nonzero, not just alongside a release-driven bounce - see
// useDragPointPhysics.ts's frame callback and its ambient-activation reaction. 0 leaves the epicentre
// with no pull toward the gravity center at all; 5 pulls it back firmly enough to noticeably overshoot
// past the gravity center before friction and further pulls settle it there. Off by default
// (2026-11-08, was 1): out of the box, whatever you drag or throw stays where it lands instead of
// drifting back to the center and wobbling there. Tilt doesn't need it - tilt is its own pull (see
// useEpicenter.ts's TILT_PULL_STRENGTH) - and the Gravity target's pinch, the slider and Randomize
// all bring it up.
// MIN is -MAX_GRAVITY, not 0 - negative gravity is a repeller (the same spring constant, flipped into
// pushing the epicentre away instead of pulling it in). This used to be pinned at 0 (repel tried and
// pulled back out, not because anything about it was broken, just not worth keeping live at the time)
// but the physics (useDragPointPhysics.ts's own gravity!==0 checks, not gravity>0) and the gravity
// marker's magnitude-based sizing (Spiral.tsx's gravityWellHoleRadius) were always written to handle
// a negative value correctly, so re-enabling it here was just reopening the range - see gravity mode's
// own "reverse push/pull" transport button (OnScreenControls.tsx) - a one-tap flip - the slider (see
// ControlGroupBottomSheetContent's snapToZero) can reach it too by dragging through, and so can the
// gravity-targeting pinch gesture itself (see useCanvasPinch.ts's own GRAVITY_ZERO_STICKY_ZONE).
export const MAX_GRAVITY = 5
export const MIN_GRAVITY = -MAX_GRAVITY
export const DEFAULT_GRAVITY = 0
// A linear multiplier on raw mic RMS, not a dB amount - see micSensitivity's own comment on
// SwirlSettings above. 1 is unity/neutral (exactly useAudioReactive's existing calibration, unchanged
// from before this setting existed), and 4 is loud enough to push even a quiet room's mic input toward
// the top of rmsToUnit's own dB window. MIN deliberately stops short of 0 - audioReactiveEnabled (the
// mic FAB) is already the on/off switch, so this only needs to cover "how sensitive," and a true 0
// would multiply every reading to exactly 0 no matter how loud the room actually got, reading as a
// second, redundant off switch (and a broken one at that, since nothing could ever push through it)
// rather than an extreme end of "quiet."
export const MIN_MIC_SENSITIVITY = 0.1
export const MAX_MIC_SENSITIVITY = 4
// A time-scale multiplier on the spring driving glideTo/recenter (see useDragPointPhysics.ts), not a
// raw damping/stiffness value - 1 is the original feel (BASE_DAMPING/BASE_STIFFNESS, unscaled, settling
// in about 0.45s), 3 is noticeably snappier, and 0.25 is slow and floaty enough to watch the catch-up
// happen frame by frame. The default is 2 (2026-11-08, was 1): settles in about 0.22s, still a visible
// glide, with room left above it on the slider.
// Scaling stiffness by speed^2 and damping by speed (rather than moving either alone) is what keeps
// the spring's own damping *ratio* - how bouncy versus dead-stop it looks - constant across the whole
// range: only how fast it gets there changes, not its character. MIN stops short of 0 - a speed of
// exactly 0 would leave the spring with zero stiffness at all, meaning glideTo would never move
// anything, which isn't a useful "slow" extreme, just broken.
export const MIN_FOLLOW_SPEED = 0.25
export const MAX_FOLLOW_SPEED = 3

// MIN is 0, not off-by-a-different-field - count itself is the on/off switch, the same "0 means
// nothing to show" convention MIN_MIRROR_LINES already uses, rather than a separate boolean toggle
// (see useParticleField.ts's own frame callback, which early-returns once the live count rounds to
// 0). MAX is a render-cost budget, the same "confirmed stable on-device, not just simulator" caveat as
// kaleidoscope.ts's own MAX_MIRROR_LINES - worst case is this value times up to 12 mirror copies times
// however many distinct particleColors are in use, each its own Skia draw call (see
// useParticleField.ts).
export const MIN_PARTICLE_COUNT = 0
export const MAX_PARTICLE_COUNT = 150
// 0, not some nonzero "starter" amount - a new visual layer stays invisible on a fresh install (or an
// existing user's next OTA update) until they actually turn the Quantity slider up, the same "no
// action from them, no change to their look" guarantee the old particlesEnabled default used to make,
// just expressed as the one field that now controls it.
export const DEFAULT_PARTICLE_COUNT = 0
// Radius in px, at the pattern's own live scale (not a fraction of window/radius the way cropRadius
// etc. are) - beads read as a fixed physical size regardless of how far the epicentre has wandered,
// the same way strokeWidth already does.
export const MIN_PARTICLE_SIZE = 2
export const MAX_PARTICLE_SIZE = 20
export const DEFAULT_PARTICLE_SIZE = 6
// A list, not a single value - each live bead resolves a random pick from whichever shapes are
// currently enabled (see useParticleField.ts's own particleShapeIndex comment), the same "list,
// resolved per-particle at render time" convention particleColors already established. Defaults to
// just the one shape so a fresh install (or an existing user's next OTA update) looks exactly like the
// single-shape feature this replaced, not a surprise mix of five.
export const DEFAULT_PARTICLE_SHAPES: ParticleShape[] = ['circle']
export const DEFAULT_PARTICLE_COLORS = ['#FFFFFF']
// A flat px width, not a fraction of particleSize - once this is a user-facing slider there's no need
// for the automatic per-size scaling an earlier, non-editable version of this feature used to compute;
// the slider itself is now the direct answer to "how thick," the same plain-px convention strokeWidth
// already uses for the pattern's own line. 0 is a real, reachable minimum (not just a floor clamped
// away from) - see MIN_PARTICLE_COUNT's own comment for the same "0 is this feature's own off switch"
// shape, just for the border specifically rather than the whole particle layer: a bead can have zero
// colors it needs (paths already draws it as it drew before this feature existed) without giving up
// beads themselves.
export const MIN_PARTICLE_BORDER_WIDTH = 0
export const MAX_PARTICLE_BORDER_WIDTH = 5
// Thin by default - see Spiral.tsx's git history for why: a wide default border was tried first and
// read as its own shape competing with the bead's own fill, not an outline of it.
export const DEFAULT_PARTICLE_BORDER_WIDTH = 1
// Black - a bead's own border is what a computed-per-bead getContrastColor(fillColor) used to produce
// automatically before this became a user-facing list (see useParticleField.ts's own borderColorIndex
// comment for why that approach was replaced): getContrastColor('#FFFFFF'), DEFAULT_PARTICLE_COLORS'
// own single default fill, is deterministically black, never white, so that's the one color this
// defaults to - not both. A two-color black+white list would let a live bead's own independent
// borderColorIndex draw white against a white fill by chance, silently reintroducing the exact
// invisible-border problem this whole feature exists to fix. Trusts the user's own picks after that
// the same way every other color list in this app already does (foregroundColors/backgroundColors/
// particleColors all have no auto-contrast guarantee of their own either - the computed border was the
// one exception, not the app's general rule) - this is just the one starting color that keeps a fresh
// install's own out-of-the-box look identical to what it already was.
export const DEFAULT_PARTICLE_BORDER_COLORS = ['#000000']

export const DEFAULT_BACKGROUND_COLORS = ['#000000']
export const DEFAULT_FOREGROUND_COLORS = ['#FFFFFF']
// How many entries a color list's own "hold the + to keep adding" grow action (see
// useColorListFabs.tsx's own growColors, and useLookHotKeys.ts's own growForeground/growParticleColors
// transport-row equivalents) will keep appending to foregroundColors/backgroundColors while held -
// purely a backstop so a long hold can't grow the list without bound, not a limit the design itself
// wants. Well above the 1-3 colors an ordinary reroll ever picks, so it still reads as a genuinely
// wilder, hold-driven mode of its own. Shared here (not local to useLookHotKeys.ts, where it used to live)
// since both useLookHotKeys.ts's own transport-row grow button and useColorListFabs' own drawer "+" now need
// to agree on the exact same cap for the exact same list - particleColors/particleBorderColors use
// useParticleField.ts's own MAX_PARTICLE_COLOR_BUCKETS instead (see that constant's own comment for
// why beads need a smaller, render-side-matched cap that foreground/background don't).
export const MAX_RAINBOW_SOUP_COLORS = 20
// Line's own four fields (dashStyle/fixedSpacing/strokeWidth/tightness) - exported the same way the
// two color lists above are, so the Line group's own Reset button (see ControlGroupTopSheetContent)
// can set each one back to exactly this value from outside this file, instead of either duplicating
// the literal here (drifting silently if this default ever changes) or going through resetSettings'
// flat whole-settings replacement, which resets every *other* group's fields too.
export const DEFAULT_DASH_STYLE: DashStyle = 'solid'
export const DEFAULT_FIXED_SPACING = false
// Dead center of each one's own slider (MIN_STROKE_WIDTH/MAX_STROKE_WIDTH, MIN_TIGHTNESS/
// MAX_TIGHTNESS above) rather than some other "looks reasonable" point off to one side - a centered
// thumb reads as "here's the middle of the range" on sight, and leaves equal room to explore in
// either direction from a first launch or a Reset, instead of nudging toward whichever end the old
// off-center default happened to sit closer to.
export const DEFAULT_STROKE_WIDTH = (MIN_STROKE_WIDTH + MAX_STROKE_WIDTH) / 2
export const DEFAULT_TIGHTNESS = (MIN_TIGHTNESS + MAX_TIGHTNESS) / 2
// Mirror's own four fields - exported the same way Line's own four above are, so the Mirror group's
// Reset button (see ControlGroupTopSheetContent) can set each one back to exactly this value from
// outside this file, rather than resetMirror's own gesture-state reset (rotation angle, anchor
// position) trying to also stand in for the persisted settings underneath it.
export const DEFAULT_MIRROR_ALTERNATE_COLORS = false
export const DEFAULT_MIRROR_GAP = 0
export const DEFAULT_MIRROR_LINES = 0
export const DEFAULT_MIRROR_ROTATION_SPEED = 0
// What the Beads and Gravity switches (in their own sheets) restore when the value is 0 and no amount
// has been remembered yet - see lastParticleCount/lastGravity on SwirlSettings. Zero is still those
// layers' off position; the switch only moves the value between 0 and the remembered amount. Also
// where a group's own Reset puts a layer that's switched on. Mirror has a flag of its own instead
// (mirrorEnabled), so it can be on at 0 lines.
export const STARTER_PARTICLE_COUNT = 40
export const STARTER_GRAVITY = 1

export const defaultSettings: SwirlSettings = {
  audioReactiveEnabled: false,
  backgroundColors: DEFAULT_BACKGROUND_COLORS,
  backgroundCycleSpeed: 1,
  bounceFriction: DEFAULT_BOUNCE_FRICTION,
  controlsAutoHideSpeed: DEFAULT_CONTROLS_AUTO_HIDE_SPEED,
  cropRadius: 1,
  cropShaped: true,
  dashStyle: DEFAULT_DASH_STYLE,
  deferBottomEdgeGestures: false,
  fixedSpacing: DEFAULT_FIXED_SPACING,
  followSpeed: 2,
  foregroundColors: DEFAULT_FOREGROUND_COLORS,
  foregroundCycleSpeed: 1,
  gestureTarget: 'pattern',
  gravity: DEFAULT_GRAVITY,
  gravityMarkerVisible: false,
  hapticsEnabled: true,
  holeRadius: 0,
  holeShaped: true,
  lastGravity: STARTER_GRAVITY,
  lastParticleCount: STARTER_PARTICLE_COUNT,
  micSensitivity: 1,
  mirrorAlternateColors: DEFAULT_MIRROR_ALTERNATE_COLORS,
  // On at 0 lines: looks like no mirror at all, but Mirror is in the gesture-target fan, so picking it
  // and twisting adds lines (the guide's Pick a Target card).
  mirrorEnabled: true,
  mirrorGap: DEFAULT_MIRROR_GAP,
  mirrorLines: DEFAULT_MIRROR_LINES,
  mirrorRotationSpeed: DEFAULT_MIRROR_ROTATION_SPEED,
  particleBorderColors: DEFAULT_PARTICLE_BORDER_COLORS,
  particleBorderWidth: DEFAULT_PARTICLE_BORDER_WIDTH,
  particleColors: DEFAULT_PARTICLE_COLORS,
  particleCount: DEFAULT_PARTICLE_COUNT,
  particleShapes: DEFAULT_PARTICLE_SHAPES,
  particleSize: DEFAULT_PARTICLE_SIZE,
  pattern: 'spiral',
  patternVisible: true,
  polygonSides: 4,
  // 2, not the more obviously "normal-speed" 1 - matches zoomSpeed's own default below, and there's
  // no scale-derived reason to prefer either number now that both sliders drag freely (see FREE_STEP
  // in ControlGroupBottomSheetContent) rather than snapping to a step grid.
  rotationSpeed: 2,
  shakeEnabled: true,
  showLabels: false,
  // Default muted in dev/simulator builds (no stored preference yet) so Claude/local testing
  // doesn't blast audio; production builds still default to sound on.
  soundEnabled: !__DEV__,
  strokeWidth: DEFAULT_STROKE_WIDTH,
  tightness: DEFAULT_TIGHTNESS,
  // Opt-in (2026-11-08, was on): the gravity group's Tilt Control toggle, or the tilt button on the
  // canvas while Gravity is the target, turns it on.
  tiltEnabled: false,
  triggerStackExpanded: true,
  zoomSpeed: 2
}
