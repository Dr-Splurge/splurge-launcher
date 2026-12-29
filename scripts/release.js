const { execSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const version = process.argv[2]
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/release.js <version>  (e.g. 0.2.0)')
  process.exit(1)
}

const root = path.resolve(__dirname, '..')
const pkgPath = path.join(root, 'package.json')
const pkg = require(pkgPath)

if (pkg.version === version) {
  console.log(`Version is already ${version}, building and publishing...`)
} else {
  pkg.version = version
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  console.log(`Bumped version to ${version}`)
}

const run = cmd => execSync(cmd, { cwd: root, stdio: 'inherit' })
const ok = cmd => { try { execSync(cmd, { cwd: root, stdio: 'ignore' }); return true } catch { return false } }

if (!ok('gh auth status')) {
  console.error('Not logged into GitHub. Run: gh auth login')
  process.exit(1)
}

run('npm run electron:build -- --publish never')
fs.rmSync(path.join(root, 'release-linux'), { recursive: true, force: true })
run('npx electron-builder --linux --publish never --config.directories.output=release-linux')
run('node scripts/pack-linux.js release-linux')

// The in-app updater reads latest.yml and checks the installer against it, so they must come from one build.
const exe = `release/Splurge-Launcher-Setup-${version}.exe`
const yml = fs.readFileSync(path.join(root, 'release/latest.yml'), 'utf8')
const sha = crypto.createHash('sha512').update(fs.readFileSync(path.join(root, exe))).digest('base64')
if (!yml.includes(path.basename(exe)) || !yml.includes(sha)) {
  console.error("latest.yml doesn't match the installer; nothing was uploaded.")
  process.exit(1)
}

// Uploaded to a hidden draft first, so people never see a release with files missing.
const tag = `v${version}`
if (!ok(`gh release view ${tag}`)) {
  const head = execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim()
  run(`gh release create ${tag} --draft --title ${tag} --generate-notes --target ${head}`)
}
run(`gh release upload ${tag} "${exe}" "${exe}.blockmap" release-linux/SplurgeLauncher-SteamDeck.AppImage release-linux/SplurgeLauncher-SteamOS.tar.gz release/latest.yml release-linux/latest-steamos.json --clobber`)
run(`gh release edit ${tag} --draft=false --latest`)
console.log(`\n${tag} published to GitHub Releases!`)
