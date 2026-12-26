import test from 'node:test'
import assert from 'node:assert/strict'
import { signals, faults, claims, observe, measure, coach, grade, limit, interpretations, reveals } from '../app/circuit.js'
import { labels } from '../app/labels.js'

const ids = Object.keys(signals)
const subsets = Array.from({ length: 2 ** ids.length }, (_, mask) =>
  ids.filter((_, bit) => mask & (1 << bit)))
const uncertain = 'uncertain_insufficient_evidence'
const permit = 'permit_not_satisfied'
const missing = 'start_signal_missing'
const mismatch = 'command_without_pickup'
const coil = 'output_or_contactor_open'
const paths = {
  missing: { initial: ['motor'], next: 'start', implication: 'start.0', finding: missing },
  blocked: { initial: ['start'], next: 'permit', implication: 'permit.0', finding: permit },
  open: { initial: ['contactor'], next: 'output', implication: 'output.1', finding: mismatch }
}

test('three held-start cases share the symptom and exclude the release-only contrast', () => {
  assert.deepEqual(Object.keys(reveals), Object.keys(paths))
  assert.deepEqual(ids.map(id => observe(id, 'missing').value), [0, undefined, 0, 0, 0])
  assert.deepEqual(ids.map(id => observe(id, 'blocked').value), [1, 0, 0, 0, 0])
  assert.deepEqual(ids.map(id => observe(id, 'open').value), [1, 1, 1, 0, 0])
  assert.equal(faults.unlatching.motor, 1)
  assert.throws(() => observe('motor', 'unlatching'))
  assert.throws(() => observe('stop', 'open'))
  assert.throws(() => measure(['start'], 'start', 'blocked'))
  assert.match(interpretations('start', 'missing')['start.0'], /did not reach/)
  assert.match(interpretations('output', 'open')['output.1'], /issued a run command/)
  assert.match(interpretations('permit', 'open')['permit.1'], /conditions are met/)
  assert.equal(observe('permit', 'missing').status, 'No reading supplied')
  const check = measure(['motor'], 'permit', 'missing')
  assert.deepEqual([check.before, check.after, check.score], [3, 3, null])
  assert.equal(measure(['permit'], 'start', 'missing').before, 3)
})

for (const [fault, path] of Object.entries(paths)) {
  test(fault + ' — scoring uses the evidence, independent of route and classifier', () => {
    const actions = { ...path, fault, first: uncertain, revised: uncertain }
    const reference = grade(actions)
    assert.deepEqual(reference.scores, [1, 1, 1, 1])
    for (const tag of Object.keys(labels)) {
      assert.deepEqual(grade({ ...actions, firstTag: tag, revisedTag: tag }), reference)
    }
    for (const specific of ['stop', 'overload', 'motor_or_power_fault', 'button', coil]) {
      assert.deepEqual(grade({ ...actions, first: specific, revised: specific }).scores, [0, 1, 1, 0])
    }
    assert.deepEqual(grade({ ...actions, first: 'button' }).scores, [0, 1, 1, 1])
    assert.deepEqual(grade({ ...actions, implication: 'overreach' }).scores, [1, 1, 0, 0])
    assert.deepEqual(grade({ ...actions, finding: 'check.motor' }).scores, [1, 1, 1, 0])
    for (const seen of subsets) {
      for (const claim of Object.keys(claims)) {
        const supported = claim === uncertain ||
          (fault === 'missing' && claim === missing && seen.includes('start')) ||
          (fault === 'blocked' && claim === permit && seen.includes('permit')) ||
          (fault === 'open' && claim === mismatch && seen.includes('output') && seen.includes('contactor'))
        assert.equal(coach(seen, claim, fault).score, Number(supported))
      }
      for (const id of ids.filter(id => !seen.includes(id))) {
        assert.deepEqual(measure(seen, id, fault), measure([...seen].reverse(), id, fault))
      }
    }
  })
}

// Closed list covers entire lines including suffixes and sample 5. A new point
// anywhere in copy must fail this check, even after a valid reading prefix.
test('coach uses only observed readings and existing unread points, with no hidden-state leaks', () => {
  const names = ['Start input', 'Run permit', 'PLC output command', 'Contactor', 'Motor']
  assert.deepEqual(Object.values(signals).map(point => point.name), names)
  assert.equal(limit, 'Observed readings can support a conclusion about the circuit. Name a specific component as the cause only when those readings establish that it is at fault.')
  const suffixes = [
    'This check supplies no evidence.', 'This reading alone cannot identify the exact cause.',
    'This conflicts with your claim.', 'This supports your claim.',
    'This supports only part of your claim.', 'This does not establish your claim.'
  ]
  const byEvidence = new Map()
  for (const fault of Object.keys(paths)) {
    for (const seen of subsets) {
      const readings = seen.map(id => observe(id, fault).text)
      const allowed = new Set([limit, ...readings.flatMap(text => suffixes.map(s => text + '. ' + s)),
        ...ids.filter(id => !seen.includes(id)).map(id => 'Consider checking the ' + signals[id].name + ' next.')])
      for (const claim of Object.keys(claims)) {
        const result = coach(seen, claim, fault)
        assert.ok(result.missing.includes(limit))
        const lines = [...result.support, ...result.refute, ...result.missing]
        for (const line of lines) assert.ok(allowed.has(line), line)
        const key = JSON.stringify([claim, readings])
        if (byEvidence.has(key)) assert.deepEqual(result, byEvidence.get(key))
        byEvidence.set(key, result)
      }
    }
  }
})

test('a partial observation cannot certify a combined finding or a physical cause', () => {
  assert.equal(coach(['start'], missing, 'blocked').refute.length, 1)
  assert.equal(coach(['output'], coil, 'blocked').refute.length, 1)
  const partial = coach(['output'], mismatch, 'open')
  assert.equal(partial.support.length, 1)
  assert.ok(partial.missing.includes('Consider checking the Contactor next.'))
  assert.equal(coach(['output', 'contactor'], mismatch, 'open').support.length, 2)
  assert.equal(coach(['output', 'contactor'], coil, 'open').support.length, 0)
  assert.equal(coach(['permit'], permit, 'missing').support.length, 0)
})

test('measurement reward depends on remaining contrasts', () => {
  assert.equal(measure(['motor'], 'contactor', 'blocked').score, 0)
  assert.equal(measure(['motor'], 'output', 'blocked').score, 1)
  assert.equal(measure(['start'], 'output', 'blocked').score, 1)
  assert.equal(measure(['permit'], 'start', 'blocked').score, 1)
  assert.equal(measure(['permit'], 'output', 'blocked').score, 0)
  assert.equal(measure(['permit', 'start'], 'motor', 'blocked').score, null)
  assert.equal(measure(['start'], 'output', 'missing').score, null)
  assert.equal(measure(['output'], 'contactor', 'open').score, null)
})
