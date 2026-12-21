import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createOperations } from '../lib/operations.js'
import { createStore } from '../lib/store.js'

async function tempDir() {
  return await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-test-'))
}

async function makeOps() {
  const dir = await tempDir()
  const ops = createOperations({ config: { dataDir: dir }, getSpeech: () => null })
  return { dir, ops }
}

async function writeFile(dir, name, content) {
  const file = path.join(dir, name)
  await fs.writeFile(file, content)
  return file
}

test('resume import extracts text, dedupes by hash, and saves a structured resume profile', async () => {
  const { dir, ops } = await makeOps()
  const files = await tempDir()
  const file = await writeFile(files, 'resume.md', '# 张三\n\n8 年后端经验，熟悉 Go、MySQL。\n')
  const first = await ops.importResume({ path: file })
  assert.equal(first.duplicate, false)
  assert.equal(first.item.isDefault, true)
  assert.equal(first.item.kind, 'resume')
  assert.match(await ops.store.readDoc(await ops.store.require(first.item.id), 'text'), /8 年后端经验/)

  const duplicate = await ops.importResume({ path: file })
  assert.equal(duplicate.duplicate, true)
  assert.equal(duplicate.item.id, first.item.id)

  const saved = await ops.saveDocument({
    id: first.item.id, doc: 'resume', text: '# 我的简历\n\n## 技术栈\nGo、MySQL',
    profile: { name: '张三', years: '8 年', stack: ['Go', 'MySQL'], highlights: ['高并发'], projects: [{ name: '订单系统', role: '后端', summary: '核心链路' }] },
  })
  assert.equal(saved.item.status, 'ready')
  assert.deepEqual(saved.item.profile.stack, ['Go', 'MySQL'])
  assert.equal(saved.item.profile.projects.length, 1)
  const doc = await ops.get({ id: saved.item.id, doc: 'resume' })
  assert.match(doc.text, /我的简历/)
})

test('JD import from pasted text and file, then analysis saves summary', async () => {
  const { ops } = await makeOps()
  const pasted = await ops.importJd({ text: '招聘高级后端工程师\n要求：熟悉 Java、Spring Boot、MySQL、Kafka。', company: '示例科技', role: '高级后端' })
  assert.equal(pasted.item.status, 'pending')
  assert.equal(pasted.item.company, '示例科技')
  const saved = await ops.saveDocument({
    id: pasted.item.id, doc: 'analysis', text: '# JD分析\n\n要求 Java/Spring Boot。',
    summary: { keywords: ['Java', 'Spring Boot', 'MySQL', 'Kafka'], level: '高级', focus: ['项目深挖', '系统设计'], rounds: ['一面'] },
  })
  assert.equal(saved.item.status, 'analyzed')
  assert.deepEqual(saved.item.summary.keywords, ['Java', 'Spring Boot', 'MySQL', 'Kafka'])

  const files = await tempDir()
  const file = await writeFile(files, 'jd.md', '招聘前端工程师，要求 React、TypeScript、性能优化。')
  const fromFile = await ops.importJd({ path: file })
  assert.equal(fromFile.item.status, 'pending')
  assert.match(await ops.store.readDoc(await ops.store.require(fromFile.item.id), 'text'), /React/)
})

test('notes import creates notes document and analysis marks the interview analyzed', async () => {
  const { ops } = await makeOps()
  const imported = await ops.importNotes({ text: '面试官问了 JVM 内存模型和项目里的并发问题。', company: '甲', role: '后端', round: '一面' })
  assert.equal(imported.item.inputType, 'notes')
  assert.equal(imported.item.status, 'imported')
  const saved = await ops.saveDocument({ id: imported.item.id, doc: 'analysis', text: '# 面试分析\n\n暴露 JVM 薄弱。' })
  assert.equal(saved.item.status, 'analyzed')
  assert.ok(saved.item.analyzedAt)
  const full = await ops.store.require(imported.item.id)
  assert.ok(full.debriefedAt)
  await assert.rejects(
    () => ops.saveDocument({ id: imported.item.id, doc: 'notes', text: '覆盖' }),
    /不能直接覆盖/,
  )
})

test('audio import validates format and dedupes by path', async () => {
  const { ops } = await makeOps()
  const files = await tempDir()
  const file = await writeFile(files, 'fake.txt', 'not audio')
  await assert.rejects(() => ops.importAudio({ path: file }), /不支持/)
  const fake = await writeFile(files, 'interview.m4a', 'fake bytes')
  const first = await ops.importAudio({ path: fake, company: '乙' })
  assert.equal(first.item.inputType, 'audio')
  const second = await ops.importAudio({ path: fake })
  assert.equal(second.duplicate, true)
  assert.equal(second.item.id, first.item.id)
  const started = await ops.startTranscription({ id: first.item.id })
  assert.equal(started.job.itemId, first.item.id)
  for (let i = 0; i < 40; i++) {
    const job = await ops.jobStatus({ jobId: started.job.id })
    if (!job.active) break
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  const failed = await ops.jobStatus({ jobId: started.job.id })
  assert.equal(failed.phase, 'failed')
  assert.match(failed.error, /语音识别服务/)
  assert.equal((await ops.store.require(first.item.id)).status, 'imported')
})

test('weaknesses and questions dedupe across sources and record evidence once', async () => {
  const { ops } = await makeOps()
  const first = await ops.upsertWeakness({
    topic: 'Kafka 重复消费', tags: ['消息队列'], severity: 'high', suggestion: '练习幂等设计',
    evidence: [{ interviewId: 'iv-1', company: '甲', quote: '重复消费没答好' }],
  })
  assert.equal(first.created, true)
  const second = await ops.upsertWeakness({
    topic: '  kafka   重复消费 ', tags: ['Kafka'],
    evidence: [{ interviewId: 'iv-1', company: '甲', quote: '重复消费没答好' }, { interviewId: 'iv-2', company: '乙', quote: '幂等又说错了' }],
  })
  assert.equal(second.created, false)
  assert.equal(second.item.id, first.item.id)
  assert.equal(second.item.evidence.length, 2)
  assert.equal(second.item.tags.includes('Kafka'), true)

  const q1 = await ops.upsertQuestion({ text: '说说 Kafka 如何保证不重复消费？', category: '消息队列', outline: '幂等消费 + 事务表', sources: [{ interviewId: 'iv-1', company: '甲' }] })
  const q2 = await ops.upsertQuestion({ text: '说说 kafka 如何保证不重复消费', category: '消息队列', sources: [{ interviewId: 'iv-1', company: '甲' }, { interviewId: 'iv-2', company: '乙' }] })
  assert.equal(q2.item.id, q1.item.id)
  assert.equal(q2.item.askedCount, 2)

  const practiced = await ops.recordPractice({ weaknessIds: [first.item.id], questionIds: [q1.item.id], result: 'partial', note: '第一轮' })
  assert.equal(practiced.weaknesses[0].status, 'practicing')
  assert.equal(practiced.questions[0].mastery, 'ok')
  // Doing well elsewhere does not silently mark the weakness mastered until a pass is recorded.
  const failed = await ops.recordPractice({ weaknessIds: [first.item.id], result: 'fail' })
  assert.equal(failed.weaknesses[0].status, 'practicing')
  const passed = await ops.recordPractice({ weaknessIds: [first.item.id], questionIds: [q1.item.id], result: 'pass' })
  assert.equal(passed.weaknesses[0].status, 'mastered')
  assert.equal(passed.questions[0].mastery, 'strong')
  assert.equal(passed.weaknesses[0].practiceCount, 3)

  const listed = await ops.listWeaknesses({ status: 'mastered' })
  assert.equal(listed.items.length, 1)
  await ops.setWeaknessStatus({ id: first.item.id, status: 'open' })
  assert.equal((await ops.listWeaknesses({ status: 'open' })).total, 1)
})

test('prep plan preserves done state by item id and toggles items', async () => {
  const { ops } = await makeOps()
  const jd = await ops.importJd({ text: '后端 JD', company: '丙', role: '后端工程师' })
  const prep = await ops.createPrep({ jdId: jd.item.id, interviewAt: '2026-12-25T10:00:00+08:00', focus: '高并发' })
  assert.equal(prep.company, '丙')
  assert.equal(prep.jdId, jd.item.id)
  assert.equal(prep.status, 'planned')

  const planned = await ops.setPlan({
    id: prep.id,
    items: [
      { date: '2026-12-22', title: '复习索引', type: 'review', topics: ['MySQL'], minutes: 30 },
      { date: '2026-12-23', title: '手写 LRU', type: 'practice', minutes: 45 },
    ],
  })
  assert.equal(planned.item.planStats.total, 2)
  assert.equal(planned.item.status, 'preparing')
  const firstId = planned.plan.items[0].id
  const toggled = await ops.togglePlanItem({ id: prep.id, itemId: firstId, done: true })
  assert.equal(toggled.item.planStats.done, 1)
  assert.equal(toggled.item.planStats.percent, 50)
  assert.ok(toggled.plan.items[0].doneAt)

  const regenerated = await ops.setPlan({
    id: prep.id,
    items: [
      { id: firstId, date: '2026-12-22', title: '复习索引（更新）', type: 'review', minutes: 30 },
      { date: '2026-12-24', title: '模拟面试', type: 'mock', minutes: 60 },
    ],
  })
  assert.equal(regenerated.plan.items.length, 2)
  assert.equal(regenerated.plan.items[0].done, true)
  assert.equal(regenerated.plan.items[0].title, '复习索引（更新）')
  assert.equal(regenerated.plan.items[1].done, false)

  const got = await ops.getPlan({ id: prep.id })
  assert.equal(got.plan.items.length, 2)
})

test('mock lifecycle keeps only the latest three completed records and discards drafts', async () => {
  const { ops } = await makeOps()
  const ids = []
  for (let i = 0; i < 4; i++) {
    const draft = await ops.createMock({ company: '丁', role: `岗位${i}`, style: 'strict' })
    assert.equal(draft.status, 'draft')
    ids.push(draft.id)
    const done = await ops.finishMock({
      id: draft.id,
      record: `# 面试记录 ${i}`,
      evaluation: `# 评估 ${i}`,
      scores: { intro: 8, tech: 6 + i * 0.5, project: 7, design: 6 },
      techScope: ['Java', 'MySQL'],
      summary: `第 ${i} 场`,
    })
    assert.equal(done.item.status, 'completed')
    assert.equal(done.item.scores.total, Number(((8 + (6 + i * 0.5) + 7 + 6) / 4).toFixed(1)))
    assert.ok(done.kept.length <= 3)
    assert.equal(done.removed.length > 0, i >= 3)
  }
  const mocks = (await ops.list({ kind: 'mock' })).items
  assert.equal(mocks.length, 3)
  assert.equal(mocks.some(item => item.id === ids[0]), false)
  assert.equal(mocks.some(item => item.id === ids[3]), true)
  await assert.rejects(() => ops.finishMock({ id: ids[3], record: 'x', evaluation: 'y' }), /已经结束/)

  // A new mock discards an unfinished draft without touching the three completed records.
  const draftA = await ops.createMock({ company: '丁', role: '草稿一' })
  const draftB = await ops.createMock({ company: '丁', role: '草稿二' })
  await assert.rejects(() => ops.get({ id: draftA.id }), /找不到/)
  assert.equal((await ops.get({ id: draftB.id })).item.status, 'draft')
  assert.equal((await ops.list({ kind: 'mock' })).items.filter(item => item.status === 'completed').length, 3)
})

test('prep context is bounded and includes resume, JD, interviews, weaknesses, questions and linked mocks', async () => {
  const { ops } = await makeOps()
  const files = await tempDir()
  const resumeFile = await writeFile(files, 'resume.md', '后端工程师，8 年经验，熟悉 Java、Spring、Kafka。')
  const resume = await ops.importResume({ path: resumeFile })
  await ops.saveDocument({ id: resume.item.id, doc: 'resume', text: '# 我的简历\n\nJava、Spring、Kafka '.repeat(200), profile: { years: '8 年', stack: ['Java', 'Spring', 'Kafka'] } })
  const jd = await ops.importJd({ text: '高级后端：Java、Spring Boot、Kafka。', company: '戊', role: '高级后端' })
  await ops.saveDocument({ id: jd.item.id, doc: 'analysis', text: '# JD分析\n\n要求 Java/Kafka。', summary: { keywords: ['Java', 'Kafka'], level: '高级' } })
  const iv = await ops.importNotes({ text: '问了 Kafka 幂等和 JVM 调优。', company: '戊', role: '高级后端' })
  await ops.saveDocument({ id: iv.item.id, doc: 'analysis', text: '# 分析\n\nKafka 幂等没答好。' })
  await ops.upsertWeakness({ topic: 'Kafka 幂等', severity: 'high', evidence: [{ interviewId: iv.item.id, company: '戊', quote: '没答好' }] })
  await ops.upsertQuestion({ text: 'Kafka 如何保证幂等？', category: '消息队列', companies: ['戊'], sources: [{ interviewId: iv.item.id, company: '戊' }] })
  const prep = await ops.createPrep({ jdId: jd.item.id })
  const mock = await ops.createMock({ prepId: prep.id, jdId: jd.item.id })
  await ops.finishMock({ id: mock.id, record: 'r', evaluation: 'e', scores: { intro: 8, tech: 7, project: 7, design: 6 }, techScope: ['Java'], summary: 'ok' })

  const ctx = await ops.prepContext({ prepId: prep.id })
  assert.equal(ctx.prep.id, prep.id)
  assert.equal(ctx.jd.id, jd.item.id)
  assert.equal(ctx.resume.id, resume.item.id)
  assert.equal(ctx.sameCompanyInterviews.length, 1)
  assert.equal(ctx.openWeaknesses.length, 1)
  assert.equal(ctx.topQuestions.length, 1)
  assert.equal(ctx.linkedMocks.length, 1)
  assert.ok(ctx.resume.resumeExcerpt.length < 8000)
  assert.ok(ctx.jd.analysisExcerpt.length < 5200)

  const mctx = await ops.mockContext({ id: (await ops.createMock({ prepId: prep.id, jdId: jd.item.id })).id })
  assert.equal(mctx.jd.id, jd.item.id)
  assert.equal(mctx.resume.profile.stack.length, 3)
  assert.equal(mctx.prep.outlineExcerpt, '')
})

test('get paginates, search finds documents, and overview summarizes counts', async () => {
  const { ops } = await makeOps()
  const notes = await ops.importNotes({ text: 'x'.repeat(1500) + ' 关键问题：一致性哈希', company: '己' })
  await ops.saveDocument({ id: notes.item.id, doc: 'analysis', text: '# 分析\n\n一致性哈希解释不清。' })
  const page = await ops.get({ id: notes.item.id, doc: 'notes', offset: 1300, limit: 200 })
  assert.equal(page.truncated, true)
  const tail = await ops.get({ id: notes.item.id, doc: 'notes', offset: 1500, limit: 200 })
  assert.match(tail.text, /关键问题/)
  assert.equal(tail.truncated, false)
  const search = await ops.search({ query: '一致性哈希' })
  assert.ok(search.hits.some(hit => hit.id === notes.item.id && hit.doc === 'analysis'))
  const ov = await ops.overview()
  assert.equal(ov.counts.interview, 1)
  assert.equal(ov.retention.maxMocks, 3)
})

test('store serializes concurrent writes to the same item without losing documents', async () => {
  const dir = await tempDir()
  const store = createStore(dir)
  const item = await store.create('prep', { title: '并发测试', company: '庚' })
  await Promise.all([
    store.writeDoc(item, 'outline', '# 大纲'),
    store.writeDoc(item, 'questions', '# 押题'),
    store.writeDoc(item, 'pitch', '# 自我介绍'),
  ])
  const stored = await store.require(item.id)
  assert.ok(stored.docs.outline)
  assert.ok(stored.docs.questions)
  assert.ok(stored.docs.pitch)
  const meta = JSON.parse(await fs.readFile(path.join(dir, 'preps', item.id, 'meta.json'), 'utf8'))
  assert.ok(meta.docs.outline && meta.docs.questions && meta.docs.pitch)
})
