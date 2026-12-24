// Kin talk: what of an answer Kin says aloud. Code, tables, links and paths are for the eyes, and
// a sentence with a password, key or code in it is never spoken.

const FENCE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm
/** The start of a heading, a quote, a list item or a task. */
const LINE_MARK = /^\s*(?:(?:#{1,6}|>+|[-*+]|\d+[.)])\s+)+(?:\[[ xX]\]\s*)?/
const TABLE_ROW = /^\s*\|.*$/gm
const URL = /\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi
const ENDING =
  '\\.(?:[jt]sx?|mjs|cjs|css|html|json|md|py|rs|ps1|sh|ya?ml|toml|exe|cmd|png|jpe?g|svg|mp4|wav)'
/** C:\a\b, J:/a/b, ~/a, ./a, /a/b, a/b/c, a/b.ts:12; also with "the ... file" around it. */
const PATH =
  /(?:\bthe\s+)?`?(?:\b[A-Za-z]:[\\/]|~[\\/]|(?<![\w.])\.{1,2}[\\/]|(?<![\w.])\/(?=\w+\/))[^\s,;)`]*[^\s,;).:`]`?(?:\s+(?:file|folder)\b)?|(?:\bthe\s+)?`?(?<![\w.])\.?[\w-]+(?:[\\/][\w.-]*\w){2,}(?::\d+)*`?(?:\s+(?:file|folder)\b)?/g
const SHORT_PATH = new RegExp(
  `(?:\\bthe\\s+)?\`?\\.?[\\w-]+[\\\\/][\\w-]+${ENDING}\\b(?::\\d+)*\`?(?:\\s+file\\b)?`,
  'g'
)
const FILE_NAME = new RegExp(`\\b([\\w-]+)${ENDING}\\b(?::\\d+)*`, 'g')
const HAS_ENDING = new RegExp(`${ENDING}(?::\\d+)*\`?(?:\\s+file)?$`)
/** Stands where code was cut, so that "Run ." or "with ," can be mended. */
const CUT = '\uE000'
const DANGLING =
  /(?:\s*\b(?:in|at|to|from|see|with|of|on|into|under|by|and|or|the|a)\b)*\s*\uE000\s*(?=[.,;:!?)]|$)/gi

/** "The password is hunter": the value itself can look like any word. */
const SECRET_WORD =
  /\b(?:pass(?:word|phrase|code)s?|secrets?|api[ -]?keys?|private keys?)\b.*(?:\d|["“”‘]|:|=|\b(?:is|are)\b)/i
/** Short number codes: only with a digit near, so "pin the header" is spoken. */
const NUMBER_CODE =
  /\bpin(?:\s+(?:is|code|number))*\s*[:=]?\s*\d{3,}|\b(?:otp|cvv|(?:approval|access|login|security|verification|one-time) codes?|card number|account number)\b.*\d|\d.*\b(?:otp|cvv)\b/i
const DATE = /\b\d{4}-\d{2}-\d{2}\b/g
const SECRET_SHAPES = [
  // Guard codes, "OK-7Q4M".
  /\bOK-[A-Z0-9]{4}\b/i,
  // Keys with a known start.
  /\b(?:sk|pk|rk|gh[opsu]|github_pat|xox[abpr]|AKIA|AIza|ya29|eyJ)[-_A-Za-z0-9]{8,}/,
  // A long run of letters with digits in it: a key, a hash, an id.
  /\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z0-9]{12,}\b/,
  // A one-time code; then a card, an account or a phone number in groups.
  /\b\d{6,}\b/,
  /(?:\d[ -]?){9,}\d/
]

/** True when a sentence must not be spoken. */
export function isSecretSentence(sentence: string): boolean {
  const text = sentence.replace(DATE, '')
  return (
    SECRET_WORD.test(text) ||
    NUMBER_CODE.test(text) ||
    SECRET_SHAPES.some((shape) => shape.test(text))
  )
}

/** An answer as sentences to speak; empty when nothing is left to say. */
export function speakableSentences(markdown: string): string[] {
  const sentences: string[] = []
  const prose = markdown.replace(/\r\n?/g, '\n').replace(FENCE, '\n').replace(TABLE_ROW, '')
  for (const line of prose.split('\n')) {
    const plain = line.replace(/\*\*|~~/g, '').replace(LINE_MARK, '')
    for (const part of plain.split(/(?<=[.!?])\s+(?=[^a-z])/)) {
      // Judged as written, before code and links are cut from it.
      const text = isSecretSentence(part) ? '' : speakable(part)
      if (/[\p{L}\p{N}]/u.test(text)) {
        sentences.push(/[.!?]$/.test(text) ? text : `${text.replace(/[:,;]$/, '')}.`)
      }
    }
  }
  return sentences
}

function speakable(text: string): string {
  return (
    text
      .replace(/^\s*(?:[-*_]\s*){3,}$/, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<\/?[A-Za-z][^>]*>/g, '')
      .replace(URL, 'a link')
      .replace(PATH, spokenPath)
      .replace(SHORT_PATH, spokenPath)
      .replace(FILE_NAME, '$1')
      // Plain words in code marks are still words; the rest is code.
      .replace(/`+([^`]*)`+/g, (_all, code: string) =>
        /^[A-Za-z][\w-]*(?: [A-Za-z][\w-]*)*$/.test(code) ? code : CUT
      )
      .replaceAll('`', '')
      .replace(/(?<![\w*])[*_]([^*_]+)[*_](?![\w*])/g, '$1')
      .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
      .replace(DANGLING, '')
      .replaceAll(CUT, '')
      .replace(/\(\s*[,;]?\s*\)|\[\s*\]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,;:!?)])/g, '$1')
      .replace(/([,;:])(?=[.,;:!?])/g, '')
      .trim()
  )
}

function spokenPath(path: string): string {
  return HAS_ENDING.test(path) || /\sfile$/.test(path) ? 'a file' : 'a folder'
}
