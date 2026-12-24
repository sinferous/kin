import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const { readKinChanges, writeKinBuild, writeKinRelease } = createRequire(import.meta.url)(
  './kin-build-info.cjs'
)
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

describe('the facts of a Kin build', () => {
  let folder

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'kin-build-info-'))
    mkdirSync(join(folder, 'resources'))
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  it('keeps only the changes of Kin, in words for its user', () => {
    const log = [
      '1785000300\tfeat(kin): add events in Today',
      '1785000200\tfix(kin): the clock stops after midnight',
      '1785000100\tKin: logo opens the menu',
      '1785000000\tfeat(bots): optional project selector (#59030)',
      '1784999900\tRemove About box from app menu',
      ''
    ].join('\n')
    expect(readKinChanges(log)).toEqual([
      { at: 1785000300000, kind: 'new', text: 'Add events in Today' },
      { at: 1785000200000, kind: 'fix', text: 'The clock stops after midnight' },
      { at: 1785000100000, kind: 'new', text: 'Logo opens the menu' }
    ])
  })

  it('gives the app and its installer the same number, and removes the old facts first', async () => {
    const release = join(folder, 'Kin-Setup.json')
    writeFileSync(release, '{}')
    writeKinBuild(join(folder, 'resources'), folder)
    expect(existsSync(release)).toBe(false)

    const installer = join(folder, 'Kin-Setup.exe')
    const bytes = Buffer.from('stand-in for an installer')
    writeFileSync(installer, bytes)
    const others = [`${installer}.blockmap`, join(folder, 'latest.yml')]
    await expect(writeKinRelease({ artifactPaths: [...others, installer] })).resolves.toEqual([])

    const own = readJson(join(folder, 'resources', 'kin-build.json'))
    const next = readJson(release)
    expect(own).toEqual({ builtAt: next.builtAt, commit: next.commit, folder })
    expect(next).toMatchObject({
      file: 'Kin-Setup.exe',
      size: bytes.length,
      sha512: createHash('sha512').update(bytes).digest('hex')
    })
    expect(existsSync(`${release}.new`)).toBe(false)
  })

  it('writes nothing for a build without a Windows installer', async () => {
    await writeKinRelease({ artifactPaths: [join(folder, 'Kin.dmg')] })
    expect(existsSync(join(folder, 'Kin-Setup.json'))).toBe(false)
  })
})
