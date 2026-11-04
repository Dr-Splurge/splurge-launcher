// Renders build/icon.svg to build/icon.png (1024px), which electron-builder turns into the app's icons.
const fs = require('fs')
const path = require('path')
const { Resvg } = require('@resvg/resvg-js')

const dir = path.join(__dirname, '..', 'build')
const png = new Resvg(fs.readFileSync(path.join(dir, 'icon.svg')), { fitTo: { mode: 'width', value: 1024 } }).render().asPng()
fs.writeFileSync(path.join(dir, 'icon.png'), png)
console.log('icon.png', png.length, 'bytes')
