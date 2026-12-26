// Stage separate experiment builds without modifying the frozen offline app/.
// Usage: node experiment/build.js [--mode=mock|proxy|offline]
import { cp, copyFile, readFile, rm, writeFile } from 'node:fs/promises'

const arg = process.argv.find(item => item.startsWith('--mode='))
const mode = arg ? arg.slice('--mode='.length) : 'mock'
const configs = {
  mock: { dest: 'artifacts/t-007', adapter: 'mock.js' },
  proxy: { dest: 'artifacts/t-007-proxy', adapter: 'binding.js' },
  offline: { dest: 'artifacts/t-007-offline', adapter: 'offline.js' }
}
if (!Object.hasOwn(configs, mode)) throw new Error('Unknown mode: ' + mode)
const { dest, adapter } = configs[mode]

await rm(dest, { recursive: true, force: true })
await cp('app', dest, { recursive: true })
for (const file of ['protocol.js', 'messages.js', 'feedback.js', 'panel.js']) {
  await copyFile('experiment/web/' + file, dest + '/' + file)
}
await copyFile('experiment/web/' + adapter, dest + '/adapter.js')
const index = await readFile('app/index.html', 'utf8')
await writeFile(dest + '/index.html', index.replace('</head>',
  '  <script type="module" src="panel.js"></script>\n</head>'))
console.log('Built', dest, 'with adapter', adapter)
