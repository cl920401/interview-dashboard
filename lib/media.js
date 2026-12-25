/** Streaming route for an interview's recording, so the panel can play it and seek by timestamp. */
import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'

const PREFIX = '/interview-workbench/media'
const ID = /^iv-[a-z0-9-]+$/
const TYPES = {
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.amr': 'audio/amr',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.caf': 'audio/x-caf',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
}

/** Media type of a recording by extension. */
export const mediaType = file => TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'

/** Resolve one byte range of `size` bytes; `null` means the request cannot be satisfied. */
export function resolveRange(header, size) {
  if (typeof header !== 'string' || header.trim() === '') return { start: 0, end: size - 1, partial: false }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (match[1] === '' && match[2] === '')) return null
  let start
  let end
  if (match[1] === '') {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) return null
  return { start, end, partial: true }
}

/**
 * Serve the recording of one interview record to the owner, with byte-range support.
 * @param {import('node:http').IncomingMessage} req - request for `/interview-workbench/media/<id>`.
 * @param {import('node:http').ServerResponse} res - response to write.
 * @param {{principal?: {kind?: string}} | undefined} peer - admitted peer.
 * @param {{requireItem: (id: string) => Promise<{source?: {path?: string} | null}>}} ops - operations facade.
 */
export async function serveMedia(req, res, peer, ops) {
  const send = (status, headers = {}, body = '') => {
    res.writeHead(status, headers)
    res.end(body)
  }
  const text = { 'content-type': 'text/plain; charset=utf-8' }
  if (peer?.principal?.kind !== 'owner') return send(403, text, 'forbidden')
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { ...text, allow: 'GET, HEAD' }, 'method not allowed')

  let id = ''
  try {
    id = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname.slice(PREFIX.length + 1))
  } catch {
    return send(400, text, 'bad request')
  }
  if (!ID.test(id)) return send(404, text, 'not found')

  let file
  try {
    const item = await ops.requireItem(id)
    file = await ops.resolveSourcePath(item)
    if (typeof file === 'string' && typeof ops.ensureMediaOptimized === 'function') {
      await ops.ensureMediaOptimized(item, file)
    }
  } catch {
    return send(404, text, 'not found')
  }
  if (typeof file !== 'string' || file === '') return send(404, text, 'not found')
  const info = await fs.stat(file).catch(() => null)
  if (!info || !info.isFile()) return send(404, text, 'not found')

  const size = info.size
  const base = {
    'content-type': mediaType(file),
    'accept-ranges': 'bytes',
    // Recordings can be deleted or replaced; never keep a copy in a shared or long-lived cache.
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
  }
  if (size === 0) return send(200, { ...base, 'content-length': 0 })
  const range = resolveRange(req.headers.range, size)
  if (range === null) return send(416, { ...base, 'content-range': `bytes */${size}` })
  const headers = {
    ...base,
    'content-length': range.end - range.start + 1,
    ...(range.partial ? { 'content-range': `bytes ${range.start}-${range.end}/${size}` } : {}),
  }
  res.writeHead(range.partial ? 206 : 200, headers)
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file, { start: range.start, end: range.end })
  stream.on('error', () => { res.destroy() })
  res.on('close', () => { stream.destroy() })
  stream.pipe(res)
}

/**
 * Register the media route when a web server exists.
 * @param {any} ctx - Host context.
 * @param {object} ops - operations facade.
 * @returns the injection fiber, whose failure is recorded on `ops` and logged instead of thrown.
 */
export function registerMediaRoute(ctx, ops) {
  const fiber = ctx.inject(['webServer'], (c) => {
    const dispose = c.webServer.register({
      kind: 'prefix',
      path: PREFIX,
      handler: (req, res, peer) => serveMedia(req, res, peer, ops),
    })
    return c.effect(() => {
      ops.setMedia({ state: 'registered', error: null })
      return () => {
        ops.setMedia({ state: 'pending', error: null })
        dispose()
      }
    }, 'interview-workbench: media route')
  })
  if (fiber !== undefined && fiber !== null && typeof fiber.then === 'function') {
    fiber.then(undefined, (error) => {
      const message = error instanceof Error ? error.message : String(error)
      ops.setMedia({ state: 'failed', error: message })
      ctx.logger?.warn?.('interview-workbench: media route registration failed: %s', message)
    })
  }
  return fiber
}

/**
 * Register the streaming single-file upload route when a web server exists.
 * @param {any} ctx - Host context.
 * @param {object} ops - operations facade exposing handleUploadRequest.
 * @returns the injection fiber, whose failure is logged instead of thrown.
 */
export function registerUploadRoute(ctx, ops) {
  const fiber = ctx.inject(['webServer'], (c) => {
    const dispose = c.webServer.register({
      kind: 'prefix',
      path: '/interview-workbench/upload',
      handler: (req, res, peer) => ops.handleUploadRequest(req, res, peer),
    })
    return c.effect(() => () => { dispose() }, 'interview-workbench: upload route')
  })
  if (fiber !== undefined && fiber !== null && typeof fiber.then === 'function') {
    fiber.then(undefined, (error) => {
      const message = error instanceof Error ? error.message : String(error)
      ctx.logger?.warn?.('interview-workbench: upload route registration failed: %s', message)
    })
  }
  return fiber
}
