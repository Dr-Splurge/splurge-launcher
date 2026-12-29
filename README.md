<div align="center">

<img src="src/assets/logo.png" width="170" alt="Splurge Launcher logo">

# Splurge Launcher

**One home for your PC games, mods and fan-made ports.**<br>
Made for mouse, keyboard and controller, on Windows and Steam Deck.

[![Latest version](https://img.shields.io/github/v/release/Dr-Splurge/splurge-launcher?style=for-the-badge&color=a03cff&label=version)](https://github.com/Dr-Splurge/splurge-launcher/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Dr-Splurge/splurge-launcher/total?style=for-the-badge&color=7a1fd6)](https://github.com/Dr-Splurge/splurge-launcher/releases)
![Windows and Steam Deck](https://img.shields.io/badge/Windows%20%7C%20Steam%20Deck-2a1140?style=for-the-badge)

### [⬇ Download for Windows or Steam Deck](https://github.com/Dr-Splurge/splurge-launcher/releases/latest)

<img src="docs/images/discover.jpg" width="900" alt="Browsing ports in Recomps and Ports">

</div>

## What it does

🎮 **Your library in one place.** Add games, mark favorites, make collections, and start everything from the same screen.

🧩 **Mods without the mess.** Browse and install mods from Thunderstore, or from Nexus Mods with your own Nexus account. Switch them on or off, change their order and keep separate profiles.

🕹️ **Recomps and Ports.** Switch the whole app to a catalog of thousands of fan-made PC ports of console games. Install them, keep them updated, and back up your saves.

📺 **Works from the couch.** Every screen can be used with a controller, and Recomps and Ports has its own TV mode.

🔎 **Search in many places at once.** Look a game up across the websites you have switched on.

🔄 **Keeps itself up to date.** New versions are offered inside the app.

## A look around

<table>
  <tr>
    <td width="50%"><img src="docs/images/library.jpg" alt="Library of ports"><br><div align="center"><b>Your ports library</b></div></td>
    <td width="50%"><img src="docs/images/app.jpg" alt="Page of one port"><br><div align="center"><b>Versions, mods and saves for each port</b></div></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/tv.jpg" alt="TV mode"><br><div align="center"><b>TV mode</b></div></td>
    <td width="50%"><img src="docs/images/mods.jpg" alt="Mods page"><br><div align="center"><b>Mods</b></div></td>
  </tr>
</table>

## Install

### Windows

1. Open the [latest release](https://github.com/Dr-Splurge/splurge-launcher/releases/latest) and download the file that starts with **Splurge-Launcher-Setup**.
2. Run it and follow the steps.

Windows may warn you about an unknown publisher, because the app isn't signed. Choose **More info**, then **Run anyway** if you want to go ahead.

### Steam Deck

1. In Desktop Mode, download [**SplurgeLauncher-SteamDeck.AppImage**](https://github.com/Dr-Splurge/splurge-launcher/releases/latest/download/SplurgeLauncher-SteamDeck.AppImage).
2. Double-click it, and choose to continue when it asks if you trust it.
3. It installs itself, adds itself to your Steam library and opens. You can then delete the download.

If double-clicking does nothing, right-click the file, choose **Properties**, then **Permissions**, and allow it to run.

## Good to know

- Splurge Launcher doesn't host any games. Search results come from other websites, which have nothing to do with this project. Only download what you have the right to use.
- Many ports need files from your own copy of the original game. The app tells you which ones, and never provides them.
- The ports catalog is by [Quiver](https://quiverlauncher.com). Splurge Launcher is not affiliated with Quiver, Valve, or the makers of any game shown here. Game names and artwork belong to their owners.

## Something not working?

[Open an issue](https://github.com/Dr-Splurge/splurge-launcher/issues) and say what you did, what happened, and whether you're on Windows or Steam Deck.

<details>
<summary><b>Building it yourself</b></summary>

You need [Node.js](https://nodejs.org) 24.

```sh
npm install
npm run dev     # run it while working on it
npm test        # automatic tests
npm run build   # make the Windows installer
```

Built with Electron, React, TypeScript and Tailwind CSS.

</details>
