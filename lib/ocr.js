/** Local macOS Vision OCR for JD screenshots: compiles a small helper once and caches the binary. */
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

async function ensureBinary() {
  if (process.platform !== 'darwin') throw new Error('图片 OCR 目前仅支持 macOS')
  if (binaryPromise !== null) return await binaryPromise
  binaryPromise = (async () => {
    const hash = createHash('sha256').update(await fs.readFile(SOURCE)).digest('hex').slice(0, 12)
    const binary = path.join(os.tmpdir(), `dsh-interview-workbench-ocr-${hash}`)
    try {
      await fs.access(binary)
      return binary
    } catch {
      // Compile below.
    }
    try {
      await fs.access(COMPILER)
    } catch {
      throw new Error('找不到 clang，请先安装 Xcode Command Line Tools 后重试')
    }
    const temp = `${binary}.${process.pid}.${Date.now()}.tmp`
    try {
      await run(COMPILER, [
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

/**
 * Run local OCR on one image file.
 * @param {string} file - absolute image path.
 * @returns {Promise<{status: 'ok'|'failed', method: string, text: string, note: string}>}
 */
export async function extractImageText(file) {
  try {
    const binary = await ensureBinary()
    const { stdout } = await run(binary, [file], { maxBuffer: MAX_BUFFER, timeout: 120000, encoding: 'utf8' })
    const text = String(stdout ?? '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(line => line.replace(/[ \t]+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    if (text === '') {
      return { status: 'failed', method: 'vision-ocr', text: '', note: '图片中没有识别到文字，请换一张清晰的 JD 截图或直接粘贴文本' }
    }
    return { status: 'ok', method: 'vision-ocr', text, note: '' }
  } catch (error) {
    return { status: 'failed', method: 'vision-ocr', text: '', note: `图片 OCR 失败：${error instanceof Error ? error.message : String(error)}` }
  }
}
