# Desk Buddy: notes for Claude

A Mac menu bar helper (Swift, `Sources/`) sends JSON-like events over Bluetooth to a web page (`screen/`) running on a
Spotify Car Thing with Nocturne firmware.

## Where to make a change
| The person wants to change | Edit | Then |
|---|---|---|
| Teams | `teams` in `~/DeskBuddy/config.json` | nothing, it is re-read at each refresh |
| App-to-mode rules, sleep time, device name, Spotify ID | `~/DeskBuddy/config.json` | quit and reopen the helper |
| Theme, corner name, idle ticker text | `screen-src/custom.json` | `bash screen-src/build.sh`, then `bash push-screen.sh` |
| The race track | `screen-src/race-track/track.js`, `track.css` | same |
| Today's games list (middle left) | `screen-src/race-track/games.js`, `games.css` | same |
| Which games count as important | `isImportant` in `Sources/Sports.swift` (World Juniors: `favourite` and `today` in `WorldJuniors.swift`) | `bash install.sh` |
| What the dial does | `screen-src/race-track/controls.js`, `controls.css` (Spotify side: `Sources/Spotify.swift`) | same, plus `bash install.sh` for the Swift side |
| Anything else on the screen | see "Changing the screen" | same |
| What data is sent | `Sources/*.swift` | `bash install.sh` |

If `~/DeskBuddy/config.json` has no `teams` list, add one. The built-in list in `Sources/Sports.swift` is only a fallback.
Team format is `league path:ESPN team id`. Check an id before using it:
`https://site.api.espn.com/apis/site/v2/sports/<league path>/teams/<id>`

## Changing the screen
- The original React source is lost. `screen-src/base/` is a minified build. Do not reformat it or edit `screen/assets/index-rt1.*`
  by hand, because `build.sh` overwrites those two files.
- Make screen changes as text replacements in `screen-src/race-track/patch.py`. Its `rep(old, new)` stops if `old` is not
  found exactly once. Add new components to `track.js`; `I.jsx` / `I.jsxs` is the JSX runtime and `q` is React there.
- The screen is 800x480. The layout is tight: check for overlap with the track (top) and ticker (bottom 120px).
- Preview without a device: `python3 -m http.server -d screen` and open `/?mood=code&scores`. Useful parameters: `mood`, `theme`, `scores`, `games`
  (made-up games; `games=3` shows three).
- While today's list shows, `c.current.side` is on: the driver's world moves 80px right and he stays out of the list. Check
  every mood with and without `games`.

## Events sent to the screen
`deskbuddy.activity`, `deskbuddy.music`, `deskbuddy.scores`, `deskbuddy.logo`, `deskbuddy.calendar`, `deskbuddy.games`. They are sent in
`Sources/main.swift`. To show new data, send a new event there and listen for it in the screen the way
`deskbuddy.calendar` is handled. Use the Mac's time (`ts`, `tz`), because the Car Thing's clock can be wrong.

## The dial and buttons
- They reach the page as browser events: turning the dial is `wheel` (`deltaX`, right is positive), pressing it is `Enter`,
  the four top buttons are `1` to `4`, the settings button is `m`, the back button is `Escape`. Only the dial is used so far.
- The screen talks to the Mac with a WebSocket `request`. Nocturne passes it on as a `call` to the helper, which answers it in
  `handleControl` in `main.swift`. Use Nocturne's own method names (`spotify.player.next`, `.previous`, `.volume`, `.play`,
  `.pause`...): it checks their parameters, and may not pass on made-up names.
- Helper errors that start with `deskbuddy: ` are shown on the screen as they are.
- Controls need the `user-modify-playback-state` permission and Spotify Premium.

## How wireless screen updates work
- `push-screen.sh` copies `screen/` to `~/DeskBuddy/outbox/screen`, then writes an id to `~/DeskBuddy/outbox/push`. The helper
  packs it (`ScreenPackage.swift`), sends it (`ScreenPusher.swift`) and reports in `outbox/status.txt` as id, state, text.
- It uses Nocturne's own updater: `ota.begin` with kind `builtinWebapp`, then `ota.package_ready`; the device pulls pieces with
  `device.ota.transfer`. The version must be newer than the installed one, so it is the installed version plus a UTC timestamp.
- Only `index.html` and files it leads to by name are sent. A script is added to `index.html` in the package that reloads the page
  on `ota.complete`. The package is stored-block zstd because macOS has no zstd encoder.

## The browser version (`docs/`) and Mac desktop app (`mac-app/`)
- Separate from the Car Thing screen: a change in one does not reach the other. No build step, plain ES modules.
- `espn.js` gets the data (a port of `Sources/Sports.swift`), `app.js` draws it, `track.js` is the race track, `buddy.js` is
  the driver (lifted from the minified bundle), `teams.js` is the picker's list.
- Browsers can read ESPN's `schedule`, `summary`, `news` and `scoreboard`, but not `teams` or `teams/<id>` (no CORS header).
- `layout()` in `app.js` picks `wide`, `tall` or `mini` (the widget, `?widget`) and sets `--u`, the unit for every size.
- Preview: `python3 -m http.server -d docs`, then `/#teams=nba.5,nhl.29`. `?mood=sleep` forces a mood.
- New file in `docs/`? Add it to `SHELL` in `sw.js`. The Mac app copies `docs/` in when `mac-app/build.sh` runs.

## Rules
- `push-screen.sh` replaces the screen on the device, over Bluetooth (`--usb` for a cable). Ask before running it.
- Never commit anything from `~/DeskBuddy` (Spotify tokens, settings, logs with personal details).
- macOS only: the helper cannot be compiled on Linux.
