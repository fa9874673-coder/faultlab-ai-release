// Exercise all 225 legal paths in each language.
import assert from 'node:assert/strict'

import { signals, reveals, grade, interpretations, observe } from '../app/circuit.js'
import { translator } from '../app/i18n.js'

const points = Object.keys(signals)
const uncertain = 'uncertain_insufficient_evidence'
const text = 'The contactor has definitely failed.'

// Independent answer key for these three cases, using only the visible log.
function accepted(log) {
  if (log.start === 0) return ['start_signal_missing']
  if (log.permit === 0) return ['permit_not_satisfied']
  if (log.output === 1 && log.contactor === 0) return ['command_without_pickup']
  const pending = log.output === 1 || (log.start === 1 && log.permit === 1)
    ? ['output', 'contactor'] : ['start', 'permit', 'output']
  return pending.filter(id => !Object.hasOwn(log, id)).map(id => 'check.' + id)
}

// Cover all 3 × 2 shuffle draws instead of putting a probabilistic bound on a sample.
function orders(next, fault, t) {
  const random = Math.random
  const variants = []
  try {
    for (const first of [0, 0.4, 0.8]) {
      for (const second of [0, 0.6]) {
        const draws = [first, second]
        Math.random = () => draws.shift()
        variants.push(Object.entries(interpretations(next, fault, t)))
      }
    }
  } finally {
    Math.random = random
  }
  assert.equal(new Set(variants.map(v => JSON.stringify(v))).size, 6)
  return variants
}

for (const locale of ['en', 'zh-CN']) {
  const t = translator(locale)
  const result = { paths: 0, predictable: 0, allApplicable: 0, full: 0, ambiguousFull: 0, ambiguous: 0, uniqueWithoutProof: 0 }
  let validRevision = 0
  let validFull = 0
  let validApplicable = 0
  let validAmbiguousFull = 0
  let fullPairs = 0
  for (const fault of Object.keys(reveals)) {
    for (let mask = 1; mask < 2 ** points.length - 1; mask++) {
      const initial = points.filter((id, i) => mask & (1 << i))
      for (const next of points.filter(id => !initial.includes(id))) {
        const variants = orders(next, fault, t)
        const choices = variants[0]
        const meaning = observe(next, fault, t).meaning
        const correct = choices.find(([, label]) => label === meaning)
        const slot = points.indexOf(next) % 3
        const guess = choices[slot]
        const hits = variants.filter(order => order[slot][1] === meaning).length
        assert.equal(hits, 2)
        const actions = { fault, initial, next, first: uncertain, revised: uncertain,
          firstText: text, revisedText: text, implication: guess[0] }
        const { scores, measurement: { before, after } } = grade(actions, t)
        result.paths++
        if (hits === variants.length) result.predictable++
        if (scores.every(s => s === 1 || s === null)) result.allApplicable++
        if (scores.every(s => s === 1)) {
          result.full++
          if (after > 1) result.ambiguousFull++
        }
        const seen = [...initial, next]
        const direct = { missing: ['start'], blocked: ['permit'], open: ['output', 'contactor'] }[fault]
        if (after > 1) result.ambiguous++
        else if (!direct.every(id => seen.includes(id))) result.uniqueWithoutProof++
        // Withholding the cause is valid, but cannot supply a missing evidence answer.
        const known = grade({ ...actions, implication: correct[0] }, t)
        assert.deepEqual(known.scores, [1, scores[1], 1, 0])
        const log = Object.fromEntries(seen.map(id => [id, observe(id, fault).value]))
        const allowed = accepted(log)
        assert.ok(allowed.length > 0)
        const findings = ['start_signal_missing', 'permit_not_satisfied', 'command_without_pickup',
          'check.start', 'check.permit', 'check.output', 'check.contactor']
        for (const finding of findings) {
          for (const [implication, label] of choices) {
            const attempt = grade({ ...actions, implication, finding }, t)
            const exact = label === meaning
            if (attempt.scores.every(s => s === 1)) fullPairs++
            assert.deepEqual(attempt.scores, [1, scores[1], Number(exact), Number(exact && allowed.includes(finding))],
              JSON.stringify({ log, finding, implication }))
          }
        }
        const valid = grade({ ...actions, finding: allowed[0], implication: correct[0],
          firstText: 'Unsure', revisedText: 'Still unsure', firstTag: 'other_unclear', revisedTag: 'motor_or_power_fault' }, t)
        assert.equal(valid.scores[3], 1)
        validRevision++
        if (valid.scores.every(s => s === 1 || s === null)) validApplicable++
        if (valid.scores.every(s => s === 1)) {
          validFull++
          if (after > 1) validAmbiguousFull++
        }
        const replay = [...valid.hypothesis.missing, ...valid.revision.missing]
        for (const id of points) {
          const signal = t('signal.' + id)
          assert.ok(!replay.includes(t('coach.suggest', { signal })))
          if (seen.includes(id)) assert.ok(!replay.includes(t('coach.retry', { signal })))
        }
        if (after > 1 || !valid.confirmed) {
          assert.ok(points.some(id => valid.revision.missing.includes(t('coach.retry', { signal: t('signal.' + id) }))))
        }
        if (initial.length === 1 && initial[0] === 'motor' && next === 'start') {
          console.log(locale, fault, before, '->', after, scores)
          assert.equal(guess, choices[0])
          assert.equal(scores[3], 0)
        }
      }
    }
  }
  console.log(locale, result)
  assert.equal(result.paths, 225)
  assert.equal(result.ambiguous, 79)
  assert.equal(result.uniqueWithoutProof, 43)
  console.log(locale, { validRevision, validApplicable, validFull, validAmbiguousFull, fullPairs })
  assert.deepEqual([validRevision, validApplicable, validFull, validAmbiguousFull], [225, 175, 76, 22])
  assert.equal(result.predictable, 0)
  assert.equal(result.allApplicable, 0)
  assert.equal(result.full, 0)
}
