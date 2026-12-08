// Kin: the Today column's mini TV copies the video playing in a Kin Browser tab: while that tab
// is in front, and while another tab is in front (the page is hidden but keeps painting).
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

// A page with one playing <video>: a canvas stream filled with a solid color that the test changes,
// plus a silent audio track so Chromium treats it as a normal video, not a muted background one.
const VIDEO_PAGE = `<!doctype html>
<html><head><title>Kin TV test video</title>
<style>body{margin:0;background:#222}video{position:absolute;left:40px;top:60px;width:480px;height:270px}</style>
</head><body>
<video id="v" autoplay playsinline></video>
<script>
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 180
  const ctx = canvas.getContext('2d')
  window.tvColor = 'rgb(255,0,0)'
  const paint = () => { ctx.fillStyle = window.tvColor; ctx.fillRect(0, 0, 320, 180) }
  paint()
  setInterval(paint, 50)
  const stream = canvas.captureStream(20)
  const audio = new AudioContext()
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  gain.gain.value = 0
  const sink = audio.createMediaStreamDestination()
  tone.connect(gain).connect(sink)
  tone.start()
  for (const track of sink.stream.getAudioTracks()) stream.addTrack(track)
  const video = document.getElementById('v')
  video.srcObject = stream
  video.play().catch(() => { video.muted = true; video.play() })
</script></body></html>`

const OTHER_PAGE = '<!doctype html><title>Kin TV other tab</title><p>Another tab</p>'

function startServer(): Promise<{ server: Server; origin: string }> {
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(request.url?.startsWith('/other') ? OTHER_PAGE : VIDEO_PAGE)
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      resolve({ server, origin: `http://127.0.0.1:${port}` })
    })
  })
}

async function openBrowserTab(page: Page, url: string): Promise<void> {
  const opened = await page.evaluate(
    (target) => window.__store!.getState().openBrowserProfileTabInActiveWorkspace(target, null),
    url
  )
  expect(opened, `Browser tab should open for ${url}`).toBe(true)
}

/** Sets the test video's color from the main process (works while the tab is hidden too). */
async function setVideoColor(app: ElectronApplication, color: string): Promise<void> {
  await expect
    .poll(
      () =>
        app.evaluate(async ({ webContents }, next) => {
          const guest = webContents
            .getAllWebContents()
            .find((contents) => contents.getTitle() === 'Kin TV test video')
          if (!guest) {
            return false
          }
          await guest.executeJavaScript(`window.tvColor = ${JSON.stringify(next)}; true`)
          return true
        }, color),
      { message: 'test video page should exist' }
    )
    .toBe(true)
}

/** The mini TV canvas's center pixel, or null while it shows no live video. */
function readTvCenter(page: Page): Promise<[number, number, number] | null> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.kin-tv-live.is-live')
    if (!canvas || canvas.width < 2 || canvas.height < 2) {
      return null
    }
    const data = canvas
      .getContext('2d')!
      .getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data
    return [data[0], data[1], data[2]] as [number, number, number]
  })
}

function dominant(pixel: [number, number, number] | null): 'red' | 'green' | 'blue' | null {
  if (!pixel) {
    return null
  }
  const [r, g, b] = pixel
  if (r > 150 && g < 90 && b < 90) {
    return 'red'
  }
  if (g > 150 && r < 90 && b < 90) {
    return 'green'
  }
  if (b > 150 && r < 90 && g < 90) {
    return 'blue'
  }
  return null
}

test('mini TV shows the video playing in a Kin Browser tab, also behind another tab', async ({
  electronApp,
  orcaPage
}, testInfo) => {
  const { server, origin } = await startServer()
  try {
    await ensureTerminalVisible(orcaPage, 30_000)
    await expect(orcaPage.getByRole('complementary', { name: 'Today' })).toBeVisible()

    await openBrowserTab(orcaPage, `${origin}/video`)
    await expect
      .poll(async () => dominant(await readTvCenter(orcaPage)), {
        timeout: 30_000,
        message: 'mini TV should show the red test video'
      })
      .toBe('red')

    // Live, not a still: a new color in the page reaches the TV.
    await setVideoColor(electronApp, 'rgb(0,200,0)')
    await expect
      .poll(async () => dominant(await readTvCenter(orcaPage)), {
        timeout: 15_000,
        message: 'mini TV should follow the video to green'
      })
      .toBe('green')

    // Another tab in front: the video page is hidden but the TV keeps following it.
    await openBrowserTab(orcaPage, `${origin}/other`)
    await setVideoColor(electronApp, 'rgb(0,0,255)')
    await expect
      .poll(async () => dominant(await readTvCenter(orcaPage)), {
        timeout: 20_000,
        message: 'mini TV should follow the hidden tab to blue'
      })
      .toBe('blue')
    await orcaPage.screenshot({ path: testInfo.outputPath('kin-mini-tv.png') })
  } finally {
    server.close()
  }
})
