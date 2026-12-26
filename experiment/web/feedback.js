import { verify } from './protocol.js'
import { normalizeLocale, tAi } from './messages.js'

// Async client timeout sits 3 s above Worker's 15 s timeout so structured server
// error codes reach the UI before the browser aborts.
export const clientTimeoutMs = 18000

const knownCodes = [
  'offline', 'timeout', 'limit', 'format', 'schema', 'reading', 'extraction',
  'taxonomy', 'unsafe-question', 'citation', 'check', 'certainty', 'overclaim'
]

export function sanitizeCode(error) {
  const raw = error?.message
  return knownCodes.includes(raw) ? raw : 'unavailable'
}

// The seven wire fields are verified. Only the localized question is shown.
export function guidance(input, result, locale = 'en') {
  const { misconception } = verify(input, result)
  return tAi(locale, 'q.' + misconception)
}

export function formatFallback(code, locale = 'en') {
  const lang = normalizeLocale(locale)
  if (lang === 'en' && !knownCodes.includes(code)) {
    return 'AI unavailable (' + code + '). Using the rule coach.'
  }
  if (lang === 'en') return tAi('en', 'fallback', { reason: tAi('en', 'err.' + code) })
  return tAi(lang, 'fallback', { reason: tAi(lang, 'err.' + code) })
}

export async function requestFeedback(
  input,
  provider,
  log,
  timeout = clientTimeoutMs,
  options = {}
) {
  const { signal: externalSignal, locale = 'en' } = options
  if (externalSignal?.aborted) {
    return { aborted: true, code: 'aborted', message: '' }
  }
  const controller = new AbortController()
  let timer
  let timedOut = false
  const onExternalAbort = () => controller.abort(externalSignal.reason)
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  try {
    const result = await Promise.race([
      Promise.resolve().then(() => {
        if (controller.signal.aborted) throw new Error('aborted')
        return provider(input, controller.signal)
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new Error('timeout'))
        }, timeout)
        controller.signal.addEventListener('abort', () => {
          if (!timedOut) reject(new Error('aborted'))
        }, { once: true })
      })
    ])
    if (externalSignal?.aborted) {
      return { aborted: true, code: 'aborted', message: '' }
    }
    const verified = verify(input, result)
    return { result: verified, code: null, message: guidance(input, verified, locale) }
  } catch (error) {
    if (externalSignal?.aborted && !timedOut) {
      return { aborted: true, code: 'aborted', message: '' }
    }
    const code = sanitizeCode(error)
    log(code)
    return { code, message: formatFallback(code, locale) }
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}
