// Kin night queue by voice: a message that starts with "Tonight" is a task for the night, not a
// message for the chat.

// Not "Tonight's": that is a sentence about this evening.
const START = /^\s*tonight(?![\p{L}\p{N}'’])[\s,.:;!–—-]*/iu

/** The task after "Tonight", '' when nothing follows; null when the words are for the chat. */
export function kinNightVoiceTask(words: string): string | null {
  const start = START.exec(words)
  if (!start) {
    return null
  }
  const task = words.slice(start[0].length).trim()
  return task.charAt(0).toUpperCase() + task.slice(1)
}
