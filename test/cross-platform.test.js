import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildWav, decodeToPcm16k } from '../lib/audio.js'
import { extractText } from '../lib/extract.js'
import { extractImageText, parseTesseractLanguages } from '../lib/ocr.js'

async function tempDir() {
  return await fs.mkdtemp(path.join(os.tmpdir(), 'interview-studio-cross-platform-'))
}

async function fakeCommand(dir, name, body) {
  const file = path.join(dir, name)
  await fs.writeFile(file, `#!/bin/sh\n${body}\n`)
  await fs.chmod(file, 0o755)
  return file
}

test('Linux OCR uses Tesseract when available and explains how to install it otherwise', async () => {
  const dir = await tempDir()
  const tesseract = await fakeCommand(dir, 'tesseract', `
case "$1" in
  --version) echo "tesseract 5.3.0" ;;
  --list-langs) printf "List of available languages in /usr/share/tesseract-ocr/5/tessdata (2):\\nchi_sim\\neng\\n" ;;
  *)
    if [ "$2" != "stdout" ]; then echo "expected stdout" >&2; exit 2; fi
    printf "招聘高级后端工程师\\n要求 Go、MySQL、Redis\\n"
    ;;
esac`)

  const result = await extractImageText(path.join(process.cwd(), 'test', 'fixtures', 'jd-sample.png'), {
    platform: 'linux', tesseractPath: tesseract,
  })
  assert.equal(result.status, 'ok')
  assert.equal(result.method, 'tesseract-ocr')
  assert.match(result.text, /招聘高级后端工程师/)
  assert.match(result.text, /MySQL/)

  const missing = await extractImageText(path.join(process.cwd(), 'test', 'fixtures', 'jd-sample.png'), {
    platform: 'linux', tesseractPath: path.join(dir, 'missing-tesseract'),
  })
  assert.equal(missing.status, 'failed')
  assert.match(missing.note, /OCR 失败/)
  assert.match(missing.note, /tesseract-ocr/)
  assert.match(missing.note, /apt-get install/)

  assert.deepEqual([...parseTesseractLanguages('List of available languages (2):\nchi_sim\neng\n')], ['chi_sim', 'eng'])
})

test('Linux OCR reports missing language packs clearly', async () => {
  const dir = await tempDir()
  const tesseract = await fakeCommand(dir, 'tesseract', `
case "$1" in
  --version) echo "tesseract 5.3.0" ;;
  --list-langs) printf "List of available languages (0):\\n" ;;
esac`)
  const result = await extractImageText(path.join(process.cwd(), 'test', 'fixtures', 'jd-sample.png'), {
    platform: 'linux', tesseractPath: tesseract,
  })
  assert.equal(result.status, 'failed')
  assert.match(result.note, /语言包/)
  assert.match(result.note, /tesseract-ocr-chi-sim/)
})

test('RTF and legacy DOC extraction work without macOS textutil', async () => {
  const dir = await tempDir()
  const rtfFile = path.join(dir, 'resume.rtf')
  await fs.writeFile(rtfFile, '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Hello \\u25307?\\u32856?\\par Go \\u24320?\\u21457? \\\'41\\\'42}', 'latin1')
  const rtf = await extractText(rtfFile, { platform: 'linux' })
  assert.equal(rtf.status, 'ok')
  assert.equal(rtf.method, 'rtf')
  assert.equal(rtf.text, 'Hello 招聘\nGo 开发 AB')

  const antiword = await fakeCommand(dir, 'antiword', 'echo "旧版 DOC 中的后端经历"')
  const docFile = path.join(dir, 'resume.doc')
  await fs.writeFile(docFile, 'binary doc placeholder')
  const doc = await extractText(docFile, { platform: 'linux', antiwordPath: antiword })
  assert.equal(doc.status, 'ok')
  assert.equal(doc.method, 'antiword')
  assert.match(doc.text, /旧版 DOC/)

  const noTool = await extractText(docFile, {
    platform: 'linux', antiwordPath: path.join(dir, 'missing-antiword'), catdocPath: path.join(dir, 'missing-catdoc'),
  })
  assert.equal(noTool.status, 'failed')
  assert.match(noTool.note, /antiword/)
})

test('Linux PDF extraction uses pdftotext fallback', async () => {
  const dir = await tempDir()
  const pdftotext = await fakeCommand(dir, 'pdftotext', 'printf "高级后端工程师\\n熟悉 Go、Kafka 和高并发\\n"')
  const pdfFile = path.join(dir, 'jd.pdf')
  await fs.writeFile(pdfFile, '%PDF-1.4 placeholder')
  const result = await extractText(pdfFile, {
    platform: 'linux', pdftotextPath: pdftotext, pythonPath: path.join(dir, 'missing-python'),
  })
  assert.equal(result.status, 'ok')
  assert.equal(result.method, 'pdftotext')
  assert.match(result.text, /Kafka/)

  const missing = await extractText(pdfFile, {
    platform: 'linux', pdftotextPath: path.join(dir, 'missing-pdftotext'), pythonPath: path.join(dir, 'missing-python'),
  })
  // System python3 may or may not have pypdf; either way the failure explains the Linux dependency.
  assert.equal(missing.status, 'failed')
  assert.match(missing.note, /poppler-utils|pypdf|PDF/)
})

test('Linux audio decoding explains the ffmpeg dependency and still accepts canonical WAV', async () => {
  const dir = await tempDir()
  const m4a = path.join(dir, 'recording.m4a')
  await fs.writeFile(m4a, 'fake m4a data')
  await assert.rejects(
    () => decodeToPcm16k(m4a, { platform: 'linux', ffmpegPath: path.join(dir, 'missing-ffmpeg'), workDir: dir }),
    error => /未找到音频解码工具 ffmpeg/.test(error.message) && /apt-get install -y ffmpeg/.test(error.message),
  )

  const pcm = Buffer.from([0x00, 0x00, 0x01, 0x00, 0xff, 0x7f, 0x00, 0x80])
  const wav = path.join(dir, 'canonical.wav')
  await fs.writeFile(wav, buildWav(pcm))
  assert.deepEqual(
    await decodeToPcm16k(wav, { platform: 'linux', ffmpegPath: path.join(dir, 'missing-ffmpeg'), workDir: dir }),
    pcm,
  )
})

function extensibleWav(pcm) {
  const fmt = Buffer.alloc(8 + 40)
  fmt.write('fmt ', 0, 'ascii')
  fmt.writeUInt32LE(40, 4)
  fmt.writeUInt16LE(0xfffe, 8)
  fmt.writeUInt16LE(1, 10)
  fmt.writeUInt32LE(16000, 12)
  fmt.writeUInt32LE(32000, 16)
  fmt.writeUInt16LE(2, 20)
  fmt.writeUInt16LE(16, 22)
  fmt.writeUInt16LE(22, 24)
  fmt.writeUInt16LE(16, 26)
  fmt.writeUInt32LE(4, 28)
  Buffer.from([0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]).copy(fmt, 32)
  const data = Buffer.alloc(8 + pcm.length)
  data.write('data', 0, 'ascii')
  data.writeUInt32LE(pcm.length, 4)
  pcm.copy(data, 8)
  const header = Buffer.alloc(12)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(4 + fmt.length + data.length, 4)
  header.write('WAVE', 8, 'ascii')
  return Buffer.concat([header, fmt, data])
}

test('canonical decoder accepts WAVE_FORMAT_EXTENSIBLE PCM16 output from afconvert', async () => {
  const dir = await tempDir()
  const pcm = Buffer.from([0x10, 0x00, 0xf0, 0xff, 0x00, 0x80, 0xff, 0x7f])
  const file = path.join(dir, 'extensible.wav')
  await fs.writeFile(file, extensibleWav(pcm))
  assert.deepEqual(
    await decodeToPcm16k(file, { platform: 'linux', ffmpegPath: path.join(dir, 'missing-ffmpeg'), workDir: dir }),
    pcm,
  )
})
