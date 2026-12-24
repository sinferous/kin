import { describe, expect, it } from 'vitest'
import { fixKinVoiceNames, kinVoiceNames } from './kin-voice-names'

const common = new Set(['hotel', 'summer', 'launch', 'self', 'event', 'film', 'dr'])
const names = (titles: string[]): string[] =>
  kinVoiceNames(titles, (word) => common.has(word)).map((entry) => entry.term)

describe('kinVoiceNames', () => {
  it('keeps the special words and drops ordinary ones', () => {
    expect(names(['Hotel Zorvanta', 'Summer launch', 'Self'])).toEqual(['Zorvanta'])
  })
  it('keeps a short full name as one term too', () => {
    expect(names(['Tavik Morande'])).toEqual(['Tavik Morande', 'Tavik', 'Morande'])
  })
  it('does not keep a long title as one term', () => {
    expect(names(['Quellar Bimsy event film'])).toEqual(['Quellar', 'Bimsy'])
  })
  it('keeps capitals inside a word, skips lowercase and repeats', () => {
    expect(names(['BrightNub redo', 'BrightNub'])).toEqual(['BrightNub'])
  })
})

describe('fixKinVoiceNames', () => {
  const fix = (text: string): string =>
    fixKinVoiceNames(text, ['Bhavonti', 'Tresna', 'Nyvo', 'Zed'], (word) =>
      ['the', 'film', 'navy', 'trace'].includes(word)
    )

  it.each([
    ['The Bavonti film.', 'The Bhavonti film.'],
    ['Phavondi', 'Bhavonti'],
    ["Threshna's film", "Tresna's film"],
    ['nivo, the film', 'Nyvo, the film'],
    ['Bhavonti', 'Bhavonti'],
    // One consonant was not heard.
    ['Bavoni and Bhavoti', 'Bavoni and Bhavonti']
  ])('writes %j as %j', (heard, right) => expect(fix(heard)).toBe(right))

  it('leaves ordinary words, short words and far words', () => {
    expect(fix('the navy zed trace film')).toBe('the navy zed trace film')
  })
  it('leaves a word that sounds like two names', () => {
    expect(fixKinVoiceNames('Marro', ['Mairo', 'Maro'], () => false)).toBe('Marro')
  })
})
