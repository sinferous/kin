// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinReviewCheck } from '../../../../shared/kin/kin-review'

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  chat: vi.fn(),
  statuses: new Map<string, unknown>()
}))
vi.mock('@/store', () => ({
  useAppStore: { getState: () => ({ agentStatusByPaneKey: mocks.statuses }) }
}))
vi.mock('../inbox/kin-chat-place', () => ({ findKinChatOfSession: mocks.chat }))
vi.mock('../inbox/kin-chat-send', () => ({
  KIN_SEND_NOTES: { gone: 'closed', failed: 'not arrived' },
  sendToKinChat: mocks.send
}))

const { currentKinReview, currentKinReviewFile, useKinReviewStore } =
  await import('./kin-review-store')
const store = useKinReviewStore.getState

function check(id: string, more: Partial<KinReviewCheck> = {}): KinReviewCheck {
  return {
    id,
    session: id,
    at: Date.now(),
    files: [`C:/w/${id}.png`],
    verdict: 'PASS',
    problems: [],
    round: 1,
    ...more
  }
}

function load(...checks: KinReviewCheck[]): void {
  useKinReviewStore.setState({ checks })
  store().refresh()
}

beforeEach(() => {
  localStorage.clear()
  mocks.statuses.clear()
  mocks.send.mockReset().mockResolvedValue('sent')
  mocks.chat.mockReset().mockImplementation((_state, session: string) => `pane-${session}`)
  useKinReviewStore.setState({
    checks: [],
    items: [],
    done: new Set(),
    currentId: null,
    file: null,
    corrections: {},
    sending: false,
    note: ''
  })
})

describe('review tray', () => {
  it('approves in the chat that made the design, then shows the next one', async () => {
    load(check('a'), check('b'))
    await store().approve()
    expect(mocks.send).toHaveBeenCalledWith('pane-a', 'This design is good. No changes: a.png')
    expect(currentKinReview(store())?.id).toBe('b')
    store().refresh()
    expect(store().items.map((i) => i.id)).toEqual(['b'])
  })

  it('sends a correction, and nothing without one', async () => {
    load(check('a'))
    await store().fix()
    expect(mocks.send).not.toHaveBeenCalled()
    expect(store().note).not.toBe('')
    store().correct('Bigger logo')
    await store().fix()
    expect(mocks.send).toHaveBeenCalledWith('pane-a', 'Correct a.png (C:/w/a.png):\nBigger logo')
    expect(store().items).toEqual([])
  })

  it('keeps the design and the text when the text does not arrive', async () => {
    mocks.send.mockResolvedValue('failed')
    load(check('a'))
    store().correct('Bigger logo')
    await store().fix()
    expect(store().note).toBe('not arrived')
    expect(store().items).toHaveLength(1)
    expect(store().corrections.a).toEqual({ 'C:/w/a.png': 'Bigger logo' })
  })

  it('does not approve over a correction that is not sent', async () => {
    load(check('a'))
    store().correct('Bigger logo')
    await store().approve()
    expect(mocks.send).not.toHaveBeenCalled()
    expect(store().note).toMatch(/correction/)
    store().correct('')
    await store().approve()
    expect(mocks.send).toHaveBeenCalledTimes(1)
  })

  it('does not send to a closed chat', async () => {
    mocks.chat.mockReturnValue(null)
    load(check('a'))
    await store().approve()
    expect(mocks.send).not.toHaveBeenCalled()
    expect(store().note).toBe('closed')
  })

  it('sends one time when the user clicks twice', async () => {
    load(check('a'), check('b'))
    await Promise.all([store().approve(), store().approve()])
    expect(mocks.send).toHaveBeenCalledTimes(1)
    expect(store().items.map((i) => i.id)).toEqual(['b'])
  })

  it('stays on the design that the user moved to while a text was sent', async () => {
    load(check('a'), check('b'), check('c'))
    const sent = store().approve()
    store().next()
    store().next()
    await sent
    expect(currentKinReview(store())?.id).toBe('c')
  })

  it('keeps one correction for each file', () => {
    load(check('a', { files: ['1.png', '2.png'] }))
    store().correct('one')
    store().showFile('2.png')
    store().correct('two')
    expect(store().corrections.a).toEqual({ '1.png': 'one', '2.png': 'two' })
    expect(currentKinReviewFile(store())).toBe('2.png')
  })

  it('stays on the same design when a new one comes, and Next goes round', () => {
    load(check('a'), check('b'))
    store().next()
    load(check('z'), check('a'), check('b'))
    expect(currentKinReview(store())?.id).toBe('b')
    store().next()
    expect(currentKinReview(store())?.id).toBe('z')
  })

  it('waits while the chat still corrects its work', () => {
    const status = { prompt: 'Make a cover', providerSession: { id: 'a' } }
    mocks.statuses.set('pane-a', { ...status, state: 'working' })
    load(check('a', { verdict: 'FIX' }))
    expect(store().items).toEqual([])
    mocks.statuses.set('pane-a', { ...status, state: 'done' })
    store().refresh()
    expect(store().items).toHaveLength(1)
  })

  it('keeps the other design while the chat answers "this design is good"', async () => {
    load(check('good', { session: 'a' }), check('open', { session: 'a', verdict: 'FIX' }))
    await store().approve()
    const prompt = mocks.send.mock.calls[0][1]
    mocks.statuses.set('pane-a', { state: 'working', prompt, providerSession: { id: 'a' } })
    store().refresh()
    expect(currentKinReview(store())?.id).toBe('open')
  })

  it('remembers what was put away', () => {
    load(check('a'))
    store().putAway()
    expect(mocks.send).not.toHaveBeenCalled()
    expect(JSON.parse(localStorage.getItem('kin.review.done') ?? '')).toEqual(['a'])
  })
})
