// Kin voice: turns note names ("Hotel Example.md") into the names the dictionary should spell right.
import { levenshtein } from '../text/edit-distance'
import type { DictationTerm } from '../speech/dictation/dictation-dictionary'

const WORD = /[\p{L}\p{N}]+/gu
const MAX_NAMES = 200
/** At most this many words is a name ("Jane Doe"); longer titles are descriptions. */
const MAX_NAME_WORDS = 2

/**
 * One term for each word that is not ordinary English, and one for a short title made only of such words.
 * `isCommon` gets lowercase words.
 */
export function kinVoiceNames(
  titles: readonly string[],
  isCommon: (word: string) => boolean
): DictationTerm[] {
  const names = new Set<string>()
  for (const title of titles) {
    const words = title.match(WORD) ?? []
    // A name starts with a capital or has one inside; "campaign" in a title is just a word.
    const special = words.filter(
      (word) => word.length > 2 && /\p{Lu}/u.test(word) && !isCommon(word.toLowerCase())
    )
    if (words.length > 1 && words.length <= MAX_NAME_WORDS && special.length === words.length) {
      names.add(words.join(' '))
    }
    for (const word of special) {
      names.add(word)
    }
  }
  return [...names].slice(0, MAX_NAMES).map((term) => ({ term }))
}

/**
 * How a name sounds to the recognizer, which writes one Indian or invented name in many ways:
 * "bh" as "b" or "ph", "th" as "t", "d" for "t", and any vowel for another.
 */
function nameSound(word: string): string {
  return word
    .toLowerCase()
    .replace(/([bcdgjklmnprstvw])h/g, '$1')
    .replace(/[pf]/g, 'b')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/[cq]/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/d/g, 't')
    .replace(/[aeiouy]+/g, 'a')
    .replace(/(.)\1+/g, '$1')
}

const MIN_FIX_LENGTH = 4
const MIN_NEAR_LENGTH = 6

/**
 * Writes a heard word that sounds like one of `names` as that name. An ordinary English word
 * stays; so does a word that sounds like two names.
 */
export function fixKinVoiceNames(
  text: string,
  names: readonly string[],
  isCommon: (word: string) => boolean
): string {
  const single = names.filter((name) => name.length >= MIN_FIX_LENGTH && !/\s/.test(name))
  const exact = new Set(names.map((name) => name.toLowerCase()))
  const bySound = new Map<string, string | null>()
  for (const name of single) {
    const sound = nameSound(name)
    bySound.set(sound, bySound.has(sound) ? null : name)
  }
  return text.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase()
    if (word.length < MIN_FIX_LENGTH || exact.has(lower) || isCommon(lower)) {
      return word
    }
    const name = bySound.get(nameSound(word))
    if (name && levenshtein(lower, name.toLowerCase()) <= Math.ceil(name.length / 3)) {
      return name
    }
    // One wrong letter in a long word that is not English: a sound that was not heard.
    const near =
      word.length >= MIN_NEAR_LENGTH
        ? single.filter(
            (n) => n.length >= MIN_NEAR_LENGTH && levenshtein(lower, n.toLowerCase()) === 1
          )
        : []
    return near.length === 1 ? near[0] : word
  })
}
