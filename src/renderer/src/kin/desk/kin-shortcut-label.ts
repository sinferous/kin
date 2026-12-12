// Kin: the shortcut text for a keybinding action, as the user has it set (overrides included).
// Returns '' when the action has no binding, so a tooltip shows only the name.
import { getEffectiveKeybindingsForAction } from '../../../../shared/keybindings/effective'
import { formatKeybindingList } from '../../../../shared/keybindings/formatting'
import type { KeybindingActionId, KeybindingOverrides } from '../../../../shared/keybindings/types'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { useAppStateValue } from '@/store/retained-views/app-state-view'

export function kinShortcutLabel(
  actionId: KeybindingActionId,
  platform: NodeJS.Platform,
  overrides?: KeybindingOverrides
): string {
  const bindings = getEffectiveKeybindingsForAction(actionId, platform, overrides)
  return bindings.length > 0 ? formatKeybindingList(bindings, platform) : ''
}

export function useKinShortcutLabel(actionId: KeybindingActionId): string {
  const overrides = useAppStateValue((s) => s.keybindings)
  return kinShortcutLabel(actionId, getShortcutPlatform(), overrides)
}
