import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { once } from 'node:events'
import { launch, profiles } from './browser.js'
import { translator } from '../app/i18n.js'
import { checkRevision, checkReplay } from './revision-checks.js'

const prefix = '/faultlab-ai/'
const types = { css: 'text/css', html: 'text/html', js: 'application/javascript', svg: 'image/svg+xml' }
const assets = new Map()
for (const name of await readdir('app')) {
  const type = types[name.split('.').at(-1)]
  assert.ok(type, 'Unexpected file in Pages artifact: ' + name)
  assets.set(name, { type, data: await readFile('app/' + name) })
}
const requests = []
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname
  requests.push({ method: request.method, pathname })
  const name = pathname.startsWith(prefix) ? pathname.slice(prefix.length) || 'index.html' : null
  const asset = assets.get(name)
  if (!asset || request.method !== 'GET') {
    response.writeHead(404).end()
    return
  }
  response.writeHead(200, { 'Content-Type': asset.type }).end(asset.data)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await launch()
  for (const [profile, locale] of [['desktop', 'en'], ['phone', 'zh-CN']]) {
    const page = await browser.newPage({ ...profiles[profile], locale, serviceWorkers: 'block' })
    const pageErrors = []
    const denied = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin || !url.pathname.startsWith(prefix) || request.method() !== 'GET') {
        denied.push({ method: request.method(), path: url.pathname })
        return route.abort()
      }
      // Verify real static bytes with keyword fallback; no model runs during this check.
      if (url.pathname === prefix + 'light.js') return route.abort()
      return route.continue()
    })
    try {
      assert.equal((await page.goto(origin + prefix)).status(), 200)
      assert.equal(await page.locator('html').getAttribute('lang'), locale)
      assert.ok(await page.locator('.panel img').evaluate(image => image.naturalWidth > 0))
      assert.equal(await page.locator('#reasoning, #reason-panel').count(), 0)
      const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
      const t = translator(locale)
      const uncertain = 'uncertain_insufficient_evidence'
      await click('[data-point=motor]')
      await click('.primary')
      await page.fill('#answer', 'The motor is stopped. I cannot tell why yet.')
      await page.selectOption('#claim', uncertain)
      await click('.primary')
      assert.ok((await page.innerText('.topic')).includes(t('source.fallback')))
      await click('.primary')
      await click('[data-point=start]')
      await checkRevision(page, 'start', 'missing', t)
      await page.fill('#answer', 'The start signal did not reach the PLC.')
      await page.selectOption('#implication', 'start.0')
      await page.selectOption('#finding', 'start_signal_missing')
      await page.selectOption('#cause', uncertain)
      await click('.primary')
      await checkReplay(page, 'motor', 'start', 'missing', t)
      assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), profiles[profile].viewport.width)
      assert.deepEqual(denied, [])
      assert.deepEqual(pageErrors, [])
      console.log(profile, locale, 'PASS: Pages project subpath and complete standard flow')
    } finally {
      await page.close()
    }
  }
  assert.ok(requests.some(request => request.pathname === prefix + 'keywords.js'))
  assert.ok(requests.every(request => request.method === 'GET' &&
    (request.pathname.startsWith(prefix) || request.pathname === '/favicon.ico')))
} finally {
  await browser?.close()
  server.close()
}
