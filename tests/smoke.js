import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launch, localPage, offlinePage, profiles } from './browser.js'
import { claims, limit, observe, reveals, signals } from '../app/circuit.js'

const paths = [
  ['missing', 'motor', 'start', 'start_signal_missing', '3 → 1'],
  ['blocked', 'start', 'permit', 'permit_not_satisfied', '2 → 1'],
  ['open', 'contactor', 'output', 'command_without_pickup', '3 → 1']
]
const point = id => '[data-point="' + id + '"]'

const offline = process.argv.includes('--offline')
const out = offline ? 'artifacts/offline' : 'artifacts'
await mkdir(out, { recursive: true })
const browser = await launch()
try {
  console.log('Chromium', browser.version())
  for (const [profile, { viewport }] of Object.entries(profiles)) {
    const { page, files, errors } = offline
      ? await offlinePage(browser, profile)
      : await localPage(browser, profile, 'app')
    assert.ok(await page.locator('.panel img').evaluate(img => img.naturalWidth > 0))
    const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
    for (const [fault, first, next, claim, count] of paths) {
      const snapshot = async stage => {
        await page.waitForSelector('[aria-current="step"]')
        assert.equal(await page.locator('[aria-current="step"]').evaluate(el => el.lastChild.textContent), stage)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
        const issues = await page.evaluate(() => {
          const visible = [...document.querySelectorAll('button, select, textarea, summary')]
            .filter(el => el.getClientRects().length)
          return visible.filter(el => el.offsetWidth < 44 || el.offsetHeight < 44)
            .map(el => el.outerHTML.slice(0, 60))
        })
        assert.deepEqual(issues, [])
        assert.ok(await page.isVisible('footer'))
        assert.match(await page.innerText('footer'), /Power off.*LOTO.*emergency stop is an independent safety system.*Bypassing it is never simulated/)
        await page.screenshot({ path: `${out}/${profile}-${fault}-${stage}.png`, fullPage: true, scale: 'css' })
      }
      assert.equal(await page.inputValue('#case'), fault)
      await snapshot('Observe')
      assert.ok(await page.isDisabled('.primary'))
      assert.equal(await page.locator('.seen').count(), 0)
      await click(point(first))
      assert.equal(await page.innerText('.log li'), observe(first, fault).text)
      await click('.primary')
      await snapshot('Hypothesize')
      const answer = 'I am not sure what failed.' + (profile === 'desktop' ? ' <b>Check again</b>' : '')
      await page.fill('#answer', answer)
      await page.selectOption('#claim', 'uncertain_insufficient_evidence')
      await click('.primary')
      await page.waitForSelector('.topic')
      await snapshot('Feedback')
      const feedback = await page.innerText('#notebook')
      assert.ok(feedback.includes(limit))
      for (const id of Object.keys(signals).filter(id => id !== first)) {
        assert.ok(!feedback.includes(observe(id, fault).text))
      }
      assert.ok((await page.innerText('.topic')).startsWith('Local AI'))
      await click('.primary')
      await snapshot('Measure')
      assert.ok(await page.isDisabled(point(first)))
      await click(point(next))
      await snapshot('Revise')
      assert.equal(await page.textContent('.note'), observe(next, fault).text)
      await page.fill('#answer', claims[claim])
      await page.selectOption('#implication', { label: observe(next, fault).meaning })
      await page.selectOption('#finding', claim)
      await page.selectOption('#cause', 'uncertain_insufficient_evidence')
      await click('.primary')
      await snapshot('Replay')
      assert.ok((await page.innerText('.history')).includes(count))
      assert.equal(await page.innerText('#notebook h2'), reveals[fault].title)
      assert.equal(await page.locator('.history .topic').count(), 2)
      assert.equal(await page.locator('.history b').count(), 0)
      assert.ok((await page.innerText('.history')).includes(answer))
      assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
      assert.equal(await page.locator('.seen').count(), 2)
      if (!offline) assert.ok(files.has('app/light.js') && !files.has('app/keywords.js'))
      await click('.primary')
      assert.equal(await page.locator('.seen').count(), 0)
      assert.ok(await page.isDisabled('.primary'))
      assert.deepEqual(errors, [])
      console.log(profile, viewport, fault, 'PASS: six steps, safety, 1/1 × 4, replay, next case, no overflow')
    }
    await click(point('permit'))
    assert.match(await page.innerText('.log'), /No reading supplied/)
    await page.selectOption('#case', 'open')
    assert.equal(await page.locator('.seen').count(), 0)
    await click(point('contactor'))
    await click('.primary')
    await page.fill('#answer', '???')
    await page.selectOption('#claim', 'output_or_contactor_open')
    await click('.primary')
    assert.match(await page.innerText('.topic'), /rule-based coach/)
    await click('.primary')
    await click(point('output'))
    await page.fill('#answer', 'The coil circuit is open.')
    await page.selectOption('#cause', 'output_or_contactor_open')
    await page.selectOption('#implication', 'output.1')
    await page.selectOption('#finding', 'command_without_pickup')
    await click('.primary')
    assert.deepEqual(await page.locator('.scores b').allTextContents(), ['0 / 1', '1 / 1', '1 / 1', '0 / 1'])
    await click('.back')
    assert.equal(await page.inputValue('#case'), 'open')
    assert.equal(await page.locator('.seen').count(), 0)
    assert.deepEqual(errors, [])
    console.log(profile, 'PASS: switch, abstain, unsupported attribution, independent credit, retry')
    await page.context().close()
  }
} finally {
  await browser.close()
}
