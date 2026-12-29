import { act, renderHook } from '@testing-library/react-native'
import * as reanimatedModule from 'react-native-reanimated'

import { useSwirlRotation } from '@/hooks/useSwirlRotation'

type MockSpring = { callback?: (finished: boolean) => void; isSpring: true; target: number }

// The shared Reanimated mock lands a spring the moment it's set and never calls its callback, so it can't
// show one being cut off partway. Here a SharedValue follows Reanimated's own setter (valueSetter.ts):
// setting anything while a spring runs cancels it and calls its callback with false, and a spring calls
// back with true only once it lands, which is when a test says so (land()).
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react')
  const mock = jest.requireActual('../../__mocks__/react-native-reanimated')
  const isSpring = (value: unknown): value is MockSpring => !!(value as MockSpring | null)?.isSpring
  const createSharedValue = (initial: unknown) => {
    let current = initial
    let spring: MockSpring | null = null
    return {
      get value() {
        return current
      },
      set value(next: unknown) {
        const cancelled = spring
        spring = null
        cancelled?.callback?.(false)
        if (isSpring(next)) spring = next
        else current = next
      },
      isSpringing: () => spring !== null,
      land: () => {
        const landed = spring
        if (!landed) return
        spring = null
        current = landed.target
        landed.callback?.(true)
      }
    }
  }
  return {
    ...mock,
    cancelAnimation: (sharedValue: { value: unknown }) => {
      const { value } = sharedValue
      sharedValue.value = value
    },
    useSharedValue: (initial: unknown) => {
      const ref = useRef(null)
      if (ref.current === null) ref.current = createSharedValue(initial)
      return ref.current
    },
    withSpring: (target: number, _config: unknown, callback?: (finished: boolean) => void) => ({ callback, isSpring: true, target })
  }
})

const mockSetRotationSpeed = jest.fn()
jest.mock('@/hooks/useSwirlSettings', () => ({
  // 4 sides snap every 22.5 degrees
  useSwirlSettings: () => ({ setMirrorRotationSpeed: jest.fn(), setRotationSpeed: mockSetRotationSpeed, settings: { polygonSides: 4 } })
}))

type SpringValue = { isSpringing: () => boolean; land: () => void; value: number }

const { __frameCallbackTestUtils: frameCallbacks } = reanimatedModule as unknown as {
  __frameCallbackTestUtils: { getFrameCallbacks: () => { callback: (frame: { timeSincePreviousFrame: number }) => void }[]; reset: () => void }
}

// The pattern's own clock is the first one the hook registers
const step = (ms: number) => frameCallbacks.getFrameCallbacks()[0].callback({ timeSincePreviousFrame: ms })

const noop = () => {}

async function renderRotation(speed: number) {
  const { rerender, result } = await renderHook(({ speed }: { speed: number }) => useSwirlRotation({ drawnMirrorLines: 0, effectiveMirrorRotationSpeed: 0, effectiveRotationSpeed: speed, selection: noop, setFrozen: noop }), { initialProps: { speed } })
  const rotation = result.current.baseRotation as unknown as SpringValue
  return { result, rotation, setSpeed: (next: number) => act(async () => rerender({ speed: next })) }
}

describe('useSwirlRotation', () => {
  beforeEach(() => {
    frameCallbacks.reset()
    mockSetRotationSpeed.mockClear()
  })

  // Speed 1 is a lap every 12 seconds, so 700ms is 21 degrees: 1.5 short of the 22.5 snap angle.
  it('lands on the snap angle when a slow release stops a spin, and turns again afterwards', async () => {
    const { result, rotation, setSpeed } = await renderRotation(1)
    step(700)
    expect(rotation.value).toBeCloseTo(21, 5)

    await act(async () => result.current.applyPatternRotationRelease(0))
    expect(mockSetRotationSpeed).toHaveBeenCalledWith(0)
    // What that setter does next: the speed reaches the hook as 0 while the spring is still on its way
    await setSpeed(0)
    expect(rotation.isSpringing()).toBe(true)

    rotation.land()
    expect(rotation.value).toBeCloseTo(22.5, 5)

    await setSpeed(1)
    step(1000)
    expect(rotation.value).toBeCloseTo(52.5, 5)
  })

  it('lands on the snap angle when a two-finger hold stops a spin, and turns again afterwards', async () => {
    const { result, rotation, setSpeed } = await renderRotation(1)
    step(700)

    await act(async () => result.current.trySnapPatternRotation())
    await setSpeed(0)
    rotation.land()
    expect(rotation.value).toBeCloseTo(22.5, 5)

    await setSpeed(-1)
    step(1000)
    expect(rotation.value).toBeCloseTo(-7.5, 5)
  })

  // Audio Reactive's speed comes and goes with the treble, so it can leave 0 and be back at it within one reset
  it('turns again after the speed rises and falls back to 0 during a reset', async () => {
    const { result, rotation, setSpeed } = await renderRotation(1)
    step(700)
    await setSpeed(0)

    await act(async () => result.current.resetRotation())
    await setSpeed(5)
    await setSpeed(0)
    rotation.land()
    expect(rotation.value).toBe(0)

    await setSpeed(1)
    step(1000)
    expect(rotation.value).toBeCloseTo(30, 5)
  })

  // A drag pauses the clock for itself and then writes the angle, which cuts the snap off. The cut-off
  // spring mustn't lift that pause, or the old spin would run underneath the finger.
  it("leaves the clock paused when a drag cuts a snap off, until the drag's own release", async () => {
    const { result, rotation } = await renderRotation(1)
    step(700)
    await act(async () => result.current.trySnapPatternRotation())

    result.current.baseRotationPaused.value = true
    rotation.value += 10
    expect(rotation.isSpringing()).toBe(false)
    step(1000)
    expect(rotation.value).toBeCloseTo(31, 5)

    // 60 degrees a second is speed 2
    await act(async () => result.current.applyPatternRotationRelease(60))
    step(1000)
    expect(rotation.value).toBeCloseTo(91, 5)
  })
})
