/** Slash commands that hand a prepared task to the agent in the current session. */
import { randomUUID } from 'node:crypto'

/** One identified user message; the agent queues it as its own follow-up turn. */
const userMessage = text => ({
  id: randomUUID(),
  role: 'user',
  content: [{ type: 'text', text }],
  source: { kind: 'user' },
})

const message = error => (error instanceof Error ? error.message : String(error))

const looksLikePath = value => value.includes('/') || value.startsWith('~') || /\.[a-z0-9]{2,5}$/i.test(value)
const isId = (value, prefix) => new RegExp(`^${prefix}-[a-z0-9-]+$`).test(value)

/**
 * Register the workbench slash commands on the current session.
 * @param {any} ctx - Host context.
 * @param {object} ops - operations facade.
 */
export function registerCommands(ctx, ops) {
  return ctx.inject(['commands'], (c) => {
    const disposers = [
      c.commands.register({
        name: 'resume-organize',
        description: '把导入的简历整理成「我的简历」',
        input: { hint: '[简历 ID 或文件路径，留空取最近一份]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            let item
            if (raw === '') {
              const items = (await ops.list({ kind: 'resume' })).items
              item = items.find(entry => entry.status !== 'ready') ?? items[0]
            } else if (isId(raw, 'res')) {
              item = ops.brief(await ops.requireItem(raw))
            } else if (looksLikePath(raw)) {
              const imported = await ops.importResume({ path: raw })
              item = imported.item
            } else {
              return { kind: 'error', text: '请提供简历 ID（res-…）或简历文件路径。' }
            }
            if (!item) return { kind: 'error', text: '还没有导入简历。请先在面板「简历」页导入，或在命令后附上文件路径。' }
            if (item.kind !== 'resume') return { kind: 'error', text: `${item.id} 不是简历。` }
            agent.followup(userMessage(
              `请把简历 ${item.id}（${item.title}）整理成「我的简历」：先用 interview_library 的 get 分页读完 text（原文），`
              + '再按“面试工作台”技能里的简历整理规则，用 save_document 写入 doc=resume 的「我的简历.md」，'
              + `同时传入 profile（name、title、years、stack、highlights、projects）。完成后回复整理出的年限、技术栈和项目数。`,
            ))
            return { kind: 'success', text: `已发送简历整理任务：${item.title}（${item.id}）` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
      c.commands.register({
        name: 'jd-analyze',
        description: '分析岗位 JD，提取要求和考察重点',
        input: { hint: '[JD ID 或文件路径，留空取最近一份]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            let item
            if (raw === '') {
              const items = (await ops.list({ kind: 'jd' })).items
              item = items.find(entry => entry.status !== 'analyzed') ?? items[0]
            } else if (isId(raw, 'jd')) {
              item = ops.brief(await ops.requireItem(raw))
            } else if (looksLikePath(raw)) {
              const imported = await ops.importJd({ path: raw })
              item = imported.item
            } else {
              return { kind: 'error', text: '请提供 JD ID（jd-…）或 JD 文件路径；也可以直接在面板「岗位 JD」页粘贴文本导入。' }
            }
            if (!item) return { kind: 'error', text: '还没有导入岗位 JD。请先在面板「岗位 JD」页导入，或在命令后附上文件路径。' }
            if (item.kind !== 'jd') return { kind: 'error', text: `${item.id} 不是岗位 JD。` }
            agent.followup(userMessage(
              `请分析岗位 JD ${item.id}（${item.title}）：先用 interview_library 的 get 分页读完 text（JD 原文），`
              + '按“面试工作台”技能的 JD 分析规则，用 save_document 写入 doc=analysis 的「JD分析.md」，'
              + '同时传入 jdSummary（keywords、level、focus、rounds）和 summary 一句话概括。'
              + '完成后回复岗位画像、硬性要求、技术关键词和预测考察重点，并提示用户可用 /interview-prep '
              + `${item.id} 生成准备大纲。`,
            ))
            return { kind: 'success', text: `已发送 JD 分析任务：${item.title}（${item.id}）` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
      c.commands.register({
        name: 'interview-organize',
        description: '把面试音频识别稿或面试笔记整理成转写稿和面试分析',
        input: { hint: '[面试记录 ID，留空取最近待整理的一条]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            let item
            if (raw === '') {
              const items = (await ops.list({ kind: 'interview' })).items
              item = items.find(entry => entry.status === 'transcribed')
                ?? items.find(entry => entry.inputType === 'notes' && entry.status !== 'analyzed')
                ?? items.find(entry => entry.status === 'imported' && entry.docs?.raw)
                ?? items[0]
            } else if (isId(raw, 'iv')) {
              item = ops.brief(await ops.requireItem(raw))
            } else {
              return { kind: 'error', text: '请提供面试记录 ID（iv-…），或在面板「面试」页导入音频或笔记。' }
            }
            if (!item) return { kind: 'error', text: '还没有面试记录。请先在面板「面试」页导入面试音频或面试笔记。' }
            if (item.kind !== 'interview') return { kind: 'error', text: `${item.id} 不是面试记录。` }
            if (item.inputType === 'audio' && !item.docs?.raw) {
              return { kind: 'error', text: `${item.id} 还没有原始识别稿，请先在面板里完成音频转写。` }
            }
            if (item.inputType !== 'audio' && !item.docs?.notes) {
              return { kind: 'error', text: `${item.id} 还没有面试笔记原文。` }
            }
            const instruction = item.inputType === 'audio'
              ? `这是音频导入的面试记录：先完整读取 raw（原始识别，分页），按技能规则用 save_document 写入 doc=transcript（分角色转写稿，带时间段和【待核】），再写入 doc=analysis（面试分析）。`
              : `这是笔记导入的面试记录：先读取 notes（面试笔记原文），按技能规则用 save_document 写入 doc=analysis（面试分析）；如果笔记是问答对话，再补写 doc=transcript（转写稿，注明根据笔记整理）。`
            agent.followup(userMessage(
              `请整理面试记录 ${item.id}（${item.title}）并沉淀复盘：${instruction}`
              + '写 analysis 时同时传入 keyPoints（3–6 个关键点）。'
              + '然后用 interview_insights 先列出已有薄弱点和题目，再把本场暴露的薄弱点和真题幂等写入（带 interviewId 和原文引文），'
              + '完成后回复：新增/合并的薄弱点数、题目数，以及最该改进的三点。',
            ))
            return { kind: 'success', text: `已发送面试整理任务：${item.title}（${item.id}）` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
      c.commands.register({
        name: 'interview-prep',
        description: '根据岗位 JD 生成或刷新面试准备大纲与备战计划',
        input: { hint: '[JD ID / 备战 ID / 公司或岗位，留空取进行中的备战]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            let prep
            if (isId(raw, 'pr')) {
              prep = ops.brief(await ops.requireItem(raw))
            } else if (isId(raw, 'jd')) {
              const jd = await ops.requireItem(raw)
              if (jd.kind !== 'jd') return { kind: 'error', text: `${raw} 不是岗位 JD。` }
              const existing = (await ops.list({ kind: 'prep' })).items.find(entry => entry.jdId === raw)
              prep = existing ?? await ops.createPrep({ jdId: raw })
            } else if (raw !== '') {
              const existing = (await ops.list({ kind: 'prep' })).items
                .find(entry => entry.status !== 'done' && `${entry.company} ${entry.role} ${entry.title}`.includes(raw))
              prep = existing ?? await ops.createPrep({ company: raw })
            } else {
              const active = (await ops.list({ kind: 'prep' })).items.filter(entry => entry.status !== 'done')
              prep = active[0]
              if (!prep) return { kind: 'error', text: '还没有备战计划。请在面板「备战」页新建，或使用 /interview-prep <JD ID 或公司岗位>。' }
            }
            if (prep.kind !== 'prep') return { kind: 'error', text: `${prep.id} 不是备战计划。` }
            agent.followup(userMessage(
              `请为备战 ${prep.id}（${prep.title}）生成或刷新完整的面试准备：`
              + `先用 interview_prep 的 context 读取 ${prep.id} 的上下文（简历、关联 JD、同公司历史面试分析、未掌握薄弱点和题库）；`
              + '再按“面试工作台”技能的准备规则，用 save_document 写入 outline（准备大纲）、questions（针对性押题与提纲）、pitch（自我介绍与项目讲述），'
              + '并用 save_plan 写入按天拆分的备战计划（保留沿用条目的 id 以保留打卡状态）。'
              + '技术栈范围完全根据简历和 JD 确定，不预设语言或框架。完成后回复：匹配度结论、最优先的 3 个缺口、计划天数与押题数量。',
            ))
            return { kind: 'success', text: `已发送备战任务：${prep.title}（${prep.id}）` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
      c.commands.register({
        name: 'mock-interview',
        description: '开始一场模拟面试（自我介绍、技术栈八股、项目白板、设计题）',
        input: { hint: '[模拟 ID / JD ID / 备战 ID / 公司或岗位，留空按当前简历新建]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            let mock
            if (isId(raw, 'mk')) {
              const existing = await ops.requireItem(raw)
              if (existing.kind !== 'mock') return { kind: 'error', text: `${raw} 不是模拟面试记录。` }
              if (existing.status !== 'draft') return { kind: 'error', text: `${raw} 已经结束，请新建一场模拟面试。` }
              mock = ops.brief(existing)
            } else if (isId(raw, 'jd')) {
              const jd = await ops.requireItem(raw)
              if (jd.kind !== 'jd') return { kind: 'error', text: `${raw} 不是岗位 JD。` }
              const prep = (await ops.list({ kind: 'prep' })).items.find(entry => entry.jdId === raw)
              mock = await ops.createMock({ jdId: raw, prepId: prep?.id ?? '' })
            } else if (isId(raw, 'pr')) {
              const prep = await ops.requireItem(raw)
              if (prep.kind !== 'prep') return { kind: 'error', text: `${raw} 不是备战计划。` }
              mock = await ops.createMock({ prepId: raw, jdId: prep.jdId ?? '' })
            } else {
              const parts = raw.split(/[\s·/]+/).filter(Boolean)
              mock = await ops.createMock({ company: parts[0] ?? '', role: parts.slice(1).join(' ') })
            }
            agent.followup(userMessage(
              `请主持本次模拟面试 ${mock.id}（${mock.title}）：先用 interview_prep 的 mock_context（mockId=${mock.id}）读取简历、目标 JD、备战大纲、薄弱点、题库和相关面试分析，`
              + '再按“面试工作台”技能的模拟面试规则依次进行四个环节：一、自我介绍；二、技术栈八股；三、项目白板；四、设计题。'
              + '技术范围完全根据简历和 JD 确定并在开场公布，不预设 Go 或其他技术栈。'
              + '现在开始向候选人提问。',
            ))
            return { kind: 'success', text: `模拟面试已开始：${mock.title}（${mock.id}）` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
      c.commands.register({
        name: 'weakness-drill',
        description: '针对薄弱点或题库进行专项抽题练习',
        input: { hint: '[薄弱点 ID 或主题，留空取最需要攻克的薄弱点]' },
        async handler({ agent, rawInput }) {
          try {
            const raw = rawInput.trim()
            const listed = await ops.listWeaknesses({})
            let weakness = null
            let topic = raw
            if (isId(raw, 'wk')) {
              weakness = listed.items.find(entry => entry.id === raw) ?? null
              if (!weakness) return { kind: 'error', text: `找不到薄弱点：${raw}` }
              topic = weakness.topic
            } else if (raw !== '') {
              const lower = raw.toLowerCase()
              weakness = listed.items.find(entry => entry.topic.toLowerCase().includes(lower) || (entry.tags ?? []).some(tag => tag.toLowerCase().includes(lower))) ?? null
              if (weakness) topic = weakness.topic
            } else {
              const rank = { high: 3, medium: 2, low: 1 }
              weakness = listed.items.filter(entry => entry.status !== 'mastered')
                .sort((a, b) => (rank[b.severity] ?? 0) - (rank[a.severity] ?? 0) || (b.evidence?.length ?? 0) - (a.evidence?.length ?? 0))[0] ?? null
              if (!weakness) return { kind: 'error', text: '薄弱点库里没有待攻克的条目。可以先在面板「复盘/薄弱点」页沉淀一场面试。' }
              topic = weakness.topic
            }
            agent.followup(userMessage(
              `请针对薄弱点开展一次专项练习：主题「${topic}」${weakness ? `（薄弱点 ID：${weakness.id}，${weakness.suggestion || '无建议'}）` : '（未匹配到已有条目，请按主题出题）'}。`
              + '先用 interview_insights 读取该薄弱点和题库里相关题目（包含答题提纲），然后一次只问一道题，等候选人回答后再评估并追问，共 2–3 题。'
              + '结束后用 record_practice 记录结果（weaknessIds、questionIds、result=pass/partial/fail 和 note），并给出简短的改进建议。',
            ))
            return { kind: 'success', text: `已发送专项练习任务：${topic}` }
          } catch (error) {
            return { kind: 'error', text: message(error) }
          }
        },
      }),
    ]
    return c.effect(() => () => {
      for (const dispose of disposers) dispose()
    }, 'interview-workbench: commands')
  })
}
