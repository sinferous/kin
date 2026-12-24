// Kin: a stand-in for an agent in a terminal. It uses no tokens. It takes a pasted task and reports
// its state as Claude's hooks do. "say:<text>" answers with the text, "ask-permission" waits, and
// "slow:<seconds>" works that long.
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const http = require('node:http')

const { env } = process
const sessionId = randomUUID()

/** Kin has a new port after a restart. The real hooks read it from this file each time too. */
function hookAddress() {
  const address = { port: env.ORCA_AGENT_HOOK_PORT, key: env.ORCA_AGENT_HOOK_TOKEN ?? '' }
  try {
    const lines = readFileSync(env.ORCA_AGENT_HOOK_ENDPOINT, 'utf8')
    address.port = /HOOK_PORT=(\d+)/.exec(lines)?.[1] ?? address.port
    address.key = /HOOK_TOKEN=(\S+)/.exec(lines)?.[1] ?? address.key
  } catch {
    // Without the file, the first address is the only one.
  }
  return address
}

function report(event) {
  const { port, key } = hookAddress()
  const body = new URLSearchParams({
    paneKey: env.ORCA_PANE_KEY ?? '',
    tabId: env.ORCA_TAB_ID ?? '',
    launchToken: env.ORCA_AGENT_LAUNCH_TOKEN ?? '',
    worktreeId: env.ORCA_WORKTREE_ID ?? '',
    env: env.ORCA_AGENT_HOOK_ENV ?? '',
    version: env.ORCA_AGENT_HOOK_VERSION ?? '',
    payload: JSON.stringify({ session_id: sessionId, cwd: process.cwd(), ...event })
  }).toString()
  return new Promise((resolve) => {
    const request = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/hook/claude',
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
          'X-Orca-Agent-Hook-Token': key
        }
      },
      (response) => {
        response.resume()
        resolve()
      }
    )
    request.on('error', resolve)
    request.end(body)
  })
}

async function work(task) {
  await report({ hook_event_name: 'UserPromptSubmit', prompt: task })
  const seconds = Number(/slow:(\d+)/.exec(task)?.[1] ?? 1)
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  if (task.includes('ask-permission')) {
    await report({
      hook_event_name: 'PermissionRequest',
      tool_name: 'Bash',
      tool_input: { command: 'npm run build' }
    })
    return
  }
  const answer = task.includes('say:') ? task.split('say:')[1].trim() : `Got: ${task}`
  process.stdout.write(`${answer}\r\n\u276f\u00a0`)
  await report({ hook_event_name: 'Stop', last_assistant_message: answer })
}

let typed = ''
process.stdin.setRawMode?.(true)
process.stdin.on('data', (data) => {
  typed += data.toString('utf8')
  if (typed.includes('\u0003')) {
    process.exit(0)
  }
  // eslint-disable-next-line no-control-regex -- the marks around a paste start with ESC
  const task = typed.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
  if (task.endsWith('\r') && task.trim()) {
    typed = ''
    process.stdout.write(`\r\n${task.trim()}\r\n`)
    void work(task.trim())
  }
})
void report({ hook_event_name: 'SessionStart', source: 'startup' })
// What Kin looks for before it pastes: paste mode, palette reports, then Claude's prompt mark.
process.stdout.write('\u001b[?2004h\u001b[?2031hStand-in agent\r\n\u276f\u00a0')
