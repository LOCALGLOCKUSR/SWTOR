# Holocom

Discord Rich Presence for **Star Wars: The Old Republic**. Holocom reads the combat log, shows a live character sheet, and updates Discord automatically.

[Download Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe) · [Latest release](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest) · [MIT license](LICENSE)

Holocom is a fan project. It is not affiliated with Broadsword, Electronic Arts, or Lucasfilm.

## Install

1. Download [Holocom-Setup.exe](https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe).
2. Run the installer. Git and Node.js are not required.
3. Use the **Play SWTOR** shortcut.

The installer places Holocom in `%LOCALAPPDATA%\Holocom` and creates two shortcuts with the Holocom icon:

- **Play SWTOR** starts the game and Holocom together
- **Holocom** opens only the app

Install from PowerShell:

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex
```

Holocom needs Microsoft Edge WebView2, which is already present on an up-to-date Windows 10 or Windows 11 PC. If the window does not open, the details are in `%LOCALAPPDATA%\Holocom\holocom.log`.

## First session

1. In SWTOR: **Preferences → Combat Log → Enable combat logging to a file**.
2. Open Discord.
3. Start the game with **Play SWTOR**.

Holocom looks for SWTOR in Steam, in the Windows registry, and in the usual folders of every drive. If it is not found, paste the game folder in Holocom. Steam installs start through Steam, the others through the official launcher.

Holocom starts with the game, not with Windows. Closing the window leaves it in the notification area. **Quit** stops it. It also closes when SWTOR closes.

## Updates

At launch, Holocom checks the latest release on GitHub. If a newer version exists, it downloads that version, replaces the app, and starts again. The game path is kept.

If Holocom is already open when a newer release appears, a banner in the window shows the update. **Update now** downloads and installs it. You do not need to run Holocom-Setup.exe again for a normal update.

The download is checked against the SHA-256 published with the release. The installed version is only moved aside, and it comes back if the update fails.

If GitHub cannot be reached, Holocom starts the version that is already installed.

## Discord presence

Everyone uses the same Holocom Discord application. Nobody needs to create an application, paste an ID, or upload logos.

The card uses what Discord allows:

- Large image: discipline, or combat style while the discipline is unknown
- Small image: faction once it is confirmed, otherwise the role
- Main line: character and style, or DPS and healing during combat
- Status line: area and server, or the target during combat

The rest of the character sheet stays in the Holocom window.

## What is detected

Holocom finds the combat log folder, including when Documents is redirected by OneDrive:

- `Documents\Star Wars - The Old Republic\CombatLogs`
- `OneDrive\Documents\Star Wars - The Old Republic\CombatLogs`

French, English, or German combat logs all work: Holocom reads the identifiers, not only the labels.

It then shows:

- the character, server, and area
- the combat style, discipline, and role
- combat, target, health, damage, healing, and companion

Faction and origin story appear only after a certain signal: a starting planet, a faction fleet, or a class-story companion. Combat style is not used to guess them, because a style can be played on both sides.

The log does not contain level, gear, weapon, guild, or alignment. Holocom does not read game memory, intercept the network, or read the screen.

## Logos

In the app, Holocom reads the Empire and Republic logos, plus combat style, discipline, and role icons, from your SWTOR install. Those game files are not redistributed in this repository. If the game is missing, Holocom shows its own emblems.

On Discord, the card uses the images already published on the Holocom application.

Star Wars: The Old Republic and its logos belong to their respective owners. Holocom reads those logos from the player's own game install. They are not part of this repository and are not covered by the MIT license.

## Uninstall

From Windows Settings, or with:

```powershell
irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/uninstall.ps1 | iex
```

## Development

```bash
npm install
npm run dev
npm test
npm run lint
```

Without `HOLOCOM_AUTO=1`, the page replays a sample session.

The Windows app is built with:

```bash
dotnet publish windows/HolocomApp/Holocom.csproj -c Release -r win-x64 --self-contained true
```

## License

Holocom source code is published under the [MIT license](LICENSE).
