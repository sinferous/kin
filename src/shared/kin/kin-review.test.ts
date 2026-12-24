import { describe, expect, it } from 'vitest'
import {
  isKinReviewVideo,
  kinReviewFixText,
  kinReviewGoodText,
  kinReviewItems,
  kinReviewProblems,
  parseKinReviewHistory,
  type KinReviewCheck
} from './kin-review'

const NOW = Date.parse('2026-12-24T12:00')
const NONE: ReadonlySet<string> = new Set()

function line(more: Record<string, unknown> = {}): string {
  return JSON.stringify({
    time: '2026-12-24 11:00',
    files: ['C:/work/cover-v1.png'],
    verdict: 'PASS',
    problems: [],
    round: 1,
    session: 's1',
    ...more
  })
}

function items(lines: string[], done = NONE, working = NONE): KinReviewCheck[] {
  return kinReviewItems(parseKinReviewHistory(lines.join('\n')), done, working, NOW)
}

describe('Iris history', () => {
  it('reads a check with its chat', () => {
    const [check] = parseKinReviewHistory(line({ verdict: 'FIX', problems: ['Too small'] }))
    expect(check).toMatchObject({
      session: 's1',
      verdict: 'FIX',
      problems: ['Too small'],
      round: 1
    })
    expect(check.at).toBe(Date.parse('2026-12-24T11:00'))
  })

  it('leaves out broken lines, and checks without a chat, a file or a verdict', () => {
    const bad = ['{"time"', 'null', '3', line({ session: '' }), line({ session: undefined })]
    bad.push(line({ files: [] }), line({ verdict: 'MAYBE' }), line({ time: 'soon' }), '')
    expect(parseKinReviewHistory(bad.join('\n'))).toEqual([])
  })
})

describe('review items', () => {
  it('shows only the last round of a chat', () => {
    const rounds = [
      line({ verdict: 'FIX' }),
      line({ files: ['C:/work/cover-v2.png'], round: 2, time: '2026-12-24 11:05' })
    ]
    expect(items(rounds).map((i) => i.files[0])).toEqual(['C:/work/cover-v2.png'])
  })

  it('keeps two chats apart, also when their rounds follow each other', () => {
    expect(items([line(), line({ session: 's2', round: 2 })])).toHaveLength(2)
  })

  it('keeps two designs of one chat, and replaces the same file', () => {
    const other = line({ files: ['C:/work/story.png'], time: '2026-12-24 11:10' })
    expect(items([line(), other])).toHaveLength(2)
    expect(items([line(), line({ time: '2026-12-24 11:20' })])).toHaveLength(1)
  })

  it('waits while the chat corrects its work', () => {
    const working = new Set(['s1'])
    expect(items([line({ verdict: 'FIX' })], NONE, working)).toEqual([])
    expect(items([line({ verdict: 'FIX' })])).toHaveLength(1)
    expect(items([line()], NONE, working)).toHaveLength(1)
  })

  it('leaves out what is done or older than a week', () => {
    const [item] = items([line()])
    expect(items([line()], new Set([item.id]))).toEqual([])
    expect(items([line({ time: '2026-12-10 11:00' })])).toEqual([])
  })
})

describe('problems of a set', () => {
  const problems = (files: string[], ...lines: string[]): unknown =>
    kinReviewProblems(parseKinReviewHistory(line({ files, verdict: 'FIX', problems: lines }))[0])

  it('gives each design its own problems, without the name in front', () => {
    expect(
      problems(
        ['C:/w/a.png', 'C:/w/b.mp4', 'C:/w/c.png'],
        'design2, top left, "Sale": too small.',
        'a.png: the logo is cut.',
        '0:03-0:05, sound: too low.',
        'Two designs use another blue.'
      )
    ).toEqual([
      { file: 'C:/w/c.png', text: 'Top left, "Sale": too small.' },
      { file: 'C:/w/a.png', text: 'The logo is cut.' },
      { file: 'C:/w/b.mp4', text: '0:03-0:05, sound: too low.' },
      { file: null, text: 'Two designs use another blue.' }
    ])
  })

  it('keeps a line whole when it names no design of the set', () => {
    expect(problems(['C:/w/a.png'], 'design7, top: too small.')).toEqual([
      { file: null, text: 'design7, top: too small.' }
    ])
  })
})

describe('texts to the chat', () => {
  it('never sends a word that approves a plan by itself', () => {
    const text = kinReviewGoodText(['C:/work/go.png'])
    expect(text).toBe('This design is good. No changes: go.png')
    expect(text).not.toMatch(/approved|go ahead/i)
  })

  it('names each file that has a correction', () => {
    const files = ['C:/w/1.png', 'C:/w/2.png', 'C:/w/3.png']
    expect(
      kinReviewFixText(files, { 'C:/w/1.png': 'Bigger logo ', 'C:/w/3.png': 'Less red' })
    ).toBe('Correct 1.png (C:/w/1.png):\nBigger logo\n\nCorrect 3.png (C:/w/3.png):\nLess red')
    expect(kinReviewFixText(files, { 'C:/w/2.png': '  ' })).toBe('')
  })

  it('knows a video', () => {
    expect(isKinReviewVideo('a/reel.MP4')).toBe(true)
    expect(isKinReviewVideo('a/reel.png')).toBe(false)
  })
})
