import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readKinReviewChecks } from './kin-review-service'

const folder = mkdtempSync(path.join(os.tmpdir(), 'kin-review-'))
const file = path.join(folder, 'history.jsonl')
const row = (n: number): string =>
  `${JSON.stringify({ time: '2026-12-24 11:00', files: [`C:/ü/${n}.png`], verdict: 'PASS', problems: [], round: 1, session: 's' })}\n`

afterEach(() => rmSync(file, { force: true }))

describe('reading the checks of Iris', () => {
  it('gives nothing when Iris is not on this PC', async () => {
    expect(await readKinReviewChecks(file)).toEqual([])
  })

  it('reads only the end of a very long history', async () => {
    const all = Array.from({ length: 12_000 }, (_, i) => row(i)).join('')
    writeFileSync(file, all)
    const checks = await readKinReviewChecks(file)
    expect(all.length).toBeGreaterThan(1024 * 1024)
    expect(checks.length).toBeLessThan(12_000)
    expect(checks.at(-1)?.files).toEqual(['C:/ü/11999.png'])
  })
})
