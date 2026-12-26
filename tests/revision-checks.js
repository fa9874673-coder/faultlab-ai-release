import assert from 'node:assert/strict'
import { measure, observe } from '../app/circuit.js'

export async function checkRevision(page, next, fault, t) {
  // Include hidden DOM text. A collapsed answer key is still an answer key.
  assert.equal(await page.textContent('#notebook > .note'), observe(next, fault, t).text)
  const text = await page.textContent('.workspace')
  assert.doesNotMatch(text, /\d\s*→\s*\d/)
  for (const key of ['measure.separates', 'measure.noSeparation', 'measure.unspecified',
    'noFurtherSeparation', 'correctInterpretation', 'supportedFinding', 'case.' + fault + '.chain']) {
    assert.ok(!text.includes(t(key)), 'premature feedback: ' + key)
  }
  assert.equal(await page.locator('#preview, #reason-note, .scores, .history, .evidence-limit, .topic').count(), 0)
}

export async function checkReplay(page, first, next, fault, t) {
  const check = measure([first], next, fault, t)
  const record = await page.innerText('.history > li:nth-child(3)')
  assert.ok(record.includes(check.reading.text))
  assert.ok(record.includes(check.explanation))
  assert.ok(record.includes(t('patternCount', check)))
}
