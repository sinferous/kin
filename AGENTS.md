# Install Kin (start here)

Kin is a personal Windows build of Orca (stablyai/orca, MIT licence, see `LICENSE`). This private repo is a squashed snapshot of the `kin` branch: one commit, no upstream history. Kin's own notes are in [`KIN.md`](KIN.md).

Companion app: **Kin Notch**, private repo `sinferous/kin-notch`, which has its own `AGENTS.md`. Install Kin first. The notch reads a local feed that Kin starts, so without Kin it shows only music.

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


## Install Kin on Mac (Apple Silicon, unsigned)

Kin on Mac has no now-playing feature (Windows only) and no Kin Notch (Windows only). The rest runs. The build runs on a GitHub Mac machine; no Mac tools are needed on your side except `gh`.

Cost: a private repo bills Mac minutes at 10x. One build takes about 20 to 40 minutes. Start one run at a time.

1. Check that Actions is on for the repo (it is off by default in this pack: `gh api repos/sinferous/kin/actions/permissions -q .enabled`). If `false`, turn it on: `gh api -X PUT repos/sinferous/kin/actions/permissions -F enabled=true`.
2. Start the build: `gh workflow run kin-mac-build.yml -R sinferous/kin`
3. Watch it: `gh run watch -R sinferous/kin` (pick the run).
4. Download the dmg: `gh run download -R sinferous/kin -n Kin-arm64-dmg -D ~/Downloads/kin-mac`
5. Open the dmg and drag Kin to Applications.
6. The app is unsigned, so macOS blocks the first start. Run `xattr -dr com.apple.quarantine /Applications/Kin.app`, then open Kin. Or right-click Kin, choose Open, then Open again.
7. Done when: the Kin window opens with the top bar and the Today column.

Uninstall: drag Kin from Applications to the Bin. Data stays in `~/Library/Application Support/Kin`; delete it only if asked.

The Mac build only works from `.github/workflows/kin-mac-build.yml`. This pack removed Orca's own workflows, because they ran on a timer in a private repo and used up minutes. Do the same on the next snapshot.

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
