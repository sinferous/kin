# Install Kin (start here)

Kin is a personal build of Orca (stablyai/orca, MIT licence, see `LICENSE`) for Windows and for Macs with Apple Silicon. This repo is a snapshot of the `kin` branch without the upstream history. Kin's own notes are in [`KIN.md`](KIN.md).

Companion app: **Kin Notch**, repo `sinferous/kin-notch`. It reads a local feed that Kin starts, so without Kin it shows only music.

- On a **Mac**, follow "Install or update on a Mac". It takes a few minutes and builds nothing.
- On **Windows**, follow "Install on Windows". It builds Kin from this repo.

# Install or update on a Mac

For Apple Silicon (M1 or later) and macOS 13.4 or later. No GitHub account, administrator password or developer tools are necessary. The same steps update Kin. The data of the user stays.

1. Tell the user, and wait for a yes: "Kin and Kin Notch have no paid Apple signature, so macOS can not check who made them. The script compares each download with its published checksum, removes the download mark of macOS, and copies both apps to /Applications."
2. Get the script and read it before you run it:

   ```bash
   curl -fsSL -o /tmp/install-mac.sh https://raw.githubusercontent.com/sinferous/kin/main/install-mac.sh
   cat /tmp/install-mac.sh
   ```

3. If Kin is open, ask the user to quit it (Cmd+Q). The script never closes Kin. Do not run the script from a terminal in Kin.
4. Run it. It installs and opens both apps. `kin` or `notch` after the name installs only that app.

   ```bash
   bash /tmp/install-mac.sh
   ```

   If it prints `STOPPED:`, tell the user the reason. Do not go around a wrong checksum.

5. Tell the user what macOS asks for, because only the user can allow it:
   - **Microphone**, the first time that they talk to Kin.
   - **Keychain** ("Kin wants to use your confidential information"): Always Allow. Kin keeps the Google sign-in there.
   - **Automation**, for Kin Notch: control of Spotify, Music, Chrome or Safari. For music in a browser, also turn on "Allow JavaScript from Apple Events" in the browser.
   - After an update, macOS can ask again.

**Done when:**

- The script prints `DONE`, and `/Applications/Kin.app` and `/Applications/Kin Notch.app` exist.
- The Kin window opens with the Kin top bar and the Today column, and a black pill shows at the top centre of the screen.
- While Kin runs, `~/Library/Application Support/Kin/notch-feed.json` exists. Check only that it exists. Never print or copy it: it holds a secret.

**Then, for the voice:** Kin Settings, Voice: turn on Voice, choose a speech model, and download Piper. Ctrl+Shift+Space talks to the last chat from each app.

**Not on a Mac:** Kin itself does not show what is playing; the notch does, without covers, and without next or previous for browser tabs. There is no update button in Kin; run these steps again. The notch does not hide for fullscreen apps.

**Uninstall:** quit both apps and move them from Applications to the Bin. In System Settings, General, Login Items, remove Kin Notch. The data is in `~/Library/Application Support/Kin`; delete it only if the user asks.

**To make a new Mac release** (owner only): `gh workflow run kin-mac-build.yml -R sinferous/kin`. The run tests, builds, installs and starts Kin on a GitHub Mac. Then publish the two files of the artifact `Kin-arm64-dmg` in a release that is not a pre-release: the script always takes the latest one.

# Install on Windows

## Rules for the installing agent

- Windows 10 or 11, x64 only.
- Before `pnpm install` and before the build, check free RAM with `(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB`. You need at least 6 GB free and usage under 80%. Run one heavy job at a time.
- Run the installer from a normal PowerShell or cmd window, never from a terminal inside Kin: the installer closes Kin.
- Never print, copy or upload `%LOCALAPPDATA%\Kin\notch-feed.json` or `%APPDATA%\Kin\kin\google-calendar.bin`. Both hold secrets.

## Prerequisites

| Tool | Tested version | Check |
| --- | --- | --- |
| Git | 2.55 | `git --version` |
| GitHub CLI, signed in with access to `sinferous/kin` | 2.105 | `gh auth status` |
| Node.js | 24 (24.18.0) | `node -v` |
| pnpm | 12.18.0 (the `packageManager` in `package.json`) | `pnpm -v` |
| Python 3 | 3.14 | `python --version` |
| Visual Studio 2022 Build Tools, workload "Desktop development with C++" | 17.x | `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` exists |

pnpm: run `npm install -g pnpm@12.18.0`. On Windows, `corepack enable` fails with `EPERM` outside an elevated shell.

## Steps

1. Allow long paths, then clone (about 43,000 files):

   ```powershell
   git config --global core.longpaths true
   gh repo clone sinferous/kin J:\Work\Kin
   cd J:\Work\Kin
   ```

   Any folder works. The steps below run from the repo root.

2. Install dependencies. This compiles native modules and takes several minutes:

   ```powershell
   pnpm install
   ```

3. Build the installer from **cmd** (not PowerShell). VsDevCmd must run first: without it, packaging can fail with `spawnSync C:\WINDOWS\System32\cl.exe ENOENT`, because the toolchain check skips some Build Tools versions.

   ```bat
   call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64
   pnpm run build:desktop
   pnpm run ensure:electron-runtime
   pnpm exec electron-builder --config config/electron-builder.config.cjs --win
   ```

   Output: `dist\Kin-Setup.exe`.

4. Install: close Kin if it runs, then run `dist\Kin-Setup.exe`. It installs per user to `%LOCALAPPDATA%\Programs\orca\Kin.exe`. The folder keeps upstream's name; the app is Kin (`appId local.kin.app`), so it runs beside an installed Orca.

5. Start Kin from the Start menu ("Kin").

## Verify (done when)

- `Test-Path "$env:LOCALAPPDATA\Programs\orca\Kin.exe"` is `True`.
- The Kin window opens with the Kin top bar and the Today column.
- While Kin runs, `Test-Path "$env:LOCALAPPDATA\Kin\notch-feed.json"` is `True`. Check that it exists only; never print it.


## Optional

- **Google Calendar:** each person uses their own Google app. Follow "Google Calendar" in `KIN.md`.
- **Dev run without installing:** `$env:ORCA_DEV_USER_DATA_PATH = 'J:\Work\kin-profile'; pnpm dev`. Use its own profile folder, never the installed app's.
- **Kin Notch:** after Kin works, install `sinferous/kin-notch` (see its `AGENTS.md`).

## Uninstall

Settings > Apps > Installed apps > Kin > Uninstall. Kin's data stays in `%APPDATA%\Kin`; delete that folder only if the user asks.

---

# Working on this code

The rules below are upstream Orca's contributor rules, and they apply to Kin too. Kin-only notes (where Kin code lives, the upstream files Kin changes, pulling upstream) are in [`KIN.md`](KIN.md).

# Never steal focus

- Run tests and agent-launched apps with `ORCA_BACKGROUND_LAUNCH=1`. Never show, focus or activate windows on the user's desktop; use CDP screenshots of hidden renderers.

# Checks

- Gate: `pnpm check:changed` runs format, lint, typecheck and the tests your change affects. Run it once when done. Never `--no-verify`.
- **While iterating**: run only what you touched: `pnpm test <file.test.ts> --maxWorkers=2`, `pnpm tc:node|tc:web|tc:cli`, `pnpm exec oxlint <files>`, `pnpm exec oxfmt --write <files>`. Transitive tests and the full suite are CI's job ([details](.github/CONTRIBUTING.md#targeting-local-tests)).

# Repo Rules

- **Tests are the exception.** Prove a change by running it (app via CDP screenshot, CLI, script), not by committing a test. Commit one only for logic where a silent regression is costly: parsers/codecs/round-trips, security boundaries (escaping, path traversal, auth, crypto), persistence/migrations/data loss, concurrency or state-machine invariants, cross-platform paths. It must call real code with minimal mocks, hardcode its expectations, and fail if the fix is reverted; prefer one invariant over many examples. Never test UI behavior ("button does X"), wiring/IPC glue, mock calls, copy, constants, or timing. Critical user flows belong in the golden E2E journeys (`tests/e2e/golden-journeys`), not unit tests. Delete low-value tests you touch instead of updating them. Perf contracts: `*.performance.test.*` only ([rules](./docs/agents-md-refs/test-antipatterns.md#perf-contracts)); more in [anti-patterns](./docs/agents-md-refs/test-antipatterns.md).

# Design System

All UI work — layout, color, typography, spacing, component selection, UX behavior — must follow [`docs/STYLEGUIDE.md`](./docs/STYLEGUIDE.md). Use the tokens defined in `src/renderer/src/assets/main.css` (the canonical source) and the shadcn primitives in `src/renderer/src/components/ui/`. Don't invent new color values, font sizes, or shadow tiers when a documented one already covers the role.

# Electron UI Validation

- Always run tests and agent-launched apps in the background with `ORCA_BACKGROUND_LAUNCH=1`.
- Never steal monitor focus or reveal test windows: no `show()`, `showInactive()`, `bringToFront()`, `app.focus()`, or OS activation. Use CDP screenshots of hidden renderers.
- Keep native-focus and visible-window tests paused on the user's desktop; run them on an isolated display or CI.
- Rebuild modified launch-policy code before running an app (stale build wrappers are not safe).
- Use the `$electron` skill and Playwright CDP for rendered Orca UI checks. Do not use computer-use for Orca UI validation.
- Rendered UI E2E checks need an explicit, reproducible viewport and state.
- Screenshot presentational components without Electron: `pnpm fixtures:shot <id>` ([fixtures](docs/agents-md-refs/component-fixtures.md)).
- Screenshots/GIFs: dev build with seeded data, fixtures or mockups only; never real data.

# Code Style

## Avoid Comments

- Only use when code does not describe
- BE CONCISE. 1 LINE if possible (why not how)

# First Class Citizens

Every change must consider these areas:

1. Cross-Platform Support (mac/linux/windows)
   - Guard platform-specific behavior at runtime; use platform-aware shortcuts, paths, and existing process wrappers. Before changing platform-specific code, processes, shells, shortcuts, paths, or native modules, read [`docs/agents-md-refs/cross-platform-support.md`](./docs/agents-md-refs/cross-platform-support.md).
2. Remote hosts
   - Features should work locally and on remote hosts
3. Mobile
4. Folder Workspaces
   - Don't assume every workspace is a git worktree.

# Footguns

## Git / GitHub

If changing code around `git`, `gh`, source-control, or review behavior read [`docs/agents-md-refs/git-workflow.md`](./docs/agents-md-refs/git-workflow.md).
