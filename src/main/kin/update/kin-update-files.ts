// Kin: the two files of a build. One is inside the app: its own facts. The other one is next to
// the installer: the facts of the newest build.
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'

const RELEASE_FILE = 'Kin-Setup.json'
const MOST_BYTES = 512 * 1024

const build = { builtAt: z.number().int().positive(), commit: z.string().max(64) }

const ownSchema = z.object({ ...build, folder: z.string() })

const releaseSchema = z.object({
  ...build,
  // A plain name: the installer is in the same folder as its facts.
  file: z.string().regex(/^[\w-][\w.-]*\.exe$/i),
  size: z.number().int().positive(),
  sha512: z.string().regex(/^[0-9a-f]{128}$/),
  changes: z
    .array(z.object({ at: z.number(), kind: z.enum(['new', 'fix']), text: z.string().max(400) }))
    .max(500)
})

export type KinOwnBuild = z.infer<typeof ownSchema>
export type KinRelease = z.infer<typeof releaseSchema>

async function readFacts<T>(file: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    if ((await stat(file)).size > MOST_BYTES) {
      return null
    }
    const parsed = schema.safeParse(JSON.parse(await readFile(file, 'utf8')))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export const readKinOwnBuild = (file: string): Promise<KinOwnBuild | null> =>
  readFacts(file, ownSchema)

export const readKinRelease = (folder: string): Promise<KinRelease | null> =>
  readFacts(path.join(folder, RELEASE_FILE), releaseSchema)

/** Changes when a build writes new facts. Empty: there are none. */
export async function kinReleaseStamp(folder: string): Promise<string> {
  try {
    const facts = await stat(path.join(folder, RELEASE_FILE))
    return `${facts.mtimeMs}:${facts.size}`
  } catch {
    return ''
  }
}

export async function isKinFolder(folder: string): Promise<boolean> {
  try {
    return (await stat(folder)).isDirectory()
  } catch {
    return false
  }
}
