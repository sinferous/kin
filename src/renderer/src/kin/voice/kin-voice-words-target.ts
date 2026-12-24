// Kin voice: hands the dictation controller its next target, so words go to Kin's own collector
// instead of the focused field. DictationController asks once per start.
import type { DictationInsertionTarget } from '@/components/dictation/dictation-insertion-target'

let next: DictationInsertionTarget | null = null

export function setKinVoiceTarget(target: DictationInsertionTarget | null): void {
  next = target
}

export function takeKinVoiceTarget(): DictationInsertionTarget | null {
  const target = next
  next = null
  return target
}
