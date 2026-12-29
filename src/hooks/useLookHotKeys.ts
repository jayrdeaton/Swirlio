import { isDarkColor } from '@rific/auto-paper'
import { useCallback } from 'react'

import { PARTICLE_SHAPE_ORDER } from '@/constants/particleShapes'
import { PATTERN_ORDER } from '@/constants/patterns'
import { randomHexColor } from '@/constants/randomColor'
import { DASH_STYLE_ORDER } from '@/constants/strokeDash'
import { DEFAULT_DASH_STYLE, MAX_POLYGON_SIDES, MAX_RAINBOW_SOUP_COLORS, MIN_POLYGON_SIDES } from '@/constants/swirlSettingsRanges'

import { useLookHistory } from './useLookHistory'
import { MAX_PARTICLE_COLOR_BUCKETS } from './useParticleField'
import { useSwapColors } from './useSwapColors'
import { useSwirlSettings } from './useSwirlSettings'

// Local alias for readability at this file's own call sites below - see
// useParticleField.ts's own MAX_PARTICLE_COLOR_BUCKETS comment for why beads need a smaller,
// render-side-matched grow cap than foreground/background's own MAX_RAINBOW_SOUP_COLORS (imported
// from swirlSettingsRanges.ts, shared with useColorListFabs.tsx's own drawer "+" grow action, which
// needs to agree with this same transport-row one on the exact same cap per list).
const MAX_PARTICLE_RAINBOW_SOUP_COLORS = MAX_PARTICLE_COLOR_BUCKETS
// Shared by the background button's own tap/long-press-hold actions below - both need to tell "a real
// random hue" apart from "one of the two literal colors those actions themselves already landed on".
function isPureBlackOrWhite(hex: string): boolean {
  return hex === '#000000' || hex === '#FFFFFF'
}

type LookHotKeysOptions = Pick<ReturnType<typeof useLookHistory>, 'pushHistory'> & { selection: () => void }

// The on-canvas buttons (and the canvas tap) that change the look directly, no sheet involved. Each pushes
// history first, so the back button undoes it.
export function useLookHotKeys({ pushHistory, selection }: LookHotKeysOptions) {
  const { setBackgroundColors, setDashStyle, setForegroundColors, setGravity, setParticleColors, setParticleShapes, setPattern, setPatternVisible, setPolygonSides, settings } = useSwirlSettings()
  const { swapColors } = useSwapColors()

  // Gravity mode's own web-only flank button (see OnScreenControls) - a plain sign flip. Rendered as a
  // stateful toggle reflecting current polarity, not a one-shot action (see OnScreenControls' own
  // reverseGravity comment). Native doesn't need this: the gravity-targeting pinch already flips the
  // sign live (see PINCH_SCALE_TO_GRAVITY_SCALE's own comment), so that slot goes to tilt control
  // there instead - this button only ever renders as web's fallback, where tilt has nothing to
  // control. Requires MIN_GRAVITY to reach negative - see its own comment in useSwirlSettings.tsx -
  // everything downstream (the physics, the marker's magnitude-based sizing) already handles a
  // negative value correctly regardless of how it got there.
  const reverseGravity = useCallback(() => {
    pushHistory()
    setGravity(-settings.gravity)
    selection()
  }, [pushHistory, selection, setGravity, settings.gravity])

  // Wrap in either direction rather than clamping - cycling through patterns is meant to feel like a
  // loop (a music player's track skip), not something with a hard end. Also forces patternVisible back
  // on - see useSwirlSettings.tsx's own patternVisible comment: without this, cycling to a new pattern
  // while it's hidden (the drawer's own 'Visible' toggle, see ControlGroupTopSheetContent) would look
  // like nothing happened at all, the worst possible feedback for "I just changed the pattern." Passes
  // patternVisible's own pre-change value to pushHistory (see useLookHistory.tsx's own ExtraResetFields)
  // so a "back" after this undoes the forced reveal too, not just the pattern selection - otherwise
  // stepping back from a cycle-while-hidden would leave the pattern stuck visible instead of restoring
  // whichever hidden/visible state it was actually in before the tap.
  const nextPattern = useCallback(() => {
    pushHistory({ patternVisible: settings.patternVisible })
    const nextIndex = (PATTERN_ORDER.indexOf(settings.pattern) + 1) % PATTERN_ORDER.length
    setPattern(PATTERN_ORDER[nextIndex])
    setPatternVisible(true)
    selection()
  }, [pushHistory, selection, setPattern, setPatternVisible, settings.pattern, settings.patternVisible])

  // Pattern mode's other transport button (see OnScreenControls) - same wrap-around shape as
  // nextPattern, just over DASH_STYLE_ORDER instead of PATTERN_ORDER. Lives here (gated on pattern
  // mode) rather than getting its own gesture-target mode: 'line' has no GestureTarget of its own
  // (there's nothing to drag), so this is the only on-canvas quick access to dash style at all.
  const nextDashStyle = useCallback(() => {
    pushHistory()
    const nextIndex = (DASH_STYLE_ORDER.indexOf(settings.dashStyle) + 1) % DASH_STYLE_ORDER.length
    setDashStyle(DASH_STYLE_ORDER[nextIndex])
    selection()
  }, [pushHistory, selection, setDashStyle, settings.dashStyle])

  // Cycle line type's own long-press bonus (see OnScreenControls) - a shortcut back to the default
  // solid line without opening the Line sheet at all, the dashStyle-only analog of resetAllSettings
  // (useResetActions.ts). Used to just call setDashStyle(DEFAULT_DASH_STYLE) directly from inside
  // OnScreenControls (reading straight off useSwirlSettings, no prop needed) since it didn't touch
  // anything else - now that it needs to join the same undo stack every other hot key does, it has to
  // live here like the rest of them, since pushHistory only exists in SwirlScreen.
  const resetLineToSolid = useCallback(() => {
    pushHistory()
    setDashStyle(DEFAULT_DASH_STYLE)
    selection()
  }, [pushHistory, selection, setDashStyle])

  // A long press on Cycle shape (see OnScreenControls) - Sides/Points/Petals is already always
  // adjustable regardless of the active pattern (see ControlGroupBottomSheetContent's own "pre-arm
  // ahead of having anything to act on" comment), so this fits the same tap/hold-does-something-else
  // convention every other transport FAB with a bonus long-press already uses. Wraps rather than
  // clamping, same "cycling is a loop, not a bounded range" feel nextPattern/nextDashStyle already have.
  // No explicit selection() of its own - this is only ever reached through OnScreenControls' own
  // cycleSidesHold, which now comes from @rific/feedback-press's useHoldToRepeat and already pulses
  // a haptic on every tick on its own (see that hook's own comment); a second call here would double
  // it up.
  const cycleSides = useCallback(() => {
    pushHistory()
    const nextSides = ((settings.polygonSides - MIN_POLYGON_SIDES + 1) % (MAX_POLYGON_SIDES - MIN_POLYGON_SIDES + 1)) + MIN_POLYGON_SIDES
    setPolygonSides(nextSides)
  }, [pushHistory, setPolygonSides, settings.polygonSides])

  // Mirror mode's two transport buttons (see OnScreenControls) - mirrorLines itself lives entirely on
  // the Focus twist gesture now (see useCanvasTwist.ts's own targetsMirrorRotation branch, a
  // click-stop dial), which is what freed these two flanks up for a foreground/background color pair
  // instead of a second, redundant way to dial the same count. Both colors are Look-tracked fields, so
  // every one of these pushes history first, same as swapColorsWithFeedback below.
  //
  // Right (foreground): tap picks one fresh random hue, replacing the list outright; long-press-and-
  // hold keeps appending another random hue on top of whatever's already there instead - the "rainbow
  // soup" half of the pair, capped at MAX_RAINBOW_SOUP_COLORS purely so a long hold can't grow the list
  // without bound, not because the design wants a limit. The cap's own early return is what makes this
  // safe to keep calling on a timer, the same shape mirror's old maxMirrorLines/minMirrorLines already
  // used for their own hold-repeat guard.
  const randomizeForeground = useCallback(() => {
    pushHistory()
    setForegroundColors([randomHexColor()])
    selection()
  }, [pushHistory, selection, setForegroundColors])
  // No explicit selection() of its own - same reasoning as cycleSides above: only ever reached
  // through growForegroundHold (@rific/feedback-press's useHoldToRepeat), which already pulses on
  // every tick.
  const growForeground = useCallback(() => {
    if (settings.foregroundColors.length >= MAX_RAINBOW_SOUP_COLORS) return
    pushHistory()
    setForegroundColors([...settings.foregroundColors, randomHexColor()])
  }, [pushHistory, setForegroundColors, settings.foregroundColors])

  // Particles mode's own transport pair (see OnScreenControls) - slotA now mirrors mirror mode's own
  // randomize/grow color pair exactly (nextParticleShape/growParticleShapes is the same tap-replaces/
  // hold-grows shape slotB's randomizeParticleColors/growParticleColors already establishes for
  // particleColors), just against particleShapes instead. Used to reuse cycleSides outright for its own
  // hold action instead of growing - changed because a hold that only did anything for whichever of
  // star/polygon/flower happened to be the current shape (see useSwirlSettings.tsx's own particleShapes
  // comment on piggybacking polygonSides) was a much less useful hold than "add another shape to the
  // pool" is regardless of what's currently enabled, and the color slot right next to it already sets
  // that exact expectation.
  //
  // Steps to the single next shape after whichever one is first in the currently-enabled list,
  // collapsing the set down to just that one - the drawer's own shape-toggle row (see
  // useParticleShapeIconFabs) is where a mixed, multi-shape set actually gets built; this transport
  // button stays the same quick "flip through one shape at a time" shortcut it always was, just now
  // expressed as "replace the whole list with a single pick" instead of mutating a single field, since
  // there's no longer a single active shape to mutate. Wrap in either direction, same "cycling is a
  // loop" feel nextPattern already has.
  const nextParticleShape = useCallback(() => {
    pushHistory()
    const currentIndex = PARTICLE_SHAPE_ORDER.indexOf(settings.particleShapes[0])
    const nextIndex = (currentIndex + 1) % PARTICLE_SHAPE_ORDER.length
    setParticleShapes([PARTICLE_SHAPE_ORDER[nextIndex]])
    selection()
  }, [pushHistory, selection, setParticleShapes, settings.particleShapes])
  // Adds one more shape to the currently-enabled set, picked from whichever of PARTICLE_SHAPE_ORDER
  // isn't already in it - the same "grow the pool by one, not by a fresh unrelated pick" shape
  // growForeground/growParticleColors already establish, just choosing among a small fixed set of
  // shapes instead of the unbounded hex-color space those two draw from (which is also why this needs
  // its own explicit "not already enabled" filter - randomHexColor() effectively never collides on its
  // own, but PARTICLE_SHAPE_ORDER only has 5 entries total, so a plain random pick would frequently
  // "grow" the pool by re-adding a shape already in it). The natural cap is PARTICLE_SHAPE_ORDER's own
  // length, not an arbitrary constant like MAX_RAINBOW_SOUP_COLORS - once every shape is already
  // enabled there's nothing left to add, so this becomes a no-op exactly like growForeground/
  // growParticleColors already do at their own caps. No explicit selection() of its own - same
  // reasoning as those two: only ever reached through hold-to-repeat wiring, which already pulses on
  // every tick.
  const growParticleShapes = useCallback(() => {
    if (settings.particleShapes.length >= PARTICLE_SHAPE_ORDER.length) return
    const remainingShapes = PARTICLE_SHAPE_ORDER.filter((shape) => !settings.particleShapes.includes(shape))
    const nextShape = remainingShapes[Math.floor(Math.random() * remainingShapes.length)]
    pushHistory()
    setParticleShapes([...settings.particleShapes, nextShape])
  }, [pushHistory, setParticleShapes, settings.particleShapes])

  // Right (colors): tap picks one fresh random hue, replacing the whole particleColors list outright -
  // same "rainbow soup" shape randomizeForeground/growForeground already establish for mirror mode's
  // own pair, just against particleColors instead of foregroundColors.
  const randomizeParticleColors = useCallback(() => {
    pushHistory()
    setParticleColors([randomHexColor()])
    selection()
  }, [pushHistory, selection, setParticleColors])
  // No explicit selection() of its own - same reasoning as growForeground above: only ever reached
  // through hold-to-repeat wiring, which already pulses on every tick.
  const growParticleColors = useCallback(() => {
    if (settings.particleColors.length >= MAX_PARTICLE_RAINBOW_SOUP_COLORS) return
    pushHistory()
    setParticleColors([...settings.particleColors, randomHexColor()])
  }, [pushHistory, setParticleColors, settings.particleColors])

  // Left (background): both actions are a single function apiece that branch on backgroundColors' own
  // *current* shape, not a separate "is this the first press" flag - useHoldToRepeat already calls its
  // action fresh on every tick (see useHoldToRepeat.ts's own latestAction), so the long-press action
  // below naturally reads as "smart" on its first firing and a plain flip on every one after, just by
  // inspecting what's already there. isDarkColor is the exact same contrast heuristic the existing
  // colors reroll already uses (see useRerollUnits.tsx), just read in the other direction here -
  // background contrasted against the current foreground, not foreground driving a fresh background.
  //
  // Tap: alternates a single solid color. Lands on whichever of black/white contrasts against the
  // current foreground if it isn't already one of the two; if it already is, just flips to the other.
  const alternateBackground = useCallback(() => {
    pushHistory()
    const [onlyBackgroundColor] = settings.backgroundColors
    if (settings.backgroundColors.length === 1 && isPureBlackOrWhite(onlyBackgroundColor)) {
      setBackgroundColors([onlyBackgroundColor === '#FFFFFF' ? '#000000' : '#FFFFFF'])
    } else {
      setBackgroundColors([isDarkColor(settings.foregroundColors[0]) ? '#FFFFFF' : '#000000'])
    }
    selection()
  }, [pushHistory, selection, setBackgroundColors, settings.backgroundColors, settings.foregroundColors])
  // Long-press-and-hold: manages a real two-color list instead of a single value. Sets a contrast-
  // picked black/white pair if it isn't already one; if it already is, reverses it instead. Reversing a
  // cycling list's own order reads as an instant jump mid-cycle, so calling this again every hold-repeat
  // tick (see OnScreenControls' own useHoldToRepeat-wrapped wiring) is what produces a strobe while
  // held - releasing just leaves whichever order it last landed on for backgroundCycleSpeed's own
  // already-existing color-cycle animation to keep animating on its own from there, no new animation
  // code needed.
  // No explicit selection() of its own - same reasoning as cycleSides above: only ever reached
  // through cycleBackgroundTwoToneHold (@rific/feedback-press's useHoldToRepeat), which already
  // pulses on every tick.
  const cycleBackgroundTwoTone = useCallback(() => {
    pushHistory()
    const [firstBackgroundColor, secondBackgroundColor] = settings.backgroundColors
    const isTwoTone = settings.backgroundColors.length === 2 && isPureBlackOrWhite(firstBackgroundColor) && isPureBlackOrWhite(secondBackgroundColor) && firstBackgroundColor !== secondBackgroundColor
    if (isTwoTone) {
      setBackgroundColors([secondBackgroundColor, firstBackgroundColor])
    } else {
      const calculated = isDarkColor(settings.foregroundColors[0]) ? '#FFFFFF' : '#000000'
      const opposite = calculated === '#FFFFFF' ? '#000000' : '#FFFFFF'
      setBackgroundColors([calculated, opposite])
    }
  }, [pushHistory, setBackgroundColors, settings.backgroundColors, settings.foregroundColors])

  // A canvas tap is just as much a direct look-changing "hot key" as any on-screen FAB - foreground/
  // backgroundColors are Look-tracked fields, so this needs pushHistory just like every FAB-driven
  // color-changing hot key does, or a canvas-tap swap would be the one Look-affecting action "back"
  // could never undo. (The Colors group's own drawer Swap button - ControlGroupTopSheetContent - calls
  // useSwapColors directly, independent of this callback, and stays out of scope here the same way the
  // rest of the drawer/sheet sliders do.)
  const swapColorsWithFeedback = useCallback(() => {
    pushHistory()
    swapColors()
    selection()
  }, [pushHistory, selection, swapColors])

  return { alternateBackground, cycleBackgroundTwoTone, cycleSides, growForeground, growParticleColors, growParticleShapes, nextDashStyle, nextParticleShape, nextPattern, randomizeForeground, randomizeParticleColors, resetLineToSolid, reverseGravity, swapColorsWithFeedback }
}
