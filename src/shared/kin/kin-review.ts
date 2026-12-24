// Kin review tray: the designs and videos that Iris checked, and the texts that go back to the chat.

export const KIN_REVIEW_CHANNELS = {
  list: 'kin:review:list',
  update: 'kin:review:update'
} as const

/** One check by Iris, as it is in her history file. */
export type KinReviewCheck = {
  id: string
  /** The agent session that made the design. */
  session: string
  at: number
  files: string[]
  verdict: 'PASS' | 'FIX'
  problems: string[]
  round: number
}

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const VIDEO = /\.(mp4|mov|webm|m4v)$/i

export function isKinReviewVideo(file: string): boolean {
  return VIDEO.test(file)
}

export function kinFileName(file: string): string {
  return file.split(/[\\/]/).at(-1) ?? file
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/** Lines without a chat are from before Iris saved it: an answer could not go anywhere. */
export function parseKinReviewHistory(text: string): KinReviewCheck[] {
  const checks: KinReviewCheck[] = []
  for (const line of text.split('\n')) {
    let row: Record<string, unknown>
    try {
      row = JSON.parse(line) as Record<string, unknown>
    } catch {
      continue
    }
    const files = strings(row?.files)
    const at = typeof row?.time === 'string' ? Date.parse(row.time.replace(' ', 'T')) : Number.NaN
    const { session, verdict } = row ?? {}
    if (typeof session !== 'string' || !session || files.length === 0 || Number.isNaN(at)) {
      continue
    }
    if (verdict !== 'PASS' && verdict !== 'FIX') {
      continue
    }
    const round = typeof row.round === 'number' ? row.round : 1
    checks.push({
      id: `${session}|${row.time as string}|${round}|${files[0]}`,
      session,
      at,
      files,
      verdict,
      problems: strings(row.problems),
      round
    })
  }
  return checks
}

/**
 * What the user still has to look at, the oldest first. A chat corrects its own work in rounds: only
 * the last round counts, and not while the chat still corrects it.
 */
export function kinReviewItems(
  checks: readonly KinReviewCheck[],
  done: ReadonlySet<string>,
  working: ReadonlySet<string>,
  now: number
): KinReviewCheck[] {
  const items: KinReviewCheck[] = []
  checks.forEach((check, i) => {
    const later = checks.slice(i + 1).filter((c) => c.session === check.session)
    const replaced =
      later[0]?.round === check.round + 1 ||
      later.some((c) => check.files.every((file) => c.files.includes(file)))
    const correcting = check.verdict === 'FIX' && working.has(check.session)
    if (!replaced && !correcting && !done.has(check.id) && now - check.at <= MAX_AGE_MS) {
      items.push(check)
    }
  })
  return items
}

export type KinReviewProblem = {
  text: string
  /** The design that it is about; null for all of them. */
  file: string | null
}

/** Iris counts the pictures and the videos apart: "design2, top left: …", "video1, 0:04: …". */
const NUMBERED = /^(design|video)\s?(\d+)\b[\s,:.]*/i

/** Whose problem is it: a set can hold many designs, and each one shows only its own. */
export function kinReviewProblems(check: KinReviewCheck): KinReviewProblem[] {
  const videos = check.files.filter(isKinReviewVideo)
  const pictures = check.files.filter((file) => !isKinReviewVideo(file))
  return check.problems.map((problem) => {
    const numbered = NUMBERED.exec(problem)
    const named = check.files.find((file) => problem.startsWith(kinFileName(file)))
    const list = numbered?.[1].toLowerCase() === 'video' ? videos : pictures
    const file = numbered ? list[Number(numbered[2]) - 1] : named
    if (file) {
      const own = problem.slice(numbered?.[0].length ?? kinFileName(file).length)
      const text = own.replace(/^[\s,:.]+/, '')
      return { file, text: text.charAt(0).toUpperCase() + text.slice(1) }
    }
    // A time without a name is about the video.
    const timed = /^\d+:\d\d/.test(problem) && videos.length === 1
    return { file: timed ? videos[0] : null, text: problem }
  })
}

const GOOD = 'This design is good. No changes: '

/** Never only "go" or "approved": those words approve a plan. */
export function kinReviewGoodText(files: readonly string[]): string {
  return `${GOOD}${files.map(kinFileName).join(', ')}`
}

export function isKinReviewGoodText(text: string): boolean {
  return text.startsWith(GOOD)
}

/** One text for all files that got a correction. */
export function kinReviewFixText(
  files: readonly string[],
  corrections: Readonly<Record<string, string>>
): string {
  return files
    .filter((file) => corrections[file]?.trim())
    .map((file) => `Correct ${kinFileName(file)} (${file}):\n${corrections[file].trim()}`)
    .join('\n\n')
}
