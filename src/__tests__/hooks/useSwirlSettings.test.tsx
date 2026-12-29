import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, render, waitFor } from '@testing-library/react-native'
import { useEffect } from 'react'
import { Text } from 'react-native'

import { MAX_MIRROR_LINES } from '@/constants/kaleidoscope'
import { ParticleShape } from '@/constants/particleShapes'
import { PATTERN_ORDER } from '@/constants/patterns'
import { DashStyle } from '@/constants/strokeDash'
import { controlsAutoHideDelayMs } from '@/constants/swirlSettingsRanges'
import { GestureTarget } from '@/hooks/useEpicenter'
import { SwirlSettings, SwirlSettingsProvider, useSwirlSettings } from '@/hooks/useSwirlSettings'

type TestApi = {
  settings: SwirlSettings
  setAudioReactiveEnabled: (enabled: boolean) => void
  setBackgroundColors: (colors: string[]) => void
  setBackgroundCycleSpeed: (speed: number) => void
  setBounceFriction: (friction: number) => void
  setControlsAutoHideSpeed: (speed: number) => void
  setCropRadius: (cropRadius: number) => void
  setCropShaped: (shaped: boolean) => void
  setDashStyle: (dashStyle: DashStyle) => void
  setDeferBottomEdgeGestures: (enabled: boolean) => void
  setFixedSpacing: (enabled: boolean) => void
  setFollowSpeed: (speed: number) => void
  setForegroundColors: (colors: string[]) => void
  setForegroundCycleSpeed: (speed: number) => void
  setGestureTarget: (target: GestureTarget) => void
  setGravity: (gravity: number) => void
  setGravityEnabled: (enabled: boolean) => void
  setGravityKeepingSwitch: (gravity: number) => void
  setHoleRadius: (holeRadius: number) => void
  setHoleShaped: (shaped: boolean) => void
  setMicSensitivity: (sensitivity: number) => void
  setMirrorAlternateColors: (enabled: boolean) => void
  setMirrorGap: (gap: number) => void
  setMirrorLines: (lines: number) => void
  setMirrorEnabled: (enabled: boolean) => void
  setMirrorLinesKeepingSwitch: (lines: number) => void
  setMirrorRotationSpeed: (speed: number) => void
  setParticleBorderColors: (colors: string[]) => void
  setParticleBorderWidth: (width: number) => void
  setParticleColors: (colors: string[]) => void
  setParticleCount: (count: number) => void
  setParticlesEnabled: (enabled: boolean) => void
  setParticleCountKeepingSwitch: (count: number) => void
  setParticleShapes: (shapes: ParticleShape[]) => void
  setParticleSize: (size: number) => void
  setPatternVisible: (visible: boolean) => void
  setPolygonSides: (sides: number) => void
  setRotationSpeed: (speed: number) => void
  setShakeEnabled: (enabled: boolean) => void
  setShowLabels: (enabled: boolean) => void
  setStrokeWidth: (strokeWidth: number) => void
  setTiltEnabled: (enabled: boolean) => void
  setTriggerStackExpanded: (expanded: boolean) => void
  setZoomSpeed: (speed: number) => void
  resetSettings: () => void
}

function requireApi(value: TestApi | null): TestApi {
  if (!value) {
    throw new Error('Expected settings api to be available')
  }
  return value
}

function Probe({ onUpdate }: { onUpdate: (api: TestApi) => void }) {
  const { settings, setAudioReactiveEnabled, setBackgroundColors, setBackgroundCycleSpeed, setBounceFriction, setControlsAutoHideSpeed, setCropRadius, setCropShaped, setDashStyle, setDeferBottomEdgeGestures, setFixedSpacing, setFollowSpeed, setForegroundColors, setForegroundCycleSpeed, setGestureTarget, setGravity, setGravityEnabled, setGravityKeepingSwitch, setHoleRadius, setHoleShaped, setMicSensitivity, setMirrorAlternateColors, setMirrorGap, setMirrorLines, setMirrorEnabled, setMirrorLinesKeepingSwitch, setMirrorRotationSpeed, setParticleBorderColors, setParticleBorderWidth, setParticleColors, setParticleCount, setParticlesEnabled, setParticleCountKeepingSwitch, setParticleShapes, setParticleSize, setPatternVisible, setPolygonSides, setRotationSpeed, setShakeEnabled, setShowLabels, setStrokeWidth, setTiltEnabled, setTriggerStackExpanded, setZoomSpeed, resetSettings } = useSwirlSettings()

  useEffect(() => {
    onUpdate({ settings, setAudioReactiveEnabled, setBackgroundColors, setBackgroundCycleSpeed, setBounceFriction, setControlsAutoHideSpeed, setCropRadius, setCropShaped, setDashStyle, setDeferBottomEdgeGestures, setFixedSpacing, setFollowSpeed, setForegroundColors, setForegroundCycleSpeed, setGestureTarget, setGravity, setGravityEnabled, setGravityKeepingSwitch, setHoleRadius, setHoleShaped, setMicSensitivity, setMirrorAlternateColors, setMirrorGap, setMirrorLines, setMirrorEnabled, setMirrorLinesKeepingSwitch, setMirrorRotationSpeed, setParticleBorderColors, setParticleBorderWidth, setParticleColors, setParticleCount, setParticlesEnabled, setParticleCountKeepingSwitch, setParticleShapes, setParticleSize, setPatternVisible, setPolygonSides, setRotationSpeed, setShakeEnabled, setShowLabels, setStrokeWidth, setTiltEnabled, setTriggerStackExpanded, setZoomSpeed, resetSettings })
  }, [onUpdate, setAudioReactiveEnabled, setBackgroundColors, setBackgroundCycleSpeed, setBounceFriction, setControlsAutoHideSpeed, setCropRadius, setCropShaped, setDashStyle, setDeferBottomEdgeGestures, setFixedSpacing, setFollowSpeed, setForegroundColors, setForegroundCycleSpeed, setGestureTarget, setGravity, setGravityEnabled, setGravityKeepingSwitch, setHoleRadius, setHoleShaped, setMicSensitivity, setMirrorAlternateColors, setMirrorGap, setMirrorLines, setMirrorEnabled, setMirrorLinesKeepingSwitch, setMirrorRotationSpeed, setParticleBorderColors, setParticleBorderWidth, setParticleColors, setParticleCount, setParticlesEnabled, setParticleCountKeepingSwitch, setParticleShapes, setParticleSize, setPatternVisible, setPolygonSides, setRotationSpeed, setShakeEnabled, setShowLabels, setStrokeWidth, setTiltEnabled, setTriggerStackExpanded, setZoomSpeed, resetSettings, settings])

  return <Text testID='stroke'>{String(settings.strokeWidth)}</Text>
}

async function renderProbe() {
  let latestApi: TestApi | null = null
  const screen = await render(
    <SwirlSettingsProvider>
      <Probe onUpdate={(api) => (latestApi = api)} />
    </SwirlSettingsProvider>
  )
  await waitFor(() => expect(latestApi).not.toBeNull())
  return { screen, getApi: () => requireApi(latestApi) }
}

describe('useSwirlSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('uses default settings including stroke width, colour lists, and per-list cycle speeds', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)

    const { getApi } = await renderProbe()

    expect(getApi().settings.zoomSpeed).toBe(2)
    expect(getApi().settings.foregroundColors).toEqual(['#FFFFFF'])
    expect(getApi().settings.backgroundColors).toEqual(['#000000'])
    expect(getApi().settings.foregroundCycleSpeed).toBe(1)
    expect(getApi().settings.backgroundCycleSpeed).toBe(1)
    expect(getApi().settings.polygonSides).toBe(4)
    expect(getApi().settings.rotationSpeed).toBe(2)
    expect(getApi().settings.tiltEnabled).toBe(false)
    expect(getApi().settings.mirrorLines).toBe(0)
    expect(getApi().settings.showLabels).toBe(false)
    expect(getApi().settings.deferBottomEdgeGestures).toBe(false)
  })

  it('hydrates persisted settings from storage', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({
        strokeWidth: 9,
        zoomSpeed: 2,
        pattern: 'rings',
        shakeEnabled: false,
        tiltEnabled: false,
        showLabels: true,
        deferBottomEdgeGestures: true,
        foregroundColors: ['#111111', '#222222'],
        backgroundColors: ['#333333'],
        foregroundCycleSpeed: 2.5,
        backgroundCycleSpeed: 0.5
      })
    )

    const { screen, getApi } = await renderProbe()

    await waitFor(() => expect(screen.getByTestId('stroke').props.children).toBe('9'))
    expect(getApi().settings.pattern).toBe('rings')
    expect(getApi().settings.shakeEnabled).toBe(false)
    expect(getApi().settings.tiltEnabled).toBe(false)
    expect(getApi().settings.showLabels).toBe(true)
    expect(getApi().settings.deferBottomEdgeGestures).toBe(true)
    expect(getApi().settings.foregroundColors).toEqual(['#111111', '#222222'])
    expect(getApi().settings.backgroundColors).toEqual(['#333333'])
    expect(getApi().settings.foregroundCycleSpeed).toBe(2.5)
    expect(getApi().settings.backgroundCycleSpeed).toBe(0.5)
  })

  // Regression: the hydration check once enumerated pattern literals by hand instead of checking
  // against PATTERN_ORDER, so any pattern added after that list was written failed validation on
  // every hydration, silently reverted to the default, and then got re-persisted - permanently
  // overwriting a valid saved choice with 'spiral' the next time the app opened.
  it('round-trips every known pattern through hydration without reverting to the default', async () => {
    for (const pattern of PATTERN_ORDER) {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ pattern }))

      const { getApi } = await renderProbe()

      expect(getApi().settings.pattern).toBe(pattern)
    }
  })

  // General rather than a one-off: any pattern string not currently in PATTERN_ORDER - a typo,
  // garbage, or one retired after shipping - falls through to defaultSettings. Other settings (like
  // dashStyle) stay at their own defaults too, since a plain fallback has no way to know a retired
  // pattern implied something else - that would need its own dedicated code, written if it's ever
  // actually needed.
  it('falls back to the default pattern and settings for an unrecognized or missing value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ pattern: 'not-a-real-pattern' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.pattern).toBe('spiral')
    expect(getApi().settings.dashStyle).toBe('solid')
  })

  it('defaults gestureTarget to pattern and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.gestureTarget).toBe('pattern')

    await act(async () => {
      getApi().setGestureTarget('gravity')
    })

    await waitFor(() => expect(getApi().settings.gestureTarget).toBe('gravity'))
  })

  it.each(['mirror', 'gravity'] as const)('hydrates a persisted gestureTarget value (%s)', async (gestureTarget) => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ gestureTarget }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.gestureTarget).toBe(gestureTarget)
  })

  it('falls back to the default gestureTarget for an unrecognized value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ gestureTarget: 'not-a-real-target' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.gestureTarget).toBe('pattern')
  })

  it('persists gestureTarget across a reload', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setGestureTarget('mirror')
    })
    await waitFor(() => expect(getApi().settings.gestureTarget).toBe('mirror'))
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith('swirlio.settings.v1', expect.stringContaining('"gestureTarget":"mirror"')))
  })

  it('defaults dashStyle to solid and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.dashStyle).toBe('solid')

    await act(async () => {
      getApi().setDashStyle('dots')
    })

    await waitFor(() => expect(getApi().settings.dashStyle).toBe('dots'))
  })

  it('hydrates a persisted dashStyle value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ dashStyle: 'dashes' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.dashStyle).toBe('dashes')
  })

  it('falls back to the default for an unrecognized dashStyle value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ dashStyle: 'zigzag' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.dashStyle).toBe('solid')
  })

  // dashed was a boolean before dash styles existed - true meant the one dash style that existed
  // then, now named 'dots'. Only kicks in when the new dashStyle field isn't present at all.
  it('migrates a legacy boolean dashed value to the equivalent dashStyle', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ dashed: true }))
    const { getApi: getTrueApi } = await renderProbe()
    expect(getTrueApi().settings.dashStyle).toBe('dots')

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ dashed: false }))
    const { getApi: getFalseApi } = await renderProbe()
    expect(getFalseApi().settings.dashStyle).toBe('solid')
  })

  it('prefers a persisted dashStyle over a legacy dashed value when both are present', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ dashed: true, dashStyle: 'dashes' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.dashStyle).toBe('dashes')
  })

  it('defaults cropRadius to 1 (the full radius) and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.cropRadius).toBe(1)

    await act(async () => {
      getApi().setCropRadius(0.3)
    })

    await waitFor(() => expect(getApi().settings.cropRadius).toBe(0.3))
  })

  it('hydrates a persisted cropRadius value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ cropRadius: 0.25 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.cropRadius).toBe(0.25)
  })

  it('clamps cropRadius setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ cropRadius: 5 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.cropRadius).toBe(1)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setCropRadius(-1)
    })
    await waitFor(() => expect(getApi().settings.cropRadius).toBe(0.05))

    await act(async () => {
      getApi().setCropRadius(999)
    })
    await waitFor(() => expect(getApi().settings.cropRadius).toBe(1))
  })

  // cropRadius's old name, from when this was a soft gradient fade rather than a hard clip (see the
  // field's comment in useSwirlSettings.tsx) - a pure key rename, so a returning user's already-dialed
  // -in value should carry over exactly, not just fall back to the default.
  it('hydrates a persisted value under the old fadeRadius key', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fadeRadius: 0.4 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.cropRadius).toBe(0.4)
  })

  // Reverse migration for a since-reverted attempt to collapse fadeRadius (now cropRadius) into a
  // single fadeEnabled boolean (see the field's comment in useSwirlSettings.tsx) - only relevant for
  // anyone who happened to have that version open long enough to persist it.
  it('migrates a legacy fadeEnabled boolean back to the equivalent cropRadius value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fadeEnabled: true }))
    const { getApi: getOnApi } = await renderProbe()
    expect(getOnApi().settings.cropRadius).toBe(0.15)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fadeEnabled: false }))
    const { getApi: getOffApi } = await renderProbe()
    expect(getOffApi().settings.cropRadius).toBe(1)
  })

  it('prefers a persisted cropRadius over the old fadeRadius key or a legacy fadeEnabled boolean', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fadeEnabled: true, fadeRadius: 0.5, cropRadius: 0.6 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.cropRadius).toBe(0.6)
  })

  it('prefers the old fadeRadius key over a legacy fadeEnabled boolean when both are present', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fadeEnabled: true, fadeRadius: 0.5 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.cropRadius).toBe(0.5)
  })

  it('defaults holeRadius to 0 (no hole) and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.holeRadius).toBe(0)

    await act(async () => {
      getApi().setHoleRadius(0.4)
    })

    await waitFor(() => expect(getApi().settings.holeRadius).toBe(0.4))
  })

  it('hydrates a persisted holeRadius value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ holeRadius: 0.6 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.holeRadius).toBe(0.6)
  })

  it('clamps holeRadius setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ holeRadius: 5 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.holeRadius).toBe(1)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setHoleRadius(-1)
    })
    await waitFor(() => expect(getApi().settings.holeRadius).toBe(0))

    await act(async () => {
      getApi().setHoleRadius(999)
    })
    await waitFor(() => expect(getApi().settings.holeRadius).toBe(1))
  })

  it('defaults cropShaped and holeShaped to on, and lets each be changed independently', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.cropShaped).toBe(true)
    expect(getApi().settings.holeShaped).toBe(true)

    await act(async () => {
      getApi().setCropShaped(false)
    })
    await waitFor(() => expect(getApi().settings.cropShaped).toBe(false))
    expect(getApi().settings.holeShaped).toBe(true)

    await act(async () => {
      getApi().setHoleShaped(false)
    })
    await waitFor(() => expect(getApi().settings.holeShaped).toBe(false))
  })

  it('hydrates persisted cropShaped and holeShaped values', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ cropShaped: false, holeShaped: false }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.cropShaped).toBe(false)
    expect(getApi().settings.holeShaped).toBe(false)
  })

  it('defaults patternVisible to on, lets it be changed, and hydrates a persisted value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.patternVisible).toBe(true)

    await act(async () => {
      getApi().setPatternVisible(false)
    })
    await waitFor(() => expect(getApi().settings.patternVisible).toBe(false))

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ patternVisible: false }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.patternVisible).toBe(false)
  })

  it('defaults fixedSpacing to off, and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.fixedSpacing).toBe(false)

    await act(async () => {
      getApi().setFixedSpacing(true)
    })

    await waitFor(() => expect(getApi().settings.fixedSpacing).toBe(true))
  })

  it('hydrates a persisted fixedSpacing value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ fixedSpacing: true }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.fixedSpacing).toBe(true)
  })

  it('defaults mirrorLines to 0 (unmirrored), and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorLines).toBe(0)

    await act(async () => {
      getApi().setMirrorLines(3)
    })
    await waitFor(() => expect(getApi().settings.mirrorLines).toBe(3))
  })

  it('hydrates a persisted mirrorLines value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLines: 4 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorLines).toBe(4)
  })

  it('clamps mirrorLines setter and hydration values to their valid range, rounding to an integer', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLines: 99 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.mirrorLines).toBe(MAX_MIRROR_LINES)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setMirrorLines(-1)
    })
    await waitFor(() => expect(getApi().settings.mirrorLines).toBe(0))

    await act(async () => {
      getApi().setMirrorLines(2.6)
    })
    await waitFor(() => expect(getApi().settings.mirrorLines).toBe(3))
  })

  // mirrorLines replaces the old mirrorLeftRight/mirrorTopBottom booleans - a returning user's
  // single-axis choice becomes 1 line (today's single-axis mirror look), both axes becomes 2 (the
  // old both-axes-together look). mirrorClipped has no equivalent to migrate: every kaleidoscope
  // wedge is always clipped now, so that setting simply stops existing rather than mapping to anything.
  it('migrates legacy mirrorLeftRight/mirrorTopBottom booleans to the equivalent mirrorLines count', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLeftRight: true, mirrorTopBottom: false }))
    const { getApi: getSingleAxisApi } = await renderProbe()
    expect(getSingleAxisApi().settings.mirrorLines).toBe(1)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLeftRight: true, mirrorTopBottom: true }))
    const { getApi: getBothAxesApi } = await renderProbe()
    expect(getBothAxesApi().settings.mirrorLines).toBe(2)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLeftRight: false, mirrorTopBottom: false }))
    const { getApi: getNeitherApi } = await renderProbe()
    expect(getNeitherApi().settings.mirrorLines).toBe(0)
  })

  it('prefers a persisted mirrorLines over legacy mirror booleans when both are present', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLeftRight: true, mirrorTopBottom: true, mirrorLines: 5 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorLines).toBe(5)
  })

  it('defaults mirrorAlternateColors to off, and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorAlternateColors).toBe(false)

    await act(async () => {
      getApi().setMirrorAlternateColors(true)
    })

    await waitFor(() => expect(getApi().settings.mirrorAlternateColors).toBe(true))
  })

  it('hydrates a persisted mirrorAlternateColors value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorAlternateColors: true }))
    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorAlternateColors).toBe(true)
  })

  it('defaults mirrorGap to 0, and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorGap).toBe(0)

    await act(async () => {
      getApi().setMirrorGap(0.4)
    })

    await waitFor(() => expect(getApi().settings.mirrorGap).toBe(0.4))
  })

  it('clamps mirrorGap setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorGap: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.mirrorGap).toBe(0.9)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setMirrorGap(-999)
    })
    await waitFor(() => expect(getApi().settings.mirrorGap).toBe(0))

    await act(async () => {
      getApi().setMirrorGap(999)
    })
    await waitFor(() => expect(getApi().settings.mirrorGap).toBe(0.9))
  })

  // Off by default is the important part here, unlike most other toggles on this screen - this is
  // the one that triggers a real OS microphone permission prompt the first time it's turned on (see
  // useAudioReactive.ts), so it should never start on without the user deliberately reaching for it.
  it('defaults audioReactiveEnabled to off, and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.audioReactiveEnabled).toBe(false)

    await act(async () => {
      getApi().setAudioReactiveEnabled(true)
    })

    await waitFor(() => expect(getApi().settings.audioReactiveEnabled).toBe(true))
  })

  it('hydrates a persisted audioReactiveEnabled value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ audioReactiveEnabled: true }))
    const { getApi } = await renderProbe()

    expect(getApi().settings.audioReactiveEnabled).toBe(true)
  })

  it('defaults bounceFriction to 1 and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.bounceFriction).toBe(1)

    await act(async () => {
      getApi().setBounceFriction(2.5)
    })

    await waitFor(() => expect(getApi().settings.bounceFriction).toBe(2.5))
  })

  it('clamps bounceFriction setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ bounceFriction: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.bounceFriction).toBe(5)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setBounceFriction(-1)
    })
    await waitFor(() => expect(getApi().settings.bounceFriction).toBe(0))

    await act(async () => {
      getApi().setBounceFriction(999)
    })
    await waitFor(() => expect(getApi().settings.bounceFriction).toBe(5))
  })

  // A rate dial, the same shape as bounceFriction above, not a raw delay - see controlsAutoHideSpeed's
  // own comment in useSwirlSettings.tsx and controlsAutoHideDelayMs in swirlSettingsRanges.ts. Default
  // of 1 is chosen specifically to reproduce this app's original fixed 5-second idle-fade delay.
  it('defaults controlsAutoHideSpeed to 1 (reproducing the original fixed 5s idle-fade delay) and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.controlsAutoHideSpeed).toBe(1)
    expect(controlsAutoHideDelayMs(getApi().settings.controlsAutoHideSpeed)).toBe(5000)

    await act(async () => {
      getApi().setControlsAutoHideSpeed(2.5)
    })

    await waitFor(() => expect(getApi().settings.controlsAutoHideSpeed).toBe(2.5))
  })

  it('clamps controlsAutoHideSpeed setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ controlsAutoHideSpeed: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.controlsAutoHideSpeed).toBe(5)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setControlsAutoHideSpeed(-1)
    })
    await waitFor(() => expect(getApi().settings.controlsAutoHideSpeed).toBe(0))

    await act(async () => {
      getApi().setControlsAutoHideSpeed(999)
    })
    await waitFor(() => expect(getApi().settings.controlsAutoHideSpeed).toBe(5))
  })

  // 0 is the speed dial's own "off" extreme - controlsAutoHideDelayMs returns null rather than some
  // enormous finite number, which is what useControlsVisibility.ts's idle-fade effect actually checks to skip
  // scheduling the timer at all (see its own comment).
  it('controlsAutoHideDelayMs converts the speed dial to a delay, or null when off', () => {
    expect(controlsAutoHideDelayMs(0)).toBeNull()
    expect(controlsAutoHideDelayMs(1)).toBe(5000)
    expect(controlsAutoHideDelayMs(5)).toBe(1000)
  })

  it('defaults gravity to 0 (off, so whatever you drag or throw stays where it lands) and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.gravity).toBe(0)

    await act(async () => {
      getApi().setGravity(2.5)
    })

    await waitFor(() => expect(getApi().settings.gravity).toBe(2.5))
  })

  it('clamps gravity setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ gravity: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.gravity).toBe(5)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    // Negative gravity is a valid repeller value now, not clamped away - only values past
    // -MAX_GRAVITY get clamped.
    await act(async () => {
      getApi().setGravity(-1)
    })
    await waitFor(() => expect(getApi().settings.gravity).toBe(-1))

    await act(async () => {
      getApi().setGravity(-999)
    })
    await waitFor(() => expect(getApi().settings.gravity).toBe(-5))

    await act(async () => {
      getApi().setGravity(999)
    })
    await waitFor(() => expect(getApi().settings.gravity).toBe(5))
  })

  it('defaults followSpeed to 2 (a quicker glide than the original 1) and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.followSpeed).toBe(2)

    await act(async () => {
      getApi().setFollowSpeed(1.5)
    })

    await waitFor(() => expect(getApi().settings.followSpeed).toBe(1.5))
  })

  it('clamps followSpeed setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ followSpeed: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.followSpeed).toBe(3)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setFollowSpeed(-1)
    })
    await waitFor(() => expect(getApi().settings.followSpeed).toBe(0.25))

    await act(async () => {
      getApi().setFollowSpeed(999)
    })
    await waitFor(() => expect(getApi().settings.followSpeed).toBe(3))
  })

  it("defaults micSensitivity to 1 (unity gain, matching rmsToUnit's existing calibration) and lets it be changed", async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.micSensitivity).toBe(1)

    await act(async () => {
      getApi().setMicSensitivity(2.5)
    })

    await waitFor(() => expect(getApi().settings.micSensitivity).toBe(2.5))
  })

  it('clamps micSensitivity setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ micSensitivity: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.micSensitivity).toBe(4)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setMicSensitivity(-1)
    })
    await waitFor(() => expect(getApi().settings.micSensitivity).toBe(0.1))

    await act(async () => {
      getApi().setMicSensitivity(999)
    })
    await waitFor(() => expect(getApi().settings.micSensitivity).toBe(4))
  })

  it('defaults mirrorRotationSpeed to 0 and lets it be changed, including negative', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.mirrorRotationSpeed).toBe(0)

    await act(async () => {
      getApi().setMirrorRotationSpeed(-2.5)
    })

    await waitFor(() => expect(getApi().settings.mirrorRotationSpeed).toBe(-2.5))
  })

  it('clamps mirrorRotationSpeed setter and hydration values to their valid range', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorRotationSpeed: 999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.mirrorRotationSpeed).toBe(10)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setMirrorRotationSpeed(-999)
    })
    await waitFor(() => expect(getApi().settings.mirrorRotationSpeed).toBe(-10))

    await act(async () => {
      getApi().setMirrorRotationSpeed(999)
    })
    await waitFor(() => expect(getApi().settings.mirrorRotationSpeed).toBe(10))
  })

  it('hydrates persisted polygonSides and rotationSpeed values', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ polygonSides: 7, rotationSpeed: 2.5 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.polygonSides).toBe(7)
    expect(getApi().settings.rotationSpeed).toBe(2.5)
  })

  it('clamps an out-of-range persisted rotationSpeed and rounds polygonSides to the nearest valid integer', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ polygonSides: 3.6, rotationSpeed: 999 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.polygonSides).toBe(4)
    expect(getApi().settings.rotationSpeed).toBe(10)
  })

  it('lets rotationSpeed and the polygon side count be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setRotationSpeed(3)
      getApi().setPolygonSides(6)
    })

    await waitFor(() => {
      expect(getApi().settings.rotationSpeed).toBe(3)
      expect(getApi().settings.polygonSides).toBe(6)
    })
  })

  // rotationSpeed and zoomSpeed are bipolar - negative reverses, 0 stops - so both need to land
  // exactly on 0 and on negative values via the setter, not just clamp toward some positive floor.
  it('lets rotationSpeed and zoomSpeed go negative or land exactly on 0', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setRotationSpeed(-2)
      getApi().setZoomSpeed(-1.5)
    })

    await waitFor(() => {
      expect(getApi().settings.rotationSpeed).toBe(-2)
      expect(getApi().settings.zoomSpeed).toBe(-1.5)
    })

    await act(async () => {
      getApi().setRotationSpeed(0)
      getApi().setZoomSpeed(0)
    })

    await waitFor(() => {
      expect(getApi().settings.rotationSpeed).toBe(0)
      expect(getApi().settings.zoomSpeed).toBe(0)
    })
  })

  it('clamps rotationSpeed and polygonSides setter updates to their valid ranges', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setRotationSpeed(999)
      getApi().setPolygonSides(999)
    })

    await waitFor(() => {
      expect(getApi().settings.rotationSpeed).toBe(10)
      expect(getApi().settings.polygonSides).toBe(8)
    })

    await act(async () => {
      // rotationSpeed is bipolar (-10..10) - -4 is a valid value now, not something to clamp, so this
      // checks the actual floor at -999 instead.
      getApi().setRotationSpeed(-999)
      getApi().setPolygonSides(1)
    })

    await waitFor(() => {
      expect(getApi().settings.rotationSpeed).toBe(-10)
      expect(getApi().settings.polygonSides).toBe(3)
    })
  })

  // Older persisted settings stored a single solid/cycle-seed colour rather than a list - a
  // returning user's last choice should survive as a one-item list rather than resetting to the
  // default palette.
  it('migrates a pre-list settings blob, seeding a single colour per list', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ colorMode: 'solid', solidColor: '#abcdef', backgroundColor: '#fedcba' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.foregroundColors).toEqual(['#abcdef'])
    expect(getApi().settings.backgroundColors).toEqual(['#fedcba'])
  })

  it('migrates a pre-list cycle-mode blob from its seed colour, not a derived triadic set', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ colorMode: 'cycle', cycleSeedColor: '#123456', solidColor: '#ffffff', backgroundColor: '#000000' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.foregroundColors).toEqual(['#123456'])
  })

  // Older persisted settings shared one cycleSpeed between both lists - a returning user's rate
  // should seed both new independent knobs rather than resetting either to the default.
  it('migrates a pre-split cycleSpeed into both the foreground and background rates', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ cycleSpeed: 3.5 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.foregroundCycleSpeed).toBe(3.5)
    expect(getApi().settings.backgroundCycleSpeed).toBe(3.5)
  })

  it('prefers the new split cycle speeds over a legacy cycleSpeed when both are present', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ cycleSpeed: 3.5, foregroundCycleSpeed: 1.5 }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.foregroundCycleSpeed).toBe(1.5)
    // backgroundCycleSpeed has no new-shape value of its own here, so it still falls back to the
    // legacy shared rate rather than the default.
    expect(getApi().settings.backgroundCycleSpeed).toBe(3.5)
  })

  it('falls back to the default colours when a persisted list has nothing valid in it', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ foregroundColors: ['not-a-colour', 42, null], backgroundColors: [] }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.foregroundColors).toEqual(['#FFFFFF'])
    expect(getApi().settings.backgroundColors).toEqual(['#000000'])
  })

  it('clamps out-of-range zoom speed, stroke width, and per-list cycle speed updates', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setZoomSpeed(999)
      getApi().setStrokeWidth(-4)
      getApi().setForegroundCycleSpeed(999)
      getApi().setBackgroundCycleSpeed(-999)
    })

    await waitFor(() => {
      expect(getApi().settings.zoomSpeed).toBe(10)
      expect(getApi().settings.strokeWidth).toBe(1)
      expect(getApi().settings.foregroundCycleSpeed).toBe(5)
      expect(getApi().settings.backgroundCycleSpeed).toBe(-5)
    })
  })

  it('adjusts the foreground and background cycle speeds independently', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setForegroundCycleSpeed(4)
    })

    await waitFor(() => {
      expect(getApi().settings.foregroundCycleSpeed).toBe(4)
      expect(getApi().settings.backgroundCycleSpeed).toBe(1)
    })
  })

  it('refuses to set an empty colour list, since there would be nothing to draw', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setForegroundColors([])
    })

    expect(getApi().settings.foregroundColors).toEqual(['#FFFFFF'])
  })

  it('accepts any number of colours, two or more, in a list', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    const many = ['#111111', '#222222', '#333333', '#444444', '#555555']
    await act(async () => {
      getApi().setForegroundColors(many)
    })

    expect(getApi().settings.foregroundColors).toEqual(many)
  })

  it('persists settings changes after hydration', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setStrokeWidth(7)
    })

    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('swirlio.settings.v1', expect.stringContaining('"strokeWidth":7'))
    })
  })

  // The Settings group's "Reset All" button (see ControlGroupTopSheetContent) - a flat replacement
  // covering every field at once, not a loop over the individual setters, so it can't drift out of
  // sync with whichever fields those setters happen to guard (e.g. the empty-list refusal on colors).
  it('resetSettings restores every field to its default, overwriting both hand-made changes and hydrated values', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ strokeWidth: 20, pattern: 'rings', foregroundColors: ['#111111', '#222222'] }))
    const { getApi } = await renderProbe()

    expect(getApi().settings.strokeWidth).toBe(20)
    expect(getApi().settings.pattern).toBe('rings')

    await act(async () => {
      getApi().setZoomSpeed(4)
      getApi().setMirrorLines(3)
    })
    await waitFor(() => expect(getApi().settings.zoomSpeed).toBe(4))

    await act(async () => {
      getApi().resetSettings()
    })

    await waitFor(() => {
      expect(getApi().settings.strokeWidth).toBe(18.5)
      expect(getApi().settings.pattern).toBe('spiral')
      expect(getApi().settings.foregroundColors).toEqual(['#FFFFFF'])
      expect(getApi().settings.zoomSpeed).toBe(2)
      expect(getApi().settings.mirrorLines).toBe(0)
    })
  })

  // The one field resetSettings deliberately leaves alone - see its own comment in
  // useSwirlSettings.tsx. A live "is the mic actually feeding this right now" state, not a look/
  // tuning preference like everything else Reset all touches, so it shouldn't get silently cut off
  // out from under someone mid-session.
  it('resetSettings leaves audioReactiveEnabled exactly as it was, on or off', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setAudioReactiveEnabled(true)
    })
    await waitFor(() => expect(getApi().settings.audioReactiveEnabled).toBe(true))

    await act(async () => {
      getApi().resetSettings()
    })

    await waitFor(() => expect(getApi().settings.strokeWidth).toBe(18.5))
    expect(getApi().settings.audioReactiveEnabled).toBe(true)
  })

  // shakeEnabled/tiltEnabled are opt-outs, not look/tuning knobs - someone who's turned off shake-to-
  // randomize or tilt warp shouldn't have Reset all silently switch them back on, mirroring
  // audioReactiveEnabled's carve-out above. showLabels, controlsAutoHideSpeed, and triggerStackExpanded
  // are chrome-density/interface preferences, not look/tuning knobs either. followSpeed is interaction
  // feel (how touch input eases), not the art itself. See resetSettings's own comment in
  // useSwirlSettings.tsx.
  it('resetSettings leaves shakeEnabled, tiltEnabled, deferBottomEdgeGestures, showLabels, controlsAutoHideSpeed, followSpeed, and triggerStackExpanded exactly as they were', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setShakeEnabled(false)
      getApi().setDeferBottomEdgeGestures(true)
      getApi().setTiltEnabled(false)
      getApi().setShowLabels(true)
      getApi().setControlsAutoHideSpeed(4)
      getApi().setFollowSpeed(2)
      getApi().setTriggerStackExpanded(false)
    })
    await waitFor(() => expect(getApi().settings.shakeEnabled).toBe(false))

    await act(async () => {
      getApi().resetSettings()
    })

    await waitFor(() => expect(getApi().settings.strokeWidth).toBe(18.5))
    expect(getApi().settings.shakeEnabled).toBe(false)
    expect(getApi().settings.tiltEnabled).toBe(false)
    expect(getApi().settings.deferBottomEdgeGestures).toBe(true)
    expect(getApi().settings.showLabels).toBe(true)
    expect(getApi().settings.controlsAutoHideSpeed).toBe(4)
    expect(getApi().settings.followSpeed).toBe(2)
    expect(getApi().settings.triggerStackExpanded).toBe(false)
  })

  // Edge Guard (see EdgeGuardBridge) is an iOS opt-in, off until the player turns it on, same as
  // the fleet games' settings.deferBottomEdgeGestures.
  it('toggles deferBottomEdgeGestures and ignores a non-boolean persisted value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ deferBottomEdgeGestures: 'yes' }))
    const { getApi } = await renderProbe()

    expect(getApi().settings.deferBottomEdgeGestures).toBe(false)

    await act(async () => {
      getApi().setDeferBottomEdgeGestures(true)
    })
    await waitFor(() => expect(getApi().settings.deferBottomEdgeGestures).toBe(true))

    await act(async () => {
      getApi().setDeferBottomEdgeGestures(false)
    })
    await waitFor(() => expect(getApi().settings.deferBottomEdgeGestures).toBe(false))
  })

  // gestureTarget is a tool mode (which point a drag targets), not a look/tuning knob either - same
  // carve-out as shakeEnabled/tiltEnabled/showLabels above. See resetSettings's own comment in
  // useSwirlSettings.tsx.
  it('resetSettings leaves gestureTarget exactly as it was', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setGestureTarget('gravity')
    })
    await waitFor(() => expect(getApi().settings.gestureTarget).toBe('gravity'))

    await act(async () => {
      getApi().resetSettings()
    })

    await waitFor(() => expect(getApi().settings.strokeWidth).toBe(18.5))
    expect(getApi().settings.gestureTarget).toBe('gravity')
  })

  it('defaults particleCount to 0, the same off signal mirrorLines uses, and lets it be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.particleCount).toBe(0)

    await act(async () => {
      getApi().setParticleCount(40)
    })

    await waitFor(() => expect(getApi().settings.particleCount).toBe(40))
  })

  it('hydrates a persisted particleCount value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleCount: 40 }))
    const { getApi } = await renderProbe()

    expect(getApi().settings.particleCount).toBe(40)
  })

  it('defaults particleSize, particleShapes, and particleColors, and lets each be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.particleSize).toBe(6)
    expect(getApi().settings.particleShapes).toEqual(['circle'])
    expect(getApi().settings.particleColors).toEqual(['#FFFFFF'])

    await act(async () => {
      getApi().setParticleCount(80)
      getApi().setParticleSize(12)
      getApi().setParticleShapes(['star'])
      getApi().setParticleColors(['#111111', '#222222'])
    })

    await waitFor(() => {
      expect(getApi().settings.particleCount).toBe(80)
      expect(getApi().settings.particleSize).toBe(12)
      expect(getApi().settings.particleShapes).toEqual(['star'])
      expect(getApi().settings.particleColors).toEqual(['#111111', '#222222'])
    })
  })

  it('defaults particleBorderColors to just black and particleBorderWidth to 1, and lets each be changed', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    expect(getApi().settings.particleBorderColors).toEqual(['#000000'])
    expect(getApi().settings.particleBorderWidth).toBe(1)

    await act(async () => {
      getApi().setParticleBorderColors(['#123456'])
      getApi().setParticleBorderWidth(3)
    })

    await waitFor(() => {
      expect(getApi().settings.particleBorderColors).toEqual(['#123456'])
      expect(getApi().settings.particleBorderWidth).toBe(3)
    })
  })

  it('clamps particleBorderWidth setter and hydration values to its valid range, and refuses an empty particleBorderColors list', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleBorderWidth: 9999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.particleBorderWidth).toBe(5)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setParticleBorderWidth(-999)
    })
    await waitFor(() => expect(getApi().settings.particleBorderWidth).toBe(0))

    await act(async () => {
      getApi().setParticleBorderColors([])
    })
    // An empty list is refused outright, same as setParticleColors' own guard - there'd be nothing
    // left for a border to be drawn as. Still the black default, since nothing else changed it.
    expect(getApi().settings.particleBorderColors).toEqual(['#000000'])
  })

  it('clamps particleCount and particleSize setter and hydration values to their valid ranges', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleCount: 9999, particleSize: 9999 }))
    const { getApi: getHydratedApi } = await renderProbe()
    expect(getHydratedApi().settings.particleCount).toBe(150)
    expect(getHydratedApi().settings.particleSize).toBe(20)

    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setParticleCount(-999)
      getApi().setParticleSize(-999)
    })
    await waitFor(() => {
      expect(getApi().settings.particleCount).toBe(0)
      expect(getApi().settings.particleSize).toBe(2)
    })
  })

  it('refuses to set an empty particleColors list, since there would be nothing to draw', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setParticleColors([])
    })

    expect(getApi().settings.particleColors).toEqual(['#FFFFFF'])
  })

  it('falls back to the default particleColors when a persisted list has nothing valid in it', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleColors: ['not-a-colour', 42, null] }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.particleColors).toEqual(['#FFFFFF'])
  })

  it('round-trips every known particle shape through hydration without reverting to the default', async () => {
    for (const shape of ['circle', 'heart', 'star', 'polygon', 'flower'] as const) {
      // Persisted as the legacy singular field - sanity-checks swirlSettingsMigration's own
      // legacyParticleShape fallback still lifts an old single value into the new list shape.
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleShape: shape }))

      const { getApi } = await renderProbe()

      expect(getApi().settings.particleShapes).toEqual([shape])
    }
  })

  it('falls back to the default particleShapes for an unrecognized value', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ particleShape: 'not-a-real-shape' }))

    const { getApi } = await renderProbe()

    expect(getApi().settings.particleShapes).toEqual(['circle'])
  })

  // Same look/tuning carve-out reasoning as every other field resetSettings touches - particles are a
  // new visual layer, not device-capability/interface/interaction-feel state, so Reset all resets
  // every one of these four fields to its default, unlike gestureTarget/shakeEnabled/etc. above.
  // particleCount's own default (0) is what turns beads back off - see swirlSettingsRanges.ts's own
  // MIN_PARTICLE_COUNT comment.
  it('resetSettings restores every particle field to its default', async () => {
    ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
    const { getApi } = await renderProbe()

    await act(async () => {
      getApi().setParticleCount(80)
      getApi().setParticleSize(12)
      getApi().setParticleShapes(['flower'])
      getApi().setParticleColors(['#111111'])
    })
    await waitFor(() => expect(getApi().settings.particleCount).toBe(80))

    await act(async () => {
      getApi().resetSettings()
    })

    await waitFor(() => {
      expect(getApi().settings.particleCount).toBe(0)
      expect(getApi().settings.particleSize).toBe(6)
      expect(getApi().settings.particleShapes).toEqual(['circle'])
      expect(getApi().settings.particleColors).toEqual(['#FFFFFF'])
    })
  })
  // Particles and Gravity are on whenever their value isn't 0. Their switches move the value between 0
  // and a remembered amount (lastParticleCount/lastGravity), which every nonzero set records, so a
  // twist or slider that passes through 0 keeps the last real amount. Mirror's switch is its own flag
  // (mirrorEnabled), so it can be on at 0 lines.
  describe('layer switches', () => {
    it('starts every remembered amount at its starter value', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      expect(getApi().settings.lastParticleCount).toBe(40)
      expect(getApi().settings.lastGravity).toBe(1)
    })

    it('starts Mirror on at 0 lines on a fresh install', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      expect(getApi().settings.mirrorEnabled).toBe(true)
      expect(getApi().settings.mirrorLines).toBe(0)
    })

    it('switches Mirror off and on without touching its line count', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      await act(async () => {
        getApi().setMirrorLines(4)
      })
      await act(async () => {
        getApi().setMirrorEnabled(false)
      })
      expect(getApi().settings.mirrorEnabled).toBe(false)
      expect(getApi().settings.mirrorLines).toBe(4)

      await act(async () => {
        getApi().setMirrorEnabled(true)
      })
      expect(getApi().settings.mirrorEnabled).toBe(true)
      expect(getApi().settings.mirrorLines).toBe(4)
    })

    it('keeps Mirror on when the line count passes through 0', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      for (const lines of [5, 2, 0]) {
        await act(async () => {
          getApi().setMirrorLines(lines)
        })
      }
      expect(getApi().settings.mirrorLines).toBe(0)
      expect(getApi().settings.mirrorEnabled).toBe(true)
    })

    // The slider and the twist both go through setMirrorLines.
    it('switches Mirror on when its line count changes', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      await act(async () => {
        getApi().setMirrorEnabled(false)
      })
      await act(async () => {
        getApi().setMirrorLines(3)
      })
      expect(getApi().settings.mirrorEnabled).toBe(true)
      expect(getApi().settings.mirrorLines).toBe(3)
    })

    it('turns beads on at the starter count on a fresh install', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      expect(getApi().settings.particleCount).toBe(0)
      await act(async () => {
        getApi().setParticlesEnabled(true)
      })
      expect(getApi().settings.particleCount).toBe(40)
    })

    it('remembers a repelling gravity across off and on', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      await act(async () => {
        getApi().setGravity(-2)
      })
      await act(async () => {
        getApi().setGravityEnabled(false)
      })
      expect(getApi().settings.gravity).toBe(0)
      expect(getApi().settings.lastGravity).toBe(-2)

      await act(async () => {
        getApi().setGravityEnabled(true)
      })
      expect(getApi().settings.gravity).toBe(-2)
    })

    it('never moves a switch from the KeepingSwitch setters randomize, group Reset and undo use', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      // Off: Beads and Gravity only change their remembered amount; Mirror keeps the new count for
      // later and stays off.
      await act(async () => {
        getApi().setMirrorEnabled(false)
      })
      await act(async () => {
        getApi().setMirrorLinesKeepingSwitch(5)
        getApi().setParticleCountKeepingSwitch(90)
        getApi().setGravityKeepingSwitch(-3)
      })
      expect(getApi().settings.mirrorEnabled).toBe(false)
      expect(getApi().settings.mirrorLines).toBe(5)
      expect(getApi().settings.particleCount).toBe(0)
      expect(getApi().settings.lastParticleCount).toBe(90)
      expect(getApi().settings.gravity).toBe(0)
      expect(getApi().settings.lastGravity).toBe(-3)

      // On: the live value changes and stays on. Beads and Gravity never land on 0 (their off
      // position); Mirror can, and stays on.
      await act(async () => {
        getApi().setMirrorEnabled(true)
        getApi().setParticlesEnabled(true)
      })
      await act(async () => {
        getApi().setMirrorLinesKeepingSwitch(0)
        getApi().setParticleCountKeepingSwitch(12)
        getApi().setGravityKeepingSwitch(0)
      })
      expect(getApi().settings.mirrorLines).toBe(0)
      expect(getApi().settings.mirrorEnabled).toBe(true)
      expect(getApi().settings.particleCount).toBe(12)
      expect(getApi().settings.gravity).toBe(0)
      expect(getApi().settings.lastGravity).toBe(-3)
    })

    it('Reset All leaves Pattern on and Mirror on at 0 lines, and restores the starter amounts', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(null)
      const { getApi } = await renderProbe()

      await act(async () => {
        getApi().setMirrorLines(5)
        getApi().setParticleCount(80)
        getApi().setGravity(2)
        getApi().setPatternVisible(false)
      })
      await act(async () => {
        getApi().setMirrorEnabled(false)
      })
      await act(async () => {
        getApi().resetSettings()
      })

      expect(getApi().settings.patternVisible).toBe(true)
      expect(getApi().settings.mirrorEnabled).toBe(true)
      expect(getApi().settings.mirrorLines).toBe(0)
      expect(getApi().settings.particleCount).toBe(0)
      expect(getApi().settings.gravity).toBe(0)
      expect(getApi().settings.lastParticleCount).toBe(40)
      expect(getApi().settings.lastGravity).toBe(1)
    })

    it('hydrates remembered amounts, keeping the starter for 0 and clamping the rest', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ lastParticleCount: 999, lastGravity: -9 }))
      const { getApi } = await renderProbe()
      expect(getApi().settings.lastParticleCount).toBe(150)
      expect(getApi().settings.lastGravity).toBe(-5)

      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ lastGravity: 0, lastParticleCount: 0 }))
      const { getApi: getSecondApi } = await renderProbe()
      expect(getSecondApi().settings.lastGravity).toBe(1)
      expect(getSecondApi().settings.lastParticleCount).toBe(40)
    })

    it('hydrates the Mirror switch, and loads one saved before it existed as on, whatever the line count', async () => {
      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorEnabled: false, mirrorLines: 4 }))
      const { getApi } = await renderProbe()
      expect(getApi().settings.mirrorEnabled).toBe(false)
      expect(getApi().settings.mirrorLines).toBe(4)

      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorLines: 0, lastMirrorLines: 3 }))
      const { getApi: getSecondApi } = await renderProbe()
      expect(getSecondApi().settings.mirrorEnabled).toBe(true)
      expect(getSecondApi().settings.mirrorLines).toBe(0)

      ;(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify({ mirrorEnabled: 'yes' }))
      const { getApi: getThirdApi } = await renderProbe()
      expect(getThirdApi().settings.mirrorEnabled).toBe(true)
    })
  })
})
