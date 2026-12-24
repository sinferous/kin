// Kin review tray by voice: "approve", "next", or "fix" with the change.

export type KinReviewCommand =
  | { kind: 'approve' }
  | { kind: 'next' }
  /** Without text: send the corrections that are written already. */
  | { kind: 'fix'; text: string }

const FILLER = /^(?:(?:ok|okay|yes|yeah|please|um|uh|so|and|then|now)[\s,.]+)+/i
const APPROVE = /^approved?(?: (?:it|this|that|them|both|all|this one|this design|the design))?$/i
const NEXT = /^next(?: (?:one|design|video))?$/i
/** "Fix this. Make it blue": the words after the pause are the change. */
const FIX_PAUSE = /^fix(?: (?:it|this|that|this one))?\s*[,:;.!-]+\s*(.+)$/is
const FIX_ONLY = /^fix(?: (?:it|this|that|this one))?$/i

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Null when the words are none of the three commands. */
export function kinReviewCommand(words: string): KinReviewCommand | null {
  const text = words.trim().replace(FILLER, '')
  const plain = text.replace(/[\s,]+please\b/i, '').replace(/[\s.,!?]+$/, '')
  if (APPROVE.test(plain)) {
    return { kind: 'approve' }
  }
  if (NEXT.test(plain)) {
    return { kind: 'next' }
  }
  if (FIX_ONLY.test(plain)) {
    return { kind: 'fix', text: '' }
  }
  const change = FIX_PAUSE.exec(text)?.[1]
  if (change) {
    return { kind: 'fix', text: sentence(change.trim()) }
  }
  // "Fix the typo in the date": "fix" belongs to the sentence.
  return /^fix\s/i.test(text) ? { kind: 'fix', text: sentence(text) } : null
}
