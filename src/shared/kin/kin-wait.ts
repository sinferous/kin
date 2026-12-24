// Kin inbox: what a chat waits for, read from its status and its last message.

/** `ask`: a question or permission card. `code`, `go` and `reply` are read from the last message. */
export type KinWait =
  | { kind: 'ask'; permission: boolean }
  | { kind: 'code'; code: string }
  | { kind: 'go' }
  | { kind: 'reply' }

const CODE = /\bOK-[A-Z2-9]{4}\b/g
/** A request for the word, not a mention of it: "type `go`", "reply go", "waiting for your **go**". */
const GO =
  /\b(?:type|typing|reply|replying|say|send|answer|need|needs|want|wait|waits|waiting|approve|approval)\b[^.!?\n]{0,60}[`"“'*]{1,2}go(?: ahead)?[`"”'*]{1,2}/i
/** A code that was used already is named without asking for it. */
const ASKS_FOR_CODE = /\b(?:type|reply|send|enter|approve|approval|confirm|paste|answer|code)\b/i

/** Only the end of a message asks; the rest reports. */
const END_CHARS = 1500

function lastParagraph(message: string): string {
  const parts = message.trim().split(/\n\s*\n/)
  return (parts.at(-1) ?? '').trim()
}

/** What a finished turn asks of the user; null when it only reports. */
export function kinWaitOfMessage(message: string): Exclude<KinWait, { kind: 'ask' }> | null {
  const end = message.trim().slice(-END_CHARS)
  if (!end) {
    return null
  }
  const code = end.match(CODE)?.at(-1)
  if (code && ASKS_FOR_CODE.test(end)) {
    return { kind: 'code', code }
  }
  if (GO.test(end)) {
    return { kind: 'go' }
  }
  // Closing marks after the question mark do not count: `**Which one?**`, `(yes?)`.
  return /\?[\s*_`"”')\]]*$/.test(lastParagraph(end)) ? { kind: 'reply' } : null
}

/** The question itself, for the closed row: the last sentence, without Markdown. */
export function kinWaitLine(message: string): string {
  const plain = lastParagraph(message)
    .replace(/^\s*(?:[-*>]|\d+\.|#+)\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const sentences = plain.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [plain]
  return (sentences.at(-1) ?? plain).trim()
}
