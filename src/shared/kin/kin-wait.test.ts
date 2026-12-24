import { describe, expect, it } from 'vitest'
import { kinWaitLine, kinWaitOfMessage } from './kin-wait'

describe('kinWaitOfMessage', () => {
  it('finds a plan that waits for go', () => {
    expect(kinWaitOfMessage('The plan is ready.\n\nType `go` to start.')).toEqual({ kind: 'go' })
    expect(
      kinWaitOfMessage('Do you approve? Type `go` to start, or tell me what to change.')
    ).toEqual({
      kind: 'go'
    })
    expect(kinWaitOfMessage('Waiting for your **go**.')).toEqual({ kind: 'go' })
  })

  it('does not take a mention of go for a request', () => {
    expect(kinWaitOfMessage('Your `go` was recorded. I started step 1.')).toBeNull()
    expect(kinWaitOfMessage('The files are ready to go.')).toBeNull()
    expect(kinWaitOfMessage('Written in Go.')).toBeNull()
  })

  it('finds the last guard code', () => {
    expect(
      kinWaitOfMessage('The guard stopped this.\n\nReply with `OK-AB23` to allow it once.')
    ).toEqual({ kind: 'code', code: 'OK-AB23' })
    expect(kinWaitOfMessage('OK-AAAA is old. Send OK-BBBB instead.')).toEqual({
      kind: 'code',
      code: 'OK-BBBB'
    })
  })

  it('does not offer a code far above the end of the message', () => {
    expect(kinWaitOfMessage(`Send OK-AB23.\n\n${'It works. '.repeat(200)}`)).toBeNull()
  })

  it('finds a question at the end only', () => {
    expect(kinWaitOfMessage('Done.\n\n**Which colour do you want?**')).toEqual({ kind: 'reply' })
    expect(kinWaitOfMessage('Why did it fail? The file was locked. It is fixed.')).toBeNull()
    expect(kinWaitOfMessage('All tests pass.')).toBeNull()
    expect(kinWaitOfMessage('  ')).toBeNull()
  })
})

describe('kinWaitLine', () => {
  it('gives the last sentence without Markdown', () => {
    expect(kinWaitLine('Report.\n\nTwo covers are done. Do you want the **blue** one?')).toBe(
      'Do you want the blue one?'
    )
    expect(kinWaitLine('See [the file](C:/x/a.png). Is it `good`?')).toBe('Is it good?')
  })
})
