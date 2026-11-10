const { execSync } = require('child_process')
const path = require('path')
const fs = require('fs')

const PRIVATE_REPO = 'Dr-Splurge/splurge-launcher'
const PUBLIC_REPO = 'Dr-Splurge/splurge-launcher-site'
const SITE_DIR = path.resolve(__dirname, '../../splurge-launcher-site')

const version = require('../package.json').version
const tag = `v${version}`

console.log(`Syncing ${tag} to public download site...\n`)

if (!fs.existsSync(SITE_DIR)) {
  console.error(`Site directory not found: ${SITE_DIR}`)
  process.exit(1)
}

const tmp = path.join(SITE_DIR, '_dl')
fs.mkdirSync(tmp, { recursive: true })

// Download the versioned exe from the private repo
const exeName = `Splurge-Launcher-Setup-${version}.exe`
console.log(`Downloading ${exeName} from private repo...`)
try {
  execSync(`gh release download ${tag} --repo ${PRIVATE_REPO} --pattern "${exeName}" --dir "${tmp}"`, { stdio: 'inherit' })
} catch {
  console.error('Failed to download exe from private repo. Is the release published?')
  process.exit(1)
}

// Rename to generic filename so the /latest/download link always works
const genericExe = path.join(tmp, 'Splurge-Launcher-Setup.exe')
fs.renameSync(path.join(tmp, exeName), genericExe)

// Check if Steam Deck tarball exists locally (it doesn't change every release)
const tarball = path.join(SITE_DIR, 'SplurgeLauncher-SteamOS.tar.gz')
const hasTarball = fs.existsSync(tarball)
if (!hasTarball) {
  // Try to grab it from the latest public release
  try {
    execSync(`gh release download --repo ${PUBLIC_REPO} --pattern "SplurgeLauncher-SteamOS.tar.gz" --dir "${tmp}"`, { stdio: 'pipe' })
  } catch { /* no previous tarball — skip it */ }
}
const tarballPath = hasTarball ? tarball : path.join(tmp, 'SplurgeLauncher-SteamOS.tar.gz')
const includeTarball = fs.existsSync(tarballPath)

// Delete old release on public repo if it exists
try {
  execSync(`gh release delete ${tag} --repo ${PUBLIC_REPO} --yes`, { stdio: 'pipe' })
  console.log(`Deleted old ${tag} release on public repo`)
} catch { /* didn't exist */ }

// Create new release with the generic-named files
const assets = [`"${genericExe}#Windows Installer"`]
if (includeTarball) assets.push(`"${tarballPath}#Steam Deck / Linux Installer"`)

console.log(`Creating ${tag} release on public repo...`)
execSync(
  `gh release create ${tag} --repo ${PUBLIC_REPO} --title "Splurge Launcher ${tag}" --notes "Download the installer for your platform." --latest ${assets.join(' ')}`,
  { stdio: 'inherit' }
)

// Update version in the download page
const indexPath = path.join(SITE_DIR, 'index.html')
let html = fs.readFileSync(indexPath, 'utf8')
html = html.replace(/<p class="version">v[\d.]+<\/p>/, `<p class="version">${tag}</p>`)
fs.writeFileSync(indexPath, html)

// Commit and push the version bump
execSync(`git -C "${SITE_DIR}" add -A`)
try {
  execSync(`git -C "${SITE_DIR}" commit -m "Update version to ${tag}"`, { stdio: 'pipe' })
  execSync(`git -C "${SITE_DIR}" push`, { stdio: 'inherit' })
  console.log('Pushed version update to site repo')
} catch { /* no changes to commit */ }

// Clean up
fs.rmSync(tmp, { recursive: true, force: true })

console.log(`\nDone! https://dr-splurge.github.io/splurge-launcher-site/ now serves ${tag}`)
