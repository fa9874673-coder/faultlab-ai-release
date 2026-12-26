import { signals, observe, claims, coach, grade, reveals, interpretations, findings, causes, shuffled } from './circuit.js'
import { chooseLocale, locales, saveLocale, translator } from './i18n.js'

// Start optional analysis only when there is text to analyze. Import and
// prediction failures must never strand either form in its submitting state.
let classifier
async function loadClassifier() {
  try {
    return { source: 'local', ...await import('./light.js') }
  } catch {
    try {
      return { source: 'fallback', ...await import('./keywords.js') }
    } catch {
      return { source: 'unavailable' }
    }
  }
}

async function topic(text) {
  classifier ??= loadClassifier()
  const { source, classify } = await classifier
  try {
    return { source, tag: classify?.(text) }
  } catch {
    return { source: 'unavailable' }
  }
}

const $ = selector => document.querySelector(selector)
const notebook = $('#notebook')
const language = $('#language')
const getStorage = () => window.localStorage
let locale = chooseLocale({
  getStorage, languages: [...(navigator.languages ?? []), navigator.language]
})
let t = translator(locale)
const steps = ['observe', 'hypothesize', 'feedback', 'measure', 'revise', 'replay']
const icons = {
  notes: 'M8 4H5v17h14V4h-3M9 2h6v4H9zM9 11h6M9 15h4',
  right: 'M3 12h17m-7-7 7 7-7 7',
  tick: 'M5 12l5 5L20 6'
}
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}"/></svg>`
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const h = (key, values) => escape(t(key, values))
const cases = Object.keys(reveals)
const points = Object.keys(signals)
const newAttempt = fault => ({ fault, step: 0, initial: [], submitting: false })
let state = newAttempt(cases[0])
const visible = () => state.next ? [...state.initial, state.next] : state.initial
const reading = id => observe(id, state.fault, t)
const claim = id => t('claim.' + id)
const quote = text => t('quoted', { text })
const findingText = id => findings.includes(id) ? claim(id) :
  t('findingGap', { signal: t('signal.' + id.slice('check.'.length)) })
const interpretationsForAttempt = () => interpretations(state.next, state.fault, t, state.interpretationOrder)

function monitor() {
  const open = state.step === 3 || (state.step === 0 && state.initial.length < 4)
  const checked = visible()
  $('#probes').innerHTML = points.map((id, index) =>
    `<span class="probe-number" data-probe="${id}" data-checked="${checked.includes(id)}">${index + 1}</span>`).join('')
  $('#signals').innerHTML = points.map((id, index) => {
    const seen = checked.includes(id)
    const status = seen ? reading(id).status : t('unread')
    return `<button data-point="${id}" ${seen || !open ? 'disabled' : ''} class="${seen ? 'seen' : ''}">
      <span class="probe-number" aria-hidden="true">${index + 1}</span>
      ${h('signal.' + id)}<span class="signal-status">${escape(status)}</span></button>`
  }).join('')
}

function action(key, disabled = false) {
  return `<button class="primary" ${disabled ? 'disabled' : ''}>${h(key)}${icon('right')}</button>`
}

function observePane() {
  const readings = state.initial.map(id => `<li>${escape(reading(id).text)}</li>`).join('')
  return `<h2>${h('inspect')}</h2>
    <p>${h('inspectHelp')}</p>
    <div class="caption">${h('observationLog')} <span>${h('observationCount', { count: state.initial.length, max: 4 })}</span></div>
    <div class="log" aria-live="polite">${readings ? `<ol>${readings}</ol>` :
      `<div class="empty">${icon('notes')}${h('emptyLog')}</div>`}</div>
    ${action('writeHypothesis', !readings)}`
}

// Keep the native picker and let its visible label wrap to the full answer.
function choice(id, entries) {
  const options = Object.entries(entries)
    .map(([id, value]) => `<option value="${id}">${escape(value)}</option>`).join('')
  return `<div class="choice">
    <select id="${id}" required><option value="">${h('chooseOne')}</option>${options}</select>
    <span aria-hidden="true">${h('chooseOne')}</span>
  </div>`
}

function updateChoiceLabel(select) {
  select.nextElementSibling.textContent = select.selectedOptions[0].text
}

notebook.addEventListener('input', ({ target }) => {
  if (target.matches('.choice select')) updateChoiceLabel(target)
})

function form(revising) {
  const selection = revising ? 'cause' : 'claim'
  return `<h2>${h(revising ? 'reviseHeading' : 'hypothesisHeading')}</h2>
    ${revising ? `<div class="note"><strong>${escape(reading(state.next).text)}</strong></div>
      <p>${h('earlier', { answer: quote(state.firstText) })}</p>` :
      `<p>${h('hypothesisHelp')}</p>`}
    <form>
      <label for="answer">${h(revising ? 'revisionLabel' : 'hypothesisLabel')}</label>
      <textarea required id="answer" rows="3" maxlength="500" placeholder="${h('answerPlaceholder')}" aria-describedby="analysis-limit"></textarea>
      ${revising ? `<label for="implication">${h('implicationLabel')}</label>
        ${choice('implication', interpretationsForAttempt())}
        <label for="finding">${h('findingLabel')}</label>
        ${choice('finding', Object.fromEntries(state.findingOrder.map(id => [id, findingText(id)])))}` : ''}
      <label for="${selection}">${h(revising ? 'causeLabel' : 'claimLabel')}</label>
      ${choice(selection, Object.fromEntries((revising ? causes : Object.keys(claims)).map(id => [id, claim(id)])))}
      ${action(revising ? 'reveal' : 'getFeedback', state.submitting)}
    </form>`
}

function tag(entry) {
  const prediction = state[entry + 'Tag']
  if (state[entry + 'Source'] === 'unavailable') return `<small class="topic">${h('noAnalysis')}</small>`
  if (prediction === 'other_unclear') return `<small class="topic">${h('noHint')}</small>`
  const source = t('source.' + state[entry + 'Source'])
  const topicFor = id => ({ button: 'start_signal_missing', stop: 'permit_not_satisfied', overload: 'permit_not_satisfied',
    command_without_pickup: 'output_or_contactor_open' }[id] ?? id)
  // A revision may describe the circuit finding while withholding the cause.
  const matches = prediction === topicFor(state[entry]) ||
    (entry === 'revised' && findings.includes(state.finding) && prediction === topicFor(state.finding))
  const text = matches
    ? h('textMatch', { source, topic: t('topic.' + prediction) })
    : h('topicDiffers', { source })
  return `<small class="topic">${text}</small>`
}

function feedback(result) {
  return [['supporting', result.support], ['refuting', result.refute], ['missing', result.missing]]
    .map(([id, lines]) => `<div class="group ${id}"><h3>${h('group.' + id)}</h3>${lines.length
      ? lines.map(line => `<p>${escape(line)}</p>`).join('') : `<p>${h('noneObserved')}</p>`}</div>`).join('')
}

function feedbackPane() {
  return `<h2>${h('coachHeading')}</h2><p>${h('yourClaim', { claim: claim(state.first) })}</p>${tag('first')}
    ${feedback(coach(state.initial, state.first, state.fault, t))}${action('chooseNext')}`
}

function measurePane() {
  return `<h2>${h('measureHeading')}</h2><p>${h('measureHelp')}</p>
    <div class="note">${h('yourClaim', { claim: claim(state.first) })}</div>
    <button class="back">${h('reviewCoach')}</button>`
}

function replayPane() {
  const { scores, hypothesis, revision, measurement, grounded, confirmed, gaps, supported } = grade(state, t)
  const names = ['hypothesis', 'discrimination', 'interpretation', 'revision']
  const caseKey = 'case.' + state.fault
  const total = scores.reduce((sum, score) => sum + (score ?? 0), 0)
  const available = scores.filter(score => score !== null).length
  const checked = visible()
  const readings = checked.filter(id => reading(id).value !== undefined).length
  return `<div class="eyebrow">${h('scenarioReveal')}</div>
    <h2>${h(caseKey + '.title')}</h2><p>${h(caseKey + '.chain')}</p>
    <div class="note evidence-limit"><strong>${h('yourEvidence')}</strong>
      <p>${confirmed ? h('confirmed', { finding: claim(confirmed) }) : h('incomplete')}</p>
      <p>${h('causeLimit')}</p></div>
    <p class="attempt-summary">${h('attemptSummary', { total, available, checked: checked.length, readings })}</p>
    <div class="scores">${scores.map((score, i) =>
      `<div><b>${h(score === null ? 'score.na' : 'score.value', { score })}</b>${h('score.' + names[i])}</div>`).join('')}</div>
    <details id="score-guide"><summary>${h('scoreGuide')}</summary>
      ${names.map(id => `<p><strong>${h('score.' + id)}</strong> · ${h('scoreHelp.' + id)}</p>`).join('')}</details>
    <h3>${h('evidenceChain')}</h3>
    <ol class="history" role="list">
      <li><h4>${h('step.observe')}</h4><ul class="recorded-readings">
        ${state.initial.map(id => `<li>${escape(reading(id).text)}</li>`).join('')}</ul></li>
      <li><h4>${h('hypothesisLabel')}</h4><p class="recorded-answer">${escape(quote(state.firstText))}</p>
        <p>${escape(claim(state.first))}</p>${tag('first')}</li>
      <li><h4>${h('followUpMeasurement')}</h4><strong>${escape(measurement.reading.text)}</strong>
        <p>${escape(measurement.explanation)}
        ${measurement.score === null && measurement.reading.value !== undefined ? h('noFurtherSeparation') : ''}</p>
        <p>${h('patternCount', measurement)}</p></li>
      <li><h4>${h('revisedConclusion')}</h4><p class="recorded-answer">${escape(quote(state.revisedText))}</p>
        <p>${h('yourInterpretation', { interpretation: interpretationsForAttempt()[state.implication] })}</p>
        <p>${h(grounded ? 'correctInterpretation' : 'recheckInterpretation', { meaning: measurement.reading.meaning })}</p>
        <p>${h('yourFinding', { finding: findingText(state.finding) })}</p>
        <p>${supported ? h('supportedFinding') : confirmed ? h('recheckFinding', { finding: claim(confirmed) }) :
          h('recheckGap', { signal: t('signal.' + gaps[0]) })}</p>
        <p>${h('yourCause', { cause: claim(state.revised) })}</p>${tag('revised')}</li>
    </ol>
    <details id="first-feedback"><summary>${h('firstFeedback')}</summary><div class="replay-evidence">${feedback(hypothesis)}</div></details>
    <details id="revision-feedback" open><summary>${h('revisionFeedback')}</summary><div class="replay-evidence">${feedback(revision)}</div></details>
    <div class="replay-actions">${action('nextCase')}<button class="back">${h('retryCase')}</button></div>`
}

const panes = [observePane, () => form(false), feedbackPane, measurePane, () => form(true), replayPane]

function render(focus = true) {
  $('#case').value = state.fault
  $('#analysis-limit').hidden = state.step === 0
  const workspace = notebook.parentElement
  const replaying = state.step === 5
  workspace.classList.toggle('replay', replaying)
  if (replaying && workspace.firstElementChild !== notebook) workspace.prepend(notebook)
  if (!replaying && workspace.lastElementChild !== notebook) workspace.append(notebook)
  $('#steps').innerHTML = steps.map((step, i) => `<li ${i === state.step ? 'aria-current="step"' : ''}
    class="${i < state.step ? 'done' : ''}"><span class="step-marker" aria-hidden="true">${i < state.step ? icon('tick') : i + 1}</span><span class="step-label">${h('step.' + step)}</span></li>`).join('')
  monitor()
  const number = String(state.step + 1).padStart(2, '0')
  notebook.innerHTML = `<div class="eyebrow">${h('stepNumber', { number, step: t('step.' + steps[state.step]) })}</div>` + panes[state.step]()
  if (focus) {
    const target = state.step === 3 ? $('#signals button:enabled') : notebook
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: target.offsetHeight > window.innerHeight ? 'start' : 'nearest' })
  }
}

function renderLocale() {
  t = translator(locale)
  document.documentElement.lang = locale
  language.value = locale
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = t(el.dataset.text)
  for (const el of document.querySelectorAll('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria))
  for (const el of document.querySelectorAll('[data-alt]')) el.alt = t(el.dataset.alt)
  $('#case').innerHTML = cases.map((id, i) =>
    `<option value="${id}">${h('caseNumber', { number: String(i + 1).padStart(2, '0') })}</option>`).join('')
  render(false)
}

function reset(fault) {
  state = newAttempt(fault)
  render(false)
  window.scrollTo(0, 0)
}

language.innerHTML = Object.entries(locales).map(([id, resource]) =>
  `<option value="${id}" lang="${id}">${escape(resource.language)}</option>`).join('')
language.onchange = () => {
  const answer = $('#answer')
  const draft = answer && {
    text: answer.value, start: answer.selectionStart, end: answer.selectionEnd,
    direction: answer.selectionDirection,
    choices: [...notebook.querySelectorAll('select')].map(select => [select.id, select.value])
  }
  const details = [...notebook.querySelectorAll('details')].map(el => [el.id, el.open])
  locale = language.value
  saveLocale(getStorage, locale)
  renderLocale()
  if (draft) {
    $('#answer').value = draft.text
    $('#answer').setSelectionRange(draft.start, draft.end, draft.direction)
    for (const [id, value] of draft.choices) {
      const select = document.getElementById(id)
      select.value = value
      updateChoiceLabel(select)
    }
  }
  for (const [id, open] of details) document.getElementById(id).open = open
}

$('#reset').onclick = () => reset(state.fault)
$('#case').onchange = event => reset(event.target.value)
$('#signals').onclick = event => {
  const button = event.target.closest('button:enabled')
  if (!button) return
  const id = button.dataset.point
  if (state.step === 0) {
    state.initial.push(id)
    render(false)
    const next = $('#signals button:enabled') ?? $('.primary')
    next.focus({ preventScroll: true })
  } else if (state.step === 3) {
    state.next = id
    state.interpretationOrder = Object.keys(interpretations(id, state.fault, t))
    state.findingOrder = shuffled([...findings, ...points.filter(p => p !== 'motor').map(p => 'check.' + p)])
    state.step = 4
    render()
  }
}
notebook.onclick = event => {
  if (event.target.closest('form') || !event.target.closest('button:enabled')) return
  if (state.step === 5) {
    const next = cases[(cases.indexOf(state.fault) + 1) % cases.length]
    return reset(event.target.closest('.back') ? state.fault : next)
  }
  state.step += state.step === 3 ? -1 : 1
  render()
}
notebook.onsubmit = async event => {
  event.preventDefault()
  if (state.submitting) return
  const answer = $('#answer')
  const text = answer.value.trim()
  if (!text) {
    answer.value = ''
    answer.reportValidity()
    return
  }
  const current = state
  const entry = state.step === 1 ? 'first' : 'revised'
  state[entry] = $(entry === 'first' ? '#claim' : '#cause').value
  state[entry + 'Text'] = text
  if (entry === 'revised') {
    state.implication = $('#implication').value
    state.finding = $('#finding').value
  }
  state.submitting = true
  $('.primary').disabled = true
  const { source, tag } = await topic(text)
  if (current !== state) return
  state[entry + 'Source'] = source
  state[entry + 'Tag'] = tag
  state.submitting = false
  state.step++
  render()
}
renderLocale()
