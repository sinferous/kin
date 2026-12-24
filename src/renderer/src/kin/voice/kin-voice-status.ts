// Kin voice: the settings as the main process has them, shared by the top bar, the settings page
// and the voice itself.
import { create } from 'zustand'
import type { KinVoiceSettings, KinVoiceStatus } from '../../../../shared/kin/kin-voice-types'

type KinVoiceStatusStore = { status: KinVoiceStatus | null }

export const useKinVoiceStatus = create<KinVoiceStatusStore>(() => ({ status: null }))

function keep(status: KinVoiceStatus): KinVoiceStatus {
  useKinVoiceStatus.setState({ status })
  return status
}

export async function loadKinVoiceStatus(): Promise<KinVoiceStatus | null> {
  const api = window.api?.kin?.voice
  return api ? keep(await api.settings()) : null
}

export async function changeKinVoiceSettings(change: Partial<KinVoiceSettings>): Promise<void> {
  const api = window.api?.kin?.voice
  if (api) {
    keep(await api.change(change))
  }
}

export async function pickKinVoiceNameFolder(): Promise<void> {
  const api = window.api?.kin?.voice
  if (api) {
    keep(await api.pickFolder())
  }
}
