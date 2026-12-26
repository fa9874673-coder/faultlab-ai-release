import { validate } from '../web/protocol.js'
import { extract } from './model.js'

// Hard stop at contest deadline (Beijing time). Previous T-004 cutoff (2026-12-24 18:00 CST)
// was superseded when T-004 was explicitly resumed on 2026-12-25.
export const cutoff = Date.parse('2026-12-28T01:00:00+08:00')
// Async non-blocking budget: rule feedback renders immediately, so the Worker allows
// 15 s for Gemma 4 26B-A4B (non-thinking) cold-start / free-tier queue jitter.
export const workerTimeoutMs = 15000
const dailyBudget = 9000 // Reserve 10% headroom below the 10k free daily neuron allowance.
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

// Single SQLite-backed Durable Object, fixed UTC windows. Store anonymous per-minute
// buckets only. No refund on errors, so concurrent calls cannot overspend reservations.
export class Budget {
  constructor(state, env) {
    this.storage = state.storage
    this.cost = Number(env.MAX_NEURONS_PER_CALL)
  }

  async fetch(request) {
    const bucket = await request.text()
    const allowed = await this.storage.transaction(async tx => {
      const now = Date.now()
      const day = Math.floor(now / 86400000)
      const minute = Math.floor(now / 60000)
      const saved = await tx.get('usage')
      const usage = saved?.day === day ? saved : { day, spent: 0 }
      if (usage.minute !== minute) Object.assign(usage, { minute, count: 0, ips: {} })
      if (!Number.isSafeInteger(this.cost) || this.cost < 1 || now >= cutoff ||
        usage.spent + this.cost > dailyBudget || usage.count >= 12 ||
        (usage.ips[bucket] ?? 0) >= 4) return false
      usage.ips[bucket] = (usage.ips[bucket] ?? 0) + 1
      usage.count++
      usage.spent += this.cost
      await tx.put('usage', usage)
      return true
    })
    return new Response(null, { status: allowed ? 204 : 429 })
  }
}

async function readInput(request) {
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let body = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 4096) {
      await reader.cancel()
      throw new Error('size')
    }
    body += decoder.decode(value, { stream: true })
  }
  return validate(JSON.parse(body + decoder.decode()))
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/reason' || request.method !== 'POST' ||
      url.origin !== env.ALLOWED_ORIGIN || request.headers.get('Origin') !== env.ALLOWED_ORIGIN ||
      request.headers.get('Content-Type') !== 'application/json') return reply(403, {})
    const ip = request.headers.get('CF-Connecting-IP')
    if (!ip || env.ENABLED !== 'true' || Date.now() >= cutoff) return reply(503, {})
    let input
    try { input = await readInput(request) } catch { return reply(400, {}) }
    let timer
    try {
      const budget = env.BUDGET.get(env.BUDGET.idFromName('global'))
      const bucket = env.BUDGET.idFromName('ip:' + ip).toString()
      const reserved = await budget.fetch('https://budget/reserve', { method: 'POST', body: bucket })
      if (reserved.status !== 204) return reply(429, {})
      if (Date.now() >= cutoff) return reply(503, {})
      const result = await Promise.race([extract(env.AI, input), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), workerTimeoutMs)
      })])
      return reply(200, result)
    } catch (error) {
      // No text, provider messages, IPs or invalid completions in logs.
      const violations = ['format', 'schema', 'reading', 'extraction', 'taxonomy',
        'unsafe-question', 'citation', 'check', 'certainty', 'overclaim', 'timeout']
      const code = violations.includes(error?.message) ? error.message : 'unavailable'
      console.warn('reason', code)
      return reply(503, { code })
    } finally {
      clearTimeout(timer)
    }
  }
}
