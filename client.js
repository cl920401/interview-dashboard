window.__ModuleLoader__.load({
  id: 'dsh-interview-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'interviewWorkbench'
    const CHANNEL = '/interview-workbench'
    const TABS = ['overview', 'resume', 'jd', 'interview', 'mock', 'prep', 'weakness', 'question']
    const DOC_KEYS = {
      resume: ['resume', 'text'],
      jd: ['analysis', 'text'],
      interview: ['notes', 'transcript', 'analysis', 'raw'],
      mock: ['evaluation', 'record'],
      prep: ['outline', 'plan', 'questions', 'pitch', 'review'],
    }
    const AUTO_QUEUE = new Set()

    const zh = {
      'entry.label': '面试演练室',
      'entry.title': '打开面试演练室面板',
      'panel.title': '面试演练室',
      'panel.close': '关闭',
      'panel.refresh': '刷新',
      'tab.overview': '概览',
      'tab.resume': '简历',
      'tab.jd': '岗位 JD',
      'tab.interview': '面试',
      'tab.mock': '模拟面试',
      'tab.prep': '备战',
      'tab.weakness': '薄弱点',
      'tab.question': '题库',
      'kind.resume': '简历',
      'kind.jd': '岗位 JD',
      'kind.interview': '面试记录',
      'kind.mock': '模拟面试',
      'kind.prep': '备战',
      'kind.preset': '预置',
      'doc.resume': '我的简历',
      'doc.text': '原文',
      'doc.analysis': '分析',
      'doc.notes': '面试笔记',
      'doc.transcript': '转写稿',
      'doc.raw': '原始识别',
      'doc.evaluation': '评估',
      'doc.record': '面试记录',
      'doc.outline': '准备大纲',
      'doc.plan': '备战计划',
      'doc.questions': '押题与提纲',
      'doc.pitch': '自我介绍与项目讲述',
      'doc.review': '复盘',
      'status.pending': '待整理',
      'status.needs-text': '待补文本',
      'status.ready': '已整理',
      'status.analyzed': '已分析',
      'status.imported': '待整理',
      'status.transcribing': '转写中',
      'status.transcribed': '待整理',
      'status.draft': '进行中',
      'status.active': '进行中',
      'status.completed': '已完成',
      'status.planned': '待生成',
      'status.preparing': '准备中',
      'status.done': '已结束',
      'badge.default': '当前简历',
      'action.back': '返回',
      'action.refresh': '刷新',
      'action.delete': '删除',
      'action.confirmDelete': '确认删除？',
      'action.cancel': '取消',
      'action.import': '导入',
      'action.importing': '处理中…',
      'action.collapse': '收起',
      'action.organize': '整理成我的简历',
      'action.regenerate': '重新整理',
      'action.analyze': '分析 JD',
      'action.reanalyze': '重新分析',
      'action.makeOutline': '生成准备大纲',
      'action.refreshOutline': '刷新大纲与计划',
      'action.targetMock': '针对性模拟面试',
      'action.targetMockStart': '开始针对性模拟',
      'action.setDefault': '设为当前简历',
      'action.startTranscribe': '导入并开始转写',
      'action.retranscribe': '重新转写',
      'action.makeTranscript': '整理转写稿和分析',
      'action.makeAnalysis': '整理面试分析',
      'action.startMock': '开始模拟面试',
      'action.continueMock': '继续模拟',
      'action.newMock': '再模拟一次',
      'action.toggleDone': '标记已结束',
      'action.toggleOpen': '重新打开',
      'action.loadMore': '加载更多',
      'action.drill': '练这个',
      'state.loading': '加载中…',
      'state.empty': '暂无内容',
      'state.noDoc': '还没有生成文档。点击下方按钮，让助手在会话里生成。',
      'state.noSession': '当前没有活动会话；请先在会话中打开面板，生成类操作才能发到聊天里执行。',
      'notice.transport': '面板连不上本机服务：请确认插件已启用，或重启桌面应用。',
      'notice.noSession': '当前没有活动会话，无法发送整理任务。',
      'notice.sent': '任务已发送到当前会话，请到聊天里查看进度。',
      'notice.readFailed': '加载失败：{message}',
      'notice.resumeImported': '简历已导入，等待整理。',
      'notice.resumeDuplicate': '这份简历已经导入过了。',
      'notice.resumeSent': '已发送简历整理任务。',
      'notice.jdImported': '岗位 JD 已导入，等待分析。',
      'notice.jdSent': '已发送 JD 分析任务。',
      'notice.notesImported': '面试笔记已导入，等待整理。',
      'notice.notesSent': '已发送面试整理任务。',
      'notice.audioImported': '面试音频已导入，已开始后台转写。',
      'notice.audioDuplicate': '这条音频已经导入过了。',
      'notice.transcribeStarted': '已开始转写，可关闭面板等待；识别完成后会自动发送整理任务。',
      'notice.autoOrganize': '音频识别完成，已自动发送整理任务。',
      'notice.autoOrganizeFailed': '音频识别完成，但整理任务发送失败：{message}',
      'notice.jobCancelled': '已取消转写，已识别片段保留。',
      'notice.deleted': '已删除。',
      'notice.planUpdated': '计划已更新。',
      'notice.prepCreated': '备战已创建。',
      'notice.mockDraftDiscarded': '新建模拟会丢弃未完成的草稿。',
      'entry.resumePath': '简历文件路径（PDF / DOCX / DOC / RTF / MD / TXT）',
      'entry.jdPath': 'JD 文件路径（PDF / DOCX / MD / TXT / JPG / PNG / WebP 等）',
      'entry.audioPath': '音频或视频文件路径（m4a / mp3 / wav / mp4 等）',
      'entry.notesPath': '笔记文件路径（MD / TXT / DOCX / PDF）',
      'file.choose': '选择文件',
      'file.change': '重新选择',
      'file.clear': '移除',
      'file.none': '未选择文件',
      'file.usePath': '使用本机路径（高级）',
      'file.hidePath': '收起本机路径',
      'resume.file': '简历文件',
      'jd.file': '岗位 JD 文件',
      'audio.file': '面试音频 / 录像',
      'notes.file': '面试笔记文件',
      'upload.uploading': '上传中 {percent}%…',
      'upload.failed': '上传失败（HTTP {status}）',
      'upload.network': '上传中断，请确认本机服务可用后重试。',
      'upload.aborted': '上传已取消。',
      'upload.largeAudio': '文件较大，导入后会复制到演练室目录并占用同等磁盘空间。',
      'upload.copyHint': '上传的文件会保存一份到演练室目录，原文件移动或删除不影响使用。',
      'notice.jdDuplicate': '这份岗位 JD 已经导入过了。',
      'notice.notesDuplicate': '这份面试笔记已经导入过了。',
      'notice.noWorkspace': '没有可用的工作区：请先在侧边栏打开或新建一个工作区，再重试。',
      'notice.sessionTimeout': '新建工作会话超时，请稍后重试或在侧边栏打开一个会话。',
      'notice.sessionBound': '已绑定新的工作会话。',
      'notice.sessionOpenFailed': '无法打开工作会话：{message}',
      'notice.sessionRebind': '已清除旧绑定，正在新建工作会话…',
      'session.label': '工作会话：{id}',
      'session.prefix': '工作会话：',
      'session.unbound': '尚未绑定工作会话，执行任务时会自动新建并绑定一个固定会话。',
      'session.open': '打开会话',
      'session.rebind': '新建并改绑',
      'session.boundAt': '绑定于 {date}',
      'label.text': '直接粘贴文本',
      'label.file': '文件路径',
      'label.path': '路径',
      'label.title': '标题（可选）',
      'label.company': '公司（可选）',
      'label.role': '岗位（可选）',
      'label.round': '轮次（可选，例如 一面）',
      'label.date': '面试日期（可选）',
      'label.language': '识别语言',
      'import.autoHint': '导入后会自动执行一次整理，结果和进度在绑定会话中查看。',
      'import.autoAudioHint': '导入后自动转写，识别完成会自动执行一次整理。',
      'label.auto': '导入后自动发到当前会话整理',
      'label.autoAnalyze': '导入后自动分析',
      'label.autoOrganize': '识别完成后自动整理',
      'label.resume': '基于简历',
      'label.jdTarget': '目标 JD（可选）',
      'label.style': '面试官风格',
      'label.focus': '侧重点（可选）',
      'label.interviewAt': '面试时间（可选）',
      'label.notesText': '粘贴面试笔记',
      'label.jdText': '粘贴岗位 JD',
      'style.standard': '标准',
      'style.strict': '严格',
      'style.stress': '压力',
      'resume.import': '导入简历',
      'resume.hint': '支持 PDF、DOCX、DOC、RTF、MD、TXT；导入后自动提取原文，并整理成「我的简历」。',
      'resume.empty': '还没有简历。导入一份简历后，模拟面试、准备大纲都会基于它。',
      'resume.reimport': '重新导入',
      'jd.import': '导入岗位 JD',
      'jd.hint': '支持粘贴文本、导入 PDF / DOCX / MD / TXT 文档，或选择 JPG / PNG / WebP 等 JD 截图（本地 OCR 识别文字）；导入后自动分析岗位要求和考察重点。',
      'jd.empty': '还没有岗位 JD。导入后可以生成面试准备大纲和针对性模拟面试。',
      'jd.keywords': '技术关键词',
      'jd.level': '级别判断',
      'jd.focus': '考察重点',
      'jd.rounds': '预测轮次',
      'interview.empty': '还没有面试记录。导入面试音频或面试笔记，自动整理成转写稿和面试分析。',
      'interview.importAudio': '导入面试音频',
      'interview.importNotes': '导入面试笔记',
      'interview.jobs': '转写任务',
      'interview.audioHint': '支持 m4a、mp3、wav、mp4 等；音频不复制，只在本机识别（不上传）。',
      'interview.notesHint': '粘贴或导入面试笔记，助手会整理成面试分析（问答形式可补转写稿）并沉淀薄弱点。',
      'mock.create': '新建模拟面试',
      'mock.hint': '四个环节：自我介绍 → 技术栈八股 → 项目白板 → 设计题。技术范围根据简历与 JD 确定，不预设技术栈。',
      'mock.empty': '还没有已完成的模拟面试。',
      'mock.retention': '系统仅保留最近 3 次已完成的模拟面试；更早的记录会被自动清理，提炼出的薄弱点和题目保留。',
      'mock.needResume': '还没有简历，建议先导入简历；没有简历时模拟面试会让你自选项目。',
      'mock.draftNotice': '有一场未完成的模拟面试草稿，新建会丢弃它。',
      'mock.scores': '环节得分',
      'mock.scope': '本场技术范围',
      'score.intro': '自我介绍',
      'score.tech': '技术栈八股',
      'score.project': '项目白板',
      'score.design': '设计题',
      'score.total': '总分',
      'prep.create': '新建备战',
      'prep.empty': '还没有备战计划。可以导入岗位 JD 后生成准备大纲，或直接新建备战。',
      'prep.noDate': '未设置面试时间',
      'prep.progress': '计划进度 {done}/{total}',
      'prep.planEmpty': '还没有结构化计划。生成备战方案后，这里会按天列出任务，可直接勾选打卡。',
      'prep.hint': '新建后会发送到当前会话：根据当前简历和关联 JD 生成准备大纲、押题、自我介绍/项目讲述和按天计划。',
      'prep.linkedJd': '关联 JD',
      'prep.plan': '备战计划',
      'prep.hasMocks': '关联模拟',
      'countdown.days': '还有 {days} 天',
      'countdown.today': '今天面试',
      'countdown.past': '已过 {days} 天',
      'countdown.unknown': '时间未定',
      'weakness.empty': '还没有沉淀薄弱点。整理一场面试记录后会自动汇总到这里。',
      'weakness.open': '待攻克',
      'weakness.practicing': '练习中',
      'weakness.mastered': '已掌握',
      'weakness.all': '全部',
      'weakness.severity.high': '高',
      'weakness.severity.medium': '中',
      'weakness.severity.low': '低',
      'weakness.allSeverity': '全部严重度',
      'weakness.allTags': '全部标签',
      'weakness.evidence': '证据',
      'weakness.practice': '已练 {count} 次',
      'weakness.suggestion': '改进建议',
      'question.empty': '题库还是空的。整理面试记录或完成模拟面试后，真题会自动汇总到这里。',
      'action.search': '搜索',
      'question.searchPlaceholder': '搜索题目、知识点或题库…',
      'question.loadFailed': '加载题库失败：{message}',
      'question.retry': '重试',
      'question.resumeTitle': '当前简历',
      'question.changeResume': '更换简历',
      'question.noResumeTitle': '还没有可用简历',
      'question.noResumeDesc': '导入并整理简历后，会按技术栈推荐题库；也可以直接搜索或浏览下方全部题库。',
      'question.goResume': '去导入简历',
      'question.recTitle': '根据简历推荐',
      'question.recSub': '结合简历、目标 JD 和薄弱点匹配',
      'question.recEmpty': '简历里没识别到明确的技术关键词，可以从下方目录选择或直接搜索。',
      'question.noResumeRec': '导入简历后这里会按技术栈推荐题库。',
      'question.continue': '继续学习',
      'question.continueHint': '上次看到题目：{question}',
      'question.continueBtn': '继续',
      'question.bankOpen': '进入题库查看题目',
      'question.bankStatsShort': '已补充 {mine} · 已练 {practiced}',
      'question.catalog': '全部题库',
      'question.catalogSub': '共 {banks} 个题库 · {questions} 道题',
      'question.bankCount': '{count} 题',
      'question.bankMine': '已补充 {count}',
      'question.myTitle': '我的题目',
      'question.mySub': '来自真实面试、模拟和你的补充',
      'question.viewAll': '查看全部',
      'question.myEmpty': '还没有我的题目。整理一场面试，或练一道预置题后会出现在这里。',
      'question.browsePresets': '去浏览预置题库',
      'question.originInterview': '真题',
      'question.originMock': '模拟',
      'question.originManual': '手动',
      'question.originPreset': '预置补充',
      'question.answerLinked': '已关联预置答案',
      'question.searchTitle': '搜索 “{query}”',
      'question.searchMine': '我的题目',
      'question.searchPreset': '预置题库',
      'question.searchNoResult': '没有找到匹配的题目，换个关键词试试。',
      'question.searchAllMine': '在「我的题目」中查看全部',
      'question.searchLoading': '搜索中…',
      'question.bankBack': '返回题库',
      'question.bankProgress': '已补充 {mine} · 已练 {practiced} · 真题出现 {real} · 共 {total} 题',
      'question.bankSearch': '题库内搜索',
      'question.bankAll': '全部',
      'question.bankEmpty': '没有符合条件的题目。',
      'question.clearFilter': '清空筛选',
      'question.answerLoading': '加载参考答案…',
      'question.answerFailed': '参考答案加载失败：{message}',
      'question.referenceFrom': '预置参考答案 · 来自「{bank}」',
      'question.myOutline': '我的提纲 / 笔记',
      'question.supplement': '补充到我的题库',
      'question.supplemented': '已在我的题库',
      'question.supplementedShort': '已补充',
      'question.removeMine': '移出我的题库',
      'question.unlink': '取消关联',
      'question.supplementedNotice': '已补充到我的题库。',
      'question.removedNotice': '已移出我的题库。',
      'question.unlinkedNotice': '已取消预置题关联，题目和真题证据保留。',
      'question.markedNotice': '已标记为「{mastery}」。',
      'question.leftFilter': '已标记为「{mastery}」，移出当前筛选。',
      'question.askedShort': '真题 ×{count}',
      'question.showAnswer': '查看参考答案',
      'question.hideReference': '收起参考答案',
      'question.openBank': '查看题库：{title}',
      'question.findSimilar': '查找相似预置题',
      'question.matchLoading': '正在查找…',
      'question.matchNone': '没有找到相似的预置题。',
      'question.matchSuggest': '发现相似的预置题，确认后才会合并：',
      'question.merge': '合并',
      'question.ignore': '不是同一题',
      'question.mergedNotice': '已合并「{title}」，真题证据已保留。',
      'question.ignoredNotice': '已忽略这个候选。',
      'question.drill': '练这题',
      'question.mineSearch': '搜索我的题目',
      'question.sourceAll': '全部',
      'question.sourcePreset': '预置题库',
      'question.sourceMine': '我的题目',
      'question.allBanks': '全部已选题库',
      'question.showAnswer': '查看参考答案',
      'preset.button': '预置题库',
      'preset.title': '预置题库（小林coding 面试题）',
      'preset.desc': '按需勾选要加入题库的题库，可多选，也可随时移除；移除会同时删掉该题库带入的题目。',
      'preset.selected': '已选 {selected} / {total} 个题库',
      'preset.questionCount': '{count} 题',
      'preset.selectAll': '全选',
      'preset.clearAll': '清空已选',
      'preset.imported': '已导入「{title}」：新增 {added} 题，当前共 {total} 题',
      'preset.removed': '已移除「{title}」：{count} 题',
      'preset.allImported': '已导入 {count} 个题库',
      'preset.allRemoved': '已移除 {count} 个题库',
      'preset.mine': '我的题目 {mine} · 预置题 {preset}',
      'preset.working': '处理中…',
      'preset.source': '题目来源：小林coding（xiaolincoding.com/interview）',
      'question.allMastery': '全部掌握度',
      'question.allCategories': '全部分类',
      'mastery.weak': '薄弱',
      'mastery.ok': '一般',
      'mastery.strong': '熟练',
      'question.asked': '被问 {count} 次',
      'question.outline': '答题提纲',
      'question.expand': '展开提纲',
      'question.collapse': '收起提纲',
      'overview.empty': '还没有数据。从「简历」或「岗位 JD」开始导入资料。',
      'overview.currentResume': '当前简历',
      'overview.noResume': '还没有简历',
      'overview.activePreps': '进行中的备战',
      'overview.recentMocks': '最近模拟面试',
      'overview.topWeaknesses': '待攻克薄弱点',
      'overview.recentInterviews': '最近面试记录',
      'overview.noActive': '没有进行中的备战',
      'overview.noMocks': '还没有模拟面试',
      'overview.noWeaknesses': '没有待攻克的薄弱点',
      'overview.noInterviews': '还没有面试记录',
      'overview.goto': '去处理',
      'overview.countResume': '简历',
      'overview.countJd': '岗位 JD',
      'overview.countInterview': '面试记录',
      'overview.countPrep': '备战',
      'overview.countWeakness': '待攻克',
      'overview.countMastered': '已掌握',
      'overview.countQuestion': '题库',
      'overview.countMock': '模拟（最近 3 次）',
      'job.queued': '排队中',
      'job.preparing-model': '准备语音模型',
      'job.converting': '转换音频',
      'job.chunking': '切分音频',
      'job.transcribing': '识别中 {done}/{total}',
      'job.done': '识别完成',
      'job.failed': '识别失败',
      'job.cancelled': '已取消',
      'job.cancel': '取消转写',
      'job.progress': '第 {done} / {total} 段',
      'audio.title': '原始录音',
      'audio.error': '无法播放该文件，原文件可能已被移动。',
      'audio.hint': '点击转写稿里的时间可跳转到录音对应位置。',
      'audio.seeking': '正在定位到 {time}…',
      'audio.seekFailed': '定位失败，请尝试拖动音频进度条或重新选择时间。',
      'detail.meta': '创建于 {date}',
      'detail.source': '来源文件：{name}',
      'detail.noDocs': '没有可用文档',
      'markdown.more': '文档较长，已加载 {loaded} / {total} 字',
      'detail.failed': '操作失败：{message}',
    }

    const en = {
      'entry.label': 'Interview Studio',
      'entry.title': 'Open Interview Studio',
      'panel.title': 'Interview Studio',
      'panel.close': 'Close',
      'panel.refresh': 'Refresh',
      'tab.overview': 'Overview',
      'tab.resume': 'Resume',
      'tab.jd': 'Job JD',
      'tab.interview': 'Interviews',
      'tab.mock': 'Mocks',
      'tab.prep': 'Prep',
      'tab.weakness': 'Weaknesses',
      'tab.question': 'Question bank',
      'kind.preset': 'Preset',
      'action.back': 'Back',
      'action.refresh': 'Refresh',
      'action.delete': 'Delete',
      'action.confirmDelete': 'Confirm delete?',
      'action.cancel': 'Cancel',
      'action.import': 'Import',
      'action.organize': 'Build my resume',
      'action.regenerate': 'Rebuild',
      'action.analyze': 'Analyze JD',
      'action.makeOutline': 'Generate prep outline',
      'action.setDefault': 'Set as current resume',
      'action.startTranscribe': 'Import and transcribe',
      'action.makeTranscript': 'Organize transcript & analysis',
      'action.startMock': 'Start mock interview',
      'action.drill': 'Practice',
      'import.autoHint': 'After import, organizing runs once automatically; progress is shown in the bound session.',
      'import.autoAudioHint': 'After import, transcription starts automatically and organizing runs once when it finishes.',
      'question.sourceAll': 'All',
      'question.sourcePreset': 'Preset banks',
      'question.sourceMine': 'My questions',
      'question.allBanks': 'All selected banks',
      'question.showAnswer': 'Show reference answer',
      'preset.button': 'Preset banks',
      'preset.title': 'Preset question banks (xiaolincoding.com)',
      'preset.desc': 'Tick the banks you want; select as many as needed and remove them anytime.',
      'preset.selected': '{selected} / {total} banks selected',
      'preset.questionCount': '{count} questions',
      'preset.selectAll': 'Select all',
      'preset.clearAll': 'Clear selected',
      'preset.imported': 'Imported "{title}": {added} new, {total} total',
      'preset.removed': 'Removed "{title}": {count} questions',
      'preset.allImported': 'Imported {count} banks',
      'preset.allRemoved': 'Removed {count} banks',
      'preset.mine': 'My questions {mine} · Preset questions {preset}',
      'preset.working': 'Working…',
      'preset.source': 'Source: xiaolincoding.com/interview',
      'file.choose': 'Choose file',
      'file.change': 'Change file',
      'file.clear': 'Remove',
      'file.none': 'No file selected',
      'file.usePath': 'Use local path (advanced)',
      'file.hidePath': 'Hide local path',
      'resume.file': 'Resume file',
      'jd.file': 'Job description file',
      'audio.file': 'Interview audio / video',
      'audio.title': 'Original recording',
      'audio.error': 'Cannot play this file; the source file may have been moved.',
      'audio.hint': 'Click a timestamp in the transcript to jump to that part of the recording.',
      'audio.seeking': 'Seeking to {time}…',
      'audio.seekFailed': 'Seeking failed. Try dragging the audio progress bar or choosing another time.',
      'notes.file': 'Interview notes file',
      'upload.uploading': 'Uploading {percent}%…',
      'upload.failed': 'Upload failed (HTTP {status})',
      'upload.network': 'Upload interrupted. Check the local service and try again.',
      'upload.aborted': 'Upload cancelled.',
      'upload.largeAudio': 'This file is large; it will be copied into the workspace and use the same disk space.',
      'upload.copyHint': 'The uploaded file is stored in the workspace, so moving or deleting the original does not affect it.',
      'notice.jdDuplicate': 'This job description has already been imported.',
      'notice.notesDuplicate': 'These interview notes have already been imported.',
      'notice.noWorkspace': 'No workspace is available. Open or create a workspace in the sidebar, then try again.',
      'notice.sessionTimeout': 'Timed out creating a work session. Try again or open a session in the sidebar.',
      'notice.sessionBound': 'A new work session is now bound.',
      'notice.sessionOpenFailed': 'Could not open the work session: {message}',
      'session.label': 'Work session: {id}',
      'session.prefix': 'Work session: ',
      'session.unbound': 'No work session bound yet. A dedicated session is created and bound automatically on first use.',
      'session.open': 'Open session',
      'session.rebind': 'New and rebind',
      'state.loading': 'Loading…',
      'state.empty': 'Nothing here yet',
      'state.noDoc': 'No document yet. Use the button below to have the assistant generate it in the chat session.',
      'state.noSession': 'No active session. Open the panel from a chat session to send generation tasks.',
    }

    let clientCtx = null
    let translate = key => key
    const t = (key, vars) => {
      let value = translate(key)
      if (value === key && zh[key] !== undefined) value = zh[key]
      if (value === undefined) value = key
      if (vars) value = String(value).replace(/\{(\w+)\}/g, (whole, name) => (vars[name] === undefined ? whole : String(vars[name])))
      return value
    }

    // ---- shared panel state (the slot entries are separate React roots) ----
    const store = (() => {
      let state = { tab: 'overview', sessionId: null, localeRev: 0, boundSessionId: '', boundAt: null, bindingLoaded: false, autoNotice: null }
      const listeners = new Set()
      return {
        get: () => state,
        set(patch) {
          state = { ...state, ...patch }
          for (const listener of [...listeners]) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    })()
    const useStore = selector => useSyncExternalStore(store.subscribe, () => selector(store.get()))

    const CSS = `
.ivw-page{display:flex;flex-direction:column;width:100%;height:100%;box-sizing:border-box;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5}
.ivw-page-head{flex:none;display:flex;flex-direction:column;gap:8px;width:100%;max-width:1060px;margin:0 auto;box-sizing:border-box;padding:14px 18px 10px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ivw-page-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-page-body{flex:1;overflow:auto;width:100%;max-width:1060px;margin:0 auto;box-sizing:border-box;padding:12px 18px 28px}
.ivw-page .ivw-notice{margin:0}
.ivw-sessionbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.ivw-session-id{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere}
.ivw-nav-btn{display:flex;align-items:center;gap:8px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:1;cursor:pointer;text-align:left}
.ivw-nav-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.ivw-nav-btn.is-active{color:var(--dsw-alias-brand-primary)}
.ivw-nav-btn:focus-visible,.ivw-btn:focus-visible,.ivw-tab:focus-visible,.ivw-seg:focus-visible,.ivw-input:focus-visible,.ivw-select:focus-visible,.ivw-textarea:focus-visible,.ivw-card-btn:focus-visible,.ivw-seek:focus-visible,.ivw-chip:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ivw-overlay{position:fixed;inset:0;z-index:40;display:flex;justify-content:flex-end;pointer-events:none}
.ivw-backdrop{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);pointer-events:auto}
.ivw-panel{position:relative;display:flex;flex-direction:column;width:min(820px,100vw);height:100%;box-sizing:border-box;background:var(--dsw-alias-bg-overlay);border-left:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;pointer-events:auto}
.ivw-panel:focus{outline:none}
.ivw-header{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ivw-title{flex:none;font-size:15px;font-weight:600}
.ivw-icon{flex:none}
.ivw-spacer{flex:1}
.ivw-tabs{display:flex;gap:2px;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);overflow-x:auto}
.ivw-tab{padding:6px 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.ivw-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.ivw-tab.is-active{color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary)}
.ivw-tab-count{margin-left:5px;font-size:11px;font-weight:400;color:var(--dsw-alias-label-secondary)}
.ivw-body{flex:1;overflow:auto;padding:12px 14px 24px}
.ivw-section{display:flex;flex-direction:column;gap:12px}
.ivw-card{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.ivw-card-title{font-size:14px;font-weight:600}
.ivw-hint,.ivw-field-label,.ivw-meta,.ivw-eyebrow,.ivw-card-sub,.ivw-stat span,.ivw-toolbar-count{color:var(--dsw-alias-label-secondary)}
.ivw-hint{font-size:12px}
.ivw-eyebrow{flex:1;min-width:0;font-size:11px;letter-spacing:.06em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-counts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.ivw-count{display:flex;flex-direction:column;align-items:center;padding:8px 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.ivw-count b{font-size:18px}
.ivw-count span{font-size:12px;color:var(--dsw-alias-label-secondary)}
.ivw-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.ivw-field-label{font-size:12px}
.ivw-input,.ivw-select,.ivw-textarea{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.ivw-textarea{min-height:84px;resize:vertical}
.ivw-select-inline{width:auto;padding:4px 6px;font-size:12px}
.ivw-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ivw-grid-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.ivw-actions,.ivw-tab-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ivw-btn{padding:7px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
.ivw-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}
.ivw-btn:disabled{opacity:.55;cursor:default}
.ivw-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.ivw-btn-danger{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary)}
.ivw-btn-danger.is-armed{background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.ivw-btn-small{padding:4px 8px;font-size:12px}
.ivw-searchbar{display:flex;gap:8px;align-items:center}
.ivw-searchbar .ivw-input{flex:1;min-width:0}
.ivw-section-title{font-size:14px;font-weight:600}
.ivw-section-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-chips{display:flex;gap:4px;flex-wrap:wrap}
.ivw-chip{padding:4px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.ivw-chip:hover,.ivw-chip.is-active{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary)}
.ivw-catalog{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.ivw-catalog-group+.ivw-catalog-group{border-top:1px solid var(--dsw-alias-border-l1)}
.ivw-catalog-row{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:10px 12px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ivw-catalog-row:hover{background:var(--dsw-alias-bg-layer-2)}
.ivw-catalog-arrow{width:12px;flex:none;color:var(--dsw-alias-label-secondary)}
.ivw-catalog-title{font-size:13px;font-weight:600}
.ivw-catalog-banks{display:flex;flex-direction:column;gap:2px;padding:2px 8px 8px 24px}
.ivw-catalog-banks .ivw-row{padding:7px 10px}
.ivw-qrow{display:flex;align-items:flex-start;gap:8px;width:100%;box-sizing:border-box;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ivw-qnum{flex:none;min-width:34px;font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;padding-top:2px}
.ivw-qtext{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:1.55;overflow-wrap:anywhere}
.ivw-toggle{flex:none;color:var(--dsw-alias-label-secondary);padding-top:1px}
.ivw-answer{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1);margin-top:2px}
.ivw-preset-panel{display:flex;flex-direction:column;gap:10px}
.ivw-preset-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-preset-group{display:flex;flex-direction:column;gap:4px;padding-top:6px;border-top:1px solid var(--dsw-alias-border-l1)}
.ivw-preset-group:first-of-type{border-top:0;padding-top:0}
.ivw-preset-group-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.ivw-preset-bank{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;cursor:pointer}
.ivw-preset-bank:hover{background:var(--dsw-alias-bg-layer-2)}
.ivw-preset-bank-title{flex:1;min-width:0;font-size:13px}
.ivw-filepick{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-file-info{font-size:12px;overflow-wrap:anywhere}
.ivw-check{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer}
.ivw-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}
.ivw-card-btn{display:flex;flex-direction:column;gap:6px;width:100%;box-sizing:border-box;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;text-align:left;cursor:pointer}
.ivw-card-btn:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.ivw-card-top{display:flex;align-items:center;gap:8px}
.ivw-card-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-card-sub{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-row{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;text-align:left;cursor:pointer}
.ivw-row:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.ivw-row-main{flex:1;min-width:0}
.ivw-row-title{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-row-sub{font-size:12px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-tags{display:flex;flex-wrap:wrap;gap:4px}
.ivw-tag{max-width:100%;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-size:11px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ivw-badge{flex:none;display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.ivw-badge.is-ok{color:var(--dsw-alias-state-success-primary,#16a34a);border-color:currentColor}
.ivw-badge.is-warn{color:var(--dsw-alias-state-warning-primary,#d97706);border-color:currentColor}
.ivw-badge.is-error{color:var(--dsw-alias-state-error-primary);border-color:currentColor}
.ivw-badge.is-busy{color:var(--dsw-alias-brand-primary);border-color:currentColor}
.ivw-notice{display:flex;align-items:flex-start;gap:8px;margin:0 14px 8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px}
.ivw-notice.is-error{border-left-color:var(--dsw-alias-state-error-primary)}
.ivw-notice.is-success{border-left-color:var(--dsw-alias-state-success-primary,#16a34a)}
.ivw-notice.is-warn{border-left-color:var(--dsw-alias-state-warning-primary,#d97706)}
.ivw-notice-text{flex:1;min-width:0;overflow-wrap:anywhere}
.ivw-progress{height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.ivw-progress-bar{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .2s}
.ivw-empty{padding:20px 8px;color:var(--dsw-alias-label-secondary);font-size:13px;text-align:center}
.ivw-detail-head{display:flex;flex-direction:column;gap:6px}
.ivw-detail-title{font-size:16px;font-weight:600;overflow-wrap:anywhere}
.ivw-meta{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;overflow-wrap:anywhere}
.ivw-doc-tabs{display:flex;flex-wrap:wrap;gap:6px}
.ivw-doc-tab{padding:4px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.ivw-doc-tab.is-active{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary)}
.ivw-doc{min-height:80px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow-wrap:anywhere}
.ivw-md{font-size:13px;line-height:1.7}
.ivw-md h2,.ivw-md h3,.ivw-md h4,.ivw-md h5,.ivw-md h6{margin:14px 0 6px;line-height:1.4}
.ivw-md h2{font-size:17px}.ivw-md h3{font-size:15px}.ivw-md h4{font-size:14px}.ivw-md h5,.ivw-md h6{font-size:13px}
.ivw-md p{margin:6px 0;white-space:pre-wrap}
.ivw-md ul,.ivw-md ol{margin:6px 0;padding-left:22px}
.ivw-md li{margin:3px 0;white-space:pre-wrap}
.ivw-quote{margin:8px 0;padding:6px 10px;border-left:3px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:pre-wrap}
.ivw-code{margin:8px 0;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
.ivw-table-wrap{overflow-x:auto;margin:8px 0}
.ivw-table{border-collapse:collapse;font-size:12px;min-width:60%}
.ivw-table th,.ivw-table td{padding:5px 8px;border:1px solid var(--dsw-alias-border-l1);text-align:left;vertical-align:top}
.ivw-table th{background:var(--dsw-alias-bg-layer-2)}
.ivw-md-heading{margin:12px 0 4px;font-size:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-md-heading.is-seekable{cursor:pointer}
.ivw-md-heading.is-seekable:hover>h2,.ivw-md-heading.is-seekable:hover>h3,.ivw-md-heading.is-seekable:hover>h4{color:var(--dsw-alias-brand-primary)}
.ivw-seek{padding:2px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary);font:inherit;font-size:11px;cursor:pointer}
.ivw-job{display:flex;flex-direction:column;gap:6px;padding:8px 0;border-top:1px solid var(--dsw-alias-border-l1)}
.ivw-job:first-child{border-top:0}
.ivw-job-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ivw-job-title{flex:1;min-width:120px;font-size:12px}
.ivw-plan-group{display:flex;flex-direction:column;gap:6px}
.ivw-plan-date{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);margin-top:6px}
.ivw-plan-item{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.ivw-plan-item.is-done{opacity:.62}
.ivw-plan-item.is-done .ivw-plan-title{text-decoration:line-through}
.ivw-plan-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.ivw-plan-title{font-size:13px;font-weight:600;overflow-wrap:anywhere}
.ivw-plan-sub{font-size:11px;color:var(--dsw-alias-label-secondary);display:flex;flex-wrap:wrap;gap:4px 10px}
.ivw-evidence{display:flex;flex-direction:column;gap:4px;padding:6px 8px;border-left:2px solid var(--dsw-alias-border-l2);font-size:12px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap}
.ivw-score-row{display:flex;align-items:center;gap:8px;font-size:12px}
.ivw-score-label{width:84px;flex:none;color:var(--dsw-alias-label-secondary)}
.ivw-score-bar{flex:1;height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}
.ivw-score-bar>div{height:100%;background:var(--dsw-alias-brand-primary);border-radius:999px}
.ivw-score-num{width:28px;text-align:right;flex:none}
.ivw-preview{max-height:220px;overflow:hidden;mask-image:linear-gradient(#000 70%,transparent)}
.ivw-audio{width:100%}
.ivw-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ivw-toolbar-count{margin-left:auto;font-size:12px}
.ivw-segmented{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.ivw-seg{padding:3px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.ivw-seg.is-active{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-weight:600}
.ivw-link{color:var(--dsw-alias-brand-primary);cursor:pointer;background:none;border:0;padding:0;font:inherit;text-decoration:underline}
@media(max-width:520px){.ivw-counts{grid-template-columns:repeat(2,1fr)}.ivw-grid,.ivw-grid-3{grid-template-columns:1fr}.ivw-title{display:none}}
`

    // ---- host calls ----
    const messageOf = error => (error instanceof Error ? error.message : String(error))

    async function call(endpoint, payload = {}) {
      const connection = clientCtx === null ? undefined : clientCtx.get('connection')
      if (!connection) throw new Error(t('notice.transport'))
      let result
      try {
        result = await connection.rpc.call(CHANNEL, endpoint, payload)
      } catch (error) {
        const message = messageOf(error)
        if (/HTTP (?:404|405)\b/.test(message)) throw new Error(t('notice.transport'))
        throw error
      }
      if (!result.ok) throw new Error(result.error.message || result.error.code)
      return result.value
    }

    async function runInSession(sessionId, line) {
      if (!sessionId) throw new Error(t('notice.noSession'))
      const answered = await clientCtx.remote.commands.execute(sessionId, line, [])
      if (!answered.ok) {
        const error = new Error(answered.error.message || answered.error.code || t('notice.noSession'))
        error.code = answered.error.code
        throw error
      }
      if (answered.value === undefined) throw new Error(t('notice.noSession'))
      const outcome = answered.value.result
      if (outcome.kind === 'error') throw new Error(outcome.text)
      return outcome.text
    }

    // ---- fixed work session: persisted binding, auto create on first use ----
    let ensureSessionPromise = null

    function openSessionView(sessionId) {
      try {
        const workspace = clientCtx === null ? undefined : clientCtx.get('uiWorkspace')
        if (workspace && typeof workspace.openSession === 'function') workspace.openSession(sessionId)
      } catch {
        // Navigation is best-effort; the task has already been queued in the bound session.
      }
    }

    async function loadBinding() {
      try {
        const settings = await call('settings.get')
        store.set({ boundSessionId: settings.sessionId || '', boundAt: settings.boundAt ?? null, bindingLoaded: true })
      } catch {
        store.set({ bindingLoaded: true })
      }
    }

    async function clearBinding() {
      store.set({ boundSessionId: '', boundAt: null, bindingLoaded: true })
      try { await call('settings.clear') } catch { /* the in-memory binding is cleared anyway */ }
    }

    async function waitForActiveSession(before, timeoutMs) {
      const started = Date.now()
      for (;;) {
        const id = store.get().sessionId
        if (id && (id !== before || Date.now() - started > 900)) return id
        if (Date.now() - started > timeoutMs) return id || null
        await new Promise(resolve => setTimeout(resolve, 100))
      }
    }

    async function ensureWorkSession() {
      if (!store.get().bindingLoaded) await loadBinding()
      const existing = store.get().boundSessionId
      if (existing !== '') return existing
      if (ensureSessionPromise !== null) return await ensureSessionPromise
      ensureSessionPromise = (async () => {
        if (store.get().boundSessionId !== '') return store.get().boundSessionId
        const workspace = clientCtx === null ? undefined : clientCtx.get('uiWorkspace')
        if (!workspace || typeof workspace.startSession !== 'function') throw new Error(t('notice.noWorkspace'))
        const before = store.get().sessionId
        workspace.startSession(undefined, { clearPreviousDraft: false })
        const sessionId = await waitForActiveSession(before, 8000)
        if (!sessionId) throw new Error(t('notice.sessionTimeout'))
        try { await call('settings.bind', { sessionId }) } catch { /* keep the in-memory binding if persistence fails */ }
        store.set({ boundSessionId: sessionId, boundAt: new Date().toISOString(), bindingLoaded: true })
        return sessionId
      })()
      try {
        return await ensureSessionPromise
      } finally {
        ensureSessionPromise = null
      }
    }

    const sessionLost = error => error instanceof Error && (error.code === 'session-not-found' || /session[^\n]*(?:not found|不存在)|会话[^\n]*(?:不存在|已归档)|archived/i.test(error.message || ''))

    /** Execute one slash command in the bound work session; rebinds once if that session disappeared. */
    async function sendToWorkSession(line, options = {}) {
      if (!store.get().bindingLoaded) await loadBinding()
      let sessionId = store.get().boundSessionId
      let created = false
      if (sessionId === '') { sessionId = await ensureWorkSession(); created = true }
      let text
      try {
        text = await runInSession(sessionId, line)
      } catch (error) {
        if (created || !sessionLost(error)) throw error
        await clearBinding()
        sessionId = await ensureWorkSession()
        text = await runInSession(sessionId, line)
      }
      if (options.open !== false) openSessionView(sessionId)
      return { sessionId, text }
    }

    // ---- helpers ----
    const formatDate = iso => {
      if (!iso) return ''
      const date = new Date(iso)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString()
    }
    const formatDateTime = iso => {
      if (!iso) return ''
      const date = new Date(iso)
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
    }
    const toSeconds = text => String(text).split(':').map(Number).reduce((total, part) => total * 60 + part, 0)
    const formatClock = seconds => {
      const total = Math.max(0, Math.floor(Number(seconds) || 0))
      const h = Math.floor(total / 3600)
      const m = Math.floor((total % 3600) / 60)
      const s = total % 60
      return (h > 0 ? `${String(h).padStart(2, '0')}:` : '') + `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }
    const toIsoOrEmpty = localValue => {
      if (!localValue) return ''
      const d = new Date(localValue)
      return Number.isNaN(d.getTime()) ? '' : d.toISOString()
    }
    function countdownInfo(iso) {
      if (!iso) return null
      const target = new Date(iso)
      if (Number.isNaN(target.getTime())) return null
      const now = new Date()
      const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      const days = Math.round((startOfDay(target) - startOfDay(now)) / 86400000)
      return { days }
    }
    const countdownText = info => {
      if (!info) return t('countdown.unknown')
      if (info.days < 0) return t('countdown.past', { days: -info.days })
      if (info.days === 0) return t('countdown.today')
      return t('countdown.days', { days: info.days })
    }
    const severityLabel = value => t('weakness.severity.' + (value || 'medium'))
    const statusTone = status => {
      if (status === 'ready' || status === 'analyzed' || status === 'completed' || status === 'done') return ' is-ok'
      if (status === 'transcribing') return ' is-busy'
      if (status === 'needs-text') return ' is-error'
      if (status === 'pending' || status === 'imported' || status === 'transcribed' || status === 'planned') return ' is-warn'
      if (status === 'preparing' || status === 'draft' || status === 'active') return ' is-busy'
      return ''
    }
    function useBusy() {
      const [busy, setBusy] = useState(false)
      const run = useCallback(async (fn) => {
        setBusy(true)
        try { return await fn() } finally { setBusy(false) }
      }, [])
      return [busy, run]
    }

    const DOC_ACCEPT = '.pdf,.docx,.doc,.rtf,.md,.markdown,.txt'
    const JD_ACCEPT = DOC_ACCEPT + ',.png,.jpg,.jpeg,.webp,.bmp,.gif,.tif,.tiff,.heic,.heif'
    const AUDIO_ACCEPT = '.m4a,.mp3,.wav,.aac,.flac,.ogg,.opus,.amr,.aiff,.aif,.caf,.mp4,.mov,.mkv,.webm,audio/*,video/mp4,video/quicktime'

    function formatBytes(bytes) {
      const n = Number(bytes) || 0
      if (n < 1024) return `${n} B`
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
      if (n < 1024 * 1024 * 1024) return `${(n / 1048576).toFixed(1)} MB`
      return `${(n / 1073741824).toFixed(2)} GB`
    }

    /** PUT a File to the local upload route, reporting progress as a 0–1 fraction. */
    function uploadRaw(begun, file, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', begun.url)
        xhr.setRequestHeader('Content-Type', 'application/octet-stream')
        xhr.upload.onprogress = event => {
          if (onProgress && event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) { resolve(); return }
          let message = ''
          try {
            const body = JSON.parse(xhr.responseText)
            message = body && body.error ? body.error.message : ''
          } catch { /* not JSON */ }
          reject(new Error(message || t('upload.failed', { status: xhr.status })))
        }
        xhr.onerror = () => reject(new Error(t('upload.network')))
        xhr.onabort = () => reject(new Error(t('upload.aborted')))
        xhr.send(file)
      })
    }

    /** Reserve one upload token, stream the selected file to the Host, then finish the import. */
    async function uploadFile(file, kind, meta, onProgress) {
      const begun = await call('upload.begin', { kind, filename: file.name, size: file.size })
      try {
        await uploadRaw(begun, file, onProgress)
      } catch (error) {
        try { await call('upload.abort', { uploadId: begun.uploadId }) } catch { /* ignore */ }
        throw error
      }
      try {
        return await call('upload.finish', { uploadId: begun.uploadId, ...meta })
      } catch (error) {
        try { await call('upload.abort', { uploadId: begun.uploadId }) } catch { /* ignore */ }
        throw error
      }
    }

    function FilePick({ label: fieldLabel, accept, file, onFile, hint, warning }) {
      const inputRef = useRef(null)
      return h('div', { className: 'ivw-field' },
        h('span', { className: 'ivw-field-label' }, fieldLabel),
        h('div', { className: 'ivw-filepick' },
          h('input', {
            ref: inputRef,
            type: 'file',
            accept,
            style: { display: 'none' },
            tabIndex: -1,
            onChange: event => {
              const next = event.target.files && event.target.files[0] ? event.target.files[0] : null
              event.target.value = ''
              if (next) onFile(next)
            },
          }),
          h(Button, { small: true, onClick: () => { if (inputRef.current) inputRef.current.click() } }, file ? t('file.change') : t('file.choose')),
          file ? h('span', { className: 'ivw-file-info', title: file.name }, `${file.name}（${formatBytes(file.size)}）`) : h('span', { className: 'ivw-hint' }, hint || t('file.none')),
          file ? h('button', { type: 'button', className: 'ivw-link', onClick: () => onFile(null) }, t('file.clear')) : null),
        warning ? h('div', { className: 'ivw-hint' }, warning) : null)
    }

    function UploadProgress({ progress }) {
      if (progress === null) return null
      const percent = Math.round(Math.max(0, Math.min(1, progress)) * 100)
      return h('div', { className: 'ivw-section', style: { gap: 4 } },
        h(Progress, { percent }),
        h('div', { className: 'ivw-hint' }, t('upload.uploading', { percent })))
    }

    // ---- markdown rendering ----
    function Markdown({ text, onSeek }) {
      const blocks = []
      const lines = String(text ?? '').split('\n')
      let i = 0
      const listRe = /^\s*([-*+]|\d+[.)])\s+/
      while (i < lines.length) {
        const line = lines[i]
        const trimmed = line.trim()
        if (trimmed === '') { i++; continue }
        if (trimmed.startsWith('```')) {
          const start = i
          i++
          const buf = []
          while (i < lines.length && !lines[i].trim().startsWith('```')) { buf.push(lines[i]); i++ }
          i++
          blocks.push(h('pre', { key: 'c' + start, className: 'ivw-code' }, buf.join('\n')))
          continue
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading) {
          const tag = 'h' + Math.min(6, Math.max(2, heading[1].length))
          const timeMatch = /(\d{1,2}:\d{2}(?::\d{2})?)/.exec(heading[2])
          if (onSeek && timeMatch) {
            const seconds = toSeconds(timeMatch[1])
            blocks.push(h('div', {
              key: 'h' + i, className: 'ivw-md-heading is-seekable',
              onClick: event => {
                if (event.target && typeof event.target.closest === 'function' && event.target.closest('button')) return
                onSeek(seconds)
              },
            },
            h('button', {
              type: 'button', className: 'ivw-seek',
              onClick: event => { event.stopPropagation(); onSeek(seconds) },
            }, '▶ ' + timeMatch[1]),
            h(tag, { style: { margin: 0 } }, heading[2])))
          } else {
            blocks.push(h(tag, { key: 'h' + i, className: 'ivw-md-heading' }, heading[2]))
          }
          i++
          continue
        }
        if (/^>\s?/.test(trimmed)) {
          const start = i
          const buf = []
          while (i < lines.length && /^>\s?/.test(lines[i].trim())) { buf.push(lines[i].trim().replace(/^>\s?/, '')); i++ }
          blocks.push(h('blockquote', { key: 'q' + start, className: 'ivw-quote' }, buf.join('\n')))
          continue
        }
        if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(trimmed)) { blocks.push(h('hr', { key: 'hr' + i })); i++; continue }
        if (listRe.test(line)) {
          const start = i
          const ordered = /^\s*\d+[.)]\s+/.test(line)
          const items = []
          while (i < lines.length && listRe.test(lines[i])) { items.push(lines[i].replace(listRe, '')); i++ }
          blocks.push(h(ordered ? 'ol' : 'ul', { key: 'l' + start }, items.map((item, index) => h('li', { key: index }, item))))
          continue
        }
        if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
          const start = i
          const parseRow = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
          const head = parseRow(line)
          i += 2
          const rows = []
          while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim() !== '') { rows.push(parseRow(lines[i])); i++ }
          blocks.push(h('div', { key: 't' + start, className: 'ivw-table-wrap' },
            h('table', { className: 'ivw-table' },
              h('thead', null, h('tr', null, head.map((cell, index) => h('th', { key: index }, cell)))),
              h('tbody', null, rows.map((row, ri) => h('tr', { key: ri }, row.map((cell, ci) => h('td', { key: ci }, cell))))))))
          continue
        }
        const start = i
        const buf = []
        while (i < lines.length && lines[i].trim() !== ''
          && !/^(#{1,6}\s|```|>)/.test(lines[i].trim())
          && !listRe.test(lines[i])
          && !/^\s*\|.*\|\s*$/.test(lines[i])
          && !/^(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i].trim())) {
          buf.push(lines[i])
          i++
        }
        if (buf.length === 0) { buf.push(lines[i]); i++ }
        blocks.push(h('p', { key: 'p' + start }, buf.join('\n')))
      }
      return h('div', { className: 'ivw-md' }, blocks)
    }

    // ---- building blocks ----
    function Icon() {
      return h('svg', { viewBox: '0 0 36 36', width: 18, height: 18, 'aria-hidden': true, className: 'ivw-icon' },
        h('path', { fill: 'currentColor', d: 'M9 5h18a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-8.5L12 32v-6H9a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5zm3 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z' }))
    }
    function Button({ children, onClick, disabled, tone, armed, small }) {
      const className = ['ivw-btn', tone === 'primary' ? 'ivw-btn-primary' : '', tone === 'danger' ? 'ivw-btn-danger' : '', armed ? 'is-armed' : '', small ? 'ivw-btn-small' : ''].filter(Boolean).join(' ')
      return h('button', { type: 'button', className, onClick, disabled }, children)
    }
    function ConfirmButton({ label: idleLabel, confirmLabel, onConfirm, disabled, tone, small }) {
      const [armed, setArmed] = useState(false)
      useEffect(() => {
        if (!armed) return undefined
        const timer = setTimeout(() => setArmed(false), 3000)
        return () => clearTimeout(timer)
      }, [armed])
      return h(Button, {
        tone, disabled, armed, small,
        onClick: () => {
          if (!armed) { setArmed(true); return }
          setArmed(false)
          onConfirm()
        },
      }, armed ? confirmLabel : idleLabel)
    }
    function Field({ label: fieldLabel, value, onChange, placeholder, type, min, max }) {
      return h('label', { className: 'ivw-field' },
        h('span', { className: 'ivw-field-label' }, fieldLabel),
        h('input', { className: 'ivw-input', type: type ?? 'text', value, placeholder, min, max, onChange: event => onChange(event.target.value) }))
    }
    function TextArea({ label: fieldLabel, value, onChange, placeholder }) {
      return h('label', { className: 'ivw-field' },
        h('span', { className: 'ivw-field-label' }, fieldLabel),
        h('textarea', { className: 'ivw-textarea', value, placeholder, onChange: event => onChange(event.target.value) }))
    }
    function Select({ label: fieldLabel, value, onChange, options }) {
      return h('label', { className: 'ivw-field' },
        h('span', { className: 'ivw-field-label' }, fieldLabel),
        h('select', { className: 'ivw-select', value, onChange: event => onChange(event.target.value) },
          options.map(option => h('option', { key: option.value, value: option.value }, option.label))))
    }
    function Check({ label: text, checked, onChange }) {
      return h('label', { className: 'ivw-check' },
        h('input', { type: 'checkbox', checked, onChange: event => onChange(event.target.checked) }),
        h('span', null, text))
    }
    function Segmented({ value, onChange, options }) {
      return h('div', { className: 'ivw-segmented', role: 'group' },
        options.map(option => h('button', {
          key: option.value,
          type: 'button',
          className: 'ivw-seg' + (option.value === value ? ' is-active' : ''),
          'aria-pressed': option.value === value,
          onClick: () => onChange(option.value),
        }, option.label)))
    }
    function Badge({ tone, children }) {
      return h('span', { className: 'ivw-badge' + (tone ?? '') }, children)
    }
    function StatusBadge({ status }) {
      return h(Badge, { tone: statusTone(status) }, t('status.' + status))
    }
    function Progress({ percent }) {
      return h('div', { className: 'ivw-progress' }, h('div', { className: 'ivw-progress-bar', style: { width: Math.max(0, Math.min(100, percent || 0)) + '%' } }))
    }
    function Empty({ children }) {
      return h('div', { className: 'ivw-empty' }, children)
    }
    function CardButton({ onClick, children }) {
      return h('button', { type: 'button', className: 'ivw-card-btn', onClick }, children)
    }

    function DocView({ id, doc, onSeek }) {
      const [state, setState] = useState({ text: '', offset: 0, total: 0, truncated: false, loading: true, error: null })
      const ticket = useRef(0)
      const load = useCallback(async (offset, append) => {
        const mine = ++ticket.current
        setState(prev => ({ ...prev, loading: true, error: null }))
        try {
          const result = await call('document.get', { id, doc, offset, limit: 60000 })
          if (mine !== ticket.current) return
          setState(prev => ({
            text: append ? prev.text + result.text : result.text,
            offset: (result.offset ?? 0) + result.text.length,
            total: result.total ?? 0,
            truncated: result.truncated === true,
            loading: false,
            error: null,
          }))
        } catch (error) {
          if (mine !== ticket.current) return
          setState(prev => ({ ...prev, loading: false, error: messageOf(error) }))
        }
      }, [id, doc])
      useEffect(() => {
        setState({ text: '', offset: 0, total: 0, truncated: false, loading: true, error: null })
        void load(0, false)
      }, [id, doc, load])
      if (state.loading && state.text === '') return h('div', { className: 'ivw-empty' }, t('state.loading'))
      if (state.error && state.text === '') return h('div', { className: 'ivw-notice is-error', role: 'alert' }, h('span', { className: 'ivw-notice-text' }, state.error))
      return h('div', { className: 'ivw-doc' },
        state.text.trim() === '' ? h('div', { className: 'ivw-hint' }, t('state.empty')) : h(Markdown, { text: state.text, onSeek }),
        state.truncated ? h('div', { className: 'ivw-actions', style: { marginTop: 10 } },
          h(Button, { onClick: () => { void load(state.offset, true) }, disabled: state.loading }, state.loading ? t('state.loading') : t('action.loadMore')),
          h('span', { className: 'ivw-hint' }, t('markdown.more', { loaded: state.offset, total: state.total }))) : null)
    }

    function DocPanel({ id, docs, doc, setDoc, noDocHint, onSeek }) {
      const available = docs.filter(key => key !== undefined)
      if (available.length === 0) return h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, noDocHint ?? t('state.noDoc')))
      const active = available.includes(doc) ? doc : available[0]
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-doc-tabs' },
          available.map(key => h('button', {
            key, type: 'button',
            className: 'ivw-doc-tab' + (key === active ? ' is-active' : ''),
            onClick: () => setDoc(key),
          }, t('doc.' + key)))),
        h(DocView, { id, doc: active, onSeek }))
    }

    function TabBar({ tab, counts, onSelect }) {
      return h('div', { className: 'ivw-tabs', role: 'tablist' },
        TABS.map(name => h('button', {
          key: name, type: 'button', role: 'tab', 'aria-selected': name === tab,
          className: 'ivw-tab' + (name === tab ? ' is-active' : ''),
          onClick: () => onSelect(name),
        }, t('tab.' + name), counts[name] ? h('small', { className: 'ivw-tab-count' }, String(counts[name])) : null)))
    }

    // ---- overview ----
    function OverviewTab({ overview, openTab, openDetail, send, sessionId, refresh }) {
      if (overview === null) return h(Empty, null, t('state.loading'))
      const counts = overview.counts
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-counts' },
          [['resume', 'overview.countResume'], ['jd', 'overview.countJd'], ['interview', 'overview.countInterview'], ['prep', 'overview.countPrep'],
            ['weakness', 'overview.countWeakness'], ['mastered', 'overview.countMastered'], ['question', 'overview.countQuestion'], ['mock', 'overview.countMock']]
            .map(([key, label]) => h('div', { key, className: 'ivw-count' }, h('b', null, String(counts[key] ?? 0)), h('span', null, t(label))))),

        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, t('overview.currentResume')), h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openTab('resume') }, t('overview.goto'))),
          overview.defaultResume
            ? h('div', null,
              h('div', null, overview.defaultResume.title),
              overview.defaultResume.profile && (overview.defaultResume.profile.years || (overview.defaultResume.profile.stack ?? []).length > 0)
                ? h('div', { className: 'ivw-tags', style: { marginTop: 6 } },
                  overview.defaultResume.profile.years ? h('span', { className: 'ivw-tag' }, overview.defaultResume.profile.years) : null,
                  (overview.defaultResume.profile.stack ?? []).slice(0, 8).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag)))
                : h('div', { className: 'ivw-hint' }, t('status.' + overview.defaultResume.status)))
            : h('div', { className: 'ivw-hint' }, t('overview.noResume'))),

        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, t('overview.activePreps')), h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openTab('prep') }, t('overview.goto'))),
          overview.activePreps.length === 0 ? h('div', { className: 'ivw-hint' }, t('overview.noActive'))
            : overview.activePreps.map(prep => {
              const info = countdownInfo(prep.interviewAt)
              const stats = prep.planStats ?? { total: 0, done: 0, percent: 0 }
              return h('button', { key: prep.id, type: 'button', className: 'ivw-row', onClick: () => openDetail(prep.id) },
                h('div', { className: 'ivw-row-main' },
                  h('div', { className: 'ivw-row-title' }, prep.title),
                  h('div', { className: 'ivw-row-sub' }, [prep.company, prep.role, countdownText(info)].filter(Boolean).join(' · '))),
                h('div', { style: { width: 90 } }, h(Progress, { percent: stats.percent })),
                h(Badge, { tone: info && info.days <= 1 ? ' is-warn' : ' is-busy' }, `${stats.done}/${stats.total}`))
            })),

        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, t('overview.recentMocks')), h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openTab('mock') }, t('overview.goto'))),
          overview.recentMocks.length === 0 ? h('div', { className: 'ivw-hint' }, t('overview.noMocks'))
            : overview.recentMocks.map(mock => h('button', { key: mock.id, type: 'button', className: 'ivw-row', onClick: () => openDetail(mock.id) },
              h('div', { className: 'ivw-row-main' },
                h('div', { className: 'ivw-row-title' }, mock.title),
                h('div', { className: 'ivw-row-sub' }, [formatDateTime(mock.finishedAt), (mock.techScope ?? []).slice(0, 4).join(' / ')].filter(Boolean).join(' · '))),
              h(Badge, { tone: ' is-ok' }, `${t('score.total')} ${mock.scores?.total ?? '-'}`)))),

        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, t('overview.topWeaknesses')), h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openTab('weakness') }, t('overview.goto'))),
          overview.topWeaknesses.length === 0 ? h('div', { className: 'ivw-hint' }, t('overview.noWeaknesses'))
            : overview.topWeaknesses.map(item => h('button', {
              key: item.id, type: 'button', className: 'ivw-row',
              onClick: () => { void send(`/weakness-drill ${item.id}`) },
            },
            h('div', { className: 'ivw-row-main' },
              h('div', { className: 'ivw-row-title' }, item.topic),
              h('div', { className: 'ivw-row-sub' }, [severityLabel(item.severity), t('weakness.' + item.status), (item.tags ?? []).join(' / ')].filter(Boolean).join(' · '))),
            h(Badge, { tone: item.severity === 'high' ? ' is-error' : '' }, severityLabel(item.severity))))),

        overview.recentInterviews.length > 0 ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, t('overview.recentInterviews'))),
          overview.recentInterviews.map(item => h('button', { key: item.id, type: 'button', className: 'ivw-row', onClick: () => openDetail(item.id) },
            h('div', { className: 'ivw-row-main' },
              h('div', { className: 'ivw-row-title' }, item.title),
              h('div', { className: 'ivw-row-sub' }, [item.company, item.round, formatDate(item.createdAt)].filter(Boolean).join(' · '))),
            h(StatusBadge, { status: item.status })))) : null,

        overview.draftMocks > 0 ? h('div', { className: 'ivw-notice' }, h('span', { className: 'ivw-notice-text' }, t('mock.draftNotice'))) : null)
    }

    // ---- resume ----
    function ResumeTab({ items, sessionId, send, refresh, notify, openDetail, busy, run }) {
      const [showForm, setShowForm] = useState(false)
      const [values, setValues] = useState({ file: null, path: '', showPath: false, title: '' })
      const [progress, setProgress] = useState(null)
      const setField = (key, value) => setValues(prev => ({ ...prev, [key]: value }))
      const ready = values.file !== null || values.path.trim() !== ''
      const submit = () => run(async () => {
        try {
          setProgress(values.file ? 0 : null)
          const result = values.file
            ? await uploadFile(values.file, 'resume', { title: values.title }, value => setProgress(value))
            : await call('resume.import', { path: values.path, title: values.title })
          await refresh()
          if (result.duplicate) {
            if (result.item.status !== 'ready') { await send(`/resume-organize ${result.item.id}`); return }
            notify({ tone: 'warn', text: t('notice.resumeDuplicate') })
            return
          }
          // Every successful import is organized exactly once right away.
          await send(`/resume-organize ${result.item.id}`)
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setProgress(null) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', onClick: () => setShowForm(open => !open) }, showForm ? t('action.collapse') : t('resume.import')),
          h('span', { className: 'ivw-hint' }, t('resume.hint'))),
        showForm ? h('div', { className: 'ivw-card' },
          h(FilePick, {
            label: t('resume.file'), accept: DOC_ACCEPT, file: values.file,
            onFile: next => setField('file', next), hint: t('resume.hint'),
            warning: values.file ? t('upload.copyHint') : null,
          }),
          h('button', {
            type: 'button', className: 'ivw-link', style: { alignSelf: 'flex-start' },
            onClick: () => setField('showPath', !values.showPath),
          }, values.showPath ? t('file.hidePath') : t('file.usePath')),
          values.showPath ? h(Field, { label: t('entry.resumePath'), value: values.path, onChange: v => setField('path', v), placeholder: '/Users/me/resume.pdf' }) : null,
          h(Field, { label: t('label.title'), value: values.title, onChange: v => setField('title', v) }),
          h(UploadProgress, { progress }),
          h('div', { className: 'ivw-actions' },
            h('span', { className: 'ivw-hint' }, t('import.autoHint')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy || !ready, onClick: submit }, busy ? t('action.importing') : t('action.import'))),
          ) : null,
        items.length === 0 ? h(Empty, null, t('resume.empty'))
          : h('div', { className: 'ivw-cards' }, items.map(item => h(CardButton, { key: item.id, onClick: () => openDetail(item.id) },
            h('div', { className: 'ivw-card-top' },
              h('span', { className: 'ivw-eyebrow' }, t('kind.resume')),
              item.isDefault ? h(Badge, { tone: ' is-ok' }, t('badge.default')) : null,
              h(StatusBadge, { status: item.status })),
            h('div', { className: 'ivw-card-title' }, item.title || item.id),
            h('div', { className: 'ivw-card-sub' }, [item.profile?.years, formatDate(item.createdAt)].filter(Boolean).join(' · ')),
            (item.profile?.stack ?? []).length > 0 ? h('div', { className: 'ivw-tags' }, item.profile.stack.slice(0, 6).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))) : null))))
    }

    function ResumeDetail({ item, detailDoc, sessionId, send, refresh, notify, busy, run, openDetail }) {
      const [doc, setDoc] = useState(detailDoc && item.docs?.[detailDoc] ? detailDoc : (item.docs?.resume ? 'resume' : 'text'))
      const docs = DOC_KEYS.resume.filter(key => item.docs?.[key])
      const profile = item.profile
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-detail-head' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-detail-title' }, item.title || item.id), item.isDefault ? h(Badge, { tone: ' is-ok' }, t('badge.default')) : null, h(StatusBadge, { status: item.status })),
          h('div', { className: 'ivw-meta' },
            item.source?.filename ? h('span', null, t('detail.source', { name: item.source.filename })) : null,
            h('span', null, t('detail.meta', { date: formatDateTime(item.createdAt) })))),
        profile ? h('div', { className: 'ivw-card' },
          profile.years || profile.stack?.length ? h('div', { className: 'ivw-tags' },
            profile.years ? h('span', { className: 'ivw-tag' }, profile.years) : null,
            (profile.stack ?? []).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))) : null,
          (profile.highlights ?? []).length > 0 ? h('ul', { style: { margin: 0, paddingLeft: 18 } }, profile.highlights.map((line, index) => h('li', { key: index }, line))) : null) : null,
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/resume-organize ${item.id}`)) } }, item.docs?.resume ? t('action.regenerate') : t('action.organize')),
          item.isDefault ? null : h(Button, { disabled: busy, onClick: () => { void run(async () => { try { await call('resume.setDefault', { id: item.id }); notify({ tone: 'success', text: t('notice.planUpdated') }); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } }, t('action.setDefault')),
          h('span', { className: 'ivw-spacer' }),
          h(ConfirmButton, { tone: 'danger', label: t('action.delete'), confirmLabel: t('action.confirmDelete'), disabled: busy, onConfirm: () => { void run(async () => { try { await call('resume.remove', { id: item.id }); notify({ tone: 'success', text: t('notice.deleted') }); openDetail(null); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } })),
        docs.length > 0 ? h(DocPanel, { id: item.id, docs, doc, setDoc }) : h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('state.noDoc'))))
    }

    // ---- JD ----
    function JdTab({ items, sessionId, send, refresh, notify, openDetail, busy, run }) {
      const [showForm, setShowForm] = useState(false)
      const [mode, setMode] = useState('text')
      const [values, setValues] = useState({ text: '', file: null, path: '', showPath: false, company: '', role: '', title: '' })
      const [progress, setProgress] = useState(null)
      const setField = (key, value) => setValues(prev => ({ ...prev, [key]: value }))
      const ready = mode === 'text' ? values.text.trim() !== '' : (values.file !== null || values.path.trim() !== '')
      const submit = () => run(async () => {
        try {
          setProgress(mode === 'file' && values.file ? 0 : null)
          const meta = { company: values.company, role: values.role, title: values.title }
          const result = mode === 'text'
            ? await call('jd.import', { ...meta, text: values.text })
            : values.file
              ? await uploadFile(values.file, 'jd', meta, value => setProgress(value))
              : await call('jd.import', { ...meta, path: values.path })
          await refresh()
          if (result.duplicate) {
            if (result.item.status !== 'analyzed') { await send(`/jd-analyze ${result.item.id}`); return }
            notify({ tone: 'warn', text: t('notice.jdDuplicate') })
            return
          }
          // Every successful import is analyzed exactly once right away.
          await send(`/jd-analyze ${result.item.id}`)
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setProgress(null) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', onClick: () => setShowForm(open => !open) }, showForm ? t('action.collapse') : t('jd.import')),
          h('span', { className: 'ivw-hint' }, t('jd.hint'))),
        showForm ? h('div', { className: 'ivw-card' },
          h(Segmented, { value: mode, onChange: setMode, options: [{ value: 'text', label: t('label.text') }, { value: 'file', label: t('file.choose') }] }),
          mode === 'text'
            ? h(TextArea, { label: t('label.jdText'), value: values.text, onChange: v => setField('text', v) })
            : h('div', { className: 'ivw-section', style: { gap: 6 } },
              h(FilePick, {
                label: t('jd.file'), accept: JD_ACCEPT, file: values.file,
                onFile: next => setField('file', next), hint: t('jd.hint'),
                warning: values.file ? t('upload.copyHint') : null,
              }),
              h('button', {
                type: 'button', className: 'ivw-link', style: { alignSelf: 'flex-start' },
                onClick: () => setField('showPath', !values.showPath),
              }, values.showPath ? t('file.hidePath') : t('file.usePath')),
              values.showPath ? h(Field, { label: t('entry.jdPath'), value: values.path, onChange: v => setField('path', v), placeholder: '/Users/me/jd.pdf' }) : null),
          h('div', { className: 'ivw-grid-3' },
            h(Field, { label: t('label.company'), value: values.company, onChange: v => setField('company', v) }),
            h(Field, { label: t('label.role'), value: values.role, onChange: v => setField('role', v) }),
            h(Field, { label: t('label.title'), value: values.title, onChange: v => setField('title', v) })),
          h(UploadProgress, { progress }),
          h('div', { className: 'ivw-actions' },
            h('span', { className: 'ivw-hint' }, t('import.autoHint')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy || !ready, onClick: submit }, busy ? t('action.importing') : t('action.import'))),
          ) : null,
        items.length === 0 ? h(Empty, null, t('jd.empty'))
          : h('div', { className: 'ivw-cards' }, items.map(item => h(CardButton, { key: item.id, onClick: () => openDetail(item.id) },
            h('div', { className: 'ivw-card-top' },
              h('span', { className: 'ivw-eyebrow' }, [item.company, item.role].filter(Boolean).join(' · ') || t('kind.jd')),
              h(StatusBadge, { status: item.status })),
            h('div', { className: 'ivw-card-title' }, item.title || item.id),
            item.summary?.keywords?.length ? h('div', { className: 'ivw-tags' }, item.summary.keywords.slice(0, 5).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))) : null,
            h('div', { className: 'ivw-card-sub' }, formatDate(item.createdAt))))))
    }

    function JdDetail({ item, detailDoc, sessionId, send, refresh, notify, busy, run, openDetail }) {
      const [doc, setDoc] = useState(detailDoc && item.docs?.[detailDoc] ? detailDoc : (item.docs?.analysis ? 'analysis' : 'text'))
      const docs = DOC_KEYS.jd.filter(key => item.docs?.[key])
      const summary = item.summary
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-detail-head' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-detail-title' }, item.title || item.id), h(StatusBadge, { status: item.status })),
          h('div', { className: 'ivw-meta' },
            item.source?.filename ? h('span', null, t('detail.source', { name: item.source.filename })) : null,
            h('span', null, t('detail.meta', { date: formatDateTime(item.createdAt) })))),
        summary ? h('div', { className: 'ivw-card' },
          summary.level ? h('div', null, h('strong', null, t('jd.level') + '：'), summary.level) : null,
          summary.keywords?.length ? h('div', { className: 'ivw-tags' }, summary.keywords.map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))) : null,
          summary.focus?.length ? h('div', { className: 'ivw-hint' }, `${t('jd.focus')}：${summary.focus.join('、')}`) : null,
          summary.rounds?.length ? h('div', { className: 'ivw-hint' }, `${t('jd.rounds')}：${summary.rounds.join('、')}`) : null) : null,
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { disabled: busy, onClick: () => { void run(() => send(`/jd-analyze ${item.id}`)) } }, item.docs?.analysis ? t('action.reanalyze') : t('action.analyze')),
          h(Button, { tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/interview-prep ${item.id}`)) } }, t('action.makeOutline')),
          h(Button, { disabled: busy, onClick: () => { void run(() => send(`/mock-interview ${item.id}`)) } }, t('action.targetMock')),
          h('span', { className: 'ivw-spacer' }),
          h(ConfirmButton, { tone: 'danger', label: t('action.delete'), confirmLabel: t('action.confirmDelete'), disabled: busy, onConfirm: () => { void run(async () => { try { await call('jd.remove', { id: item.id }); notify({ tone: 'success', text: t('notice.deleted') }); openDetail(null); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } })),
        docs.length > 0 ? h(DocPanel, { id: item.id, docs, doc, setDoc }) : h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('state.noDoc'))))
    }

    // ---- interviews ----
    function jobView(job) {
      if (job.phase === 'failed') return job.error || t('job.failed')
      if (job.phase === 'done') return t('job.done')
      if (job.phase === 'cancelled') return t('job.cancelled')
      if (job.phase === 'transcribing') return t('job.progress', { done: job.done, total: job.total })
      return t('job.' + job.phase)
    }

    function JobsPanel({ jobs, notify, refresh }) {
      const [busy, run] = useBusy()
      if (!jobs || jobs.length === 0) return null
      const shown = jobs.slice(0, 4)
      return h('div', { className: 'ivw-card' },
        h('div', { className: 'ivw-card-title' }, t('interview.jobs')),
        shown.map(job => h('div', { key: job.id, className: 'ivw-job' },
          h('div', { className: 'ivw-job-head' },
            h(Badge, { tone: job.phase === 'failed' ? ' is-error' : job.phase === 'done' ? ' is-ok' : ' is-busy' }, t('job.' + job.phase)),
            h('span', { className: 'ivw-job-title' }, jobView(job)),
            job.active ? h(Button, {
              small: true, disabled: busy,
              onClick: () => { void run(async () => { try { const r = await call('transcribe.cancel', { jobId: job.id }); notify({ tone: r.cancelled ? 'success' : 'warn', text: r.cancelled ? t('notice.jobCancelled') : t('job.cancelled') }); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) },
            }, t('job.cancel')) : null),
          job.percent !== null && job.percent !== undefined ? h(Progress, { percent: job.percent }) : null)))
    }

    function InterviewTab({ items, jobs, sessionId, send, refresh, notify, openDetail, busy, run }) {
      const [form, setForm] = useState(null)
      const [progress, setProgress] = useState(null)
      const [audio, setAudio] = useState({ file: null, path: '', showPath: false, company: '', role: '', round: '', interviewDate: '', language: 'auto' })
      const [notes, setNotes] = useState({ mode: 'text', text: '', file: null, path: '', showPath: false, company: '', role: '', round: '', interviewDate: '', title: '' })
      const setAudioField = (key, value) => setAudio(prev => ({ ...prev, [key]: value }))
      const setNotesField = (key, value) => setNotes(prev => ({ ...prev, [key]: value }))
      const audioReady = audio.file !== null || audio.path.trim() !== ''
      const notesReady = notes.mode === 'text' ? notes.text.trim() !== '' : (notes.file !== null || notes.path.trim() !== '')
      const submitAudio = () => run(async () => {
        try {
          setProgress(audio.file ? 0 : null)
          const meta = { company: audio.company, role: audio.role, round: audio.round, interviewDate: audio.interviewDate, language: audio.language }
          const result = audio.file
            ? await uploadFile(audio.file, 'audio', meta, value => setProgress(value))
            : await call('interview.importAudio', { ...meta, path: audio.path })
          const item = result.item
          if (result.duplicate && item.docs?.raw) {
            notify({ tone: 'warn', text: t('notice.audioDuplicate') })
            await refresh()
            return
          }
          // Organizing runs exactly once automatically when the transcription job finishes.
          AUTO_QUEUE.add(item.id)
          await call('transcribe.start', { id: item.id })
          await refresh()
          notify({ tone: 'success', text: t('notice.transcribeStarted') })
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setProgress(null) }
      })
      const submitNotes = () => run(async () => {
        try {
          setProgress(notes.mode === 'file' && notes.file ? 0 : null)
          const meta = { company: notes.company, role: notes.role, round: notes.round, interviewDate: notes.interviewDate, title: notes.title }
          const result = notes.mode === 'text'
            ? await call('interview.importNotes', { ...meta, text: notes.text })
            : notes.file
              ? await uploadFile(notes.file, 'notes', meta, value => setProgress(value))
              : await call('interview.importNotes', { ...meta, path: notes.path })
          await refresh()
          if (result.duplicate) {
            if (result.item.status !== 'analyzed') { await send(`/interview-organize ${result.item.id}`); return }
            notify({ tone: 'warn', text: t('notice.notesDuplicate') })
            return
          }
          // Every successful import is organized exactly once right away.
          await send(`/interview-organize ${result.item.id}`)
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setProgress(null) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: form === 'audio' ? 'primary' : undefined, onClick: () => setForm(form === 'audio' ? null : 'audio') }, t('interview.importAudio')),
          h(Button, { tone: form === 'notes' ? 'primary' : undefined, onClick: () => setForm(form === 'notes' ? null : 'notes') }, t('interview.importNotes')),
          h('span', { className: 'ivw-hint' }, t('interview.audioHint'))),
        form === 'audio' ? h('div', { className: 'ivw-card' },
          h(FilePick, {
            label: t('audio.file'), accept: AUDIO_ACCEPT, file: audio.file,
            onFile: next => setAudioField('file', next), hint: t('interview.audioHint'),
            warning: audio.file ? (audio.file.size > 100 * 1024 * 1024 ? t('upload.largeAudio') : t('upload.copyHint')) : null,
          }),
          h('button', {
            type: 'button', className: 'ivw-link', style: { alignSelf: 'flex-start' },
            onClick: () => setAudioField('showPath', !audio.showPath),
          }, audio.showPath ? t('file.hidePath') : t('file.usePath')),
          audio.showPath ? h(Field, { label: t('entry.audioPath'), value: audio.path, onChange: v => setAudioField('path', v), placeholder: '/Users/me/recording.m4a' }) : null,
          h('div', { className: 'ivw-grid-3' },
            h(Field, { label: t('label.company'), value: audio.company, onChange: v => setAudioField('company', v) }),
            h(Field, { label: t('label.role'), value: audio.role, onChange: v => setAudioField('role', v) }),
            h(Field, { label: t('label.round'), value: audio.round, onChange: v => setAudioField('round', v) })),
          h('div', { className: 'ivw-grid' },
            h(Field, { label: t('label.date'), value: audio.interviewDate, onChange: v => setAudioField('interviewDate', v), placeholder: '2026-12-21' }),
            h(Select, { label: t('label.language'), value: audio.language, onChange: v => setAudioField('language', v), options: ['auto', 'zh', 'en', 'yue', 'ja', 'ko'].map(v => ({ value: v, label: v })) })),
          h(UploadProgress, { progress }),
          h('div', { className: 'ivw-actions' },
            h('span', { className: 'ivw-hint' }, t('import.autoAudioHint')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy || !audioReady, onClick: submitAudio }, busy ? t('action.importing') : t('action.startTranscribe')))) : null,
        form === 'notes' ? h('div', { className: 'ivw-card' },
          h(Segmented, { value: notes.mode, onChange: v => setNotesField('mode', v), options: [{ value: 'text', label: t('label.text') }, { value: 'file', label: t('file.choose') }] }),
          notes.mode === 'text'
            ? h(TextArea, { label: t('label.notesText'), value: notes.text, onChange: v => setNotesField('text', v) })
            : h('div', { className: 'ivw-section', style: { gap: 6 } },
              h(FilePick, {
                label: t('notes.file'), accept: DOC_ACCEPT, file: notes.file,
                onFile: next => setNotesField('file', next), hint: t('interview.notesHint'),
                warning: notes.file ? t('upload.copyHint') : null,
              }),
              h('button', {
                type: 'button', className: 'ivw-link', style: { alignSelf: 'flex-start' },
                onClick: () => setNotesField('showPath', !notes.showPath),
              }, notes.showPath ? t('file.hidePath') : t('file.usePath')),
              notes.showPath ? h(Field, { label: t('entry.notesPath'), value: notes.path, onChange: v => setNotesField('path', v), placeholder: '/Users/me/notes.md' }) : null),
          h('div', { className: 'ivw-grid-3' },
            h(Field, { label: t('label.company'), value: notes.company, onChange: v => setNotesField('company', v) }),
            h(Field, { label: t('label.role'), value: notes.role, onChange: v => setNotesField('role', v) }),
            h(Field, { label: t('label.round'), value: notes.round, onChange: v => setNotesField('round', v) })),
          h('div', { className: 'ivw-grid' },
            h(Field, { label: t('label.date'), value: notes.interviewDate, onChange: v => setNotesField('interviewDate', v), placeholder: '2026-12-21' }),
            h(Field, { label: t('label.title'), value: notes.title, onChange: v => setNotesField('title', v) })),
          h(UploadProgress, { progress }),
          h('div', { className: 'ivw-actions' },
            h('span', { className: 'ivw-hint' }, t('import.autoHint')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy || !notesReady, onClick: submitNotes }, busy ? t('action.importing') : t('action.import'))),
          ) : null,
        h(JobsPanel, { jobs, notify, refresh }),
        items.length === 0 ? h(Empty, null, t('interview.empty'))
          : h('div', { className: 'ivw-cards' }, items.map(item => h(CardButton, { key: item.id, onClick: () => openDetail(item.id) },
            h('div', { className: 'ivw-card-top' },
              h('span', { className: 'ivw-eyebrow' }, [item.company, item.role].filter(Boolean).join(' · ') || (item.inputType === 'audio' ? '音频' : '笔记')),
              item.jobActive ? h(Badge, { tone: ' is-busy' }, t('status.transcribing')) : h(StatusBadge, { status: item.status })),
            h('div', { className: 'ivw-card-title' }, item.title || item.id),
            h('div', { className: 'ivw-card-sub' }, [item.round, item.interviewDate, formatDate(item.createdAt)].filter(Boolean).join(' · ')),
            h('div', { className: 'ivw-tags' }, DOC_KEYS.interview.filter(key => item.docs?.[key]).map(key => h('span', { key, className: 'ivw-tag' }, t('doc.' + key))))))))
    }

    function InterviewDetail({ item, detailDoc, sessionId, send, refresh, notify, busy, run, openDetail }) {
      const audioRef = useRef(null)
      const pendingSeekRef = useRef(null)
      const seekTimerRef = useRef(null)
      const seekTokenRef = useRef(0)
      const seekFallbackRef = useRef(false)
      const [audioError, setAudioError] = useState(false)
      const [seekNotice, setSeekNotice] = useState(null)
      const order = item.inputType === 'audio' ? ['transcript', 'analysis', 'raw'] : ['analysis', 'notes', 'transcript']
      const docs = order.filter(key => item.docs?.[key])
      const [doc, setDoc] = useState(() => {
        if (detailDoc && item.docs?.[detailDoc]) return detailDoc
        return item.inputType === 'audio' ? (item.docs?.transcript ? 'transcript' : item.docs?.analysis ? 'analysis' : 'raw') : (item.docs?.analysis ? 'analysis' : item.docs?.notes ? 'notes' : 'transcript')
      })
      const clearSeekTimer = () => {
        if (seekTimerRef.current !== null) {
          clearTimeout(seekTimerRef.current)
          seekTimerRef.current = null
        }
      }
      const finishSeek = (clearNotice = true) => {
        clearSeekTimer()
        pendingSeekRef.current = null
        seekTokenRef.current += 1
        seekFallbackRef.current = false
        if (clearNotice) setSeekNotice(null)
      }
      const playAudio = element => {
        try {
          const result = element.play()
          if (result && typeof result.catch === 'function') result.catch(() => {})
        } catch { /* ignore */ }
      }
      const clampTarget = (element, target) => {
        const duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null
        return duration === null ? target : Math.min(target, Math.max(0, duration - 0.05))
      }
      const reloadAt = target => {
        const element = audioRef.current
        if (!element) return false
        try {
          element.src = '/interview-workbench/media/' + item.id + '#t=' + target
          element.load()
          pendingSeekRef.current = target
          setSeekNotice({ kind: 'seeking', seconds: target })
          playAudio(element)
          return true
        } catch {
          return false
        }
      }
      const watchSeek = (seconds, token) => {
        clearSeekTimer()
        seekTimerRef.current = setTimeout(() => {
          seekTimerRef.current = null
          if (seekTokenRef.current !== token) return
          const element = audioRef.current
          if (!element) return
          const target = clampTarget(element, seconds)
          const duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null
          const reached = Math.abs(element.currentTime - target) <= 2
            || (duration !== null && target >= duration - 1 && element.currentTime >= duration - 2)
          if (reached) {
            if (!element.seeking) setSeekNotice(null)
            return
          }
          if (!seekFallbackRef.current) {
            seekFallbackRef.current = true
            if (reloadAt(target)) {
              watchSeek(target, seekTokenRef.current)
              return
            }
          }
          finishSeek(false)
          setSeekNotice({ kind: 'error', seconds: target })
        }, 1500)
      }
      const seekTo = seconds => {
        const element = audioRef.current
        if (!element) return
        const target = Math.max(0, Number(seconds) || 0)
        setAudioError(false)
        if (element.readyState < 1) {
          pendingSeekRef.current = target
          setSeekNotice({ kind: 'seeking', seconds: target })
          try { if (element.networkState === 0) element.load() } catch { /* ignore */ }
          return
        }
        const clamped = clampTarget(element, target)
        pendingSeekRef.current = null
        seekFallbackRef.current = false
        const token = ++seekTokenRef.current
        setSeekNotice({ kind: 'seeking', seconds: clamped })
        try {
          element.currentTime = clamped
          playAudio(element)
        } catch {
          if (!reloadAt(clamped)) {
            finishSeek(false)
            setSeekNotice({ kind: 'error', seconds: clamped })
            return
          }
        }
        watchSeek(clamped, token)
      }
      const handleLoadedMetadata = () => {
        setAudioError(false)
        const pending = pendingSeekRef.current
        if (pending === null) return
        pendingSeekRef.current = null
        seekTo(pending)
      }
      const handleSeeked = () => { finishSeek() }
      const handleAudioError = () => {
        finishSeek()
        setAudioError(true)
      }
      useEffect(() => () => { clearSeekTimer() }, [])
      const seek = item.inputType === 'audio' ? seekTo : undefined
      const canOrganize = item.inputType === 'audio' ? Boolean(item.docs?.raw) : Boolean(item.docs?.notes)
      const retranscribe = () => run(async () => {
        try {
          await call('transcribe.start', { id: item.id })
          notify({ tone: 'success', text: t('notice.transcribeStarted') })
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-detail-head' },
          h('div', { className: 'ivw-card-top' },
            h('div', { className: 'ivw-detail-title' }, item.title || item.id),
            h(StatusBadge, { status: item.status })),
          h('div', { className: 'ivw-meta' },
            item.company ? h('span', null, item.company) : null,
            item.role ? h('span', null, item.role) : null,
            item.round ? h('span', null, item.round) : null,
            item.interviewDate ? h('span', null, item.interviewDate) : null,
            h('span', null, t('detail.meta', { date: formatDateTime(item.createdAt) })),
            item.source?.filename ? h('span', null, t('detail.source', { name: item.source.filename })) : null)),
        item.inputType === 'audio' ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-title' }, t('audio.title')),
          h('audio', {
            ref: audioRef, className: 'ivw-audio', controls: true, preload: 'metadata', src: '/interview-workbench/media/' + item.id,
            onLoadedMetadata: handleLoadedMetadata,
            onSeeked: handleSeeked,
            onError: handleAudioError,
          }),
          audioError ? h('div', { className: 'ivw-hint' }, t('audio.error'))
            : seekNotice?.kind === 'error' ? h('div', { className: 'ivw-hint' }, t('audio.seekFailed'))
            : seekNotice?.kind === 'seeking' ? h('div', { className: 'ivw-hint', role: 'status' }, t('audio.seeking', { time: formatClock(seekNotice.seconds) }))
            : h('div', { className: 'ivw-hint' }, t('audio.hint'))) : null,
        h('div', { className: 'ivw-tab-actions' },
          canOrganize ? h(Button, { tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/interview-organize ${item.id}`)) } }, item.docs?.analysis ? t('action.regenerate') : item.inputType === 'audio' ? t('action.makeTranscript') : t('action.makeAnalysis')) : null,
          item.inputType === 'audio' ? h(Button, { disabled: busy, onClick: retranscribe }, t('action.retranscribe')) : null,
          h('span', { className: 'ivw-spacer' }),
          h(ConfirmButton, { tone: 'danger', label: t('action.delete'), confirmLabel: t('action.confirmDelete'), disabled: busy, onConfirm: () => { void run(async () => { try { await call('interview.remove', { id: item.id }); notify({ tone: 'success', text: t('notice.deleted') }); openDetail(null); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } })),
        item.inputType === 'audio' && !item.docs?.raw ? h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('state.noDoc'))) : null,
        docs.length > 0 ? h(DocPanel, { id: item.id, docs, doc, setDoc, onSeek: seek }) : null)
    }

    // ---- mocks ----
    function ScoreBars({ scores }) {
      if (!scores) return null
      const rows = [['intro', scores.intro], ['tech', scores.tech], ['project', scores.project], ['design', scores.design]]
      return h('div', { className: 'ivw-card' },
        rows.map(([key, value]) => h('div', { key, className: 'ivw-score-row' },
          h('span', { className: 'ivw-score-label' }, t('score.' + key)),
          h('div', { className: 'ivw-score-bar' }, h('div', { style: { width: Math.max(0, Math.min(100, (Number(value) || 0) * 10)) + '%' } })),
          h('span', { className: 'ivw-score-num' }, value === null || value === undefined ? '-' : String(value)))),
        h('div', { className: 'ivw-score-row', style: { marginTop: 4, fontWeight: 600 } },
          h('span', { className: 'ivw-score-label' }, t('score.total')),
          h('div', { className: 'ivw-score-bar' }, h('div', { style: { width: Math.max(0, Math.min(100, (Number(scores.total) || 0) * 10)) + '%' } })),
          h('span', { className: 'ivw-score-num' }, scores.total === null || scores.total === undefined ? '-' : String(scores.total))))
    }

    function MockTab({ items, resumes, jds, sessionId, send, refresh, notify, openDetail, busy, run }) {
      const [showForm, setShowForm] = useState(false)
      const currentResume = resumes.find(item => item.isDefault) ?? resumes[0]
      const [values, setValues] = useState({ company: '', role: '', resumeId: currentResume?.id ?? '', jdId: '', style: 'standard', focus: '' })
      const setField = (key, value) => setValues(prev => ({ ...prev, [key]: value }))
      useEffect(() => {
        if (values.resumeId === '' && currentResume) setValues(prev => ({ ...prev, resumeId: currentResume.id }))
      }, [currentResume, values.resumeId])
      const drafts = items.filter(item => item.status === 'draft')
      const completed = items.filter(item => item.status === 'completed')
      const submit = () => run(async () => {
        try {
          const mock = await call('mock.create', {
            company: values.company, role: values.role, resumeId: values.resumeId || undefined,
            jdId: values.jdId || undefined, style: values.style, focus: values.focus,
          })
          await send(`/mock-interview ${mock.id}`)
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', onClick: () => setShowForm(open => !open) }, showForm ? t('action.collapse') : t('mock.create')),
          h('span', { className: 'ivw-hint' }, t('mock.retention'))),
        !currentResume ? h('div', { className: 'ivw-hint' }, t('mock.needResume')) : null,
        showForm ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-grid' },
            h(Field, { label: t('label.company'), value: values.company, onChange: v => setField('company', v) }),
            h(Field, { label: t('label.role'), value: values.role, onChange: v => setField('role', v) })),
          h('div', { className: 'ivw-grid' },
            h(Select, { label: t('label.resume'), value: values.resumeId, onChange: v => setField('resumeId', v), options: [{ value: '', label: '—' }, ...resumes.map(item => ({ value: item.id, label: item.title + (item.isDefault ? '（当前）' : '') }))] }),
            h(Select, { label: t('label.jdTarget'), value: values.jdId, onChange: v => setField('jdId', v), options: [{ value: '', label: '—' }, ...jds.map(item => ({ value: item.id, label: item.title }))] })),
          h('div', { className: 'ivw-grid' },
            h(Select, { label: t('label.style'), value: values.style, onChange: v => setField('style', v), options: ['standard', 'strict', 'stress'].map(v => ({ value: v, label: t('style.' + v) })) }),
            h(Field, { label: t('label.focus'), value: values.focus, onChange: v => setField('focus', v) })),
          h('div', { className: 'ivw-hint' }, t('mock.hint')),
          drafts.length > 0 ? h('div', { className: 'ivw-hint' }, t('mock.draftNotice')) : null,
          h('div', { className: 'ivw-actions' },
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy, onClick: submit }, busy ? t('action.importing') : t('action.startMock'))),
          ) : null,
        drafts.map(draft => h('div', { key: draft.id, className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-card-title' }, draft.title), h(Badge, { tone: ' is-busy' }, t('status.draft'))),
          h('div', { className: 'ivw-hint' }, t('mock.draftNotice')),
          h('div', { className: 'ivw-actions' }, h(Button, { tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/mock-interview ${draft.id}`)) } }, t('action.continueMock'))))),
        completed.length === 0 ? (drafts.length === 0 ? h(Empty, null, t('mock.empty')) : null)
          : h('div', { className: 'ivw-cards' }, completed.map(item => h(CardButton, { key: item.id, onClick: () => openDetail(item.id) },
            h('div', { className: 'ivw-card-top' },
              h('span', { className: 'ivw-eyebrow' }, item.company || t('kind.mock')),
              h(Badge, { tone: ' is-ok' }, `${t('score.total')} ${item.scores?.total ?? '-'}`)),
            h('div', { className: 'ivw-card-title' }, item.title),
            h('div', { className: 'ivw-card-sub' }, [item.role, formatDateTime(item.finishedAt)].filter(Boolean).join(' · ')),
            item.scores ? h('div', { className: 'ivw-hint' }, `自我介绍 ${item.scores.intro ?? '-'} · 技术八股 ${item.scores.tech ?? '-'} · 项目白板 ${item.scores.project ?? '-'} · 设计题 ${item.scores.design ?? '-'}`) : null,
            (item.techScope ?? []).length > 0 ? h('div', { className: 'ivw-tags' }, item.techScope.slice(0, 6).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))) : null))))
    }

    function MockDetail({ item, detailDoc, jds, preps, sessionId, send, refresh, notify, busy, run, openDetail }) {
      const [doc, setDoc] = useState(detailDoc && item.docs?.[detailDoc] ? detailDoc : (item.docs?.evaluation ? 'evaluation' : 'record'))
      const docs = DOC_KEYS.mock.filter(key => item.docs?.[key])
      const jd = jds.find(entry => entry.id === item.jdId)
      const prep = preps.find(entry => entry.id === item.prepId)
      const again = () => run(async () => {
        try {
          const mock = await call('mock.create', {
            company: item.company, role: item.role, resumeId: item.resumeId || undefined,
            jdId: item.jdId || undefined, prepId: item.prepId || undefined, style: item.style, focus: '',
          })
          await send(`/mock-interview ${mock.id}`)
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-detail-head' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-detail-title' }, item.title || item.id), h(Badge, { tone: ' is-ok' }, `${t('score.total')} ${item.scores?.total ?? '-'}`)),
          h('div', { className: 'ivw-meta' },
            item.company ? h('span', null, item.company) : null,
            item.role ? h('span', null, item.role) : null,
            h('span', null, formatDateTime(item.finishedAt)),
            jd ? h('button', { type: 'button', className: 'ivw-link', onClick: () => openDetail(jd.id) }, `${t('prep.linkedJd')}：${jd.title}`) : null,
            prep ? h('button', { type: 'button', className: 'ivw-link', onClick: () => openDetail(prep.id) }, `${t('tab.prep')}：${prep.title}`) : null)),
        item.summary ? h('div', { className: 'ivw-card' }, item.summary) : null,
        h(ScoreBars, { scores: item.scores }),
        (item.techScope ?? []).length > 0 ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-hint' }, t('mock.scope')),
          h('div', { className: 'ivw-tags' }, item.techScope.map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag)))) : null,
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', disabled: busy, onClick: again }, t('action.newMock')),
          h('span', { className: 'ivw-spacer' }),
          h(ConfirmButton, { tone: 'danger', label: t('action.delete'), confirmLabel: t('action.confirmDelete'), disabled: busy, onConfirm: () => { void run(async () => { try { await call('mock.remove', { id: item.id }); notify({ tone: 'success', text: t('notice.deleted') }); openDetail(null); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } })),
        h(DocPanel, { id: item.id, docs, doc, setDoc }))
    }

    // ---- prep ----
    function PrepTab({ items, jds, sessionId, send, refresh, notify, openDetail, busy, run }) {
      const [showForm, setShowForm] = useState(false)
      const [values, setValues] = useState({ company: '', role: '', round: '', interviewAt: '', focus: '', jdId: '', title: '', auto: true })
      const setField = (key, value) => setValues(prev => ({ ...prev, [key]: value }))
      const onPickJd = id => {
        const jd = jds.find(entry => entry.id === id)
        setValues(prev => ({ ...prev, jdId: id, company: prev.company || jd?.company || '', role: prev.role || jd?.role || '' }))
      }
      const ready = values.company.trim() !== '' || values.role.trim() !== '' || values.jdId !== ''
      const submit = () => run(async () => {
        try {
          const prep = await call('prep.create', {
            company: values.company, role: values.role, round: values.round,
            interviewAt: toIsoOrEmpty(values.interviewAt), focus: values.focus, jdId: values.jdId || undefined, title: values.title,
          })
          await refresh()
          if (values.auto && sessionId) { await send(`/interview-prep ${prep.id}`); return }
          notify({ tone: 'success', text: t('notice.prepCreated') })
          openDetail(prep.id)
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', onClick: () => setShowForm(open => !open) }, showForm ? t('action.collapse') : t('prep.create')),
          h('span', { className: 'ivw-hint' }, t('prep.hint'))),
        showForm ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-grid' },
            h(Field, { label: t('label.company'), value: values.company, onChange: v => setField('company', v) }),
            h(Field, { label: t('label.role'), value: values.role, onChange: v => setField('role', v) })),
          h('div', { className: 'ivw-grid' },
            h(Field, { label: t('label.round'), value: values.round, onChange: v => setField('round', v) }),
            h(Field, { label: t('label.interviewAt'), value: values.interviewAt, onChange: v => setField('interviewAt', v), type: 'datetime-local' })),
          h('div', { className: 'ivw-grid' },
            h(Select, { label: t('label.jdTarget'), value: values.jdId, onChange: onPickJd, options: [{ value: '', label: '—' }, ...jds.map(item => ({ value: item.id, label: item.title }))] }),
            h(Field, { label: t('label.focus'), value: values.focus, onChange: v => setField('focus', v) })),
          h(Field, { label: t('label.title'), value: values.title, onChange: v => setField('title', v) }),
          h('div', { className: 'ivw-actions' },
            h(Check, { label: t('label.auto'), checked: values.auto, onChange: v => setField('auto', v) }),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { tone: 'primary', disabled: busy || !ready, onClick: submit }, busy ? t('action.importing') : t('action.import'))),
          ) : null,
        items.length === 0 ? h(Empty, null, t('prep.empty'))
          : h('div', { className: 'ivw-cards' }, items.map(item => {
            const info = countdownInfo(item.interviewAt)
            const stats = item.planStats ?? { total: 0, done: 0, percent: 0 }
            return h(CardButton, { key: item.id, onClick: () => openDetail(item.id) },
              h('div', { className: 'ivw-card-top' },
                h('span', { className: 'ivw-eyebrow' }, [item.company, item.role].filter(Boolean).join(' · ') || t('kind.prep')),
                h(StatusBadge, { status: item.status })),
              h('div', { className: 'ivw-card-title' }, item.title || item.id),
              h('div', { className: 'ivw-card-sub' }, [item.interviewAt ? countdownText(info) : item.round, formatDate(item.createdAt)].filter(Boolean).join(' · ')),
              h(Progress, { percent: stats.percent }),
              h('div', { className: 'ivw-card-sub' }, t('prep.progress', { done: stats.done, total: stats.total })))
          })))
    }

    function PrepDetail({ item, detailDoc, jds, sessionId, send, refresh, notify, busy, run, openDetail }) {
      const docs = DOC_KEYS.prep.filter(key => item.docs?.[key])
      const [doc, setDoc] = useState(() => {
        if (detailDoc && item.docs?.[detailDoc]) return detailDoc
        for (const key of DOC_KEYS.prep) if (item.docs?.[key]) return key
        return 'outline'
      })
      const [plan, setPlan] = useState(null)
      const [planBusy, runPlan] = useBusy()
      const loadPlan = useCallback(async () => {
        try {
          const result = await call('prep.plan', { id: item.id })
          setPlan(result.plan)
        } catch { /* the plan panel simply stays hidden */ }
      }, [item.id])
      useEffect(() => { void loadPlan() }, [loadPlan, item.updatedAt])
      const info = countdownInfo(item.interviewAt)
      const stats = item.planStats ?? { total: 0, done: 0, percent: 0 }
      const jd = jds.find(entry => entry.id === item.jdId)
      const toggle = entryId => runPlan(async () => {
        try {
          const entry = (plan?.items ?? []).find(one => one.id === entryId)
          await call('prep.toggle', { id: item.id, itemId: entryId, done: !(entry?.done === true) })
          await loadPlan()
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      const toggleStatus = () => run(async () => {
        try {
          await call('prep.update', { id: item.id, status: item.status === 'done' ? 'preparing' : 'done' })
          notify({ tone: 'success', text: t('notice.planUpdated') })
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      })
      const groups = useMemo(() => {
        const items = [...(plan?.items ?? [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.order ?? 0) - (b.order ?? 0))
        const map = []
        for (const entry of items) {
          const key = entry.date || '—'
          let group = map.find(one => one.key === key)
          if (!group) { group = { key, items: [] }; map.push(group) }
          group.items.push(entry)
        }
        return map
      }, [plan])
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-detail-head' },
          h('div', { className: 'ivw-card-top' }, h('div', { className: 'ivw-detail-title' }, item.title || item.id), h(StatusBadge, { status: item.status }), info ? h(Badge, { tone: info.days <= 1 ? ' is-warn' : ' is-busy' }, countdownText(info)) : null),
          h('div', { className: 'ivw-meta' },
            item.company ? h('span', null, item.company) : null,
            item.role ? h('span', null, item.role) : null,
            item.round ? h('span', null, item.round) : null,
            item.interviewAt ? h('span', null, formatDateTime(item.interviewAt)) : h('span', null, t('prep.noDate')),
            item.focus ? h('span', null, item.focus) : null,
            jd ? h('button', { type: 'button', className: 'ivw-link', onClick: () => openDetail(jd.id) }, `${t('prep.linkedJd')}：${jd.title}`) : null)),
        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' }, h('span', null, t('prep.progress', { done: stats.done, total: stats.total })), h('span', { className: 'ivw-spacer' }), h('span', { className: 'ivw-hint' }, `${stats.percent}%`)),
          h(Progress, { percent: stats.percent })),
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/interview-prep ${item.id}`)) } }, docs.length > 0 ? t('action.refreshOutline') : t('action.makeOutline')),
          h(Button, { disabled: busy, onClick: () => { void run(() => send(`/mock-interview ${item.id}`)) } }, t('action.targetMock')),
          h(Button, { disabled: busy, onClick: toggleStatus }, item.status === 'done' ? t('action.toggleOpen') : t('action.toggleDone')),
          h('span', { className: 'ivw-spacer' }),
          h(ConfirmButton, { tone: 'danger', label: t('action.delete'), confirmLabel: t('action.confirmDelete'), disabled: busy, onConfirm: () => { void run(async () => { try { await call('prep.remove', { id: item.id }); notify({ tone: 'success', text: t('notice.deleted') }); openDetail(null); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) } }) } })),
        h('div', { className: 'ivw-section' },
          h('div', { className: 'ivw-card-title' }, t('prep.plan')),
          groups.length === 0 ? h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('prep.planEmpty')))
            : groups.map(group => h('div', { key: group.key, className: 'ivw-plan-group' },
              h('div', { className: 'ivw-plan-date' }, group.key === '—' ? t('prep.plan') : group.key),
              group.items.map(entry => h('div', { key: entry.id, className: 'ivw-plan-item' + (entry.done ? ' is-done' : '') },
                h('input', { type: 'checkbox', checked: entry.done === true, disabled: planBusy, 'aria-label': entry.title, onChange: () => { void toggle(entry.id) } }),
                h('div', { className: 'ivw-plan-main' },
                  h('div', { className: 'ivw-plan-title' }, entry.title),
                  h('div', { className: 'ivw-plan-sub' },
                    h('span', null, entry.type),
                    entry.minutes ? h('span', null, `${entry.minutes} min`) : null,
                    (entry.topics ?? []).map(topic => h('span', { key: topic, className: 'ivw-tag' }, topic)))),
                ))))),
        docs.length > 0 ? h(DocPanel, { id: item.id, docs, doc, setDoc })
          : h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('state.noDoc'))))
    }

    // ---- weaknesses ----
    function WeaknessTab({ data, sessionId, send, refresh, notify, busy, run }) {
      const [status, setStatus] = useState('')
      const [severity, setSeverity] = useState('')
      const [tag, setTag] = useState('')
      const [query, setQuery] = useState('')
      const all = data.items ?? []
      const items = all.filter(item => {
        if (status !== '' && item.status !== status) return false
        if (severity !== '' && item.severity !== severity) return false
        if (tag !== '' && !(item.tags ?? []).includes(tag)) return false
        if (query.trim() !== '' && !`${item.topic} ${item.suggestion} ${(item.tags ?? []).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())) return false
        return true
      })
      const counts = data.counts ?? { open: 0, practicing: 0, mastered: 0 }
      const setWeaknessStatus = (id, next) => run(async () => {
        try { await call('weakness.setStatus', { id, status: next }); await refresh() } catch (e) { notify({ tone: 'error', text: messageOf(e) }) }
      })
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-toolbar' },
          h(Segmented, { value: status, onChange: setStatus, options: [
            { value: '', label: `${t('weakness.all')} ${all.length}` },
            { value: 'open', label: `${t('weakness.open')} ${counts.open}` },
            { value: 'practicing', label: `${t('weakness.practicing')} ${counts.practicing}` },
            { value: 'mastered', label: `${t('weakness.mastered')} ${counts.mastered}` },
          ] }),
          h('select', { className: 'ivw-select ivw-select-inline', value: severity, onChange: e => setSeverity(e.target.value), 'aria-label': t('weakness.allSeverity') },
            h('option', { value: '' }, t('weakness.allSeverity')),
            ['high', 'medium', 'low'].map(v => h('option', { key: v, value: v }, severityLabel(v)))),
          h('select', { className: 'ivw-select ivw-select-inline', value: tag, onChange: e => setTag(e.target.value), 'aria-label': t('weakness.allTags') },
            h('option', { value: '' }, t('weakness.allTags')),
            (data.allTags ?? []).map(v => h('option', { key: v, value: v }, v))),
          h('input', { className: 'ivw-input', style: { width: 150 }, type: 'search', value: query, placeholder: t('tab.weakness'), onChange: e => setQuery(e.target.value) })),
        items.length === 0 ? h(Empty, null, t('weakness.empty'))
          : items.map(item => h('div', { key: item.id, className: 'ivw-card' },
            h('div', { className: 'ivw-card-top' },
              h('div', { className: 'ivw-card-title' }, item.topic),
              h(Badge, { tone: item.severity === 'high' ? ' is-error' : item.severity === 'medium' ? ' is-warn' : '' }, severityLabel(item.severity)),
              h(Badge, { tone: item.status === 'mastered' ? ' is-ok' : item.status === 'practicing' ? ' is-busy' : '' }, t('weakness.' + item.status))),
            (item.tags ?? []).length > 0 ? h('div', { className: 'ivw-tags' }, item.tags.map(value => h('span', { key: value, className: 'ivw-tag' }, value))) : null,
            item.suggestion ? h('div', { className: 'ivw-hint' }, `${t('weakness.suggestion')}：${item.suggestion}`) : null,
            (item.evidence ?? []).length > 0 ? h('div', { className: 'ivw-section', style: { gap: 4 } },
              h('div', { className: 'ivw-hint' }, t('weakness.evidence')),
              item.evidence.map((entry, index) => h('div', { key: index, className: 'ivw-evidence' },
                [entry.company, entry.date].filter(Boolean).join(' · '),
                entry.quote ? h('span', null, entry.quote) : null,
                entry.note ? h('span', null, entry.note) : null))) : null,
            h('div', { className: 'ivw-actions' },
              h(Segmented, { value: item.status, onChange: next => setWeaknessStatus(item.id, next), options: ['open', 'practicing', 'mastered'].map(v => ({ value: v, label: t('weakness.' + v) })) }),
              h('span', { className: 'ivw-hint' }, t('weakness.practice', { count: item.practiceCount ?? 0 })),
              h('span', { className: 'ivw-spacer' }),
              h(Button, { small: true, tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/weakness-drill ${item.id}`)) } }, t('action.drill'))))))
    }

    // ---- question bank (home recommendations → bank detail → mine, on-demand loading) ----
    const QUESTION_PAGE = 20
    const QUESTION_UI = {
      view: {
        mode: 'home', bankId: '', section: '', bankMastery: '', bankQuery: '', expandedId: '', groupOpen: '',
        searchQuery: '', mineQuery: '', mineMastery: '', mineExpandedId: '',
      },
    }
    const ANSWER_CACHE = new Map()
    const answerKey = (bankId, questionId) => `${bankId}:${questionId}`

    function patchAnswerCache(bankId, questionId, patch) {
      const key = answerKey(bankId, questionId)
      const current = ANSWER_CACHE.get(key)
      if (current) ANSWER_CACHE.set(key, { ...current, ...patch })
    }

    async function loadPresetAnswer(bankId, questionId) {
      const key = answerKey(bankId, questionId)
      if (ANSWER_CACHE.has(key)) return ANSWER_CACHE.get(key)
      const data = await call('preset.question', { bankId, questionId })
      ANSWER_CACHE.set(key, data)
      return data
    }

    function QuestionTab({ data, sessionId, send, refresh, notify, busy, run, openTab }) {
      const [view, setView] = useState(() => ({ ...QUESTION_UI.view }))
      const patchView = useCallback(patch => {
        setView(prev => {
          const next = { ...prev, ...patch }
          QUESTION_UI.view = next
          return next
        })
      }, [])
      const goHome = useCallback(() => patchView({ mode: 'home', bankId: '', expandedId: '', bankQuery: '', section: '', bankMastery: '', mineExpandedId: '' }), [patchView])
      const openBank = useCallback((bankId, extra = {}) => patchView({
        mode: 'bank', bankId, section: '', bankMastery: '', bankQuery: '', expandedId: '', ...extra,
      }), [patchView])
      const openMine = useCallback((extra = {}) => patchView({
        mode: 'mine', mineQuery: '', mineMastery: '', mineExpandedId: '', ...extra,
      }), [patchView])
      const openSearch = useCallback(query => patchView({ mode: 'search', searchQuery: query }), [patchView])

      let body
      if (view.mode === 'bank') body = h(BankView, { view, patchView, notify, refresh, send, busy, run, goHome })
      else if (view.mode === 'mine') body = h(MineView, { view, patchView, notify, refresh, send, busy, run, goHome, openBank })
      else if (view.mode === 'search') body = h(SearchView, { view, patchView, openBank, openMine, goHome })
      else body = h(HomeView, { patchView, openBank, openMine, openTab, refresh })
      return h('div', { className: 'ivw-section' }, body)
    }

    function HomeView({ patchView, openBank, openMine, openTab, refresh }) {
      const [data, setData] = useState({ loading: true, error: null, recommend: null, presets: null, mine: null })
      const [searchText, setSearchText] = useState('')
      const [openGroup, setOpenGroup] = useState(QUESTION_UI.view.groupOpen || '')
      const load = useCallback(async () => {
        setData(prev => ({ ...prev, loading: true, error: null }))
        try {
          const [recommend, presets, mine] = await Promise.all([
            call('preset.recommend'), call('preset.list'), call('question.list', { limit: 5, offset: 0 }),
          ])
          setData({ loading: false, error: null, recommend, presets, mine })
        } catch (error) {
          setData({ loading: false, error: messageOf(error), recommend: null, presets: null, mine: null })
        }
      }, [])
      useEffect(() => { void load() }, [load])
      useEffect(() => {
        const text = searchText.trim()
        if (text === '') return undefined
        const timer = setTimeout(() => { patchView({ mode: 'search', searchQuery: text }) }, 400)
        return () => clearTimeout(timer)
      }, [searchText, patchView])
      const submitSearch = () => {
        const text = searchText.trim()
        if (text !== '') patchView({ mode: 'search', searchQuery: text })
      }

      const searchBar = h('div', { className: 'ivw-searchbar' },
        h('input', {
          className: 'ivw-input', type: 'search', value: searchText,
          placeholder: t('question.searchPlaceholder'), 'aria-label': t('question.searchPlaceholder'),
          onChange: event => setSearchText(event.target.value),
          onKeyDown: event => { if (event.key === 'Enter') submitSearch() },
        }),
        h(Button, { small: true, disabled: searchText.trim() === '', onClick: submitSearch }, t('action.search')))

      if (data.loading && data.presets === null) return h('div', { className: 'ivw-section' }, searchBar, h(Empty, null, t('state.loading')))
      if (data.error !== null) {
        return h('div', { className: 'ivw-section' }, searchBar,
          h('div', { className: 'ivw-notice is-error', role: 'alert' },
            h('span', { className: 'ivw-notice-text' }, t('question.loadFailed', { message: data.error })),
            h(Button, { small: true, onClick: () => { void load() } }, t('question.retry'))))
      }

      const recommend = data.recommend
      const presets = data.presets
      const mine = data.mine
      const resume = recommend?.resume ?? null
      const recommendations = recommend?.recommendations ?? []
      const recentBank = presets?.recent ? (presets.banks ?? []).find(bank => bank.id === presets.recent.bankId) ?? null : null

      const resumeCard = resume
        ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' },
            h('div', { className: 'ivw-card-title' }, t('question.resumeTitle')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openTab('resume') }, t('question.changeResume'))),
          h('div', null, resume.title || resume.id),
          h('div', { className: 'ivw-tags' },
            resume.years ? h('span', { className: 'ivw-tag' }, resume.years) : null,
            resume.role ? h('span', { className: 'ivw-tag' }, resume.role) : null,
            (resume.stack ?? []).map(tag => h('span', { key: tag, className: 'ivw-tag' }, tag))))
        : h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' },
            h('div', { className: 'ivw-card-title' }, t('question.noResumeTitle')),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, tone: 'primary', onClick: () => openTab('resume') }, t('question.goResume'))),
          h('div', { className: 'ivw-hint' }, t('question.noResumeDesc')))

      const continueCard = recentBank
        ? h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' },
            h('div', { className: 'ivw-card-title' }, `${t('question.continue')}：${recentBank.title}`),
            h('span', { className: 'ivw-spacer' }),
            h(Button, {
              small: true, tone: 'primary',
              onClick: () => openBank(recentBank.id, { section: presets.recent.section || '', expandedId: presets.recent.questionId || '' }),
            }, t('question.continueBtn'))),
          h('div', { className: 'ivw-hint' }, t('question.continueHint', { question: presets.recent.questionId || '—' })))
        : null

      const recSection = h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-section-head' },
          h('div', { className: 'ivw-section-title' }, t('question.recTitle')),
          h('span', { className: 'ivw-hint' }, resume ? t('question.recSub') : '')),
        recommendations.length === 0
          ? h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, resume ? t('question.recEmpty') : t('question.noResumeRec')))
          : h('div', { className: 'ivw-cards' }, recommendations.map(bank => h(CardButton, {
            key: bank.bankId,
            onClick: () => openBank(bank.bankId),
          },
          h('div', { className: 'ivw-card-top' },
            h('span', { className: 'ivw-eyebrow' }, bank.group),
            h('span', { className: 'ivw-tag' }, t('preset.questionCount', { count: bank.questionCount }))),
          h('div', { className: 'ivw-card-title' }, bank.title),
          (bank.reasons ?? []).length > 0 ? h('div', { className: 'ivw-tags' }, bank.reasons.map((reason, index) => h('span', { key: index, className: 'ivw-tag' }, reason))) : null,
          h('div', { className: 'ivw-card-sub' }, bank.inMine > 0 || bank.practiced > 0
            ? t('question.bankStatsShort', { mine: bank.inMine, practiced: bank.practiced })
            : t('question.bankOpen'))))))

      const mineSection = mine && mine.total > 0
        ? h('div', { className: 'ivw-section' },
          h('div', { className: 'ivw-section-head' },
            h('div', { className: 'ivw-section-title' }, t('question.myTitle')),
            h('span', { className: 'ivw-hint' }, `${mine.total}`),
            h('span', { className: 'ivw-spacer' }),
            h(Button, { small: true, onClick: () => openMine() }, t('question.viewAll'))),
          mine.items.map(item => h('button', {
            key: item.id, type: 'button', className: 'ivw-row',
            onClick: () => openMine({ mineExpandedId: item.id }),
          },
          h('div', { className: 'ivw-row-main' },
            h('div', { className: 'ivw-row-title' }, item.text),
            h('div', { className: 'ivw-row-sub' }, [
              item.preset ? item.preset.bankTitle : t('question.origin' + (item.origin || 'manual').replace(/^./, c => c.toUpperCase())),
              (item.companies ?? []).join(' / '),
            ].filter(Boolean).join(' · '))),
          item.preset ? h(Badge, { tone: ' is-busy' }, t('question.answerLinked')) : null,
          h(Badge, { tone: item.mastery === 'strong' ? ' is-ok' : item.mastery === 'weak' ? ' is-warn' : '' }, t('mastery.' + item.mastery)))))
        : null

      const catalog = h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-section-head' },
          h('div', { className: 'ivw-section-title' }, t('question.catalog')),
          h('span', { className: 'ivw-hint' }, t('question.catalogSub', { banks: (presets.banks ?? []).length, questions: presets.totalQuestions }))),
        h('div', { className: 'ivw-catalog' },
          (presets.groups ?? []).map(group => {
            const banks = (presets.banks ?? []).filter(bank => bank.group === group)
            const isOpen = openGroup === group
            const questions = banks.reduce((sum, bank) => sum + bank.questionCount, 0)
            return h('div', { key: group, className: 'ivw-catalog-group' },
              h('button', {
                type: 'button', className: 'ivw-catalog-row', 'aria-expanded': isOpen,
                onClick: () => {
                  const next = isOpen ? '' : group
                  setOpenGroup(next)
                  QUESTION_UI.view.groupOpen = next
                },
              },
              h('span', { className: 'ivw-catalog-arrow', 'aria-hidden': true }, isOpen ? '▾' : '▸'),
              h('span', { className: 'ivw-catalog-title' }, group),
              h('span', { className: 'ivw-spacer' }),
              h('span', { className: 'ivw-hint' }, `${banks.length} 个题库 · ${questions} 题`)),
              isOpen ? h('div', { className: 'ivw-catalog-banks' }, banks.map(bank => h('button', {
                key: bank.id, type: 'button', className: 'ivw-row',
                onClick: () => openBank(bank.id),
              },
              h('div', { className: 'ivw-row-main' }, h('div', { className: 'ivw-row-title' }, bank.title)),
              bank.inMine > 0 ? h('span', { className: 'ivw-hint' }, t('question.bankMine', { count: bank.inMine })) : null,
              h('span', { className: 'ivw-hint' }, t('question.bankCount', { count: bank.questionCount }))))) : null)
          })))

      return h('div', { className: 'ivw-section' }, searchBar, resumeCard, continueCard, recSection, mineSection, catalog)
    }

    function SearchView({ view, patchView, openBank, openMine, goHome }) {
      const query = view.searchQuery || ''
      const [input, setInput] = useState(query)
      const [state, setState] = useState({ loading: true, error: null, mine: [], mineTotal: 0, preset: [], presetTotal: 0, truncated: false })
      const ticket = useRef(0)
      const search = useCallback(async () => {
        const mine = ++ticket.current
        setState(prev => ({ ...prev, loading: true, error: null }))
        try {
          const [mineResult, presetResult] = await Promise.all([
            call('question.list', { query, limit: 20, offset: 0 }),
            call('preset.search', { query, limit: 20, offset: 0 }),
          ])
          if (mine !== ticket.current) return
          const mineIds = new Set(mineResult.items.map(item => item.id))
          setState({
            loading: false, error: null,
            mine: mineResult.items, mineTotal: mineResult.total,
            preset: presetResult.items.filter(item => !(item.inMine && item.recordId !== null && mineIds.has(item.recordId))),
            presetTotal: presetResult.total,
            truncated: presetResult.truncated, presetOffset: presetResult.items.length,
          })
        } catch (error) {
          if (mine === ticket.current) setState(prev => ({ ...prev, loading: false, error: messageOf(error) }))
        }
      }, [query])
      useEffect(() => { setInput(query); void search() }, [query, search])
      const loadMore = async () => {
        const mine = ++ticket.current
        try {
          const result = await call('preset.search', { query, limit: 20, offset: state.presetOffset ?? 20 })
          if (mine !== ticket.current) return
          setState(prev => {
            const mineIds = new Set(prev.mine.map(item => item.id))
            const fresh = result.items.filter(item => !(item.inMine && item.recordId !== null && mineIds.has(item.recordId)))
            return { ...prev, preset: [...prev.preset, ...fresh], truncated: result.truncated, presetOffset: (prev.presetOffset ?? 0) + result.items.length }
          })
        } catch (error) {
          setState(prev => ({ ...prev, error: messageOf(error) }))
        }
      }
      const submit = () => {
        const text = input.trim()
        if (text !== '' && text !== query) patchView({ mode: 'search', searchQuery: text })
      }
      const bar = h('div', { className: 'ivw-tab-actions' },
        h(Button, { small: true, onClick: goHome }, t('question.bankBack')),
        h('input', {
          className: 'ivw-input', style: { flex: 1, minWidth: 160 }, type: 'search', value: input,
          placeholder: t('question.searchPlaceholder'), 'aria-label': t('question.searchPlaceholder'),
          onChange: event => setInput(event.target.value),
          onKeyDown: event => { if (event.key === 'Enter') submit() },
        }),
        h(Button, { small: true, tone: 'primary', disabled: input.trim() === '', onClick: submit }, t('action.search')))
      if (state.loading && state.mine.length === 0 && state.preset.length === 0) return h('div', { className: 'ivw-section' }, bar, h(Empty, null, t('question.searchLoading')))
      if (state.error !== null && state.mine.length === 0 && state.preset.length === 0) {
        return h('div', { className: 'ivw-section' }, bar,
          h('div', { className: 'ivw-notice is-error', role: 'alert' },
            h('span', { className: 'ivw-notice-text' }, t('question.loadFailed', { message: state.error })),
            h(Button, { small: true, onClick: () => { void search() } }, t('question.retry'))))
      }
      const none = state.mine.length === 0 && state.preset.length === 0
      const mineRows = state.mine.map(item => h('button', {
        key: item.id,
        type: 'button',
        className: 'ivw-row',
        onClick: () => openMine({ mineQuery: query, mineExpandedId: item.id }),
      },
      h('div', { className: 'ivw-row-main' },
        h('div', { className: 'ivw-row-title' }, item.text),
        h('div', { className: 'ivw-row-sub' }, [item.preset ? item.preset.bankTitle : null, item.category].filter(Boolean).join(' · '))),
      item.preset ? h(Badge, { tone: ' is-busy' }, t('question.answerLinked')) : null,
      h(Badge, { tone: item.mastery === 'strong' ? ' is-ok' : item.mastery === 'weak' ? ' is-warn' : '' }, t('mastery.' + item.mastery))))

      const presetRows = state.preset.map(item => h('button', {
        key: `${item.bankId}:${item.questionId}`,
        type: 'button',
        className: 'ivw-row',
        onClick: () => openBank(item.bankId, { bankQuery: item.question, expandedId: item.questionId }),
      },
      h('div', { className: 'ivw-row-main' },
        h('div', { className: 'ivw-row-title' }, item.question),
        h('div', { className: 'ivw-row-sub' }, `${item.bankTitle} · ${item.section}`),
        item.excerpt ? h('div', { className: 'ivw-row-sub', style: { whiteSpace: 'normal' } }, item.excerpt) : null),
      h(Badge, { tone: '' }, t('mastery.' + item.mastery))))

      const mineBlock = state.mine.length > 0
        ? h('div', { className: 'ivw-section' },
          h('div', { className: 'ivw-section-head' },
            h('div', { className: 'ivw-section-title' }, `${t('question.searchMine')} ${state.mineTotal}`),
            h('span', { className: 'ivw-spacer' }),
            state.mineTotal > state.mine.length
              ? h(Button, { small: true, onClick: () => openMine({ mineQuery: query }) }, t('question.searchAllMine'))
              : null),
          mineRows)
        : null

      const presetBlock = state.preset.length > 0
        ? h('div', { className: 'ivw-section' },
          h('div', { className: 'ivw-section-head' },
            h('div', { className: 'ivw-section-title' }, `${t('question.searchPreset')} ${state.presetTotal}`)),
          presetRows)
        : null

      const moreBlock = state.truncated
        ? h('div', { className: 'ivw-actions' }, h(Button, { onClick: () => { void loadMore() } }, t('action.loadMore')))
        : null

      return h('div', { className: 'ivw-section' },
        bar,
        h('div', { className: 'ivw-hint' }, t('question.searchTitle', { query })),
        none ? h('div', { className: 'ivw-card' }, h('div', { className: 'ivw-hint' }, t('question.searchNoResult'))) : null,
        mineBlock,
        presetBlock,
        moreBlock)
    }

    function BankView({ view, patchView, notify, refresh, send, busy, run, goHome }) {
      const { bankId, section, bankMastery, bankQuery, expandedId } = view
      const [list, setList] = useState({
        loading: true, error: null, bank: null, sections: [], items: [], total: 0, allTotal: 0, truncated: false,
        masteryCounts: { weak: 0, ok: 0, strong: 0 }, inMineCount: 0, practicedCount: 0, realCount: 0,
      })
      const [queryInput, setQueryInput] = useState(bankQuery || '')
      const [answer, setAnswer] = useState({ id: null, loading: false, error: null, data: null })
      const [localBusy, setLocalBusy] = useState('')
      const ticket = useRef(0)
      const answerTicket = useRef(0)

      useEffect(() => { setQueryInput(bankQuery || '') }, [bankQuery])

      useEffect(() => {
        const value = queryInput.trim()
        if (value === (bankQuery || '')) return undefined
        const timer = setTimeout(() => { patchView({ bankQuery: value, expandedId: '' }) }, 250)
        return () => clearTimeout(timer)
      }, [queryInput, bankQuery, patchView])

      const fetchPage = useCallback(async (offset, append) => {
        const mine = ++ticket.current
        setList(prev => ({ ...prev, loading: true, error: null }))
        try {
          const result = await call('preset.questions', { bankId, section, mastery: bankMastery, query: bankQuery, offset, limit: QUESTION_PAGE })
          if (mine !== ticket.current) return
          setList(prev => ({
            loading: false, error: null, bank: result.bank, sections: result.sections,
            items: append ? [...prev.items, ...result.items] : result.items,
            total: result.total, allTotal: result.allTotal, truncated: result.truncated,
            masteryCounts: result.masteryCounts, inMineCount: result.inMineCount,
            practicedCount: result.practicedCount, realCount: result.realCount,
          }))
        } catch (error) {
          if (mine === ticket.current) setList(prev => ({ ...prev, loading: false, error: messageOf(error) }))
        }
      }, [bankId, section, bankMastery, bankQuery])

      useEffect(() => {
        setList(prev => ({ ...prev, items: [], loading: true, error: null }))
        void fetchPage(0, false)
      }, [fetchPage])

      useEffect(() => {
        const mine = ++answerTicket.current
        if (!expandedId) { setAnswer({ id: null, loading: false, error: null, data: null }); return undefined }
        const cached = ANSWER_CACHE.get(answerKey(bankId, expandedId))
        if (cached) {
          setAnswer({ id: expandedId, loading: false, error: null, data: cached })
        } else {
          setAnswer({ id: expandedId, loading: true, error: null, data: null })
          loadPresetAnswer(bankId, expandedId).then(
            data => { if (mine === answerTicket.current) setAnswer({ id: expandedId, loading: false, error: null, data }) },
            error => { if (mine === answerTicket.current) setAnswer({ id: expandedId, loading: false, error: messageOf(error), data: null }) },
          )
        }
        const item = list.items.find(entry => entry.id === expandedId)
        call('preset.visit', { bankId, section: item?.section ?? section ?? '', questionId: expandedId }).catch(() => {})
        return undefined
      }, [expandedId, bankId, section])

      const applyItemPatch = (id, patch) => {
        setList(prev => {
          const before = prev.items.find(item => item.id === id)
          const items = prev.items.map(item => (item.id === id ? { ...item, ...patch } : item))
          const counts = { ...prev.masteryCounts }
          if (before && patch.mastery && patch.mastery !== before.mastery) {
            counts[before.mastery] = Math.max(0, (counts[before.mastery] ?? 0) - 1)
            counts[patch.mastery] = (counts[patch.mastery] ?? 0) + 1
          }
          const mineDelta = before && patch.inMine !== undefined ? (patch.inMine ? 1 : 0) - (before.inMine ? 1 : 0) : 0
          return { ...prev, items, masteryCounts: counts, inMineCount: Math.max(0, prev.inMineCount + mineDelta) }
        })
      }
      const patchAnswerState = patch => {
        setAnswer(prev => (prev.data ? { ...prev, data: { ...prev.data, ...patch } } : prev))
        patchAnswerCache(bankId, expandedId, patch)
      }

      const mark = async (item, mastery) => {
        if (localBusy !== '') return
        setLocalBusy(item.id)
        try {
          const result = await call('preset.mark', { bankId, questionId: item.id, mastery })
          applyItemPatch(item.id, { mastery: result.record.mastery, inMine: true, recordId: result.record.id })
          patchAnswerState({ mastery: result.record.mastery, inMine: true, recordId: result.record.id })
          notify({ tone: 'success', text: t('question.markedNotice', { mastery: t('mastery.' + mastery) }) })
          await refresh()
          if (bankMastery !== '' && mastery !== bankMastery) {
            patchView({ expandedId: '' })
            notify({ tone: 'info', text: t('question.leftFilter', { mastery: t('mastery.' + mastery) }) })
            void fetchPage(0, false)
          }
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const supplement = async item => {
        if (localBusy !== '') return
        setLocalBusy(item.id)
        try {
          const result = await call('preset.supplement', { bankId, questionId: item.id })
          applyItemPatch(item.id, { inMine: true, recordId: result.record.id, mastery: result.record.mastery })
          patchAnswerState({ inMine: true, recordId: result.record.id, mastery: result.record.mastery })
          notify({ tone: 'success', text: t('question.supplementedNotice') })
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const removeFromMine = async item => {
        if (localBusy !== '' || !item.recordId) return
        setLocalBusy(item.id)
        try {
          const result = await call('preset.unlink', { questionId: item.recordId })
          applyItemPatch(item.id, { inMine: false, recordId: null })
          patchAnswerState({ inMine: false, recordId: null })
          notify({ tone: 'success', text: t(result.removed ? 'question.removedNotice' : 'question.unlinkedNotice') })
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const drill = async item => {
        if (localBusy !== '') return
        setLocalBusy(item.id)
        try {
          if (!item.inMine) {
            const result = await call('preset.supplement', { bankId, questionId: item.id })
            applyItemPatch(item.id, { inMine: true, recordId: result.record.id, mastery: result.record.mastery })
            patchAnswerState({ inMine: true, recordId: result.record.id, mastery: result.record.mastery })
            await refresh()
          }
          await run(() => send(`/weakness-drill ${item.question.slice(0, 80)}`))
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const back = () => {
        patchView({ mode: 'home', bankId: '', section: '', bankMastery: '', bankQuery: '', expandedId: '' })
      }

      if (list.bank === null && list.loading) return h('div', { className: 'ivw-section' }, h(Empty, null, t('state.loading')))
      if (list.bank === null && list.error !== null) {
        return h('div', { className: 'ivw-section' },
          h('div', { className: 'ivw-tab-actions' }, h(Button, { small: true, onClick: back }, t('question.bankBack'))),
          h('div', { className: 'ivw-notice is-error', role: 'alert' },
            h('span', { className: 'ivw-notice-text' }, t('question.loadFailed', { message: list.error })),
            h(Button, { small: true, onClick: () => { void fetchPage(0, false) } }, t('question.retry'))))
      }
      const bank = list.bank
      const counts = list.masteryCounts ?? { weak: 0, ok: 0, strong: 0 }
      const hasFilter = section !== '' || bankMastery !== '' || bankQuery !== ''
      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { small: true, onClick: back }, t('question.bankBack')),
          h('span', { className: 'ivw-spacer' }),
          h('span', { className: 'ivw-hint' }, bank.group)),
        h('div', { className: 'ivw-card' },
          h('div', { className: 'ivw-card-top' },
            h('div', { className: 'ivw-card-title' }, bank.title),
            h('span', { className: 'ivw-spacer' }),
            h('span', { className: 'ivw-tag' }, t('preset.questionCount', { count: bank.questionCount }))),
          h('div', { className: 'ivw-hint' }, t('question.bankProgress', {
            mine: list.inMineCount, practiced: list.practicedCount, real: list.realCount, total: list.allTotal,
          })),
          h(Progress, { percent: list.allTotal > 0 ? Math.round((list.practicedCount / list.allTotal) * 100) : 0 })),
        h('div', { className: 'ivw-toolbar' },
          h(Segmented, {
            value: bankMastery,
            onChange: value => patchView({ bankMastery: value, expandedId: '' }),
            options: [
              { value: '', label: t('question.allMastery') },
              { value: 'weak', label: `${t('mastery.weak')} ${counts.weak ?? 0}` },
              { value: 'ok', label: `${t('mastery.ok')} ${counts.ok ?? 0}` },
              { value: 'strong', label: `${t('mastery.strong')} ${counts.strong ?? 0}` },
            ],
          }),
          h('input', {
            className: 'ivw-input', style: { width: 170 }, type: 'search', value: queryInput,
            placeholder: t('question.bankSearch'), 'aria-label': t('question.bankSearch'),
            onChange: event => setQueryInput(event.target.value),
          })),
        h('div', { className: 'ivw-chips' },
          h('button', {
            type: 'button', className: 'ivw-chip' + (section === '' ? ' is-active' : ''),
            onClick: () => patchView({ section: '', expandedId: '' }),
          }, `${t('question.bankAll')} ${list.allTotal}`),
          (list.sections ?? []).map(sec => h('button', {
            key: sec.id, type: 'button', className: 'ivw-chip' + (section === sec.id ? ' is-active' : ''),
            onClick: () => patchView({ section: section === sec.id ? '' : sec.id, expandedId: '' }),
          }, `${sec.title} ${sec.count}`))),
        list.error !== null ? h('div', { className: 'ivw-notice is-error', role: 'alert' },
          h('span', { className: 'ivw-notice-text' }, t('question.loadFailed', { message: list.error })),
          h(Button, { small: true, onClick: () => { void fetchPage(0, false) } }, t('question.retry'))) : null,
        list.items.length === 0
          ? h('div', { className: 'ivw-card' },
            h('div', { className: 'ivw-hint' }, list.loading ? t('state.loading') : t('question.bankEmpty')),
            hasFilter ? h(Button, { small: true, style: { alignSelf: 'flex-start' }, onClick: () => { setQueryInput(''); patchView({ section: '', bankMastery: '', bankQuery: '', expandedId: '' }) } }, t('question.clearFilter')) : null)
          : list.items.map(item => {
            const isOpen = expandedId === item.id
            const answerData = answer.id === item.id ? answer.data : null
            return h('div', { key: item.id, className: 'ivw-card' + (isOpen ? ' is-open' : '') },
              h('button', {
                type: 'button', className: 'ivw-qrow', 'aria-expanded': isOpen,
                onClick: () => patchView({ expandedId: isOpen ? '' : item.id }),
              },
              h('span', { className: 'ivw-qnum' }, `#${item.number}`),
              h('span', { className: 'ivw-qtext' }, item.question),
              item.inMine ? h('span', { className: 'ivw-tag' }, t('question.supplementedShort')) : null,
              item.hasRealEvidence ? h('span', { className: 'ivw-tag' }, t('question.askedShort', { count: item.askedCount })) : null,
              h(Badge, { tone: item.mastery === 'strong' ? ' is-ok' : item.mastery === 'weak' ? ' is-warn' : '' }, t('mastery.' + item.mastery)),
              h('span', { className: 'ivw-toggle', 'aria-hidden': true }, isOpen ? '▾' : '▸')),
              isOpen ? h('div', { className: 'ivw-answer' },
                answer.id === item.id && answer.loading ? h('div', { className: 'ivw-hint' }, t('question.answerLoading'))
                  : answer.id === item.id && answer.error ? h('div', { className: 'ivw-notice is-error', role: 'alert' },
                    h('span', { className: 'ivw-notice-text' }, t('question.answerFailed', { message: answer.error })),
                    h(Button, { small: true, onClick: () => { ANSWER_CACHE.delete(answerKey(bankId, item.id)); patchView({ expandedId: '' }); setTimeout(() => patchView({ expandedId: item.id }), 0) } }, t('question.retry')))
                    : answerData ? h('div', { className: 'ivw-section', style: { gap: 8 } },
                      h('div', { className: 'ivw-hint' }, t('question.referenceFrom', { bank: bank.title })),
                      h(Markdown, { text: answerData.answer ?? '' }),
                      answerData.outline ? h('div', null,
                        h('div', { className: 'ivw-hint' }, t('question.myOutline')),
                        h('div', { className: 'ivw-quote' }, answerData.outline)) : null,
                      h('div', { className: 'ivw-actions' },
                        h(Segmented, {
                          value: item.mastery,
                          onChange: next => { void mark(item, next) },
                          options: ['weak', 'ok', 'strong'].map(value => ({ value, label: t('mastery.' + value) })),
                        }),
                        h('span', { className: 'ivw-spacer' }),
                        item.inMine ? h('span', { className: 'ivw-hint' }, t('question.supplemented')) : h(Button, { small: true, disabled: localBusy === item.id, onClick: () => { void supplement(item) } }, t('question.supplement')),
                        item.inMine ? h(Button, { small: true, disabled: localBusy === item.id, onClick: () => { void removeFromMine(item) } }, t('question.removeMine')) : null,
                        h(Button, { small: true, tone: 'primary', disabled: localBusy === item.id, onClick: () => { void drill(item) } }, localBusy === item.id ? t('preset.working') : t('question.drill'))))
                    : h('div', { className: 'ivw-hint' }, t('question.answerLoading'))) : null)
          }),
        list.truncated ? h('div', { className: 'ivw-actions' },
          h(Button, { disabled: list.loading, onClick: () => { void fetchPage(list.items.length, true) } }, list.loading ? t('state.loading') : t('action.loadMore')),
          h('span', { className: 'ivw-hint' }, `${list.items.length} / ${list.total}`)) : null)
    }

    function MineView({ view, patchView, notify, refresh, send, busy, run, goHome, openBank }) {
      const [input, setInput] = useState(view.mineQuery || '')
      const [list, setList] = useState({ loading: true, error: null, items: [], total: 0, truncated: false })
      const [expanded, setExpanded] = useState(view.mineExpandedId || '')
      const [answers, setAnswers] = useState({})
      const [similar, setSimilar] = useState({})
      const [localBusy, setLocalBusy] = useState('')
      const ticket = useRef(0)

      useEffect(() => {
        const value = input.trim()
        if (value === (view.mineQuery || '')) return undefined
        const timer = setTimeout(() => { patchView({ mineQuery: value, mineExpandedId: '' }); setExpanded('') }, 250)
        return () => clearTimeout(timer)
      }, [input, view.mineQuery, patchView])

      const fetchPage = useCallback(async (offset, append) => {
        const mine = ++ticket.current
        setList(prev => ({ ...prev, loading: true, error: null }))
        try {
          const result = await call('question.list', { mastery: view.mineMastery, query: view.mineQuery, offset, limit: QUESTION_PAGE })
          if (mine !== ticket.current) return
          setList(prev => ({
            loading: false, error: null,
            items: append ? [...prev.items, ...result.items] : result.items,
            total: result.total, truncated: result.truncated,
          }))
        } catch (error) {
          if (mine === ticket.current) setList(prev => ({ ...prev, loading: false, error: messageOf(error) }))
        }
      }, [view.mineMastery, view.mineQuery])

      useEffect(() => {
        setList(prev => ({ ...prev, items: [], loading: true, error: null }))
        void fetchPage(0, false)
      }, [fetchPage])

      const patchItem = (id, patch) => setList(prev => ({ ...prev, items: prev.items.map(item => (item.id === id ? { ...item, ...patch } : item)) }))

      const setMastery = async (item, mastery) => {
        setLocalBusy(item.id)
        try {
          await call('question.setMastery', { id: item.id, mastery })
          patchItem(item.id, { mastery })
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const toggleReference = async item => {
        const state = answers[item.id]
        if (state && !state.error) {
          setAnswers(prev => ({ ...prev, [item.id]: undefined }))
          return
        }
        if (!item.preset) return
        setAnswers(prev => ({ ...prev, [item.id]: { loading: true } }))
        try {
          const data = await loadPresetAnswer(item.preset.bankId, item.preset.questionId)
          setAnswers(prev => ({ ...prev, [item.id]: { data } }))
        } catch (error) {
          setAnswers(prev => ({ ...prev, [item.id]: { error: messageOf(error) } }))
        }
      }

      const findSimilar = async item => {
        setSimilar(prev => ({ ...prev, [item.id]: { loading: true } }))
        try {
          const result = await call('preset.match', { questionId: item.id })
          setSimilar(prev => ({ ...prev, [item.id]: { suggestions: result.suggestions ?? [] } }))
        } catch (error) {
          setSimilar(prev => ({ ...prev, [item.id]: { error: messageOf(error) } }))
        }
      }

      const merge = async (item, suggestion) => {
        setLocalBusy(item.id)
        try {
          await call('preset.link', { questionId: item.id, bankId: suggestion.bankId, presetQuestionId: suggestion.questionId })
          setSimilar(prev => ({ ...prev, [item.id]: undefined }))
          notify({ tone: 'success', text: t('question.mergedNotice', { title: suggestion.bankTitle }) })
          await fetchPage(0, false)
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const ignore = async (item, suggestion) => {
        try {
          await call('preset.ignore', { questionId: item.id, bankId: suggestion.bankId, presetQuestionId: suggestion.questionId })
          setSimilar(prev => {
            const current = prev[item.id]?.suggestions ?? []
            return { ...prev, [item.id]: { suggestions: current.filter(entry => !(entry.bankId === suggestion.bankId && entry.questionId === suggestion.questionId)) } }
          })
          notify({ tone: 'info', text: t('question.ignoredNotice') })
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) }
      }

      const unlink = async item => {
        setLocalBusy(item.id)
        try {
          const result = await call('preset.unlink', { questionId: item.id })
          notify({ tone: 'success', text: t(result.removed ? 'question.removedNotice' : 'question.unlinkedNotice') })
          await fetchPage(0, false)
          await refresh()
        } catch (error) { notify({ tone: 'error', text: messageOf(error) }) } finally { setLocalBusy('') }
      }

      const back = () => {
        setInput('')
        patchView({ mode: 'home', mineQuery: '', mineMastery: '', mineExpandedId: '' })
      }

      return h('div', { className: 'ivw-section' },
        h('div', { className: 'ivw-tab-actions' },
          h(Button, { small: true, onClick: back }, t('question.bankBack')),
          h('span', { className: 'ivw-spacer' }),
          h('span', { className: 'ivw-hint' }, `${list.total}`)),
        h('div', { className: 'ivw-toolbar' },
          h(Segmented, {
            value: view.mineMastery,
            onChange: value => { patchView({ mineMastery: value, mineExpandedId: '' }); setExpanded('') },
            options: [
              { value: '', label: t('question.allMastery') },
              { value: 'weak', label: t('mastery.weak') },
              { value: 'ok', label: t('mastery.ok') },
              { value: 'strong', label: t('mastery.strong') },
            ],
          }),
          h('input', {
            className: 'ivw-input', style: { width: 170 }, type: 'search', value: input,
            placeholder: t('question.mineSearch'), 'aria-label': t('question.mineSearch'),
            onChange: event => setInput(event.target.value),
          })),
        list.error !== null ? h('div', { className: 'ivw-notice is-error', role: 'alert' },
          h('span', { className: 'ivw-notice-text' }, t('question.loadFailed', { message: list.error })),
          h(Button, { small: true, onClick: () => { void fetchPage(0, false) } }, t('question.retry'))) : null,
        list.items.length === 0
          ? h('div', { className: 'ivw-card' },
            h('div', { className: 'ivw-hint' }, list.loading ? t('state.loading') : t('question.myEmpty')),
            list.loading ? null : h(Button, { small: true, style: { alignSelf: 'flex-start' }, onClick: back }, t('question.browsePresets')))
          : list.items.map(item => {
            const isOpen = expanded === item.id
            const answerState = answers[item.id]
            const similarState = similar[item.id]
            return h('div', { key: item.id, className: 'ivw-card' + (isOpen ? ' is-open' : '') },
              h('button', {
                type: 'button', className: 'ivw-qrow', 'aria-expanded': isOpen,
                onClick: () => { const next = isOpen ? '' : item.id; setExpanded(next); patchView({ mineExpandedId: next }) },
              },
              h('span', { className: 'ivw-qtext' }, item.text),
              (item.askedCount ?? 0) > 0 ? h('span', { className: 'ivw-tag' }, t('question.askedShort', { count: item.askedCount })) : null,
              item.preset ? h('span', { className: 'ivw-tag' }, t('question.answerLinked')) : null,
              h(Badge, { tone: item.mastery === 'strong' ? ' is-ok' : item.mastery === 'weak' ? ' is-warn' : '' }, t('mastery.' + item.mastery)),
              h('span', { className: 'ivw-toggle', 'aria-hidden': true }, isOpen ? '▾' : '▸')),
              isOpen ? h('div', { className: 'ivw-answer' },
                h('div', { className: 'ivw-tags' },
                  h('span', { className: 'ivw-tag' }, t('question.origin' + (item.origin || 'manual').replace(/^./, c => c.toUpperCase()))),
                  (item.companies ?? []).map(company => h('span', { key: company, className: 'ivw-tag' }, company)),
                  item.preset ? h('span', { className: 'ivw-tag' }, `${item.preset.bankTitle} · ${item.preset.questionId}`) : null),
                (item.sourceRefs ?? []).length > 0 ? h('div', { className: 'ivw-evidence' },
                  item.sourceRefs.slice(0, 4).map((ref, index) => h('div', { key: index },
                    `[${ref.company || ref.interviewId}] ${ref.quote || ''}`))) : null,
                item.outline ? h('div', null,
                  h('div', { className: 'ivw-hint' }, t('question.myOutline')),
                  h('div', { className: 'ivw-quote', style: { whiteSpace: 'normal' } }, h(Markdown, { text: item.outline }))) : null,
                item.preset ? h('div', { className: 'ivw-section', style: { gap: 6 } },
                  h('div', { className: 'ivw-tab-actions' },
                    h(Button, { small: true, onClick: () => { void toggleReference(item) } }, answerState?.data ? t('question.hideReference') : t('question.showAnswer')),
                    h(Button, { small: true, onClick: () => openBank(item.preset.bankId) }, t('question.openBank', { title: item.preset.bankTitle }))),
                  answerState?.loading ? h('div', { className: 'ivw-hint' }, t('question.answerLoading')) : null,
                  answerState?.error ? h('div', { className: 'ivw-hint' }, t('question.answerFailed', { message: answerState.error })) : null,
                  answerState?.data ? h('div', { className: 'ivw-doc' }, h(Markdown, { text: answerState.data.answer ?? '' })) : null) : h('div', { className: 'ivw-section', style: { gap: 6 } },
                  h('div', { className: 'ivw-actions' },
                    h(Button, { small: true, disabled: similarState?.loading === true, onClick: () => { void findSimilar(item) } },
                      similarState?.loading ? t('question.matchLoading') : t('question.findSimilar'))),
                  similarState?.error ? h('div', { className: 'ivw-hint' }, similarState.error) : null,
                  similarState?.suggestions !== undefined
                    ? (similarState.suggestions.length === 0
                      ? h('div', { className: 'ivw-hint' }, t('question.matchNone'))
                      : h('div', { className: 'ivw-section', style: { gap: 6 } },
                        h('div', { className: 'ivw-hint' }, t('question.matchSuggest')),
                        similarState.suggestions.map(suggestion => h('div', { key: `${suggestion.bankId}:${suggestion.questionId}`, className: 'ivw-card', style: { padding: 8 } },
                          h('div', { className: 'ivw-card-title', style: { whiteSpace: 'normal', fontSize: 13 } }, suggestion.question),
                          h('div', { className: 'ivw-hint' }, `${suggestion.bankTitle} · ${suggestion.section}`),
                          h('div', { className: 'ivw-actions' },
                            h(Button, { small: true, tone: 'primary', disabled: localBusy === item.id, onClick: () => { void merge(item, suggestion) } }, t('question.merge')),
                            h(Button, { small: true, disabled: localBusy === item.id, onClick: () => { void ignore(item, suggestion) } }, t('question.ignore'))))))) : null),
                h('div', { className: 'ivw-actions' },
                  h(Segmented, {
                    value: item.mastery,
                    onChange: next => { void setMastery(item, next) },
                    options: ['weak', 'ok', 'strong'].map(value => ({ value, label: t('mastery.' + value) })),
                  }),
                  h('span', { className: 'ivw-spacer' }),
                  item.preset ? h(Button, { small: true, disabled: localBusy === item.id, onClick: () => { void unlink(item) } }, item.origin === 'preset' ? t('question.removeMine') : t('question.unlink')) : null,
                  h(Button, { small: true, tone: 'primary', disabled: busy, onClick: () => { void run(() => send(`/weakness-drill ${item.text.slice(0, 80)}`)) } }, t('question.drill')))) : null)
          }),
        list.truncated ? h('div', { className: 'ivw-actions' },
          h(Button, { disabled: list.loading, onClick: () => { void fetchPage(list.items.length, true) } }, list.loading ? t('state.loading') : t('action.loadMore')),
          h('span', { className: 'ivw-hint' }, `${list.items.length} / ${list.total}`)) : null)
    }

    // ---- workbench page (main panel) ----
    const DETAIL_COMPONENTS = { resume: ResumeDetail, jd: JdDetail, interview: InterviewDetail, mock: MockDetail, prep: PrepDetail }

    function Panel() {
      const tab = useStore(s => s.tab)
      useStore(s => s.localeRev)
      const boundSessionId = useStore(s => s.boundSessionId)
      const boundAt = useStore(s => s.boundAt)
      const bindingLoaded = useStore(s => s.bindingLoaded)
      const autoNotice = useStore(s => s.autoNotice)
      const [overview, setOverview] = useState(null)
      const [items, setItems] = useState([])
      const [weaknesses, setWeaknesses] = useState({ items: [], allTags: [], counts: {} })
      const [questions, setQuestions] = useState({ items: [], allCategories: [] })
      const [jobs, setJobs] = useState([])
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const [detailId, setDetailId] = useState(null)
      const [detailDoc, setDetailDoc] = useState(null)
      const [busy, run] = useBusy()
      const noticeTimer = useRef(null)

      const notify = useCallback(entry => {
        setNotice(entry)
        if (noticeTimer.current) clearTimeout(noticeTimer.current)
        noticeTimer.current = setTimeout(() => setNotice(null), 6000)
      }, [])

      const refresh = useCallback(async () => {
        try {
          const [ov, listed, wk, qs, jobList] = await Promise.all([
            call('overview'), call('items.list', {}), call('weakness.list', {}), call('question.list', { limit: 1 }), call('transcribe.list'),
          ])
          setOverview(ov)
          setItems(listed.items ?? [])
          setWeaknesses(wk)
          setQuestions(qs)
          setJobs(jobList ?? [])
          setError(null)
        } catch (err) {
          setError(messageOf(err))
        }
      }, [])

      useEffect(() => {
        void loadBinding()
        void refresh()
      }, [refresh])

      useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current) }, [])

      useEffect(() => {
        if (!autoNotice) return
        notify({ tone: autoNotice.tone, text: autoNotice.text })
        store.set({ autoNotice: null })
      }, [autoNotice, notify])

      const hasActive = jobs.some(job => job.active)
      useEffect(() => {
        if (!hasActive) return undefined
        const timer = setInterval(() => { void refresh() }, 1500)
        return () => clearInterval(timer)
      }, [hasActive, refresh])

      const send = useCallback(async line => {
        try {
          const result = await sendToWorkSession(line)
          notify({ tone: 'success', text: result.text || t('notice.sent') })
          return result.text
        } catch (error) {
          notify({ tone: 'error', text: messageOf(error) })
          return null
        }
      }, [notify])

      const rebind = useCallback(() => run(async () => {
        try {
          await clearBinding()
          notify({ tone: 'info', text: t('notice.sessionRebind') })
          await ensureWorkSession()
        } catch (error) {
          notify({ tone: 'error', text: messageOf(error) })
        }
      }), [notify, run])

      const openBound = () => {
        if (boundSessionId === '') return
        openSessionView(boundSessionId)
      }

      const openTab = name => { setDetailId(null); setDetailDoc(null); store.set({ tab: name }) }
      const openDetail = (id, doc) => { setDetailId(id); setDetailDoc(doc ?? null) }

      const byKind = kind => items.filter(item => item.kind === kind)
      const resumes = byKind('resume')
      const jds = byKind('jd')
      const interviews = byKind('interview')
      const mocks = byKind('mock')
      const preps = byKind('prep')
      const counts = {
        resume: resumes.length, jd: jds.length, interview: interviews.length,
        mock: mocks.filter(item => item.status === 'completed').length,
        prep: preps.length,
        weakness: weaknesses.items.length,
        question: questions.total ?? (questions.items ?? []).length,
      }
      const detail = detailId === null ? null : items.find(item => item.id === detailId) ?? null

      const pageTop = h('div', { className: 'ivw-page-top' },
        detail !== null ? h(Button, { small: true, onClick: () => { setDetailId(null); setDetailDoc(null) } }, t('action.back')) : null,
        h(Icon, null),
        h('div', { className: 'ivw-title' }, detail !== null ? (detail.title || detail.id) : t('panel.title')),
        h('span', { className: 'ivw-spacer' }),
        h(Button, { small: true, onClick: () => { void refresh() } }, t('panel.refresh')))

      const sessionBar = h('div', { className: 'ivw-sessionbar' },
        boundSessionId !== ''
          ? [
            h('span', { key: 'prefix' }, t('session.prefix')),
            h('span', { key: 'id', className: 'ivw-session-id', title: boundSessionId }, boundSessionId),
            h(Button, { key: 'open', small: true, onClick: openBound }, t('session.open')),
            h(Button, { key: 'rebind', small: true, disabled: busy, onClick: rebind }, t('session.rebind')),
            boundAt ? h('span', { key: 'at' }, t('session.boundAt', { date: formatDateTime(boundAt) })) : null,
          ]
          : h('span', null, bindingLoaded ? t('session.unbound') : t('state.loading')))

      const notices = [
        error ? h('div', { key: 'error', className: 'ivw-notice is-error', role: 'alert' }, h('span', { className: 'ivw-notice-text' }, error)) : null,
        notice ? h('div', { key: 'notice', className: 'ivw-notice is-' + (notice.tone || 'info'), role: notice.tone === 'error' ? 'alert' : 'status' }, h('span', { className: 'ivw-notice-text' }, notice.text)) : null,
      ]

      if (detail !== null) {
        const Detail = DETAIL_COMPONENTS[detail.kind]
        return h('div', { className: 'ivw-page', role: 'region', 'aria-label': t('panel.title') },
          h('div', { className: 'ivw-page-head' }, pageTop, sessionBar, notices),
          h('div', { className: 'ivw-page-body' },
            h('div', { className: 'ivw-section' },
              h(Detail, {
                key: detail.id + ':' + (detailDoc ?? ''), item: detail, detailDoc, sessionId: boundSessionId, send, refresh, notify, busy, run, openDetail, jds, preps, resumes,
              }))))
      }

      let content
      if (tab === 'resume') content = h(ResumeTab, { items: resumes, sessionId: boundSessionId, send, refresh, notify, openDetail, busy, run })
      else if (tab === 'jd') content = h(JdTab, { items: jds, sessionId: boundSessionId, send, refresh, notify, openDetail, busy, run })
      else if (tab === 'interview') content = h(InterviewTab, { items: interviews, jobs, sessionId: boundSessionId, send, refresh, notify, openDetail, busy, run })
      else if (tab === 'mock') content = h(MockTab, { items: mocks, resumes, jds, sessionId: boundSessionId, send, refresh, notify, openDetail, busy, run })
      else if (tab === 'prep') content = h(PrepTab, { items: preps, jds, sessionId: boundSessionId, send, refresh, notify, openDetail, busy, run })
      else if (tab === 'weakness') content = h(WeaknessTab, { data: weaknesses, sessionId: boundSessionId, send, refresh, notify, busy, run })
      else if (tab === 'question') content = h(QuestionTab, { data: questions, sessionId: boundSessionId, send, refresh, notify, busy, run, openTab })
      else content = h(OverviewTab, { overview, openTab, openDetail, send, sessionId: boundSessionId, refresh })

      return h('div', { className: 'ivw-page', role: 'region', 'aria-label': t('panel.title') },
        h('div', { className: 'ivw-page-head' },
          pageTop,
          sessionBar,
          h(TabBar, { tab, counts, onSelect: openTab }),
          notices),
        h('div', { className: 'ivw-page-body' }, content))
    }

    /** Global background watcher: finishes auto-organizing audio interviews even when the workbench page is closed. */
    function AutoOrganizer() {
      useEffect(() => {
        let stopped = false
        let running = false
        const tick = async () => {
          if (running || AUTO_QUEUE.size === 0) return
          running = true
          try {
            const jobs = await call('transcribe.list')
            for (const job of jobs) {
              if (stopped || !AUTO_QUEUE.has(job.itemId)) continue
              if (job.phase === 'done') {
                AUTO_QUEUE.delete(job.itemId)
                try {
                  const result = await sendToWorkSession(`/interview-organize ${job.itemId}`, { open: false })
                  store.set({ autoNotice: { id: Date.now(), tone: 'success', text: result.text || t('notice.autoOrganize') } })
                } catch (error) {
                  store.set({ autoNotice: { id: Date.now(), tone: 'error', text: t('notice.autoOrganizeFailed', { message: messageOf(error) }) } })
                }
              } else if (job.phase === 'failed' || job.phase === 'cancelled') {
                AUTO_QUEUE.delete(job.itemId)
              }
            }
          } catch {
            // Host not ready yet; try again on the next tick.
          } finally {
            running = false
          }
        }
        const timer = setInterval(() => { void tick() }, 2000)
        void tick()
        return () => { stopped = true; clearInterval(timer) }
      }, [])
      return null
    }

    function WorkbenchIcon({ size = 16 }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
      h('path', { d: 'M7 9h10M7 13h6M7 17h4' }))
    }

    /** Hidden bridge: captures the session id of whichever conversation view is mounted (used when creating the bound session). */
    function SessionBridge({ sessionId }) {
      useEffect(() => {
        if (!sessionId) return undefined
        store.set({ sessionId })
        return () => {
          if (store.get().sessionId === sessionId) store.set({ sessionId: null })
        }
      }, [sessionId])
      return h('span', { style: { display: 'none' }, 'aria-hidden': true })
    }

    return {
      inject: ['slots', 'remote', 'remote.commands', 'locale'],
      apply(ctx) {
        clientCtx = ctx
        translate = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'interview-workbench: dictionaries')
        ctx.effect(() => ctx.locale.subscribe(() => {
          translate = ctx.locale.bind(NS)
          store.set({ localeRev: store.get().localeRev + 1 })
        }), 'interview-workbench: locale')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.textContent = CSS
          document.head.append(tag)
          return () => { tag.remove() }
        }, 'interview-workbench: styles')

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'interview-workbench',
          order: 20,
          label: () => t('entry.label'),
          locale: NS,
        }, (owner = {}) => h(WorkbenchIcon, { size: owner.size ?? 16, active: owner.active === true })))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'interview-workbench',
          locale: NS,
        }, Panel))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'interview-workbench-auto',
          order: 20,
        }, AutoOrganizer))
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'interview-workbench-session-bridge',
          order: 100,
        }, SessionBridge))
      },
    }
  },
})
