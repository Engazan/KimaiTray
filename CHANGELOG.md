# Changelog

## [0.22.25] - 2026-12-15

### New Features

- Select **Log time** in New Task to save a completed entry without switching timers. ([#54](https://github.com/Engazan/KimaiTray/issues/54))
- Edit the duration of a completed entry to adjust its end time. Enter `1:30` or `90` for 90 minutes. ([#57](https://github.com/Engazan/KimaiTray/issues/57))

### Bug Fixes

- Allow KimaiTray to start on Linux if the system cannot register `kimaitray://` links. ([#58](https://github.com/Engazan/KimaiTray/issues/58))

### Maintenance

- Update npm and Rust dependencies.

## [0.22.24] - 2026-12-12

### New Features

- Stop active timers when the computer enters sleep or hibernation. ([#56](https://github.com/Engazan/KimaiTray/issues/56))
- Filter issues by selecting those you created.

### Bug Fixes

- Refresh Today when the tray window regains focus.

### Maintenance

- Update npm and Rust dependencies.

## [0.22.23] - 2026-12-07

### New Features

- **Edit time entries from earlier days** — use the arrows or calendar in Today to open an earlier day. Change the project or activity of a completed entry in the edit dialog. ([#55](https://github.com/Engazan/KimaiTray/issues/55))

### Improvements

- **Read long project names** — project names wrap in the project picker and in category mode. Hover over the selected value or a project name in Favorites or Recent tasks to see the full name. ([#53](https://github.com/Engazan/KimaiTray/issues/53))

### Security

- **Patched development dependency** — update `minimatch` to 11.0.10 to resolve an npm audit advisory. ([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w))

### Maintenance

- Update frontend and Rust dependencies. Adapt Linux shutdown monitoring to the updated D-Bus bindings.
- Run the Rust dependency audit directly in CI.
- Refresh the README to match the current app and release process.

## [0.22.22] - 2026-11-24

### Improvements

- **Redesigned Settings** — find settings and connection options with Cmd/Ctrl+K or /. Grouped navigation and autosave indicators make it easier to see where changes are saved.
- **Live Appearance and Tray previews** — preview the popup theme, layout, and size, and see how tray changes will look on your platform. Pick the popup monitor position visually where supported.

### Bug Fixes

- **macOS tray popup in Spaces and fullscreen** ([#52](https://github.com/Engazan/KimaiTray/issues/52)) — open the popup on the active Space, including over fullscreen apps. Switching to the Transparent theme applies the effect to the active panel.

### Security

- **Updated Rust dependencies** — update `url` and `cookie` to address RUSTSEC-2026-0592 and RUSTSEC-2026-0594.

## [0.22.21] - 2026-11-20

### New Features

- **Stop timers on shutdown or sign-out** ([#51](https://github.com/Engazan/KimaiTray/issues/51)) — enable this option in Idle Detection on macOS, Windows, and supported Linux desktops. KimaiTray tries to stop all running timers on the active Kimai connection within a short time limit. The option is off by default and sleep leaves timers running.

## [0.22.20] - 2026-11-18

### Bug Fixes

- **Linux AppImage rendering on Wayland** ([#50](https://github.com/Engazan/KimaiTray/issues/50)) — update the AppImage bundler so it uses the system Wayland client library, addressing an EGL initialization error that can leave the tray popup and Settings blank

### Maintenance

- **Updated frontend and Rust dependencies** — refresh Tauri, its plugins, and the frontend and test toolchain. Use the published tray-icon crate, which includes the macOS 27 tray click fix, in place of the local backport
- **Updated Node.js build requirements** — the frontend toolchain requires Node.js 22.22.2 or later in the 22.x series, 24.15.0 or later in the 24.x series, or 26 and later

## [0.22.19] - 2026-11-09

### New Features

- **Spanish translation** ([#49](https://github.com/Engazan/KimaiTray/issues/49)) — add Spanish throughout the app, system-language detection and the Windows installer, using the translation contributed by Rudiberto

### Bug Fixes

- **Show release notes once per version** ([#48](https://github.com/Engazan/KimaiTray/issues/48)) — remember when What's new has opened so it does not reappear on subsequent starts, even if focusing the window fails or stale release notes remain queued
- **Clearer connection errors** — distinguish TLS certificate failures, DNS lookup failures and timeouts instead of reporting them as generic connection failures

### Security

- **Patched development dependencies** — update `undici` to 7.30.2 and `zod` to 4.6.7 to resolve high-severity npm audit advisories

## [0.22.18] - 2026-10-23

### Security

- **Patched frontend build tooling** — update `vite` to 8.3.5 and `vitest` to 5.0.5 to resolve npm audit advisories
- **Patched Rust dependencies** — update `rustls-webpki` and `webpki-root-certs` to resolve RustSec advisories about distrusted certificate intermediates, and `ctutils` to fix non-constant-time comparisons
- **Removed unused ZIP extraction from the updater** — the auto-updater no longer bundles the vulnerable `zip` crate, which was never used by KimaiTray's update packages

## [0.22.17] - 2026-10-22

### New Features

- **Search issues by number** — enter `42` or `#42` to load an issue directly in GitHub, GitLab and Gitea, alongside regular text search results. GitLab also matches recent issues by number prefix
- **Retry starts and resumes after validation errors** — queue timer starts and resumes rejected by Kimai validation, with retry status, Retry now and Cancel controls

### Improvements

- **New app icon** — refresh the application icon across desktop platforms

### Bug Fixes

- **Windows tray popup positioning** ([#45](https://github.com/Engazan/KimaiTray/pull/45)) — keep the popup inside the monitor work area near screen edges, without changing positioning on other platforms

### Security

- **Patched Rust dependencies** — update `quinn-proto` and `rustls` to resolve RustSec advisories

### Documentation

- **New landing page** — add a project website with feature highlights and application screenshots
- **Updated timer and connection documentation** — clarify multiple running timers, automatic start retries and redirect errors

## [0.22.16] - 2026-10-10

### New Features

- **Multiple running timers** ([#42](https://github.com/Engazan/KimaiTray/issues/42)) — when your Kimai instance allows more than one active entry, starting a task keeps your other timers running and stops only the oldest ones beyond the limit. Extra timers appear as compact cards with their own pause and stop actions; screen lock, screensaver and idle actions stop all of them. Instances that allow a single timer behave as before
- **Automatic retry for failed starts** — when a timer cannot start because of a network or server problem, the start is queued and retried with increasing delays, immediately when the connection returns. The pending card shows the retry status with Retry now and Cancel, and a timer created by a lost attempt is reused instead of starting a duplicate

### Bug Fixes

- **Clearer redirect errors** — a server that redirects to another address, such as from `http://` to `https://`, is no longer reported as unreachable; the connection test now suggests the address to use. The API token is still never sent to the redirected address
- **No more jumping rows after starting a timer** — Recent and Today rows no longer bounce back and forth for a second after a timer starts; they move once, together with the timer card

### Security

- **Patched build dependency** — update `source-map-js` to resolve a high-severity advisory reported by `npm audit`

## [0.22.15] - 2026-10-02

### New Features

- **Auto-select a single subcategory in Category Mode** — optionally skip the subcategory list when a category has exactly one subcategory, starting its timer directly or opening the project picker when needed. Keep the list visible when the subcategory cannot start, and return from the project picker directly to the category list

### Documentation

- **Updated feature overview** — document popup keyboard navigation and filtering, editing completed entry descriptions, today's untracked gaps and restart controls, and Category Mode's automatic project and subcategory selection

## [0.22.14] - 2026-09-30

### Bug Fixes

- **Linux AppImage startup** — make the launcher inside the AppImage executable for all users, fixing the `AppRun.wrapped: Permission denied` error

### Security

- **Patched build dependencies** — update `brace-expansion` and `undici` to resolve high-severity advisories reported by `npm audit`

## [0.22.12] - 2026-09-29

### New Features

- **Edit descriptions after stopping a task** ([#41](https://github.com/Engazan/KimaiTray/issues/41)) — edit or clear a completed entry's description from the right-click menu in Today or Recent tasks, without changing its recorded times
- **Automatic client projects in Category Mode** — optionally choose a project for each subcategory that requires a client project; use it automatically when starting, with manual selection when the configured project is unavailable or incompatible with the activity
- **Keyboard navigation and quick filtering** — type to filter favorites and recent tasks, navigate with arrow keys, start with Enter or start with changes using Shift+Enter; use Cmd/Ctrl+1–9 for favorites, Space to pause or resume, and Cmd/Ctrl+N for a new task
- **Today's timeline and untracked gaps** — see a color-coded day timeline and gaps between entries, create a timer from a gap with its start time prefilled when custom start time is enabled, and restart completed entries with a visible start-again control

### Improvements

- **Immediate timer-start feedback** — show a pending timer card while a task is starting and replace it with the active timer as soon as Kimai confirms the new entry
- **Smoother popup transitions** — animate card heights and list movement after user actions, keep asynchronously loaded content in place, and respect the system's reduced-motion preference
- **More accessible popup controls** — improve text contrast, keyboard focus indicators, pause/stop targets and accessible labels for sorting, billable entries and error dismissal

### Bug Fixes

- **Reliable deep-link forms** — stabilize popup activation, avoid waiting indefinitely for optional issue enrichment, and preserve issue URLs when integrations are disabled, unavailable or missing a configured custom field
- **Complete timer cards** — prevent the bottom of active or paused timer cards from being clipped during layout changes or after reopening the popup
- **Consistent Kimai colors** — use Kimai's effective color-safe values when no explicit entity color is configured, so task dots match the new-timer pickers

## [0.22.11] - 2026-09-15

### Bug Fixes

- **macOS 27 tray clicks** — restore left-click popup activation while preserving the right-click menu, including repeated clicks after closing the menu
- **Safe timer switching after connection failures** — avoid automatically restarting the previous timer when a timeout or server error leaves the new timer's status uncertain; prompt users to check the current timer before retrying
- **Prevent overlapping timer operations** — serialize start, stop, pause and resume actions and disable conflicting controls while an operation is running
- **Reliable issue time synchronization** — persist pending GitLab and Gitea time exports across restarts, resume safe retries after reconnection and offer review for uncertain writes to reduce duplicate time entries

### Security

- **Patched TLS dependency** — update rustls to 0.23.45 to fix RUSTSEC-2026-0285, which allowed TLS 1.3 handshake messages at incorrect encryption levels

### Maintenance

- **Tray internals** — separate popup workflows and native platform adapters into focused modules with regression coverage
- **Current documentation and audit configuration** — refresh the README and remove the obsolete rkyv security audit exception

## [0.22.10] - 2026-09-10

### New Features

- **Automatic idle statistics** — locally record idle periods whenever idle detection is enabled, even without a running timer. View period counts, total duration, a daily chart and timestamped history in idle detection settings. Keep the last 30 days by default, configurable from 1 to 365 days, with automatic deletion of older data
- **Resizable popup width and height** ([#38](https://github.com/Engazan/KimaiTray/pull/38), thanks to [@v3DJG6GL](https://github.com/v3DJG6GL)) — resize the tray popup in both directions and restore its saved dimensions with UI scaling and validated size limits

### Bug Fixes

- **Reliable popup resizing** ([#38](https://github.com/Engazan/KimaiTray/pull/38), thanks to [@v3DJG6GL](https://github.com/v3DJG6GL)) — keep the popup open while dragging its borders on Linux, Windows and macOS while preserving normal click-away dismissal
- **Correct dimensions after switching monitors** — save popup dimensions using the current monitor's display scale and ignore stale resize responses
- **Wayland tray visibility and activation** ([#37](https://github.com/Engazan/KimaiTray/pull/37), thanks to [@v3DJG6GL](https://github.com/v3DJG6GL)) — select AppIndicator on Wayland, restore KDE Plasma tray icons and support middle-click show/hide on compatible tray hosts while preserving X11 behavior and the tray menu

### Maintenance

- **Updated dependencies** — refreshed frontend and Rust dependencies, including React 19.3, Vite 8.3, Vitest 5 and Tauri plugins
- **Node.js 22 build environment** — moved CI to Node.js 22 and updated development requirements for Vitest 5; TypeScript and Linux GTK/GLib remain on versions supported by their integrations

## [0.22.9] - 2026-09-04

### New Features

- **Configurable timesheet custom fields** ([#34](https://github.com/Engazan/KimaiTray/issues/34)) — define connection-specific text and URL fields, mark them as required, and use them when starting, viewing or editing timers while preserving their values in Kimai metadata
- **Automatic custom-field discovery** — testing a connection now imports supported timesheet field definitions from Kimai's optional Custom Fields API while preserving manually configured fields and gracefully falling back when the endpoint is unavailable

### Improvements

- **Sway tray support** — Linux tray initialization now recognizes Sway sessions

### Maintenance

- **Patched Browserslist dependency** — updated the transitive Browserslist dependency to resolve its high-severity security advisories

## [0.22.8] - 2026-08-27

### New Features

- **Stop timers when the macOS screen saver starts** ([#33](https://github.com/Engazan/KimaiTray/issues/33)) — an optional setting now stops the active Kimai timer immediately when the screen saver is activated, including through a Hot Corner. The setting is disabled by default
- **Stop timers when the Mac is locked** — a separate optional setting now stops the active Kimai timer as soon as the macOS user session is locked. It can be enabled independently from screen-saver detection and is disabled by default

## [0.22.7] - 2026-08-27

### New Features

- **Native context menus** — right-click actions now use native menus across timers, recent and favorite tasks, today's entries, issue selection, layout controls and editable text fields

### Bug Fixes

- **Distinct task variants by note** — recent tasks, favorites and linked issues now distinguish entries that share a project and activity but use different notes
- **Reliable repeated GitLab timer links** — every Tampermonkey button click now creates a distinct protocol activation, so repeatedly opening the same issue continues to prefill the new-timer form
- **Reliable macOS cold-start timer links** — launching KimaiTray from a deep link now waits for the startup URL and opens the prefilled new-timer form even when the application was not already running
- **True Tray preserved on deep-link launch** — starting KimaiTray through a protocol link no longer exposes the application in the Dock or Cmd+Tab switcher when True Tray mode is enabled

### Maintenance

- **Updated application dependencies** — refreshed the frontend, Tauri, networking, keyring and platform dependency sets

## [0.22.6] - 2026-08-20

### New Features

- **Create activities from the new-timer form** ([#29](https://github.com/Engazan/KimaiTray/issues/29)) — after selecting a project, a new activity can be created without leaving KimaiTray. Choose project-local or global availability, enter a name, and use either Kimai's automatic color or a custom color; the refreshed picker selects the new activity immediately

### Improvements

- **Clear local and global activity groups** ([#31](https://github.com/Engazan/KimaiTray/issues/31)) — project-local activities now appear first in the activity picker under a Local heading, followed by a visually separated Global section

### Bug Fixes

- **New-timer links survive GitLab outages** — opening an interactive new-timer deep link now keeps the original issue URL and opens the form even when optional GitLab issue enrichment is temporarily unavailable
- **Reliable macOS cold-start deep links** — the first deep link is recovered when the native plugin stores it just after startup, while already-consumed links are no longer replayed after a renderer reload

### Maintenance

- **Patched event-listener dependency** — updated the Rust event-listener crate to resolve its security advisory
- **Complete frontend test coverage** — expanded the automated test suite to 100% statement, function and line coverage

## [0.22.5] - 2026-08-11

### Improvements

- **Multiple self-hosted GitLab servers** — the Tampermonkey userscript can now manage several GitLab base URLs, automatically migrates the previous single-server setting and always opens deep links with the active KimaiTray connection
- **Active connection as the deep-link default** — external timer links no longer need to include a connection ID; when omitted, KimaiTray uses the currently active connection
- **Kimai colors in the new-timer form** — customer, project and activity options now display their safe Kimai colors consistently

### Bug Fixes

- **macOS menu bar restored after reminders** — dismissing a full-screen idle or no-timer reminder no longer leaves the macOS menu bar hidden

### Maintenance

- **Patched Nano ID dependency** — updated the transitive Nano ID package to clear its high-severity security advisory

## [0.22.4] - 2026-08-06

### Improvements

- **Resizable tray popup** — the popup can now be resized vertically while keeping a fixed width, and the chosen height is remembered across restarts and UI scale changes
- **More accessible tray controls** — focus states, keyboard semantics and accessible labels were added to tabs, collapsible sections, timer actions, task actions and connection controls
- **Refined popup toolbar** — the Open Kimai shortcut is now an icon-only action at the far right of the top bar, next to the connection/status area, while New Task and Settings remain in the footer
- **Clearer new-timer toolbar** — autofocus and refresh controls now have visible labels in every supported language
- **Smoother timer transitions** — starting, pausing, resuming and stopping timers now use less disruptive state animations

### Bug Fixes

- **No loading-state flash** — the popup no longer briefly shows an incorrect connection/setup state while saved settings are loading

## [0.22.3] - 2026-08-04

### Bug Fixes

- **Escape closes an open dropdown first** — while creating a new timer, pressing Escape with a searchable select or issue picker open now only closes that dropdown instead of discarding the whole form. The form is cancelled by Escape only when no dropdown is open
- **Reliable deep links to a running instance on macOS** — `kimaitray://` links that reach an already-running instance now reliably surface the popup on macOS
- **New-timer deep links without a resolved issue** — opening a `kimaitray://new` link no longer requires a resolvable issue link to prefill and show the form
- **No Setup prompt flash on launch** — the Setup connection prompt no longer flashes briefly while saved settings are still loading

### Improvements

- **More prominent GitLab timer button** — the GitLab issue timer button stands out more clearly in issue views

### Maintenance

- **Patched brace-expansion dependency** — pinned brace-expansion to a patched version to clear a security advisory

## [0.22.2] - 2026-08-03

### New Features

- **External timer deep links** — websites and other applications can now open a prefilled new-timer form with `kimaitray://new` or start a timer directly with `kimaitray://start`. Links can select a Kimai connection, project and activity, include descriptions and tags, load GitLab, GitHub or Gitea issues, and populate custom plugin metadata
- **GitLab issue button userscript** — the included Tampermonkey userscript adds a **Nový Kimai timer** button to GitLab issue details and open issue-board drawers, including the newer `/-/work_items/:iid` routes. It supports self-hosted GitLab URLs and opens the issue in KimaiTray without starting the timer automatically
- **Visible connection IDs** — connection settings can now reveal and copy the internal connection ID required by external deep links and integrations

## [0.22.1] - 2026-07-31

### Bug Fixes

- **Stable keyboard selection** — searchable selects now preserve the highlighted option across equivalent parent rerenders, so pressing Enter chooses the option reached with the arrow keys
- **No stale GitLab time on unlinked timers** — starting a timer without choosing an issue no longer restores spent time from an older issue that used the same project and activity

## [0.22.0] - 2026-07-27

### New Features

- **Per-connection plugins and Creative issue links** — saved connections now have a Plugins tab where the Creative issue link plugin can be enabled. It adds an **Issue / Ticket** field directly below the issue picker, stores its value as `issue_link` timer metadata, preserves it when a timer is stopped and resumed, and lets it be edited alongside the note while the timer is running
- **Configurable issue URL insertion target** — GitLab, GitHub and Gitea integrations can now auto-insert the selected issue URL into the timer description or any custom input supplied by an enabled plugin, while keeping the existing description behavior as the default

### Bug Fixes

- **Fresh GitLab time for timers started from recents** — restarting a GitLab-linked timer now waits for pending spent-time synchronization and fetches the authoritative issue time statistics, preventing stale spent / estimated time from being displayed

### Maintenance

- **Frontend dependency security updates** — updated ESLint, Vitest, PostCSS and the JSX accessibility lint plugin to remove all high-severity npm audit findings
- **Correct GitHub funding account** — project funding metadata now points to the Engazan account

## [0.21.0] - 2026-07-22

### New Features

- **Edit completed time entries** ([#26](https://github.com/Engazan/KimaiTray/issues/26)) — the start and end times of entries in the Today section can now be corrected after they are stopped, with a live duration preview and validation that prevents invalid time ranges
- **Persistent autofocus control for new timers** — a new icon next to Refresh enables or disables the automatic keyboard-focus flow through the new-timer form. The mode is enabled by default and remembers the chosen state across forms and application restarts

### Bug Fixes

- **Tray popup opens on the clicked display** — multi-monitor placement now uses the display where the tray icon was clicked, including setups whose monitors use different scale factors — thanks to [@4713n](https://github.com/4713n) ([#23](https://github.com/Engazan/KimaiTray/pull/23))
- **Open Kimai works reliably** ([#25](https://github.com/Engazan/KimaiTray/issues/25)) — opening the configured Kimai instance is now handled by the native application layer instead of the webview
- **Unicode-aware searches** ([#27](https://github.com/Engazan/KimaiTray/issues/27)) — project, activity, tag, category and issue searches now normalize Unicode consistently, so case and diacritic variants match as expected
- **Changelog preview and post-update window** — the What's New window is now preconfigured, activated before content is delivered and granted the required version permission, so both the Settings preview and automatic display after an update work reliably

### Documentation

- **Updated README and screenshots** — refreshed the feature overview and replaced the application previews with current timer and no-timer states

## [0.20.0] - 2026-07-20

### New Features

- **Configurable daily work goals** — an optional Daily Goal card in the Today section tracks progress toward separate required and full-day milestones (7h 30m and 8h by default), shows the remaining work time and estimates completion while a timer is running. The compact card expands on click for full details, both milestones are configurable per connection, and the feature is off by default

### Bug Fixes

- **Reliable What's New window after updates** — the changelog window is now created on demand and restored reliably after an application update instead of depending on a window that may not exist yet
- **Stable full-screen reminders on Linux** — reminder windows now receive the correct permissions, synchronize their state before rendering, and avoid stacking duplicate windows on Linux/X11
- **Issue fields preserved in the new-task focus flow** — opening the new-task form through a focus action now keeps the selected issue fields intact

## [0.19.0] - 2026-07-17

### New Features

- **Expanded global keyboard shortcuts** ([#24](https://github.com/Engazan/KimaiTray/issues/24)) — shortcuts can now open a new task, pause or resume the timer, continue the last task, add or edit the active timer note, and open Kimai, alongside the existing popup, stop-timer and settings actions. The new-task form can also be submitted with Ctrl/Cmd + Enter
- **Full-screen timer reminder** — an optional configurable reminder now appears after no timer has been running for a chosen number of minutes. It fires once per timer-free period and includes a safe preview button in Settings
- **Full-screen idle reminder** — idle detection now presents its timer choices in a prominent full-screen prompt, where you can keep the idle time, stop at the start of the idle period, stop now, or stop and create a new task. Settings include a preview that never changes the timer
- **What's new after updates** — after an in-app update, KimaiTray opens the release changelog automatically. The same notes are now used for GitHub releases, with a preview available in Settings

### Bug Fixes

- **Expanded shortcuts register correctly** — the complete shortcut configuration is now sent to the native layer as one grouped request, so the newly added shortcut actions are registered reliably

## [0.18.0] - 2026-07-14

### New Features

- **Expanded UI size range** — the UI Size control in **Appearance** is now a slider with more steps, scaling the whole interface up to 160% (85% / 100% / 115% / 130% / 145% / 160%) instead of the previous three fixed sizes. Useful on high-DPI displays or when you just want everything a bit larger

### Improvements

- **Reliable Linux tray clicks and rendering** — Linux now selects the tray backend for the active desktop: legacy GTK `StatusIcon` restores native left/right clicks on Cinnamon, Xfce and MATE, while GNOME, Ubuntu, Unity, Pantheon and Budgie use AppIndicator where XEmbed icons are unsupported. Popup placement follows the panel edge, the legacy menu uses the modern GDK seat-aware popup API, and the unreliable WebKitGTK DMA-BUF renderer is disabled so accepted clicks, hover states and input changes are actually repainted
- **Adapts to the desktop's capabilities** — the app now detects the platform it runs on (OS, Wayland vs X11 session, and the active tray backend) and adjusts the interface to match. Controls a Wayland compositor doesn't allow — picking the popup's monitor or corner rounding, and registering global shortcuts — now explain why they're unavailable and point you to your desktop's own settings, instead of silently doing nothing

### Bug Fixes

- **Settings apply across every window** — changing a setting now takes effect immediately in all open windows (popup, settings, detached), not just the one where you changed it
- **Rounded popup corners on Linux & Windows** — the tray popup and detached window now render with properly rounded corners on Linux and Windows, matching macOS
- **Popup resizes correctly across UI scales** — on GTK the popup window now resizes to match the selected UI size, so it no longer clips its content or leaves an empty strip
- **Restore a minimized popup from the tray** — clicking the tray icon restores the popup when it was minimized, instead of leaving it hidden
- **Focus timer area can grow** — the timer area in the Focus layout expands to fit its content again

### Maintenance

- **Signed & notarized macOS builds** — macOS builds are now signed with a Developer ID certificate and notarized by Apple (both the `.app` and the `.dmg`), so downloaded DMGs no longer trip Gatekeeper's "damaged / Move to Trash" warning

## [0.17.2] - 2026-07-12

### Bug Fixes

- **Paused timers work again** — pausing a timer, seeing your paused timers and resuming them stopped working after 0.17.0 moved the store to the native layer. The request that loads paused timers used the wrong field names, so it silently returned nothing and no paused-timer cards ever appeared. Pausing now keeps the timer as a resumable amber card again, previously paused timers reappear, and resume/discard work as before
- **Paused timer list fits the Focus layout** — in the Focus menu-bar layout the paused timers now get their own scrollable list instead of being squeezed into the fixed-height timer band. Several are shown at once as a compact list, any extras scroll (with a soft fade at the edge), and there is no longer an empty strip below them when no timer is running

## [0.17.1] - 2026-07-12

### Maintenance

- **Dependency security updates** — bumped bundled dependencies to clear reported advisories, with no user-facing behavior changes: `plist` (1.10.0) and `tauri-winrt-notification` (0.7.3), which remove the vulnerable `quick-xml` copies ([RUSTSEC-2026-0194](https://rustsec.org/advisories/RUSTSEC-2026-0194.html), [RUSTSEC-2026-0195](https://rustsec.org/advisories/RUSTSEC-2026-0195.html)), and `anyhow` (1.0.103) for a soundness fix ([RUSTSEC-2026-0190](https://rustsec.org/advisories/RUSTSEC-2026-0190.html))
- **CI/build fixes** — resolved a Clippy lint (`filter_next`) in the Linux idle-time parser that was failing the Linux build, and removed the Dependabot configuration

## [0.17.0] - 2026-07-12

### New Features

- **Category pictograms & accent colors** — each Category Mode button can now carry a pictogram (18 built-in icons) and an accent color, set from a small visual editor next to the category. The chosen pictogram and color show up on the buttons in the menu bar, making the category tree quicker to scan. Translated across all five languages
- **Idle detection on Linux/Wayland** — automatic idle-time detection now works on Wayland sessions (via the idle-notify protocol), not just X11, so the idle prompt fires correctly on modern Linux desktops

### Improvements

- **Security & reliability hardening** — a broad pass over how the app stores data and talks to the network. All requests to your Kimai server and issue trackers are now brokered through the native layer with validated, pinned DNS targets and authorized origins; credentials live only in the OS secure store (with legacy tokens migrated and scrubbed atomically); and each connection's cached data, paused timers and issue-integration credentials are fully isolated, so switching or removing a connection can no longer leak state between them. Store writes are serialized and applied atomically across windows, with rollback if a save fails
- **Reorganized Category Mode settings** — the settings screen is split into clear **Behavior**, **Category source**, **Category tree** and **Data tools** sections, with an inline editor for building the tree and mapping each subcategory to a Kimai activity
- **Configurable tray label styles** — the menu-bar label now honors the configured label style

### Bug Fixes

- **Correct timer times sent to Kimai** — timer start/stop times are now sent in local wall-clock format so entries land at the time you actually tracked them, and a custom start time set on the New Task form is applied correctly
- **Recorded duration synced to linked issues** — stopping a timer now writes the recorded duration back to its linked issue
- **Relative dates across DST** — "today"/"yesterday" grouping of recent tasks is now computed correctly across daylight-saving changes
- **Category Mode layout stability** — fixed drilldown sizing and popup layout jumps when navigating the category tree
- **Accessibility** — focus is now trapped in the idle and date-picker dialogs, and keyboard navigation and form semantics were improved throughout
- **Shortcuts restored after a failed registration** — global shortcuts are re-registered correctly if a registration attempt fails

## [0.16.0] - 2026-07-09

### New Features

- **Category Mode** — an optional, per-connection menu-bar mode that replaces the recent/favorites lists with a configurable two-level category tree mapped onto your Kimai activities. Drill from a category to a subcategory (picking the client/project when one is required) to start tracking — the previous timer is stopped automatically, and a "continue last activity" window lets you pick straight back up. Categories are name-mapped to activities and resolved per project. A built-in visual editor supports Export / Import / Reset and raw JSON, and you can optionally load the tree from a URL with hourly auto-sync (which hides the manual editor while the categories are managed remotely). Off by default; translated across all five languages
- **Customizable tray icon colors** — a new **Tray icon colors** setting in **Tray & Menu Bar** lets you pick the status-icon color for each timer state (running, paused, idle and error). Each state opens a color picker with a curated preset palette, a hex input, and a full-range OS picker; your choices are saved and re-applied on startup. Defaults match the previous colors, and the labels are translated across all five languages

### Improvements

- **Redesigned settings** — every settings section is rebuilt on a new card-based design system for a cleaner, more consistent look. The sidebar is reorganized into logical groups with app branding, the content is centered responsively, and the settings window is now resizable (with sensible minimum bounds)
- **Integrations are now a browsable list** — a connection's **Integrations** tab lists the available integrations (currently Git Issues) and opens a dedicated configuration screen for each, backed by an extensible registry so more can be added over time
- **Simpler new-timer form** — the New Task form was reworked for a cleaner, less cluttered feel: a clearer header, Project and Activity as the primary fields, and the less-used Tags and custom start time tucked into a collapsible **More options** drawer (with an indicator dot when it holds something). Start is now the full-width primary action, and the project / activity / customer pickers show each item's Kimai color as a swatch

## [0.15.0] - 2026-07-08

### New Features

- **Per-connection feature toggles** — the feature toggles (note, tags, paused-timer description hover, customer select, custom start time) are now configured **per connection** on the connection page as a **Features** tab (next to Connection and Integrations), instead of a single global setting in the sidebar. Each connection keeps its own set; existing global values are migrated onto every current connection automatically
- **Tray icon style presets** — pick the shape of the status icon in **Tray & Menu Bar**: **Dot** (filled circle), **Ring** (hollow circle), **Square** (rounded square) or **Clock** (a clock face, fitting for a time tracker). Every preset keeps the state color (idle / running / paused / error) and the icon-size setting

### Bug Fixes

- **Sharper, larger menu bar icon** ([#8](https://github.com/Engazan/KimaiTray/issues/8)) — the tray status icon is now rendered at a high pixel resolution with proper anti-aliasing, so it no longer looks blurry on Retina displays, and a darker rim gives it a crisp, higher-contrast edge on both light and dark menu bars. A new **Tray icon size** setting (Small / Medium / Large / X-Large) in **Tray & Menu Bar** lets you make the icon bigger

## [0.14.0] - 2026-07-07

### New Features

- **Independent connections to the same server** — you can now add the same Kimai server more than once as separate connections, each with its own API token, cached data (projects, activities, timesheets) and paused timers. Per-connection state is keyed by the connection instead of the server URL, so two connections with different tokens no longer overwrite each other; existing tokens are migrated automatically
- **Issue integration moved into the connection page** — a connection's issue-tracker settings now live on that connection's page as an **Integrations** tab (next to the connection form) instead of a separate sidebar section, since integrations are configured per connection. The tab unlocks once the connection is saved

## [0.13.0] - 2026-07-07

### New Features

- **Issues matching the selected project are highlighted** — when you pick a project in the new-timer form, issues whose title contains the project name (e.g. project `eshop.siklienka.sk` → issue "ANALYZA - eshop.siklienka.sk - Individuálne akcie") are marked with an accent bar and the first match is pre-selected, since it's likely the one you want

### Bug Fixes

- **Substring & accent-insensitive issue search** — searching GitLab issues now matches substrings anywhere in the title (e.g. "sik" finds "siklienka") and ignores diacritics (e.g. "individualne" finds "Individuálne"), instead of relying on GitLab's whole-word server-side search

## [0.12.1] - 2026-07-01

### Bug Fixes

- **Hover contrast fixes** — the favorites star no longer turns a hard-to-see grey on hover (it stays amber and only reddens on the remove button), and the too-faint hover highlight on the new-timer form's buttons and dropdowns (project / activity / customer / tags / issues) is now clearly visible
- **Time estimate when starting from recents** — starting a timer from a recent task now shows the linked issue's time estimate

## [0.12.0] - 2026-06-26

### New Features

- **GitLab time estimates** — issues now show the time already logged against the estimate (e.g. `1h / 5h`), pulled straight from GitLab's time tracking with no extra requests. The badge appears next to each issue in the picker and turns red when the estimate is exceeded
- **Live time budget on the active timer** — the running timer card shows a live spent/estimate badge (logged time plus the current session) so you can see how much of the estimate is left at a glance; it survives popup reloads and app restarts by restoring the linked issue and refreshing its stats from GitLab

### Improvements

- **"Show time estimate" setting** — toggle the estimate badges per connection in the Integrations settings; enabled by default for GitLab

## [0.11.0] - 2026-06-24

### Improvements

- **Connections moved into the settings sidebar** — your saved Kimai connections are now listed directly in the settings sidebar, each showing its name, URL and an indicator for the active connection. Click a connection to jump straight to editing it
- **Refined issue integration settings layout** — reorganized the Integrations settings for a cleaner, easier-to-scan layout

## [0.10.0] - 2026-06-24

### New Features

- **Gitea issue integration** — link Gitea issues to your time entries alongside the existing GitLab and GitHub providers. Supports issue search, open/all state and assignee filtering, include/exclude label filters, and **spent-time sync** to the linked issue when the timer stops (Gitea's native time-tracking endpoint), mirroring the GitLab integration
- **macOS True Tray mode** — hide the app from the Dock and Cmd+Tab so KimaiTray lives purely in the menu bar

### Improvements

- **Pick the project / repository from a list** — instead of typing the project path or repo by hand, load and search the projects/repositories your token can access (GitLab projects, GitHub & Gitea repos) and pick one; manual entry is still available as a fallback. The settings field is now the **default repository**, and the new-timer form has its own repository picker so you can browse another repo's issues per timer without changing the default
- **Pick the connection to configure directly in Integrations settings** — a connection picker (as tabs) at the top of the Integrations section lets you edit any connection's issue-integration settings without first switching the active connection elsewhere; the active connection is marked
- **API version shown per integration provider** — the Integrations settings now display which API version each provider targets (GitLab v4, GitHub REST v3, Gitea v1) under the provider selector
- **Issue integration requests now go through the native HTTP layer** — GitLab, GitHub and Gitea API calls are routed via the Tauri HTTP plugin instead of the webview's `fetch`, so they are no longer subject to browser CORS restrictions. This fixes "Connection failed" against self-hosted instances (e.g. a local Gitea at `http://localhost:3000`) that don't send permissive CORS headers

## [0.9.0] - 2026-06-17

### New Features

- **Pick tags from existing Kimai tags** — the tag field is now a searchable select that lists the tags already defined in Kimai, complete with their colors, and supports adding multiple tags. Kimai only attaches tags that already exist, so picking from the list ensures the tags actually stick
- **Per-connection favorites** — favorite tasks are now scoped to the active connection instead of being shared globally; existing favorites are migrated onto the current connection on first launch
- **Test settings section** — a new section with a tool to move favorites from one connection to another (handy when migrating to a new Kimai server)
- **Refresh button in the New Task form** — reloads the projects, activities and tags lists on demand

### Bug Fixes

- **Fixed elapsed time calculation on macOS** — Kimai serializes timezone offsets without a colon (e.g. `+0200`), which the macOS webview did not parse reliably; datetimes are now normalized so the elapsed time is correct
- **Fixed UI jumping when deleting a recent task** — the delete confirmation now keeps the row's original height instead of collapsing to a single line

## [0.8.2] - 2026-06-17

### Improvements

- **Changed the default language to English** — fresh installs without a saved language preference now start in English instead of Slovak

### Documentation

- **Added a download section to the README** — release badges and a prominent link to the [releases page](https://github.com/Engazan/KimaiTray/releases) at the top
- **Corrected the README** — fixed the CI/CD trigger description (runs on version tags and manual dispatch, not on push/PR) and filled in missing entries in the project structure

## [0.8.1] - 2026-06-15

### Bug Fixes

- **Completed the KimaiMate → KimaiTray rename** — fixed the bundle identifier (`eu.engazan.kimaimate` → `eu.engazan.kimaitray`), the window title and the About links so the app, its data directory and its resources are consistently named KimaiTray. Existing settings, API tokens, favorites, hidden tasks and paused timers are migrated automatically on first launch after updating, so no data is lost
- **Fixed Recent/Today tab bar background in transparent theme** — replaced the opaque white background with frosted glass so macOS vibrancy shows through instead of a solid bar
- **Updated the application icon** — new icon with proper macOS safe-area padding so it no longer renders oversized in the Dock and the app switcher

## [0.8.0] - 2026-06-12

### New Features

- **Configurable Linux popup monitor placement** — added tray popup settings for choosing the active monitor or a specific monitor, with corner/center placement options

### Improvements

- **README preview image** — added an application preview image to the README

### Bug Fixes

- **Fixed custom start time picker clipping** — rendered the date/time picker as an overlay so it stays usable inside constrained popup layouts — thanks to [@4713n](https://github.com/4713n) ([#4](https://github.com/Engazan/KimaiTray/pull/4))
- **Fixed tray content accessibility with multiple paused timers** — made the timer area scroll independently so recent tasks and today entries remain reachable — thanks to [@4713n](https://github.com/4713n) ([#5](https://github.com/Engazan/KimaiTray/pull/5))
- **Fixed idle dialog refresh after stopping timers** — invalidated timesheet cache after idle-dialog stop/discard actions and guarded dialog display when no Kimai client is available

### Translations

- Added popup monitor placement translations for EN, SK, CS, DE, UK

## [0.7.2] - 2026-05-28

### New Features

- **Paused timer description hover** — new setting to show the timer description as a tooltip when hovering over a paused timer

### Bug Fixes

- **Fixed elapsed timer freezing on Linux** — prevented elapsed timer from freezing in detached mode on Linux

## [0.7.1] - 2026-05-27

### Bug Fixes

- **Fixed Windows build warning** — gated macOS-only vibrancy static behind `cfg(target_os = "macos")` to silence unused import warning on Windows builds

## [0.7.0] - 2026-05-27

### New Features

- **Auto-insert issue URL** — new toggle in integration settings to automatically add the issue URL to the timer description when selecting an issue in the new task form
- **Timer card animations** — smooth slide-in/fade entry and exit animations on active timer, paused timer, and empty state cards (respects "reduce visual effects" setting)

### Bug Fixes

- **Reduced popup flickering** — position the popup window before showing instead of show-then-reposition, eliminating the visible flash on open
- **Batched query invalidation** — consolidated triple `invalidateQueries` calls into a single predicate-based invalidation across all hooks to reduce cascading re-renders
- **Skipped redundant native calls** — `useAppearance` now caches previous values and skips unchanged `setPopupSize`/`setPopupVibrancy`/`setPopupCornerRadius`/`setDisplayMode` calls
- **Fixed horizontal scroll in new task form** — prevented overflow when selecting an issue with a long title in the issue picker

### Translations

- Added auto-insert URL translations for EN, SK, CS, DE, UK

## [0.6.0] - 2026-05-26

### New Features

- **Favorites** — mark any recent task as a favorite with the star icon for one-click timer start; favorites are persisted locally and shown in a dedicated section above recent tasks across all popup layouts (classic, focus, taskbar, timeline)

### Translations

- Added favorites translations for EN, SK, CS, DE, UK

## [0.5.2] - 2026-05-21

### Bug Fixes

- **Fixed "Verification failed" when starting from recent** — active timesheets are now fetched from the server before starting a new timer, eliminating race conditions caused by stale cached state
- **Notes and tags copied from recent entries** — description and tags are now carried over when restarting a timer from the recent tasks list

## [0.5.1] - 2026-05-21

### Improvements

- **Label filter always visible** — the "Filter by labels" field is now always shown in integration settings (disabled with a hint until connection is tested and labels are loaded)

## [0.5.0] - 2026-05-21

### New Features

- **Label filter for issues** — filter issues by labels from your GitLab or GitHub project; available labels are fetched automatically after a successful connection test and displayed as colored, toggleable chips in the integration settings

### Translations

- Added label filter translations for EN, SK, CS, DE, UK

## [0.4.1] - 2026-05-20

### Bug Fixes

- Fixed duplicate "Recent" heading in the tray popup — thanks to [@4713n](https://github.com/4713n) for the contribution ([#1](https://github.com/engazan/KimaiTray/pull/1))

## [0.4.0] - 2026-05-20

### New Features

- **Issue Integration** — optional GitLab/GitHub issue linking when starting timers, with searchable issue picker, per-connection configuration, and action buttons (open in browser, add URL/title to description, copy URL)
- **GitLab Time Sync** — automatically log spent time to the linked GitLab issue when the Kimai timer stops
- **Assigned to me filter** — toggle to show only issues assigned to the authenticated user
- **Issue link in active timer** — when the timer description contains an integration URL, a quick-open button appears next to the description

### Translations

- Added full integration translations for EN, SK, CS, DE, UK

## [0.3.2] - 2026-05-20

### New Features

- **Configurable tray click actions** — left and right click behavior can now be set independently in General settings (toggle popup or do nothing for left; context menu or toggle popup for right); useful for Linux users where left click may not work

### Bug Fixes

- Fixed excessive empty space above and below active timer in Focus layout (removed forced `min-height` and vertical centering from timer area)

## [0.3.1] - 2026-05-20

### Bug Fixes

- Fixed tray icon click handling on Linux — platform-specific code paths for tray events (Linux lacks `MouseButtonState`, so click is handled without button state matching)

## [0.3.0] - 2026-05-19

### New Features

- **Popup Layout Settings** — 4 configurable layout options: Classic, Focus, Taskbar, Timeline
- **UI Size Setting** — choose between Small, Default, and Large popup size (replaces compact toggle)
- **Feature Toggles** — enable/disable note, tags, customer filter, and custom start time from Settings
- **Global Keyboard Shortcuts** — configurable hotkeys with shortcut hints in tray menu
- **Update Settings** — auto-update toggle and manual "Check for Updates" button
- **Linux Tray Support** — Show/Hide menu item for Linux compatibility
- **About Section Links** — GitHub repository and issue tracker links in About

### Bug Fixes

- Shortcuts now fire only on key press (not release)
- Popup correctly positions under the tray icon
- Shortcut hint displayed in tray menu

## [0.2.0] - 2025-12-15

### New Features

- Hide and delete actions for recent tasks
- Searchable select with filtering for task form dropdowns
- Show/Hide menu item for Linux tray compatibility
- Updater and process plugins for auto-updates

### Bug Fixes

- Improved text readability on transparent vibrancy theme
- Build trigger fixed to only run on tag push

## [0.1.1] - 2025-11-01

### Changes

- Renamed KimaiMate to KimaiTray across the application
- Initial time creation fix

## [0.1.0] - 2025-10-01

Initial release.

- Kimai API integration with secure token storage
- System tray with active timer display
- Start/stop/switch tasks from popup
- Recent tasks list
- Today's time tracking history
- Multi-language support
- Multi-connection support
- Tags support
- Fake-pause timer
- Idle detection
- Appearance and timer settings
- Edit current timer
