import { describe, expect, it } from 'vitest'
import { KIN_SHOW_MOBILE, shouldShowMobileButton } from './SidebarNav'

describe('sidebar Mobile item visibility', () => {
  it('stays hidden before settings load and when no choice is saved', () => {
    expect(shouldShowMobileButton(null)).toBe(false)
    expect(shouldShowMobileButton(undefined)).toBe(false)
    expect(shouldShowMobileButton({})).toBe(false)
  })

  it('follows a saved choice while Kin shows Mobile', () => {
    expect(shouldShowMobileButton({ showMobileButton: true })).toBe(KIN_SHOW_MOBILE)
    expect(shouldShowMobileButton({ showMobileButton: false })).toBe(false)
  })

  it('is hidden in Kin for now, also when the setting is on', () => {
    expect(KIN_SHOW_MOBILE).toBe(false)
    expect(shouldShowMobileButton({ showMobileButton: true })).toBe(false)
  })
})
