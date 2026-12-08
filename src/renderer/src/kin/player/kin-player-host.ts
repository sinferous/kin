// Kin player: the fixed box on <body> that holds the player page. The page is never moved between
// parents (moving a webview restarts it): the box sits over the TV screen while the Today column
// shows it, and waits off-screen, still playing, while the column is closed.

/** Off-screen size keeps a real viewport, so video keeps decoding and playing. */
const PARKED = { width: 320, height: 180 }
const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'

let host: HTMLDivElement | null = null
let slot: HTMLElement | null = null
let frame = 0

export function kinPlayerHost(): HTMLDivElement {
  if (!host) {
    host = document.createElement('div')
    host.dataset.kinPlayerHost = ''
    // Under menus and dialogs (z-50), over the Today column.
    Object.assign(host.style, { position: 'fixed', zIndex: '20', overflow: 'hidden' })
    document.body.appendChild(host)
    park()
  }
  return host
}

function park(): void {
  if (host) {
    Object.assign(host.style, {
      left: '-10000px',
      top: '0px',
      width: `${PARKED.width}px`,
      height: `${PARKED.height}px`,
      pointerEvents: 'none',
      visibility: 'visible'
    })
  }
}

/** Follows the slot every frame while it is on screen (the column scrolls and reflows). */
function follow(): void {
  frame = 0
  if (!host || !slot || !slot.isConnected || !host.firstElementChild) {
    park()
    return
  }
  const rect = slot.getBoundingClientRect()
  const next = {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`
  }
  if (
    host.style.left !== next.left ||
    host.style.top !== next.top ||
    host.style.width !== next.width ||
    host.style.height !== next.height
  ) {
    Object.assign(host.style, next)
  }
  // Clip to the column, so a scrolled-away screen doesn't float over the top bar.
  const column = slot.closest('.kin-today')?.getBoundingClientRect()
  const clipTop = column ? Math.max(0, column.top - rect.top) : 0
  const clipBottom = column ? Math.max(0, rect.bottom - column.bottom) : 0
  host.style.clipPath = `inset(${clipTop}px 0 ${clipBottom}px 0 round 4px)`
  host.style.pointerEvents = 'auto'
  // A guest page draws over a dialog's dim layer, so step aside while one is open.
  host.style.visibility = document.querySelector(OPEN_DIALOG) ? 'hidden' : 'visible'
  frame = requestAnimationFrame(follow)
}

/** Call after the slot or the page changes. */
export function refreshKinPlayerHost(): void {
  if (frame) {
    cancelAnimationFrame(frame)
    frame = 0
  }
  follow()
}

/** The TV screen element the player covers; null when it is not shown. */
export function setKinPlayerSlot(element: HTMLElement | null): void {
  slot = element
  refreshKinPlayerHost()
}
