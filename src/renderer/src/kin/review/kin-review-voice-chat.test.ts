// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinReviewCheck } from '../../../../shared/kin/kin-review'

const mocks = vi.hoisted(() => ({ send: vi.fn(), chat: vi.fn(), voice: vi.fn() }))
vi.mock('@/store', () => ({
  useAppStore: { getState: () => ({ agentStatusByPaneKey: new Map() }) }
}))
vi.mock('../voice/kin-voice-chat', () => ({ findKinVoiceChat: mocks.voice }))
vi.mock('../inbox/kin-chat-place', () => ({ findKinChatOfSession: mocks.chat }))
vi.mock('../inbox/use-kin-inbox', () => ({ kinChatNameOf: () => 'Posters' }))
vi.mock('../inbox/kin-chat-send', () => ({
  KIN_SEND_NOTES: { gone: 'closed', failed: 'not arrived' },
  sendToKinChat: mocks.send
}))

const { useKinInboxStore } = await import('../inbox/kin-inbox-store')
const { currentKinReview, useKinReviewStore } = await import('./kin-review-store')
const { findKinReviewVoice } = await import('./kin-review-voice-chat')
const review = useKinReviewStore.getState

function check(id: string, files = [`C:/w/${id}.png`]): KinReviewCheck {
  return { id, session: id, at: Date.now(), files, verdict: 'PASS', problems: [], round: 1 }
}

function show(...items: KinReviewCheck[]): void {
  useKinReviewStore.setState({
    checks: items,
    items,
    done: new Set(),
    currentId: null,
    file: null,
    corrections: {},
    sending: false,
    note: ''
  })
}

/** Heard, shown, and then carried out, as the voice session does it. */
async function speak(words: string): Promise<boolean> {
  const chat = findKinReviewVoice()!
  const order = chat.read!(words)!
  if (order.kind === 'no') {
    return false
  }
  return order.kind === 'now' || (await chat.insert('')) ? chat.send() : false
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML =
    '<div class="kin-review-side"><div class="kin-inbox-actions"></div></div>'
  mocks.send.mockReset().mockResolvedValue('sent')
  mocks.chat.mockReset().mockReturnValue('pane')
  useKinInboxStore.setState({ open: true, tab: 'review' })
  show(check('a'), check('b'))
})

describe('talk key in the review tray', () => {
  it('goes to the chat as always when the tray is closed or on the other tab', () => {
    expect(findKinReviewVoice()?.name).toBe('Posters')
    useKinInboxStore.setState({ tab: 'waiting' })
    expect(findKinReviewVoice()).toBeNull()
    useKinInboxStore.setState({ tab: 'review', open: false })
    expect(findKinReviewVoice()).toBeNull()
  })

  it('keeps a late command away from the chat when the tray is empty', () => {
    show()
    mocks.voice.mockReturnValue(null)
    expect(findKinReviewVoice()).toBeNull()
    mocks.voice.mockReturnValue({ name: 'Website' })
    const chat = findKinReviewVoice()!
    expect(chat.name).toBe('Website')
    expect(chat.read!('Approve')).toMatchObject({ kind: 'no', keep: true })
    expect(chat.read!('Fix the header')).toMatchObject({ kind: 'no', keep: true })
    expect(chat.read!('Make the header blue')).toBeNull()
  })

  it('approves the design on the screen', async () => {
    expect(findKinReviewVoice()!.read!('Approve.')).toEqual({
      kind: 'send',
      text: 'Approve a.png',
      hold: false
    })
    expect(await speak('Approve.')).toBe(true)
    expect(mocks.send).toHaveBeenCalledWith('pane', 'This design is good. No changes: a.png')
    expect(currentKinReview(review())?.id).toBe('b')
  })

  it('says how many designs of a set it approves', () => {
    show(check('a', ['1.png', '2.png']))
    expect(findKinReviewVoice()!.read!('approve')).toMatchObject({ text: 'Approve 2 designs' })
  })

  it('sends a correction for the file that was on the screen, after what was written', async () => {
    show(check('a', ['1.png', '2.png']))
    review().correct('Less red')
    const chat = findKinReviewVoice()!
    expect(chat.read!('Fix, bigger logo')).toMatchObject({ text: '1.png: Bigger logo' })
    review().showFile('2.png')
    await chat.insert('')
    await chat.send()
    expect(mocks.send).toHaveBeenCalledWith('pane', 'Correct 1.png (1.png):\nLess red\nBigger logo')
  })

  it('"next" sends nothing', async () => {
    expect(await speak('Next')).toBe(true)
    expect(currentKinReview(review())?.id).toBe('b')
    expect(mocks.send).not.toHaveBeenCalled()
    show(check('a'))
    expect(findKinReviewVoice()!.read!('Next')).toMatchObject({ kind: 'no', keep: false })
  })

  it('keeps words that are no command, and never sends them', () => {
    expect(findKinReviewVoice()!.read!('Make the hero blue')).toMatchObject({
      kind: 'no',
      keep: true
    })
    expect(findKinReviewVoice()!.read!('Go')).toMatchObject({ kind: 'no' })
  })

  it('does not approve over a written correction; "fix" alone sends it', async () => {
    review().correct('Less red')
    expect(findKinReviewVoice()!.read!('Approve')).toMatchObject({ kind: 'no' })
    expect(await speak('Fix.')).toBe(true)
    expect(mocks.send).toHaveBeenCalledWith('pane', 'Correct a.png (C:/w/a.png):\nLess red')
    expect(findKinReviewVoice()!.read!('Fix')).toMatchObject({ kind: 'no' })
  })

  it('never sends a safety code by itself', () => {
    expect(findKinReviewVoice()!.read!('Fix, OK-AB23')).toMatchObject({ hold: true })
  })

  it('does nothing when another design came on the screen, or the chat is closed', async () => {
    const chat = findKinReviewVoice()!
    chat.read!('Approve')
    review().next()
    expect(await chat.insert('')).toBe(false)
    mocks.chat.mockReturnValue(null)
    expect(findKinReviewVoice()!.read!('Fix, bigger')).toMatchObject({ kind: 'no', keep: true })
  })

  it('says that the text did not arrive, and keeps the correction', async () => {
    mocks.send.mockResolvedValue('failed')
    const chat = findKinReviewVoice()!
    chat.read!('Fix, bigger logo')
    await chat.insert('')
    expect(await chat.send()).toBe(false)
    expect(chat.notes!.held()).toBe('not arrived')
    expect(review().corrections.a).toEqual({ 'C:/w/a.png': 'Bigger logo' })
  })
})
