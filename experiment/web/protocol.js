// Shared with the Worker. No imports from the simulator or the datasets.
export const symptom = 'Start is held. The motor stays stopped.'
export const points = {
  start: ['Absent', 'Present'],
  permit: ['Not satisfied', 'Satisfied', 'Unspecified'],
  output: ['Off', 'On'],
  contactor: ['Released', 'Engaged'],
  motor: ['Stopped', 'Running']
}

export const questions = {
  overclaim_insufficient_evidence: 'What can you establish without naming a failed part?',
  reversed_or_wrong_causal_direction: 'Which event would have to happen first for your explanation to work?',
  cites_unobserved_signal: 'Which parts of your explanation can you actually find in the observation log?',
  ignores_refuting_evidence: 'Which reading would be hardest to reconcile with your explanation?',
  non_discriminating_measurement: 'Would your proposed check look different under two competing explanations?',
  concept_confusion: 'What does the point measure, and how does that differ from what it controls?',
  none_correct_reasoning: 'What new observation could change your interpretation?',
  uncertain_appropriate: 'What evidence would help narrow the possibilities while leaving the exact cause open?'
}

function requireValid(condition, code) {
  if (!condition) throw new Error(code)
}

function exact(object, keys) {
  requireValid(object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key)), 'schema')
}

function checkReading(entry) {
  exact(entry, ['id', 'status'])
  requireValid(typeof entry.id === 'string' && Object.hasOwn(points, entry.id) &&
    points[entry.id].includes(entry.status), 'reading')
}

export function validate(input) {
  exact(input, ['text', 'symptom', 'observed'])
  requireValid(input.symptom === symptom && typeof input.text === 'string' &&
    input.text.trim() && input.text.length <= 500, 'input')
  requireValid(Array.isArray(input.observed) && input.observed.length <= 5, 'observations')
  input.observed.forEach(checkReading)
  requireValid(new Set(input.observed.map(r => r.id)).size === input.observed.length, 'duplicate')
  return input
}

export function payload(text, observed) {
  return validate({ text, symptom, observed: observed.map(({ id, status }) => ({ id, status })) })
}

export function readableObserved(input) {
  validate(input)
  return input.observed.filter(entry => entry.status !== 'Unspecified')
}

export function unobservedPoints(input) {
  validate(input)
  const seen = new Set(input.observed.map(entry => entry.id))
  return Object.keys(points).filter(id => !seen.has(id))
}

// The cause describes the student's words. Never render it or any generated prose.
// Physical attributions are a single abstract category, never a part name.
export const causes = ['component', 'missing_request', 'unmet_condition', 'command_without_pickup', 'other', 'unknown']
export const directions = ['forward', 'reversed', 'wrong', 'unclear']
export const certainties = ['asserted', 'tentative', 'uncertain']

// Dynamic strict JSON Schema derived solely from observed readings (no fault library).
// Restricts cited pairs to actual non-Unspecified observations and check to unobserved IDs.
export function buildSchema(input) {
  const readable = readableObserved(input)
  const unobserved = unobservedPoints(input)
  const cited = readable.length === 0
    ? {
        type: 'array',
        maxItems: 0,
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, status: { type: 'string' } },
          required: ['id', 'status'],
          additionalProperties: false
        }
      }
    : {
        type: 'array',
        maxItems: readable.length,
        items: {
          anyOf: readable.map(({ id, status }) => ({
            type: 'object',
            properties: {
              id: { type: 'string', enum: [id] },
              status: { type: 'string', enum: [status] }
            },
            required: ['id', 'status'],
            additionalProperties: false
          }))
        }
      }
  const check = unobserved.length === 0
    ? { type: 'null' }
    : { anyOf: [{ type: 'string', enum: unobserved }, { type: 'null' }] }

  return {
    type: 'object',
    properties: {
      claimedCause: { type: 'string', enum: causes },
      cited,
      direction: { type: 'string', enum: directions },
      certainty: { type: 'string', enum: certainties },
      misconception: { type: 'string', enum: Object.keys(questions) },
      followUp: { type: 'string', enum: Object.values(questions) },
      check
    },
    required: ['claimedCause', 'cited', 'direction', 'certainty', 'misconception', 'followUp', 'check'],
    additionalProperties: false
  }
}

export function verify(input, output) {
  validate(input)
  exact(output, ['claimedCause', 'cited', 'direction', 'certainty', 'misconception', 'followUp', 'check'])
  const { claimedCause, cited, direction, certainty, misconception, followUp, check } = output
  requireValid(causes.includes(claimedCause) && directions.includes(direction) &&
    certainties.includes(certainty), 'extraction')
  requireValid(typeof misconception === 'string' && Object.hasOwn(questions, misconception), 'taxonomy')
  requireValid(followUp === questions[misconception], 'unsafe-question')
  const seen = new Map(input.observed.map(r => [r.id, r.status]))
  requireValid(Array.isArray(cited) && cited.length <= seen.size, 'citation')
  const evidence = new Map()
  for (const entry of cited) {
    checkReading(entry)
    requireValid(!evidence.has(entry.id) && seen.get(entry.id) === entry.status &&
      entry.status !== 'Unspecified', 'citation')
    evidence.set(entry.id, entry.status)
  }
  requireValid(check === null || (typeof check === 'string' && Object.hasOwn(points, check) &&
    !seen.has(check)), 'check')
  if (misconception === 'uncertain_appropriate') requireValid(certainty === 'uncertain', 'certainty')
  if (certainty === 'uncertain') requireValid(misconception !== 'none_correct_reasoning', 'certainty')
  // Never affirm a component diagnosis. Even a pattern needs direct cited evidence.
  if (misconception === 'none_correct_reasoning') {
    const supported = {
      missing_request: evidence.get('start') === 'Absent',
      unmet_condition: evidence.get('permit') === 'Not satisfied',
      command_without_pickup: evidence.get('output') === 'On' && evidence.get('contactor') === 'Released'
    }
    requireValid(supported[claimedCause] === true, 'overclaim')
  }
  return output
}
