import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createOperations } from '../lib/operations.js'
import { createPresetStore } from '../lib/presets.js'

const PRESET_DIR = path.join(process.cwd(), 'presets', 'xiaolincoding')

async function makeOps(seed) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-preset-'))
  if (seed) await seed(dir)
  return { dir, ops: createOperations({ config: { dataDir: dir }, getSpeech: () => null }) }
}

async function writeResume(ops, dir, text, profile) {
  const file = path.join(dir, 'resume.md')
  await fs.writeFile(file, text)
  const imported = await ops.importResume({ path: file })
  await ops.saveDocument({ id: imported.item.id, doc: 'resume', text: `# 我的简历\n\n${text}`, profile })
  return imported.item
}

test('bundled presets use one index plus one file per bank and contain every question with an answer', async () => {
  const index = JSON.parse(await fs.readFile(path.join(PRESET_DIR, 'index.json'), 'utf8'))
  assert.equal(index.banks.length, 25)
  assert.equal(index.groups.length, 10)
  assert.equal(index.totalQuestions, 1696)
  assert.equal(index.banks.reduce((sum, bank) => sum + bank.questionCount, 0), 1696)
  for (const meta of index.banks) {
    assert.ok(Array.isArray(meta.keywords) && meta.keywords.length > 0, `${meta.id} keywords`)
    assert.equal(meta.file, `${meta.id}.json`)
    const bank = JSON.parse(await fs.readFile(path.join(PRESET_DIR, meta.file), 'utf8'))
    assert.equal(bank.id, meta.id)
    let count = 0
    for (const section of bank.sections) {
      assert.ok(section.title.length > 0)
      for (const question of section.questions) {
        assert.ok(question.id.startsWith(`${meta.id}-`))
        assert.ok(question.question.length > 0)
        assert.ok(question.answer.length > 0, `${question.id} answer`)
        count++
      }
    }
    assert.equal(count, meta.questionCount, meta.id)
  }
  const entries = await fs.readdir(PRESET_DIR)
  const jsonFiles = entries.filter(name => name.endsWith('.json'))
  assert.equal(jsonFiles.length, 26) // index + 25 banks
})

test('preset reader loads files lazily: index first, then only the bank being opened', async () => {
  const store = createPresetStore(PRESET_DIR)
  const index = await store.loadIndex()
  assert.equal(index.banks.length, 25)
  assert.deepEqual(store.getStats(), { indexReads: 1, bankReads: 0, banksCached: 0 })
  const java = await store.loadBank('java')
  assert.equal(java.title, 'Java基础面试题')
  assert.deepEqual(store.getStats(), { indexReads: 1, bankReads: 1, banksCached: 1 })
  await store.loadBank('java')
  assert.equal(store.getStats().bankReads, 1)
  await store.loadBank('mysql')
  assert.equal(store.getStats().bankReads, 2)
  // Matching needs the whole corpus, so it loads the remaining banks only at that point.
  const match = await store.matchQuestion('说一下Java的特点')
  assert.equal(match.exact.bankId, 'java')
  assert.equal(match.exact.questionId, 'java-001')
  assert.equal(store.getStats().bankReads, 25)
  await assert.rejects(() => store.loadBank('../etc'), /无效的预置题库/)
  await assert.rejects(() => store.loadBank('nope'), /找不到预置题库/)
})

test('recommendations follow the current resume, target JD and open weaknesses', async () => {
  const { dir, ops } = await makeOps()
  const empty = await ops.recommendPresetBanks()
  assert.equal(empty.resume, null)
  assert.deepEqual(empty.recommendations, [])

  await writeResume(ops, dir, '资深 Go 后端工程师，熟悉 Go、MySQL、Redis、Kafka，有高并发项目经验。', {
    name: '张三', title: 'Go 后端工程师', years: '8 年', stack: ['Go', 'MySQL', 'Redis'], highlights: ['高并发'], projects: [],
  })
  const recommended = await ops.recommendPresetBanks()
  assert.equal(recommended.resume.stack.includes('Go'), true)
  const ids = recommended.recommendations.map(item => item.bankId)
  assert.ok(ids.includes('golang'))
  assert.ok(ids.includes('mysql'))
  assert.ok(ids.includes('redis'))
  const golang = recommended.recommendations.find(item => item.bankId === 'golang')
  assert.ok(golang.reasons.some(reason => /Go/i.test(reason)))
  assert.ok(golang.reasons.some(reason => reason.startsWith('简历')))
  assert.ok(recommended.recommendations.length <= 8)

  const jd = await ops.importJd({ text: '后端岗，要求 Kafka、RocketMQ 消息队列经验', company: '甲公司', role: '后端' })
  await ops.saveDocument({ id: jd.item.id, doc: 'analysis', text: '# JD分析', summary: { keywords: ['Kafka', 'RocketMQ'], level: '高级', focus: ['消息队列'] } })
  await ops.createPrep({ jdId: jd.item.id })
  const withJd = await ops.recommendPresetBanks()
  const mq = withJd.recommendations.find(item => item.bankId === 'mq')
  assert.ok(mq && mq.reasons.some(reason => reason.startsWith('JD：')))
})

test('preset questions paginate stems only and load a single answer on demand', async () => {
  const { ops } = await makeOps()
  const page = await ops.presetQuestions({ bankId: 'java', limit: 20 })
  assert.equal(page.bank.title, 'Java基础面试题')
  assert.equal(page.sections.length, 16)
  assert.equal(page.total, 79)
  assert.equal(page.allTotal, 79)
  assert.equal(page.items.length, 20)
  assert.equal(page.truncated, true)
  assert.equal(page.inMineCount, 0)
  assert.equal('answer' in page.items[0], false)
  assert.equal('referenceAnswer' in page.items[0], false)
  assert.equal(page.items[0].id, 'java-001')
  assert.equal(page.items[0].mastery, 'weak')
  assert.equal(page.items[0].inMine, false)

  const page4 = await ops.presetQuestions({ bankId: 'java', offset: 60, limit: 20 })
  assert.equal(page4.items.length, 19)
  assert.equal(page4.truncated, false)

  const section = await ops.presetQuestions({ bankId: 'java', section: 's01', limit: 100 })
  assert.equal(section.total, 10)
  assert.ok(section.items.every(item => item.section === 's01' && item.sectionTitle === '概念'))
  const searched = await ops.presetQuestions({ bankId: 'java', query: '跨平台' })
  assert.ok(searched.total >= 1)
  assert.ok(searched.items.every(item => item.question.includes('跨平台')))

  const single = await ops.presetQuestion({ bankId: 'java', questionId: 'java-001' })
  assert.equal(single.question, '说一下Java的特点')
  assert.ok(single.answer.length > 100)
  assert.equal(single.inMine, false)
  await assert.rejects(() => ops.presetQuestion({ bankId: 'java', questionId: 'missing-001' }), /找不到预置题目/)

  const search = await ops.searchPresetQuestions({ query: 'rebase', limit: 5 })
  assert.ok(search.total >= 1)
  assert.ok(search.items[0].bankId === 'git')
  assert.equal('answer' in search.items[0], false)
  assert.ok(search.items[0].excerpt.length > 10)
})

test('marking or supplementing adds a single canonical record; unlink keeps progress without keeping the record', async () => {
  const { ops } = await makeOps()
  const marked = await ops.markPresetQuestion({ bankId: 'java', questionId: 'java-001', mastery: 'strong' })
  assert.equal(marked.created, true)
  assert.equal(marked.record.origin, 'preset')
  assert.equal(marked.record.mastery, 'strong')
  assert.equal(marked.record.preset.bankId, 'java')
  assert.equal('referenceAnswer' in marked.record, false)

  const again = await ops.supplementPresetQuestion({ bankId: 'java', questionId: 'java-001' })
  assert.equal(again.created, false)
  assert.equal(again.record.id, marked.record.id)
  assert.equal(again.record.mastery, 'strong')

  const mine = await ops.listQuestions({ limit: 500 })
  assert.equal(mine.total, 1)
  assert.equal(mine.counts.preset, 1)
  assert.equal(mine.items[0].preset.questionId, 'java-001')
  const bank = await ops.presetQuestions({ bankId: 'java', mastery: 'strong' })
  assert.equal(bank.total, 1)
  assert.equal(bank.items[0].inMine, true)
  assert.equal(bank.items[0].recordId, marked.record.id)

  let listed = await ops.listPresetBanks()
  let java = listed.banks.find(entry => entry.id === 'java')
  assert.equal(java.inMine, 1)
  assert.equal(java.practiced, 1)

  const unlinked = await ops.unlinkQuestionPreset({ questionId: marked.record.id })
  assert.equal(unlinked.removed, true)
  assert.equal((await ops.listQuestions({ limit: 10 })).total, 0)
  const afterUnlink = await ops.presetQuestions({ bankId: 'java', mastery: 'strong' })
  assert.equal(afterUnlink.total, 1)
  assert.equal(afterUnlink.items[0].inMine, false)
  assert.equal(afterUnlink.items[0].mastery, 'strong')

  // Supplementing again restores the record with the saved progress.
  const restored = await ops.supplementPresetQuestion({ bankId: 'java', questionId: 'java-001' })
  assert.equal(restored.created, true)
  assert.equal(restored.record.mastery, 'strong')
  const afterRestore = await ops.presetQuestions({ bankId: 'java', mastery: 'strong' })
  assert.equal(afterRestore.items[0].mastery, 'strong')
  assert.equal(afterRestore.items[0].inMine, true)

  const explicit = await ops.supplementPresetQuestion({ bankId: 'redis', questionId: 'redis-001' })
  assert.equal(explicit.created, true)
  assert.equal(explicit.record.mastery, 'weak')
  listed = await ops.listPresetBanks()
  assert.equal(listed.banks.find(entry => entry.id === 'redis').inMine, 1)
  java = listed.banks.find(entry => entry.id === 'java')
  assert.equal(java.inMine, 1)
})

test('real interview questions auto-link on exact preset match and keep their own evidence', async () => {
  const { dir, ops } = await makeOps()
  const result = await ops.upsertQuestion({
    text: '说一下Java的特点', category: 'Java基础', outline: '我的提纲',
    sources: [{ interviewId: 'iv-001', company: '甲公司', quote: '面试官问了 Java 特点' }],
  })
  assert.equal(result.created, true)
  assert.equal(result.linked.bankId, 'java')
  assert.equal(result.linked.questionId, 'java-001')
  assert.deepEqual(result.suggestions, [])
  assert.equal(result.item.preset.bankId, 'java')
  assert.equal(result.item.link.via, 'exact')
  assert.equal(result.item.origin, 'interview')
  assert.equal(result.item.askedCount, 1)
  assert.equal('referenceAnswer' in result.item, false)

  // Nothing was copied into questions.json besides the canonical record; the answer still comes from the preset file.
  const stored = JSON.parse(await fs.readFile(path.join(dir, 'insights', 'questions.json'), 'utf8'))
  assert.equal(stored.items.length, 1)
  assert.equal('referenceAnswer' in stored.items[0], false)
  const answer = await ops.presetQuestion({ bankId: 'java', questionId: 'java-001' })
  assert.ok(answer.answer.length > 100)
  assert.equal(answer.inMine, true)
  assert.equal(answer.hasRealEvidence, true)
  assert.equal(answer.askedCount, 1)

  const overlay = await ops.presetQuestions({ bankId: 'java', section: 's01', limit: 100 })
  const first = overlay.items.find(item => item.id === 'java-001')
  assert.equal(first.inMine, true)
  assert.equal(first.hasRealEvidence, true)
  assert.equal(first.companies.includes('甲公司'), true)
  assert.equal(first.mastery, 'weak')

  // A second interview asking the same question enriches the same record instead of duplicating it.
  const second = await ops.upsertQuestion({
    text: '说一下 Java 的特点？', sources: [{ interviewId: 'iv-002', company: '乙公司', quote: '又问了一次' }],
  })
  assert.equal(second.created, false)
  assert.equal(second.item.id, result.item.id)
  assert.equal(second.item.askedCount, 2)
  assert.equal((await ops.listQuestions({ limit: 10 })).total, 1)

  await ops.recordPractice({ questionIds: [result.item.id], result: 'pass', note: 'ok' })
  const overlayAfter = await ops.presetQuestions({ bankId: 'java', section: 's01', limit: 100 })
  assert.equal(overlayAfter.items.find(item => item.id === 'java-001').mastery, 'strong')
  assert.equal((await ops.presetQuestions({ bankId: 'java', mastery: 'strong' })).total, 1)
})

test('fuzzy preset candidates are suggested only, can be ignored, and merge explicitly on link', async () => {
  const { ops } = await makeOps()
  const java = JSON.parse(await fs.readFile(path.join(PRESET_DIR, 'java.json'), 'utf8'))
  const target = java.sections[0].questions[0]
  const near = target.question.replace(/^说一下/, '') + '是什么'
  const created = await ops.upsertQuestion({ text: near, sources: [{ interviewId: 'iv-010', company: '丙公司', quote: '像这题' }] })
  assert.equal(created.linked, null)
  assert.equal(created.item.preset, undefined)
  assert.ok(created.suggestions.length >= 1)
  assert.ok(created.suggestions.some(item => item.bankId === 'java' && item.questionId === target.id))
  // Fuzzy candidates never auto-link.
  assert.equal(created.item.link, undefined)

  const ignored = await ops.ignorePresetSuggestion({ questionId: created.item.id, bankId: 'java', presetQuestionId: target.id })
  assert.equal(ignored.ignored, true)
  const matched = await ops.matchPresetQuestion({ questionId: created.item.id })
  assert.equal(matched.suggestions.some(item => item.bankId === 'java' && item.questionId === target.id), false)

  // Supplementing the preset first and then linking merges both records into one canonical question.
  const supplemented = await ops.supplementPresetQuestion({ bankId: 'java', questionId: target.id })
  const linked = await ops.linkQuestionPreset({ questionId: created.item.id, bankId: 'java', presetQuestionId: target.id, })
  assert.equal(linked.record.id, created.item.id)
  assert.equal(linked.mergedFrom, supplemented.record.id)
  assert.equal(linked.record.preset.questionId, target.id)
  assert.equal(linked.record.askedCount, 1)
  assert.equal(linked.record.sourceRefs.length, 1)
  assert.ok(linked.record.aliases.includes(supplemented.record.text))
  const all = await ops.listQuestions({ limit: 10 })
  assert.equal(all.total, 1)
  assert.equal(all.items[0].id, created.item.id)

  // Unlinking a record with real evidence keeps the question and its evidence.
  const unlinked = await ops.unlinkQuestionPreset({ questionId: created.item.id })
  assert.equal(unlinked.removed, false)
  assert.equal(unlinked.record.preset, undefined)
  assert.equal(unlinked.record.sourceRefs.length, 1)
})

test('visitPreset remembers the last bank and progress meta; zero-question preset actions fail cleanly', async () => {
  const { ops } = await makeOps()
  await ops.visitPreset({ bankId: 'redis', section: 's02', questionId: 'redis-005' })
  const listed = await ops.listPresetBanks()
  assert.equal(listed.recent.bankId, 'redis')
  assert.equal(listed.recent.section, 's02')
  assert.equal(listed.recent.questionId, 'redis-005')
  await assert.rejects(() => ops.visitPreset({ bankId: '../x' }), /无效的预置题库/)
  await assert.rejects(() => ops.supplementPresetQuestion({ bankId: 'java', questionId: 'nope-999' }), /找不到预置题目/)
  await assert.rejects(() => ops.markPresetQuestion({ bankId: 'java', questionId: 'java-001', mastery: 'bad' }), /无效的掌握度/)
})

test('legacy bulk-imported preset questions migrate into progress and keep real evidence', async () => {
  const { ops } = await makeOps(async dir => {
    const insights = path.join(dir, 'insights')
    await fs.mkdir(insights, { recursive: true })
    await fs.writeFile(path.join(insights, 'questions.json'), JSON.stringify({
      version: 1,
      items: [
        {
          id: 'qs-xlc-java-001', text: '说一下Java的特点', category: '概念', companies: [], outline: '', mastery: 'strong',
          sourceRefs: [], askedCount: 0, preset: { source: 'xiaolincoding', bankId: 'java', bankTitle: 'Java基础面试题', group: '01｜Java面试篇', questionId: 'java-001' },
          referenceAnswer: 'old copy', referenceSource: { bankId: 'java', questionId: 'java-001' }, createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
        },
        {
          id: 'qs-real-1', text: 'MySQL 索引失效的场景', category: 'MySQL', companies: ['甲公司'], outline: '我的笔记', mastery: 'ok',
          sourceRefs: [{ interviewId: 'iv-1', company: '甲公司', quote: '索引失效' }], askedCount: 1,
          referenceSource: { bankId: 'mysql', questionId: 'mysql-010' }, referenceAnswer: 'old merged copy',
          createdAt: '2026-12-20T01:00:00.000Z', updatedAt: '2026-12-20T01:00:00.000Z',
        },
      ],
    }))
    await fs.writeFile(path.join(insights, 'presets.json'), JSON.stringify({ version: 1, items: [{ bankId: 'java', title: 'Java基础面试题', group: '01｜Java面试篇', count: 79 }] }))
  })
  const mine = await ops.listQuestions({ limit: 20 })
  assert.equal(mine.total, 1)
  const record = mine.items[0]
  assert.equal(record.id, 'qs-real-1')
  assert.equal(record.preset.bankId, 'mysql')
  assert.equal(record.preset.questionId, 'mysql-010')
  assert.equal(record.origin, 'interview')
  assert.equal(record.link.via, 'exact')
  assert.equal(record.outline, '我的笔记')
  assert.equal('referenceAnswer' in record, false)
  assert.equal('referenceSource' in record, false)

  const stored = JSON.parse(await fs.readFile(path.join(ops.root, 'insights', 'questions.json'), 'utf8'))
  assert.equal(stored.items.length, 1)
  const progress = JSON.parse(await fs.readFile(path.join(ops.root, 'insights', 'presets-progress.json'), 'utf8'))
  assert.equal(progress.items['java:java-001'].mastery, 'strong')
  await assert.rejects(() => fs.access(path.join(ops.root, 'insights', 'presets.json')))
  const java = await ops.presetQuestions({ bankId: 'java', mastery: 'strong' })
  assert.equal(java.total, 1)
  assert.equal(java.items[0].inMine, false)
  const listed = await ops.listPresetBanks()
  assert.equal(listed.banks.find(entry => entry.id === 'mysql').inMine, 1)
  assert.equal(listed.banks.find(entry => entry.id === 'java').practiced, 1)
})
