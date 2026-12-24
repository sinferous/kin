// Kin review tray: reads the checks that Iris saved, and tells the windows when there is a new one.
import { open, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { WebContents } from 'electron'
import {
  KIN_REVIEW_CHANNELS,
  parseKinReviewHistory,
  type KinReviewCheck
} from '../../../shared/kin/kin-review'

const POLL_MS = 4000
/** Some thousand checks: more than a week of work. */
const MAX_BYTES = 1024 * 1024

const viewers = new Set<WebContents>()
let timer: NodeJS.Timeout | null = null
let mark = ''

function historyFile(): string {
  return path.join(os.homedir(), '.claude', 'iris', 'state', 'history.jsonl')
}

export async function readKinReviewChecks(file = historyFile()): Promise<KinReviewCheck[]> {
  try {
    const handle = await open(file, 'r')
    try {
      const { size } = await handle.stat()
      const start = Math.max(0, size - MAX_BYTES)
      const buffer = Buffer.alloc(size - start)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, start)
      // A cut first line is not valid and falls out in the parser.
      return parseKinReviewHistory(buffer.toString('utf8', 0, bytesRead))
    } finally {
      await handle.close()
    }
  } catch (error) {
    // No Iris on this PC: nothing to review.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[kin-review] could not read the checks:', error)
    }
    return []
  }
}

async function fileMark(): Promise<string> {
  const info = await stat(historyFile()).catch(() => null)
  return info ? `${info.size}|${info.mtimeMs}` : ''
}

async function poll(): Promise<void> {
  const next = await fileMark()
  if (next === mark) {
    return
  }
  mark = next
  const checks = await readKinReviewChecks()
  for (const viewer of viewers) {
    viewer.send(KIN_REVIEW_CHANNELS.update, checks)
  }
}

export async function listKinReviewChecks(sender: WebContents): Promise<KinReviewCheck[]> {
  if (!viewers.has(sender)) {
    viewers.add(sender)
    sender.once('destroyed', () => {
      viewers.delete(sender)
      if (viewers.size === 0 && timer) {
        clearInterval(timer)
        timer = null
      }
    })
  }
  if (!timer) {
    mark = await fileMark()
    timer ??= setInterval(() => void poll(), POLL_MS)
    timer.unref()
  }
  return readKinReviewChecks()
}
