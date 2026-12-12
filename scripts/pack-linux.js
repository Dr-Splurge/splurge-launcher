// Packs release-linux/linux-unpacked (plus install.sh) into SplurgeLauncher-SteamOS.tar.gz with an install script.
// Windows has no Unix file permissions, so they're set here: programs and libraries executable, the rest not.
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

echo "[1/5] Removing old installation..."
rm -rf "$dest"
# The copy installed under the app's old name (Urge to Splurge) and its menu entry.
rm -rf "$HOME/Applications/UrgeToSplurge" "$HOME/.local/share/applications/urge-to-splurge.desktop"

echo "[2/5] Copying files to $dest..."
mkdir -p "$dest" "$HOME/.local/share/applications"
cp -a "$here/." "$dest/"
echo "       Copied $(find "$dest" -type f | wc -l) files."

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
"$dest/splurge-launcher" --steam-sync
echo "       Done."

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

const executable = p => /(^|\/)(splurge-launcher(-bin)?|chrome-sandbox|chrome_crashpad_handler|install\.sh|7za)$|\.so(\.\d+)*$/.test(p)
const file = path.join(out, 'SplurgeLauncher-SteamOS.tar.gz')
tar.c({
  gzip: true, cwd: stage, prefix: 'SplurgeLauncher', portable: true, file,
  filter: (p, stat) => {
    const unixPath = p.replace(/\\/g, '/')
    stat.mode = stat.isDirectory() ? 0o40755 : executable(unixPath) ? 0o100755 : 0o100644
    return true
  },
}, fs.readdirSync(stage)).then(() => {
  // What installed copies read to find and check an update (electron/deck-updater.ts).
  const sha512 = crypto.createHash('sha512').update(fs.readFileSync(file)).digest('base64')
  fs.writeFileSync(path.join(out, 'latest-steamos.json'), JSON.stringify({ version: require('../package.json').version, sha512 }))
  console.log('packed', file, Math.round(fs.statSync(file).size / 1048576) + 'MB')
})
