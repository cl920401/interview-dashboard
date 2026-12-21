/** Shared helpers for the interview coach Host half. */
import { createHash, randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** A failure with a stable code the RPC and tool layers can report verbatim. */
export class OpError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'OpError'
    this.code = code
    this.details = details
  }
}

/** Throw a coded operation failure. */
export function fail(code, message, details = {}) {
  throw new OpError(code, message, details)
}

/** Expand a leading `~` and reject empty paths. */
export function expandHome(input) {
  if (typeof input !== 'string' || input.trim() === '') fail('invalid-path', '路径不能为空')
  const value = input.trim()
  if (value === '~') return os.homedir()
  return value.startsWith('~/') ? path.join(os.homedir(), value.slice(2)) : value
}

/** Time-ordered identifier with a kind prefix. */
export function newId(prefix) {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `${prefix}-${day}-${randomBytes(3).toString('hex')}`
}

/** Filesystem-safe slug that keeps CJK letters and digits. */
export function slugify(text, max = 48) {
  const cleaned = String(text ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned.slice(0, max) || 'item'
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true })
}

/** Read JSON, answering null for a missing file. */
export async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

/** Write a file through a temporary sibling so readers never see a partial file. */
export async function writeFileAtomic(file, data) {
  await ensureDir(path.dirname(file))
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`
  await fs.writeFile(tmp, data)
  await fs.rename(tmp, file)
}

export const writeJson = (file, value) => writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`)
export const writeText = (file, text) => writeFileAtomic(file, text)

export async function sha256File(file) {
  return createHash('sha256').update(await fs.readFile(file)).digest('hex')
}

/** `HH:MM:SS` for a duration in seconds. */
export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map(v => String(v).padStart(2, '0')).join(':')
}

/** `HH:MM:SS.mmm` for a timestamp in seconds. */
export function formatTimestamp(seconds) {
  const value = Math.max(0, Number(seconds) || 0)
  const whole = Math.floor(value)
  const ms = Math.round((value - whole) * 1000)
  return `${formatDuration(whole)}.${String(ms).padStart(3, '0')}`
}

/** Trimmed string or empty. */
export function str(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Trimmed non-empty strings, bounded in count and length. */
export function strList(value, max = 20) {
  if (!Array.isArray(value)) return []
  return value
    .filter(v => typeof v === 'string' && v.trim() !== '')
    .map(v => v.trim().slice(0, 60))
    .slice(0, max)
}

/** Bounded integer with a fallback. */
export function int(value, fallback, min, max) {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback
  return Math.min(max, Math.max(min, n))
}

export const nowIso = () => new Date().toISOString()
