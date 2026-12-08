import { describe, expect, it } from 'vitest'
import { createGpuAccelerationAboutPanelOptions } from './gpu-acceleration-about-panel'

const base = {
  appName: 'Kin',
  appVersion: '1.4.214',
  gpuFallbackActive: false,
  gpuFeatureStatus: { gpu_compositing: 'enabled' }
}

describe('About panel (Kin)', () => {
  it('shows Kin, the byline and the GPU line on Windows', () => {
    const options = createGpuAccelerationAboutPanelOptions({
      ...base,
      platform: 'win32',
      byline: 'by sinferous'
    })
    expect(options.applicationName).toBe('Kin')
    expect(options.applicationVersion).toBe('1.4.214')
    expect(options.credits).toBe('by sinferous\nGPU acceleration: Enabled')
  })

  it('puts the text in copyright on Linux', () => {
    const options = createGpuAccelerationAboutPanelOptions({
      ...base,
      platform: 'linux',
      byline: 'by sinferous'
    })
    expect(options.copyright).toBe('by sinferous\nGPU acceleration: Enabled')
    expect(options.credits).toBeUndefined()
  })

  it('shows only the GPU line without a byline', () => {
    const options = createGpuAccelerationAboutPanelOptions({
      ...base,
      platform: 'win32'
    })
    expect(options.credits).toBe('GPU acceleration: Enabled')
  })
})
