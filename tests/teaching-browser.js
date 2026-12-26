import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { launch, profiles } from './browser.js'
import { translator } from '../app/i18n.js'
import { checkRevision, checkReplay } from './revision-checks.js'

const uncertain = 'uncertain_insufficient_evidence'
const text = 'The contactor has definitely failed.'
const point = id => '[data-point=' + id + ']'
const browser = await launch()

async function exercise(profile, mode, locale) {
  const errors = []
  const page = await browser.newPage({ ...profiles[profile], locale, offline: true })
  page.setDefaultTimeout(5000)
  page.on('pageerror', error => errors.push(String(error)))
  const root = 'app'
  const blocked = []
  if (mode !== 'file') await page.route('**/*', route => {
    const url = new URL(route.request().url())
    assert.equal(url.origin, 'http://localhost')
    if (url.pathname === '/light.js' || (url.pathname === '/keywords.js' && mode === 'both')) {
      blocked.push(url.pathname)
      return route.abort()
    }
    return route.fulfill({ path: root + (url.pathname === '/' ? '/index.html' : url.pathname) })
  })
  const t = translator(locale)
  const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
  const submit = async () => {
    await page.fill('#answer', text)
    await page.selectOption('#claim, #cause', uncertain)
    await click('.primary')
  }
  await page.goto(mode === 'file' ? pathToFileURL('offline/FaultLab-AI.html').href : 'http://localhost/')
  await page.waitForSelector('#signals button')
  if (mode === 'file') {
    // Run the exact shipped bytes, then forbid both optional dynamic imports.
    await page.evaluate(() => {
      const meta = document.createElement('meta')
      meta.httpEquiv = 'Content-Security-Policy'
      meta.content = "script-src 'none'"
      document.head.append(meta)
    })
  }
  // Hold both attributions open and keep the same contradictory prose.
  // Neither branch reads the case ID, option order or simulator state.
  const conditional = async (fault, byCount) => {
    await click(point('motor'))
    await click('.primary')
    await submit()
    await page.locator('.topic').waitFor()
    await click('.primary')
    await click(point('start'))
    const count = (await page.innerText('.workspace')).match(/3 → ([12])/)?.[1]
    await checkRevision(page, 'start', fault, t)
    assert.equal(count, undefined)
    // With no count, the count-only strategy always takes its else branch.
    const absent = byCount ? count === '1' :
      await page.innerText('[data-point=start] .signal-status') === t('status.start.0')
    await page.selectOption('#implication', { label: t(absent ? 'meaning.start.0' : 'meaning.start.1') })
    await page.selectOption('#finding', { label: absent ? t('claim.start_signal_missing') :
      t('findingGap', { signal: t('signal.permit') }) })
    await submit()
    await checkReplay(page, 'motor', 'start', fault, t)
    const scores = await page.locator('.scores b').allTextContents()
    assert.deepEqual(scores, byCount && fault === 'missing'
      ? ['1 / 1', '1 / 1', '0 / 1', '0 / 1'] : Array(4).fill('1 / 1'))
    await click('.back')
    return scores.filter(score => score === '1 / 1').length
  }
  const totals = []
  for (const fault of ['missing', 'blocked', 'open']) {
    assert.equal(await page.inputValue('#case'), fault)
    totals.push([await conditional(fault, true), await conditional(fault, false)])
    await click(point('motor'))
    await click('.primary')
    await submit()
    await page.locator('.topic').waitFor()
    assert.match(await page.innerText('.missing'), /Start input|启动输入/)
    if (mode === 'keyword') assert.ok((await page.innerText('.topic')).includes(t('source.fallback')))
    else assert.equal(await page.innerText('.topic'), t('noAnalysis'))
    await click('.primary')
    await click(point('start'))
    await page.selectOption('#implication', { index: 1 })
    // A missing finding prevents the form from submitting.
    await submit()
    assert.equal(await page.locator('#finding:invalid').count(), 1)
    await checkRevision(page, 'start', fault, t)
    assert.equal(await page.locator('.scores').count(), 0)
    const order = () => page.locator('#implication option, #finding option').evaluateAll(items => items.map(el => el.value))
    const ids = await order()
    const id = await page.inputValue('#implication')
    // Repeat an already inspected point as the missing check. Even a lucky
    // first interpretation must not rescue this invalid evidence answer.
    await page.selectOption('#finding', 'check.start')
    await page.selectOption('#language', locale === 'en' ? 'zh-CN' : 'en')
    await checkRevision(page, 'start', fault, translator(locale === 'en' ? 'zh-CN' : 'en'))
    assert.deepEqual(await order(), ids)
    assert.equal(await page.inputValue('#implication'), id)
    assert.equal(await page.inputValue('#finding'), 'check.start')
    assert.equal(await page.inputValue('#cause'), uncertain)
    assert.equal(await page.inputValue('#answer'), text)
    await page.selectOption('#language', locale)
    await click('.primary')
    await page.locator('.scores').waitFor()
    const correct = fault === 'missing' ? 'start.0' : 'start.1'
    const scores = await page.locator('.scores b').allTextContents()
    assert.deepEqual(scores, ['1 / 1', '1 / 1', id === correct ? '1 / 1' : '0 / 1', '0 / 1'])
    assert.equal(await page.locator('.history .topic').count(), 2)
    assert.ok((await page.innerText('.history')).includes(t('yourInterpretation', { interpretation:
      t(id === 'overreach' ? 'interpretation.start' : 'meaning.' + id) })))
    if (mode !== 'keyword') assert.deepEqual(await page.locator('.history .topic').allTextContents(),
      [t('noAnalysis'), t('noAnalysis')])
    if (fault !== 'missing') {
      assert.ok((await page.innerText('.evidence-limit')).includes(t('incomplete')))
      assert.ok((await page.innerText('#revision-feedback')).includes(t('coach.retry', { signal: t('signal.permit') })))
    }
    await click('.back')
    await click(point('motor'))
    await click('.primary')
    await submit()
    await click('.primary')
    await click(point('start'))
    await page.selectOption('#implication', correct)
    await page.selectOption('#finding', fault === 'missing' ? 'start_signal_missing' : 'check.output')
    await page.fill('#answer', fault === 'missing' ? 'Start signal missing.' : 'The cause remains uncertain.')
    await page.selectOption('#cause', uncertain)
    await click('.primary')
    await page.locator('.scores').waitFor()
    assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
    if (mode === 'keyword' && fault === 'missing') {
      assert.equal(await page.locator('.history .topic').last().innerText(),
        t('textMatch', { source: t('source.fallback'), topic: t('topic.start_signal_missing') }))
    }
    await click('.primary')
  }
  if (mode !== 'file') assert.deepEqual(blocked, mode === 'both' ? ['/light.js', '/keywords.js'] : ['/light.js'])
  assert.deepEqual(errors, [])
  await page.close()
  console.log(profile, mode, locale, 'PASS', ['count vs reading', totals.flat().join(' ')])
}

try {
  for (const locale of ['en', 'zh-CN']) {
    for (const profile of Object.keys(profiles)) {
      for (const mode of ['keyword', 'both', 'file']) await exercise(profile, mode, locale)
    }
  }
} finally {
  await browser.close()
}
