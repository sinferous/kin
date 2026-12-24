// Kin: checks an installed Kin on a clean Mac (the GitHub build machine). It starts the app, takes
// pictures, downloads the Piper voice and lets it make a sentence. Never run it on the Mac of a
// person: it uses the real profile folder.
// Usage: node config/scripts/kin/check-mac-app.mjs <folder for the pictures>
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const out = process.argv[2] ?? 'mac-check'
const PORT = 9533
const failures = []

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) {
    failures.push(name)
  }
}

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`)
    } catch {
      await wait(1000)
    }
  }
  throw new Error('Kin did not start in a minute.')
}

async function mainPage(browser) {
  for (let i = 0; i < 60; i++) {
    for (const page of browser.contexts().flatMap((context) => context.pages())) {
      if (await page.evaluate(() => Boolean(window.api?.kin?.voice)).catch(() => false)) {
        return page
      }
    }
    await wait(1000)
  }
  throw new Error('The Kin window did not come in a minute.')
}

mkdirSync(out, { recursive: true })
const kin = spawn('/Applications/Kin.app/Contents/MacOS/Kin', [`--remote-debugging-port=${PORT}`], {
  stdio: 'inherit'
})
try {
  const browser = await connect()
  const page = await mainPage(browser)
  await wait(5000)
  await page.screenshot({ path: join(out, 'kin-first-start.png') })
  check('the Kin window opens', true, await page.title())
  const bar = await page.locator('[data-kin-topbar]').count()
  console.log(`INFO  Kin top bar on the first screen: ${bar}`)

  const voice = await page.evaluate(() => window.api.kin.voice.settings())
  check('the voice key is ready', voice.keyReady === true, voice.settings.key)
  check('the read-aloud key is ready', voice.readKeyReady === true, voice.settings.readKey)
  check(
    'the feed for Kin Notch is there',
    existsSync(join(homedir(), 'Library', 'Application Support', 'Kin', 'notch-feed.json'))
  )

  const piper = await page.evaluate(() => window.api.kin.voice.installPiper())
  check('Piper downloads', piper.step === 'ready', JSON.stringify(piper))
  const sound = await page.evaluate(async () => {
    const made = await window.api.kin.voice.piperSay('Kin finished the page for the open day.')
    return made && { seconds: made.samples.length / made.rate, peak: Math.max(...made.samples) }
  })
  check('Piper speaks', Boolean(sound && sound.seconds > 1 && sound.peak > 0.05), JSON.stringify(sound))
  await page.screenshot({ path: join(out, 'kin-end.png') })
} catch (error) {
  check('the check ran to its end', false, String(error))
} finally {
  kin.kill()
}
console.log(failures.length === 0 ? 'ALL PASS' : `FAILED: ${failures.join(', ')}`)
process.exit(failures.length === 0 ? 0 : 1)
