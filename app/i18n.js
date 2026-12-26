import * as english from './locale-en.js'
import * as chinese from './locale-zh-CN.js'

export const defaultLocale = 'en'
export const locales = { en: english, 'zh-CN': chinese }
export const preferenceKey = 'faultlab.locale'

export function matchLocale(language) {
  const tag = String(language ?? '').trim().toLowerCase()
  if (tag.startsWith('zh')) return 'zh-CN'
  const supported = Object.keys(locales)
  return supported.find(locale => locale.toLowerCase() === tag) ??
    supported.find(locale => locale.toLowerCase() === tag.split('-')[0])
}

export function chooseLocale({ getStorage, languages = [] } = {}) {
  try {
    const saved = matchLocale(getStorage?.()?.getItem(preferenceKey))
    if (saved) return saved
  } catch {
    // Storage may be unavailable, including when opening the offline file.
  }
  return languages.map(matchLocale).find(Boolean) ?? defaultLocale
}

export function saveLocale(getStorage, locale) {
  try {
    getStorage()?.setItem(preferenceKey, locale)
  } catch {
    // The selected locale still applies for this page.
  }
}

export function translator(locale, dictionaries = locales) {
  const fallback = dictionaries[defaultLocale].messages
  const messages = dictionaries[locale]?.messages ?? fallback
  return (key, values = {}) => {
    const message = Object.hasOwn(messages, key) ? messages[key]
      : Object.hasOwn(fallback, key) ? fallback[key] : key
    return message.replace(/\{(\w+)\}/g, (placeholder, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : placeholder)
  }
}

export const englishText = translator(defaultLocale)
