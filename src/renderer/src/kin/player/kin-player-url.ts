// Kin player: what the address line means. The mini TV plays only YouTube videos: a video link
// plays, words search YouTube, and any other link opens in a Browser pane. Only http(s) links open.

export type KinPlayerTarget =
  | { kind: 'video'; url: string }
  | { kind: 'search'; query: string }
  | { kind: 'page'; url: string }

const LOOKS_LIKE_HOST = /^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/
const YOUTUBE_HOST = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/
const VIDEO_ID = /^[\w-]{11}$/
const ID_PATHS = /^\/(shorts|live|embed)\/([\w-]{11})(\/|$)/

function asLink(text: string): URL | null {
  const withScheme = /^https?:\/\//i.test(text)
    ? text
    : !/\s/.test(text) && LOOKS_LIKE_HOST.test(text)
      ? `https://${text}`
      : null
  if (!withScheme) {
    return null
  }
  try {
    return new URL(withScheme)
  } catch {
    return null
  }
}

function videoIdOf(link: URL): string | null {
  if (link.hostname === 'youtu.be') {
    const id = link.pathname.slice(1).split('/')[0]
    return VIDEO_ID.test(id) ? id : null
  }
  if (!YOUTUBE_HOST.test(link.hostname)) {
    return null
  }
  const v = link.searchParams.get('v')
  if (link.pathname === '/watch' && v && VIDEO_ID.test(v)) {
    return v
  }
  return ID_PATHS.exec(link.pathname)?.[2] ?? null
}

/** Always the plain watch page, keeping the playlist and start time. */
export function kinWatchUrl(id: string, from?: URL): string {
  const url = new URL('https://www.youtube.com/watch')
  url.searchParams.set('v', id)
  for (const key of ['list', 't']) {
    const value = from?.searchParams.get(key)
    if (value) {
      url.searchParams.set(key, value)
    }
  }
  return url.toString()
}

export function kinPlayerTarget(input: string): KinPlayerTarget | null {
  const text = input.trim()
  if (!text) {
    return null
  }
  const link = asLink(text)
  if (!link) {
    // Words, including javascript:, file: or data: text, are searched, never opened.
    return { kind: 'search', query: text }
  }
  const id = videoIdOf(link)
  if (id) {
    return { kind: 'video', url: kinWatchUrl(id, link) }
  }
  const query = YOUTUBE_HOST.test(link.hostname) ? link.searchParams.get('search_query') : null
  if (link.pathname === '/results' && query) {
    return { kind: 'search', query }
  }
  return { kind: 'page', url: link.toString() }
}

export function kinSearchPageUrl(query: string): string {
  const url = new URL('https://www.youtube.com/results')
  url.searchParams.set('search_query', query)
  return url.toString()
}
