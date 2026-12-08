import { describe, expect, it } from 'vitest'
import { parseYoutubeResults } from './kin-youtube-results'

function page(data: unknown): string {
  return `<html><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`
}

const video = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  videoRenderer: {
    videoId: id,
    title: { runs: [{ text: title }] },
    ownerText: { runs: [{ text: 'Lofi Girl' }] },
    ...extra
  }
})

describe('parseYoutubeResults', () => {
  it('reads videos in page order, skipping other items', () => {
    const data = {
      contents: {
        sections: [
          { adSlotRenderer: {} },
          video('aaaaaaaaaaa', 'First', { lengthText: { simpleText: '3:21' } }),
          { shelfRenderer: { items: [video('bbbbbbbbbbb', 'Second')] } },
          video('bad', 'No id'),
          video('ccccccccccc', 'Live one', {
            badges: [
              { metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'LIVE' } }
            ]
          })
        ]
      }
    }
    expect(parseYoutubeResults(page(data))).toEqual([
      { id: 'aaaaaaaaaaa', title: 'First', channel: 'Lofi Girl', length: '3:21', live: false },
      { id: 'bbbbbbbbbbb', title: 'Second', channel: 'Lofi Girl', length: null, live: false },
      { id: 'ccccccccccc', title: 'Live one', channel: 'Lofi Girl', length: null, live: true }
    ])
  })

  it('stops at the limit', () => {
    const data = {
      items: Array.from({ length: 10 }, (_, i) => video(`${i}`.padStart(11, 'x'), `V${i}`))
    }
    expect(parseYoutubeResults(page(data), 3)).toHaveLength(3)
  })

  it('gives nothing for a page without data', () => {
    expect(parseYoutubeResults('<html>consent</html>')).toEqual([])
    expect(parseYoutubeResults('var ytInitialData = {broken;</script>')).toEqual([])
  })
})
