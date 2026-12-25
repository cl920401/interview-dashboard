/** Decode a recording to 16 kHz mono PCM16, split it at quiet gaps, and wrap chunks as canonical WAV. */
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const SAMPLE_RATE = 16000
export const BYTES_PER_SECOND = 32000
const FRAME_SAMPLES = 320 // 0.02 s
const PCM_SUBFORMAT_GUID = Buffer.from([0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71])

/**
 * Decode any supported recording into raw PCM16LE samples (16 kHz, mono).
 * @param {string} file - source recording.
 * @param {{workDir?: string, platform?: NodeJS.Platform, afconvertPath?: string, ffmpegPath?: string}} [options] - scratch directory and test/config overrides.
 * @returns {Promise<Buffer>} PCM bytes; length is always even.
 */
export async function decodeToPcm16k(file, options = {}) {
  if (path.extname(file).toLowerCase() === '.wav') {
    const direct = pcmFromWav(await fs.readFile(file))
    if (direct) return direct
  }
  const dir = options.workDir ?? path.join(os.tmpdir(), 'dsh-interview-workbench')
  await fs.mkdir(dir, { recursive: true })
  const out = path.join(dir, `decode-${randomBytes(6).toString('hex')}.wav`)
  const platform = options.platform ?? process.platform
  try {
    let afError = null
    if (platform === 'darwin') {
      try {
        await run(options.afconvertPath ?? '/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', '-o', out, file], { maxBuffer: 1 << 26 })
      } catch (error) {
        afError = error
      }
    }
    if (afError !== null || platform !== 'darwin') {
      try {
        await run(options.ffmpegPath ?? 'ffmpeg', ['-y', '-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', out], { maxBuffer: 1 << 26 })
      } catch (error) {
        if (error && error.code === 'ENOENT') {
          if (afError !== null) throw afError
          const hint = platform === 'linux'
            ? 'Ubuntu/Debian 请执行 sudo apt-get install -y ffmpeg'
            : '请安装 ffmpeg 并确保它在 PATH 中'
          throw new Error(`未找到音频解码工具 ffmpeg。${hint}。16 kHz 单声道 WAV 文件无需 ffmpeg 即可直接转写。`)
        }
        throw error
      }
    }
    const pcm = pcmFromWav(await fs.readFile(out))
    if (!pcm) throw new Error('转换结果不是 16 kHz 单声道 PCM16')
    return pcm
  } finally {
    await fs.rm(out, { force: true })
  }
}

/** Extract PCM16 samples from a 16 kHz mono WAV, or null when the format differs. */
function pcmFromWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null
  let offset = 12
  let format = null
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4)
    const size = buf.readUInt32LE(offset + 4)
    const body = offset + 8
    if (id === 'fmt ' && size >= 16) {
      const tag = buf.readUInt16LE(body)
      // macOS afconvert writes WAVE_FORMAT_EXTENSIBLE (0xfffe) for PCM16 output.
      const pcmGuid = tag === 0xfffe && size >= 40
        && buf.readUInt32LE(body + 24) === 1
        && buf.subarray(body + 28, body + 40).equals(PCM_SUBFORMAT_GUID)
      format = {
        pcm: tag === 1 || pcmGuid,
        channels: buf.readUInt16LE(body + 2),
        rate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      }
    } else if (id === 'data') {
      if (!format || !format.pcm || format.channels !== 1 || format.rate !== SAMPLE_RATE || format.bits !== 16) return null
      const end = Math.min(buf.length, body + size)
      return buf.subarray(body, end - ((end - body) % 2))
    }
    offset = body + size + (size % 2)
  }
  return null
}

/**
 * Split PCM into chunks of about `chunkSeconds`, cutting at the quietest gap near the target length.
 * @param {Buffer} pcm - PCM16LE samples.
 * @param {{chunkSeconds?: number, maxChunkSeconds?: number}} [options] - target and hard maximum length.
 * @returns {{index: number, startFrame: number, endFrame: number, startSeconds: number, endSeconds: number, boundary: string}[]}
 */
export function planChunks(pcm, options = {}) {
  const target = clamp(options.chunkSeconds ?? 20, 4, 60)
  const max = clamp(options.maxChunkSeconds ?? Math.max(24, target + 4), target, 90)
  const searchFrom = Math.max(1, target - 2)
  const minGapFrames = 6 // 0.12 s
  const frameCount = Math.floor(pcm.length / 2 / FRAME_SAMPLES)
  if (frameCount === 0) return []

  const rms = new Float32Array(frameCount)
  for (let f = 0; f < frameCount; f++) {
    let sum = 0
    const base = f * FRAME_SAMPLES * 2
    for (let i = 0; i < FRAME_SAMPLES; i++) {
      const sample = pcm.readInt16LE(base + i * 2)
      sum += sample * sample
    }
    rms[f] = Math.sqrt(sum / FRAME_SAMPLES)
  }

  const targetFrames = Math.round(target * SAMPLE_RATE / FRAME_SAMPLES)
  const maxFrames = Math.round(max * SAMPLE_RATE / FRAME_SAMPLES)
  const fromFrames = Math.round(searchFrom * SAMPLE_RATE / FRAME_SAMPLES)

  const chunks = []
  let pos = 0
  while (pos < frameCount) {
    if (frameCount - pos <= maxFrames) {
      chunks.push({ start: pos, end: frameCount, boundary: 'end' })
      break
    }
    const from = pos + fromFrames
    const to = pos + maxFrames
    const window = Array.from(rms.subarray(from, to)).sort((a, b) => a - b)
    const median = window[Math.floor(window.length / 2)] ?? 0
    const threshold = Math.max(65, Math.min(400, median * 0.2))

    let best = null
    let runStart = -1
    let peak = 0
    for (let f = from; f <= to; f++) {
      const quiet = f < to && rms[f] < threshold
      if (quiet) {
        if (runStart < 0) { runStart = f; peak = 0 }
        peak = Math.max(peak, rms[f])
      } else if (runStart >= 0) {
        if (f - runStart >= minGapFrames && (best === null || peak < best.peak)) best = { end: f, peak }
        runStart = -1
      }
    }
    const end = best === null ? to : best.end
    chunks.push({ start: pos, end, boundary: best === null ? 'hard' : 'low-rms-gap' })
    pos = end
  }

  return chunks.map((chunk, index) => ({
    index,
    startFrame: chunk.start * FRAME_SAMPLES,
    endFrame: chunk.end * FRAME_SAMPLES,
    startSeconds: chunk.start * FRAME_SAMPLES / SAMPLE_RATE,
    endSeconds: chunk.end * FRAME_SAMPLES / SAMPLE_RATE,
    boundary: chunk.boundary,
  }))
}

/** Wrap PCM16LE samples in the canonical 16 kHz mono WAV header the recognizer requires. */
export function buildWav(pcm) {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(SAMPLE_RATE, 24)
  header.writeUInt32LE(BYTES_PER_SECOND, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

function clamp(value, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}
