// Kin player: the mini TV shows only the video. A style hides the rest of the YouTube page, pins the
// player to the whole viewport and turns scrolling off. The webview stays hidden from the start of
// each new page until the style is in, so the page itself never shows.

const FIT_CSS = `
html, body {
  overflow: hidden !important;
  background: #000 !important;
}
ytd-app {
  visibility: hidden !important;
}
#movie_player.html5-video-player {
  visibility: visible !important;
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 2147483000 !important;
  background: #000 !important;
}
#movie_player video.html5-main-video {
  left: 0 !important;
  top: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  object-fit: contain !important;
}
#movie_player .ytp-chrome-bottom {
  left: 8px !important;
  width: calc(100vw - 16px) !important;
}
`

export function isKinVideoPage(url: string): boolean {
  try {
    const parsed = new URL(url)
    return /(^|\.)youtube\.com$/.test(parsed.hostname) && parsed.pathname === '/watch'
  } catch {
    return false
  }
}

/** Call hide() when a new page starts and apply() when its document is ready. */
export function createKinVideoFit(view: Electron.WebviewTag): {
  apply: () => void
  hide: () => void
} {
  let applied = false
  return {
    apply() {
      if (applied) {
        return
      }
      applied = true
      void view
        .insertCSS(FIT_CSS)
        .then(() => {
          view.style.visibility = 'visible'
        })
        .catch(() => {
          applied = false
        })
    },
    hide() {
      applied = false
      view.style.visibility = 'hidden'
    }
  }
}
