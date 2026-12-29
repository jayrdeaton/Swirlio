import Constants from 'expo-constants'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'

import { EdgeRevealZones } from '@/components/EdgeRevealZones'
import { OnScreenControls } from '@/components/OnScreenControls'
import { SpiralHost } from '@/components/SpiralHost'
import { APP_STORE_ID } from '@/constants/links'
import { useControlGroups, useControlGroupSheetDrawer } from '@/hooks/controlGroups'
import { useAudioReactive } from '@/hooks/useAudioReactive'
import { useAudioRotationReversed } from '@/hooks/useAudioRotationReversed'
import { useCanvasFeedback } from '@/hooks/useCanvasFeedback'
import { useCanvasGestures } from '@/hooks/useCanvasGestures'
import { useColorCycles } from '@/hooks/useColorCycles'
import { useControlsVisibility } from '@/hooks/useControlsVisibility'
import { SCREEN_EDGE_OFFSET } from '@/hooks/useDragPointPhysics'
import { useEffectiveSwirlValues } from '@/hooks/useEffectiveSwirlValues'
import { useEpicenter } from '@/hooks/useEpicenter'
import { useGestureTargets } from '@/hooks/useGestureTargets'
import { useGravityParticleClock, useGravityWell } from '@/hooks/useGravityWell'
import { useLookHistory } from '@/hooks/useLookHistory'
import { useLookHotKeys } from '@/hooks/useLookHotKeys'
import { useParticleField } from '@/hooks/useParticleField'
import { useRandomizeActions } from '@/hooks/useRandomizeActions'
import { useResetActions } from '@/hooks/useResetActions'
import { useSpeedRateWriters } from '@/hooks/useSpeedRateWriters'
import { useSwirlRotation } from '@/hooks/useSwirlRotation'
import { useSwirlSettings } from '@/hooks/useSwirlSettings'
import { useSwirlSharedValues } from '@/hooks/useSwirlSharedValues'
import { useSwirlZoom } from '@/hooks/useSwirlZoom'
import { useTiltGravityCenter } from '@/hooks/useTiltGravityCenter'

// The web tab title, in the static export's HTML. Since SDK 58, expo-router/head's <Head> only sets it
// after hydration, so the page showed its URL until the JS loaded. Route-level metadata is rendered into
// the HTML itself; this is the app's only page.
export function generateMetadata() {
  return { title: Constants.expoConfig?.name, itunes: { appId: APP_STORE_ID } }
}

export default function SwirlScreen() {
  const { settings } = useSwirlSettings()
  const { handleBounce, medium, notification, selection } = useCanvasFeedback()

  // The transport row's back/forward FABs (see OnScreenControls) - and every direct on-canvas "hot
  // key" change too (Cycle shape/Cycle line type's tap and long-press pair, Add/Remove mirror and its
  // own long-press, Reverse gravity, Reset all settings) - share one lightweight undo stack, pushed onto
  // before touching a single setting, so "back" can step backward through any mix of them, in the order
  // they actually happened. See useLookHistory.tsx for the full mechanism (captureLook/restoreLook,
  // the persisted stack itself, hydrate/save effects). Called this early because useResetActions,
  // useLookHotKeys and useRandomizeActions below all take pushHistory.
  const { backDisabled, captureExtraResetFields, goBack, pushHistory } = useLookHistory()

  // Tilt's own output - fed to whichever gesture target is currently active: pattern/mirror pull toward
  // tiltX/tiltY through useEpicenter's own tiltStrength (a real physics pull, friction-decayed the same
  // way gravity's own pull already is - see useDragPointPhysics.ts and useEpicenter.ts's own
  // TILT_PULL_STRENGTH), and gravity combines the same pair with its own touch drag (see
  // useGravityWell.ts's effectiveGravityCenterX/Y).
  const { gravityCenterX: tiltX, gravityCenterY: tiltY } = useTiltGravityCenter(SCREEN_EDGE_OFFSET, settings.tiltEnabled)
  // isVisible (not isOpen): stays true for the full close animation too, not just until something
  // asks to close - see OnScreenControls for why the row this gates needs to track that same window.
  // isOpen (not isVisible) for the tap-to-dismiss check in useCanvasGestures.ts's handleCanvasTap:
  // isOpen flips the instant close() is called, so the very next tap already sees the drawer as closed
  // and falls through to the ordinary hide-controls/swap-colors branches, rather than waiting out the
  // sheets' own outro animation (isVisible) before a second tap can do anything.
  const { close: closeControlGroupSheet, isOpen: groupSheetOpen, isVisible: groupSheetVisible } = useControlGroupSheetDrawer()
  const { activeGroup } = useControlGroups()
  // bass drives stroke width and sides live (see useSwirlSharedValues.ts's reactiveStrokeWidth);
  // mid/treble/loudness feed the "effective" values below, each replacing (not adding to) its own
  // slider-driven setting while audio-reactive mode is on - see computeEffectiveSwirlValues for why an
  // override, not a boost, is what audio-reactive mode means.
  const { bass, mid, treble, loudness } = useAudioReactive(settings.audioReactiveEnabled, settings.micSensitivity)

  const [audioRotationReversed, setAudioRotationReversed] = useAudioRotationReversed()

  // Which point the one-finger drag and the two-finger gestures currently apply to.
  const { activeTargets, selectGestureTarget, setActiveTargets } = useGestureTargets(groupSheetVisible, activeGroup, selection)
  // The line count the kaleidoscope actually draws: Mirror's switch (settings.mirrorEnabled) off
  // draws none whatever settings.mirrorLines holds, so everything that draws or acts on wedges (the
  // canvas, the beads' reflections, the drag fallback below, the rotation snap) reads this instead.
  // Only the mirror twist reads settings.mirrorLines itself, since it dials the saved count.
  const drawnMirrorLines = settings.mirrorEnabled ? settings.mirrorLines : 0
  const { controlsVisible, expandTriggerStack, gestureFanOpen, hideControls, revealControls, setGestureFanOpen } = useControlsVisibility(groupSheetVisible)

  const { effectiveBackgroundCycleSpeed, effectiveCropRadius, effectiveForegroundCycleSpeed, effectiveHoleRadius, effectiveMirrorGap, effectiveMirrorRotationSpeed, effectiveRotationSpeed, effectiveTightness, effectiveZoomSpeed, frozen, pause, setFrozen, toggleFrozen } = useEffectiveSwirlValues(audioRotationReversed, treble, mid, loudness)

  // These three, then useGravityWell, useEpicenter, useParticleField and useGravityParticleClock below,
  // register frame callbacks, and swirlScreen.gesture.test.tsx steps them by registration order: keep the
  // calls in this order.
  const { applyMirrorRotationRelease, applyPatternRotationRelease, baseRotation, baseRotationPaused, baseRotationRate, mirrorPaused, mirrorProgress, mirrorRotation, mirrorRotationRate, mirrorRotationSign, resetMirrorRotation, resetRotation, trySnapMirrorRotation, trySnapPatternRotation } = useSwirlRotation({ drawnMirrorLines, effectiveMirrorRotationSpeed, effectiveRotationSpeed, selection, setFrozen })
  const { applyZoomRelease, basePulse, basePulsePaused, manualPulseOffset, pulse, reversed, zoomBaseDurationMs, zoomRate } = useSwirlZoom({ effectiveTightness, effectiveZoomSpeed, selection, setFrozen })
  const { applyMirrorCycleRelease, backgroundCycleProgress, backgroundCycleRate, foregroundCycleProgress, foregroundCycleRate, maxCycleRate, minCycleRate } = useColorCycles({ effectiveBackgroundCycleSpeed, effectiveForegroundCycleSpeed, selection, setFrozen })

  const { bounceFriction, cropRadius, dashStyle, followSpeed, gravity, holeRadius, mirrorGap, particleBorderColorCount, particleBorderWidth, particleColorCount, particleCount, particleShapeCount, particleSize, reactiveSides, reactiveStrokeWidth, strokeWidth, tightness } = useSwirlSharedValues({ bass, effectiveCropRadius, effectiveHoleRadius, effectiveMirrorGap, effectiveTightness })
  const { effectiveGravityCenterX, effectiveGravityCenterY, gravityHandle, gravityManualControl, isDraggingGravity, resetGravityPosition, tiltEnabledShared } = useGravityWell({ activeTargets, bounceFriction, followSpeed, handleBounce, tiltX, tiltY })

  // Gravity marker's own visibility - a persisted chrome preference (see useSwirlSettings.tsx's own
  // gravityMarkerVisible comment), read (not set) here. The toggle button itself lives in the gravity
  // group's own top sheet (ControlGroupTopSheetContent), reachable regardless of which gestureTarget
  // is active, which is the whole point: the marker shows on every mode while this is on, and stays
  // hidden even while actively controlling gravity once it's off, no longer tied to gravityActive or
  // activeTargets at all. Deliberately NOT also gated on settings.gravity !== 0 - an earlier version
  // hid the marker at gravity 0 to avoid a "broken-looking" frozen well, but that made it pop in and
  // out of existence as a direct side effect of dragging the Gravity slider through zero, which read as
  // far more jarring than a momentarily-idle well ever did. gravityParticleFrictionSpeed (see
  // useGravityWell.ts's gravityParticleSpeed) is the real fix for the frozen-particles problem instead:
  // friction alone now keeps the particles flowing even at gravity 0, so there's nothing left to hide.
  // A plain boolean, not a SharedValue: GravityWell's mount gate is a plain JS conditional (same
  // reasoning Spiral.tsx's own showGravityMarker comment gives), not a worklet, so there's nothing here
  // that needs UI-thread reactivity.
  const gravityMarkerVisible = settings.gravityMarkerVisible

  const { epicenterX, epicenterY, mirrorAnchorX, mirrorAnchorY, gravityActive, panGesture, longPressGesture, recenterPattern, recenterMirror } = useEpicenter(selection, hideControls, handleBounce, selection, drawnMirrorLines, settings.patternVisible, bounceFriction, gravity, followSpeed, effectiveGravityCenterX, effectiveGravityCenterY, activeTargets, gravityHandle, isDraggingGravity, gravityManualControl, applyPatternRotationRelease, applyMirrorRotationRelease, applyZoomRelease, applyMirrorCycleRelease, baseRotation, baseRotationPaused, mirrorProgress, mirrorPaused, mirrorRotationSign, manualPulseOffset, basePulse, basePulsePaused, foregroundCycleRate, backgroundCycleRate, minCycleRate, maxCycleRate, tiltX, tiltY, tiltEnabledShared)

  // useParticleField.ts's own separate useWindowDimensions() call - cheap, and matches how
  // useEpicenter.ts already gets its own independent copy rather than threading width/height through
  // as params. The hook derives its own screen-edge bounce boundary straight from these two numbers
  // (see its own reflectOffAxis comment) - nothing to compute or pass in from here anymore.
  const { width: particleWindowWidth, height: particleWindowHeight } = useWindowDimensions()
  // Gates useParticleField's own gestures.
  const targetsParticles = activeTargets.has('particles')
  const { positionX: particlePositionX, positionY: particlePositionY, colorIndex: particleColorIndex, shapeIndex: particleShapeIndex, borderColorIndex: particleBorderColorIndex, particleFrameTick, particlePanGesture, particleGatherGesture } = useParticleField(particleCount, gravity, bounceFriction, effectiveGravityCenterX, effectiveGravityCenterY, particleSize, mirrorAnchorX, mirrorAnchorY, particleWindowWidth, particleWindowHeight, drawnMirrorLines, targetsParticles)

  const { gravityParticleProgress, gravityParticleRate } = useGravityParticleClock()

  const { recenterEverything, resetAllSettings } = useResetActions({ activeTargets, captureExtraResetFields, pushHistory, recenterMirror, recenterPattern, resetGravityPosition, resetMirrorRotation, resetRotation, selection, setActiveTargets })

  useSpeedRateWriters({ backgroundCycleRate, baseRotationRate, foregroundCycleRate, frozen, gravityParticleRate, mirrorRotationRate, mirrorRotationSign, reversed, zoomBaseDurationMs, zoomRate })

  const { alternateBackground, cycleBackgroundTwoTone, cycleSides, growForeground, growParticleColors, growParticleShapes, nextDashStyle, nextParticleShape, nextPattern, randomizeForeground, randomizeParticleColors, resetLineToSolid, reverseGravity, swapColorsWithFeedback } = useLookHotKeys({ pushHistory, selection })

  const { goForward, goForwardBatch, randomizeEverything, randomizeGestureTarget } = useRandomizeActions({ notification, pushHistory })

  const { canvasRef, composedGesture } = useCanvasGestures({ activeTargets, basePulse, bounceFriction, closeControlGroupSheet, cropRadius, gestureFanOpen, gravity, groupSheetOpen, hideControls, holeRadius, longPressGesture, manualPulseOffset, medium, mirrorGap, nextPattern, panGesture, particleGatherGesture, particlePanGesture, particleSize, reversed, selection, setAudioRotationReversed, setGestureFanOpen, strokeWidth, swapColorsWithFeedback, tightness, trySnapMirrorRotation, trySnapPatternRotation })

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={composedGesture}>
        {/* collapsable={false} keeps this View from being flattened out of the native view tree -
        without it, GestureDetector's own child (Spiral, which renders nothing but a single plain View
        of its own at the top) is exactly the kind of child React Native's view-flattening optimizes
        away on native, leaving GestureDetector with no real view to attach its gesture recognizers to. */}
        <View collapsable={false} ref={canvasRef}>
          <SpiralHost
            pattern={settings.pattern}
            patternVisible={settings.patternVisible}
            foregroundColors={settings.foregroundColors}
            backgroundColors={settings.backgroundColors}
            foregroundCycleProgress={foregroundCycleProgress}
            backgroundCycleProgress={backgroundCycleProgress}
            rotation={baseRotation}
            mirrorRotation={mirrorRotation}
            tightness={tightness}
            pulse={pulse}
            sides={reactiveSides}
            reversed={reversed}
            cropRadius={cropRadius}
            cropShaped={settings.cropShaped}
            holeRadius={holeRadius}
            holeShaped={settings.holeShaped}
            fixedSpacing={settings.fixedSpacing}
            mirrorLines={drawnMirrorLines}
            mirrorAlternateColors={settings.mirrorAlternateColors}
            mirrorGap={mirrorGap}
            epicenterX={epicenterX}
            epicenterY={epicenterY}
            mirrorAnchorX={mirrorAnchorX}
            mirrorAnchorY={mirrorAnchorY}
            gravityCenterX={effectiveGravityCenterX}
            gravityCenterY={effectiveGravityCenterY}
            gravity={gravity}
            gravityParticleProgress={gravityParticleProgress}
            gravityActive={gravityActive}
            showGravityMarker={gravityMarkerVisible}
            strokeWidth={reactiveStrokeWidth}
            dashStyle={dashStyle}
            particlesActive={settings.particleCount > 0}
            particleCount={particleCount}
            particleSize={particleSize}
            particleShapeCount={particleShapeCount}
            particleShapeIndex={particleShapeIndex}
            particleShapes={settings.particleShapes}
            particleColorCount={particleColorCount}
            particlePositionX={particlePositionX}
            particlePositionY={particlePositionY}
            particleColorIndex={particleColorIndex}
            particleFrameTick={particleFrameTick}
            particleColors={settings.particleColors}
            particleBorderColorCount={particleBorderColorCount}
            particleBorderColorIndex={particleBorderColorIndex}
            particleBorderColors={settings.particleBorderColors}
            particleBorderWidth={particleBorderWidth}
          />
        </View>
      </GestureDetector>
      {/* EdgeRevealZones first, OnScreenControls second - OnScreenControls' own gesture-target-cluster-
      overlay (see its own comment) deliberately stays touch-reachable even while pointerEvents='none'
      everywhere else in that component, specifically so the primary FAB's press-drag-release still
      works with the real controls hidden. Rendered later, it paints on top of EdgeRevealZones' own
      full-width bottom zone - the opposite order left that zone's plain Pressable winning every touch
      at the FAB's own position first, since a later sibling always wins native hit-testing over an
      earlier one at the same point, and the fan gesture never even saw them. Everywhere else on
      OnScreenControls' own pointerEvents='none' root, hit-testing already skips straight past it to
      EdgeRevealZones underneath, so this doesn't cost that its own reachability anywhere else. */}
      <EdgeRevealZones active={!controlsVisible} onReveal={revealControls} triggerStackExpanded={settings.triggerStackExpanded} onPause={pause} onRecenterEverything={recenterEverything} onExpandTriggerStack={expandTriggerStack} onRandomizeEverything={randomizeEverything} />
      {/* Forced on (independent of controlsVisible) while the group sheet is open - see
      OnScreenControls' own Portal, which keeps the trigger stack reachable the whole time. */}
      <OnScreenControls
        visible={controlsVisible || groupSheetVisible}
        activeTargets={activeTargets}
        backDisabled={backDisabled}
        frozen={frozen}
        onToggleFrozen={toggleFrozen}
        onRecenterEverything={recenterEverything}
        gestureFanOpen={gestureFanOpen}
        onGestureFanOpenChange={setGestureFanOpen}
        onSelectGestureTarget={selectGestureTarget}
        onRandomizeGestureTarget={randomizeGestureTarget}
        onReveal={revealControls}
        onGoBack={goBack}
        onResetAllSettings={resetAllSettings}
        onGoForward={goForward}
        onGoForwardBatch={goForwardBatch}
        onAlternateBackground={alternateBackground}
        onCycleBackgroundTwoTone={cycleBackgroundTwoTone}
        onRandomizeForeground={randomizeForeground}
        onGrowForeground={growForeground}
        onCycleShape={nextPattern}
        onCycleLineType={nextDashStyle}
        onCycleSides={cycleSides}
        onResetLineToSolid={resetLineToSolid}
        onCycleParticleShape={nextParticleShape}
        onGrowParticleShapes={growParticleShapes}
        onRandomizeParticleColors={randomizeParticleColors}
        onGrowParticleColors={growParticleColors}
        gravityRepelling={settings.gravity < 0}
        onReverseGravity={reverseGravity}
        onHideControls={hideControls}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1
  }
})
