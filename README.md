<p align="center"><img src="public/logo.svg" width="96" alt=""></p>
<h1 align="center">Holocom</h1>
<p align="center">Your SWTOR character on Discord, your DPS on screen, your replies on stream.</p>
<p align="center">
  <a href="https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe"><b>Download for Windows</b></a> ·
  <a href="CHANGELOG.md">What’s new</a> ·
  <a href="https://github.com/LOCALGLOCKUSR/SWTOR/issues">Report a bug</a>
</p>

![Holocom home page: character, checks and Discord card](docs/images/home.png)

Holocom reads the combat log that Star Wars: The Old Republic writes on your PC. It never reads the game's memory, its network traffic or your screen.

## Features

- **Discord card**: character, discipline, area and server, then DPS or HPS in combat.
- **Combat**: live DPS and HPS, and a history of your last 500 fights, kept on your PC.
- **Stream**: an OBS overlay ready to use, and a reply bubble you open over the game with `Ctrl+Shift+Enter`.
- **Launcher password** (optional): typed for you when you press **Play SWTOR**.
- **Mini window**: your DPS in a small bar that stays on top.
- English and French. Combat logs work in every game language.

![Holocom combat page: live DPS and fight history](docs/images/combat.png)

## Install

1. Run [Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe) on Windows 10 or 11 (64-bit). It does not need administrator rights.
2. In SWTOR, open **Preferences → Combat Logging** and tick **Enable combat logging to file**.
3. Start both with **Play SWTOR** on your desktop.

Windows may say that the publisher is unknown, because Holocom has no paid certificate. Choose **More info → Run anyway**, or check the file first against `SHA256SUMS.txt` in the [release](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest).

Or with PowerShell:

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

**Coming from Holocom 0.8?** It updates itself to this version. Your settings and your `overlay.html` are kept.

Updates are signed, download in the background and install when you quit Holocom, never while SWTOR is running.

## Launcher password

The SWTOR launcher never remembers your password. If you save it in **Settings → Launcher password**, Holocom types it when you press **Play SWTOR**.

- Windows encrypts it for your account on this PC (DPAPI). It is not in the logs or the diagnostic, and it is deleted when you uninstall Holocom.
- Holocom only types while the real `launcher.exe` of your game is in front, in a field that hides the text. If it finds none, it types nothing.
- The launcher runs as administrator, so Windows may ask for your permission each time.
- Your security key is not saved: keep typing that code yourself.
- Anyone who can use your Windows session can sign in to SWTOR. Do not use this on a shared PC.

This does not touch the game or its files, but it is not an official feature: use it at your own risk.

## OBS

Add a **Browser** source, 1920 × 1080, with this address:

```
http://127.0.0.1:43187/overlay
```

To use your own page, save it as `%LOCALAPPDATA%\Holocom\overlay.html`. It can read:

| Address | Content |
|---|---|
| `/api/state` | Character, area, health, fight, DPS and HPS |
| `/api/say` | The reply bubble on screen, if any |
| `/api/game-icon?name=discipline-folie` | A game icon, read from your own SWTOR |

They answer only on your PC, and only to pages opened from this address.

## Something is wrong

The home page shows what is missing, with a button to fix it.

- **SWTOR was not found**: choose the folder that contains `launcher.exe`.
- **No combat log**: check step 2 above, then enter the world with a character.
- **OBS shows nothing**: close any older Holocom that is still in the notification area.

For anything else, use **Settings → Copy diagnostic** and [open an issue](https://github.com/LOCALGLOCKUSR/SWTOR/issues).

## Build it

You need [Node.js 22](https://nodejs.org), [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run dev         # the interface in a browser, with sample data
npx tauri dev       # the real app
npm test            # the engine
npx tauri build     # the installer
```

| Folder | Content |
|---|---|
| `core/` | Engine in Rust: combat log, Discord, game detection, icons, OBS server |
| `src-tauri/` | Windows, tray icon, shortcut, updates, installer |
| `src/` | Interface in React |
| `scripts/` | Release files and Windows tests |
| `docs/` | [Design](docs/design.md) and [how to publish a version](docs/release.md) |

## License

[MIT](LICENSE). Holocom is a fan project, not affiliated with Broadsword, Electronic Arts or Lucasfilm. SWTOR icons are read from your own game and are never redistributed.
