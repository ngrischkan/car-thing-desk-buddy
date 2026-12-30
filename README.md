# Desk Buddy

A desk dashboard for the Spotify Car Thing. A pixel race driver copies whatever you're doing on your Mac, your
calendar runs along the top as a race track, and scores and headlines for your teams run along the bottom.

![Desk Buddy on the Car Thing](docs/preview.png)

A small menu bar app on the Mac sends everything to the Car Thing over Bluetooth, so the Car Thing only needs power.

## No Car Thing? Use any screen
The same dashboard runs in a browser on a phone, a tablet, a spare monitor or a computer. It has the clock, the driver,
your day's games on the race track, and the live ticker. There is nothing to sign in to.

![Desk Buddy in a browser](docs/preview-browser.png)

- **Browser:** open <https://ngrischkan.github.io/car-thing-desk-buddy/>, pick your teams and prop it up.
- **App:** install it from the browser. iPhone or iPad: Share > Add to Home Screen. Android or Chrome: Install app.
  Safari on a Mac: File > Add to Dock.
- **Mac desktop widget:** `bash mac-app/build.sh` builds an app with a dashboard window and a small widget that sits on
  the desktop. The menu bar icon has its size and an option to keep it on top.
- **Anywhere that takes a web page** (Notion, OBS, a browser start page): add `?widget` to the address for the small
  version, then your teams, like `?widget#teams=nba.5,nfl.5`. The settings panel can copy the `#teams` part for you.

Calendar and music need the Mac helper, so those are only on the Car Thing for now.

# The Car Thing version

## What you need
- A Spotify Car Thing flashed with [Nocturne](https://github.com/usenocturne/nocturne) and paired with your Mac over Bluetooth
- A Mac on macOS 12 or later with Apple's command line tools (`xcode-select --install`)
- Optional: a free Spotify developer app, to show what's playing

## Install

### 1. Mac helper
    bash install.sh
Builds the helper, installs it to `~/Applications`, and starts it at login. A flag appears in the menu bar
(🏳 = looking for the Car Thing, 🏁 = connected). macOS asks for Bluetooth and Calendar permission; allow both.
Rebuilding doesn't ask again: every build is signed with a certificate made on your Mac and kept in
`~/DeskBuddy/signing`. Keep that folder private, and don't delete it, or macOS will ask once more.

### 2. Car Thing screen
With the helper running and the flag showing 🏁:

    bash push-screen.sh

The helper sends the screen over Bluetooth, no cable. This needs Nocturne 4.1.0 or later. The Car Thing checks the
screen before swapping it in, and a dropped connection picks up where it left off.

- **First time only:** when it says it is installed, wait a minute, then unplug the Car Thing's power and plug it back
  in. After that, new screens show up by themselves.
- **Go back one screen:** flag menu > **Undo last screen update** (from the second push on).
- **Over USB instead:** plug the Car Thing into the Mac and run `bash push-screen.sh --usb`. This also keeps a backup of
  Nocturne's own screen on the device, and `bash restore-nocturne-screen.sh` (USB too) puts it back. If you only ever
  push over Bluetooth there is no such backup, so do the first push by USB if you want one.
- A Nocturne firmware update can bring back Nocturne's own screen. Push again if it does.

### 3. Spotify (optional)
1. Create an app at [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) with the redirect URI
   `http://127.0.0.1:8765/callback` and the Web API.
2. Put its Client ID in `~/DeskBuddy/config.json` as `spotifyClientId`, then quit and reopen the helper.
3. In the flag menu, pick **Connect Spotify…** and approve it in the browser. If you connected before the dial controls
   existed, the menu says **Allow music controls…** instead: pick it once.

The dial then controls your music (Spotify Premium only): turn it for volume, press it for the next song, press it twice
for the previous one. Some devices, such as iPhones, don't let other apps change their volume.

## Make it yours

### Your teams, apps and sleep time
Edit `~/DeskBuddy/config.json` on your Mac (flag menu > **Open settings file**). It is created on first run, and
`config.example.json` in this repo shows every option.

| Setting | What it does |
|---------|--------------|
| `teams` | Teams to follow, each as `"league path:ESPN team id"`. The id is the number in the team's page address on espn.com. Add this list yourself; without it you get the author's teams. |
| `customRules` | What the driver does for an app, e.g. `{"blender": "study"}`. Choices: desk, code, study, chat, music, read, think, sleep. |
| `sleepAfterMinutes` | Idle minutes before the driver falls asleep (0 = never). |
| `deviceNamePrefix` | How your Car Thing's Bluetooth name starts. |
| `spotifyClientId` | From step 3 of the install. |

Team examples: `basketball/nba:5` (Cavaliers), `baseball/mlb:5` (Guardians), `hockey/nhl:29` (Blue Jackets),
`football/college-football:130` (Michigan).

The list on the left shows your teams' games today, then other big ones in grey. A game leaves the list when it ends. Big ones are ranked against ranked in college
football and men's basketball, bowls with a ranked team, College Football Playoff games, NFL, NBA, NHL and MLB playoff
games, and World Juniors games (Canada's, listed with your teams, then everyone's from the quarterfinals). It hides on days with no games.

New teams show up at the next score refresh, within 10 minutes. For the other settings, quit and reopen the helper.

### Colors, the name in the corner, and the ticker text
Edit `screen-src/custom.json`:

| Setting | What it does |
|---------|--------------|
| `theme` | `""` (black and orange), `midnight`, `electric`, `michigan`, `sunset`, `racing` or `mono` |
| `name` | The name in the top left corner and on the idle ticker (6 letters or fewer fits best) |
| `idleText` | What the ticker says when there is nothing to show |

Then rebuild the screen and send it to the Car Thing:

    bash screen-src/build.sh
    bash push-screen.sh

### Let your Claude do it
Open this folder in [Claude Code](https://claude.com/claude-code) and ask in plain words. `CLAUDE.md` tells it how the
project works. For example:

- "Switch the teams to the Lakers and the Dodgers."
- "Use the sunset theme and put my name in the corner."
- "Make the driver read when I'm in Figma."
- "Show today's weather next to the clock."

Logs are in `~/DeskBuddy/`. They can include your app names and Bluetooth devices, so look before you share one.

## How the code is laid out
- `Sources/`: the Mac helper, in Swift. `Sports.swift` is the ticker, `CalendarWatch.swift` the calendar,
  `Spotify.swift` the music, `CarThingLink.swift` and `Wire.swift` the Bluetooth link,
  `ScreenPackage.swift` and `ScreenPusher.swift` the wireless screen updates.
- `docs/`: the browser version, plain files with no build step. GitHub Pages serves this folder.
- `mac-app/`: the Mac window and desktop widget, a thin app around `docs/`.
- `screen/`: the built web page that runs on the Car Thing.
- `screen-src/`: readable source for the race track and the dial controls, your look choices (`custom.json`), and the script that builds `screen/`.

**The original React source for the rest of the screen is lost.** `screen-src/base/` holds the built, minified page, and
changes are made as patches on top of it. After editing `screen-src/race-track/`, run `bash screen-src/build.sh`.

## License
MIT, see `LICENSE`. Fonts and other borrowed parts are listed in `THIRD-PARTY.md`.
