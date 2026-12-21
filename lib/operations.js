/** The single implementation of every interview-workbench operation; RPC, tools, and commands call these. */
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractText, isAudioFile, isDocumentFile } from './extract.js'
import { DOCS, KIND_DIRS, checkId, createStore } from './store.js'
import { createTranscriber } from './transcribe.js'
import { createUploadManager } from './uploads.js'
import { OpError, ensureDir, expandHome, int, newId, nowIso, readJson, sha256File, str, strList, writeJson } from './util.js'

const MAX_MOCK_RECORDS = 3
const MAX_KEY_POINTS = 8
const MAX_DOC_LIMIT = 60_000
const DEFAULT_DOC_LIMIT = 6_000
const MAX_SEARCH_DOC_CHARS = 2_000_000
const MOCK_STYLES = new Set(['standard', 'strict', 'stress'])
const WEAKNESS_STATUSES = new Set(['open', 'practicing', 'mastered'])
const SEVERITIES = new Set(['high', 'medium', 'low'])
const QUESTION_MASTERY = new Set(['weak', 'ok', 'strong'])
const PREP_STATUSES = new Set(['planned', 'preparing', 'ready', 'done'])
const DOC_UPLOAD_MAX_BYTES = 30 * 1024 * 1024
const DOC_UPLOAD_EXTENSIONS = new Set(['.pdf', '.docx', '.doc', '.rtf', '.md', '.markdown', '.txt', '.text'])
const PRESET_SOURCE = 'xiaolincoding'
const PRESET_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'presets', PRESET_SOURCE)

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * @param {{config?: object, getSpeech: () => any}} deps - plugin config and a lazy speechToText lookup.
 */
export function createOperations({ config = {}, getSpeech }) {
  const root = expandHome(config.dataDir ?? '~/Documents/dsh-interview-workbench')
  const store = createStore(root)
  const transcriber = createTranscriber({ library: store, getSpeech, config })
  const uploads = createUploadManager({
    dir: path.join(root, '.uploads'),
    maxDocBytes: DOC_UPLOAD_MAX_BYTES,
    maxAudioBytes: int(config.maxUploadMb, 500, 1, 4096) * 1024 * 1024,
  })
  void uploads.ensureReady().catch(() => {})
  let rpc = { state: 'pending', error: null }
  let media = { state: 'pending', error: null }
  let insightChain = Promise.resolve()
  let settingsChain = Promise.resolve()
  const SETTINGS_FILE = 'settings.json'

  const baseName = file => path.basename(file, path.extname(file))

  /** Serialize updates to the insight files so read-modify-write cycles cannot lose entries. */
  function withInsights(task) {
    const next = insightChain.then(task, task)
    insightChain = next.catch(() => {})
    return next
  }

  async function readInsights(name) {
    const value = await readJson(path.join(root, 'insights', `${name}.json`))
    return value && Array.isArray(value.items) ? value : { version: 1, items: [] }
  }

  async function writeInsights(name, value) {
    await ensureDir(path.join(root, 'insights'))
    await writeJson(path.join(root, 'insights', `${name}.json`), value)
  }

  async function appendPracticeLog(entry) {
    await ensureDir(path.join(root, 'insights'))
    await fs.appendFile(path.join(root, 'insights', 'practice-log.jsonl'), `${JSON.stringify(entry)}\n`)
  }

  function normalizeProfile(value) {
    if (!isPlainObject(value)) return null
    const profile = {
      name: str(value.name, 80),
      title: str(value.title, 100),
      years: str(value.years, 40),
      stack: strList(value.stack, 40),
      highlights: strList(value.highlights, 20),
      projects: [],
    }
    if (Array.isArray(value.projects)) {
      for (const raw of value.projects.slice(0, 20)) {
        if (!isPlainObject(raw)) continue
        const name = str(raw.name, 100)
        if (name === '') continue
        profile.projects.push({ name, role: str(raw.role, 80), summary: str(raw.summary, 400) })
      }
    }
    return profile
  }

  function normalizeJdSummary(value) {
    if (!isPlainObject(value)) return null
    return {
      keywords: strList(value.keywords, 40),
      level: str(value.level, 40),
      focus: strList(value.focus, 20),
      rounds: strList(value.rounds, 12),
    }
  }

  function normalizeScores(value) {
    const scores = isPlainObject(value) ? value : {}
    const pick = key => {
      const n = Number(scores[key])
      return Number.isFinite(n) ? Math.round(Math.min(10, Math.max(0, n)) * 10) / 10 : null
    }
    const result = { intro: pick('intro'), tech: pick('tech'), project: pick('project'), design: pick('design'), total: pick('total') }
    const parts = [result.intro, result.tech, result.project, result.design].filter(v => v !== null)
    if (result.total === null && parts.length > 0) {
      result.total = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 10) / 10
    }
    return result
  }

  function normalizePlanItems(value, previous = []) {
    if (!Array.isArray(value)) throw new OpError('invalid-plan', '计划条目必须是数组')
    const prevById = new Map(previous.map(item => [item.id, item]))
    const items = []
    for (const [index, raw] of value.slice(0, 120).entries()) {
      if (!isPlainObject(raw)) continue
      const title = str(raw.title, 160)
      if (title === '') continue
      const old = typeof raw.id === 'string' ? prevById.get(raw.id) : undefined
      const id = old ? old.id : `pl-${randomBytes(4).toString('hex')}`
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date ?? '')) ? String(raw.date) : ''
      const done = typeof raw.done === 'boolean' ? raw.done : (old?.done === true)
      const doneAt = typeof raw.done === 'boolean'
        ? (raw.done ? (old?.done ? old.doneAt : nowIso()) : null)
        : (old?.doneAt ?? null)
      items.push({
        id,
        day: int(raw.day, date === '' ? 0 : Number(date.slice(8, 10)), 0, 365),
        date,
        title,
        type: str(raw.type, 24) || 'review',
        topics: strList(raw.topics, 20),
        weaknessIds: strList(raw.weaknessIds, 20),
        minutes: int(raw.minutes, 30, 0, 480),
        done,
        doneAt,
        order: index,
      })
    }
    return items
  }

  function planStats(item) {
    const items = Array.isArray(item.plan?.items) ? item.plan.items : []
    const done = items.filter(entry => entry.done === true).length
    return { total: items.length, done, percent: items.length === 0 ? 0 : Math.round((done / items.length) * 100) }
  }

  function brief(item) {
    const base = {
      id: item.id,
      kind: item.kind,
      title: item.title,
      company: item.company,
      role: item.role,
      tags: item.tags ?? [],
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      source: item.source === null || item.source === undefined
        ? null
        : { filename: item.source.filename, path: item.source.path, bytes: item.source.bytes },
      extraction: item.extraction,
      docs: item.docs ?? {},
      stats: item.stats ?? null,
    }
    if (item.kind === 'resume') {
      base.isDefault = item.isDefault === true
      base.profile = item.profile ?? null
    } else if (item.kind === 'jd') {
      base.summary = item.summary ?? null
    } else if (item.kind === 'interview') {
      base.inputType = item.inputType
      base.round = item.round ?? ''
      base.interviewDate = item.interviewDate ?? ''
      base.analyzedAt = item.analyzedAt ?? null
      base.debriefedAt = item.debriefedAt ?? null
      base.jobActive = transcriber.list().some(job => job.itemId === item.id && job.active)
    } else if (item.kind === 'mock') {
      base.style = item.style
      base.resumeId = item.resumeId ?? ''
      base.jdId = item.jdId ?? ''
      base.prepId = item.prepId ?? ''
      base.scores = item.scores ?? null
      base.techScope = item.techScope ?? []
      base.summary = item.summary ?? ''
      base.startedAt = item.startedAt ?? null
      base.finishedAt = item.finishedAt ?? null
    } else if (item.kind === 'prep') {
      base.round = item.round ?? ''
      base.interviewAt = item.interviewAt ?? ''
      base.focus = item.focus ?? ''
      base.jdId = item.jdId ?? ''
      base.resumeId = item.resumeId ?? ''
      base.planGeneratedAt = item.plan?.generatedAt ?? null
      base.planStats = planStats(item)
    }
    return base
  }

  async function statFile(file) {
    const info = await fs.stat(file).catch(() => null)
    if (!info) throw new OpError('file-not-found', `文件不存在：${file}`)
    if (!info.isFile()) throw new OpError('not-a-file', `不是普通文件：${file}`)
    return info
  }

  async function copySource(item, file) {
    try {
      const sourceDir = path.join(store.dirOf(item), 'source')
      await ensureDir(sourceDir)
      await fs.copyFile(file, path.join(sourceDir, path.basename(file)))
    } catch {
      // The original stays referenced by path when the copy is not permitted.
    }
  }

  async function extractInto(item, file) {
    const result = await extractText(file, { pythonPath: config.pythonPath })
    const header = `# ${item.title}\n\n> 来源：${item.source.filename}（${result.method}）${item.company ? ` · ${item.company}` : ''}${item.role ? ` · ${item.role}` : ''}\n\n`
    const body = result.text.trim() === '' ? `（未能提取到文本：${result.note}）\n` : `${result.text}\n`
    await store.writeDoc(item, 'text', header + body)
    item.extraction = { status: result.status, method: result.method, chars: result.text.length, note: result.note }
    if (result.status !== 'ok') item.status = 'needs-text'
    await store.save(item)
    return result
  }

  // ---- overview & reading ----

  async function overview() {
    const [resumes, jds, interviews, mocks, preps] = await Promise.all([
      store.all('resume'), store.all('jd'), store.all('interview'), store.all('mock'), store.all('prep'),
    ])
    const insights = await Promise.all([readInsights('weaknesses'), readInsights('questions'), readInsights('presets')])
    const weaknesses = insights[0].items
    const completedMocks = mocks.filter(item => item.status === 'completed')
      .sort((a, b) => String(b.finishedAt ?? b.updatedAt).localeCompare(String(a.finishedAt ?? a.updatedAt)))
      .slice(0, MAX_MOCK_RECORDS)
    const openPreps = preps.filter(item => item.status !== 'done')
      .sort((a, b) => String(a.interviewAt || '9999').localeCompare(String(b.interviewAt || '9999')))
    return {
      counts: {
        resume: resumes.length,
        jd: jds.length,
        interview: interviews.length,
        mock: completedMocks.length,
        prep: preps.length,
        weakness: weaknesses.length,
        openWeakness: weaknesses.filter(item => item.status !== 'mastered').length,
        masteredWeakness: weaknesses.filter(item => item.status === 'mastered').length,
        question: insights[1].items.length,
        presetBanks: insights[2].items.length,
        presetQuestions: insights[1].items.filter(item => item.preset !== undefined).length,
      },
      defaultResume: resumes.find(item => item.isDefault) ? brief(resumes.find(item => item.isDefault)) : null,
      activePreps: openPreps.slice(0, 6).map(brief),
      recentMocks: completedMocks.map(brief),
      recentInterviews: interviews.slice(0, 6).map(brief),
      topWeaknesses: weaknesses.filter(item => item.status !== 'mastered')
        .sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || b.practiceCount - a.practiceCount)
        .slice(0, 6),
      retention: { maxMocks: MAX_MOCK_RECORDS },
      rpc,
      media,
      draftMocks: mocks.filter(item => item.status === 'draft').length,
    }
  }

  function severityRank(value) {
    return value === 'high' ? 3 : value === 'medium' ? 2 : 1
  }

  async function list(input = {}) {
    const kind = str(input.kind, 20)
    if (kind !== '' && !KIND_DIRS[kind]) throw new OpError('invalid-kind', `未知条目类型：${kind}`)
    const status = str(input.status, 30)
    const company = str(input.company, 100).toLowerCase()
    const query = str(input.query, 100).toLowerCase()
    let items = await store.all(kind === '' ? undefined : kind)
    items = items.filter(item => {
      if (status !== '' && item.status !== status) return false
      if (company !== '' && !String(item.company ?? '').toLowerCase().includes(company)) return false
      if (query !== '') {
        const hay = `${item.title} ${item.company} ${item.role} ${(item.tags ?? []).join(' ')}`.toLowerCase()
        if (!hay.includes(query)) return false
      }
      return true
    })
    return { items: items.map(brief), total: items.length }
  }

  function defaultDoc(item) {
    return Object.keys(DOCS[item.kind] ?? {}).find(key => item.docs?.[key] !== undefined) ?? null
  }

  async function get(input = {}) {
    const id = str(input.id, 80)
    if (id === '') throw new OpError('missing-argument', 'get 需要 id')
    const item = await store.require(id)
    const docs = Object.keys(item.docs ?? {})
    const wanted = str(input.doc, 40)
    const doc = wanted === '' ? defaultDoc(item) : wanted
    if (doc === null) {
      return { item: brief(item), doc: null, docs, total: 0, offset: 0, text: '', note: '该条目还没有文档' }
    }
    if (!DOCS[item.kind][doc]) throw new OpError('invalid-doc', `${item.kind} 不支持文档 ${doc}`)
    const text = await store.readDoc(item, doc)
    if (text === null) throw new OpError('doc-not-found', `条目 ${id} 没有文档 ${doc}`)
    const offset = int(input.offset, 0, 0, text.length)
    const limit = int(input.limit, DEFAULT_DOC_LIMIT, 200, MAX_DOC_LIMIT)
    return {
      item: brief(item),
      doc,
      docs,
      total: text.length,
      offset,
      limit,
      truncated: offset + limit < text.length,
      text: text.slice(offset, offset + limit),
    }
  }

  function excerptOf(text, terms) {
    const lower = text.toLowerCase()
    const positions = terms.map(term => lower.indexOf(term)).filter(pos => pos >= 0)
    const pos = positions.length > 0 ? Math.min(...positions) : 0
    const start = Math.max(0, pos - 40)
    const end = Math.min(text.length, start + 220)
    return (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ') + (end < text.length ? '…' : '')
  }

  async function search(input = {}) {
    const query = str(input.query, 100)
    if (query === '') throw new OpError('missing-argument', 'search 需要 query')
    const kind = str(input.kind, 20)
    if (kind !== '' && !KIND_DIRS[kind]) throw new OpError('invalid-kind', `未知条目类型：${kind}`)
    const offset = int(input.offset, 0, 0, 100_000)
    const limit = int(input.limit, 20, 1, 100)
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    const hits = []
    for (const item of await store.all(kind === '' ? undefined : kind)) {
      const metaText = `${item.title}\n${item.company}\n${item.role}\n${(item.tags ?? []).join(' ')}`
      if (terms.every(term => metaText.toLowerCase().includes(term))) {
        hits.push({ id: item.id, kind: item.kind, title: item.title, company: item.company, doc: 'meta', excerpt: metaText.replace(/\n+/g, ' ').slice(0, 160) })
      }
      for (const doc of Object.keys(item.docs ?? {})) {
        const text = await store.readDoc(item, doc)
        if (text === null || text.length > MAX_SEARCH_DOC_CHARS) continue
        const lower = text.toLowerCase()
        if (terms.every(term => lower.includes(term))) {
          hits.push({ id: item.id, kind: item.kind, title: item.title, company: item.company, doc, excerpt: excerptOf(text, terms) })
        }
      }
      if (hits.length >= offset + limit + 200) break
    }
    return { query, total: hits.length, offset, limit, truncated: offset + limit < hits.length, hits: hits.slice(offset, offset + limit) }
  }

  async function requireItem(id) {
    return await store.require(str(id, 80))
  }

  // ---- resumes ----

  async function importResume(input = {}) {
    const file = expandHome(input.path)
    const info = await statFile(file)
    if (!isDocumentFile(file)) throw new OpError('unsupported-file', `不支持的简历文件类型：${path.extname(file) || '未知'}`)
    const hash = await sha256File(file)
    const existing = (await store.all('resume')).find(item => item.source?.sha256 === hash)
    if (existing) return { item: brief(existing), duplicate: true, warning: null }
    const resumes = await store.all('resume')
    const title = str(input.title, 120) || baseName(file)
    const item = await store.create('resume', {
      title,
      source: { path: file, filename: path.basename(file), bytes: info.size, sha256: hash },
      isDefault: resumes.length === 0,
      profile: null,
    })
    const result = await extractInto(item, file)
    await copySource(item, file)
    return { item: brief((await store.find(item.id)) ?? item), duplicate: false, warning: result.status === 'ok' ? null : result.note }
  }

  async function setDefaultResume(input = {}) {
    const id = checkId('resume', str(input.id, 80))
    const item = await store.require(id)
    if (item.kind !== 'resume') throw new OpError('invalid-kind', '不是简历条目')
    for (const other of await store.all('resume')) {
      if (other.id === id) continue
      if (other.isDefault) {
        other.isDefault = false
        await store.save(other)
      }
    }
    if (!item.isDefault) {
      item.isDefault = true
      await store.save(item)
    }
    return brief(item)
  }

  // ---- job descriptions ----

  async function importJd(input = {}) {
    const company = str(input.company, 100)
    const role = str(input.role, 100)
    const pasted = str(input.text, 200_000)
    const filePath = str(input.path, 500)
    if (pasted === '' && filePath === '') throw new OpError('missing-argument', '导入 JD 需要文本或文件路径')
    if (pasted !== '' && filePath !== '') throw new OpError('invalid-argument', '文本和文件路径只能二选一')
    let item
    let warning = null
    if (pasted !== '') {
      const title = str(input.title, 120) || [company, role].filter(Boolean).join(' · ') || '岗位 JD'
      item = await store.create('jd', {
        title,
        company,
        role,
        source: { path: null, filename: '粘贴文本', bytes: Buffer.byteLength(pasted, 'utf8'), sha256: null },
        summary: null,
      })
      await store.writeDoc(item, 'text', `# ${title}\n\n${pasted}\n`)
      item.extraction = { status: 'ok', method: 'pasted', chars: pasted.length, note: '' }
      await store.save(item)
    } else {
      const file = expandHome(filePath)
      const info = await statFile(file)
      if (!isDocumentFile(file)) throw new OpError('unsupported-file', `不支持的 JD 文件类型：${path.extname(file) || '未知'}`)
      const title = str(input.title, 120) || [company, role].filter(Boolean).join(' · ') || baseName(file)
      item = await store.create('jd', {
        title,
        company,
        role,
        source: { path: file, filename: path.basename(file), bytes: info.size, sha256: await sha256File(file) },
        summary: null,
      })
      const result = await extractInto(item, file)
      await copySource(item, file)
      warning = result.status === 'ok' ? null : result.note
    }
    return { item: brief((await store.find(item.id)) ?? item), warning }
  }

  // ---- interviews ----

  async function importAudio(input = {}) {
    const file = expandHome(input.path)
    const info = await statFile(file)
    if (!isAudioFile(file)) throw new OpError('unsupported-file', `不支持的音频或视频格式：${path.extname(file) || '未知'}`)
    const existing = (await store.all('interview')).find(item => item.inputType === 'audio' && item.source?.path === file)
    if (existing) return { item: brief(existing), duplicate: true }
    const language = ['auto', 'zh', 'en', 'yue', 'ja', 'ko'].includes(input.language) ? input.language : 'auto'
    const title = str(input.title, 120) || baseName(file)
    const item = await store.create('interview', {
      title,
      company: str(input.company, 100),
      role: str(input.role, 100),
      round: str(input.round, 40),
      interviewDate: str(input.interviewDate, 40),
      inputType: 'audio',
      language,
      source: { path: file, filename: path.basename(file), bytes: info.size },
      analyzedAt: null,
      debriefedAt: null,
    })
    return { item: brief(item), duplicate: false }
  }

  async function importNotes(input = {}) {
    const pasted = str(input.text, 500_000)
    const filePath = str(input.path, 500)
    if (pasted === '' && filePath === '') throw new OpError('missing-argument', '导入面试笔记需要文本或文件路径')
    if (pasted !== '' && filePath !== '') throw new OpError('invalid-argument', '文本和文件路径只能二选一')
    let item
    let warning = null
    const meta = {
      company: str(input.company, 100),
      role: str(input.role, 100),
      round: str(input.round, 40),
      interviewDate: str(input.interviewDate, 40),
      inputType: 'notes',
      analyzedAt: null,
      debriefedAt: null,
    }
    if (pasted !== '') {
      const title = str(input.title, 120) || [meta.company, meta.role].filter(Boolean).join(' · ') || '面试笔记'
      item = await store.create('interview', {
        ...meta,
        title,
        source: { path: null, filename: '粘贴文本', bytes: Buffer.byteLength(pasted, 'utf8') },
      })
      await store.writeDoc(item, 'notes', `# ${title}\n\n${pasted}\n`)
      item.extraction = { status: 'ok', method: 'pasted', chars: pasted.length, note: '' }
      await store.save(item)
    } else {
      const file = expandHome(filePath)
      const info = await statFile(file)
      if (!isDocumentFile(file)) throw new OpError('unsupported-file', `不支持的笔记文件类型：${path.extname(file) || '未知'}`)
      const title = str(input.title, 120) || [meta.company, meta.role].filter(Boolean).join(' · ') || baseName(file)
      item = await store.create('interview', {
        ...meta,
        title,
        source: { path: file, filename: path.basename(file), bytes: info.size, sha256: await sha256File(file) },
      })
      const result = await extractText(file, { pythonPath: config.pythonPath })
      const header = `# ${title}\n\n> 来源：${path.basename(file)}（${result.method}）${meta.company ? ` · ${meta.company}` : ''}${meta.role ? ` · ${meta.role}` : ''}\n\n`
      const body = result.text.trim() === '' ? `（未能提取到文本：${result.note}）\n` : `${result.text}\n`
      await store.writeDoc(item, 'notes', header + body)
      item.extraction = { status: result.status, method: result.method, chars: result.text.length, note: result.note }
      if (result.status !== 'ok') item.status = 'needs-text'
      await store.save(item)
      await copySource(item, file)
      warning = result.status === 'ok' ? null : result.note
    }
    return { item: brief((await store.find(item.id)) ?? item), warning }
  }

  async function startTranscription(input = {}) {
    const id = str(input.id, 80)
    let item
    if (id !== '') {
      item = await store.require(id)
      if (item.kind !== 'interview') throw new OpError('invalid-kind', '不是面试记录')
      if (item.inputType !== 'audio') throw new OpError('invalid-kind', '只有音频面试记录可以转写')
    } else {
      if (str(input.recordingPath, 1) === '') throw new OpError('missing-argument', '需要 id 或 recordingPath')
      const imported = await importAudio({
        path: input.recordingPath, company: input.company, role: input.role,
        round: input.round, title: input.title, language: input.language,
      })
      item = await store.require(imported.item.id)
    }
    const file = item.source?.path
    if (typeof file !== 'string' || file === '') throw new OpError('no-recording', '这条面试记录没有录音路径')
    const info = await fs.stat(file).catch(() => null)
    if (!info || !info.isFile()) throw new OpError('file-not-found', `录音文件不存在：${file}`)
    const active = transcriber.list().find(job => job.itemId === item.id && job.active)
    if (active) return { job: active, item: brief(item) }
    item.status = 'transcribing'
    await store.save(item)
    const job = transcriber.start({ item, recordingPath: file, language: input.language ?? item.language ?? 'auto' })
    return { job, item: brief(item) }
  }

  async function jobStatus(input = {}) {
    const jobId = str(input.jobId, 80)
    const job = transcriber.get(jobId)
    if (!job) throw new OpError('not-found', `找不到转写任务：${jobId}`)
    return job
  }

  async function removeInterview(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'interview') throw new OpError('invalid-kind', '不是面试记录')
    for (const job of transcriber.list()) {
      if (job.itemId === item.id && job.active) transcriber.cancel(job.id)
    }
    await transcriber.settle(item.id)
    await store.remove(item)
    return { id: item.id }
  }

  // ---- document saving ----

  async function saveDocument(input = {}) {
    const id = str(input.id, 80)
    if (id === '') throw new OpError('missing-argument', 'save_document 需要 id')
    const item = await store.require(id)
    const doc = str(input.doc, 40)
    if (!doc || !DOCS[item.kind][doc]) throw new OpError('invalid-doc', `${item.kind} 不支持文档 ${doc}`)
    if (item.kind === 'interview' && (doc === 'notes' || doc === 'raw')) {
      throw new OpError('invalid-doc', `面试记录的 ${doc} 文档由导入或转写生成，不能直接覆盖`)
    }
    const text = typeof input.text === 'string' ? input.text : ''
    if (text.trim() === '') throw new OpError('missing-argument', 'save_document 需要非空的 text')
    if (text.length > 2_000_000) throw new OpError('text-too-long', '文档内容过长（上限 200 万字符）')
    if (input.keyPoints !== undefined) item.keyPoints = normalizeKeyPoints(input.keyPoints)
    await store.writeDoc(item, doc, text)

    if (item.kind === 'resume' && doc === 'resume') {
      const profile = normalizeProfile(input.profile)
      if (profile !== null) item.profile = profile
      item.status = 'ready'
      await store.save(item)
    } else if (item.kind === 'jd' && doc === 'analysis') {
      const summary = normalizeJdSummary(input.summary)
      if (summary !== null) item.summary = summary
      item.status = 'analyzed'
      await store.save(item)
    } else if (item.kind === 'interview' && doc === 'analysis') {
      item.status = 'analyzed'
      item.analyzedAt = nowIso()
      item.debriefedAt = nowIso()
      await store.save(item)
    } else if (item.kind === 'interview' && doc === 'transcript') {
      if (item.status === 'imported' || item.status === 'transcribed') item.status = 'transcribed'
    } else if (item.kind === 'prep') {
      if (item.status === 'planned') item.status = 'preparing'
    }
    await store.save(item)
    return { item: brief(item), doc, chars: text.length }
  }

  function normalizeKeyPoints(value) {
    if (!Array.isArray(value)) return null
    const points = []
    for (const raw of value.slice(0, MAX_KEY_POINTS)) {
      if (!isPlainObject(raw)) continue
      const title = str(raw.title, 40)
      if (title === '') continue
      const start = typeof raw.start === 'number' && Number.isFinite(raw.start) && raw.start >= 0 ? Math.round(raw.start) : null
      points.push({ title, summary: str(raw.summary, 300), quote: str(raw.quote, 120), start })
    }
    return points
  }

  // ---- mocks ----

  async function createMock(input = {}) {
    let company = str(input.company, 100)
    let role = str(input.role, 100)
    const style = MOCK_STYLES.has(input.style) ? input.style : 'standard'
    const focus = str(input.focus, 200)
    const jdId = str(input.jdId, 80)
    const prepId = str(input.prepId, 80)
    let jd = null
    let prep = null
    if (jdId !== '') {
      jd = await store.require(jdId)
      if (jd.kind !== 'jd') throw new OpError('invalid-kind', '关联的不是 JD')
      if (company === '') company = jd.company ?? ''
      if (role === '') role = jd.role ?? ''
    }
    if (prepId !== '') {
      prep = await store.require(prepId)
      if (prep.kind !== 'prep') throw new OpError('invalid-kind', '关联的不是备战')
      if (company === '') company = prep.company ?? ''
      if (role === '') role = prep.role ?? ''
    }
    let resumeId = str(input.resumeId, 80)
    if (resumeId === '') {
      const current = (await store.all('resume')).find(item => item.isDefault) ?? (await store.all('resume'))[0]
      resumeId = current?.id ?? ''
    }
    if (resumeId !== '') {
      const resume = await store.require(resumeId)
      if (resume.kind !== 'resume') throw new OpError('invalid-kind', '关联的不是简历')
    }
    // A new mock discards unfinished drafts; drafts never count toward the three kept records.
    for (const old of await store.all('mock')) {
      if (old.status === 'draft') await store.remove(old)
    }
    const title = `${company || '模拟'}${role ? ` · ${role}` : ''} · 模拟面试`
    const item = await store.create('mock', {
      title,
      company,
      role,
      resumeId,
      jdId: jd?.id ?? '',
      prepId: prep?.id ?? '',
      style,
      focus,
      status: 'draft',
      startedAt: nowIso(),
      finishedAt: null,
      scores: null,
      techScope: [],
      summary: '',
    })
    return brief(item)
  }

  async function finishMock(input = {}) {
    const id = str(input.id, 80)
    const item = await store.require(id)
    if (item.kind !== 'mock') throw new OpError('invalid-kind', '不是模拟面试记录')
    if (item.status === 'completed') throw new OpError('already-completed', `模拟面试 ${id} 已经结束并保存`)
    const record = typeof input.record === 'string' ? input.record : ''
    const evaluation = typeof input.evaluation === 'string' ? input.evaluation : ''
    if (record.trim() === '') throw new OpError('missing-argument', 'finish_mock 需要非空的 record（整场问答记录）')
    if (evaluation.trim() === '') throw new OpError('missing-argument', 'finish_mock 需要非空的 evaluation（评估）')
    await store.writeDoc(item, 'record', record)
    await store.writeDoc(item, 'evaluation', evaluation)
    item.status = 'completed'
    item.finishedAt = nowIso()
    item.scores = normalizeScores(input.scores)
    item.techScope = strList(input.techScope, 30)
    item.summary = str(input.summary, 600)
    await store.save(item)

    const completed = (await store.all('mock'))
      .filter(entry => entry.status === 'completed')
      .sort((a, b) => String(b.finishedAt ?? b.updatedAt).localeCompare(String(a.finishedAt ?? a.updatedAt)))
    const removed = []
    for (const old of completed.slice(MAX_MOCK_RECORDS)) {
      await store.remove(old)
      removed.push(old.id)
    }
    const kept = completed.slice(0, MAX_MOCK_RECORDS).map(brief)
    return { item: brief(item), kept, removed, maxMocks: MAX_MOCK_RECORDS }
  }

  async function removeMock(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'mock') throw new OpError('invalid-kind', '不是模拟面试记录')
    await store.remove(item)
    return { id: item.id }
  }

  // ---- preps ----

  async function createPrep(input = {}) {
    let company = str(input.company, 100)
    let role = str(input.role, 100)
    const jdId = str(input.jdId, 80)
    let jd = null
    if (jdId !== '') {
      jd = await store.require(jdId)
      if (jd.kind !== 'jd') throw new OpError('invalid-kind', '关联的不是 JD')
      if (company === '') company = jd.company ?? ''
      if (role === '') role = jd.role ?? ''
    }
    if (company === '' && role === '') throw new OpError('missing-argument', '新建备战需要公司、岗位或关联 JD')
    let interviewAt = str(input.interviewAt, 40)
    if (interviewAt !== '' && Number.isNaN(Date.parse(interviewAt))) throw new OpError('invalid-time', `无效的面试时间：${interviewAt}`)
    let resumeId = str(input.resumeId, 80)
    if (resumeId === '') {
      const current = (await store.all('resume')).find(item => item.isDefault)
      resumeId = current?.id ?? ''
    }
    if (resumeId !== '') {
      const resume = await store.require(resumeId)
      if (resume.kind !== 'resume') throw new OpError('invalid-kind', '关联的不是简历')
    }
    const round = str(input.round, 40)
    const title = str(input.title, 160) || `${company || role}${role && company ? ` · ${role}` : ''}${round ? ` · ${round}` : ''}备战`
    const item = await store.create('prep', {
      title,
      company,
      role,
      round,
      interviewAt,
      focus: str(input.focus, 300),
      jdId: jd?.id ?? '',
      resumeId,
      status: 'planned',
      plan: { items: [], generatedAt: null },
    })
    return brief(item)
  }

  async function updatePrep(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'prep') throw new OpError('invalid-kind', '不是备战')
    for (const key of ['company', 'role', 'round', 'focus']) {
      if (typeof input[key] === 'string') item[key] = str(input[key], key === 'focus' ? 300 : 100)
    }
    if (typeof input.interviewAt === 'string') {
      const value = str(input.interviewAt, 40)
      if (value !== '' && Number.isNaN(Date.parse(value))) throw new OpError('invalid-time', `无效的面试时间：${value}`)
      item.interviewAt = value
    }
    if (typeof input.title === 'string' && str(input.title, 160) !== '') item.title = str(input.title, 160)
    if (typeof input.jdId === 'string') {
      if (input.jdId === '') item.jdId = ''
      else {
        const jd = await store.require(input.jdId)
        if (jd.kind !== 'jd') throw new OpError('invalid-kind', '关联的不是 JD')
        item.jdId = jd.id
      }
    }
    if (PREP_STATUSES.has(input.status)) item.status = input.status
    await store.save(item)
    return brief(item)
  }

  async function setPlan(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'prep') throw new OpError('invalid-kind', '不是备战')
    const items = normalizePlanItems(input.items, item.plan?.items ?? [])
    if (items.length === 0) throw new OpError('invalid-plan', '计划至少需要一条有效条目')
    item.plan = { items, generatedAt: nowIso() }
    if (item.status === 'planned') item.status = 'preparing'
    await store.save(item)
    return { item: brief(item), plan: item.plan }
  }

  async function togglePlanItem(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'prep') throw new OpError('invalid-kind', '不是备战')
    const itemId = str(input.itemId, 40)
    const entry = (item.plan?.items ?? []).find(entry => entry.id === itemId)
    if (!entry) throw new OpError('not-found', `找不到计划条目：${itemId}`)
    entry.done = typeof input.done === 'boolean' ? input.done : !entry.done
    entry.doneAt = entry.done ? nowIso() : null
    await store.save(item)
    return { item: brief(item), plan: item.plan }
  }

  async function getPlan(input = {}) {
    const item = await store.require(str(input.id, 80))
    if (item.kind !== 'prep') throw new OpError('invalid-kind', '不是备战')
    return { item: brief(item), plan: item.plan ?? { items: [], generatedAt: null } }
  }

  // ---- generic remove for resume/jd/prep ----

  async function removeItem(input = {}) {
    const item = await store.require(str(input.id, 80))
    await store.remove(item)
    return { id: item.id }
  }

  // ---- insights ----

  const normalizeKey = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')

  function normalizeEvidence(value) {
    const list = Array.isArray(value) ? value : (value === undefined || value === null ? [] : [value])
    const out = []
    for (const raw of list.slice(0, 20)) {
      if (!isPlainObject(raw)) continue
      const quote = str(raw.quote, 500)
      const note = str(raw.note, 300)
      if (quote === '' && note === '') continue
      out.push({
        interviewId: str(raw.interviewId, 80),
        company: str(raw.company, 100),
        date: str(raw.date, 40),
        quote,
        note,
      })
    }
    return out
  }

  const evidenceKey = entry => `${entry.interviewId}|${entry.quote}|${entry.note}`

  async function upsertWeakness(input = {}) {
    return await withInsights(async () => {
      const file = await readInsights('weaknesses')
      const items = file.items
      const topic = str(input.topic, 160)
      if (topic === '') throw new OpError('missing-argument', 'upsertWeakness 需要 topic')
      let target = null
      if (typeof input.id === 'string' && input.id !== '') {
        target = items.find(entry => entry.id === input.id) ?? null
      }
      if (target === null && typeof input.mergeInto === 'string' && input.mergeInto !== '') {
        target = items.find(entry => entry.id === input.mergeInto) ?? null
      }
      if (target === null) {
        const key = normalizeKey(topic)
        target = items.find(entry => normalizeKey(entry.topic) === key) ?? null
      }
      const created = target === null
      if (created) {
        target = {
          id: `wk-${randomBytes(4).toString('hex')}`,
          topic,
          tags: [],
          severity: 'medium',
          status: 'open',
          suggestion: '',
          evidence: [],
          practiceCount: 0,
          lastPracticedAt: null,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        }
        items.push(target)
      }
      if (typeof input.topic === 'string' && input.topic.trim() !== '') target.topic = topic
      if (input.tags !== undefined) target.tags = strList(input.tags, 20)
      if (SEVERITIES.has(input.severity)) target.severity = input.severity
      if (WEAKNESS_STATUSES.has(input.status)) target.status = input.status
      if (typeof input.suggestion === 'string') target.suggestion = str(input.suggestion, 1000)
      for (const entry of normalizeEvidence(input.evidence)) {
        if (!target.evidence.some(old => evidenceKey(old) === evidenceKey(entry))) target.evidence.push(entry)
      }
      target.updatedAt = nowIso()
      await writeInsights('weaknesses', file)
      return { item: target, created, total: items.length }
    })
  }

  async function setWeaknessStatus(input = {}) {
    return await withInsights(async () => {
      const id = str(input.id, 80)
      const status = str(input.status, 20)
      if (!WEAKNESS_STATUSES.has(status)) throw new OpError('invalid-argument', `无效的掌握状态：${status}`)
      const file = await readInsights('weaknesses')
      const target = file.items.find(entry => entry.id === id)
      if (!target) throw new OpError('not-found', `找不到薄弱点：${id}`)
      target.status = status
      target.updatedAt = nowIso()
      await writeInsights('weaknesses', file)
      return { item: target }
    })
  }

  async function removeWeakness(input = {}) {
    return await withInsights(async () => {
      const file = await readInsights('weaknesses')
      const id = str(input.id, 80)
      const before = file.items.length
      file.items = file.items.filter(entry => entry.id !== id)
      if (file.items.length === before) throw new OpError('not-found', `找不到薄弱点：${id}`)
      await writeInsights('weaknesses', file)
      return { id }
    })
  }

  async function listWeaknesses(input = {}) {
    const file = await readInsights('weaknesses')
    const status = str(input.status, 20)
    const severity = str(input.severity, 20)
    const tag = str(input.tag, 60).toLowerCase()
    const query = str(input.query, 100).toLowerCase()
    const items = file.items.filter(item => {
      if (status !== '' && item.status !== status) return false
      if (severity !== '' && item.severity !== severity) return false
      if (tag !== '' && !(item.tags ?? []).some(value => value.toLowerCase() === tag)) return false
      if (query !== '' && !`${item.topic} ${item.suggestion} ${(item.tags ?? []).join(' ')}`.toLowerCase().includes(query)) return false
      return true
    })
    const tags = [...new Set(file.items.flatMap(item => item.tags ?? []))].sort()
    return { items, total: items.length, allTags: tags, counts: {
      open: file.items.filter(i => i.status === 'open').length,
      practicing: file.items.filter(i => i.status === 'practicing').length,
      mastered: file.items.filter(i => i.status === 'mastered').length,
    } }
  }

  function normalizeQuestionSources(value) {
    const list = Array.isArray(value) ? value : (value === undefined || value === null ? [] : [value])
    const out = []
    for (const raw of list.slice(0, 50)) {
      if (!isPlainObject(raw)) continue
      const interviewId = str(raw.interviewId, 80)
      const quote = str(raw.quote, 300)
      if (interviewId === '' && quote === '') continue
      out.push({ interviewId, company: str(raw.company, 100), quote })
    }
    return out
  }

  const sourceKey = entry => `${entry.interviewId}|${entry.quote}`

  async function upsertQuestion(input = {}) {
    return await withInsights(async () => {
      const file = await readInsights('questions')
      const items = file.items
      const text = str(input.text, 500)
      if (text === '') throw new OpError('missing-argument', 'upsertQuestion 需要 text')
      let target = null
      if (typeof input.id === 'string' && input.id !== '') target = items.find(entry => entry.id === input.id) ?? null
      if (target === null && typeof input.mergeInto === 'string' && input.mergeInto !== '') {
        target = items.find(entry => entry.id === input.mergeInto) ?? null
      }
      if (target === null) {
        const key = normalizeKey(text)
        target = items.find(entry => normalizeKey(entry.text) === key) ?? null
      }
      const created = target === null
      if (created) {
        target = {
          id: `qs-${randomBytes(4).toString('hex')}`,
          text,
          category: '',
          companies: [],
          outline: '',
          mastery: 'weak',
          sourceRefs: [],
          askedCount: 0,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        }
        items.push(target)
      }
      if (typeof input.text === 'string' && input.text.trim() !== '') target.text = text
      if (typeof input.category === 'string') target.category = str(input.category, 60)
      if (input.companies !== undefined) {
        target.companies = [...new Set([...target.companies, ...strList(input.companies, 20)])]
      }
      if (QUESTION_MASTERY.has(input.mastery)) target.mastery = input.mastery
      if (typeof input.outline === 'string') target.outline = str(input.outline, 3000)
      for (const entry of normalizeQuestionSources(input.sources ?? input.source)) {
        if (!target.sourceRefs.some(old => sourceKey(old) === sourceKey(entry))) {
          target.sourceRefs.push(entry)
          target.askedCount = Math.max(1, target.sourceRefs.length)
          if (entry.company !== '' && !target.companies.includes(entry.company)) target.companies.push(entry.company)
        }
      }
      if (created && target.sourceRefs.length === 0) target.askedCount = 1
      target.updatedAt = nowIso()
      await writeInsights('questions', file)
      return { item: target, created, total: items.length }
    })
  }

  async function setQuestionMastery(input = {}) {
    return await withInsights(async () => {
      const id = str(input.id, 80)
      const mastery = str(input.mastery, 20)
      if (!QUESTION_MASTERY.has(mastery)) throw new OpError('invalid-argument', `无效的掌握度：${mastery}`)
      const file = await readInsights('questions')
      const target = file.items.find(entry => entry.id === id)
      if (!target) throw new OpError('not-found', `找不到题目：${id}`)
      target.mastery = mastery
      target.updatedAt = nowIso()
      await writeInsights('questions', file)
      return { item: target }
    })
  }

  async function removeQuestion(input = {}) {
    return await withInsights(async () => {
      const file = await readInsights('questions')
      const id = str(input.id, 80)
      const before = file.items.length
      file.items = file.items.filter(entry => entry.id !== id)
      if (file.items.length === before) throw new OpError('not-found', `找不到题目：${id}`)
      await writeInsights('questions', file)
      return { id }
    })
  }

  async function listQuestions(input = {}) {
    const file = await readInsights('questions')
    const category = str(input.category, 60)
    const mastery = str(input.mastery, 20)
    const bank = str(input.bank, 60)
    const source = str(input.source, 20)
    const query = str(input.query, 120).toLowerCase()
    const filtered = file.items.filter(item => {
      if (category !== '' && item.category !== category) return false
      if (mastery !== '' && item.mastery !== mastery) return false
      if (bank !== '' && item.preset?.bankId !== bank) return false
      if (source === 'preset' && item.preset === undefined) return false
      if (source === 'mine' && item.preset !== undefined) return false
      if (query !== '') {
        const hay = `${item.text} ${item.category} ${(item.companies ?? []).join(' ')} ${item.preset?.bankTitle ?? ''} ${item.preset?.group ?? ''} ${item.outline}`.toLowerCase()
        if (!hay.includes(query)) return false
      }
      return true
    }).sort((a, b) => (b.askedCount ?? 0) - (a.askedCount ?? 0))
    const total = filtered.length
    const offset = int(input.offset, 0, 0, 1_000_000)
    const limit = int(input.limit, 200, 1, 500)
    const items = filtered.slice(offset, offset + limit)
    const categories = [...new Set(file.items.map(item => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh'))
    const bankCounts = new Map()
    for (const item of file.items) {
      if (item.preset === undefined) continue
      const id = item.preset.bankId
      const entry = bankCounts.get(id) ?? { bankId: id, title: item.preset.bankTitle, group: item.preset.group, count: 0 }
      entry.count++
      bankCounts.set(id, entry)
    }
    return {
      items, total, offset, limit, truncated: offset + items.length < total,
      allCategories: categories,
      allBanks: [...bankCounts.values()],
      counts: {
        total: file.items.length,
        preset: file.items.filter(item => item.preset !== undefined).length,
        mine: file.items.filter(item => item.preset === undefined).length,
      },
    }
  }

  // ---- bundled preset question banks (xiaolincoding.com) ----

  async function readPresetIndex() {
    try {
      return JSON.parse(await fs.readFile(path.join(PRESET_DIR, 'index.json'), 'utf8'))
    } catch (error) {
      throw new OpError('preset-unavailable', `读取预置题库索引失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  async function readPresetBank(bankId) {
    const id = str(bankId, 60)
    if (!/^[a-z0-9_]+$/.test(id)) throw new OpError('invalid-bank', `无效的预置题库：${bankId}`)
    const index = await readPresetIndex()
    const meta = index.banks.find(bank => bank.id === id)
    if (!meta) throw new OpError('not-found', `找不到预置题库：${id}`)
    try {
      const bank = JSON.parse(await fs.readFile(path.join(PRESET_DIR, meta.file), 'utf8'))
      return { ...meta, ...bank }
    } catch (error) {
      throw new OpError('preset-unavailable', `读取预置题库 ${id} 失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  async function listPresetBanks() {
    const index = await readPresetIndex()
    return await withInsights(async () => {
      const state = await readInsights('presets')
      const selected = new Map(state.items.map(entry => [entry.bankId, entry]))
      return {
        source: index.source,
        fetchedAt: index.fetchedAt ?? null,
        groups: index.groups ?? [],
        totalQuestions: index.totalQuestions ?? 0,
        selectedCount: selected.size,
        banks: index.banks.map(bank => {
          const entry = selected.get(bank.id)
          return {
            id: bank.id,
            title: bank.title,
            group: bank.group,
            questionCount: bank.questionCount,
            charCount: bank.charCount ?? 0,
            sections: bank.sections ?? [],
            sourceUrl: bank.sourceUrl,
            selected: entry !== undefined,
            importedAt: entry?.importedAt ?? null,
            importedCount: entry?.count ?? 0,
          }
        }),
      }
    })
  }

  async function importPresetBank(input = {}) {
    const bankId = str(input.bankId, 60)
    const bank = await readPresetBank(bankId)
    return await withInsights(async () => {
      const questions = await readInsights('questions')
      const presets = await readInsights('presets')
      const now = nowIso()
      const byPresetKey = new Map()
      const byText = new Map()
      for (const item of questions.items) {
        if (item.preset?.source === PRESET_SOURCE) byPresetKey.set(`${item.preset.bankId}:${item.preset.questionId}`, item)
        byText.set(normalizeKey(item.text), item)
      }
      let added = 0
      let merged = 0
      for (const section of bank.sections ?? []) {
        const sectionTitle = section.title && section.title !== '全部' ? section.title : bank.title
        for (const question of section.questions ?? []) {
          const reference = { bankId: bank.id, bankTitle: bank.title, group: bank.group, questionId: question.id, sourceUrl: bank.sourceUrl }
          const sameKey = byPresetKey.get(`${bank.id}:${question.id}`)
          if (sameKey) {
            sameKey.referenceAnswer = question.answer
            sameKey.referenceSource = { bankId: bank.id, questionId: question.id }
            if (!sameKey.preset || sameKey.preset.source !== PRESET_SOURCE) sameKey.preset = { source: PRESET_SOURCE, ...reference }
            sameKey.updatedAt = now
            merged++
            continue
          }
          const sameText = byText.get(normalizeKey(question.question))
          if (sameText) {
            // Keep a user's own question untouched; attach the reference answer under its source bank.
            sameText.referenceAnswer = question.answer
            sameText.referenceSource = { bankId: bank.id, questionId: question.id }
            sameText.updatedAt = now
            merged++
            continue
          }
          const created = {
            id: `qs-xlc-${question.id}`,
            text: question.question,
            category: sectionTitle,
            companies: [],
            outline: '',
            referenceAnswer: question.answer,
            referenceSource: { bankId: bank.id, questionId: question.id },
            mastery: 'weak',
            sourceRefs: [],
            askedCount: 0,
            preset: { source: PRESET_SOURCE, ...reference },
            createdAt: now,
            updatedAt: now,
          }
          questions.items.push(created)
          byPresetKey.set(`${bank.id}:${question.id}`, created)
          byText.set(normalizeKey(question.question), created)
          added++
        }
      }
      const existing = presets.items.find(entry => entry.bankId === bank.id)
      if (existing) {
        existing.title = bank.title
        existing.group = bank.group
        existing.count = bank.questionCount
        existing.updatedAt = now
      } else {
        presets.items.push({ bankId: bank.id, title: bank.title, group: bank.group, count: bank.questionCount, importedAt: now, updatedAt: now })
      }
      await writeInsights('questions', questions)
      await writeInsights('presets', presets)
      return { bankId: bank.id, title: bank.title, added, merged, total: questions.items.filter(item => item.preset?.bankId === bank.id).length, selected: true }
    })
  }

  async function removePresetBank(input = {}) {
    const bankId = str(input.bankId, 60)
    if (!/^[a-z0-9_]+$/.test(bankId)) throw new OpError('invalid-bank', `无效的预置题库：${bankId}`)
    return await withInsights(async () => {
      const questions = await readInsights('questions')
      const presets = await readInsights('presets')
      const before = questions.items.length
      questions.items = questions.items.filter(item => item.preset?.bankId !== bankId)
      for (const item of questions.items) {
        if (item.referenceSource?.bankId === bankId) {
          delete item.referenceAnswer
          delete item.referenceSource
        }
      }
      const removed = before - questions.items.length
      presets.items = presets.items.filter(entry => entry.bankId !== bankId)
      await writeInsights('questions', questions)
      await writeInsights('presets', presets)
      return { bankId, removed, selected: false }
    })
  }

  async function recordPractice(input = {}) {
    const result = ['pass', 'partial', 'fail'].includes(input.result) ? input.result : null
    if (result === null) throw new OpError('invalid-argument', 'result 必须是 pass、partial 或 fail')
    const weaknessIds = strList(input.weaknessIds, 30)
    const questionIds = strList(input.questionIds, 30)
    const note = str(input.note, 500)
    const updatedWeaknesses = []
    const updatedQuestions = []
    await withInsights(async () => {
      const weaknesses = await readInsights('weaknesses')
      let changed = false
      for (const id of weaknessIds) {
        const target = weaknesses.items.find(entry => entry.id === id)
        if (!target) continue
        target.practiceCount = (target.practiceCount ?? 0) + 1
        target.lastPracticedAt = nowIso()
        // Only a clear pass promotes to mastered; partial or fail puts the item back into practice.
        target.status = result === 'pass' ? 'mastered' : 'practicing'
        target.updatedAt = nowIso()
        updatedWeaknesses.push(target)
        changed = true
      }
      if (changed) await writeInsights('weaknesses', weaknesses)
      const questions = await readInsights('questions')
      let qChanged = false
      for (const id of questionIds) {
        const target = questions.items.find(entry => entry.id === id)
        if (!target) continue
        target.mastery = result === 'pass' ? 'strong' : result === 'partial' ? 'ok' : 'weak'
        target.updatedAt = nowIso()
        updatedQuestions.push(target)
        qChanged = true
      }
      if (qChanged) await writeInsights('questions', questions)
      await appendPracticeLog({ at: nowIso(), result, weaknessIds, questionIds, note })
    })
    return { result, weaknesses: updatedWeaknesses, questions: updatedQuestions }
  }

  const compactQuestion = (item, outlineLimit) => ({
    id: item.id,
    text: item.text,
    category: item.category,
    companies: item.companies ?? [],
    mastery: item.mastery,
    askedCount: item.askedCount ?? 0,
    ...(item.preset ? { preset: { bankId: item.preset.bankId, bankTitle: item.preset.bankTitle } } : {}),
    ...(item.outline ? { outline: excerpt(item.outline, outlineLimit) } : {}),
    ...(item.referenceAnswer ? { hasReferenceAnswer: true } : {}),
  })

  async function insightsSummary() {
    const [weaknesses, questions] = await Promise.all([listWeaknesses({}), listQuestions({ limit: 500 })])
    return {
      weaknessCounts: weaknesses.counts,
      weaknesses: weaknesses.items.filter(item => item.status !== 'mastered').slice(0, 40),
      questionCount: questions.total,
      topQuestions: questions.items.slice(0, 30).map(item => compactQuestion(item, 300)),
    }
  }

  // ---- context bundles for the agent ----

  const excerpt = (text, max) => (text.length <= max ? text : `${text.slice(0, max)}\n…（已截断，原文 ${text.length} 字符，可用 get 读取完整内容）`)

  async function prepContext(input = {}) {
    const prepId = str(input.prepId ?? input.id, 80)
    const jdIdInput = str(input.jdId, 80)
    let prep = null
    let jd = null
    if (prepId !== '') {
      prep = await store.require(prepId)
      if (prep.kind !== 'prep') throw new OpError('invalid-kind', '不是备战')
      if (prep.jdId) jd = await store.find(prep.jdId)
    }
    if (jd === null && jdIdInput !== '') {
      jd = await store.require(jdIdInput)
      if (jd.kind !== 'jd') throw new OpError('invalid-kind', '不是 JD')
    }
    const company = str(input.company, 100) || prep?.company || jd?.company || ''
    const resume = prep?.resumeId ? await store.find(prep.resumeId) : null
    const defaultResume = resume ?? (await store.all('resume')).find(item => item.isDefault) ?? null
    const [interviews, mocks, weaknesses, questions] = await Promise.all([
      store.all('interview'), store.all('mock'), readInsights('weaknesses'), readInsights('questions'),
    ])
    const sameCompany = interviews.filter(item => item.status === 'analyzed' && company !== '' && item.company === company)
      .slice(0, 5)
    const recentAnalyzed = interviews.filter(item => item.status === 'analyzed').slice(0, 5)
    const seen = new Set()
    const interviewDocs = []
    for (const item of [...sameCompany, ...recentAnalyzed]) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      const text = await store.readDoc(item, 'analysis')
      if (text === null) continue
      interviewDocs.push({ id: item.id, title: item.title, company: item.company, role: item.role, round: item.round, analysisExcerpt: excerpt(text, 2500) })
      if (interviewDocs.length >= 5) break
    }
    const resumeText = defaultResume ? await store.readDoc(defaultResume, 'resume') ?? await store.readDoc(defaultResume, 'text') : null
    const jdText = jd ? await store.readDoc(jd, 'analysis') ?? await store.readDoc(jd, 'text') : null
    const existingDocs = {}
    for (const doc of Object.keys(prep?.docs ?? {})) {
      const text = await store.readDoc(prep, doc)
      existingDocs[doc] = text === null ? null : excerpt(text, doc === 'outline' ? 6000 : 3000)
    }
    return {
      prep: prep === null ? null : brief(prep),
      jd: jd === null ? null : { ...brief(jd), analysisExcerpt: jdText === null ? '' : excerpt(jdText, 5000) },
      resume: defaultResume === null ? null : {
        ...brief(defaultResume),
        resumeExcerpt: resumeText === null ? '' : excerpt(resumeText, 7000),
      },
      sameCompanyInterviews: interviewDocs,
      openWeaknesses: weaknesses.items.filter(item => item.status !== 'mastered').slice(0, 30),
      topQuestions: questions.items.slice().sort((a, b) => (b.askedCount ?? 0) - (a.askedCount ?? 0)).slice(0, 25).map(item => compactQuestion(item, 400)),
      linkedMocks: mocks.filter(item => item.status === 'completed' && ((prep && item.prepId === prep.id) || (jd && item.jdId === jd.id)))
        .sort((a, b) => String(b.finishedAt ?? '').localeCompare(String(a.finishedAt ?? '')))
        .slice(0, MAX_MOCK_RECORDS)
        .map(item => ({ id: item.id, title: item.title, finishedAt: item.finishedAt, scores: item.scores, summary: item.summary })),
      existingDocs,
    }
  }

  async function mockContext(input = {}) {
    const mockId = str(input.id, 80)
    const mock = await store.require(mockId)
    if (mock.kind !== 'mock') throw new OpError('invalid-kind', '不是模拟面试记录')
    const resume = mock.resumeId ? await store.find(mock.resumeId) : null
    const jd = mock.jdId ? await store.find(mock.jdId) : null
    const prep = mock.prepId ? await store.find(mock.prepId) : null
    const insights = await insightsSummary()
    const resumeText = resume ? await store.readDoc(resume, 'resume') ?? await store.readDoc(resume, 'text') : null
    const jdText = jd ? await store.readDoc(jd, 'analysis') ?? await store.readDoc(jd, 'text') : null
    const outline = prep ? await store.readDoc(prep, 'outline') : null
    const interviews = (await store.all('interview')).filter(item => item.status === 'analyzed' &&
      ((mock.company !== '' && item.company === mock.company) || (mock.role !== '' && item.role === mock.role))).slice(0, 3)
    const analyses = []
    for (const item of interviews) {
      const text = await store.readDoc(item, 'analysis')
      if (text !== null) analyses.push({ id: item.id, title: item.title, company: item.company, analysisExcerpt: excerpt(text, 1800) })
    }
    return {
      mock: brief(mock),
      resume: resume === null ? null : { ...brief(resume), profile: resume.profile ?? null, resumeExcerpt: resumeText === null ? '' : excerpt(resumeText, 7000) },
      jd: jd === null ? null : { ...brief(jd), analysisExcerpt: jdText === null ? '' : excerpt(jdText, 4500) },
      prep: prep === null ? null : { ...brief(prep), outlineExcerpt: outline === null ? '' : excerpt(outline, 6000) },
      openWeaknesses: insights.weaknesses,
      topQuestions: insights.topQuestions,
      relevantInterviews: analyses,
    }
  }

  // ---- plugin settings (bound work session) ----

  function withSettings(task) {
    const next = settingsChain.then(task, task)
    settingsChain = next.catch(() => {})
    return next
  }

  async function readSettingsFile() {
    const value = await readJson(path.join(root, SETTINGS_FILE))
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
  }

  async function getSettings() {
    return await withSettings(async () => {
      const value = await readSettingsFile()
      return {
        sessionId: typeof value.sessionId === 'string' ? value.sessionId : '',
        boundAt: typeof value.boundAt === 'string' ? value.boundAt : null,
      }
    })
  }

  async function bindSession(input = {}) {
    const sessionId = str(input.sessionId, 200)
    if (sessionId === '') throw new OpError('missing-argument', 'sessionId 不能为空')
    return await withSettings(async () => {
      const current = await readSettingsFile()
      const next = { ...current, sessionId, boundAt: nowIso() }
      await ensureDir(root)
      await writeJson(path.join(root, SETTINGS_FILE), next)
      return { sessionId: next.sessionId, boundAt: next.boundAt }
    })
  }

  async function clearSession() {
    return await withSettings(async () => {
      const current = await readSettingsFile()
      const next = { ...current }
      delete next.sessionId
      delete next.boundAt
      await ensureDir(root)
      await writeJson(path.join(root, SETTINGS_FILE), next)
      return { sessionId: '', boundAt: null }
    })
  }

  // ---- single-file uploads ----

  function sanitizeUploadName(value) {
    const raw = typeof value === 'string' ? value : ''
    const last = raw.replace(/\\/g, '/').split('/').pop() ?? ''
    return last.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
  }

  async function uploadBegin(input = {}) {
    const kind = str(input.kind, 20)
    if (!['resume', 'jd', 'audio', 'notes'].includes(kind)) throw new OpError('invalid-kind', `不支持的上传类型：${kind || '空'}`)
    const filename = sanitizeUploadName(input.filename)
    if (filename === '' || filename === '.' || filename === '..') throw new OpError('invalid-argument', '文件名无效')
    const ext = path.extname(filename).toLowerCase()
    if (kind === 'audio' ? !isAudioFile(filename) : !DOC_UPLOAD_EXTENSIONS.has(ext)) {
      throw new OpError('unsupported-file', `不支持的文件类型：${ext || '未知'}`)
    }
    return await uploads.create({ kind, filename, ext, size: Number(input.size) })
  }

  async function importUploadedAudio(session, input, sha) {
    const filename = session.filename
    const language = ['auto', 'zh', 'en', 'yue', 'ja', 'ko'].includes(input.language) ? input.language : 'auto'
    const title = str(input.title, 120) || baseName(filename)
    const item = await store.create('interview', {
      title,
      company: str(input.company, 100),
      role: str(input.role, 100),
      round: str(input.round, 40),
      interviewDate: str(input.interviewDate, 40),
      inputType: 'audio',
      language,
      source: { path: session.tempPath, filename, bytes: session.size, sha256: sha },
      analyzedAt: null,
      debriefedAt: null,
    })
    try {
      const sourceDir = path.join(store.dirOf(item), 'source')
      await ensureDir(sourceDir)
      const target = path.join(sourceDir, filename)
      try {
        await fs.rename(session.tempPath, target)
      } catch (error) {
        if (error.code !== 'EXDEV') throw error
        await fs.copyFile(session.tempPath, target)
        await fs.rm(session.tempPath, { force: true })
      }
      item.source.path = target
      await store.save(item)
    } catch (error) {
      // Never leave an interview pointing at a file that was not stored.
      await store.remove(item).catch(() => {})
      throw error
    }
    return { item: brief((await store.find(item.id)) ?? item), duplicate: false, warning: null }
  }

  async function uploadFinish(input = {}) {
    const id = str(input.uploadId, 80)
    if (!/^[a-f0-9]{32}$/.test(id)) throw new OpError('upload-not-found', '上传会话不存在或已过期')
    const session = uploads.get(id)
    if (!session) throw new OpError('upload-not-found', '上传会话不存在或已过期')
    if (session.state === 'consumed') return session.result
    if (session.state !== 'done') throw new OpError('upload-not-ready', '文件还没有上传完成')
    let sha = ''
    try {
      sha = await sha256File(session.tempPath)
    } catch {
      throw new OpError('upload-not-found', '上传的临时文件不存在，请重新选择文件')
    }
    const storeKind = session.kind === 'audio' || session.kind === 'notes' ? 'interview' : session.kind
    const existing = (await store.all(storeKind)).find(item =>
      item.source?.sha256 === sha && (storeKind !== 'interview' || item.inputType === session.kind))
    if (existing) {
      const result = { item: brief(existing), duplicate: true, warning: null }
      await uploads.complete(session, result)
      return result
    }
    let result
    if (session.kind === 'resume') {
      result = await importResume({ path: session.tempPath, title: input.title })
    } else if (session.kind === 'jd') {
      result = await importJd({ path: session.tempPath, company: input.company, role: input.role, title: input.title })
    } else if (session.kind === 'notes') {
      result = await importNotes({
        path: session.tempPath, company: input.company, role: input.role,
        round: input.round, interviewDate: input.interviewDate, title: input.title,
      })
    } else {
      result = await importUploadedAudio(session, input, sha)
    }
    await uploads.complete(session, result)
    return result
  }

  async function uploadAbort(input = {}) {
    return { aborted: await uploads.cancel(str(input.uploadId, 80)) }
  }

  async function handleUploadRequest(req, res, peer) {
    return await uploads.handleUpload(req, res, peer)
  }

  // ---- disposal / status ----

  function dispose() {
    transcriber.dispose()
    uploads.dispose()
  }

  return {
    root,
    store,
    overview,
    list,
    get,
    search,
    requireItem,
    brief,
    importResume,
    setDefaultResume,
    importJd,
    importAudio,
    importNotes,
    startTranscription,
    jobStatus,
    jobs: () => transcriber.list(),
    cancelJob: input => ({ cancelled: transcriber.cancel(str(input.jobId, 80)) }),
    removeInterview,
    saveDocument,
    createMock,
    finishMock,
    removeMock,
    createPrep,
    updatePrep,
    setPlan,
    getPlan,
    togglePlanItem,
    removeItem,
    upsertWeakness,
    setWeaknessStatus,
    removeWeakness,
    listWeaknesses,
    upsertQuestion,
    setQuestionMastery,
    removeQuestion,
    listQuestions,
    listPresetBanks,
    importPresetBank,
    removePresetBank,
    recordPractice,
    insightsSummary,
    prepContext,
    mockContext,
    getSettings,
    bindSession,
    clearSession,
    uploadBegin,
    uploadFinish,
    uploadAbort,
    handleUploadRequest,
    dispose,
    setRpc: value => { rpc = value },
    setMedia: value => { media = value },
  }
}
