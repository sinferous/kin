// Kin night queue: keeps the list on the disk, and the PC awake while the queue runs.
import { freemem, totalmem } from 'node:os'
import {
  isKinNightActive,
  kinNightAfterRestart,
  readKinNight,
  type KinNight,
  type KinNightRam
} from '../../../shared/kin/kin-night-queue'
import { holdPowerSaveBlocker } from '../../power/power-save-blocker-hold'
import { readKinJson, writeKinJson } from '../kin-json-file'

const FILE = 'night.json'
const GB = 1024 ** 3
/** A chat with its tools needs this much; a small PC gives a part of what it has. */
const RAM_FOR_CHAT = 6 * GB
const RAM_PART = 0.2

let night: KinNight | null = null
let letSleep: (() => void) | null = null

/** The first call after a start of Kin ends a run that was open. A reload of the window does not. */
export function loadKinNight(): KinNight {
  night ??= kinNightAfterRestart(readKinNight(readKinJson(FILE)), Date.now())
  return night
}

export function saveKinNight(value: unknown): void {
  night = readKinNight(value)
  const active = isKinNightActive(night)
  if (active && !letSleep) {
    letSleep = holdPowerSaveBlocker('prevent-app-suspension')
  } else if (!active && letSleep) {
    letSleep()
    letSleep = null
  }
  writeKinJson(FILE, night)
}

/** Null on a Mac: there the free memory does not include the file cache, so it is always low. */
export function kinNightRam(
  platform = process.platform,
  free = freemem(),
  total = totalmem()
): KinNightRam | null {
  return platform === 'darwin'
    ? null
    : { free, needed: Math.min(RAM_FOR_CHAT, Math.round(total * RAM_PART)) }
}
