// Kin voice: client and project names for the dictation dictionary, read from the names of the
// notes in the folders the person picked. Only file names are read, never what is in the notes.
import { readdir } from 'node:fs/promises'
import {
  dictationTermsFor,
  type DictationTerm
} from '../../../shared/speech/dictation/dictation-dictionary'
import { createWordFilterLookup } from '../../../shared/speech/dictation/dictation-word-filter'
import { kinVoiceNames } from '../../../shared/kin/kin-voice-names'

let names: DictationTerm[] = []

async function noteTitles(folder: string): Promise<string[]> {
  try {
    const entries = await readdir(folder, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isFile() && /\.(?:md|txt)$/i.test(entry.name))
      .map((entry) => entry.name.replace(/\.[^.]+$/, ''))
  } catch (error) {
    console.warn('[kin-voice] could not read a names folder:', (error as Error).message)
    return []
  }
}

/** Reads the folders again. */
export async function refreshKinVoiceNames(folders: readonly string[]): Promise<string[]> {
  if (folders.length === 0) {
    names = []
    return []
  }
  const { COMMON_ENGLISH_WORDS } =
    await import('../../../shared/speech/dictation/dictation-english-words')
  const titles = (await Promise.all(folders.map(noteTitles))).flat()
  names = kinVoiceNames(titles, createWordFilterLookup(COMMON_ENGLISH_WORDS))
  return names.map((name) => name.term)
}

/** The person's own dictionary first, so it wins over a note's name. */
export function kinDictationTermsFor(
  ...args: Parameters<typeof dictationTermsFor>
): ReturnType<typeof dictationTermsFor> {
  const terms = dictationTermsFor(...args)
  return names.length > 0 ? [...terms, ...names] : terms
}
