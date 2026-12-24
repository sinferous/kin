import { describe, expect, it } from 'vitest'
import { isSecretSentence, speakableSentences } from './kin-talk-text'

const say = (text: string): string => speakableSentences(text).join(' ')

describe('speakableSentences', () => {
  it('reads headings, lists and emphasis as plain sentences', () => {
    expect(say('## Done\n\n- **Logo** is _bigger_\n- [x] Heading moved\n1. Next: `hero`')).toBe(
      'Done. Logo is bigger. Heading moved. Next: hero.'
    )
  })
  it('leaves out code blocks, also one that never ends', () => {
    expect(say('Before.\n```ts\nconst a = 1\n```\nAfter.')).toBe('Before. After.')
    expect(say('Before.\n```\nconst a = 1')).toBe('Before.')
  })
  it('leaves out tables, links and paths', () => {
    expect(say('Ready.\n\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe('Ready.')
    expect(say('See [the plan](https://a.example/x). More at https://a.example/y.')).toBe(
      'See the plan. More at a link.'
    )
    expect(say('Saved in `C:\\Work\\out\\cover.png`.')).toBe('Saved in a file.')
    expect(say('I fixed src/main/app.ts:12, and it works.')).toBe('I fixed a file, and it works.')
    expect(say('Look in the `~/.app/logs` folder.')).toBe('Look in a folder.')
    expect(say('It is in .app/settings.json now.')).toBe('It is in a file now.')
  })
  it('says a file by its name, and mends the place where code was', () => {
    expect(say('Update `logo.svg` and the KinMark.tsx part.')).toBe(
      'Update logo and the KinMark part.'
    )
    expect(say('Fixed with `a = b()`, then tested.')).toBe('Fixed, then tested.')
    expect(say('It is already in that file. Installed on, and pushed to.')).toBe(
      'It is already in that file. Installed on, and pushed to.'
    )
  })
  it('reads a bold heading with a number', () => {
    expect(say('**1. Which voice?**\n**Limits:** it is slow.')).toBe(
      'Which voice? Limits: it is slow.'
    )
  })
  it('keeps times, sizes and prices', () => {
    expect(say('It is 1080 by 1350, 5.2 MB, at 9:30.')).toBe('It is 1080 by 1350, 5.2 MB, at 9:30.')
  })
  it('says nothing for a separator or an empty answer', () => {
    expect(speakableSentences('---\n\n```\nx\n```\n')).toEqual([])
  })
  it('drops only the sentence with a secret', () => {
    expect(say('All done. The password is hunter. Have a look.')).toBe('All done. Have a look.')
    expect(say('Reply with `OK-7Q4M` to go on. I wait.')).toBe('I wait.')
  })
})

describe('isSecretSentence', () => {
  it.each([
    'Your OTP is 4821',
    'PIN: 1234',
    'Use sk-ant-abc123def456',
    'Card 4242 4242 4242 4242',
    'Call 98765 43210',
    'Commit 9f8e7d6c5b4a3f2e',
    'The API key is in the box'
  ])('holds %j', (text) => expect(isSecretSentence(text)).toBe(true))

  it.each([
    'The page is ready in 2026',
    'I moved the heading to the left',
    'Three slides, 1080 by 1350',
    'The build used 12500 tokens less',
    'The login page is ready',
    'The design tokens are in one file',
    'I pin the header at 80 pixels',
    'summer-launch-v2 went out on 2026-12-24'
  ])('says %j', (text) => expect(isSecretSentence(text)).toBe(false))
})
