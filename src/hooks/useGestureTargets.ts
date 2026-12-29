import { useCallback, useState } from 'react'

import { ControlGroup } from './controlGroups'
import { GestureTarget, gestureTargetOrFallback } from './useEpicenter'
import { useSwirlSettings } from './useSwirlSettings'

// Every ControlGroup but 'settings' now has a GestureTarget counterpart: gravity/mirror/pattern map
// to themselves, and colors/line - which have no drag/tilt mode of their own - borrow whichever
// target their own drawer content visually affects (colors recolors the mirror wedges, line rides
// along on pattern mode already - see OnScreenControls' own comment on slotA/slotB). See
// the sheet override below for how this drives a temporary activeTargets override.
const GROUP_GESTURE_TARGET: Partial<Record<ControlGroup, GestureTarget>> = {
  colors: 'mirror',
  gravity: 'gravity',
  line: 'pattern',
  mirror: 'mirror',
  particles: 'particles',
  pattern: 'pattern'
}

// Which gesture target the canvas is pointed at: the one picked in the fan, or an open sheet's own.
export function useGestureTargets(groupSheetVisible: boolean, activeGroup: ControlGroup | null, selection: () => void) {
  const { settings, setGestureTarget } = useSwirlSettings()

  // Which point the one-finger drag and two-finger twist currently apply to - see useEpicenter.ts.
  // A Set of exactly one entry, not a bare value (see GestureTarget's own comment in useEpicenter.ts
  // for why the Set shape stuck around). The *set itself* stays local, session-scoped React state - the
  // live UI state (which FAB is highlighted, what a drag currently targets) has no reason to round-trip
  // through useSwirlSettings on every tap. What's now persisted is only the seed:
  // settings.gestureTarget (see useSwirlSettings.tsx) is read once, right here, to initialize this Set
  // to whichever target was last selected, instead of always defaulting to 'pattern' - see
  // selectGestureTarget below for the other half (writing back whenever it changes). The initializer
  // function (not a bare Set literal) avoids constructing a throwaway Set on every render this state
  // doesn't itself trigger - useState only ever calls it once, on mount.
  //
  // A target whose layer is switched off isn't offered in the fan (see OnScreenControls' fanTargets),
  // so the seed skips one too: a saved target that's off now starts on the first one that's on
  // (gestureTargetOrFallback). Not written back - settings.gestureTarget stays the last pick.
  const [activeTargets, setActiveTargets] = useState<Set<GestureTarget>>(() => new Set<GestureTarget>([gestureTargetOrFallback(settings.gestureTarget, settings)]))
  // Direct selection (the fan picks a target by name, replacing whatever was active) rather than the
  // old tap-to-cycle-through-them - one tap reaches any target, including ones several positions
  // further "around" than the old model, which stopped scaling once gravity brought the option count
  // to four (and more are coming - see OnScreenControls' own comment on why cycling gave way to a
  // fan). Always replaces the whole set with exactly this one target - there's no combine/multi-select
  // mode anymore (dragging pattern+mirror+gravity all at once read as messy in practice; gravity mode
  // already covers "keep pattern and mirror moving together" for anyone who wants that), so
  // activeTargets is always exactly one entry. selection() haptic matches every other one-tap mode
  // switch on the canvas.
  const selectGestureTarget = useCallback(
    (target: GestureTarget) => {
      setActiveTargets(new Set([target]))
      setGestureTarget(target)
      selection()
    },
    [selection, setGestureTarget]
  )
  // Opening a drawer whose group has a matching GestureTarget (see GROUP_GESTURE_TARGET) temporarily
  // points canvas drag/tilt at it - the transport row's own active-target FAB is hidden for as long as
  // a sheet is open (see OnScreenControls' sheetFadeStyle), so without this there'd be no way to tell
  // what a touch on the canvas is actually affecting while tweaking a setting. Session-only: this
  // writes straight to activeTargets, never through setGestureTarget/selectGestureTarget, so the
  // persisted standing preference (settings.gestureTarget) never sees the temporary switch.
  // preOverrideTargets only ever captures the FIRST override of a given open session (guarded by the
  // `=== null` check) - switching groups again while the sheet stays open (e.g. mirror to gravity
  // without closing) keeps re-pointing activeTargets at whatever's newly open, but closing always
  // restores whatever was active before the session started, not just the most recently visited group.
  //
  // Adjusts activeTargets during render rather than in a useEffect - React's own recommended shape
  // for "state that needs to change in response to a prop/state change" (see its docs on storing
  // information from previous renders): comparing against lastSheetOverrideKey here applies the switch
  // in the same render that first sees the new (groupSheetVisible, activeGroup) pair, rather than
  // committing one stale frame first and correcting a render later the way an effect would. Plain
  // useState (not a ref) for preOverrideTargets too, since this codebase's lint rules (react-hooks/
  // refs) forbid reading or writing a ref's .current during render - only state reads/writes are safe
  // there.
  //
  // Closing a sheet is also where the active target leaves a layer that got switched off (its layer
  // switch, a slider to 0, Reset All in Settings): whatever is restored, or kept when no override ran,
  // moves to the first target whose layer is on (gestureTargetOrFallback), since the fan won't offer
  // it again. Only here, not whenever a layer reads 0: twisting Particles or pinching Gravity to 0 on
  // the canvas switches that layer off, and moving the target then would take the next twist or pinch
  // away from it. Session-only like the override itself, so settings.gestureTarget is untouched.
  const [preOverrideTargets, setPreOverrideTargets] = useState<Set<GestureTarget> | null>(null)
  const sheetOverrideKey = `${groupSheetVisible}:${activeGroup ?? ''}`
  const [lastSheetOverrideKey, setLastSheetOverrideKey] = useState(sheetOverrideKey)
  if (sheetOverrideKey !== lastSheetOverrideKey) {
    setLastSheetOverrideKey(sheetOverrideKey)
    const target = groupSheetVisible && activeGroup && GROUP_GESTURE_TARGET[activeGroup]
    if (target) {
      if (preOverrideTargets === null) setPreOverrideTargets(activeTargets)
      if (!(activeTargets.size === 1 && activeTargets.has(target))) setActiveTargets(new Set([target]))
    } else if (!groupSheetVisible) {
      const restored = preOverrideTargets ?? activeTargets
      const current = [...restored][0]
      const next = gestureTargetOrFallback(current, settings)
      if (next !== current) setActiveTargets(new Set([next]))
      else if (preOverrideTargets !== null) setActiveTargets(preOverrideTargets)
      if (preOverrideTargets !== null) setPreOverrideTargets(null)
    }
  }

  return { activeTargets, selectGestureTarget, setActiveTargets }
}
