const { execSync, spawn } = require('child_process')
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
  require('fs').writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  console.log(`Bumped version to ${version}`)
}

let token
try {
  token = execSync('gh auth token', { encoding: 'utf8' }).trim()
} catch {
  console.error('Not logged into GitHub. Run: gh auth login')
  process.exit(1)
}

console.log('Building and uploading to GitHub Releases...\n')

const child = spawn(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'electron:build', '--', '--publish', 'always'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, GH_TOKEN: token } }
)

child.on('exit', code => {
  if (code !== 0) {
    console.error(`\nBuild failed with code ${code}`)
    process.exit(code)
  }
  console.log(`\nv${version} published to GitHub Releases!`)
  console.log('Syncing to public download site...\n')
  try {
    execSync('node scripts/sync-public-site.js', { cwd: root, stdio: 'inherit' })
  } catch {
    console.error('Public site sync failed — run "npm run sync-site" manually.')
  }
})
