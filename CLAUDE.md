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
- Preview without a device: `python3 -m http.server -d screen` and open `/?mood=code&scores`. Useful parameters: `mood`, `theme`, `scores`.

## Events sent to the screen
`deskbuddy.activity`, `deskbuddy.music`, `deskbuddy.scores`, `deskbuddy.logo`, `deskbuddy.calendar`. They are sent in
`Sources/main.swift`. To show new data, send a new event there and listen for it in the screen the way
`deskbuddy.calendar` is handled. Use the Mac's time (`ts`, `tz`), because the Car Thing's clock can be wrong.

## Rules
- `push-screen.sh` replaces the screen on the device and needs USB. Ask before running it.
- Never commit anything from `~/DeskBuddy` (Spotify tokens, settings, logs with personal details).
- macOS only: the helper cannot be compiled on Linux.
