import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { createOperations } from '../lib/operations.js'
import { extractImageText } from '../lib/ocr.js'

const FIXTURE = path.join(process.cwd(), 'test', 'fixtures', 'jd-sample.png')
const OCR_SKIP = process.platform === 'darwin' ? false : 'real OCR fixture test uses macOS Vision; Linux Tesseract path is covered by test/cross-platform.test.js'

async function makeOps() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-image-jd-'))
  return { dir, ops: createOperations({ config: { dataDir: dir }, getSpeech: () => null }) }
}

test('local OCR reads text from a JD screenshot', { skip: OCR_SKIP }, async () => {
  const result = await extractImageText(FIXTURE)
  assert.equal(result.status, 'ok')
  assert.equal(result.method, 'vision-ocr')
  assert.match(result.text, /招聘高级后端工程师/)
  assert.match(result.text, /MySQL/)
  assert.match(result.text, /Kafka/)
  assert.match(result.text, /消息队列/)

  const missing = await extractImageText(path.join(os.tmpdir(), 'missing-jd-image.png'))
  assert.equal(missing.status, 'failed')
  assert.match(missing.note, /OCR 失败/)
})

test('importing a JD image runs OCR, writes 原文.md and keeps the original image', { skip: OCR_SKIP }, async () => {
  const { ops } = await makeOps()
  const imported = await ops.importJd({ path: FIXTURE, company: '示例公司', role: '高级后端工程师' })
  assert.equal(imported.item.kind, 'jd')
  assert.equal(imported.item.status, 'pending')
  assert.equal(imported.warning, null)
  const stored = await ops.store.require(imported.item.id)
  assert.equal(stored.extraction.status, 'ok')
  assert.equal(stored.extraction.method, 'vision-ocr')
  assert.ok(stored.extraction.chars > 20)

  const text = await ops.store.readDoc(stored, 'text')
  assert.match(text, /^# /)
  assert.match(text, /vision-ocr/)
  assert.match(text, /MySQL/)
  assert.match(text, /Kafka/)
  const copied = path.join(ops.store.dirOf(stored), 'source', 'jd-sample.png')
  assert.deepEqual(await fs.readFile(copied), await fs.readFile(FIXTURE))

  // The extracted text feeds the normal JD analysis flow.
  const saved = await ops.saveDocument({
    id: stored.id, doc: 'analysis', text: '# JD分析\n\n要求 Go、MySQL、Redis、Kafka。',
    summary: { keywords: ['Go', 'MySQL', 'Redis', 'Kafka'], level: '高级', focus: ['高并发'] },
  })
  assert.equal(saved.item.status, 'analyzed')
})

test('JD upload accepts images while non-JD image uploads stay rejected', { skip: OCR_SKIP }, async () => {
  const { ops } = await makeOps()
  const image = await fs.readFile(FIXTURE)
  await assert.rejects(() => ops.uploadBegin({ kind: 'resume', filename: 'resume.png', size: image.length }), /不支持的文件类型/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'notes', filename: 'notes.jpg', size: image.length }), /不支持的文件类型/)

  const begun = await ops.uploadBegin({ kind: 'jd', filename: 'jd截图.png', size: image.length })
  const req = Object.assign(Readable.from([image]), {
    method: 'PUT',
    url: begun.url,
    headers: { 'content-length': String(image.length) },
  })
  let finished = false
  const res = {
    status: null, body: '', writableEnded: false, destroyed: false,
    writeHead(status) { this.status = status },
    end(data) { this.body = data ? data.toString() : ''; this.writableEnded = true; finished = true },
  }
  await ops.handleUploadRequest(req, res, { principal: { kind: 'owner' } })
  assert.equal(finished, true)
  assert.equal(res.status, 200)

  const result = await ops.uploadFinish({ uploadId: begun.uploadId, company: '截图公司', role: '后端' })
  assert.equal(result.item.kind, 'jd')
  const stored = await ops.store.require(result.item.id)
  assert.equal(stored.extraction.method, 'vision-ocr')
  assert.equal(stored.extraction.status, 'ok')
  const text = await ops.store.readDoc(stored, 'text')
  assert.match(text, /招聘高级后端工程师/)
  assert.match(text, /Redis/)
  assert.equal(stored.source.filename, 'jd截图.png')
  const uploadedSource = path.join(ops.store.dirOf(stored), 'source', 'jd截图.png')
  assert.deepEqual(await fs.readFile(uploadedSource), image)

  // Uploading the same image again is detected by hash.
  const second = await ops.uploadBegin({ kind: 'jd', filename: 'copy.png', size: image.length })
  const req2 = Object.assign(Readable.from([image]), {
    method: 'PUT', url: second.url, headers: { 'content-length': String(image.length) },
  })
  const res2 = { status: null, body: '', writableEnded: false, destroyed: false, writeHead(s) { this.status = s }, end(d) { this.body = d ? d.toString() : ''; this.writableEnded = true } }
  await ops.handleUploadRequest(req2, res2, { principal: { kind: 'owner' } })
  const duplicate = await ops.uploadFinish({ uploadId: second.uploadId })
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.item.id, result.item.id)
})
