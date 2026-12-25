/**
 * Move the `moov` atom ahead of `mdat` in MP4/M4A files (faststart) without re-encoding.
 * Phones and recorders often write `moov` at the end; browsers then may need the whole file
 * before they can seek. Rewriting top-level boxes and patching chunk offsets makes Range
 * seeking work immediately.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'

const FASTSTART_EXTENSIONS = new Set(['.m4a', '.mp4', '.m4v', '.mov', '.3gp'])
const CONTAINER_TYPES = new Set([
  'moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'mvex', 'moof', 'traf', 'mfra', 'udta',
])
const CHUNK_SIZE = 1024 * 1024

export const supportsFaststart = file => FASTSTART_EXTENSIONS.has(path.extname(file).toLowerCase())

async function readExact(fh, buffer, length, position) {
  let done = 0
  while (done < length) {
    const { bytesRead } = await fh.read(buffer, done, length - done, position + done)
    if (bytesRead <= 0) throw new Error('unexpected end of file')
    done += bytesRead
  }
}

async function readBoxHeader(fh, offset, fileSize) {
  if (offset + 8 > fileSize) return null
  const head = Buffer.alloc(16)
  const { bytesRead } = await fh.read(head, 0, Math.min(16, fileSize - offset), offset)
  if (bytesRead < 8) return null
  let size = head.readUInt32BE(0)
  const type = head.toString('latin1', 4, 8)
  let headerSize = 8
  if (size === 1) {
    if (bytesRead < 16) return null
    const high = head.readUInt32BE(8)
    const low = head.readUInt32BE(12)
    size = high * 0x100000000 + low
    headerSize = 16
  } else if (size === 0) {
    size = fileSize - offset
  }
  if (!Number.isSafeInteger(size) || size < headerSize || offset + size > fileSize) return null
  return { type, start: offset, size, headerSize, end: offset + size }
}

async function listTopLevelBoxes(fh, fileSize) {
  const boxes = []
  let offset = 0
  while (offset < fileSize) {
    const box = await readBoxHeader(fh, offset, fileSize)
    if (box === null) return null
    boxes.push(box)
    offset = box.end
  }
  return boxes
}

async function writeAll(fh, buffer, length) {
  let done = 0
  while (done < length) {
    const { bytesWritten } = await fh.write(buffer, done, length - done)
    if (bytesWritten <= 0) throw new Error('failed to write file')
    done += bytesWritten
  }
}

async function copyRange(source, target, start, size) {
  const buffer = Buffer.allocUnsafe(Math.min(CHUNK_SIZE, size))
  let left = size
  let position = start
  while (left > 0) {
    const want = Math.min(buffer.length, left)
    await readExact(source, buffer, want, position)
    await writeAll(target, buffer, want)
    position += want
    left -= want
  }
}

function patchChunkOffsets(moov, headerSize, mdats) {
  const remap = offset => {
    for (const mdat of mdats) {
      if (offset >= mdat.oldStart && offset < mdat.oldEnd) return offset + (mdat.newStart - mdat.oldStart)
    }
    return offset
  }
  let patched = 0

  const walk = (start, end) => {
    let p = start
    while (p + 8 <= end) {
      let size = moov.readUInt32BE(p)
      const type = moov.toString('latin1', p + 4, p + 8)
      let header = 8
      if (size === 1) {
        if (p + 16 > end) break
        size = moov.readUInt32BE(p + 8) * 0x100000000 + moov.readUInt32BE(p + 12)
        header = 16
      } else if (size === 0) {
        size = end - p
      }
      if (size < header || p + size > end) break
      if (type === 'stco' || type === 'co64') {
        const count = moov.readUInt32BE(p + header + 4)
        const base = p + header + 8
        const entrySize = type === 'stco' ? 4 : 8
        if (base + count * entrySize <= p + size) {
          for (let i = 0; i < count; i++) {
            const at = base + i * entrySize
            if (type === 'stco') {
              const old = moov.readUInt32BE(at)
              const next = remap(old)
              if (next !== old && next >= 0 && next <= 0xffffffff) {
                moov.writeUInt32BE(next, at)
                patched++
              }
            } else {
              const oldBig = moov.readBigUInt64BE(at)
              const old = Number(oldBig)
              if (Number.isSafeInteger(old)) {
                const next = remap(old)
                if (next !== old && next >= 0) {
                  moov.writeBigUInt64BE(BigInt(next), at)
                  patched++
                }
              }
            }
          }
        }
      } else if (CONTAINER_TYPES.has(type)) {
        walk(p + header, p + size)
      }
      p += size
    }
  }
  walk(headerSize, moov.length)
  return patched
}

/**
 * Rewrite one MP4/M4A file in place so `moov` comes before `mdat`.
 * @param {string} file - absolute file path.
 * @returns {Promise<{optimized: boolean, reason?: string, movedBytes?: number, patchedOffsets?: number}>}
 */
export async function optimizeMp4File(file) {
  if (!supportsFaststart(file)) return { optimized: false, reason: 'unsupported-extension' }
  const info = await fs.stat(file).catch(() => null)
  if (!info || !info.isFile() || info.size < 16) return { optimized: false, reason: 'not-a-file' }
  const fh = await fs.open(file, 'r')
  try {
    const boxes = await listTopLevelBoxes(fh, info.size)
    if (boxes === null) return { optimized: false, reason: 'invalid-boxes' }
    const moovIndex = boxes.findIndex(box => box.type === 'moov')
    if (moovIndex < 0) return { optimized: false, reason: 'no-moov' }
    const firstMdat = boxes.findIndex(box => box.type === 'mdat')
    if (firstMdat < 0) return { optimized: false, reason: 'no-mdat' }
    if (moovIndex < firstMdat) return { optimized: false, reason: 'already-faststart' }
    if (boxes.some(box => box.type === 'moof')) return { optimized: false, reason: 'fragmented-mp4' }

    const moovBox = boxes[moovIndex]
    const leading = boxes.slice(0, firstMdat).filter(box => box.type !== 'moov')
    const rest = boxes.slice(firstMdat).filter(box => box.type !== 'moov')
    const order = [...leading, moovBox, ...rest]
    const newStarts = new Map()
    let position = 0
    for (const box of order) {
      newStarts.set(box, position)
      position += box.size
    }
    const mdats = boxes.filter(box => box.type === 'mdat').map(box => ({
      oldStart: box.start,
      oldEnd: box.end,
      newStart: newStarts.get(box),
    }))
    const moov = Buffer.alloc(moovBox.size)
    await readExact(fh, moov, moov.length, moovBox.start)
    const patchedOffsets = patchChunkOffsets(moov, moovBox.headerSize, mdats)

    const temp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.faststart.tmp`)
    try {
      const out = await fs.open(temp, 'w', info.mode)
      try {
        for (const box of order) {
          if (box === moovBox) await writeAll(out, moov, moov.length)
          else await copyRange(fh, out, box.start, box.size)
        }
      } finally {
        await out.close()
      }
      await fs.rename(temp, file)
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {})
      throw error
    }
    return { optimized: true, movedBytes: moovBox.size, patchedOffsets }
  } finally {
    await fh.close()
  }
}
