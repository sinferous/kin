// Kin voice: words that approve something are never sent by voice alone. They wait in the chat.

const APPROVALS = new Set(['go', 'go ahead', 'approved'])
const DIGIT_WORDS =
  /^(?:zero|one|two|three|four|five|six|seven|eight|nine|double|dash|hyphen|minus)$/

/** True for `go`, `go ahead`, `approved`, and for anything that reads as a guard code (OK-1A2B). */
export function isHeldVoiceText(text: string): boolean {
  const plain = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return APPROVALS.has(plain) || hasGuardCode(text, plain)
}

function hasGuardCode(text: string, plain: string): boolean {
  if (/\bok(?:ay)?\s*-\s*[a-z0-9]{4}\b/i.test(text)) {
    return true
  }
  const words = plain.split(/[\s-]+/).filter(Boolean)
  const start = words.findIndex((word) => word === 'ok' || word === 'okay')
  if (start === -1) {
    return false
  }
  const next = words.slice(start + 1)
  // Heard as one piece: "OK 2J9D" (a digit in it) or "OK SZZR" (all capitals).
  const original = text.match(/\bok(?:ay)?\W+([a-z0-9]{4})\b/i)?.[1] ?? ''
  if (/\d/.test(original) || (original !== '' && original === original.toUpperCase())) {
    return true
  }
  // Heard letter by letter: "okay k q y nine".
  let spelled = 0
  for (const word of next) {
    if (!/^[a-z0-9]$/.test(word) && !DIGIT_WORDS.test(word)) {
      break
    }
    spelled += 1
  }
  return spelled >= 3
}
