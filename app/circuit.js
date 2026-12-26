import { englishText } from './i18n.js'

// Start held. An unspecified cell supplies no evidence in either direction.
export const signals = Object.fromEntries(['start', 'permit', 'output', 'contactor', 'motor'].map(id => [
  id, {
    name: englishText('signal.' + id),
    states: [0, 1].map(value => englishText(`status.${id}.${value}`)),
    meanings: [0, 1].map(value => englishText(`meaning.${id}.${value}`))
  }
]))

export const faults = {
  missing: { start: 0, output: 0, contactor: 0, motor: 0 },
  blocked: { start: 1, permit: 0, output: 0, contactor: 0, motor: 0 },
  open: { start: 1, permit: 1, output: 1, contactor: 0, motor: 0 },
  unlatching: { motor: 1 } // Data only. This snapshot cannot show release.
}

export const reveals = Object.fromEntries(['missing', 'blocked', 'open'].map(id => [
  id, { title: englishText(`case.${id}.title`), chain: englishText(`case.${id}.chain`) }
]))

export const claims = Object.fromEntries([
  'uncertain_insufficient_evidence', 'permit_not_satisfied', 'start_signal_missing',
  'command_without_pickup', 'output_or_contactor_open', 'motor_or_power_fault',
  'button', 'stop', 'overload', 'other_unclear'
].map(id => [id, englishText('claim.' + id)]))

// The optional formatter changes presentation only. Evidence always uses id and value.
export function observe(id, fault, t = englishText) {
  if (!Object.hasOwn(signals, id)) throw new Error('Unknown point')
  if (!Object.hasOwn(reveals, fault)) throw new Error('Unknown case')
  const value = faults[fault][id]
  const reading = value === undefined ? 'unspecified' : `${id}.${value}`
  const status = t('status.' + reading)
  const meaning = t('meaning.' + reading)
  return { id, value, status, meaning, text: t('reading', { signal: t('signal.' + id), status }) }
}

function compatible(readings) {
  return Object.keys(reveals).filter(key => readings.every(({ id, value }) =>
    value === undefined || faults[key][id] === undefined || faults[key][id] === value))
}

function separates(patterns, id) {
  const values = patterns.map(key => faults[key][id]).filter(value => value !== undefined)
  return new Set(values).size > 1
}

export function measure(ids, next, fault, t = englishText) {
  if (ids.includes(next)) throw new Error('Choose an unread point')
  const seen = ids.map(id => observe(id, fault))
  const reading = observe(next, fault, t)
  const patterns = compatible(seen)
  const before = patterns.length
  const after = compatible([...seen, reading]).length
  const available = Object.keys(signals).some(id => !ids.includes(id) && separates(patterns, id))
  return {
    reading, before, after,
    score: available && reading.value !== undefined ? Number(after < before) : null,
    explanation: reading.value === undefined
      ? t('measure.unspecified')
      : after < before
        ? t('measure.separates')
        : t('measure.noSeparation')
  }
}

export const limit = englishText('coach.limit')

// A pattern requires direct evidence. A physical attribution has no sufficient
// set of observations here, even if it happens to match the authored fault.
const required = {
  start_signal_missing: { start: 0 },
  permit_not_satisfied: { permit: 0 },
  command_without_pickup: { output: 1, contactor: 0 }
}

export const findings = Object.keys(required)
export const causes = Object.keys(claims).filter(id => !findings.includes(id) && id !== 'other_unclear')

function establishes(readings, claim) {
  return findings.includes(claim) && Object.entries(required[claim]).every(([point, state]) =>
    readings.some(({ id, value }) => id === point && value === state))
}

// A unique library match cannot substitute for a missing direct observation.
// With no established finding, accept any unread point that can separate
// remaining cases or complete a possible finding. With a single pattern,
// accept either order for the two checks needed to confirm a mismatch.
export function evidence(readings) {
  const confirmed = findings.find(id => establishes(readings, id))
  if (confirmed) return { confirmed, gaps: [] }
  const patterns = compatible(readings)
  const gaps = Object.keys(signals).filter(id => {
    if (readings.some(r => r.id === id)) return false
    if (separates(patterns, id)) return true
    return findings.some(claim => {
      const pairs = Object.entries(required[claim])
      const possible = patterns.some(key => pairs.every(([point, value]) => faults[key][point] === value))
      return possible && Object.hasOwn(required[claim], id) && (patterns.length === 1 ||
        pairs.every(([point]) => point === id || readings.some(r => r.id === point)))
    })
  })
  return { confirmed, gaps }
}

function conflicts(claim, id, value) {
  if (value === undefined) return false
  if (['start_signal_missing', 'button'].includes(claim)) return value === 1 && ['start', 'output'].includes(id)
  if (['permit_not_satisfied', 'stop', 'overload'].includes(claim)) {
    return value === 1 && ['permit', 'output'].includes(id)
  }
  if (['command_without_pickup', 'output_or_contactor_open'].includes(claim)) {
    return value === 0 && ['start', 'permit', 'output'].includes(id)
  }
  return false
}

// No text prediction or hidden diagnosis enters the evidence rules.
export function coach(ids, claim, fault, t = englishText, stage = 'live') {
  if (!Object.hasOwn(claims, claim)) throw new Error('Unknown claim')
  const support = []
  const refute = []
  const missing = []
  const uncertain = claim === 'uncertain_insufficient_evidence'
  const readings = ids.map(id => observe(id, fault, t))
  const needed = required[claim]
  const established = establishes(readings, claim)
  for (const { id, text: reading, value } of readings) {
    if (value === undefined) missing.push(t('coach.noValue', { reading }))
    else if (uncertain) support.push(t('coach.uncertain', { reading }))
    else if (conflicts(claim, id, value)) refute.push(t('coach.refutes', { reading }))
    else if (needed?.[id] === value) {
      support.push(t(established ? 'coach.supports' : 'coach.partial', { reading }))
    } else missing.push(t('coach.unestablished', { reading }))
  }
  const patterns = compatible(readings)
  const unread = Object.keys(signals).filter(id => !ids.includes(id))
  // A commanded output can isolate the authored case before the student
  // has actually checked pickup. Suggest the other half of the observation.
  const checkPickup = readings.some(r => r.id === 'output' && r.value === 1)
  const next = (checkPickup && unread.includes('contactor') ? 'contactor' : undefined) ??
    unread.find(id => separates(patterns, id)) ??
    unread.find(id => patterns.every(key => faults[key][id] !== undefined))
  if (next && (stage !== 'retry' || patterns.length > 1 || !evidence(readings).confirmed)) {
    const prompt = stage === 'retry' ? 'coach.retry' : stage === 'earlier' ? 'coach.earlier' : 'coach.suggest'
    missing.push(t(prompt, { signal: t('signal.' + next) }))
  }
  missing.push(t('coach.limit'))
  return { support, refute, missing, score: Number(uncertain || Boolean(established)) }
}

// Shuffle only presentation IDs. The UI keeps each order for the whole attempt.
export function shuffled(ids, random = Math.random) {
  const order = [...ids]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export function interpretations(id, fault, t = englishText, order) {
  const { value } = observe(id, fault, t)
  const keys = [id + '.0', id + '.1', value === undefined ? 'unspecified' : 'overreach']
  return Object.fromEntries((order ?? shuffled(keys)).map(key =>
    [key, t(key === 'overreach' ? 'interpretation.' + id : 'meaning.' + key)]))
}

export function grade({ fault, initial, first, next, revised, implication, finding }, t = englishText) {
  const measurement = measure(initial, next, fault, t)
  const hypothesis = coach(initial, first, fault, t, 'earlier')
  const checked = [...initial, next]
  const revision = coach(checked, revised, fault, t, 'retry')
  const { value } = measurement.reading
  const grounded = implication === (value === undefined ? 'unspecified' : next + '.' + value)
  const { confirmed, gaps } = evidence(checked.map(id => observe(id, fault)))
  const supported = confirmed ? finding === confirmed : gaps.some(id => finding === 'check.' + id)
  const justified = grounded && supported && causes.includes(revised) && revision.score
  return {
    hypothesis, measurement, revision, grounded, confirmed, gaps, supported,
    scores: [hypothesis.score, measurement.score, Number(grounded), Number(justified)]
  }
}
