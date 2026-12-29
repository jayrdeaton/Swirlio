import { useCallback } from 'react'

import { ControlGroup } from './controlGroups'
import { useRegisterSwirlRandomize } from './swirlRandomize'
import { GestureTarget } from './useEpicenter'
import { ExtraResetFields, useLookHistory } from './useLookHistory'
import { useRerollUnits } from './useRerollUnits'
import { useShakeToRandomize } from './useShakeToRandomize'
import { useSwirlSettings } from './useSwirlSettings'

// How many of the 12 look units in rerollUnits a long-press on the forward transport FAB rerolls at
// once (see goForwardBatch) - enough to read as "several things changed," short of rerollUnits.length
// (a full randomize), which the settings group's own Randomize/long-press shortcuts and the shake
// gesture already cover (see randomize/randomizeGesture below).
const TWEAK_BATCH_COUNT = 4

// Picks up to `count` distinct random entries out of `items`, without replacement - used by
// tweakLook below to choose which of rerollUnits' 12 look units a forward tap/long-press rerolls.
function pickRandomDistinct<T>(items: T[], count: number): T[] {
  const pool = [...items]
  const picked: T[] = []
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
  }
  return picked
}

type RandomizeActionsOptions = Pick<ReturnType<typeof useLookHistory>, 'pushHistory'> & { notification: () => void }

// Everything that rerolls the look: a shake, each sheet's Randomize (handed over through
// swirlRandomize.tsx), a held gesture target, and the transport row's forward button.
export function useRandomizeActions({ notification, pushHistory }: RandomizeActionsOptions) {
  const { setGravityEnabled, setMirrorEnabled, setParticlesEnabled, setPatternVisible, settings } = useSwirlSettings()

  // Broad: everything that's purely "what does this look like" gets rerolled - see useRerollUnits.tsx
  // for the full field list and per-group breakdown. Broken into one reroll function per conceptual
  // "look" unit there, rather than one flat block, so both randomize (below - rerolls every unit) and
  // the forward transport FAB's tweak (goForward/goForwardBatch further down - rerolls just one or a
  // few units at a time) share the exact same per-field random logic instead of two copies that can
  // drift apart.
  const { rerollUnits, rerollUnitsByGroup, rerollUnitsCropHole } = useRerollUnits()

  // pushHistoryAndReroll is captureLook/pushHistory's own batch-of-setters cousin - see pushHistory's
  // own comment (useLookHistory.tsx, alongside captureLook/restoreLook/lookHistory/goBack). Shared by
  // randomize (rerolls every unit) and tweakLook below (rerolls a random subset) - pushes the look as it
  // stands right now, before any of `units` actually runs, so a single goBack always undoes exactly what
  // this call is about to do, whether that's every field, one field, or a whole TWEAK_BATCH_COUNT-sized
  // batch, each landing as one history entry regardless of which it was. extra threads straight through
  // to pushHistory - only randomizeGroup's own 'colors' branch below ever passes one, since
  // rerollUnits/rerollUnitsByGroup's other slices never touch an ExtraResetFields field at all (see
  // useRerollUnits.tsx's own top comment).
  const pushHistoryAndReroll = useCallback(
    (units: (() => void)[], extra?: Partial<ExtraResetFields>) => {
      pushHistory(extra)
      units.forEach((reroll) => reroll())
    },
    [pushHistory]
  )

  // Only the shake gesture drives this directly now (via randomizeGesture below, which is why it needs
  // its own explicit notification() there - a shake has no Pressable of its own for @rific/feedback-press
  // to wire a haptic onto). The on-screen "randomize everything" shortcuts (the settings group's own
  // Randomize button, and a long press on the cog/chevron - see OnScreenControls/
  // ControlGroupTopSheetContent) go through randomizeGroup('settings') instead, whose own
  // rerollUnitsByGroup slice is every unit in rerollUnits combined (see useRerollUnits.tsx) - same
  // reroll, reached through the same per-group ref bridge (and the same auto-haptic Pressables) every
  // other group's Randomize already uses, rather than a second bespoke prop just for this one case.
  const randomize = useCallback(() => {
    pushHistoryAndReroll(rerollUnits)
  }, [pushHistoryAndReroll, rerollUnits])

  // Drives each top sheet group's own "Randomize" button (see ControlGroupTopSheetContent) - same
  // undo/haptic-free treatment as randomize above, just scoped to one group's units via
  // rerollUnitsByGroup instead of all of them. 'colors' is the one group whose own units reach outside
  // Look's own 16 fields (see useRerollUnits.tsx's own top comment) - foreground/backgroundCycleSpeed
  // are ExtraResetFields, not Look fields, so without passing their current value along here as extra, a
  // colors-group randomize that happened to reroll either one would leave it un-restored on the next
  // goBack, the same staleness ExtraResetFields already exists to prevent for resetAllSettings (see
  // pushHistory's own comment in useLookHistory.tsx). Every other group's units are all plain Look
  // fields, so they pass no extra at all, same as before cycle speed joined the colors group. 'pattern'
  // additionally forces patternVisible back on afterward - same reasoning and same pre-change-value-to-
  // pushHistory shape as nextPattern's own comment (useLookHotKeys.ts): rerolling the pattern's
  // shape/crop/hole while it's hidden would look like nothing happened at all.
  // A layer's own Randomize (its sheet button, its trigger's long press, its fan wedge) switches that
  // layer on: asking to see a random version of it shouldn't leave it hidden. Its rerolls never move
  // the switch on their own (see useRerollUnits.tsx's *KeepingSwitch setters), so with the layer off
  // they've just rerolled the amount this puts back. Shake and randomize-everything never call this,
  // so they leave every switch where it was. Undo restores the switch too: particleCount and gravity
  // are Look fields, captured before the reroll, and a Mirror randomize's entry carries
  // mirrorEnabled along with it (Mirror's switch is its own flag, like patternVisible).
  const switchOnLayer = useCallback(
    (group: ControlGroup | GestureTarget) => {
      if (group === 'mirror') setMirrorEnabled(true)
      if (group === 'particles') setParticlesEnabled(true)
      if (group === 'gravity') setGravityEnabled(true)
    },
    [setGravityEnabled, setMirrorEnabled, setParticlesEnabled]
  )

  const randomizeGroup = useCallback(
    (group: ControlGroup) => {
      pushHistoryAndReroll(rerollUnitsByGroup[group], group === 'colors' ? { backgroundCycleSpeed: settings.backgroundCycleSpeed, foregroundCycleSpeed: settings.foregroundCycleSpeed } : group === 'pattern' ? { patternVisible: settings.patternVisible } : group === 'mirror' ? { mirrorEnabled: settings.mirrorEnabled } : undefined)
      if (group === 'pattern') setPatternVisible(true)
      switchOnLayer(group)
    },
    [pushHistoryAndReroll, rerollUnitsByGroup, setPatternVisible, settings.backgroundCycleSpeed, settings.foregroundCycleSpeed, settings.mirrorEnabled, settings.patternVisible, switchOnLayer]
  )

  useRegisterSwirlRandomize(randomizeGroup)

  // The gesture-target fan's own long-press-in-place bonus (see OnScreenControls' own
  // handlePhaseChanged) - holding still on a fanned-out wedge randomizes whatever that mode's own
  // Randomize button would, one level more targeted than randomizeGroup's plain per-ControlGroup slice:
  // 'mirror' folds 'colors' in too, since colors has no gesture-target/drawer presence of its own and
  // already rides along on mirror's own on-canvas contextual pair (see GROUP_GESTURE_TARGET's own
  // comment in useGestureTargets.ts) - a mirror-scoped randomize that left colors untouched would read as
  // incomplete for the one target where they're presented as a matched pair. Both slices land as a single
  // pushHistoryAndReroll call (not two randomizeGroup calls back to back), so it's one undo entry, not
  // two. 'crop' has no ControlGroup of its own to begin with (its two radii are gesture-driven, not
  // reroll units - see useEpicenter.ts's own crop comment) - rerollUnitsCropHole is its own narrow slice (see
  // useRerollUnits.tsx) rather than the full 'pattern' group, which would also reroll the shape/sides
  // underneath it. Both 'pattern' and 'crop' force patternVisible back on afterward, same reasoning as
  // randomizeGroup's own 'pattern' branch above - this doesn't go through randomizeGroup itself, so it
  // needs its own copy of that same forced-reveal. 'gravity' has nothing special about it here, so it
  // just falls through to the same per-group slice randomizeGroup itself already uses.
  const randomizeGestureTarget = useCallback(
    (target: GestureTarget) => {
      if (target === 'mirror') {
        pushHistoryAndReroll([...rerollUnitsByGroup.mirror, ...rerollUnitsByGroup.colors], { backgroundCycleSpeed: settings.backgroundCycleSpeed, foregroundCycleSpeed: settings.foregroundCycleSpeed, mirrorEnabled: settings.mirrorEnabled })
        switchOnLayer(target)
        return
      }
      if (target === 'crop') {
        pushHistoryAndReroll(rerollUnitsCropHole, { patternVisible: settings.patternVisible })
        setPatternVisible(true)
        return
      }
      if (target === 'pattern') {
        pushHistoryAndReroll(rerollUnitsByGroup.pattern, { patternVisible: settings.patternVisible })
        setPatternVisible(true)
        return
      }
      pushHistoryAndReroll(rerollUnitsByGroup[target])
      switchOnLayer(target)
    },
    [pushHistoryAndReroll, rerollUnitsByGroup, rerollUnitsCropHole, setPatternVisible, settings.backgroundCycleSpeed, settings.foregroundCycleSpeed, settings.mirrorEnabled, settings.patternVisible, switchOnLayer]
  )

  // The top-right EdgeRevealZone's own long-press bonus (see its own onRandomizeEverything prop
  // comment) - the exact same 'settings' slice (every group's units combined) a long press on the
  // cog/chevron already fires, just reachable without the real controls ever coming up.
  const randomizeEverything = useCallback(() => randomizeGroup('settings'), [randomizeGroup])

  // A device shake has no Pressable of its own for the package to wire a haptic onto - this fires
  // notification() explicitly so shaking the device still gets *some* tactile confirmation it landed.
  const randomizeGesture = useCallback(() => {
    randomize()
    notification()
  }, [notification, randomize])

  useShakeToRandomize(settings.shakeEnabled, randomizeGesture)

  const tweakLook = useCallback(
    (count: number) => {
      pushHistoryAndReroll(pickRandomDistinct(rerollUnits, count))
    },
    [pushHistoryAndReroll, rerollUnits]
  )

  const goForward = useCallback(() => tweakLook(1), [tweakLook])
  const goForwardBatch = useCallback(() => tweakLook(TWEAK_BATCH_COUNT), [tweakLook])

  return { goForward, goForwardBatch, randomizeEverything, randomizeGestureTarget }
}
