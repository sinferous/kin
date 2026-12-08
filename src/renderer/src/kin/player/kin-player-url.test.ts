import { describe, expect, it } from 'vitest'
import { kinPlayerTarget } from './kin-player-url'
import { isKinVideoPage } from './kin-player-fit'

describe('kinPlayerTarget', () => {
  it('plays YouTube video links as the plain watch page', () => {
    expect(kinPlayerTarget('https://www.youtube.com/watch?v=lTRiuFIWV54&pp=x')).toEqual({
      kind: 'video',
      url: 'https://www.youtube.com/watch?v=lTRiuFIWV54'
    })
    expect(kinPlayerTarget('youtu.be/lTRiuFIWV54?t=30')).toEqual({
      kind: 'video',
      url: 'https://www.youtube.com/watch?v=lTRiuFIWV54&t=30'
    })
    expect(kinPlayerTarget('https://youtube.com/shorts/lTRiuFIWV54')?.kind).toBe('video')
    expect(kinPlayerTarget('music.youtube.com/watch?v=lTRiuFIWV54&list=RD1')).toEqual({
      kind: 'video',
      url: 'https://www.youtube.com/watch?v=lTRiuFIWV54&list=RD1'
    })
  })

  it('searches words and YouTube results links', () => {
    expect(kinPlayerTarget('lofi hip hop')).toEqual({ kind: 'search', query: 'lofi hip hop' })
    expect(kinPlayerTarget('https://www.youtube.com/results?search_query=rain')).toEqual({
      kind: 'search',
      query: 'rain'
    })
  })

  it('sends other links to a Browser pane', () => {
    expect(kinPlayerTarget('example.com/page')).toEqual({
      kind: 'page',
      url: 'https://example.com/page'
    })
    expect(kinPlayerTarget('https://www.youtube.com/@LofiGirl')?.kind).toBe('page')
  })

  it('never opens other schemes', () => {
    for (const text of ['javascript:alert(1)', 'file:///C:/x', 'data:text/html,hi']) {
      expect(kinPlayerTarget(text)?.kind).toBe('search')
    }
  })

  it('gives nothing for empty input', () => {
    expect(kinPlayerTarget('   ')).toBeNull()
  })
})

describe('isKinVideoPage', () => {
  it('knows YouTube watch pages only', () => {
    expect(isKinVideoPage('https://www.youtube.com/watch?v=abc')).toBe(true)
    expect(isKinVideoPage('https://m.youtube.com/watch?v=abc')).toBe(true)
    expect(isKinVideoPage('https://www.youtube.com/results?search_query=x')).toBe(false)
    expect(isKinVideoPage('https://evil-youtube.com/watch?v=abc')).toBe(false)
  })
})
