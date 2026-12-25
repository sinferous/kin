import { describe, expect, it } from 'vitest'
import { KIN_TALK_LINES, KinTalkLines, type KinTalkKind } from './kin-talk-lines'

const site = { who: 'Site', many: false }
const kinds = Object.keys(KIN_TALK_LINES) as KinTalkKind[]

function sayAll(kind: KinTalkKind, callMe: string, subject = site, named = true): string[] {
  const lines = new KinTalkLines(() => callMe)
  return KIN_TALK_LINES[kind].map(() => lines.line(kind, subject, named))
}

describe('KinTalkLines', () => {
  it('has at least 40 different lines for a finished chat', () => {
    expect(new Set(KIN_TALK_LINES.done).size).toBeGreaterThanOrEqual(40)
  })

  it.each(kinds)('names the person and the chat once in each %s line', (kind) => {
    for (const line of sayAll(kind, 'Boss')) {
      expect(line.match(/\bBoss\b/g), line).toHaveLength(1)
      expect(line.match(/\bSite\b/g), line).toHaveLength(1)
      expect(line).toMatch(/^\p{Lu}[^{}]*\.$/u)
    }
  })

  it.each(kinds)('says every %s line before one comes back, and none twice in a row', (kind) => {
    const lines = new KinTalkLines(() => 'Boss')
    const count = KIN_TALK_LINES[kind].length
    const said = Array.from({ length: count * 5 }, () => lines.line(kind, site))
    for (let round = 0; round < 5; round += 1) {
      expect(new Set(said.slice(round * count, (round + 1) * count)).size).toBe(count)
    }
    expect(said.filter((line, i) => line === said[i - 1])).toEqual([])
  })

  it.each(kinds)('reads well with no name in the %s lines', (kind) => {
    for (const line of [...sayAll(kind, '  '), ...sayAll(kind, 'Boss', site, false)]) {
      expect(line).not.toMatch(/Boss|[{}]|^[ ,]|,\s*[.,]| {2}/)
      expect(line).toMatch(/^\p{Lu}/u)
    }
  })

  it('follows the number of chats', () => {
    const first = new KinTalkLines(
      () => 'Boss',
      () => 0
    )
    expect(first.line('done', { who: 'A and B', many: true })).toBe('Boss, A and B are done.')
    expect(sayAll('done', 'Boss', { who: '4 chats', many: true }).join(' ')).not.toMatch(
      /4 chats (?:is|has)\b/
    )
  })

  it('takes a new name at once, and any sign in a name', () => {
    let name = 'Boss'
    const lines = new KinTalkLines(
      () => name,
      () => 0
    )
    expect(lines.line('waiting', site)).toBe('Boss, Site is waiting for you.')
    name = 'chief $& {who}'
    expect(lines.line('failed', site)).toBe('Chief $& {who}, Site stopped with an error.')
  })
})
