import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { serveMedia } from '../lib/media.js'
import { createOperations } from '../lib/operations.js'

async function makeOps(config = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-upload-'))
  const ops = createOperations({ config: { dataDir: dir, ...config }, getSpeech: () => null })
  return { dir, ops }
}

function fakeRes() {
  let finish
  const done = new Promise(resolve => { finish = resolve })
  return {
    status: null, headers: null, body: null, writableEnded: false, destroyed: false, done,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(data) {
      this.body = data === undefined || data === null ? '' : data.toString()
      this.writableEnded = true
      finish()
    },
  }
}

function makeReq(url, body, { method = 'PUT', headers = {} } = {}) {
  const stream = Readable.from(Array.isArray(body) ? body : [body])
  return Object.assign(stream, {
    method,
    url,
    headers: { 'content-length': String(Array.isArray(body) ? Buffer.concat(body).length : body.length), ...headers },
  })
}

async function put(ops, url, body, peer = { principal: { kind: 'owner' } }, options = {}) {
  const res = fakeRes()
  await ops.handleUploadRequest(makeReq(url, body, options), res, peer)
  return { status: res.status, json: res.body ? JSON.parse(res.body) : null, res }
}

test('upload.begin validates kind, extension and size limits', async () => {
  const { ops } = await makeOps({ maxUploadMb: 1 })
  await assert.rejects(() => ops.uploadBegin({ kind: 'mock', filename: 'a.md', size: 10 }), /不支持的上传类型/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'resume', filename: 'a.exe', size: 10 }), /不支持的文件类型/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'audio', filename: 'a.txt', size: 10 }), /不支持的文件类型/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'resume', filename: 'a.md', size: 31 * 1024 * 1024 }), /大小上限/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'audio', filename: 'a.m4a', size: 2 * 1024 * 1024 }), /大小上限/)
  await assert.rejects(() => ops.uploadBegin({ kind: 'resume', filename: 'a.md', size: 0 }), /大小无效/)
  const begun = await ops.uploadBegin({ kind: 'resume', filename: '../../etc/passwd.md', size: 10 })
  assert.match(begun.url, /^\/interview-workbench\/upload\/[a-f0-9]{32}$/)
  assert.equal(begun.maxBytes, 30 * 1024 * 1024)
})

test('resume upload imports, cleans temp files, and is idempotent and hash-deduped', async () => {
  const { dir, ops } = await makeOps()
  const content = Buffer.from('# 王五\n\n6 年后端经验，熟悉 Java、MySQL。\n', 'utf8')
  const begun = await ops.uploadBegin({ kind: 'resume', filename: '王五-简历.md', size: content.length })

  const denied = await put(ops, begun.url, content, { principal: { kind: 'guest' } })
  assert.equal(denied.status, 403)
  const wrongMethod = await put(ops, begun.url, content, { principal: { kind: 'owner' } }, { method: 'POST' })
  assert.equal(wrongMethod.status, 405)
  const badToken = await put(ops, '/interview-workbench/upload/deadbeef', content)
  assert.equal(badToken.status, 404)

  const uploaded = await put(ops, begun.url, content)
  assert.equal(uploaded.status, 200)
  assert.equal(uploaded.json.ok, true)
  assert.equal(uploaded.json.bytes, content.length)

  const finished = await ops.uploadFinish({ uploadId: begun.uploadId, title: '我的简历' })
  assert.equal(finished.item.kind, 'resume')
  assert.equal(finished.duplicate, false)
  assert.equal(finished.item.source.filename, '王五-简历.md')
  assert.equal(finished.item.isDefault, true)
  const stored = await ops.store.require(finished.item.id)
  assert.match(await ops.store.readDoc(stored, 'text'), /6 年后端经验/)
  assert.ok(await fs.stat(path.join(dir, 'resumes', finished.item.id, 'source', '王五-简历.md')))

  // Repeating finish for the same token returns the same item instead of importing twice.
  const replay = await ops.uploadFinish({ uploadId: begun.uploadId })
  assert.equal(replay.item.id, finished.item.id)
  assert.equal(replay.duplicate, false)
  assert.equal((await ops.list({ kind: 'resume' })).total, 1)

  // Uploading the same bytes again under a new token reports the existing item.
  const again = await ops.uploadBegin({ kind: 'resume', filename: 'another-name.md', size: content.length })
  const againPut = await put(ops, again.url, content)
  assert.equal(againPut.status, 200)
  const duplicate = await ops.uploadFinish({ uploadId: again.uploadId })
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.item.id, finished.item.id)
  assert.equal((await ops.list({ kind: 'resume' })).total, 1)
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])
})

test('audio upload copies the file into the interview source folder and dedupes by hash', async () => {
  const { dir, ops } = await makeOps()
  const content = Buffer.from('fake m4a bytes for upload test')
  const begun = await ops.uploadBegin({ kind: 'audio', filename: '一面录音.m4a', size: content.length })
  const uploaded = await put(ops, begun.url, content)
  assert.equal(uploaded.status, 200)
  const finished = await ops.uploadFinish({ uploadId: begun.uploadId, company: '甲公司', role: '后端', round: '一面', language: 'zh' })
  assert.equal(finished.item.kind, 'interview')
  assert.equal(finished.item.inputType, 'audio')
  assert.equal(finished.item.company, '甲公司')
  assert.equal(finished.item.title, '一面录音')
  const item = await ops.store.require(finished.item.id)
  const expected = path.join(dir, 'interviews', item.id, 'source', '一面录音.m4a')
  assert.equal(item.source.path, expected)
  assert.equal(item.source.sha256.length, 64)
  assert.deepEqual(await fs.readFile(expected), content)
  await assert.rejects(() => fs.stat(item.source.path.replace('/source/', '/source/missing-')))
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])

  const second = await ops.uploadBegin({ kind: 'audio', filename: '副本.m4a', size: content.length })
  await put(ops, second.url, content)
  const duplicate = await ops.uploadFinish({ uploadId: second.uploadId })
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.item.id, finished.item.id)
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])
})

test('JD and notes uploads import with file-derived documents', async () => {
  const { ops } = await makeOps()
  const notes = Buffer.from('面试官问了 JVM 内存模型和项目并发。', 'utf8')
  const notesBegun = await ops.uploadBegin({ kind: 'notes', filename: '一面笔记.txt', size: notes.length })
  assert.equal((await put(ops, notesBegun.url, notes)).status, 200)
  const notesResult = await ops.uploadFinish({ uploadId: notesBegun.uploadId, company: '乙', role: '后端', round: '一面' })
  assert.equal(notesResult.item.kind, 'interview')
  assert.equal(notesResult.item.inputType, 'notes')
  const notesItem = await ops.store.require(notesResult.item.id)
  assert.match(await ops.store.readDoc(notesItem, 'notes'), /JVM 内存模型/)

  const jd = Buffer.from('招聘高级前端工程师，要求 React、TypeScript、性能优化。', 'utf8')
  const jdBegun = await ops.uploadBegin({ kind: 'jd', filename: 'jd.md', size: jd.length })
  assert.equal((await put(ops, jdBegun.url, jd)).status, 200)
  const jdResult = await ops.uploadFinish({ uploadId: jdBegun.uploadId, company: '乙', role: '前端' })
  assert.equal(jdResult.item.kind, 'jd')
  const jdItem = await ops.store.require(jdResult.item.id)
  assert.match(await ops.store.readDoc(jdItem, 'text'), /React/)

  const jdDupBegun = await ops.uploadBegin({ kind: 'jd', filename: 'jd-copy.md', size: jd.length })
  await put(ops, jdDupBegun.url, jd)
  const jdDup = await ops.uploadFinish({ uploadId: jdDupBegun.uploadId })
  assert.equal(jdDup.duplicate, true)
  assert.equal(jdDup.item.id, jdResult.item.id)
})

test('upload finish waits for a complete upload and rejects mismatched sizes', async () => {
  const { dir, ops } = await makeOps()
  const content = Buffer.from('abcdefghij')
  const begun = await ops.uploadBegin({ kind: 'resume', filename: 'r.md', size: content.length })
  await assert.rejects(() => ops.uploadFinish({ uploadId: begun.uploadId }), /还没有上传完成/)
  await assert.rejects(() => ops.uploadFinish({ uploadId: 'f'.repeat(32) }), /不存在或已过期/)
  await assert.rejects(() => ops.uploadFinish({ uploadId: 'bad' }), /不存在或已过期/)

  const mismatch = await put(ops, begun.url, content, { principal: { kind: 'owner' } }, { headers: { 'content-length': '5' } })
  assert.equal(mismatch.status, 400)
  assert.equal(mismatch.json.error.code, 'size-mismatch')

  // Declared 10 bytes but the body sends more: the stream is cut off and the session is discarded.
  const big = Buffer.from('abcdefghijklmnop')
  const over = await put(ops, begun.url, big, { principal: { kind: 'owner' } }, { headers: { 'content-length': String(content.length) } })
  assert.equal(over.status, 413)
  await assert.rejects(() => ops.uploadFinish({ uploadId: begun.uploadId }), /不存在或已过期/)
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])
})

test('aborted or interrupted uploads remove their temp files and cannot be finished', async () => {
  const { dir, ops } = await makeOps()
  const content = Buffer.from('abcdefghij')
  const begun = await ops.uploadBegin({ kind: 'notes', filename: 'n.txt', size: content.length })
  const cancelled = await ops.uploadAbort({ uploadId: begun.uploadId })
  assert.equal(cancelled.aborted, true)
  assert.equal((await put(ops, begun.url, content)).status, 404)
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])

  const second = await ops.uploadBegin({ kind: 'notes', filename: 'n2.txt', size: content.length })
  let sent = false
  const broken = new Readable({
    read() {
      if (sent) return
      sent = true
      this.push(content.subarray(0, 4))
      process.nextTick(() => this.destroy(new Error('connection dropped')))
    },
  })
  Object.assign(broken, {
    method: 'PUT',
    url: second.url,
    headers: { 'content-length': String(content.length) },
  })
  const res = fakeRes()
  await ops.handleUploadRequest(broken, res, { principal: { kind: 'owner' } })
  assert.ok(res.status >= 400)
  await assert.rejects(() => ops.uploadFinish({ uploadId: second.uploadId }), /不存在或已过期/)
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])
})

test('disposing the plugin removes unfinished upload temp files', async () => {
  const { dir, ops } = await makeOps()
  const begun = await ops.uploadBegin({ kind: 'resume', filename: 'pending.md', size: 12 })
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [begun.uploadId])
  ops.dispose()
  assert.deepEqual(await fs.readdir(path.join(dir, '.uploads')), [])
})

test('recordings stay playable after moving the data directory', async () => {
  const { dir, ops } = await makeOps()
  const content = Buffer.from('fake m4a bytes after directory move')
  const begun = await ops.uploadBegin({ kind: 'audio', filename: '一面录音.m4a', size: content.length })
  assert.equal((await put(ops, begun.url, content)).status, 200)
  const finished = await ops.uploadFinish({ uploadId: begun.uploadId })
  const item = await ops.store.require(finished.item.id)

  // Simulate an item saved before the data directory was renamed.
  const oldPath = path.join(dir, 'old-folder', 'interviews', item.id, 'source', '一面录音.m4a')
  item.source.path = oldPath
  await ops.store.save(item)
  const stale = await ops.store.require(item.id)
  const localPath = path.join(dir, 'interviews', item.id, 'source', '一面录音.m4a')
  assert.equal(await ops.resolveSourcePath(stale), localPath)

  const req = Object.assign(Readable.from([]), {
    method: 'GET', url: `/interview-workbench/media/${item.id}`, headers: {},
  })
  const res = new PassThrough()
  let status = null
  let headers = null
  res.writeHead = (code, values) => { status = code; headers = values }
  const chunks = []
  res.on('data', chunk => chunks.push(chunk))
  const ended = new Promise(resolve => res.on('end', resolve))
  await serveMedia(req, res, { principal: { kind: 'owner' } }, ops)
  await ended
  assert.equal(status, 200)
  assert.equal(headers['content-type'], 'audio/mp4')
  assert.deepEqual(Buffer.concat(chunks), content)
})

async function mediaRequest(ops, id, { method = 'GET', headers = {} } = {}) {
  const req = Object.assign(Readable.from([]), {
    method, url: `/interview-workbench/media/${id}`, headers,
  })
  const res = new PassThrough()
  let status = null
  let responseHeaders = null
  res.writeHead = (code, values) => { status = code; responseHeaders = values }
  const chunks = []
  res.on('data', chunk => chunks.push(chunk))
  const ended = new Promise(resolve => res.on('end', resolve))
  await serveMedia(req, res, { principal: { kind: 'owner' } }, ops)
  await ended
  return { status, headers: responseHeaders, body: Buffer.concat(chunks) }
}

test('media route supports arbitrary, suffix and HEAD byte ranges for instant seeking', async () => {
  const { ops } = await makeOps()
  const content = Buffer.from('0123456789abcdefghij')
  const begun = await ops.uploadBegin({ kind: 'audio', filename: 'range.m4a', size: content.length })
  assert.equal((await put(ops, begun.url, content)).status, 200)
  const finished = await ops.uploadFinish({ uploadId: begun.uploadId })
  const id = finished.item.id

  const middle = await mediaRequest(ops, id, { headers: { range: 'bytes=5-9' } })
  assert.equal(middle.status, 206)
  assert.equal(middle.headers['accept-ranges'], 'bytes')
  assert.equal(middle.headers['content-range'], `bytes 5-9/${content.length}`)
  assert.equal(middle.headers['content-length'], 5)
  assert.equal(middle.body.toString(), '56789')

  const suffix = await mediaRequest(ops, id, { headers: { range: 'bytes=-4' } })
  assert.equal(suffix.status, 206)
  assert.equal(suffix.headers['content-range'], `bytes 16-19/${content.length}`)
  assert.equal(suffix.body.toString(), 'ghij')

  const head = await mediaRequest(ops, id, { method: 'HEAD', headers: { range: 'bytes=0-3' } })
  assert.equal(head.status, 206)
  assert.equal(head.headers['content-length'], 4)
  assert.equal(head.body.length, 0)

  const bad = await mediaRequest(ops, id, { headers: { range: 'bytes=20-' } })
  assert.equal(bad.status, 416)
  assert.equal(bad.headers['content-range'], `bytes */${content.length}`)
})
