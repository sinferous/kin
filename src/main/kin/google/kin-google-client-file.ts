// Kin: reads the Google app file that the person downloads. No Electron here, so it can be tested.

/** Google "Desktop app" OAuth client file: client id and secret, or why it isn't one. */
export function parseGoogleClientFile(
  text: string
): { ok: true; clientId: string; clientSecret: string } | { ok: false; message: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, message: 'That file is not a Google app file (it is not JSON).' }
  }
  const root = parsed as { installed?: Record<string, unknown>; web?: unknown }
  if (!root || typeof root !== 'object') {
    return { ok: false, message: 'That file is not a Google app file.' }
  }
  if (!root.installed) {
    return {
      ok: false,
      message: root.web
        ? 'This is a "Web application" client. Create a "Desktop app" client and download its file.'
        : 'That file is not a Google app file. Download the JSON of a "Desktop app" OAuth client.'
    }
  }
  const clientId = root.installed.client_id
  const clientSecret = root.installed.client_secret
  if (typeof clientId !== 'string' || !clientId.endsWith('.apps.googleusercontent.com')) {
    return { ok: false, message: 'The file has no Google client id.' }
  }
  if (typeof clientSecret !== 'string' || clientSecret.length === 0) {
    return { ok: false, message: 'The file has no client secret.' }
  }
  return { ok: true, clientId, clientSecret }
}
