/** On-disk workspace store: one directory per item with `meta.json` and plain-text documents. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { OpError, ensureDir, newId, nowIso, readJson, writeJson, writeText } from './util.js'

export const KIND_DIRS = { resume: 'resumes', jd: 'jds', interview: 'interviews', mock: 'mocks', prep: 'preps' }

export const DOCS = {
  resume: { text: '原文.md', resume: '我的简历.md' },
  jd: { text: '原文.md', analysis: 'JD分析.md' },
  interview: { notes: '面试笔记.md', raw: '原始识别.md', transcript: '转写稿.md', analysis: '面试分析.md' },
  mock: { record: '面试记录.md', evaluation: '评估.md' },
  prep: {
    outline: '准备大纲.md',
    plan: '备战计划.md',
    questions: '押题与提纲.md',
    pitch: '自我介绍与项目讲述.md',
    review: '复盘.md',
  },
}

const ID_PREFIX = { resume: 'res', jd: 'jd', interview: 'iv', mock: 'mk', prep: 'pr' }

/** Validate an item id for one of the known kinds and return it unchanged. */
export function checkId(kind, id) {
  const prefix = ID_PREFIX[kind]
  if (prefix === undefined) throw new OpError('invalid-kind', `未知条目类型：${String(kind)}`)
  if (typeof id !== 'string' || !new RegExp(`^${prefix}-[a-z0-9-]+$`).test(id)) {
    throw new OpError('invalid-id', `无效的条目 ID：${String(id)}`)
  }
  return id
}

/**
 * Create the workspace store rooted at one directory.
 * @param {string} root - absolute workspace directory.
 */
export function createStore(root) {
  const queues = new Map()

  const dirOf = item => path.join(root, KIND_DIRS[item.kind], item.id)
  const fileOf = (item, key) => path.join(dirOf(item), DOCS[item.kind][key])

  /** Serialize writes that touch the same item so concurrent callers cannot lose metadata updates. */
  function enqueue(key, task) {
    const previous = queues.get(key) ?? Promise.resolve()
    const next = previous.then(task, task)
    const settled = next.catch(() => {})
    queues.set(key, settled)
    settled.then(() => {
      if (queues.get(key) === settled) queues.delete(key)
    })
    return next
  }

  async function ensure() {
    await ensureDir(root)
    for (const dir of Object.values(KIND_DIRS)) await ensureDir(path.join(root, dir))
    await ensureDir(path.join(root, 'insights'))
  }

  async function listKind(kind) {
    const items = []
    let names = []
    try {
      names = await fs.readdir(path.join(root, KIND_DIRS[kind]))
    } catch {
      return items
    }
    for (const name of names) {
      const meta = await readJson(path.join(root, KIND_DIRS[kind], name, 'meta.json'))
      if (meta && typeof meta === 'object' && meta.id === name && meta.kind === kind) items.push(meta)
    }
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return items
  }

  /** Every well-formed item, newest first. */
  async function all(kind) {
    if (kind !== undefined) {
      if (!KIND_DIRS[kind]) throw new OpError('invalid-kind', `未知条目类型：${String(kind)}`)
      return await listKind(kind)
    }
    const items = []
    for (const k of Object.keys(KIND_DIRS)) items.push(...await listKind(k))
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return items
  }

  const find = async id => {
    if (typeof id !== 'string' || !/^[a-z]+-[a-z0-9-]+$/.test(id)) return null
    const kind = Object.keys(ID_PREFIX).find(k => id.startsWith(`${ID_PREFIX[k]}-`))
    if (kind === undefined) return null
    return (await listKind(kind)).find(item => item.id === id) ?? null
  }

  async function require(id) {
    const item = await find(id)
    if (!item) throw new OpError('not-found', `找不到条目：${String(id)}`)
    return item
  }

  async function writeMeta(item) {
    item.updatedAt = nowIso()
    await ensureDir(dirOf(item))
    await writeJson(path.join(dirOf(item), 'meta.json'), item)
    return item
  }

  async function save(item) {
    return await enqueue(item.id, () => writeMeta(item))
  }

  async function create(kind, fields = {}) {
    if (!KIND_DIRS[kind]) throw new OpError('invalid-kind', `未知条目类型：${String(kind)}`)
    await ensure()
    const item = {
      id: newId(ID_PREFIX[kind]),
      kind,
      title: '',
      company: '',
      role: '',
      tags: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
      source: null,
      extraction: { status: 'none', method: '', chars: 0, note: '' },
      docs: {},
      status: kind === 'resume' ? 'pending' : kind === 'jd' ? 'pending' : kind === 'interview' ? 'imported' : 'active',
      stats: null,
      ...fields,
    }
    return await enqueue(item.id, () => writeMeta(item))
  }

  async function writeDoc(item, key, text) {
    const file = DOCS[item.kind]?.[key]
    if (!file) throw new OpError('invalid-doc', `${item.kind} 不支持文档 ${String(key)}`)
    return await enqueue(item.id, async () => {
      const target = path.join(dirOf(item), file)
      await writeText(target, text)
      item.docs = { ...item.docs, [key]: { file, chars: text.length, updatedAt: nowIso() } }
      await writeMeta(item)
      return { file, path: target }
    })
  }

  async function readDoc(item, key) {
    const info = item.docs?.[key]
    if (!info) return null
    try {
      return await fs.readFile(path.join(dirOf(item), info.file), 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  async function remove(item) {
    await enqueue(item.id, async () => {
      await fs.rm(dirOf(item), { recursive: true, force: true })
    })
  }

  /** Wait for queued writes of an item (used before deleting or by tests). */
  async function flush(itemId) {
    const pending = queues.get(itemId)
    if (pending) await pending.catch(() => {})
  }

  return { root, dirOf, fileOf, ensure, all, find, require, create, save, writeDoc, readDoc, remove, flush }
}
