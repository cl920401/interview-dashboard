/** Agent tools over the interview workspace: archive, prep plans, and insight stores. */
import { OpError, int, str } from './util.js'

const text = (key, description) => ({ type: 'string', description: key ? `${description}（${key}）` : description })
const bool = description => ({ type: 'boolean', description })
const strArray = description => ({ type: 'array', items: { type: 'string' }, description })

const libraryParameters = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: {
      type: 'string',
      enum: [
        'overview', 'list', 'get', 'search', 'save_document', 'set_default_resume',
        'import_resume', 'import_jd', 'import_audio', 'import_notes',
        'start_transcription', 'transcribe_status', 'transcribe_list', 'transcribe_cancel',
        'finish_mock', 'remove',
      ],
      description: '要执行的操作。list/get/search 读取；import_* 导入（岗位 JD 支持文本、PDF/DOCX/MD/TXT 文档以及 JPG/PNG/WebP 等截图，截图会本地 OCR 识别文字）；save_document 写入整理后的文档；finish_mock 结束并保存模拟面试；remove 删除条目。',
    },
    id: text('id', '条目 ID，例如 iv-20261221-ab12cd、mk-…、res-…'),
    kind: { type: 'string', enum: ['resume', 'jd', 'interview', 'mock', 'prep'], description: 'list/search：按类型筛选。' },
    status: text('status', 'list：按状态筛选。'),
    company: text('company', '公司名称；list 按公司筛选，import_* 写入公司'),
    role: text('role', '岗位名称'),
    round: text('round', '面试轮次'),
    interviewDate: text('interviewDate', '面试日期（例如 2026-12-21）'),
    query: text('query', 'list 模糊搜索；search 全文检索关键词（空格分隔多个词）'),
    doc: text('doc', 'get：读取哪篇文档；save_document：写入哪篇。resume: text/resume；jd: text/analysis；interview: notes/raw/transcript/analysis；mock: record/evaluation；prep: outline/plan/questions/pitch/review'),
    offset: { type: 'integer', description: 'get：从第几个字符开始读（默认 0）。search：从第几条结果开始（默认 0）。' },
    limit: { type: 'integer', description: 'get：最多返回多少字符（默认 6000，上限 60000）。search：最多返回多少条结果（默认 20，上限 100）。' },
    text: text('text', 'import_jd/import_notes：直接粘贴的文本（与 path 二选一）；save_document：要写入的完整 Markdown 内容'),
    path: text('path', 'import_*：要导入的文件绝对路径（import_jd 支持文档和图片截图）'),
    title: text('title', '条目标题；留空取文件名或文本首行'),
    language: { type: 'string', enum: ['auto', 'zh', 'en', 'yue', 'ja', 'ko'], description: '音频语言提示（默认 auto）' },
    recordingPath: text('recordingPath', 'start_transcription：录音文件绝对路径（不传 id 时新建音频面试记录）'),
    jobId: text('jobId', 'transcribe_status/transcribe_cancel：任务 ID'),
    keyPoints: {
      type: 'array',
      description: 'save_document：可选关键点（最多 8 条）。',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title'],
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          quote: { type: 'string' },
          start: { type: 'number' },
        },
      },
    },
    profile: {
      type: 'object',
      description: 'save_document(resume)：结构化简历摘要，写入 meta.profile。',
      additionalProperties: false,
      properties: {
        name: { type: 'string' },
        title: { type: 'string' },
        years: { type: 'string' },
        stack: strArray('技术栈关键词'),
        highlights: strArray('核心亮点'),
        projects: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: { name: { type: 'string' }, role: { type: 'string' }, summary: { type: 'string' } },
          },
        },
      },
    },
    summary: { type: 'string', description: 'save_document(jd.analysis)：JD 摘要（≤600 字）；finish_mock：一句话总评。' },
    jdSummary: {
      type: 'object',
      description: 'save_document(jd.analysis)：结构化 JD 标签。',
      additionalProperties: false,
      properties: {
        keywords: strArray('技术关键词'),
        level: { type: 'string' },
        focus: strArray('考察重点'),
        rounds: strArray('预测面试轮次'),
      },
    },
    record: text('record', 'finish_mock：整场模拟面试问答记录 Markdown'),
    evaluation: text('evaluation', 'finish_mock：分环节评估 Markdown'),
    scores: {
      type: 'object',
      description: 'finish_mock：四环节得分（0–10），total 可省略由平均分计算。',
      additionalProperties: false,
      properties: {
        intro: { type: 'number' }, tech: { type: 'number' }, project: { type: 'number' }, design: { type: 'number' }, total: { type: 'number' },
      },
    },
    techScope: strArray('finish_mock：本场实际考察的技术范围'),
  },
}

const prepParameters = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'get', 'context', 'create', 'update', 'save_plan', 'save_document', 'toggle_plan_item', 'mock_context', 'create_mock'],
      description: '备战、上下文和模拟面试操作用作。context/mock_context 返回有长度上限的上下文包；更长内容用 interview_library.get 分页读取。',
    },
    id: text('id', '备战 pr-…、模拟 mk-… 或 JD jd-… 条目 ID'),
    prepId: text('prepId', 'context：备战 ID'),
    jdId: text('jdId', 'context/create：JD ID；create_mock 关联 JD'),
    company: text('company', '公司名称'),
    role: text('role', '岗位名称'),
    round: text('round', '面试轮次'),
    interviewAt: text('interviewAt', '面试时间（ISO 8601，例如 2026-12-25T10:00:00+08:00）；留空表示未定'),
    focus: text('focus', '侧重点'),
    resumeId: text('resumeId', '关联简历 ID；留空取当前简历'),
    title: text('title', '标题'),
    status: { type: 'string', enum: ['planned', 'preparing', 'ready', 'done'], description: 'update：备战状态' },
    doc: { type: 'string', enum: ['outline', 'plan', 'questions', 'pitch', 'review'], description: 'save_document：写入哪篇文档（准备大纲/备战计划/押题与提纲/自我介绍与项目讲述/复盘）' },
    text: text('text', 'save_document：完整 Markdown 内容'),
    items: {
      type: 'array',
      description: 'save_plan：计划条目。重新生成时请保留要沿用条目的 id 以保留完成状态；没有 id 的条目视为新增。',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title'],
        properties: {
          id: { type: 'string' },
          day: { type: 'integer' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          title: { type: 'string' },
          type: { type: 'string', description: 'review / practice / recite / mock / rest 等' },
          topics: strArray('主题'),
          weaknessIds: strArray('关联薄弱点 ID'),
          minutes: { type: 'integer' },
          done: { type: 'boolean' },
        },
      },
    },
    itemId: text('itemId', 'toggle_plan_item：计划条目 ID'),
    done: bool('toggle_plan_item：目标完成状态'),
    style: { type: 'string', enum: ['standard', 'strict', 'stress'], description: 'create_mock：面试官风格' },
    mockId: text('mockId', 'mock_context：模拟面试 ID（也可用 id）'),
  },
}

const evidenceSchema = {
  type: 'array',
  description: '证据列表（来自面试分析/复盘的原话或事实，带来源 ID）。',
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      interviewId: { type: 'string' },
      company: { type: 'string' },
      date: { type: 'string' },
      quote: { type: 'string', description: '原文或事实摘录，不超过 500 字' },
      note: { type: 'string' },
    },
  },
}

const insightsParameters = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: {
      type: 'string',
      enum: [
        'summary', 'list_weaknesses', 'upsert_weakness', 'set_weakness_status', 'remove_weakness',
        'list_presets', 'list_questions', 'preset_questions', 'preset_answer', 'supplement_preset', 'link_preset', 'unlink_preset', 'upsert_question', 'set_question_mastery', 'remove_question', 'record_practice',
      ],
      description: '薄弱点与题库读写。upsert_* 会按 ID 或规范化文本去重合并，跨场次重复只追加证据。',
    },
    id: text('id', '条目 ID（wk-… 或 qs-…）'),
    mergeInto: text('mergeInto', 'upsert_*：合并到已有条目 ID'),
    topic: text('topic', 'upsert_weakness：薄弱点主题（简洁、可复用，例如“消息队列重复消费”）'),
    tags: strArray('标签（技术领域、题型等，自由文本）'),
    severity: { type: 'string', enum: ['high', 'medium', 'low'], description: '严重度' },
    status: { type: 'string', enum: ['open', 'practicing', 'mastered'], description: '薄弱点状态' },
    suggestion: text('suggestion', '改进建议（具体可执行）'),
    evidence: evidenceSchema,
    category: text('category', '题目分类（自由文本，按岗位技术栈生成）'),
    text: text('text', 'upsert_question：题干'),
    companies: strArray('出现过该题的公司'),
    outline: text('outline', 'upsert_question：答题提纲/要点'),
    mastery: { type: 'string', enum: ['weak', 'ok', 'strong'], description: '题目掌握度' },
    sources: {
      type: 'array',
      description: 'upsert_question：题目来源（去重用）。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { interviewId: { type: 'string' }, company: { type: 'string' }, quote: { type: 'string' } },
      },
    },
    weaknessIds: strArray('list/set/remove/record_practice：薄弱点 ID'),
    questionIds: strArray('list/set/remove/record_practice：题目 ID'),
    query: text('query', 'list_*：模糊搜索'),
    tag: text('tag', 'list_weaknesses：按标签筛选'),
    source: { type: 'string', enum: ['preset', 'mine'], description: 'list_questions：preset 只看已关联预置答案的题目，mine 只看未关联预置的题目。' },
    bank: text('bank', 'list_questions：按已关联的预置题库 ID 筛选；preset_questions 也可用 bankId。'),
    bankId: text('bankId', 'preset_questions/preset_answer/supplement_preset/link_preset：预置题库 ID，例如 java、mysql、golang；可先调用 list_presets 查看。'),
    section: text('section', 'preset_questions：按分节（section id，如 s01）筛选。'),
    presetQuestionId: text('presetQuestionId', 'preset_questions/preset_answer/link_preset/ignore：预置题库内的题目 ID，例如 java-001。'),
    questionId: text('questionId', 'link_preset/unlink_preset：我的题库里的题目 ID（qs-…）。'),
    offset: { type: 'integer', description: 'list_questions/preset_questions：从第几条开始返回（默认 0）。' },
    limit: { type: 'integer', description: 'list_questions：默认 200、上限 500；preset_questions：默认 20、上限 100。' },
    result: { type: 'string', enum: ['pass', 'partial', 'fail'], description: 'record_practice：本轮练习结果' },
    note: text('note', 'record_practice：备注'),
  },
}

function wrap(error) {
  if (error instanceof OpError) return new Error(`[${error.code}] ${error.message}`)
  return error instanceof Error ? error : new Error(String(error))
}

async function runLibrary(ops, args) {
  const action = str(args.action, 40)
  switch (action) {
    case 'overview': return await ops.overview()
    case 'list': return await ops.list({ kind: str(args.kind, 20), status: str(args.status, 30), company: str(args.company, 100), query: str(args.query, 100) })
    case 'get': {
      const id = str(args.id, 80)
      if (id === '') throw new OpError('missing-argument', 'get 需要 id')
      return await ops.get({
        id, doc: str(args.doc, 40), offset: int(args.offset, 0, 0, 10_000_000), limit: int(args.limit, 6000, 200, 60000),
      })
    }
    case 'search': {
      const query = str(args.query, 100)
      if (query === '') throw new OpError('missing-argument', 'search 需要 query')
      return await ops.search({
        query, kind: str(args.kind, 20), offset: int(args.offset, 0, 0, 100_000), limit: int(args.limit, 20, 1, 100),
      })
    }
    case 'save_document': {
      return await ops.saveDocument({
        id: args.id, doc: args.doc, text: args.text, keyPoints: args.keyPoints,
        profile: args.profile, summary: args.jdSummary ?? args.summary,
      })
    }
    case 'set_default_resume': return await ops.setDefaultResume({ id: args.id })
    case 'import_resume': return await ops.importResume({ path: args.path, title: args.title })
    case 'import_jd': return await ops.importJd({ path: args.path, text: args.text, company: args.company, role: args.role, title: args.title })
    case 'import_audio': {
      return await ops.importAudio({
        path: args.path, company: args.company, role: args.role, round: args.round,
        interviewDate: args.interviewDate, title: args.title, language: args.language,
      })
    }
    case 'import_notes': {
      return await ops.importNotes({
        path: args.path, text: args.text, company: args.company, role: args.role,
        round: args.round, interviewDate: args.interviewDate, title: args.title,
      })
    }
    case 'start_transcription': {
      return await ops.startTranscription({
        id: args.id, recordingPath: args.recordingPath, company: args.company, role: args.role,
        round: args.round, title: args.title, language: args.language,
      })
    }
    case 'transcribe_status': return await ops.jobStatus({ jobId: args.jobId })
    case 'transcribe_list': return ops.jobs()
    case 'transcribe_cancel': return ops.cancelJob({ jobId: args.jobId })
    case 'finish_mock': {
      return await ops.finishMock({
        id: args.id, record: args.record, evaluation: args.evaluation, scores: args.scores,
        techScope: args.techScope, summary: args.summary,
      })
    }
    case 'remove': {
      const id = str(args.id, 80)
      if (id === '') throw new OpError('missing-argument', 'remove 需要 id')
      if (id.startsWith('iv-')) return await ops.removeInterview({ id })
      if (id.startsWith('mk-')) return await ops.removeMock({ id })
      return await ops.removeItem({ id })
    }
    default: throw new OpError('unknown-action', `未知操作：${action}`)
  }
}

async function runPrep(ops, args) {
  const action = str(args.action, 40)
  switch (action) {
    case 'list': return await ops.list({ kind: 'prep' })
    case 'get': return await ops.get({ id: args.id })
    case 'context': {
      return await ops.prepContext({
        prepId: args.prepId ?? (typeof args.id === 'string' && args.id.startsWith('pr-') ? args.id : undefined),
        jdId: args.jdId, company: args.company,
      })
    }
    case 'create': {
      return await ops.createPrep({
        company: args.company, role: args.role, round: args.round, interviewAt: args.interviewAt,
        focus: args.focus, jdId: args.jdId, resumeId: args.resumeId, title: args.title,
      })
    }
    case 'update': {
      return await ops.updatePrep({
        id: args.id, company: args.company, role: args.role, round: args.round, interviewAt: args.interviewAt,
        focus: args.focus, jdId: args.jdId, resumeId: args.resumeId, title: args.title, status: args.status,
      })
    }
    case 'save_plan': return await ops.setPlan({ id: args.id, items: args.items })
    case 'save_document': {
      for (const key of ['summary', 'jdSummary']) delete args[key]
      return await ops.saveDocument({ id: args.id, doc: args.doc, text: args.text })
    }
    case 'toggle_plan_item': return await ops.togglePlanItem({ id: args.id, itemId: args.itemId, done: args.done })
    case 'mock_context': return await ops.mockContext({ id: args.mockId ?? args.id })
    case 'create_mock': {
      return await ops.createMock({
        company: args.company, role: args.role, resumeId: args.resumeId, jdId: args.jdId, prepId: args.prepId,
        style: args.style, focus: args.focus,
      })
    }
    default: throw new OpError('unknown-action', `未知操作：${action}`)
  }
}

async function runInsights(ops, args) {
  const action = str(args.action, 40)
  switch (action) {
    case 'summary': return await ops.insightsSummary()
    case 'list_weaknesses': {
      return await ops.listWeaknesses({
        status: str(args.status, 20), severity: str(args.severity, 20), tag: str(args.tag, 60), query: str(args.query, 100),
      })
    }
    case 'upsert_weakness': {
      return await ops.upsertWeakness({
        id: args.id, mergeInto: args.mergeInto, topic: args.topic, tags: args.tags, severity: args.severity,
        status: args.status, suggestion: args.suggestion, evidence: args.evidence,
      })
    }
    case 'set_weakness_status': return await ops.setWeaknessStatus({ id: args.id, status: args.status })
    case 'remove_weakness': return await ops.removeWeakness({ id: args.id })
    case 'list_presets': return await ops.listPresetBanks()
    case 'list_questions': {
      return await ops.listQuestions({
        category: str(args.category, 60), mastery: str(args.mastery, 20), query: str(args.query, 120),
        bank: str(args.bank, 60), source: str(args.source, 20),
        offset: int(args.offset, 0, 0, 1_000_000), limit: int(args.limit, 200, 1, 500),
      })
    }
    case 'preset_questions': {
      return await ops.presetQuestions({
        bankId: args.bankId ?? args.bank, section: str(args.section, 20), mastery: str(args.mastery, 20),
        query: str(args.query, 100), offset: int(args.offset, 0, 0, 1_000_000), limit: int(args.limit, 20, 1, 100),
      })
    }
    case 'preset_answer': {
      return await ops.presetQuestion({ bankId: args.bankId ?? args.bank, questionId: args.presetQuestionId })
    }
    case 'supplement_preset': {
      return await ops.supplementPresetQuestion({ bankId: args.bankId ?? args.bank, questionId: args.presetQuestionId })
    }
    case 'unlink_preset': return await ops.unlinkQuestionPreset({ questionId: args.questionId ?? args.id })
    case 'link_preset': {
      return await ops.linkQuestionPreset({
        questionId: args.questionId ?? args.id, bankId: args.bankId ?? args.bank, presetQuestionId: args.presetQuestionId,
      })
    }
    case 'upsert_question': {
      return await ops.upsertQuestion({
        id: args.id, mergeInto: args.mergeInto, text: args.text, category: args.category, companies: args.companies,
        outline: args.outline, mastery: args.mastery, sources: args.sources,
      })
    }
    case 'set_question_mastery': return await ops.setQuestionMastery({ id: args.id, mastery: args.mastery })
    case 'remove_question': return await ops.removeQuestion({ id: args.id })
    case 'record_practice': {
      return await ops.recordPractice({
        weaknessIds: args.weaknessIds, questionIds: args.questionIds, result: args.result, note: args.note,
      })
    }
    default: throw new OpError('unknown-action', `未知操作：${action}`)
  }
}

const render = (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }]

/**
 * Register `interview_library`, `interview_prep`, and `interview_insights`.
 * @param {any} ctx - context carrying the tools registry.
 * @param {object} ops - operations facade.
 * @returns disposer removing all three tools.
 */
export function registerTools(ctx, ops) {
  const register = (name, description, parameters, execute, title) => ctx.tools.register({
    name,
    host: 'independent',
    description,
    parameters,
    output: { schema: {}, render },
    async execute(args) {
      try {
        return await execute(args ?? {})
      } catch (error) {
        throw wrap(error)
      }
    },
    presentCall(args) {
      return { card: 'generic', title: `${title}：${str(args?.action, 40)}`, kind: 'other', rawInput: args }
    },
  })
  const library = register(
    'interview_library',
    '管理本机面试工作台：导入简历、岗位 JD、面试音频、面试笔记；读取和写入整理后的文档（我的简历、JD 分析、转写稿、面试分析、准备大纲、押题等）；开始/查询本地音频转写；结束并保存模拟面试（系统只保留最近 3 次已完成模拟）。'
      + '读取长文档用 get 的 offset/limit 分页；save_document 会覆盖同名的已有文档。',
    libraryParameters,
    args => runLibrary(ops, args),
    '面试工作台',
  )
  const prep = register(
    'interview_prep',
    '面试备战：读取备战上下文（简历、JD、历史面试分析、薄弱点、题库），创建/更新备战，保存准备大纲/押题/自我介绍/复盘，写入结构化备战计划（按 ID 保留打卡状态），以及创建模拟面试草稿并读取模拟上下文。',
    prepParameters,
    args => runPrep(ops, args),
    '面试备战',
  )
  const insights = register(
    'interview_insights',
    '维护跨场次的薄弱点库和题库：upsert 去重合并（同一主题只追加证据，同一题干不重复计数），设置掌握状态，记录专项练习结果（pass/partial/fail 会更新掌握度）。',
    insightsParameters,
    args => runInsights(ops, args),
    '面试洞察',
  )
  return () => {
    library()
    prep()
    insights()
  }
}
