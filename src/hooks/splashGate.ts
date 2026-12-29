import { createGate } from '@rific/splash-gate'

// Created once, at module scope (per createGate's own contract) - every condition this app's
// first screen actually depends on: settings/skia hydration (see useSwirlSettings' `ready`) and the
// MaterialCommunityIcons font every on-screen icon renders through (see _layout.tsx's FontsGate).
// Past ceilingMs the splash goes anyway, with a warning naming the gates still waiting: one that never opened held the app
// on its splash for good.
export const { markReady, useReady, pendingGates } = createGate(['persistence', 'fonts'] as const, { ceilingMs: 2000 })
