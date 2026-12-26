import { points, questions } from './protocol.js'

export const aiLocales = {
  en: {
    'mode.mock': 'Local mock · demo only',
    'mode.proxy': 'Cloudflare Workers AI · Gemma 4',
    'mode.offline': 'Offline · not connected',
    'standard': 'Standard mode · On device',
    'experiment': 'Experimental AI coach',
    'settings': 'AI settings',
    'toggle.label': 'Enable experimental AI',
    'disclosure.body': 'AI may misunderstand English or Chinese answers or fail to respond. The rule coach always recommends the next measurement. AI cannot change readings, diagnosis or scores.',
    'disclosure.mock': 'This demo stays on device and returns a fixed question without calling a model.',
    'disclosure.proxy': 'When enabled, asking AI or submitting an answer sends your text, the public symptom and observed readings to Cloudflare. Avoid personal information.',
    'disclosure.offline': 'Offline mode: AI service is not connected; rule coach stays active.',
    'preview': 'Ask AI about my reasoning',
    'claimOptional': 'Claim · optional for AI, required for scoring',
    'localTopicLimit': 'On-device topic matching supports English only. Mixed-language answers may get an inaccurate topic hint. Scoring uses your selections and observations.',
    'pending': 'Analyzing your reasoning in the background… You can keep going.',
    'readyPrefix': '{source}',
    'fallback': 'AI unavailable ({reason}). Showing rule coach feedback.',
    'err.offline': 'offline build — AI service not connected',
    'err.timeout': 'timed out',
    'err.limit': 'free-tier quota or rate limit reached',
    'err.format': 'invalid response format',
    'err.schema': 'unexpected response fields',
    'err.reading': 'invalid reading value',
    'err.extraction': 'invalid extraction field',
    'err.taxonomy': 'unknown misconception label',
    'err.unsafe-question': 'blocked unsafe follow-up text',
    'err.citation': 'blocked unverified citation',
    'err.check': 'blocked repeated or invalid check suggestion',
    'err.certainty': 'blocked inconsistent certainty label',
    'err.overclaim': 'blocked unsupported claim affirmation',
    'err.unavailable': 'service unavailable',
    ...Object.fromEntries(Object.entries(questions).map(([k, v]) => ['q.' + k, v])),
    'q.ignores_refuting_evidence': 'Which reading you have already observed is hardest to reconcile with your explanation?'
  },
  'zh-CN': {
    'mode.mock': '本地模拟 · 仅演示',
    'mode.proxy': 'Cloudflare Workers AI · Gemma 4',
    'mode.offline': '离线 · 未连接',
    'standard': '标准模式 · 本机运行',
    'experiment': 'AI 实验模式',
    'settings': 'AI 设置',
    'toggle.label': '开启 AI 实验模式',
    'disclosure.body': 'AI 可能误解中英文作答，也可能无法响应。下一步测点始终由规则教练推荐。AI 不影响读数、诊断或评分。',
    'disclosure.mock': '本地模拟仅返回固定追问，不调用模型，作答留在本机。',
    'disclosure.proxy': '开启后，点击 AI 分析或提交作答时，会将作答文本、公开现象和已观察读数发送给 Cloudflare。请勿输入个人信息。',
    'disclosure.offline': '当前为离线版本，未连接 AI 服务，将继续使用规则教练。',
    'preview': '请 AI 分析我的推理',
    'claimOptional': '判断 · AI 分析可选，计分必填',
    'localTopicLimit': '设备上的本地主题匹配仅支持英文。混合语言作答的主题提示可能不准确。评分依据你的选项和观察记录。',
    'pending': '正在后台分析你的推理……无需等待，可继续操作。',
    'readyPrefix': '{source}',
    'fallback': 'AI 暂不可用（{reason}）。已保留规则教练反馈。',
    'err.offline': '离线版本未连接 AI 服务',
    'err.timeout': '分析超时',
    'err.limit': '已达免费额度或频次上限',
    'err.format': '响应格式无效',
    'err.schema': '响应字段异常',
    'err.reading': '读数值异常',
    'err.extraction': '抽取字段无效',
    'err.taxonomy': '未知误区标签',
    'err.unsafe-question': '已拦截不安全追问',
    'err.citation': '已拦截未核实引用',
    'err.check': '已拦截重复或无效检查建议',
    'err.certainty': '已拦截前后矛盾的确信度',
    'err.overclaim': '已拦截超出证据的肯定结论',
    'err.unavailable': '服务不可用',
    'q.overclaim_insufficient_evidence': '不指认具体损坏部件时，现有读数能证实什么？',
    'q.reversed_or_wrong_causal_direction': '要让你的解释成立，哪一件事必须先发生？',
    'q.cites_unobserved_signal': '你提到的内容中，哪些能在观察记录里真正找到？',
    'q.ignores_refuting_evidence': '哪一条已观察读数最难与你的解释相容？',
    'q.non_discriminating_measurement': '你建议的检查在两种备选解释下会有不同结果吗？',
    'q.concept_confusion': '这个测点测量的是什么？它与被控制的部件有什么区别？',
    'q.none_correct_reasoning': '哪一项新的观察结果可能会改变你目前的判断？',
    'q.uncertain_appropriate': '还需检查哪项证据，才能在暂不作出具体归因的同时缩小范围？'
  }
}

export function normalizeLocale(tag) {
  const value = String(tag ?? '').trim().toLowerCase()
  if (value.startsWith('zh')) return 'zh-CN'
  return Object.hasOwn(aiLocales, tag) ? tag : 'en'
}

export function tAi(locale, key, values = {}) {
  const lang = normalizeLocale(locale)
  const dict = aiLocales[lang] ?? aiLocales.en
  const text = Object.hasOwn(dict, key) ? dict[key]
    : Object.hasOwn(aiLocales.en, key) ? aiLocales.en[key] : key
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : match)
}

export function modeKey(mode) {
  if (mode === 'Local mock') return 'mode.mock'
  if (mode === 'Offline') return 'mode.offline'
  return 'mode.proxy'
}

export function disclosureKey(mode) {
  if (mode === 'Local mock') return 'disclosure.mock'
  if (mode === 'Offline') return 'disclosure.offline'
  return 'disclosure.proxy'
}

// Reverse-map a visible localized reading status (from #signals button.seen) back to
// the canonical English enum in protocol.js without ever reading state.fault or reveals.
export function canonicalizeStatus(id, displayed, locales) {
  if (!Object.hasOwn(points, id)) throw new Error('reading')
  const text = String(displayed ?? '').trim()
  if (points[id].includes(text)) return text
  for (const resource of Object.values(locales)) {
    const messages = resource?.messages ?? {}
    if (text === messages['status.unspecified']) return 'Unspecified'
    for (const bit of [0, 1]) {
      if (text === messages[`status.${id}.${bit}`]) return points[id][bit]
    }
  }
  throw new Error('reading')
}
