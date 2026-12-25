/** Local OCR for JD screenshots: macOS Vision when available, otherwise the Tesseract CLI (Linux/Ubuntu, Windows). */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const SOURCE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ocr-jd.m')
const COMPILER = '/usr/bin/clang'
const MAX_BUFFER = 16 * 1024 * 1024
let binaryPromise = null

function normalizeOcrText(raw) {
  return String(raw ?? '')
    .replace(/\f/g, '\n')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function ensureVisionBinary(options = {}) {
  if (binaryPromise !== null) return await binaryPromise
  const compiler = options.compilerPath ?? COMPILER
  binaryPromise = (async () => {
    const hash = createHash('sha256').update(await fs.readFile(SOURCE)).digest('hex').slice(0, 12)
    const binary = path.join(options.tmpDir ?? os.tmpdir(), `dsh-interview-workbench-ocr-${hash}`)
    try {
      await fs.access(binary)
      return binary
    } catch {
      // Compile below.
    }
    try {
      await fs.access(compiler)
    } catch {
      throw new Error('找不到 clang，请先安装 Xcode Command Line Tools 后重试')
    }
    const temp = `${binary}.${process.pid}.${Date.now()}.tmp`
    try {
      await run(compiler, [
        '-fobjc-arc', '-framework', 'Foundation', '-framework', 'Vision',
        '-framework', 'ImageIO', '-framework', 'CoreGraphics', '-o', temp, SOURCE,
      ], { maxBuffer: MAX_BUFFER, timeout: 120000 })
      try {
        await fs.rename(temp, binary)
      } catch (error) {
        await fs.rm(temp, { force: true }).catch(() => {})
        try { await fs.access(binary) } catch { throw error }
      }
      return binary
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {})
      throw error
    }
  })()
  try {
    return await binaryPromise
  } catch (error) {
    binaryPromise = null
    throw error
  }
}

async function extractWithVision(file, options = {}) {
  try {
    const binary = await ensureVisionBinary(options)
    const { stdout } = await run(binary, [file], { maxBuffer: MAX_BUFFER, timeout: 120000, encoding: 'utf8' })
    const text = normalizeOcrText(stdout)
    if (text === '') {
      return { status: 'failed', method: 'vision-ocr', text: '', note: '图片中没有识别到文字，请换一张清晰的 JD 截图或直接粘贴文本' }
    }
    return { status: 'ok', method: 'vision-ocr', text, note: '' }
  } catch (error) {
    return { status: 'failed', method: 'vision-ocr', text: '', note: `图片 OCR 失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** Parse language codes from `tesseract --list-langs` output. */
export function parseTesseractLanguages(output) {
  return new Set(
    String(output ?? '')
      .replace(/\r/g, '')
      .split('\n')
      .map(line => line.trim())
      .filter(line => /^[A-Za-z0-9_]+$/.test(line) && line !== 'List'),
  )
}

function pickTesseractLanguages(available) {
  const chosen = []
  if (available.has('chi_sim')) chosen.push('chi_sim')
  else if (available.has('chi_tra')) chosen.push('chi_tra')
  if (available.has('eng')) chosen.push('eng')
  return chosen
}

async function extractWithTesseract(file, options = {}) {
  const command = options.tesseractPath ?? 'tesseract'
  const platform = options.platform ?? process.platform
  try {
    try {
      await run(command, ['--version'], { maxBuffer: MAX_BUFFER, timeout: 15000 })
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        const hint = platform === 'linux'
          ? 'Ubuntu/Debian 请执行 sudo apt-get install -y tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-eng'
          : '请安装 Tesseract OCR 及 chi_sim、eng 语言包'
        throw new Error(`未找到 tesseract。${hint}，或直接粘贴 JD 文本`)
      }
      throw error
    }
    let available = new Set()
    try {
      const listed = await run(command, ['--list-langs'], { maxBuffer: MAX_BUFFER, timeout: 15000, encoding: 'utf8' })
      available = parseTesseractLanguages(`${listed.stdout ?? ''}\n${listed.stderr ?? ''}`)
    } catch (error) {
      // Some Tesseract builds return a non-zero status while still printing the language list.
      available = parseTesseractLanguages(`${error?.stdout ?? ''}\n${error?.stderr ?? ''}`)
    }
    const languages = pickTesseractLanguages(available)
    if (languages.length === 0) {
      throw new Error('Tesseract 缺少中文/英文语言包，请安装 tesseract-ocr-chi-sim 和 tesseract-ocr-eng')
    }
    const { stdout } = await run(command, [file, 'stdout', '-l', languages.join('+')], {
      maxBuffer: MAX_BUFFER, timeout: 120000, encoding: 'utf8',
    })
    const text = normalizeOcrText(stdout)
    if (text === '') {
      return { status: 'failed', method: 'tesseract-ocr', text: '', note: '图片中没有识别到文字，请换一张清晰的 JD 截图或直接粘贴文本' }
    }
    return { status: 'ok', method: 'tesseract-ocr', text, note: '' }
  } catch (error) {
    return { status: 'failed', method: 'tesseract-ocr', text: '', note: `图片 OCR 失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * Run local OCR on one image file.
 * @param {string} file - absolute image path.
 * @param {{platform?: NodeJS.Platform, compilerPath?: string, tesseractPath?: string, tmpDir?: string}} [options] - test/config overrides.
 * @returns {Promise<{status: 'ok'|'failed', method: string, text: string, note: string}>}
 */
export async function extractImageText(file, options = {}) {
  const platform = options.platform ?? process.platform
  if (platform === 'darwin') return await extractWithVision(file, options)
  return await extractWithTesseract(file, options)
}
