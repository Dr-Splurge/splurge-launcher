// Packs release-linux/linux-unpacked twice: SplurgeLauncher-SteamOS.tar.gz, which installed copies update from, and
// (on Windows) SplurgeLauncher-SteamDeck.AppImage, the single file people download: it installs itself and opens.
// Windows has no Unix file permissions, so they're set here: programs and libraries executable, the rest not.
const { execFileSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const tar = require('tar')

const out = path.resolve(__dirname, '..', process.argv[2] || 'release-linux')
// Packed straight from the build folder (copies of app.asar get locked by Windows right after they're made).
const stage = path.join(out, 'linux-unpacked')
const icon = [path.join(__dirname, '..', 'build', 'icon.png'),
  require.resolve('app-builder-lib/templates/icons/electron-linux/256x256.png')].find(fs.existsSync)
fs.copyFileSync(icon, path.join(stage, 'icon.png'))
const { version } = require('../package.json')
fs.writeFileSync(path.join(stage, 'splurge-version'), version + '\n') // read by AppRun below

// What Steam and the app menu start. Steam's Game Mode preloads its overlay and Steam-runtime libraries into
// everything it launches, and Chromium-based apps like this one can freeze on them (endless loading, can't
// quit), so they're removed first. X11 is forced because Game Mode's display is X11. Output goes to a log.
fs.writeFileSync(path.join(stage, 'splurge-launcher'), `#!/bin/bash
here="$(dirname "$(readlink -f "$0")")"
log="$HOME/.cache/splurge-launcher.log"
mkdir -p "$HOME/.cache"
unset LD_PRELOAD
export LD_LIBRARY_PATH="$here"
flags=(--ozone-platform=x11)
"$here/splurge-launcher-bin" "\${flags[@]}" "$@" >"$log" 2>&1
code=$?
# Some systems block Chromium's sandbox, and it then stops at once with a sandbox error: try again without it.
if [ $code -ne 0 ] && grep -qiE "no usable sandbox|SUID sandbox helper" "$log"; then
  exec "$here/splurge-launcher-bin" "\${flags[@]}" --no-sandbox "$@" >>"$log" 2>&1
fi
exit $code
`.replace(/\r\n/g, '\n'))

fs.writeFileSync(path.join(stage, 'install.sh'), `#!/bin/bash
# Installs Splurge Launcher for this user, adds it to the app menu and to Steam (so it shows in Game Mode).
set -e
here="$(cd "$(dirname "$0")" && pwd)"
dest="$HOME/Applications/SplurgeLauncher"

echo ""
echo "========================================="
echo "   Splurge Launcher — SteamOS Installer"
echo "========================================="
echo ""

echo "[1/5] Copying files to $dest..."
# Copied beside the old installation first, so a full disk or an interruption leaves that one working.
rm -rf "$dest.setup"
mkdir -p "$dest.setup" "$HOME/.local/share/applications"
cp -a "$here/." "$dest.setup/"
echo "       Copied $(find "$dest.setup" -type f | wc -l) files."

echo "[2/5] Replacing the old installation..."
rm -rf "$dest"
mv "$dest.setup" "$dest"
# The copy installed under the app's old name (Urge to Splurge) and its menu entry.
rm -rf "$HOME/Applications/UrgeToSplurge" "$HOME/.local/share/applications/urge-to-splurge.desktop"

echo "[3/5] Creating app menu shortcut..."
desktop="$HOME/.local/share/applications/splurge-launcher.desktop"
cat > "$desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Splurge Launcher
Exec="$dest/splurge-launcher" %u
Icon=$dest/icon.png
Categories=Game;
MimeType=x-scheme-handler/nxm;x-scheme-handler/ror2mm;
EOF
chmod +x "$desktop"
echo "       Done."

echo "[4/5] Adding to Steam library..."
if "$dest/splurge-launcher" --steam-sync; then echo "       Done."; else echo "       Couldn't add it to Steam."; fi

echo "[5/5] Verifying installation..."
if [ -x "$dest/splurge-launcher" ]; then
  echo "       OK — splurge-launcher is installed and executable."
else
  echo "       WARNING — splurge-launcher may not have installed correctly."
fi

echo ""
echo "========================================="
echo "   Installation complete!"
echo "========================================="
echo ""
echo "Switch to Game Mode (Steam restarts) and"
echo "it will be in your Library under Non-Steam."
echo ""
read -n 1 -s -r -p "Press any key to close..." || true
echo ""
`.replace(/\r\n/g, '\n'))

// What the AppImage runs. Only the installed copy is ever used, so updates and Steam shortcuts work the same way
// however the app was installed.
fs.writeFileSync(path.join(out, 'AppRun'), `#!/bin/bash
here="$(dirname "$(readlink -f "$0")")/linux-unpacked"
dest="$HOME/Applications/SplurgeLauncher"
log="$HOME/.cache/splurge-launcher-install.log"
mkdir -p "$HOME/.cache"
# These would make the installed app think it is this file. Steam's own libraries can break the tools used here.
unset APPIMAGE APPDIR ARGV0 OWD LD_PRELOAD LD_LIBRARY_PATH
cd "$HOME"

new="$(cat "$here/splurge-version")"
old="$(cat "$dest/splurge-version" 2>/dev/null)"
newest="$(printf '%s\\n' "$new" "$old" | sort -V | tail -n 1)"
# Already open, or this version or a newer one is installed: just open it.
if [ -x "$dest/splurge-launcher" ] && { [ "$newest" = "$old" ] || pgrep -f "^$dest/splurge-launcher-bin" >/dev/null; }; then
  exec "$dest/splurge-launcher" "$@"
fi

bash "$here/install.sh" </dev/null >"$log" 2>&1 & job=$!
if command -v zenity >/dev/null; then
  (tail --pid=$job -f /dev/null; echo 100) | zenity --progress --pulsate --auto-close --no-cancel --width=360 \\
    --title="Splurge Launcher" --text="Installing. It opens by itself when it's done." >/dev/null 2>&1 &
fi
if ! wait $job; then
  text="Splurge Launcher couldn't be installed. Check that there is about 1 GB of free space, then open the file again. Details: $log"
  zenity --error --width=360 --title="Splurge Launcher" --text="$text" 2>/dev/null || kdialog --error "$text" 2>/dev/null || echo "$text"
  exit 1
fi
notify-send -a "Splurge Launcher" "Splurge Launcher is installed" "It will be in your Steam library in Game Mode. You can delete the file you downloaded." 2>/dev/null
exec "$dest/splurge-launcher" "$@"
`.replace(/\r\n/g, '\n'))
fs.writeFileSync(path.join(out, 'splurge-launcher.desktop'), '[Desktop Entry]\nType=Application\nName=Splurge Launcher\nExec=AppRun\nIcon=splurge-launcher\nCategories=Game;\n')
for (const name of ['splurge-launcher.png', '.DirIcon']) fs.copyFileSync(icon, path.join(out, name))

const executable = p => /(^|\/)(AppRun|splurge-launcher(-bin)?|chrome-sandbox|chrome_crashpad_handler|install\.sh|7za)$|\.so(\.\d+)*$/.test(p)
const pack = (options, files) => tar.c({
  portable: true, ...options,
  filter: (p, stat) => {
    const unixPath = p.replace(/\\/g, '/')
    stat.mode = stat.isDirectory() ? 0o40755 : executable(unixPath) ? 0o100755 : 0o100644
    return true
  },
}, files)
const report = file => console.log('packed', file, Math.round(fs.statSync(file).size / 1048576) + 'MB')

// The two tools an AppImage is made with, kept in .tools. Only these exact files are accepted.
async function tool(name, url, sha256) {
  const file = path.join(__dirname, '..', '.tools', name)
  if (!fs.existsSync(file)) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url} answered ${res.status}`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
  }
  if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== sha256) throw new Error(`${file} is not the expected file`)
  return file
}

async function appImage() {
  const runtime = await tool('runtime-x86_64', 'https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64',
    '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d')
  const zip = await tool('squashfs-tools-ng-1.3.2-mingw64.zip', 'https://infraroot.at/pub/squashfs/windows/squashfs-tools-ng-1.3.2-mingw64.zip',
    '891b1ed46dd856d05e429b01de2c7d86175a4c22478b5a6770f94b9c2100d0f6')
  const tools = path.dirname(zip)
  execFileSync(path.join(__dirname, '../vendor/7zip/win/7z.exe'), ['x', '-y', `-o${tools}`, zip], { stdio: 'ignore' })

  const plain = path.join(out, 'appimage.tar'), image = path.join(out, 'appimage.sqfs')
  await pack({ cwd: out, file: plain }, ['AppRun', 'splurge-launcher.desktop', 'splurge-launcher.png', '.DirIcon', 'linux-unpacked'])
  const input = fs.openSync(plain, 'r')
  try {
    execFileSync(path.join(tools, 'squashfs-tools-ng-1.3.2-mingw64/bin/tar2sqfs.exe'), ['-q', '-f', '-c', 'zstd', image], { stdio: [input, 'inherit', 'inherit'] })
  } finally { fs.closeSync(input) }
  const file = path.join(out, 'SplurgeLauncher-SteamDeck.AppImage')
  fs.writeFileSync(file, Buffer.concat([fs.readFileSync(runtime), fs.readFileSync(image)]))
  for (const f of [plain, image]) fs.rmSync(f)
  report(file)
}

;(async () => {
  const file = path.join(out, 'SplurgeLauncher-SteamOS.tar.gz')
  await pack({ gzip: true, cwd: stage, prefix: 'SplurgeLauncher', file }, fs.readdirSync(stage))
  // What installed copies read to find and check an update (electron/deck-updater.ts).
  const sha512 = crypto.createHash('sha512').update(fs.readFileSync(file)).digest('base64')
  fs.writeFileSync(path.join(out, 'latest-steamos.json'), JSON.stringify({ version, sha512 }))
  report(file)
  if (process.platform === 'win32') await appImage()
})().catch(e => { console.error(e); process.exit(1) })
