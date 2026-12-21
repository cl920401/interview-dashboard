/** Text extraction for imported documents: plain text, DOCX (pure JS), PDF (PDFKit, then pypdf). */
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { inflateRawSync } from 'node:zlib'

const run = promisify(execFile)
const MAX_TEXT_BYTES = 16 * 1024 * 1024
const MAX_OUTPUT = 64 * 1024 * 1024

const TEXT_EXTENSIONS = new Set([
  '.md', '.markdown', '.txt', '.text', '.json', '.jsonl', '.csv', '.tsv',
  '.yaml', '.yml', '.html', '.htm', '.xml', '.log',
])
export const AUDIO_EXTENSIONS = new Set([
  '.m4a', '.mp3', '.wav', '.aac', '.flac', '.ogg', '.opus', '.amr', '.aiff', '.aif', '.caf',
  '.mp4', '.mov', '.mkv', '.webm',
])
export const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tif', '.tiff', '.heic', '.heif',
])
const DOCUMENT_EXTENSIONS = new Set([...TEXT_EXTENSIONS, '.pdf', '.docx', '.doc', '.rtf'])

const JXA_PDF = "ObjC.import('Quartz'); ObjC.import('Foundation'); function run(argv) { var doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0])); if (!doc || doc.isNil()) { return ''; } var out = []; var n = doc.pageCount; for (var i = 0; i < n; i++) { out.push(ObjC.unwrap(doc.pageAtIndex(i).string) || ''); } return out.join('\\n\\n'); }"
const PY_PDF = 'import sys\nfrom pypdf import PdfReader\nr = PdfReader(sys.argv[1])\nsys.stdout.write("\\n\\n".join((p.extract_text() or "") for p in r.pages))\n'

export const isAudioFile = file => AUDIO_EXTENSIONS.has(path.extname(file).toLowerCase())
export const isDocumentFile = file => DOCUMENT_EXTENSIONS.has(path.extname(file).toLowerCase())
export const isImageFile = file => IMAGE_EXTENSIONS.has(path.extname(file).toLowerCase())

/**
 * Extract readable text from one document.
 * @returns {Promise<{status: 'ok'|'failed'|'none', method: string, text: string, note: string}>}
 */
export async function extractText(file, options = {}) {
  const ext = path.extname(file).toLowerCase()
  try {
    if (TEXT_EXTENSIONS.has(ext)) return plain(ext, await readTextFile(file))
    if (ext === '.docx') return docx(await fs.readFile(file))
    if (ext === '.pdf') return await pdf(file, options)
    if (ext === '.doc' || ext === '.rtf') return await textutil(file)
    return { status: 'none', method: 'none', text: '', note: `不支持直接提取文本的格式：${ext || '未知'}` }
  } catch (error) {
    return { status: 'failed', method: ext || 'unknown', text: '', note: error instanceof Error ? error.message : String(error) }
  }
}

async function readTextFile(file) {
  const info = await fs.stat(file)
  if (info.size > MAX_TEXT_BYTES) throw new Error('文件过大，无法作为文本读取')
  return (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '')
}

function plain(ext, text) {
  const body = ext === '.html' || ext === '.htm' || ext === '.xml' ? htmlToText(text) : text
  return { status: 'ok', method: 'plain', text: normalize(body), note: '' }
}

function normalize(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.replace(/[\t ]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function decodeEntities(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    return named[body] ?? whole
  })
}

function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
}

/** Read one entry out of a (non-Zip64) ZIP archive. */
function readZipEntry(buf, name) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('不是有效的 DOCX（ZIP）文件')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('DOCX 中央目录损坏')
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    if (buf.toString('utf8', p + 46, p + 46 + nameLen) === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const data = buf.subarray(start, start + size)
      if (method === 0) return data
      if (method === 8) return inflateRawSync(data)
      throw new Error(`不支持的 DOCX 压缩方式：${String(method)}`)
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return null
}

function docx(buf) {
  const xml = readZipEntry(buf, 'word/document.xml')
  if (xml === null) throw new Error('DOCX 中没有 word/document.xml')
  const text = decodeEntities(
    xml.toString('utf8')
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:tc>/g, '\t')
      .replace(/<[^>]+>/g, ''),
  )
  return { status: 'ok', method: 'docx', text: normalize(text), note: '' }
}

async function textutil(file) {
  const { stdout } = await run('/usr/bin/textutil', ['-convert', 'txt', '-stdout', file], { maxBuffer: MAX_OUTPUT, timeout: 120000 })
  return { status: 'ok', method: 'textutil', text: normalize(stdout), note: '' }
}

/** Share of characters in ranges a real document uses (Latin, CJK, kana, hangul, common punctuation). */
function saneRatio(text) {
  let sane = 0
  let total = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)
    if (cp === 0x0a || cp === 0x09 || cp === 0x20) continue
    total++
    if ((cp >= 0x21 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0x24f)
      || (cp >= 0x2010 && cp <= 0x205e) || (cp >= 0x3000 && cp <= 0x30ff)
      || (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x4e00 && cp <= 0x9fff)
      || (cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0xf900 && cp <= 0xfaff)
      || (cp >= 0xff00 && cp <= 0xffef)) sane++
  }
  return total === 0 ? 1 : sane / total
}

const looksGarbled = text => text.trim().length > 40 && saneRatio(text) < 0.85

function pythonCandidates(options) {
  const list = []
  if (typeof options.pythonPath === 'string' && options.pythonPath !== '') list.push(options.pythonPath)
  const home = process.env.DSH_HOME
  if (home) list.push(path.join(home, 'dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python3'))
  list.push('python3')
  return list
}

async function pdf(file, options) {
  const attempts = []
  if (process.platform === 'darwin') {
    try {
      const { stdout } = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', JXA_PDF, file], { maxBuffer: MAX_OUTPUT, timeout: 180000 })
      attempts.push({ method: 'pdfkit', text: stdout })
    } catch (error) {
      attempts.push({ method: 'pdfkit', text: '', error: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const python of pythonCandidates(options)) {
    try {
      const { stdout } = await run(python, ['-c', PY_PDF, file], { maxBuffer: MAX_OUTPUT, timeout: 180000 })
      attempts.push({ method: 'pypdf', text: stdout })
      break
    } catch (error) {
      attempts.push({ method: 'pypdf', text: '', error: error instanceof Error ? error.message : String(error) })
    }
  }
  const good = attempts.find(a => a.text.trim().length > 0 && !looksGarbled(a.text))
  if (good) return { status: 'ok', method: good.method, text: normalize(good.text), note: '' }
  const best = [...attempts].sort((a, b) => b.text.length - a.text.length)[0]
  if (best === undefined || best.text.trim().length === 0) {
    const why = attempts.map(a => `${a.method}: ${a.error ?? '无文本'}`).join('；')
    return { status: 'failed', method: attempts.map(a => a.method).join('+') || 'none', text: '', note: `PDF 没有可提取的文本层（可能是扫描件）。${why}` }
  }
  return {
    status: 'failed',
    method: best.method,
    text: normalize(best.text),
    note: 'PDF 文本层编码无法可靠解码，提取结果可能乱码；建议由助手读取原件后重新写入原文。',
  }
}
