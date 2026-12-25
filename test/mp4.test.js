import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { optimizeMp4File, supportsFaststart } from '../lib/mp4.js'

function box(type, payload) {
  const out = Buffer.alloc(8 + payload.length)
  out.writeUInt32BE(out.length, 0)
  out.write(type, 4, 'latin1')
  payload.copy(out, 8)
  return out
}

function u32(value) {
  const out = Buffer.alloc(4)
  out.writeUInt32BE(value, 0)
  return out
}

function topBoxes(buf) {
  const boxes = []
  let p = 0
  while (p + 8 <= buf.length) {
    const size = buf.readUInt32BE(p)
    boxes.push({ type: buf.toString('latin1', p + 4, p + 8), start: p, size })
    p += size
  }
  return boxes
}

test('optimizeMp4File moves moov before mdat and patches stco offsets', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-studio-mp4-'))
  const file = path.join(dir, 'recording.m4a')
  const ftyp = box('ftyp', Buffer.from('M4A \0\0\0\0M4A isom', 'latin1'))
  const media = Buffer.from(Array.from({ length: 96 }, (_, i) => i))
  const mdat = box('mdat', media)
  const oldPayloadStart = ftyp.length + 8
  const stco = box('stco', Buffer.concat([u32(0), u32(2), u32(oldPayloadStart), u32(oldPayloadStart + 32)]))
  const moov = box('moov', box('trak', box('mdia', box('minf', box('stbl', stco)))))
  const original = Buffer.concat([ftyp, mdat, moov])
  await fs.writeFile(file, original)
  assert.equal(supportsFaststart(file), true)
  assert.equal(supportsFaststart(path.join(dir, 'recording.jpg')), false)

  const result = await optimizeMp4File(file)
  assert.equal(result.optimized, true)
  const optimized = await fs.readFile(file)
  const boxes = topBoxes(optimized)
  assert.deepEqual(boxes.map(item => item.type), ['ftyp', 'moov', 'mdat'])
  const moovBox = boxes[1]
  const mdatBox = boxes[2]
  const stcoAt = optimized.indexOf(Buffer.from('stco', 'latin1')) - 4
  assert.ok(stcoAt > moovBox.start)
  const newEntry0 = optimized.readUInt32BE(stcoAt + 16)
  const newEntry1 = optimized.readUInt32BE(stcoAt + 20)
  assert.equal(newEntry0, mdatBox.start + 8)
  assert.equal(newEntry1, mdatBox.start + 8 + 32)
  assert.deepEqual(optimized.subarray(mdatBox.start + 8, mdatBox.start + 8 + media.length), media)

  const again = await optimizeMp4File(file)
  assert.equal(again.optimized, false)
  assert.equal(again.reason, 'already-faststart')
  assert.deepEqual(await fs.readFile(file), optimized)
})
