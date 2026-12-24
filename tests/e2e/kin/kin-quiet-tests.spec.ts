// Kin: a screen test must not disturb the person at this PC: no pop-up, no system-wide key.
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { waitForSessionReady } from '../desktop/renderer-probes/store'

test('a test Kin shows no pop-ups and takes no system-wide key', async ({
  electronApp,
  orcaPage
}) => {
  await waitForSessionReady(orcaPage)
  const seen = await electronApp.evaluate(async ({ globalShortcut, Notification }) => {
    const popUp = new Notification({ title: 'Kin test', body: 'Nobody must see this.' })
    const shown = await new Promise<boolean>((resolve) => {
      popUp.once('show', () => resolve(true))
      popUp.show()
      setTimeout(() => resolve(false), 2000)
    })
    popUp.close()
    return { shown, key: globalShortcut.isRegistered('Control+Shift+Space') }
  })
  expect(seen).toEqual({ shown: false, key: false })
})
