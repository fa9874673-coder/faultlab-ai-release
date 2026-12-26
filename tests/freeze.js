import assert from 'node:assert/strict'
import { launch, localPage, offlinePage, profiles } from './browser.js'
import { claims, interpretations } from '../app/circuit.js'

function luminance(rgb) {
  return rgb.match(/\d+/g).slice(0, 3).reduce((sum, value, index) => {
    const c = value / 255
    return sum + [0.2126, 0.7152, 0.0722][index] *
      (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  }, 0.05)
}

async function contrast(page, selector, attr, background, minimum) {
  const color = (el, prop) => getComputedStyle(el)[prop]
  const a = luminance(await page.locator(selector).first().evaluate(color, attr))
  const b = luminance(await page.locator(background).first().evaluate(color, 'backgroundColor'))
  const ratio = Math.max(a, b) / Math.min(a, b)
  assert.ok(ratio >= minimum, selector + ' ' + attr + ' contrast ' + ratio)
}

async function selected(page, id, expected) {
  const label = page.locator(id + ' + span')
  assert.equal(await label.textContent(), expected)
  assert.ok(await label.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))
}

// Use only keys from the initial focus through the Case 01 reveal.
async function keyboard(page) {
  const key = k => page.keyboard.press(k)
  async function tabTo(selector) {
    for (let i = 0; i < 12; i++) {
      await key('Tab')
      if (await page.locator(selector + ':focus').count()) return
    }
    assert.fail('Tab could not reach ' + selector)
  }
  await tabTo('[data-point=motor]')
  await key('Enter')
  await tabTo('.primary')
  await key('Enter')
  await tabTo('#answer')
  await contrast(page, '#answer', 'outlineColor', '#notebook', 3)
  await contrast(page, '#answer', 'borderTopColor', '#notebook', 3)
  await contrast(page, 'footer', 'color', 'html', 4.5)
  await contrast(page, '.seen .signal-status', 'color', '.seen .signal-status', 4.5)
  await page.keyboard.type('???')
  await tabTo('#claim')
  await contrast(page, '#claim + span', 'outlineColor', '#notebook', 3)
  await key('ArrowDown')
  await selected(page, '#claim', claims.uncertain_insufficient_evidence)
  await tabTo('.primary')
  await key('Enter')
  await page.waitForSelector('.topic')
  assert.equal(await page.innerText('.topic'), 'No clear topic was identified. Feedback comes from the rule-based coach.')
  await tabTo('.primary')
  await key('Enter')
  assert.ok(await page.locator('[data-point=start]:focus').count())
  await key('Enter')
  await tabTo('#answer')
  assert.equal(await page.textContent('.note'), 'Start input — No signal')
  await page.keyboard.type('Start signal missing.')
  async function choose(selector, value, label) {
    await tabTo(selector)
    const index = await page.locator(selector + ' option[value="' + value + '"]').evaluate(el => el.index)
    for (let i = 0; i < index; i++) await key('ArrowDown')
    await selected(page, selector, label)
  }
  await choose('#implication', 'start.0', interpretations('start', 'missing')['start.0'])
  await choose('#finding', 'start_signal_missing', claims.start_signal_missing)
  await tabTo('#cause')
  await key('ArrowDown')
  await selected(page, '#cause', claims.uncertain_insufficient_evidence)
  await tabTo('.primary')
  await key('Enter')
  await page.waitForSelector('.scores')
  assert.match(await page.innerText('.history'), /Start input — No signal.*3 → 1/s)
  assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
}

async function secondShot(page) {
  await page.click('.primary')
  assert.equal(await page.inputValue('#case'), 'blocked')
  await page.click('[data-point=start]')
  assert.equal(await page.innerText('.log li'), 'Start input — Present')
  await page.click('.primary')
  const blameStop = async () => {
    await page.fill('#answer', claims.stop)
    await page.selectOption('#claim, #cause', 'stop')
  }
  await blameStop()
  await page.click('.primary')
  await page.click('.primary')
  await page.click('[data-point=permit]')
  assert.equal(await page.textContent('.note'), 'Run permit — Not satisfied')
  await blameStop()
  await page.selectOption('#implication', 'permit.0')
  await page.selectOption('#finding', 'permit_not_satisfied')
  await selected(page, '#implication', 'A required run condition is unmet.')
  await page.click('.primary')
  assert.equal(await page.innerText('#notebook h2'), 'Run permit not satisfied')
  assert.match(await page.innerText('.history'), /Run permit — Not satisfied.*2 → 1/s)
  assert.deepEqual(await page.locator('.scores b').allTextContents(), ['0 / 1', '1 / 1', '1 / 1', '0 / 1'])
  await page.click('.back')
}

async function edges(page, profile) {
  const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
  const begin = async () => {
    await click('[data-point=start]')
    await click('.primary')
  }
  await page.selectOption('#case', 'blocked')
  await begin()
  await page.fill('#answer', 'discard this draft')
  await page.reload()
  assert.equal(await page.inputValue('#case'), 'missing')
  assert.equal(await page.locator('.seen, #answer').count(), 0)
  await begin()
  assert.equal(await page.inputValue('#answer'), '')
  await page.fill('#answer', 'switch cases')
  await page.selectOption('#case', 'blocked')
  assert.equal(await page.locator('.seen, #answer').count(), 0)
  await begin()
  await page.selectOption('#claim', 'stop')
  for (const text of ['', '   ']) {
    await page.fill('#answer', text)
    await click('.primary')
    assert.ok(await page.locator('#answer:invalid').count())
  }
  const long = 'x'.repeat(500)
  await page.fill('#answer', long.repeat(4))
  assert.equal(await page.inputValue('#answer'), long)
  await click('.primary')
  await click('.primary')
  await click('[data-point=permit]')
  await page.fill('#answer', long.repeat(4))
  await page.selectOption('#finding', 'command_without_pickup')
  await page.selectOption('#implication', 'overreach')
  for (const width of [320, 390, 821, profiles[profile].viewport.width]) {
    await page.setViewportSize({ ...profiles[profile].viewport, width })
    await selected(page, '#finding', claims.command_without_pickup)
    await selected(page, '#implication', interpretations('permit', 'blocked').overreach)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await page.selectOption('#cause', 'stop')
  await page.selectOption('#implication', 'permit.0')
  await page.selectOption('#finding', 'permit_not_satisfied')
  await click('.primary')
  assert.deepEqual(await page.locator('.scores b').allTextContents(), ['0 / 1', '1 / 1', '1 / 1', '0 / 1'])
  assert.equal((await page.innerText('.history')).split(long).length, 3)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), profiles[profile].viewport.width)
}

const browser = await launch()
try {
  for (const build of ['app', 'offline']) {
    for (const profile of Object.keys(profiles)) {
      const { page, errors } = build === 'app'
        ? await localPage(browser, profile, 'app')
        : await offlinePage(browser, profile)
      if (profile === 'desktop') {
        await keyboard(page)
        await secondShot(page)
      }
      await edges(page, profile)
      assert.deepEqual(errors, [])
      await page.context().close()
      console.log(build, profile, 'PASS', profile === 'desktop' ? 'keyboard, contrast, demo,' : '',
        'reload, switch, empty and long input, wrapping, unsupported stop claim')
    }
  }
} finally {
  await browser.close()
}
