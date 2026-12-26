import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { EventEmitter, once } from 'node:events'
import { launch, localPage, profiles } from './browser.js'
import { claims, observe } from '../app/circuit.js'
import { locales, translator } from '../app/i18n.js'
import { checkRevision, checkReplay } from './revision-checks.js'
import { fixture } from '../experiment/web/mock.js'
import { payload, questions } from '../experiment/web/protocol.js'
import { tAi } from '../experiment/web/messages.js'

// Build all three isolated variants (mock, proxy, offline) without touching app/.
execFileSync('node', ['experiment/build.js', '--mode=mock'], { stdio: 'inherit' })
execFileSync('node', ['experiment/build.js', '--mode=proxy'], { stdio: 'inherit' })
execFileSync('node', ['experiment/build.js', '--mode=offline'], { stdio: 'inherit' })

const paths = [
  ['missing', 'motor', 'start', 'start_signal_missing'],
  ['blocked', 'start', 'permit', 'permit_not_satisfied'],
  ['open', 'contactor', 'output', 'command_without_pickup']
]
const point = id => '[data-point="' + id + '"]'
const wait = ms => new Promise(r => setTimeout(r, ms))
const browser = await launch()

async function experimentPage(profile, root, locale) {
  const session = await localPage(browser, profile, root, undefined, { locale })
  // The local classifier is lazy. Exercise keyword fallback on all three builds.
  if (process.argv.includes('--no-model')) {
    await session.page.route('**/light.js', route => route.abort())
  }
  return session
}

try {
  // 1. Parity across standard app/, proxy with experiment off, and local mock on.
  for (const [profile, config] of Object.entries(profiles)) {
    for (const locale of ['en', 'zh-CN']) {
      const zh = locale === 'zh-CN'
      const reference = []
      const t = translator(locale)
      for (const mode of ['standard', 'off', 'mock']) {
        const root = { standard: 'app', off: 'artifacts/t-007-proxy', mock: 'artifacts/t-007' }[mode]
        const { page, files, errors } = await experimentPage(profile, root, locale)
        // Compare identical permutations across modes. structured-scoring.js checks all six orders.
        await page.evaluate(() => { Math.random = () => 0.42 })
        const inference = []
        page.on('request', req => {
          if (req.method() !== 'GET' || req.url().endsWith('/reason')) inference.push(req.url())
        })
        const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
        if (mode !== 'standard') {
          assert.equal(await page.isChecked('#reasoning'), false)
          assert.equal(await page.isVisible('#reasoning'), false)
          await click('#reason-panel summary')
          const disclosure = await page.innerText('#reason-disclosure')
          assert.match(disclosure, zh ? /规则教练推荐/ : /rule coach.*recommends the next measurement/)
          assert.match(disclosure, zh ? /可能误解/ : /may misunderstand/)
          assert.equal(await page.innerText('#reason-current'), tAi(locale, 'standard'))
          if (mode === 'off') {
            assert.match(await page.innerText('#reason-mode-note'), /Cloudflare/)
            await click('#reason-panel summary')
          }
        }
        if (mode === 'mock') {
          const toggleBox = await page.locator('#reason-panel .reason-toggle').boundingBox()
          assert.ok(toggleBox.height >= 44, 'toggle touch target < 44px')
          await click('#reasoning')
          assert.equal(await page.innerText('#reason-current'), tAi(locale, 'experiment') + ' · ' + tAi(locale, 'mode.mock'))
          await click('#reason-panel summary')
        }
        let stage = 0
        async function check() {
          await page.waitForSelector('[aria-current="step"]')
          const notice = page.locator('#analysis-limit')
          if (mode !== 'standard' && await notice.count()) {
            assert.equal(await notice.textContent(), mode === 'mock'
              ? tAi(locale, 'localTopicLimit') : locales[locale].messages.analysisLimit)
          }
          const snapshot = await page.evaluate(({ optional, original }) => {
            const clone = document.querySelector('.workspace').cloneNode(true)
            clone.querySelector('#reason-note')?.remove()
            clone.querySelector('#preview')?.remove()
            const label = clone.querySelector('label[for="claim"]')
            if (label?.textContent === optional) label.textContent = original
            return clone.innerHTML
          }, { optional: tAi(locale, 'claimOptional'), original: locales[locale].messages.claimLabel })
          if (mode === 'standard') reference.push(snapshot)
          else assert.equal(snapshot, reference[stage])
          stage++
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), config.viewport.width)
          if (mode !== 'mock') assert.equal(await page.locator('#reason-note, #preview').count(), 0)
        }
        for (const [fault, first, next, claim] of paths) {
          assert.equal(await page.inputValue('#case'), fault)
          await check()
          await click(point(first))
          await click('.primary')
          await check()
          await page.fill('#answer', zh ? '我现在还不能判断。' : "I don't know yet.")
          if (mode === 'mock') {
            await click('#preview')
            await page.locator('#reason-note[data-state="ready"]').waitFor()
            assert.ok((await page.innerText('#reason-note')).includes(tAi(locale, 'mode.mock')))
            assert.ok((await page.innerText('#reason-note')).includes(tAi(locale, 'q.uncertain_appropriate')))
            assert.equal(await page.inputValue('#claim'), '')
          }
          await page.selectOption('#claim', 'uncertain_insufficient_evidence')
          await click('.primary')
          await page.locator('#notebook > .topic').waitFor()
          await check()
          if (mode === 'mock') {
            await page.locator('#reason-note[data-state="ready"]').waitFor()
            assert.ok((await page.innerText('#reason-note')).includes(tAi(locale, 'q.uncertain_appropriate')))
            if (fault === 'missing') await page.screenshot({ path: `artifacts/t007-${profile}-${locale}-feedback.png`, fullPage: true })
          }
          await click('.primary')
          await check()
          await click(point(next))
          await check()
          await checkRevision(page, next, fault, t)
          await page.fill('#answer', zh ? '新读数支持判断。' : claims[claim])
          await page.selectOption('#implication', { label: observe(next, fault, t).meaning })
          await page.selectOption('#finding', claim)
          await page.selectOption('#cause', 'uncertain_insufficient_evidence')
          await click('.primary')
          await checkReplay(page, first, next, fault, t)
          await check()
          if (mode === 'mock') {
            await page.locator('#reason-note[data-state="ready"]').waitFor()
            assert.ok((await page.innerText('#reason-note')).includes(tAi(locale, 'mode.mock')))
          }
          assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
          await click('.primary')
          assert.equal(await page.locator('#reason-note').count(), 0)
        }
        assert.deepEqual(inference, [])
        if (process.argv.includes('--no-model')) {
          assert.ok(files.has(root + '/keywords.js') && !files.has(root + '/light.js'))
        }
        assert.equal(files.has(root + '/reason'), false)
        assert.deepEqual(errors, [])
        await page.context().close()
        console.log(profile, locale, mode, 'PASS 3 cases, 18 stages')
      }
    }
  }

  // 2. Async non-blocking, Chinese canonicalization, language switch mid-flight, stale/race protection.
  {
    const { page, errors } = await experimentPage('desktop', 'artifacts/t-007-proxy', 'zh-CN')
    const requests = []
    const resolvers = []
    const events = new EventEmitter()
    // A click may finish before Playwright dispatches the intercepted request.
    async function nextRequest() {
      if (!resolvers.length) await once(events, 'request', { signal: AbortSignal.timeout(3000) })
      return resolvers.shift()
    }
    await page.route('**/reason', route => {
      const body = route.request().postDataJSON()
      requests.push(body)
      return new Promise(resolve => {
        resolvers.push({
          body,
          fulfill: (status, json) => resolve(route.fulfill({ status, json }).catch(() => {})),
          fulfillRaw: (status, bodyText) => resolve(route.fulfill({ status, contentType: 'text/plain', body: bodyText }).catch(() => {})),
        })
        events.emit('request')
      })
    })
    await page.click('#reason-panel summary')
    await page.click('#reasoning')
    assert.equal(requests.length, 0)
    // (a) Chinese UI -> canonical English payload, non-blocking submit, language switch while pending (no re-fetch)
    await page.click(point('permit')) // Case 01 permit = Unspecified
    await page.click(point('motor'))  // motor = Stopped
    await page.click('.primary')
    await page.fill('#answer', '我觉得启动按钮坏了。')
    await page.selectOption('#claim', 'button')
    await page.click('.primary')
    // Rule feedback appears IMMEDIATELY while AI is still pending!
    await page.locator('#notebook > .topic').waitFor()
    assert.ok((await page.innerText('#notebook h2')).includes('教练反馈'))
    assert.equal(await page.locator('#reason-note[data-state="pending"]').count(), 1)
    const first = await nextRequest()
    assert.equal(requests.length, 1)
    assert.deepEqual(requests[0], payload('我觉得启动按钮坏了。', [
      { id: 'permit', status: 'Unspecified' }, { id: 'motor', status: 'Stopped' }
    ]))
    // Switch language mid-flight — must NOT re-fetch!
    await page.selectOption('#language', 'en')
    assert.equal(requests.length, 1)
    assert.equal(await page.locator('#reason-note[data-state="pending"]').count(), 1)
    assert.ok((await page.innerText('#reason-note')).includes('without blocking') || (await page.innerText('#reason-note')).includes('keep going'))
    // A valid legacy AI check differs from the rule coach's recommendation.
    first.fulfill(200, {
      claimedCause: 'component',
      cited: [],
      direction: 'forward',
      certainty: 'asserted',
      misconception: 'ignores_refuting_evidence',
      followUp: questions.ignores_refuting_evidence,
      check: 'output'
    })
    await page.locator('#reason-note[data-state="ready"]').waitFor()
    assert.match(await page.innerText('#reason-note'), /reading you have already observed/)
    assert.doesNotMatch(await page.innerText('#reason-note'), /PLC output command|checking.*next/)
    assert.match(await page.innerText('.missing'), /Consider checking the Start input next/)
    // Switch back to zh-CN — re-renders localized text with ZERO re-fetch!
    await page.selectOption('#language', 'zh-CN')
    assert.equal(requests.length, 1)
    assert.match(await page.innerText('#reason-note'), /已观察读数/)
    assert.doesNotMatch(await page.innerText('#reason-note'), /PLC 输出指令|下一步/)
    assert.match(await page.innerText('.missing'), /下一步可以检查.*启动/)

    // (b) Stale response after supplemental measurement
    await page.click('#reset')
    await page.click(point('motor'))
    await page.click('.primary')
    await page.fill('#answer', 'First slow answer.')
    await page.selectOption('#claim', 'uncertain_insufficient_evidence')
    await page.click('.primary')
    const slow = await nextRequest()
    // Do NOT wait for AI — immediately go to Measure and check start!
    await page.click('.primary')
    await page.click(point('start'))
    // Now resolve the pre-measurement request late
    slow.fulfill(200, { ...fixture(), check: 'permit' })
    await wait(50)
    assert.equal(await page.locator('#reason-note').count(), 0)

    // (c) Stale response after switching case
    await checkRevision(page, 'start', 'missing', translator('zh-CN'))
    await page.click('#reset')
    await page.click(point('motor'))
    await page.click('.primary')
    await page.fill('#answer', 'Slow before case switch.')
    await page.click('#preview')
    const oldCase = await nextRequest()
    await page.selectOption('#case', 'blocked')
    oldCase.fulfill(200, { ...fixture(), check: 'output' })
    await wait(50)
    assert.equal(await page.locator('#reason-note').count(), 0)

    // (d) Concurrent out-of-order responses on answer edit (A slow, B fast -> B wins, A dropped!)
    await page.click(point('start'))
    await page.click('.primary')
    await page.fill('#answer', 'Answer A')
    await page.click('#preview')
    const reqA = await nextRequest()
    await page.fill('#answer', 'Answer B')
    await page.click('#preview')
    const reqB = await nextRequest()
    reqB.fulfill(200, {
      claimedCause: 'unmet_condition',
      cited: [],
      direction: 'forward',
      certainty: 'asserted',
      misconception: 'cites_unobserved_signal',
      followUp: questions.cites_unobserved_signal,
      check: 'permit'
    })
    await page.locator('#reason-note[data-state="ready"]').waitFor()
    assert.ok((await page.innerText('#reason-note')).includes(tAi('zh-CN', 'q.cites_unobserved_signal')))
    reqA.fulfill(200, {
      claimedCause: 'component',
      cited: [],
      direction: 'forward',
      certainty: 'asserted',
      misconception: 'concept_confusion',
      followUp: questions.concept_confusion,
      check: 'output'
    })
    await wait(50)
    assert.ok((await page.innerText('#reason-note')).includes(tAi('zh-CN', 'q.cites_unobserved_signal')))
    assert.ok(!(await page.innerText('#reason-note')).includes(tAi('zh-CN', 'q.concept_confusion')))

    // (e) Toggle OFF discards pending response
    await page.fill('#answer', 'Answer C')
    await page.click('#preview')
    const reqC = await nextRequest()
    await page.click('#reasoning')
    reqC.fulfill(200, fixture())
    await wait(50)
    assert.equal(await page.locator('#reason-note').count(), 0)
    // Verify claim label restored in Chinese (not hardcoded English!)
    assert.equal(await page.innerText('label[for="claim"]'), '你提出的是哪项判断？')
    const beforeOff = requests.length
    await page.selectOption('#claim', 'uncertain_insufficient_evidence')
    await page.click('.primary')
    await page.locator('.missing').waitFor()
    assert.equal(requests.length, beforeOff)
    assert.equal(await page.locator('#reason-note, #preview').count(), 0)
    await page.click('#reset')
    await page.click(point('start'))
    await page.click('.primary')

    // (f) Repeated-check violation, 429 limit, 503 unavailable, malformed JSON, recovery
    await page.click('#reasoning')
    for (const [status, json, expectedText] of [
      [200, { ...fixture(), check: 'start' }, '已拦截重复或无效检查建议'],
      [200, { ...fixture(), cited: [{ id: 'permit', status: 'Not satisfied' }] }, '已拦截未核实引用'],
      [429, {}, '已达免费额度或频次上限'],
      [503, {}, '服务不可用']
    ]) {
      await page.fill('#answer', expectedText)
      await page.click('#preview')
      const r = await nextRequest()
      r.fulfill(status, json)
      await page.locator('#reason-note[data-state="fallback"]').waitFor()
      assert.ok((await page.innerText('#reason-note')).includes(expectedText))
      assert.ok((await page.innerText('#reason-note')).includes('已保留规则教练反馈'))
    }
    const failedInput = requests.at(-1)
    const beforeRetry = requests.length
    await page.click('#preview')
    const retry = await nextRequest()
    await page.locator('#reason-note[data-state="pending"]').waitFor()
    await page.click('#preview')
    assert.equal(requests.length, beforeRetry + 1, 'retry should send once while pending')
    assert.deepEqual(requests.at(-1), failedInput)
    retry.fulfill(200, { ...fixture(), check: 'permit' })
    await page.locator('#reason-note[data-state="ready"]').waitFor()
    assert.doesNotMatch(await page.innerText('#reason-note'), /运行许可/)
    // (g) Replay nextCase discards pending response from Step 6
    await page.selectOption('#claim', 'start_signal_missing')
    await page.click('.primary')
    assert.equal(requests.length, beforeRetry + 1, 'submit should reuse the ready retry result')
    await page.click('.primary')
    await page.click(point('permit'))
    await page.fill('#answer', 'Slow replay answer')
    await page.selectOption('#implication', 'permit.0')
    await page.selectOption('#finding', 'permit_not_satisfied')
    await page.click('.primary') // missing cause, no request
    assert.equal(await page.locator('#cause:invalid').count(), 1)
    await page.selectOption('#language', 'en')
    await checkRevision(page, 'permit', 'blocked', translator('en'))
    await page.selectOption('#language', 'zh-CN')
    assert.equal(requests.length, beforeRetry + 1)
    await page.selectOption('#cause', 'uncertain_insufficient_evidence')
    await page.click('.primary')
    const reqReplay = await nextRequest()
    assert.deepEqual(reqReplay.body, payload('Slow replay answer', [
      { id: 'start', status: 'Present' }, { id: 'permit', status: 'Not satisfied' }
    ]))
    await checkReplay(page, 'start', 'permit', 'blocked', translator('zh-CN'))
    assert.equal(await page.locator('#reason-note[data-state="pending"]').count(), 1)
    assert.deepEqual(await page.locator('.scores b').allTextContents(), ['0 / 1', '1 / 1', '1 / 1', '1 / 1'])
    await page.click('.primary') // nextCase
    reqReplay.fulfill(200, { ...fixture(), check: 'output' })
    await wait(50)
    assert.equal(await page.locator('#reason-note').count(), 0)
    // (h) Non-JSON 503 and malformed JSON 200 handled safely
    await page.click(point('motor'))
    await page.click('.primary')
    await page.fill('#answer', 'Bad body test')
    await page.click('#preview')
    const gateway = await nextRequest()
    gateway.fulfillRaw(503, '<html>bad gateway</html>')
    await page.locator('#reason-note[data-state="fallback"]').waitFor()
    assert.ok((await page.innerText('#reason-note')).includes('服务不可用'))
    await page.fill('#answer', 'Bad json 200 test')
    await page.click('#preview')
    const malformed = await nextRequest()
    malformed.fulfillRaw(200, 'not-json')
    await page.locator('#reason-note[data-state="fallback"]').waitFor()
    assert.ok((await page.innerText('#reason-note')).includes('响应格式无效'))

    // (i) A failed reverse lookup renders locally and never sends the malformed reading.
    const beforeBadReading = requests.length
    const reading = page.locator(`${point('motor')} .signal-status`)
    await reading.evaluate(span => { span.textContent = '未识别读数' })
    await page.click('#preview')
    const fallback = page.locator('#reason-note[data-state="fallback"][role="status"]')
    assert.match(await fallback.innerText(), /读数值异常/)
    await page.selectOption('#language', 'en')
    assert.match(await fallback.innerText(), /invalid reading value/)
    await reading.evaluate(span => { span.textContent = 'Unrecognized reading' })
    await page.selectOption('#claim', 'uncertain_insufficient_evidence')
    await page.click('.primary')
    await page.locator('.missing').waitFor()
    assert.match(await fallback.innerText(), /invalid reading value/)
    assert.equal(requests.length, beforeBadReading)
    await page.click('.primary')
    await page.click(point('start'))
    assert.equal(await fallback.count(), 0)
    await page.reload()
    assert.equal(await page.isChecked('#reasoning'), false)
    assert.equal(await page.innerText('#reason-current'), tAi('en', 'standard'))
    assert.equal(requests.length, beforeBadReading)
    assert.deepEqual(errors, [])
    await page.context().close()
    console.log('PASS async non-blocking, bilingual notes, rule-only measurement, stale/race, violations, 429/503, same-input retry and invalid-reading fallback')
  }

  // 3. Offline build makes ZERO network requests and shows explicit bilingual fallback notice.
  {
    const { page, errors } = await experimentPage('phone', 'artifacts/t-007-offline', 'zh-CN')
    let remoteHits = 0
    page.on('request', req => { if (req.url().includes('/reason')) remoteHits++ })
    await page.tap('#reason-panel summary')
    await page.tap('#reasoning')
    await page.tap(point('motor'))
    await page.tap('.primary')
    await page.fill('#answer', '离线测试')
    await page.tap('#preview')
    await page.locator('#reason-note[data-state="fallback"]').waitFor()
    assert.ok((await page.innerText('#reason-note')).includes('离线版本未连接 AI 服务'))
    assert.equal(remoteHits, 0)
    await page.setViewportSize({ width: 320, height: 640 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await page.selectOption('#language', 'en')
    assert.ok((await page.innerText('#reason-note')).includes('offline build'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await page.screenshot({ path: 'artifacts/t007-320-en-offline.png', fullPage: true })
    await page.selectOption('#claim', 'uncertain_insufficient_evidence')
    await page.tap('.primary')
    await page.locator('.topic').waitFor()
    await page.tap('.primary')
    await page.tap(point('start'))
    await page.tap('#reasoning')
    await page.tap('#reasoning')
    await checkRevision(page, 'start', 'missing', translator('en'))
    await page.fill('#answer', 'The start request did not arrive.')
    await page.selectOption('#implication', 'start.0')
    await page.selectOption('#finding', 'start_signal_missing')
    await page.selectOption('#cause', 'uncertain_insufficient_evidence')
    await page.tap('.primary')
    await checkReplay(page, 'motor', 'start', 'missing', translator('en'))
    await page.locator('#reason-note[data-state="fallback"]').waitFor()
    assert.deepEqual(await page.locator('.scores b').allTextContents(), Array(4).fill('1 / 1'))
    assert.equal(remoteHits, 0)
    assert.deepEqual(errors, [])
    await page.context().close()
    console.log('PASS offline build zero-network bilingual fallback and 320px layout')
  }
} finally {
  await browser.close()
}
