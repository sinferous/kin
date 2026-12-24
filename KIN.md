# Kin

Kin is a personal build of Orca (stablyai/orca, MIT) for Windows and Apple Silicon.
The `kin` branch holds every Kin change; `main` mirrors upstream.

## Run and check

```sh
# dev, with its own profile folder (never the installed app's)
ORCA_DEV_USER_DATA_PATH=J:/Work/kin-profile pnpm dev

# type checks, all projects (3 GB of memory; plain `tsc` needs 22 GB for the main process)
pnpm run typecheck

# Kin tests
node node_modules/vitest/vitest.mjs run --config config/vitest.config.ts src/main/kin src/shared/kin src/renderer/src/kin config/scripts/kin

# screen tests: they build Kin and use a new profile for each test (SKIP_BUILD=1 keeps the last build)
npx playwright test --config tests/playwright.config.ts --project=electron-headless tests/e2e/kin --workers 1
```

The screen test `kin-looks.spec.ts` takes a picture of each Kin screen, in both themes and two window sizes, and fails on
cut, covered, overlapping or faint text. Add each new screen there. The tests never use the real Google: a stand-in server
(`src/main/kin/google/testing/`) takes its place through `KIN_GOOGLE_STAND_IN`, which a packaged Kin ignores.

electron-vite reloads the renderer on save, but not the main process: restart dev after a change in `src/main`.

## Where Kin lives

Kin code is in its own folders, so upstream merges rarely touch it:

- `src/main/kin/` (one folder for each feature, IPC in `register-kin-handlers.ts`), `src/preload/api/kin/`, `src/shared/kin/`,
  `src/renderer/src/kin/`, `resources/kin/media-sessions.ps1`

Kin data on disk (in the profile folder, `userData/kin/`):

- `reminders.json`: reminders and deadlines
- `google-calendar.bin`: the Google app and sign-in, encrypted by Windows (safeStorage, DPAPI); never copy it off the PC
- `calendar-alerts.json`: which meeting alerts already showed (no secrets)
- `voice.json`: the voice settings; `piper/`: the downloaded voice
- `night.json`: the tasks for the night and their results
- `presence.json`: when the user was last here, for the morning card
- `update.json`: the folder with new builds; `update/`: the checked copy of an installer

## Kin logo

The split-leaf chevron mark and the KIN wordmark, traced from the user's logo (2026-12-07). Sources: `resources/kin/kin-mark.svg`, `resources/kin/kin-logo.svg`. In the app every use goes through `src/renderer/src/kin/KinMark.tsx` (`variant` mark or lockup, `tone` tile). App icons are a rounded tile with the mark: black (default, `icon.png`), cream (`app-icons/orca-watercolor*.png`), cobalt (`app-icons/orca-blue.png`); the file names stay upstream's.

## Kin player

The Today column's player (`src/renderer/src/kin/player/`) is one Orca browser page, made through the
Browser pane's own path (`window.api.browser.preparePageAttach`, page id `kin-player`, the default
browser profile), so logins are shared and the guest rules are upstream's. It is never unmounted:
it sits over the TV screen while the column shows, and waits off-screen, still playing, while it is
closed. The TV shows only the video: an inserted style hides the rest of the YouTube page and turns
scrolling off, and a link away from a video goes back. Searches run in main
(`src/main/kin/player/`, the browser profile's session) and list their videos under the TV.

## Upstream files Kin changes

Merge conflicts can only happen in these. Keep each change small and marked with a `Kin` comment.

| File                                                                                                                | Why                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `config/electron-builder.config.cjs`, `package.json`                                                                | name Kin, appId `local.kin.app` (runs beside installed Orca)                                                                      |
| `resources/` icons and `logo.svg`, `src/renderer/src/assets/app-icons/*.webp`                                       | Kin mark (leaf chevron + KIN, source `resources/kin/kin-logo.svg`); icons: Kin black, cream, cobalt                               |
| `src/renderer/*.html`, `src/renderer/web-index.html`                                                                | window title                                                                                                                      |
| `src/shared/i18n/orca-i18n-instance.ts`                                                                             | registers the brand swap (`src/shared/kin/brand-name.ts`): "Orca" shows as "Kin" at display time, so locale files stay upstream's |
| `src/main/updater/lifecycle/updater-setup.ts`, `main-window-updater.ts`                                             | updater off                                                                                                                       |
| `src/main/telemetry/client.ts`                                                                                      | PostHog off                                                                                                                       |
| `src/main/tray/system-tray.ts`                                                                                      | tray name                                                                                                                         |
| `src/shared/app-lifecycle/identity/app-icon.ts`                                                                     | app icon choices renamed (Kin cobalt, ink, paper)                                                                                 |
| `src/main/ipc/register-core-handlers/register-core-handlers.ts`, `src/preload/index.ts`, `src/preload/api-types.ts` | Kin IPC and `window.api.kin`                                                                                                      |
| `src/renderer/src/app-shell/AppWorkspaceShell.tsx`                                                                  | Kin top bar, Today column, "For you" panel and sidebar rail around the workspace                                                  |
| `src/renderer/src/components/sidebar/chrome/SidebarNav.tsx`                                                         | `data-kin-sidebar-search`: the Kin theme hides this Search row (the top bar has Search)                                           |
| `src/renderer/src/components/sidebar/SidebarSectionHeader.tsx`                                                      | `data-kin-section-actions`: the Kin theme shows header icons on hover only                                                        |
| `src/renderer/src/components/app-rail/app-rail-layout.ts`                                                           | app rail off                                                                                                                      |
| `src/renderer/src/store/slices/ui/ui-slice-hydration-actions.ts`                                                    | side panels closed on first start                                                                                                 |
| `src/renderer/src/lib/bots-enabled.ts`                                                                              | Bots hidden                                                                                                                       |
| `src/renderer/src/components/native-chat/composer/controls/NativeChatComposerActions.tsx`                           | Pane button                                                                                                                       |
| `src/renderer/src/main.tsx`, `popout.tsx`, `space.tsx`, `web/main.tsx`                                              | load the Kin theme CSS                                                                                                            |
| `src/renderer/src/assets/main.css`                                                                                  | cobalt brand mark and focus ring                                                                                                  |
| onboarding, help menu, settings logo, stats share card, mobile home slide                                           | Kin name and mark where the brand is drawn, not translated                                                                        |
| `src/shared/settings/default-global-settings.ts`                                                                    | Bots off by default                                                                                                               |
| `src/main/ipc/speech.ts`                                                                                            | adds the names from your notes to the dictation word list (Kin voice)                                                             |
| `config/build-plugins/main-build-entry-points.ts`, `plain-node-entry-guard.ts`, `config/knip.json`                  | the process that makes the sound of the Piper voice                                                                               |
| `src/renderer/src/components/dictation/DictationController.tsx`, `dictation-insertion-target.ts`                    | words of a Kin voice message go to the last chat, not to the focused field                                                        |
| `src/renderer/src/components/settings/voice/VoicePane.tsx`                                                          | shows the Kin voice settings                                                                                                      |

| `src/main/ipc/app.ts`, `src/main/startup/main-window/main-window-actions.ts` | the restart of the one-click update starts the installer |
| `src/renderer/src/components/settings/general/GeneralPane.tsx` | shows the "Kin updates" settings in place of upstream's update settings |
| `src/main/star-nag/service.ts`, `landing-github-star-state.ts` | no request for a GitHub star, no star button |
| `src/renderer/src/components/floating-terminal/trigger/FloatingTerminalToggleButton.tsx` | the round button stays beside the open Today column |

The list comes from `git diff --stat upstream/main..kin -- . ':!src/**/kin/**' ':!resources/kin/**'`. Run it after each merge and update this table.

## Pull upstream changes

Once a month, or when upstream ships something wanted:

1. Commit or stash Kin work. Check RAM first (an install and a build are heavy).
2. `git fetch upstream` (fetches only upstream `main`).
3. `git checkout main && git merge --ff-only upstream/main`
4. `git checkout kin && git merge main`. Resolve conflicts in the files above, keeping upstream's change plus the Kin line.
5. `pnpm install`, then the type checks, Kin tests, and a dev run: top bar, Today column, a reminder, now playing, the Pane button.
6. Search the UI for "Orca" (Settings is the fastest page). New brand text in code, not in locale files, needs a Kin touch.

Pushes to `upstream` are blocked (`git remote -v` shows a disabled push URL). Kin has no remote of its own yet.

## Mac

`install-mac.sh` installs the newest releases of Kin and Kin Notch on Apple Silicon; the steps for an agent are in `AGENTS.md`. `.github/workflows/kin-mac-build.yml` tests and builds the disk image, installs it on a clean Mac and starts it (`config/scripts/kin/check-mac-app.mjs`). On a Mac, now playing (`kin-media-service.ts` returns `unsupported`) and the one-click update are off. Piper works there too, with its own engine file.

## Kin Notch (`J:\Work\kin-notch`, separate app)

The notch is a separate Tauri 2 app, not part of Kin's build. Kin's side is `src/main/kin/notch/`:

- `kin-notch-feed.ts`: local feed on 127.0.0.1 (free port, new 32-byte token each start, file `%LOCALAPPDATA%\Kin\notch-feed.json`, removed on quit). `GET /events` (SSE `alert`, `agent`, `voice`), `POST /open`. Refuses requests with an Origin header.
- `kin-notch-agents.ts` (+ test): turns per-pane agent status into one line (waiting beats working; "finished" once).
- `kin-notch-service.ts`: subscribes to the agent hook server and calls the two above.

While a notch is connected, Kin skips its own reminder and meeting toasts (`notifyMeeting`, `notify` in the reminder service). Kin's changes elsewhere: `kin-reminder-service.ts`, `kin-calendar-notify.ts`, `kin-calendar-service.ts` (`openKinMeeting`), `register-kin-handlers.ts` (one `startKinNotch()` line).

Notch files and their owner: everything under `J:\Work\kin-notch` belongs to the notch app; Kin only owns the files listed above.

## Kin voice

Talk to the last chat from any app, and hear Kin. Speech is recognized and spoken on this PC. No agent is asked for the spoken words, so they use no tokens.

- `src/main/kin/voice/`: the system-wide keys (`Ctrl+Shift+Space` talks, `Ctrl+Shift+Alt+Space` reads aloud, Esc only while Kin listens), settings in `userData/kin/voice.json`, names from note folders (file names only), and the small window that shows the state when no notch is connected.
- `src/renderer/src/kin/voice/`: `kin-voice-session.ts` (one spoken message), `kin-voice-chat.ts` (finds the chat, puts the words in it, sends), `kin-talker.ts` (when Kin speaks), `kin-talk-chats.ts` (chat states and the full last answer), `kin-talk-voice.ts` (the sound), `KinVoiceSettings.tsx`.
- `src/shared/kin/`: `kin-voice-hold.ts` (words that are never sent by voice alone: `go`, `approved`, guard codes), `kin-voice-names.ts` (spells names right), `kin-talk-text.ts` (what of an answer is spoken; never codes, keys or passwords), `kin-talk-updates.ts` (the short lines).
- Piper is the talk-back voice. Kin does not contain it: Settings, Voice downloads the engine (`sherpa-onnx` 1.13.8) and the voice (76 MB together) to `userData/kin/piper`. `kin-piper-install.ts` checks the size and the SHA-256. Until then, and on systems other than Windows x64 and Apple Silicon, Kin uses a voice of the system. `kin-piper-worker-entry.ts` runs in its own process, which ends after 1 minute of silence.
- Licences: the voice `en_US-hfc_female-medium` is CC BY-NC-SA 4.0 (not for commercial use), and the engine contains espeak-ng (GPL). Do not add these files to the repository or to an installer.
- The notch gets the state as the SSE event `voice`.

## The panel "For you"

One panel with three tabs. Code: `src/renderer/src/kin/inbox/`, `review/`, `night/`; rules without a screen in `src/shared/kin/`.

- **Waiting**: each chat that waits for the user (a plan, a safety code, a question, a permission, an open question at the end). `go` and guard codes have a button under the full request. Voice never sends them. There is no button that answers all.
- **Review**: the designs that Iris checked. `src/main/kin/review/` reads the history file of Iris and never writes it. Approve or Fix sends a message to the chat of the design. By voice: "approve", "next", "fix" and the change.
- **Tonight**: tasks that run one after the other, each in a new chat. The queue starts only with its button, never by itself and never by voice ("tonight" and a task only adds it). A stuck task does not stop the next one. The PC stays awake while the queue runs. A task that runs during a restart counts as failed.

The morning card (`src/renderer/src/kin/morning/`) shows after a night or a long absence: what is done, what needs the user, and the day.

## One-click update

`pnpm run build:win` writes `dist/Kin-Setup.exe` and `dist/Kin-Setup.json` (build time, commit, SHA-512, and the changes from the
subjects of the commits: `feat(kin)` is "New", `fix(kin)` is "Repaired", so write these subjects for the user).
The same facts are in the app as `resources/kin-build.json`.

- An installed Kin looks in the build folder each minute. Settings, General, "Kin updates" changes the folder or turns this off.
- "Update and restart" copies the installer to `userData/kin/update`, checks the copy, closes Kin and starts the copy. Chats go on: their processes are not part of the app window.
- Nothing comes from the internet.
- Dry run: `KIN_UPDATE_DRY_RUN=1` writes `update-dry-run.json` and starts no installer. In development, `KIN_UPDATE_TEST_BUILD` names a JSON file that says which build this Kin is.

## Google Calendar and Google Tasks

Kin shows and changes the primary calendar (scope `calendar.events`) and all task lists (scope `tasks`), through the person's own Google app.
Kin adds no guests and no Meet link. A change that somebody else made first is not overwritten.

1. Google Cloud Console: new project, enable the **Google Calendar API** and the **Google Tasks API**.
2. Google Auth Platform: Branding (name Kin), Audience External, then **Publish app** (In production).
   In Testing, Google ends the sign-in after 7 days.
3. Clients: create a **Desktop app** client, download its JSON.
4. In Kin: Today column, Connect Google Calendar, pick the JSON, allow access in the browser
   ("Google hasn't verified this app" is expected for a personal app: Advanced, Go to Kin).
   Allow both accesses. A sign-in from an older Kin can only read the calendar: press "Allow in Google" once.

How the sign-in stays alive: the browser sign-in (PKCE, a one-time local port) gives a refresh token.
Kin keeps it encrypted in `google-calendar.bin` and trades it for a one-hour access token when needed;
nothing else stores or sees a token. When Google ends the sign-in (password change, access removed at
myaccount.google.com, app deleted or left in Testing), the Today column shows "Connect again".
Disconnect deletes the file and asks Google to revoke the sign-in.
