import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const read = name => readFileSync(join('app', name), 'utf8').replaceAll('\r\n', '\n')
const data = (type, source) => 'data:' + type + ';base64,' + Buffer.from(source).toString('base64')

// The frozen modules only use sibling imports (static and dynamic). Preserve
// module scope and lazy fallback loading without fetching file:// siblings.
function inlineImports(name) {
  return read(name).replace(/(from |import\()(['"])\.\/([\w-]+\.js)\2/g,
    (_, prefix, quote, file) => prefix + quote + data('text/javascript', inlineImports(file)) + quote)
}

const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '</style>')
  .replace('<script type="module" src="main.js"></script>',
    () => '<script type="module">\n' + inlineImports('main.js') + '</script>')
  .replace('src="circuit.svg"', 'src="' + data('image/svg+xml', read('circuit.svg')) + '"')

writeFileSync('offline/FaultLab-AI.html', html)
