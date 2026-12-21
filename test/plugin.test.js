import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

function createCtx() {
  const tools = []
  const commands = []
  const skills = []
  const ctx = {
    logger: { warn() {} },
    get() { return undefined },
    effect(fn) { fn(); return () => {} },
    inject(deps, callback) {
      if (deps.includes('connection') || deps.includes('webServer')) return undefined
      const c = {
        effect(fn) { fn(); return () => {} },
        tools: { register(definition) { tools.push(definition); return () => {} } },
        commands: { register(definition) { commands.push(definition); return () => {} } },
        skills: { register(definition) { skills.push(definition); return () => {} } },
      }
      callback(c)
      return undefined
    },
  }
  return { ctx, tools, commands, skills }
}

test('apply registers three tools, six commands, and one skill', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-plugin-'))
  const { ctx, tools, commands, skills } = createCtx()
  apply(ctx, { dataDir: dir })
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['interview_insights', 'interview_library', 'interview_prep'])
  assert.deepEqual(commands.map(command => command.name).sort(), [
    'interview-organize', 'interview-prep', 'jd-analyze', 'mock-interview', 'resume-organize', 'weakness-drill',
  ])
  assert.equal(skills.length, 1)
  assert.equal(skills[0].name, 'interview-workbench')
  assert.match(skills[0].content, /项目白板/)
  assert.match(skills[0].content, /不预设任何技术栈/)
  assert.match(skills[0].content, /最近 3 条/)

  const lib = tools.find(tool => tool.name === 'interview_library')
  const prep = tools.find(tool => tool.name === 'interview_prep')
  const insights = tools.find(tool => tool.name === 'interview_insights')

  const importedJd = await lib.execute({ action: 'import_jd', text: '招聘后端工程师，熟悉 Java、Kafka。', company: '示例', role: '后端' })
  const jd = importedJd.item
  assert.equal(jd.kind, 'jd')
  await lib.execute({
    action: 'save_document', id: jd.id, doc: 'analysis', text: '# JD 分析\n\n要求 Java/Kafka。',
    jdSummary: { keywords: ['Java', 'Kafka'], level: '中级', focus: ['并发'] },
  })
  const listed = await lib.execute({ action: 'list', kind: 'jd' })
  assert.equal(listed.total, 1)
  assert.deepEqual(listed.items[0].summary.keywords, ['Java', 'Kafka'])

  const created = await prep.execute({ action: 'create', company: '示例', role: '后端', jdId: jd.id, interviewAt: '2026-12-30T10:00:00+08:00' })
  assert.equal(created.kind, 'prep')
  const context = await prep.execute({ action: 'context', prepId: created.id })
  assert.equal(context.jd.id, jd.id)

  await prep.execute({ action: 'save_document', id: created.id, doc: 'outline', text: '# 准备大纲\n\n技术范围：Java、Spring、Kafka' })
  await prep.execute({ action: 'save_plan', id: created.id, items: [{ date: '2026-12-29', title: '复习 Kafka 幂等', weakpoint: null }].map(({ weakpoint, ...rest }) => rest) })
  const plan = await prep.execute({ action: 'get', id: created.id })
  assert.equal(plan.doc, 'outline')

  const weakness = await insights.execute({ action: 'upsert_weakness', topic: 'Kafka 幂等', severity: 'high', evidence: [{ interviewId: 'iv-x', quote: '没答好' }] })
  assert.equal(weakness.created, true)
  const duplicate = await insights.execute({ action: 'upsert_weakness', topic: 'kafka 幂等', evidence: [{ interviewId: 'iv-x', quote: '没答好' }] })
  assert.equal(duplicate.created, false)
  assert.equal(duplicate.item.evidence.length, 1)
  const question = await insights.execute({ action: 'upsert_question', text: '如何保证 Kafka 不重复消费？', category: '消息队列' })
  assert.equal(question.created, true)
  const practice = await insights.execute({ action: 'record_practice', weaknessIds: [weakness.item.id], questionIds: [question.item.id], result: 'pass' })
  assert.equal(practice.weaknesses[0].status, 'mastered')
  const presets = await insights.execute({ action: 'list_presets' })
  assert.equal(presets.banks.length, 25)
  const filtered = await insights.execute({ action: 'list_questions', source: 'mine', limit: 10 })
  assert.equal(filtered.total, 1)
  assert.equal(filtered.items[0].id, question.item.id)

  const mock = await prep.execute({ action: 'create_mock', prepId: created.id })
  const mockCtx = await prep.execute({ action: 'mock_context', mockId: mock.id })
  assert.equal(mockCtx.prep.id, created.id)
  const finished = await lib.execute({
    action: 'finish_mock', id: mock.id, record: '# 记录', evaluation: '# 评估',
    scores: { intro: 8, tech: 7, project: 6, design: 7 }, techScope: ['Java', 'Kafka'],
  })
  assert.equal(finished.item.status, 'completed')
  assert.equal(finished.kept.length, 1)

  // Errors inside tools are surfaced with their code and do not crash the plugin.
  await assert.rejects(() => lib.execute({ action: 'get', id: 'iv-00000000-000000' }), /not-found/)
})

test('commands hand prepared tasks to the active agent', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-commands-'))
  const { ctx, commands } = createCtx()
  apply(ctx, { dataDir: dir })
  const byName = Object.fromEntries(commands.map(command => [command.name, command]))
  const followups = []
  const agent = { followup(message) { followups.push(message) } }

  const empty = await byName['resume-organize'].handler({ agent, rawInput: '' })
  assert.equal(empty.kind, 'error')

  const files = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-files-'))
  const resumeFile = path.join(files, 'resume.md')
  await fs.writeFile(resumeFile, '# 李四\n\n5 年前端经验，React、TypeScript。\n')
  const resume = await byName['resume-organize'].handler({ agent, rawInput: resumeFile })
  assert.equal(resume.kind, 'success')
  assert.equal(followups.length, 1)
  assert.match(followups[0].content[0].text, /resume-organize|我的简历/)

  const jd = await byName['jd-analyze'].handler({ agent, rawInput: '' })
  assert.equal(jd.kind, 'error')
  const jdFile = path.join(files, 'jd.txt')
  await fs.writeFile(jdFile, '招聘前端工程师：React、TypeScript、性能优化。')
  const jdResult = await byName['jd-analyze'].handler({ agent, rawInput: jdFile })
  assert.equal(jdResult.kind, 'success')
  assert.match(followups.at(-1).content[0].text, /JD分析/)

  const prep = await byName['interview-prep'].handler({ agent, rawInput: '' })
  assert.equal(prep.kind, 'error')
  const prepResult = await byName['interview-prep'].handler({ agent, rawInput: '示例公司 前端' })
  assert.equal(prepResult.kind, 'success')
  assert.match(followups.at(-1).content[0].text, /不预设语言或框架/)

  const mock = await byName['mock-interview'].handler({ agent, rawInput: '示例公司 前端' })
  assert.equal(mock.kind, 'success')
  assert.match(followups.at(-1).content[0].text, /自我介绍/)
  assert.match(followups.at(-1).content[0].text, /技术栈八股/)
  assert.match(followups.at(-1).content[0].text, /项目白板/)
  assert.match(followups.at(-1).content[0].text, /设计题/)
  assert.match(followups.at(-1).content[0].text, /不预设 Go 或其他技术栈/)

  // Weakness drill explains how to start when nothing has been collected yet.
  const drill = await byName['weakness-drill'].handler({ agent, rawInput: '' })
  assert.equal(drill.kind, 'error')
})

test('RPC channel rejects non-owner peers and maps routes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-rpc-'))
  let handler = null
  const ctx = {
    logger: { warn() {} },
    get() { return undefined },
    effect(fn) { fn(); return () => {} },
    inject(deps, callback) {
      if (!deps.includes('connection')) return undefined
      const c = {
        effect(fn) { fn(); return () => {} },
        connection: { rpc: { handle(channel, fn) { assert.equal(channel, '/interview-workbench'); handler = fn; return () => {} } } },
      }
      callback(c)
      return undefined
    },
  }
  apply(ctx, { dataDir: dir })
  assert.ok(handler)
  const denied = await handler('overview', {}, undefined, { principal: { kind: 'guest' } })
  assert.equal(denied.ok, false)
  assert.equal(denied.error.code, 'interview-workbench/forbidden')
  const allowed = await handler('overview', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(allowed.ok, true)
  assert.equal(allowed.value.retention.maxMocks, 3)
  const unknown = await handler('nope', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(unknown.error.code, 'unknown-endpoint')
  const emptySettings = await handler('settings.get', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(emptySettings.ok, true)
  assert.equal(emptySettings.value.sessionId, '')
  const bound = await handler('settings.bind', { sessionId: 'ses-workbench-1' }, undefined, { principal: { kind: 'owner' } })
  assert.equal(bound.ok, true)
  assert.equal(bound.value.sessionId, 'ses-workbench-1')
  const readBack = await handler('settings.get', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(readBack.value.sessionId, 'ses-workbench-1')
  const cleared = await handler('settings.clear', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(cleared.ok, true)
  assert.equal((await handler('settings.get', {}, undefined, { principal: { kind: 'owner' } })).value.sessionId, '')
  await assert.rejects(() => handler('settings.bind', { sessionId: '' }, undefined, { principal: { kind: 'owner' } }).then(result => {
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }), /不能为空/)

  const presetList = await handler('preset.list', {}, undefined, { principal: { kind: 'owner' } })
  assert.equal(presetList.ok, true)
  assert.equal(presetList.value.banks.length, 25)
  assert.equal(presetList.value.totalQuestions, 1696)
  assert.equal(presetList.value.banks.find(bank => bank.id === 'mysql').inMine, 0)
  const presetPage = await handler('preset.questions', { bankId: 'mysql', limit: 5 }, undefined, { principal: { kind: 'owner' } })
  assert.equal(presetPage.ok, true)
  assert.equal(presetPage.value.items.length, 5)
  assert.equal(presetPage.value.total, 115)
  const presetAnswer = await handler('preset.question', { bankId: 'mysql', questionId: presetPage.value.items[0].id }, undefined, { principal: { kind: 'owner' } })
  assert.equal(presetAnswer.ok, true)
  assert.ok(presetAnswer.value.answer.length > 50)
  const begun = await handler('upload.begin', { kind: 'resume', filename: 'a.md', size: 10 }, undefined, { principal: { kind: 'owner' } })
  assert.equal(begun.ok, true)
  assert.match(begun.value.url, /^\/interview-workbench\/upload\/[a-f0-9]{32}$/)
  const aborted = await handler('upload.abort', { uploadId: begun.value.uploadId }, undefined, { principal: { kind: 'owner' } })
  assert.equal(aborted.ok, true)
  assert.equal(aborted.value.aborted, true)
})

test('apply registers the media and upload web routes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-routes-'))
  const paths = []
  const ctx = {
    logger: { warn() {} },
    get() { return undefined },
    effect(fn) { fn(); return () => {} },
    inject(deps, callback) {
      if (deps.includes('connection') || !deps.includes('webServer')) return undefined
      const c = {
        effect(fn) { fn(); return () => {} },
        webServer: { register(route) { paths.push(route.path); return () => {} } },
      }
      callback(c)
      return undefined
    },
  }
  apply(ctx, { dataDir: dir })
  assert.deepEqual(paths.sort(), ['/interview-workbench/media', '/interview-workbench/upload'])
})
