import { describe, expect, it } from 'vitest'
import { parseGoogleClientFile } from './kin-google-client-file'

describe('parseGoogleClientFile', () => {
  it('accepts a desktop app file', () => {
    const file = JSON.stringify({
      installed: { client_id: '123-abc.apps.googleusercontent.com', client_secret: 'TEST-ONLY' }
    })
    expect(parseGoogleClientFile(file)).toMatchObject({
      ok: true,
      clientId: '123-abc.apps.googleusercontent.com'
    })
  })

  it('explains a web client and junk', () => {
    expect(parseGoogleClientFile(JSON.stringify({ web: {} }))).toMatchObject({ ok: false })
    expect(parseGoogleClientFile('nope')).toMatchObject({ ok: false })
  })
})
