import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const client = await readFile(new URL('../client.js', import.meta.url), 'utf8')

test('audio playback uses a fetched blob so seeking works behind the Desktop proxy', () => {
  // The Desktop shell proxies Host responses through dsh-app:// and drops Content-Length,
  // which makes a streamed <audio> unseekable. Loading a blob gives the element a known size.
  assert.match(client, /fetch\('\/interview-workbench\/media\/' \+ encodeURIComponent\(item\.id\)/)
  assert.match(client, /URL\.createObjectURL\(blob\)/)
  assert.match(client, /URL\.revokeObjectURL\(/)
  assert.match(client, /src: audioUrl/)
  assert.doesNotMatch(client, /src: '\/interview-workbench\/media\/' \+ item\.id/)
})

test('transcript headings accept timestamps from both transcript and raw recognition formats', () => {
  assert.ok(client.includes('const timeMatch = /(\\d{1,2}:\\d{2}(?::\\d{2})?)/.exec(heading[2])'))
  assert.match(client, /className: 'ivw-md-heading is-seekable'/)
})
