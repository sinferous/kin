// Kin: each installer build writes its facts, so that an installed Kin finds a newer build.
// afterPack puts kin-build.json in the app. The last step puts Kin-Setup.json next to the installer.
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createReadStream, renameSync, rmSync, statSync, writeFileSync } = require('node:fs')
const { basename, dirname, join } = require('node:path')

const OWN_FILE = 'kin-build.json'
const RELEASE_FILE = 'Kin-Setup.json'
const REPO = join(__dirname, '..', '..', '..')

// The time of the build is its number: the version of upstream stays the same for many Kin builds.
const builtAt = Date.now()

function git(args) {
  try {
    return execFileSync('git', args, { cwd: REPO, encoding: 'utf8', windowsHide: true }).trim()
  } catch {
    // A copy of the source without git still makes an installer.
    return ''
  }
}

const readCommit = () => git(['rev-parse', '--short=12', 'HEAD']) || 'unknown'

/** One line of the log: seconds, tab, subject. Null: not a change of Kin for its user. */
function readKinChange(line) {
  const match = /^(\d+)\t(?:(feat|fix)\(kin\)|Kin): (.+)$/.exec(line)
  if (!match) {
    return null
  }
  const [, seconds, kind, text] = match
  return {
    at: Number(seconds) * 1000,
    kind: kind === 'fix' ? 'fix' : 'new',
    text: `${text[0].toUpperCase()}${text.slice(1)}`
  }
}

function readKinChanges(log) {
  return log
    .split('\n')
    .map(readKinChange)
    .filter((change) => change !== null)
}

async function sha512Of(file) {
  const hash = createHash('sha512')
  for await (const part of createReadStream(file)) {
    hash.update(part)
  }
  return hash.digest('hex')
}

/** For afterPack: the app knows its own build, and where the next one appears. */
function writeKinBuild(resourcesDir, outDir) {
  // The facts of the last build are wrong from now on: its installer is about to be replaced.
  rmSync(join(outDir, RELEASE_FILE), { force: true })
  writeFileSync(
    join(resourcesDir, OWN_FILE),
    `${JSON.stringify({ builtAt, commit: readCommit(), folder: outDir })}\n`
  )
}

/** For afterAllArtifactBuild. The file comes last and in one move: when it is there, the installer is complete. */
async function writeKinRelease({ artifactPaths }) {
  const installer = artifactPaths.find((file) => file.endsWith('.exe'))
  if (!installer) {
    return []
  }
  const target = join(dirname(installer), RELEASE_FILE)
  const facts = {
    builtAt,
    commit: readCommit(),
    file: basename(installer),
    size: statSync(installer).size,
    sha512: await sha512Of(installer),
    changes: readKinChanges(git(['log', '-n', '200', '--first-parent', '--format=%ct%x09%s']))
  }
  writeFileSync(`${target}.new`, `${JSON.stringify(facts, null, 2)}\n`)
  renameSync(`${target}.new`, target)
  return []
}

module.exports = { readKinChanges, writeKinBuild, writeKinRelease }
