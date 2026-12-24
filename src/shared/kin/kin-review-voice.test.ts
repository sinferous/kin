import { describe, expect, it } from 'vitest'
import { kinReviewCommand } from './kin-review-voice'

describe('review commands', () => {
  it.each(['Approve.', 'approve', 'Approved', 'Okay, approve this one.', 'Approve it!'])(
    '%j approves',
    (words) => expect(kinReviewCommand(words)).toEqual({ kind: 'approve' })
  )

  it.each(['Next.', 'next one', 'Okay next', 'Next design, please.', 'Next please'])(
    '%j goes to the next design',
    (words) => expect(kinReviewCommand(words)).toEqual({ kind: 'next' })
  )

  it.each([
    ['Fix, make the logo bigger.', 'Make the logo bigger.'],
    ['Fix this. The date is wrong. It is the 10th.', 'The date is wrong. It is the 10th.'],
    ['Fix: less red', 'Less red'],
    ['Fix the typo in the date.', 'Fix the typo in the date.'],
    ['okay, fix make the logo bigger', 'Fix make the logo bigger'],
    ['Fix it', ''],
    ['Fix it, please.', ''],
    ['Fix.', '']
  ])('%j is a correction', (words, text) =>
    expect(kinReviewCommand(words)).toEqual({ kind: 'fix', text })
  )

  it.each([
    'Make the logo bigger',
    'I approve the budget for the shop',
    'Next week we start the shop',
    'Fixtures are missing',
    'Go',
    'OK-AB23',
    ''
  ])('%j is no command', (words) => expect(kinReviewCommand(words)).toBeNull())
})
