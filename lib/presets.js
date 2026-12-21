/** Lazy reader for bundled preset question banks: one index file plus one JSON file per bank. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { OpError, str } from './util.js'

export const PRESET_SOURCE = 'xiaolincoding'

export const normalizeQuestionText = text => String(text ?? '')
  .normalize('NFKC')
  .toLowerCase()
  .replace(/^\s*(?:\d+[.、)]\s*|第[一二三四五六七八九十百\d]+[题问答]\s*)/, '')
  .replace(/[\s\p{P}\p{S}]+/gu, '')

function bigrams(text) {
  const value = normalizeQuestionText(text)
  const set = new Set()
  if (value.length <= 2) {
    if (value.length > 0) set.add(value)
    return set
  }
  for (let i = 0; i < value.length - 1; i++) set.add(value.slice(i, i + 2))
  return set
}

function overlapScore(a, b) {
  if (a.size === 0 || b.size === 0) return 0
  let overlap = 0
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  for (const token of small) if (large.has(token)) overlap++
  return overlap / small.size
}

/**
 * @param {string} dir - path to presets/xiaolincoding.
 */
export function createPresetStore(dir) {
  const bankCache = new Map()
  let indexCache = null
  let stemsCache = null
  const stats = { indexReads: 0, bankReads: 0 }
  const fileOf = name => path.join(dir, name)

  async function loadIndex() {
    if (indexCache !== null) return indexCache
    try {
      indexCache = JSON.parse(await fs.readFile(fileOf('index.json'), 'utf8'))
      stats.indexReads++
      return indexCache
    } catch (error) {
      throw new OpError('preset-unavailable', `读取预置题库索引失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  function validateBankId(value) {
    const id = str(value, 60)
    if (!/^[a-z0-9_]+$/.test(id)) throw new OpError('invalid-bank', `无效的预置题库：${String(value)}`)
    return id
  }

  async function loadBank(bankId) {
    const id = validateBankId(bankId)
    if (bankCache.has(id)) return await bankCache.get(id)
    const index = await loadIndex()
    const meta = index.banks.find(bank => bank.id === id)
    if (!meta) throw new OpError('not-found', `找不到预置题库：${id}`)
    const pending = (async () => {
      try {
        const data = JSON.parse(await fs.readFile(fileOf(meta.file || `${id}.json`), 'utf8'))
        stats.bankReads++
        return { ...meta, ...data, keywords: meta.keywords ?? data.keywords ?? [] }
      } catch (error) {
        throw new OpError('preset-unavailable', `读取预置题库 ${id} 失败：${error instanceof Error ? error.message : String(error)}`)
      }
    })()
    bankCache.set(id, pending)
    try {
      return await pending
    } catch (error) {
      bankCache.delete(id)
      throw error
    }
  }

  /** Load every question (with answers) once, only when search or matching needs the whole corpus. */
  async function loadStems() {
    if (stemsCache !== null) return stemsCache
    const index = await loadIndex()
    const list = []
    const byKey = new Map()
    const byNorm = new Map()
    for (const meta of index.banks) {
      const bank = await loadBank(meta.id)
      for (const section of bank.sections ?? []) {
        const sectionTitle = section.title === '全部' ? bank.title : section.title
        for (const question of section.questions ?? []) {
          const item = {
            bankId: bank.id,
            bankTitle: bank.title,
            group: bank.group,
            questionId: question.id,
            question: question.question,
            section: sectionTitle,
            answer: question.answer ?? '',
          }
          item.bigrams = bigrams(question.question)
          list.push(item)
          byKey.set(`${bank.id}:${question.id}`, item)
          const norm = normalizeQuestionText(question.question)
          if (!byNorm.has(norm)) byNorm.set(norm, item)
        }
      }
    }
    stemsCache = { list, byKey, byNorm }
    return stemsCache
  }

  /** Exact match (normalized) plus conservative fuzzy candidates; exact is never returned as a suggestion. */
  async function matchQuestion(text, limit = 3, threshold = 0.55) {
    const stems = await loadStems()
    const norm = normalizeQuestionText(text)
    if (norm === '') return { exact: null, suggestions: [] }
    const exact = stems.byNorm.get(norm) ?? null
    const own = bigrams(text)
    const scored = []
    for (const item of stems.list) {
      if (exact !== null && item.bankId === exact.bankId && item.questionId === exact.questionId) continue
      const score = overlapScore(own, item.bigrams)
      if (score >= threshold) scored.push({ item, score })
    }
    scored.sort((a, b) => b.score - a.score)
    return {
      exact,
      suggestions: scored.slice(0, limit).map(({ item, score }) => ({
        bankId: item.bankId,
        bankTitle: item.bankTitle,
        group: item.group,
        questionId: item.questionId,
        question: item.question,
        section: item.section,
        score: Math.round(score * 100) / 100,
      })),
    }
  }

  return { dir, loadIndex, loadBank, loadStems, matchQuestion, getStats: () => ({ ...stats, banksCached: bankCache.size }) }
}
