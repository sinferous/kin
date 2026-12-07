import { describe, expect, it } from 'vitest'
import { applyKinBrand } from './brand-name'

describe('applyKinBrand', () => {
  it('renames the product in English, fixing the article', () => {
    expect(applyKinBrand('Restart Orca to finish')).toBe('Restart Kin to finish')
    expect(applyKinBrand('Open an Orca window')).toBe('Open a Kin window')
    expect(applyKinBrand('An Orca server')).toBe('A Kin server')
    expect(applyKinBrand("Orca's settings")).toBe("Kin's settings")
  })

  it('keeps articles alone in other languages', () => {
    expect(applyKinBrand('An Orca anpassen', 'de')).toBe('An Kin anpassen')
    expect(applyKinBrand('Çalışan Orca terminalleri', 'tr')).toBe('Çalışan Kin terminalleri')
    expect(applyKinBrand('Orca는 서버를', 'ko')).toBe('Kin는 서버를')
  })

  it('leaves identifiers and other words alone', () => {
    expect(applyKinBrand('Run orca --help in ~/.orca')).toBe('Run orca --help in ~/.orca')
    expect(applyKinBrand('OrcaServer and Orcas')).toBe('OrcaServer and Orcas')
  })
})
