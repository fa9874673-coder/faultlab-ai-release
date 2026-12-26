import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chooseLocale, locales, matchLocale, preferenceKey, saveLocale, translator } from '../app/i18n.js'
import { claims, coach, grade, measure, observe, reveals, signals, evidence } from '../app/circuit.js'

test('locale precedence, supported browser order, zh aliases and English default', () => {
  const saved = value => () => ({ getItem: key => {
    assert.equal(key, preferenceKey)
    return value
  } })
  for (const tag of ['zh', 'zh-CN', 'zh-Hant-TW', 'ZH-hk', 'zh_SG', 'zh-extra']) {
    assert.equal(matchLocale(tag), 'zh-CN')
  }
  assert.equal(chooseLocale({ getStorage: saved('en'), languages: ['zh-TW'] }), 'en')
  assert.equal(chooseLocale({ getStorage: saved('zh-CN'), languages: ['en-US'] }), 'zh-CN')
  assert.equal(chooseLocale({ getStorage: saved('fr'), languages: ['fr-FR', 'zh-HK'] }), 'zh-CN')
  assert.equal(chooseLocale({ languages: ['en-GB', 'zh-TW'] }), 'en')
  assert.equal(chooseLocale({ languages: ['fr-FR'] }), 'en')
  assert.equal(chooseLocale(), 'en')
})

test('storage saves manual choices and degrades when access, read or write throws', () => {
  const broken = () => { throw new Error('Storage denied') }
  for (const getStorage of [broken, () => ({ getItem: broken, setItem: broken })]) {
    assert.equal(chooseLocale({ getStorage, languages: ['zh-TW'] }), 'zh-CN')
    assert.doesNotThrow(() => saveLocale(getStorage, 'en'))
  }
  const entries = new Map()
  const getStorage = () => ({ getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) })
  saveLocale(getStorage, 'zh-CN')
  assert.equal(entries.get(preferenceKey), 'zh-CN')
  assert.equal(chooseLocale({ getStorage, languages: ['en'] }), 'zh-CN')
})

test('missing translations fall back to English and placeholders are substituted once', () => {
  const t = translator('zh-CN', { ...locales, 'zh-CN': { messages: { language: '语言' } } })
  assert.equal(t('language'), '语言')
  assert.equal(t('yourClaim', { claim: '{claim}' }), 'Your claim · {claim}')
  assert.equal(t('missing-key'), 'missing-key')
})

test('every language provides each translation key with matching placeholders', () => {
  const english = locales.en.messages
  for (const path of ['app/index.html', 'app/main.js', 'app/circuit.js']) {
    const source = readFileSync(path, 'utf8')
    const staticKeys = /\b(?:t|h|action|englishText)\('([\w.-]+)'[,)]|data-(?:text|aria|alt)="([\w.-]+)"/g
    for (const [, call, attribute] of source.matchAll(staticKeys)) {
      const key = call ?? attribute
      assert.ok(Object.hasOwn(english, key), `${path}: missing English key ${key}`)
    }
  }
  const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
  for (const [locale, { messages }] of Object.entries(locales)) {
    const missing = Object.keys(english).filter(key => !Object.hasOwn(messages, key) || !messages[key].trim())
    const extra = Object.keys(messages).filter(key => !Object.hasOwn(english, key))
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, locale)
    for (const key of Object.keys(english)) {
      assert.deepEqual(placeholders(messages[key]), placeholders(english[key]), `${locale}: ${key}`)
    }
  }
})

test('locale changes presentation while preserving readings, evidence groups and scores', () => {
  const en = translator('en')
  const zh = translator('zh-CN')
  const points = Object.keys(signals)
  const subsets = Array.from({ length: 2 ** points.length }, (_, mask) =>
    points.filter((_, bit) => mask & (1 << bit)))
  for (const fault of Object.keys(reveals)) {
    for (const point of points) {
      const english = observe(point, fault, en)
      const chinese = observe(point, fault, zh)
      assert.equal(chinese.id, english.id)
      assert.equal(chinese.value, english.value)
      assert.notEqual(chinese.text, english.text)
      assert.notEqual(chinese.meaning, english.meaning)
    }
    for (const initial of subsets) {
      for (const claim of Object.keys(claims)) {
        const english = coach(initial, claim, fault, en)
        const chinese = coach(initial, claim, fault, zh)
        assert.equal(chinese.score, english.score)
        for (const group of ['support', 'refute', 'missing']) {
          assert.equal(chinese[group].length, english[group].length)
          for (const line of chinese[group]) assert.match(line, /\p{Script=Han}/u)
        }
      }
      for (const next of points.filter(id => !initial.includes(id))) {
        const numericFacts = ({ before, after, score }) => [before, after, score]
        assert.deepEqual(numericFacts(measure(initial, next, fault, zh)), numericFacts(measure(initial, next, fault, en)))
        const { confirmed, gaps } = evidence([...initial, next].map(id => observe(id, fault)))
        const finding = confirmed ?? 'check.' + gaps[0]
        const { value } = observe(next, fault)
        const implication = value === undefined ? 'unspecified' : next + '.' + value
        for (const first of Object.keys(claims)) {
          const state = { fault, initial, first, next, revised: first, implication, finding }
          assert.deepEqual(grade(state, zh).scores, grade(state, en).scores)
        }
      }
    }
  }
})

test('Chinese PLC output status describes an output command, with the same reading values', () => {
  const zh = translator('zh-CN')
  const reading = fault => {
    const { value, text, meaning } = observe('output', fault, zh)
    return [value, text, meaning]
  }
  assert.deepEqual(reading('blocked'), [0, 'PLC 输出指令 — 未输出', 'PLC 未输出运行指令。'])
  assert.deepEqual(reading('open'), [1, 'PLC 输出指令 — 已输出', 'PLC 已输出运行指令。'])
})
