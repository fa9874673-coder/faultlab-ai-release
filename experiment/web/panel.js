import { locales } from './i18n.js'
import { payload } from './protocol.js'
import { formatFallback, guidance, requestFeedback } from './feedback.js'
import { canonicalizeStatus, disclosureKey, modeKey, normalizeLocale, tAi } from './messages.js'
import { mode, provider } from './adapter.js'

const $ = selector => document.querySelector(selector)
const getLocale = () => normalizeLocale(document.documentElement.lang)

const style = document.createElement('style')
style.textContent = `
#reason-panel { margin-top: 14px; padding: 0 14px; font-size: .86rem; overflow-wrap: anywhere }
#reason-panel summary { padding: 12px 0; color: var(--blue) }
#reason-panel p { margin: 0 0 4px }
#reason-current { margin-right: 14px }
#reason-settings { display: inline-block; font-weight: 500; text-decoration: underline; text-underline-offset: 3px }
#reason-panel:has(:checked) { background: #fff6ea }
#reason-panel:has(:checked) #reason-current { color: #824500 }
#reason-panel .reason-toggle { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; margin: 0; cursor: pointer; font-weight: 650 }
#reason-panel .reason-toggle input { flex: none; width: 18px; height: 18px; accent-color: var(--blue); margin: 0 }
#reason-note { margin-top: 12px; padding: 12px; border-radius: 8px; font-size: .88rem; overflow-wrap: anywhere; border-left: 3px solid var(--blue); background: #edf4ff; color: #14263f }
#reason-note[data-state="pending"] { border-color: #6b7f99; background: #f2f5f9; color: #364961 }
#reason-note[data-state="fallback"] { border-color: #b25b00; background: #fff6ea; color: #5f3400 }
#reason-note[data-state="ready"] { border-color: var(--green); background: #e8f7f3; color: #0b4a3e }
#preview { min-height: 44px; margin-top: 8px }
`
document.head.append(style)

const panel = document.createElement('details')
panel.id = 'reason-panel'
panel.className = 'note'
panel.innerHTML = `<summary><strong id="reason-current" role="status"></strong><span id="reason-settings"></span></summary>
  <p><strong id="reason-mode-note"></strong> <span id="reason-disclosure"></span></p>
  <label class="reason-toggle"><input type="checkbox" id="reasoning" autocomplete="off"
    aria-describedby="reason-mode-note reason-disclosure"><span id="reason-title"></span></label>`
$('.intro').append(panel)

const toggle = $('#reasoning')
toggle.checked = false
const notebook = $('#notebook')

let attemptEpoch = 0
let generation = 0
// active: { generation, attemptEpoch, submitStep, observedSignature, text, status, result, code, controller }
let active = null

function currentStep() {
  const items = [...document.querySelectorAll('#steps li')]
  return items.findIndex(li => li.hasAttribute('aria-current'))
}

function readObserved() {
  const checked = document.querySelectorAll('#signals button.seen')
  // Both T-006 answer forms require at least one observation.
  if (!checked.length) throw new Error('reading')
  return [...checked].map(button => {
    const id = button.dataset.point
    const displayed = button.querySelector('.signal-status')?.textContent ?? ''
    return { id, status: canonicalizeStatus(id, displayed, locales) }
  })
}

function signature(observed) {
  return observed.map(({ id, status }) => `${id}=${status}`).sort().join('|')
}

function renderPanelText() {
  const locale = getLocale()
  const current = tAi(locale, toggle.checked ? 'experiment' : 'standard')
  const source = tAi(locale, modeKey(mode))
  $('#reason-current').textContent = toggle.checked ? `${current} · ${source}` : current
  $('#reason-settings').textContent = tAi(locale, toggle.checked ? 'settings' : 'experiment')
  $('.local').textContent = toggle.checked ? current : locales[locale].messages.onDevice
  $('#reason-title').textContent = `${tAi(locale, 'toggle.label')} · ${source}`
  $('#reason-disclosure').textContent = tAi(locale, 'disclosure.body')
  $('#reason-mode-note').textContent = tAi(locale, disclosureKey(mode))
  const analysisLimit = $('#analysis-limit')
  if (analysisLimit) analysisLimit.textContent = toggle.checked
    ? tAi(locale, 'localTopicLimit') : locales[locale].messages.analysisLimit
  const preview = $('#preview')
  if (preview) preview.textContent = tAi(locale, 'preview')
  const claimLabel = $('label[for="claim"]')
  if (claimLabel) {
    claimLabel.textContent = toggle.checked
      ? tAi(locale, 'claimOptional')
      : (locales[locale]?.messages?.claimLabel ?? locales.en.messages.claimLabel)
  }
}

function formatActiveMessage(entry, locale) {
  if (entry.status === 'pending') return tAi(locale, 'pending')
  const prefix = tAi(locale, 'readyPrefix', { source: tAi(locale, modeKey(mode)) })
  if (entry.status === 'ready') {
    const text = guidance(entry.input, entry.result, locale)
    return `${prefix} · ${text}`
  }
  return `${prefix} · ${formatFallback(entry.code, locale)}`
}

function removeNote() {
  $('#reason-note')?.remove()
}

function noteTarget(step) {
  if (step === 1) return $('#preview') ?? $('#answer')
  if (step === 2) return $('#notebook > .topic')
  if (step === 5) return $('#notebook > .scores')
  return null
}

function renderNote() {
  removeNote()
  if (!toggle.checked || !active) return
  const step = currentStep()
  if (step !== active.submitStep && step !== active.submitStep + 1) return
  const target = noteTarget(step)
  if (!target) return
  if (active.attemptEpoch !== attemptEpoch) return
  // Local reading failures have no valid observation signature or provider response.
  if (active.observedSignature !== null) {
    try {
      if (active.observedSignature !== signature(readObserved())) return
    } catch {
      return
    }
  }
  const locale = getLocale()
  const note = document.createElement('div')
  note.id = 'reason-note'
  note.className = 'note'
  note.dataset.state = active.status
  note.setAttribute('role', 'status')
  note.setAttribute('aria-live', 'polite')
  note.textContent = formatActiveMessage(active, locale)
  target.after(note)
}

function invalidate() {
  generation++
  active?.controller?.abort()
  active = null
  removeNote()
}

function resetAttempt() {
  attemptEpoch++
  invalidate()
}

function ask() {
  if (!toggle.checked) return
  const answer = $('#answer')
  if (!answer) return
  const text = answer.value.trim()
  if (!text) return
  const step = currentStep()
  if (step !== 1 && step !== 4) return
  let observed
  let input
  try {
    observed = readObserved()
    input = payload(text, observed)
  } catch {
    invalidate()
    active = {
      generation,
      attemptEpoch,
      submitStep: step,
      observedSignature: null,
      text,
      input: null,
      status: 'fallback',
      result: null,
      code: 'reading',
      controller: null
    }
    renderNote()
    return
  }
  const obsSig = signature(observed)
  if (active && active.status !== 'fallback' && active.attemptEpoch === attemptEpoch && active.submitStep === step &&
    active.observedSignature === obsSig && active.text === input.text) {
    renderNote()
    return
  }
  invalidate()
  const controller = new AbortController()
  const req = active = {
    generation,
    attemptEpoch,
    submitStep: step,
    observedSignature: obsSig,
    text: input.text,
    input,
    status: 'pending',
    result: null,
    code: null,
    controller
  }
  renderNote()
  requestFeedback(
    input,
    provider,
    code => console.warn('reason', code),
    undefined,
    { signal: controller.signal, locale: getLocale() }
  ).then(response => {
    if (response.aborted) return
    if (!toggle.checked || active !== req || req.generation !== generation ||
      req.attemptEpoch !== attemptEpoch) return
    let currentSig
    try {
      currentSig = signature(readObserved())
    } catch {
      return
    }
    if (currentSig !== req.observedSignature) return
    if (response.result) {
      req.status = 'ready'
      req.result = response.result
    } else {
      req.status = 'fallback'
      req.code = response.code
    }
    renderNote()
  })
}

function decorate() {
  if (!toggle.checked) {
    renderPanelText()
    removeNote()
    return
  }
  const answer = $('#answer')
  // The follow-up reading must be interpreted before any revision guidance.
  if (answer && currentStep() === 1 && !$('#preview')) {
    const preview = document.createElement('button')
    preview.id = 'preview'
    preview.type = 'button'
    preview.className = 'back'
    preview.textContent = tAi(getLocale(), 'preview')
    preview.onclick = ask
    answer.after(preview)
  }
  renderPanelText()
  renderNote()
}

// Observe frozen notebook re-renders without reading case ID, reveal, score or selected claim.
new MutationObserver(records => {
  if (records.some(record => [...record.addedNodes].some(node => node.classList?.contains('eyebrow')))) {
    decorate()
  }
}).observe(notebook, { childList: true })

// Re-localize AI status and validated templates when the user switches UI language — no re-fetch.
new MutationObserver(() => {
  renderPanelText()
  renderNote()
}).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })

// Invalidate on case switch, restart, supplemental measurement, replay exit, or answer edit.
$('#case')?.addEventListener('change', resetAttempt)
$('#reset')?.addEventListener('click', resetAttempt)
$('#signals')?.addEventListener('click', event => {
  if (event.target.closest('button:enabled')) invalidate()
}, true)
notebook.addEventListener('click', event => {
  const btn = event.target.closest('button:enabled')
  if (btn && !event.target.closest('form') && currentStep() === 5) resetAttempt()
}, true)
notebook.addEventListener('submit', () => {
  if (toggle.checked) ask()
}, true)
notebook.addEventListener('input', event => {
  if (event.target.id === 'answer') invalidate()
})
toggle.onchange = () => {
  invalidate()
  $('#preview')?.remove()
  decorate()
}

// A restored page must not silently resume sending answers.
window.addEventListener('pageshow', () => {
  toggle.checked = false
  toggle.onchange()
})

renderPanelText()
