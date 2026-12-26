import { samples } from './samples.js'

// TF-IDF nearest class centroid. Fit once in memory from the static corpus.
function features(text) {
  const terms = new Map()
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    terms.set(word, 2)
    const padded = '^' + word + '$'
    for (let i = 0; i + 3 <= padded.length; i++) {
      terms.set('#' + padded.slice(i, i + 3), 1)
    }
  }
  return terms
}

function normalize(vector) {
  const length = Math.hypot(...vector.values()) || 1
  for (const [term, weight] of vector) vector.set(term, weight / length)
  return vector
}

const documents = Object.entries(samples).flatMap(([label, texts]) =>
  texts.map(text => [label, features(text)]))
const frequency = new Map()
for (const [, terms] of documents) {
  for (const term of terms.keys()) frequency.set(term, (frequency.get(term) ?? 0) + 1)
}

function weighted(terms) {
  const result = new Map()
  for (const [term, count] of terms) {
    if (frequency.has(term)) {
      result.set(term, count * Math.log(1 + documents.length / frequency.get(term)))
    }
  }
  return normalize(result)
}

const centers = new Map()
for (const [label, terms] of documents) {
  if (!centers.has(label)) centers.set(label, new Map())
  const center = centers.get(label)
  for (const [term, weight] of weighted(terms)) {
    center.set(term, (center.get(term) ?? 0) + weight)
  }
}
for (const center of centers.values()) normalize(center)

export function rank(text) {
  const query = weighted(features(text))
  let best = 0
  let second = 0
  let label = 'other_unclear'
  for (const [candidate, center] of centers) {
    let cosine = 0
    for (const [term, weight] of query) cosine += weight * (center.get(term) ?? 0)
    if (cosine > best) {
      second = best
      best = cosine
      label = candidate
    } else if (cosine > second) second = cosine
  }
  return { label, best, margin: best - second }
}

// Preserve T-001's minimum cosine for all labels. Only specific hints
// carry the extra risk of turning an uncertain answer into a diagnosis.
export function decide({ label, best, margin }, { confidence, gap }) {
  if (best <= 0.1) return 'other_unclear'
  if (label === 'uncertain_insufficient_evidence' || label === 'other_unclear') return label
  return best >= confidence && margin >= gap ? label : 'other_unclear'
}

export function classify(text) {
  return decide(rank(text), { confidence: 0.1, gap: 0.06 })
}
