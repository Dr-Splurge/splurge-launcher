const fs = require('fs'), dir = process.argv[2]
require('http').createServer((q, r) => {
  console.log(q.url)
  const f = `${dir}/9.0.1/${q.url.split('/').pop()}`
  if (!fs.existsSync(f)) return r.writeHead(404).end()
  const b = Buffer.from(fs.readFileSync(f))
  if (f.endsWith('.gz') && fs.existsSync(dir + '/damage')) b[b.length >> 1] ^= 1
  r.writeHead(200, { 'content-length': b.length }).end(b)
}).listen(8777, '127.0.0.1')
