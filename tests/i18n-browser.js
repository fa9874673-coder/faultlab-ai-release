import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { launch, localPage, offlinePage, profiles } from './browser.js'
import { coach, observe, signals } from '../app/circuit.js'
import { preferenceKey, translator } from '../app/i18n.js'
import { checkRevision, checkReplay } from './revision-checks.js'

const paths = [
  ['missing', 'motor', 'start', 'start_signal_missing', 'Motor — Stopped', '电机 — 停止', 'PLC 未收到启动信号'],
  ['blocked', 'start', 'permit', 'permit_not_satisfied', 'Start input — Present', '启动输入 — 有信号', '运行许可未满足'],
  ['open', 'contactor', 'output', 'command_without_pickup', 'Contactor — Released', '接触器 — 未吸合', '接触器线圈回路断开']
]
const point = id => '[data-point=' + id + ']'
const getPage = (browser, build, profile, locale = 'zh-Hant-TW') => build === 'offline'
  ? offlinePage(browser, profile, { locale })
  : localPage(browser, profile, 'app', undefined, { locale })
const use = (page, locale) => page.selectOption('#language', locale)
const mixedAnswer = 'The motor power supply failed. PLC 电机待查。'

async function checkLayout(page, width) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  const clipped = await page.locator('.choice span').evaluateAll(labels =>
    labels.some(label => label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight))
  assert.equal(clipped, false)
  const small = await page.locator('button, select, summary').evaluateAll(items =>
    items.filter(el => el.getClientRects().length).some(el => el.offsetWidth < 44 || el.offsetHeight < 44))
  assert.equal(small, false)
}

async function checkNarrowSteps(page) {
  const viewport = page.viewportSize()
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ ...viewport, width })
    const layout = await page.locator('#steps').evaluate(steps => {
      const label = steps.querySelector('[aria-current] .step-label')
      const text = document.createRange()
      text.selectNodeContents(label)
      const markers = [...steps.querySelectorAll('.step-marker')]
      const boxes = markers.map(el => el.getBoundingClientRect())
      const labelBox = label.getBoundingClientRect()
      const rightEdge = steps.getBoundingClientRect().right
      return {
        stage: label.textContent,
        lines: text.getClientRects().length,
        labelWidth: labelBox.width,
        round: markers.every(el => getComputedStyle(el).borderRadius === '50%'),
        sizes: boxes.map(({ width, height }) => [width, height]),
        row: boxes.every(box => Math.abs(box.top - boxes[0].top) < 1),
        fits: Math.max(boxes.at(-1).right, labelBox.right) <= rightEdge + 1
      }
    })
    const at = `${layout.stage} at ${width}px`
    assert.equal(layout.lines, 1, at)
    assert.ok(layout.labelWidth > 20, at)
    assert.equal(layout.round, true, at)
    assert.deepEqual(layout.sizes, Array.from({ length: 6 }, () => [23, 23]), at)
    assert.ok(layout.row && layout.fits, at)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, at)
  }
  await page.setViewportSize(viewport)
}

async function checkHeader(page) {
  const { firstGap, secondGap, inside } = await page.locator('.top').evaluate(top => {
    const [brand, picker, restart] = [...top.querySelectorAll('.brand, #language, #reset')]
      .map(el => el.getBoundingClientRect())
    return {
      firstGap: picker.left - brand.right,
      secondGap: restart.left - picker.right,
      inside: restart.right <= top.getBoundingClientRect().right + 0.5
    }
  })
  assert.ok(firstGap >= 11.5 && secondGap >= 11.5 && inside, JSON.stringify({ firstGap, secondGap, inside }))
}

async function checkDiagram(page, width) {
  const { drawing, centers, markers, available } = await page.locator('.diagram').evaluate(diagram => {
    const drawing = diagram.querySelector('img').getBoundingClientRect().toJSON()
    const panel = diagram.parentElement
    const style = getComputedStyle(panel)
    const available = panel.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const centers = [...diagram.querySelectorAll('.diagram-labels span')].map(label => {
      const rect = label.getBoundingClientRect()
      return { x: (rect.left + rect.right) / 2, top: rect.top }
    })
    const markers = [...diagram.querySelectorAll('[data-probe]')].map(marker => marker.getBoundingClientRect().toJSON())
    return { drawing, centers, markers, available }
  })
  const expectedHeight = Math.min(available * 105 / 500, width > 820 ? 112 : 74)
  assert.ok(Math.abs(drawing.height - expectedHeight) < 1, `diagram height at ${width}px: ${drawing.height}`)
  assert.ok(Math.abs(drawing.width - drawing.height * 500 / 105) < 1, `diagram ratio at ${width}px`)
  for (const [index, center] of centers.entries()) {
    const componentX = [90.5, 234.5, 395][index]
    assert.ok(Math.abs(center.x - (drawing.left + componentX * drawing.width / 500)) < 1,
      `component ${index + 1} at ${width}px`)
    assert.ok(center.top >= drawing.bottom - 1, `label below the drawing at ${width}px`)
  }
  for (const [index, marker] of markers.entries()) {
    const pointX = [50, 90.5, 131, 234.5, 395][index]
    assert.ok(Math.abs(marker.x + marker.width / 2 - (drawing.left + pointX * drawing.width / 500)) < 1)
    assert.ok(marker.top >= drawing.top && marker.bottom <= drawing.bottom)
    if (index > 0) assert.ok(marker.left >= markers[index - 1].right)
  }
}

async function checkAnalysisLimit(page, zh) {
  const notice = page.locator('#analysis-limit')
  assert.equal(await notice.count(), 1)
  assert.ok(await notice.isVisible())
  const text = await notice.innerText()
  for (const phrase of zh
    ? [/仅支持英文/, /混合语言.*主题匹配不准确/, /评分只依据.*选项和观察记录/]
    : [/supports English only/, /Mixed-language.*inaccurate topic match/, /Scoring uses only.*selections and observations/]) {
    assert.match(text, phrase)
  }
}

async function checkMonitor(page, fault, locale, checked) {
  const t = translator(locale)
  for (const [index, id] of Object.keys(signals).entries()) {
    const marker = page.locator(`[data-probe=${id}]`)
    const seen = checked.includes(id)
    assert.equal(await marker.getAttribute('data-checked'), String(seen))
    assert.equal(await marker.textContent(), String(index + 1))
    assert.equal(await page.locator(point(id) + ' .probe-number').textContent(), String(index + 1))
    assert.equal(await page.innerText(point(id) + ' .signal-status'),
      seen ? observe(id, fault, t).status : t('unread'))
  }
}

async function checkEvidence(section, { support, refute, missing }, t) {
  for (const [group, lines] of [['supporting', support], ['refuting', refute], ['missing', missing]]) {
    assert.deepEqual(await section.locator('.' + group + ' p').allTextContents(),
      lines.length ? lines : [t('noneObserved')])
  }
}

async function checkSummary(page, locale, readings, score, max) {
  const expected = locale === 'zh-CN'
    ? `你检查了 2 个测点，其中 ${readings} 个提供了读数。本次得分为 ${score} 分，适用评分项满分为 ${max} 分。`
    : `You checked 2 measurement points. Readings were available for ${readings} of them. You scored ${score} out of ${max} across the applicable criteria.`
  assert.equal(await page.innerText('.attempt-summary'), expected)
}

async function walkthrough(page, profile, locale) {
  const t = translator(locale)
  const zh = locale === 'zh-CN'
  const width = profiles[profile].viewport.width
  const click = selector => profile === 'phone' ? page.tap(selector) : page.click(selector)
  const mismatch = zh
    ? '本地 AI · 文本分析匹配到了不同的主题。教练反馈以你选择的判断为准。'
    : 'Local AI · The text analysis matched a different topic. The coach uses the claim you selected.'
  await use(page, locale)
  await page.selectOption('#case', 'missing')
  const scores = []
  for (const [fault, initial, next, revised, enReading, zhReading, zhReveal] of paths) {
    const checkStage = async () => {
      await checkLayout(page, width)
      if (zh && profile === 'phone' && fault === 'missing') await checkNarrowSteps(page)
    }
    assert.equal(await page.locator('html').getAttribute('lang'), locale)
    assert.equal(await page.inputValue('#case'), fault)
    assert.match(await page.innerText('footer'), zh ? /断电.*挂牌上锁.*急停是独立的安全系统.*不提供绕过急停/ : /Power off.*LOTO.*independent safety system.*Bypassing/)
    assert.equal(await page.locator('#analysis-limit').isVisible(), false)
    await checkStage()
    await checkMonitor(page, fault, locale, [])
    if (profile === 'desktop') {
      await page.hover(point(initial))
      assert.equal(await page.locator(`[data-probe=${initial}]`).evaluate(el => getComputedStyle(el).outlineStyle), 'solid')
    }
    await click(point(initial))
    await checkMonitor(page, fault, locale, [initial])
    assert.equal(await page.innerText('.log li'), zh ? zhReading : enReading)
    await click('.primary')
    const first = fault === 'missing' ? mixedAnswer : zh ? '暂时无法确定 <原文>' : 'I cannot tell yet <original>'
    await page.fill('#answer', first)
    await page.selectOption('#claim', 'uncertain_insufficient_evidence')
    await checkAnalysisLimit(page, zh)
    await checkStage()
    await click('.primary')
    await page.waitForSelector('.topic')
    await checkAnalysisLimit(page, zh)
    if (fault === 'missing') assert.equal(await page.innerText('.topic'), mismatch)
    assert.equal(await page.innerText('.supporting p'), zh ? zhReading + '。仅凭该读数无法确定具体原因。'
      : enReading + '. This reading alone cannot identify the exact cause.')
    assert.match(await page.innerText('.missing'), zh ? /下一步可以检查/ : /Consider checking/)
    await checkEvidence(page.locator('#notebook'), coach([initial], 'uncertain_insufficient_evidence', fault, t), t)
    await checkStage()
    await click('.primary')
    await checkStage()
    await click(point(next))
    await checkMonitor(page, fault, locale, [initial, next])
    await checkRevision(page, next, fault, t)
    if (zh && fault === 'open') assert.equal(await page.innerText('.note strong'), 'PLC 输出指令 — 已输出')
    const revision = zh ? '新读数支持我选择的判断。' : 'The new reading supports my selection.'
    await page.fill('#answer', revision)
    await page.selectOption('#cause', 'uncertain_insufficient_evidence')
    await page.selectOption('#implication', { label: observe(next, fault, t).meaning })
    await page.selectOption('#finding', revised)
    await checkStage()
    await click('.primary')
    await checkAnalysisLimit(page, zh)
    if (fault === 'missing') assert.equal(await page.locator('.history .topic').first().innerText(), mismatch)
    if (zh) assert.equal(await page.innerText('#notebook h2'), zhReveal)
    assert.match(await page.innerText('#notebook'), zh ? /案例揭晓 · 题目设定/ : /Scenario reveal · Author/i)
    assert.ok((await page.innerText('.evidence-limit')).includes(t('claim.' + revised)))
    assert.ok((await page.innerText('.history')).includes(first))
    assert.ok((await page.innerText('.history')).includes(revision))
    assert.deepEqual(await page.locator('.history > li > h4').allTextContents(),
      ['step.observe', 'hypothesisLabel', 'followUpMeasurement', 'revisedConclusion'].map(key => t(key)))
    assert.equal(await page.locator('.workspace > :first-child').getAttribute('id'), 'notebook')
    await checkSummary(page, locale, 2, 4, 4)
    await checkReplay(page, initial, next, fault, t)
    await checkEvidence(page.locator('#first-feedback'), coach([initial], 'uncertain_insufficient_evidence', fault, t, 'earlier'), t)
    await checkEvidence(page.locator('#revision-feedback'), coach([initial, next], 'uncertain_insufficient_evidence', fault, t, 'retry'), t)
    await click('#score-guide summary')
    assert.match(await page.innerText('#score-guide'), zh ? /排除一种符合先前读数的解释/ : /rules out an explanation that fit the earlier readings/)
    if (zh) assert.match(await page.innerText('#score-guide'), /暂不作出具体归因/)
    scores.push(await page.locator('.scores b').allTextContents())
    await checkStage()
    await click('.primary')
  }
  assert.deepEqual(scores, Array.from({ length: 3 }, () => Array(4).fill('1 / 1')))
  return scores
}

async function checkInapplicableMeasurement(page, locale, next, readings) {
  const t = translator(locale)
  await use(page, locale)
  await page.selectOption('#case', 'missing')
  await page.click(point('start'))
  await page.click('.primary')
  await page.fill('#answer', '???')
  await page.selectOption('#claim', 'start_signal_missing')
  await page.click('.primary')
  assert.equal(await page.innerText('.topic'), t('noHint'))
  await page.click('.primary')
  await page.click(point(next))
  await checkMonitor(page, 'missing', locale, ['start', next])
  await checkRevision(page, next, 'missing', t)
  await page.fill('#answer', '???')
  await page.selectOption('#cause', 'uncertain_insufficient_evidence')
  await page.selectOption('#finding', 'start_signal_missing')
  await page.selectOption('#implication', { label: observe(next, 'missing', t).meaning })
  await page.click('.primary')
  await checkSummary(page, locale, readings, 3, 3)
  await checkReplay(page, 'start', next, 'missing', t)
  assert.deepEqual(await page.locator('.scores b').allTextContents(), ['1 / 1', t('score.na'), '1 / 1', '1 / 1'])
  assert.deepEqual(await page.locator('.history .topic').allTextContents(), [t('noHint'), t('noHint')])
  await checkEvidence(page.locator('#revision-feedback'), coach(['start', next], 'uncertain_insufficient_evidence', 'missing', t, 'retry'), t)
}

async function switchDuringAttempt(page) {
  const current = () => page.locator('[aria-current=step]').textContent()
  await use(page, 'zh-CN')
  await page.selectOption('#case', 'blocked')
  await page.click(point('start'))
  await use(page, 'en')
  assert.equal(await current(), '1Observe')
  assert.equal(await page.innerText('.log li'), 'Start input — Present')
  await page.click('.primary')
  const draft = '  原始 draft <keep> & "stay"\nSecond line  '
  await page.fill('#answer', draft)
  await page.locator('#answer').evaluate(el => el.setSelectionRange(2, 6, 'backward'))
  await page.selectOption('#claim', 'stop')
  await use(page, 'zh-CN')
  assert.equal(await current(), '2提出假设')
  assert.equal(await page.inputValue('#answer'), draft)
  assert.deepEqual(await page.locator('#answer').evaluate(el =>
    [el.selectionStart, el.selectionEnd, el.selectionDirection]), [2, 6, 'backward'])
  assert.equal(await page.inputValue('#claim'), 'stop')
  assert.equal(await page.innerText('#claim + span'), '停止回路发生故障。')
  assert.equal(await page.getAttribute('#answer', 'placeholder'), '我认为……因为……')
  await page.click('.primary')
  await use(page, 'en')
  assert.equal(await current(), '3Feedback')
  assert.match(await page.innerText('#notebook'), /The stop circuit is at fault\./)
  await page.click('.primary')
  await use(page, 'zh-CN')
  assert.equal(await current(), '4测量')
  assert.ok(await page.isDisabled(point('start')))
  await page.click(point('permit'))
  await page.fill('#answer', draft)
  await page.selectOption('#cause', 'stop')
  await page.selectOption('#implication', 'permit.0')
  await page.selectOption('#finding', 'permit_not_satisfied')
  await use(page, 'en')
  assert.equal(await current(), '5Revise')
  assert.equal(await page.inputValue('#answer'), draft)
  assert.equal(await page.inputValue('#cause'), 'stop')
  assert.equal(await page.inputValue('#implication'), 'permit.0')
  assert.equal(await page.inputValue('#finding'), 'permit_not_satisfied')
  assert.equal(await page.innerText('#finding + span'), 'Run permit not satisfied.')
  assert.equal(await page.innerText('#implication + span'), 'A required run condition is unmet.')
  await page.click('.primary')
  await page.click('#first-feedback summary')
  await page.click('#revision-feedback summary')
  await use(page, 'zh-CN')
  assert.equal(await current(), '6回放')
  assert.equal(await page.inputValue('#case'), 'blocked')
  assert.equal(await page.locator('.seen').count(), 2)
  assert.deepEqual(await page.locator('.scores b').allTextContents(), ['0 / 1', '1 / 1', '1 / 1', '0 / 1'])
  await checkSummary(page, 'zh-CN', 2, 2, 4)
  assert.equal(await page.locator('#first-feedback').evaluate(el => el.open), true)
  assert.equal(await page.locator('#revision-feedback').evaluate(el => el.open), false)
  assert.ok((await page.innerText('.history')).includes('原始 draft <keep> & "stay"'))
}

const browser = await launch()
try {
  console.log('Chromium', browser.version())
  for (const build of ['app', 'offline']) {
    for (const profile of Object.keys(profiles)) {
      const { page, errors } = await getPage(browser, build, profile)
      assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
      assert.match(await page.title(), /电机无法启动/)
      assert.equal(await page.getAttribute('#language', 'aria-label'), '语言')
      assert.equal(await page.getAttribute('#steps', 'aria-label'), '答题进度')
      assert.equal(await page.getAttribute('.panel img', 'alt'), '虚拟 PLC 对应 1 至 3 号测点，接触器对应 4 号，电机对应 5 号。')
      assert.equal(await page.innerText('.diagram-labels'), 'PLC\n接触器\n电机')
      assert.ok(await page.locator('.panel img').evaluate(img => img.naturalWidth > 0))
      const en = await walkthrough(page, profile, 'en')
      const zh = await walkthrough(page, profile, 'zh-CN')
      assert.deepEqual(en, zh)
      for (const locale of ['en', 'zh-CN']) {
        await checkInapplicableMeasurement(page, locale, 'permit', 1)
        await checkInapplicableMeasurement(page, locale, 'output', 2)
      }
      await switchDuringAttempt(page)
      for (const locale of ['en', 'zh-CN']) {
        await use(page, locale)
        for (const width of new Set([320, 360, 390, 819, 820, 821, profiles[profile].viewport.width])) {
          await page.setViewportSize({ ...profiles[profile].viewport, width })
          await checkLayout(page, width)
          await checkDiagram(page, width)
          if (width === 320) await checkHeader(page)
        }
      }
      await use(page, 'en')
      assert.equal(await page.evaluate(key => localStorage.getItem(key), preferenceKey), 'en')
      await page.reload()
      assert.equal(await page.locator('html').getAttribute('lang'), 'en')
      assert.equal(await page.inputValue('#language'), 'en')
      assert.equal(await page.locator('.seen').count(), 0)
      assert.deepEqual(errors, [])
      await page.context().close()
      console.log(build, profile, 'PASS: six complete flows, score parity, all-step switching, accessibility, widths and reload')
    }
  }
  const { page, errors } = await getPage(browser, 'app', 'desktop', 'fr-FR')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { value: ['zh-HK'] })
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage blocked') } })
  })
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
  await use(page, 'en')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
  assert.deepEqual(errors, [])
  console.log('Browser detection and blocked storage PASS')
  await page.context().close()

  if (process.argv.includes('--file')) {
    const page = await browser.newPage({ ...profiles.desktop, offline: true, locale: 'zh-CN' })
    const errors = []
    page.on('pageerror', error => errors.push(String(error)))
    const urls = new Set()
    page.on('request', request => urls.add(request.url()))
    const url = pathToFileURL('offline/FaultLab-AI.html').href
    await page.goto(url)
    await walkthrough(page, 'desktop', 'zh-CN')
    assert.deepEqual([...urls].filter(value => !value.startsWith('data:')), [url])
    assert.deepEqual(errors, [])
    await page.context().close()
    console.log('Direct file: offline PASS')
  }
} finally {
  await browser.close()
}
