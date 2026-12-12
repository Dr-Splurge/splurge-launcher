set -e
mkdir -p /tmp/pkg seed
npx vite build
# Both versions look for updates on this machine instead of GitHub.
grep -q "https://github.com/Dr-Splurge/splurge-launcher/releases" dist-electron/main.js
sed -i 's#https://github.com/Dr-Splurge/splurge-launcher/releases#http://127.0.0.1:8777#' dist-electron/main.js
for v in 9.0.0 9.0.1; do
  npm version $v --no-git-tag-version --allow-same-version >/dev/null
  rm -rf release-linux
  npx electron-builder --linux --publish never --config.directories.output=release-linux
  node scripts/pack-linux.js release-linux
  mkdir -p /tmp/pkg/$v && cp release-linux/SplurgeLauncher-SteamOS.tar.gz release-linux/latest-steamos.json /tmp/pkg/$v/
done
