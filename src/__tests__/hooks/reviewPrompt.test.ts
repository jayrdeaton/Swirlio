import { act, renderHook } from '@testing-library/react-native'
import { AppState } from 'react-native'

import { reviewPrompt, usePlayedGoodMoment } from '@/hooks/reviewPrompt'

const goodMoment = jest.mocked(reviewPrompt.goodMoment)

let changeAppState: (state: 'active' | 'background') => void = () => undefined

const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms))

beforeEach(() => {
  goodMoment.mockClear()
  jest.useFakeTimers()
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    changeAppState = listener as typeof changeAppState
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>
  })
})
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

const play = () => renderHook(({ visible }: { visible: boolean }) => usePlayedGoodMoment(visible), { initialProps: { visible: true } })

it('counts a minute with the controls hidden, as they come back', async () => {
  const { rerender } = await play()
  await rerender({ visible: false })
  await wait(61_000)
  expect(goodMoment).not.toHaveBeenCalled()
  await rerender({ visible: true })
  await wait(5000)
  expect(goodMoment).toHaveBeenCalledTimes(1)
})

it('counts nothing for a short stretch, or for the controls first showing', async () => {
  const { rerender } = await play()
  await wait(90_000)
  await rerender({ visible: false })
  await wait(20_000)
  await rerender({ visible: true })
  await wait(5000)
  expect(goodMoment).not.toHaveBeenCalled()
})

it('drops it when the controls hide again at once', async () => {
  const { rerender } = await play()
  await rerender({ visible: false })
  await wait(61_000)
  await rerender({ visible: true })
  await wait(500)
  await rerender({ visible: false })
  await wait(5000)
  expect(goodMoment).not.toHaveBeenCalled()
})

it("doesn't count time in the background", async () => {
  const { rerender } = await play()
  await rerender({ visible: false })
  await wait(10_000)
  await act(async () => changeAppState('background'))
  await wait(3_600_000)
  await act(async () => changeAppState('active'))
  await wait(10_000)
  await rerender({ visible: true })
  await wait(5000)
  expect(goodMoment).not.toHaveBeenCalled()
})
