import { questions } from './protocol.js'

// A constant fixture exercises the interface. No predictions, labels or simulator access.
export function fixture() {
  return {
    claimedCause: 'unknown',
    cited: [],
    direction: 'unclear',
    certainty: 'uncertain',
    misconception: 'uncertain_appropriate',
    followUp: questions.uncertain_appropriate,
    check: null
  }
}

export async function provider(_input, signal) {
  if (signal?.aborted) throw new Error('aborted')
  return fixture()
}

export const mode = 'Local mock'
