import { describe, expect, it } from 'vitest'
import { isHeldVoiceText } from './kin-voice-hold'

describe('isHeldVoiceText', () => {
  it.each([
    'go',
    'Go.',
    ' GO! ',
    'Go ahead.',
    'Approved',
    'OK-2J9D',
    'ok-szzr.',
    'OK 2J9D',
    'Okay, SZZR.',
    'okay k q y nine',
    'OK dash E K Y 3',
    'The code is OK-VS7D'
  ])('holds %j', (text) => expect(isHeldVoiceText(text)).toBe(true))

  it.each([
    'Go to the next slide',
    'Make the logo bigger',
    'Okay, make it blue',
    'okay next',
    'OK sure, use the second one',
    'It was approved by the client',
    'ok so we go to it'
  ])('sends %j', (text) => expect(isHeldVoiceText(text)).toBe(false))
})
