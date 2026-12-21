/** Local single-file upload sessions: tokenized temp files written by a streaming HTTP route. */
import { randomBytes } from 'node:crypto'
import { createWriteStream, promises as fs, rmSync } from 'node:fs'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { OpError, ensureDir } from './util.js'

const TOKEN = /^[a-f0-9]{32}$/
const TTL_MS = 30 * 60 * 1000
const RESULT_TTL_MS = 15 * 60 * 1000
const SWEEP_INTERVAL_MS = 60 * 1000

/**
 * @param {{dir: string, maxDocBytes: number, maxAudioBytes: number}} options
 */
export function createUploadManager({ dir, maxDocBytes, maxAudioBytes }) {
  const sessions = new Map()
  let initPromise = null
  let timer = null

  async function removeTemp(session) {
    try {
      await fs.rm(session.tempDir, { recursive: true, force: true })
    } catch {
      // Best-effort cleanup; leftovers are removed on the next process start.
    }
  }

  function sweep() {
    const now = Date.now()
    for (const [id, session] of sessions) {
      if (session.expiresAt > now) continue
      if (session.state !== 'consumed') void removeTemp(session)
      sessions.delete(id)
    }
  }

  async function ensureReady() {
    if (initPromise === null) {
      initPromise = (async () => {
        await ensureDir(dir)
        // A new plugin process has no live sessions: drop whatever a previous process left behind.
        try {
          for (const name of await fs.readdir(dir)) {
            await fs.rm(path.join(dir, name), { recursive: true, force: true })
          }
        } catch {
          // An unreadable directory surfaces on the first upload attempt.
        }
        timer = setInterval(sweep, SWEEP_INTERVAL_MS)
        timer.unref?.()
      })()
    }
    return await initPromise
  }

  /**
   * Reserve one upload token for a single file.
   * @param {{kind: string, filename: string, size: number, ext: string}} input
   */
  async function create({ kind, filename, size, ext }) {
    await ensureReady()
    const limit = kind === 'audio' ? maxAudioBytes : maxDocBytes
    if (!Number.isFinite(size) || size <= 0) throw new OpError('invalid-size', '文件大小无效')
    if (size > limit) throw new OpError('file-too-large', `文件超过大小上限（${Math.round(limit / 1048576)} MB）`)
    try {
      const stat = await fs.statfs(dir)
      const free = Number(stat.bavail) * Number(stat.bsize)
      if (Number.isFinite(free) && free < size + 64 * 1024 * 1024) {
        throw new OpError('insufficient-space', '磁盘可用空间不足，无法接收这个文件')
      }
    } catch (error) {
      if (error instanceof OpError) throw error
      // statfs is unavailable on some platforms; the write still fails cleanly on ENOSPC.
    }
    const id = randomBytes(16).toString('hex')
    const tempDir = path.join(dir, id)
    const tempPath = path.join(tempDir, filename)
    const item = {
      id, kind, filename, ext, size, maxBytes: limit, tempDir, tempPath,
      state: 'pending', bytes: 0, createdAt: Date.now(), expiresAt: Date.now() + TTL_MS,
      cancelled: false, abort: null, result: null,
    }
    await ensureDir(tempDir)
    sessions.set(id, item)
    return view(item)
  }

  function view(item) {
    return {
      uploadId: item.id,
      url: `/interview-workbench/upload/${item.id}`,
      maxBytes: item.maxBytes,
      expiresAt: new Date(item.expiresAt).toISOString(),
    }
  }

  function get(id) {
    const item = sessions.get(id)
    if (!item) return null
    if (item.expiresAt <= Date.now()) {
      if (item.state !== 'consumed') void removeTemp(item)
      sessions.delete(id)
      return null
    }
    return item
  }

  async function cancel(id) {
    const item = get(id)
    if (!item || item.state === 'consumed') return false
    item.cancelled = true
    try { item.abort?.() } catch { /* request already closed */ }
    await removeTemp(item)
    sessions.delete(id)
    return true
  }

  /** Keep only the import result for a short retry window, and remove the temp files. */
  async function complete(item, result) {
    await removeTemp(item)
    item.state = 'consumed'
    item.result = result
    item.abort = null
    item.expiresAt = Date.now() + RESULT_TTL_MS
  }

  function dispose() {
    if (timer) clearInterval(timer)
    timer = null
    for (const item of sessions.values()) {
      if (item.state === 'consumed') continue
      try { item.abort?.() } catch { /* ignore */ }
      try { rmSync(item.tempDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
    sessions.clear()
  }

  const sendJson = (res, status, body, headers = {}) => {
    if (res.writableEnded || res.destroyed) return
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers })
    res.end(JSON.stringify(body))
  }
  const failBody = (code, message) => ({ ok: false, error: { code, message } })

  /**
   * Streaming PUT handler for `/interview-workbench/upload/<token>`.
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {{principal?: {kind?: string}} | undefined} peer
   */
  async function handleUpload(req, res, peer) {
    if (peer?.principal?.kind !== 'owner') return sendJson(res, 403, failBody('forbidden', '只有本机所有者可以上传文件。'))
    if (req.method !== 'PUT') return sendJson(res, 405, failBody('method-not-allowed', '只支持 PUT 上传。'), { allow: 'PUT' })

    let id = ''
    try {
      const parts = new URL(req.url ?? '/', 'http://localhost').pathname.split('/')
      id = decodeURIComponent(parts[parts.length - 1] ?? '')
    } catch {
      return sendJson(res, 400, failBody('bad-request', '上传地址无效。'))
    }
    if (!TOKEN.test(id)) return sendJson(res, 404, failBody('upload-not-found', '上传地址无效或已过期。'))
    const item = get(id)
    if (!item) return sendJson(res, 404, failBody('upload-not-found', '上传地址无效或已过期。'))
    if (item.state !== 'pending') {
      const message = item.state === 'uploading' ? '这个上传正在进行中。' : '这个上传已经结束。'
      return sendJson(res, 409, failBody('upload-conflict', message))
    }

    const headerLength = req.headers['content-length']
    if (headerLength !== undefined) {
      const declared = Number(headerLength)
      if (!Number.isFinite(declared) || declared !== item.size) {
        return sendJson(res, 400, failBody('size-mismatch', '上传内容大小与声明的文件大小不一致。'))
      }
    }

    item.state = 'uploading'
    item.abort = () => { try { req.destroy(new Error('upload cancelled')) } catch { /* ignore */ } }
    const counter = new Transform({
      transform(chunk, _encoding, callback) {
        if (item.cancelled) return callback(new Error('上传已取消。'))
        item.bytes += chunk.length
        if (item.bytes > item.size) {
          const error = new OpError('file-too-large', '上传内容超过声明的大小。')
          error.status = 413
          return callback(error)
        }
        callback(null, chunk)
      },
    })
    const sink = createWriteStream(item.tempPath, { flags: 'wx' })
    try {
      await pipeline(req, counter, sink)
      if (item.bytes !== item.size) {
        const error = new OpError('size-mismatch', '上传内容不完整。')
        error.status = 400
        throw error
      }
      item.state = 'done'
      item.abort = null
      item.expiresAt = Date.now() + TTL_MS
      sendJson(res, 200, { ok: true, bytes: item.bytes })
    } catch (error) {
      await removeTemp(item)
      if (sessions.get(id) === item) sessions.delete(id)
      const status = error instanceof OpError && error.status ? error.status : (item.cancelled ? 409 : 400)
      sendJson(res, status, failBody(error instanceof OpError ? error.code : 'upload-failed', error instanceof Error ? error.message : String(error)))
    }
  }

  return { create, get, cancel, complete, handleUpload, dispose, ensureReady }
}
