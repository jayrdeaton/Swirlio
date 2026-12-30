import { Pressable } from '@rific/feedback-press'
import { act, fireEvent, render } from '@testing-library/react-native'
import { createAudioPlayer } from 'expo-audio'
import { Text } from 'react-native'

import { FeedbackBridge } from '@/components/FeedbackBridge'
import { useRelaySound, useShutterSound, useTypewriterSound } from '@/hooks/useMechanicalSounds'
import { useSwirlSettings } from '@/hooks/useSwirlSettings'

// The real pools, in place of jest.setup.cjs's inert stub, on expo-audio's mocked players.
jest.mock('@rific/feedback-press/audio', () => jest.requireActual('@rific/feedback-press/audio'))
jest.mock('@/hooks/useSwirlSettings', () => ({ useSwirlSettings: jest.fn() }))

const mockCreateAudioPlayer = jest.mocked(createAudioPlayer)
const mockUseSwirlSettings = useSwirlSettings as jest.Mock

const mockSound = (soundEnabled: boolean) => mockUseSwirlSettings.mockReturnValue({ settings: { hapticsEnabled: false, soundEnabled } })

// The canvas's own sounds, which play outside the button pipeline (a plain Text's press), and a button.
function Canvas() {
  const playTypewriter = useTypewriterSound()
  const playShutter = useShutterSound()
  const playRelay = useRelaySound()
  const playAll = () => {
    playTypewriter()
    playShutter()
    playRelay()
  }
  return (
    <>
      <Text testID='canvas' onPress={playAll} />
      <Pressable testID='button' onPress={() => {}} onLongPress={() => {}} />
    </>
  )
}

const ui = () => (
  <FeedbackBridge>
    <Canvas />
  </FeedbackBridge>
)

// Players are made and played a chain of zero-delay tasks later.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)))

const plays = () => mockCreateAudioPlayer.mock.results.reduce((sum, { value }) => sum + jest.mocked(value.play).mock.calls.length, 0)

const playCanvas = async (screen: Awaited<ReturnType<typeof render>>) => {
  await fireEvent.press(screen.getByTestId('canvas'))
  await settle()
}

const pressAndHold = async (screen: Awaited<ReturnType<typeof render>>) => {
  await fireEvent(screen.getByTestId('button'), 'pressIn')
  await fireEvent(screen.getByTestId('button'), 'longPress')
  await settle()
}

describe('FeedbackBridge sounds', () => {
  beforeEach(() => {
    mockCreateAudioPlayer.mockClear()
  })

  it('plays the canvas and button sounds while Sound is on', async () => {
    mockSound(true)
    const screen = await render(ui())
    await settle()
    expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(5)

    await playCanvas(screen)
    expect(plays()).toBe(3)

    await pressAndHold(screen)
    expect(plays()).toBe(5)
  })

  it('makes no players and plays nothing while Sound is off', async () => {
    mockSound(false)
    const screen = await render(ui())
    await settle()

    await playCanvas(screen)
    await pressAndHold(screen)
    expect(mockCreateAudioPlayer).not.toHaveBeenCalled()
  })

  it('follows the setting both ways without remounting', async () => {
    mockSound(false)
    const screen = await render(ui())
    await settle()

    mockSound(true)
    await screen.rerender(ui())
    await settle()
    await playCanvas(screen)
    await pressAndHold(screen)
    expect(plays()).toBe(5)

    mockSound(false)
    await screen.rerender(ui())
    await settle()
    await playCanvas(screen)
    await pressAndHold(screen)
    expect(plays()).toBe(5)
  })
})
