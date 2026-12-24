// Kin review tray, for the screen tests: made-up designs that Iris checked.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication } from '@stablyai/playwright-test'

export const SESSION = '0f0e0d0c-1111-4222-8333-444455556666'
const PICTURES = ['mobile/assets/icon.png', 'docs/site/public/docs/privacy-toggle.png']
export const PROBLEM = 'The date is 14 px high. Correction: make it 28 px.'
export const OTHER_PROBLEM = 'The logo is cut on the left side.'

/** Writes what Iris writes, in the made-up home folder of the test. */
export async function irisChecked(app: ElectronApplication): Promise<void> {
  const home = await app.evaluate(({ app: electron }) => electron.getPath('home'))
  const folder = path.join(home, 'designs')
  const state = path.join(home, '.claude', 'iris', 'state')
  mkdirSync(folder, { recursive: true })
  mkdirSync(state, { recursive: true })
  const files = PICTURES.map((source, i) => {
    const file = path.join(folder, `cover-${i + 1}.png`)
    copyFileSync(path.resolve(source), file)
    return file
  })
  const minute = (ago: number): string => {
    const at = new Date(Date.now() - ago * 60_000)
    const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
    return local.toISOString().slice(0, 16).replace('T', ' ')
  }
  const rows = [
    {
      time: minute(9),
      files,
      verdict: 'FIX',
      problems: [`design1, ${PROBLEM}`, `design2, ${OTHER_PROBLEM}`],
      round: 3,
      session: SESSION
    },
    {
      time: minute(4),
      files: [path.join(folder, 'moved.png')],
      verdict: 'PASS',
      problems: [],
      round: 1,
      session: 'a-chat-that-is-closed'
    }
  ]
  writeFileSync(
    path.join(state, 'history.jsonl'),
    `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`
  )
}
