import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createOperations } from '../lib/operations.js'

const PRESET_DIR = path.join(process.cwd(), 'presets', 'xiaolincoding')

async function makeOps() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'interview-workbench-preset-'))
  return createOperations({ config: { dataDir: dir }, getSpeech: () => null })
}

test('bundled xiaolincoding preset index covers every /interview page with complete structured banks', async () => {
  const index = JSON.parse(await fs.readFile(path.join(PRESET_DIR, 'index.json'), 'utf8'))
  assert.equal(index.banks.length, 25)
  assert.equal(index.groups.length, 10)
  assert.equal(index.totalQuestions, 1696)
  assert.equal(index.banks.reduce((sum, bank) => sum + bank.questionCount, 0), 1696)
  const expectedGroups = ['Java面试篇', 'C++面试篇', 'Golang面试篇', 'Python面试篇', '数据库面试篇', '计算机基础面试篇', '架构设计面试篇', '工具命令面试篇', '测试开发面试篇', '后端进阶面试篇']
  for (const name of expectedGroups) assert.ok(index.groups.some(group => group.includes(name)), name)
  for (const meta of index.banks) {
    const bank = JSON.parse(await fs.readFile(path.join(PRESET_DIR, meta.file), 'utf8'))
    assert.equal(bank.id, meta.id)
    assert.ok(bank.sections.length > 0, meta.id)
    let count = 0
    for (const section of bank.sections) {
      assert.ok(section.title.length > 0)
      for (const question of section.questions) {
        assert.ok(question.id.startsWith(`${meta.id}-`))
        assert.ok(question.question.length > 0, `${meta.id} empty question`)
        assert.ok(question.answer.length > 0, `${meta.id} empty answer: ${question.question}`)
        count++
      }
    }
    assert.equal(count, meta.questionCount, meta.id)
  }
})

test('preset banks can be listed, imported, re-imported idempotently and removed', async () => {
  const ops = await makeOps()
  const listed = await ops.listPresetBanks()
  assert.equal(listed.banks.length, 25)
  assert.equal(listed.selectedCount, 0)
  const java = listed.banks.find(bank => bank.id === 'java')
  assert.equal(java.title, 'Java基础面试题')
  assert.equal(java.questionCount, 79)
  assert.equal(java.selected, false)

  const imported = await ops.importPresetBank({ bankId: 'java' })
  assert.equal(imported.added, 79)
  assert.equal(imported.merged, 0)
  assert.equal(imported.total, 79)
  assert.equal(imported.selected, true)

  const page = await ops.listQuestions({ bank: 'java', limit: 500 })
  assert.equal(page.total, 79)
  assert.equal(page.truncated, false)
  assert.equal(page.counts.preset, 79)
  assert.equal(page.counts.mine, 0)
  assert.equal(page.items[0].preset.source, 'xiaolincoding')
  assert.equal(page.items[0].preset.bankTitle, 'Java基础面试题')
  assert.ok(page.items[0].referenceAnswer.length > 50)
  assert.equal(page.items[0].mastery, 'weak')
  assert.ok(page.items[0].category.length > 0)
  assert.equal(page.allBanks[0].bankId, 'java')

  // Mastery changes survive a re-import; no duplicate questions are created.
  const first = page.items[0]
  await ops.setQuestionMastery({ id: first.id, mastery: 'strong' })
  const again = await ops.importPresetBank({ bankId: 'java' })
  assert.equal(again.added, 0)
  assert.equal(again.merged, 79)
  const after = await ops.listQuestions({ bank: 'java', limit: 500 })
  assert.equal(after.total, 79)
  assert.equal(after.items.find(item => item.id === first.id).mastery, 'strong')

  const listedAfter = await ops.listPresetBanks()
  assert.equal(listedAfter.selectedCount, 1)
  assert.equal(listedAfter.banks.find(bank => bank.id === 'java').selected, true)

  const removed = await ops.removePresetBank({ bankId: 'java' })
  assert.equal(removed.removed, 79)
  assert.equal((await ops.listQuestions({ limit: 100 })).total, 0)
  assert.equal((await ops.listPresetBanks()).selectedCount, 0)
  await assert.rejects(() => ops.importPresetBank({ bankId: 'nope' }), /找不到预置题库/)
  await assert.rejects(() => ops.importPresetBank({ bankId: 'not-a-bank' }), /无效的预置题库/)
  await assert.rejects(() => ops.importPresetBank({ bankId: '../etc' }), /无效的预置题库/)
})

test('importing a preset merges with an existing question with the same text without taking it over', async () => {
  const ops = await makeOps()
  const bank = JSON.parse(await fs.readFile(path.join(PRESET_DIR, 'java.json'), 'utf8'))
  const sample = bank.sections[0].questions[0]
  const own = await ops.upsertQuestion({ text: sample.question, category: '我的分类', outline: '我自己的提纲' })
  assert.equal(own.created, true)

  const imported = await ops.importPresetBank({ bankId: 'java' })
  assert.equal(imported.added, bank.questionCount - 1)
  assert.equal(imported.merged, 1)
  const all = await ops.listQuestions({ limit: 500 })
  assert.equal(all.total, bank.questionCount)
  const merged = all.items.find(item => item.id === own.item.id)
  assert.equal(merged.outline, '我自己的提纲')
  assert.equal(merged.referenceAnswer, sample.answer)
  assert.equal(merged.preset, undefined)
  assert.equal(merged.referenceSource.bankId, 'java')

  await ops.removePresetBank({ bankId: 'java' })
  const remaining = await ops.listQuestions({ limit: 500 })
  assert.equal(remaining.total, 1)
  assert.equal(remaining.items[0].id, own.item.id)
  assert.equal(remaining.items[0].referenceAnswer, undefined)
  assert.equal(remaining.items[0].outline, '我自己的提纲')
})

test('question listing filters by source, category, mastery and supports pagination', async () => {
  const ops = await makeOps()
  await ops.importPresetBank({ bankId: 'git' })
  await ops.upsertQuestion({ text: '我自己的问题：如何做幂等？', category: '消息队列', mastery: 'ok' })
  const all = await ops.listQuestions({ limit: 10 })
  assert.equal(all.total, 25)
  assert.equal(all.items.length, 10)
  assert.equal(all.truncated, true)
  assert.equal(all.counts.preset, 24)
  assert.equal(all.counts.mine, 1)
  const page3 = await ops.listQuestions({ limit: 10, offset: 20 })
  assert.equal(page3.items.length, 5)
  assert.equal(page3.truncated, false)

  const mine = await ops.listQuestions({ source: 'mine' })
  assert.equal(mine.total, 1)
  assert.equal(mine.items[0].text, '我自己的问题：如何做幂等？')
  const preset = await ops.listQuestions({ source: 'preset', limit: 500 })
  assert.equal(preset.total, 24)
  assert.ok(preset.items.every(item => item.preset.bankId === 'git'))
  const byCategory = await ops.listQuestions({ category: preset.allCategories[0], limit: 500 })
  assert.ok(byCategory.total > 0)
  assert.ok(byCategory.items.every(item => item.category === preset.allCategories[0]))
  const byQuery = await ops.listQuestions({ query: 'rebase' })
  assert.ok(byQuery.total >= 1)
  const firstPageId = all.items[0].id
  const withOffset = await ops.listQuestions({ limit: 1, offset: 1 })
  assert.notEqual(withOffset.items[0].id, firstPageId)
})
