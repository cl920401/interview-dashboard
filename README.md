# 面试演练室（Interview Studio）

DeepSeek Harness（dsh）插件：在本机维护一个面试演练室，把「导入资料 → 分析 → 备战 → 模拟 → 复盘沉淀」串成一条闭环。

> 包名：`dsh-interview-studio`；内部 RPC 通道和助手技能名仍为 `interview-workbench`，仅作为兼容标识，不影响界面显示。

## 兼容性

- **DeepSeek Harness（dsh）**：`>=0.3.0-rc.4 <0.4.0-0`（写在 `package.json` 的 `engines.dsh` 中，等价于 `^0.3.0-rc.4`）。当前已在桌面端 **0.3.0-rc.5** 上验证；不声明兼容 `0.2.x` 或未来 `0.4.x`，不匹配的宿主版本会被判定为不兼容。
- **运行环境**：macOS 与 Linux（Ubuntu/Debian）上的本机 dsh（桌面端或 Web 端）；插件通过本机服务读写数据，不依赖外网。macOS 使用系统自带的 Vision / PDFKit / afconvert；Linux 使用下文列出的本机命令行工具。音频转写依赖宿主已启用的语音识别提供方（`speechToText`）。
- **依赖**：无第三方运行时 npm 依赖、无需构建步骤；预置题库随包离线提供。
- **数据兼容**：数据目录由 `dataDir` 配置，默认 `~/Documents/dsh-interview-studio`；从 `0.8.x` 系列升级无需迁移数据，目录移动后会自动回退到条目内的 `source/` 文件。工作区内复制的 M4A/MP4/MOV 会在上传或首次播放时无损前置 `moov` 索引（faststart），以保证流式播放时可以快速定位。

## 安装

在 DeepSeek Harness 中安装（建议刚发布时指定版本，避免 pnpm 跳过 24 小时内发布的新版本）：

```bash
dsh plugin add dsh-interview-studio@0.9.3
```

也可以直接从 GitHub 安装：

```bash
dsh plugin add github:cl920401/interview-studio
```

安装并重启 DeepSeek Harness 后，在侧边栏工作区上方的全局面板区点击「面试演练室」进入页面。

### Linux / Ubuntu 系统依赖

Ubuntu 上不依赖 macOS 专用工具；为了完整支持转写、PDF 和截图导入，建议安装：

```bash
sudo apt-get update
sudo apt-get install -y \
  ffmpeg poppler-utils \
  tesseract-ocr tesseract-ocr-chi-sim tesseract-ocr-eng \
  antiword catdoc
```

各工具的作用与缺失影响：

- `ffmpeg`：解码 m4a / mp3 / mp4 等音频视频用于转写；不装时录音仍可播放，16 kHz 单声道 WAV 仍可直接转写，其他格式转写时会提示安装命令。
- `poppler-utils`（提供 `pdftotext`）：提取 PDF 文本；也可改用 Python 的 `pypdf`（`python3 -m pip install pypdf`）。
- `tesseract-ocr`、`tesseract-ocr-chi-sim`、`tesseract-ocr-eng`：岗位 JD 截图 OCR。缺少中文语言包时中文截图识别效果会受限。
- `antiword` / `catdoc`：仅在导入旧版 `.doc` 时需要；DOCX、RTF、Markdown、TXT 无需额外工具。
- 音频转写仍需要宿主已安装并启用的语音识别提供方（`speechToText`）；插件配置里的 `speechProvider` 可指定提供方。

macOS 不需要上述 Linux 依赖：PDF 使用 PDFKit、截图 OCR 使用 Vision、音频解码使用 afconvert（不可用时回退 ffmpeg）。

## 功能

| 需求 | 做法 |
|---|---|
| 导入简历 → 我的简历 | 「简历」页点「选择文件」选 PDF / DOCX / DOC / RTF / MD / TXT（不用输入完整路径），自动提取原文，助手整理成结构化「我的简历」（含 `profile` 摘要：年限、技术栈、亮点、项目）。可导入多份并指定「当前简历」。 |
| 导入岗位 JD → JD 分析 | 「岗位 JD」页粘贴文本、选择 PDF/DOCX/MD/TXT 文档，或选择 **JPG / PNG / WebP / HEIC 等 JD 截图**；截图通过本机 OCR 离线识别文字（macOS 用 Vision，Linux/Ubuntu 用 Tesseract），随后自动分析岗位要求并提取岗位画像、硬性要求、加分项、技术关键词、预测考察重点。 |
| 面试准备大纲与备战 | 按 JD + 当前简历 + 历史面试分析 + 薄弱点 + 题库生成「准备大纲」「押题与提纲」「自我介绍与项目讲述」，并用结构化条目生成按天备战计划；面板可直接勾选打卡（保留完成状态）。 |
| 导入面试音频 → 转写稿 + 面试分析 | 选择音频/视频文件后上传并保存到演练室 `source/`（也支持高级「本机路径」模式只引用原路径），本机语音识别（不上传外网）输出带时间戳的「原始识别」，助手整理成分角色「转写稿」，再写「面试分析」；详情页可播放录音并点时间跳转。识别完成后自动执行一次整理。 |
| 导入面试笔记 → 面试分析 | 粘贴文本或选择文件，助手整理成「面试分析」（带待核标注；问答形式可补转写稿）。 |
| 薄弱点与题库 | 每次面试分析/模拟/练习后把薄弱点和真题幂等写入 `insights/`：同一主题追加证据、同一题干不重复计数；可手动改掌握度，专项练习 `/weakness-drill` 会更新状态。**题库页按当前简历、目标 JD 和薄弱点推荐预置题库（小林coding 25 个板块、1696 道题，离线预置）**：首屏只展示推荐和折叠目录，不铺题目；进入题库才分页加载题干，点开单题才加载参考答案。预置题只有用户明确「补充到我的题库」「练这题」或标记掌握度时才写入主记录。真实面试题与预置题自动合并：规范化题干精确命中自动关联，相似题只给候选、由用户确认合并或忽略。 |
| 模拟面试 | 四环节：**自我介绍 → 技术栈八股 → 项目白板 → 设计题**。技术范围完全根据简历和目标 JD 推导，不预设 Go 或任何技术栈。系统**只保留最近 3 条已完成的模拟面试记录**；更旧的记录自动清理，但提炼出的薄弱点、题目和备战复盘保留。 |
| 针对性模拟 | 从 JD 或备战详情发起模拟时自动关联 JD/备战，出题范围、项目选择和设计题都会贴合该岗位。 |

界面入口在**侧边栏工作区上方的全局面板区**（「面试演练室」图标/名称，和插件、任务等入口并列），点击后在主区域打开演练室页面。页面页签：概览、简历、岗位 JD、面试、模拟面试、备战、薄弱点、题库。

## 使用

1. 在侧边栏工作区上方点「面试演练室」进入页面。页面头部显示绑定的「工作会话」；未绑定时执行第一条整理/生成任务会自动新建一个会话并绑定，之后所有任务固定发到该会话并自动切过去，不再依赖当前打开的会话。可随时「打开会话」或「新建并改绑」。
2. 「简历」页导入简历，自动整理成「我的简历」并设为当前简历。
3. 「岗位 JD」页导入 JD，自动分析；在详情页点「生成准备大纲」，助手生成准备大纲、押题、自我介绍与项目讲述和按天计划。
4. 「面试」页导入面试音频（后台转写）或面试笔记，自动整理成转写稿/面试分析并沉淀薄弱点与题库。
5. 「模拟面试」页新建模拟（可指定目标 JD 和简历），在聊天中按四环节进行；结束后自动评估、回写薄弱点与关联备战复盘，并只保留最近 3 次已完成记录。
6. 「薄弱点」「题库」页查看证据与提纲，切换状态或发起专项练习。

对应的聊天命令：

| 命令 | 作用 |
|---|---|
| `/resume-organize [res-id 或文件路径]` | 整理成「我的简历」 |
| `/jd-analyze [jd-id 或文件路径]` | 分析岗位 JD |
| `/interview-prep [jd-id / pr-id / 公司或岗位]` | 生成或刷新准备大纲与备战计划 |
| `/interview-organize [iv-id]` | 音频写转写稿和分析，笔记写分析，并沉淀薄弱点/题库 |
| `/mock-interview [mk-id / jd-id / pr-id / 公司 岗位]` | 开始四环节模拟面试 |
| `/weakness-drill [wk-id 或主题]` | 专项抽题练习 |

助手侧工具：`interview_library`、`interview_prep`、`interview_insights`，以及运行时技能 `interview-workbench`。

导入成功后会自动执行一次整理/分析，不需要额外勾选：简历整理成「我的简历」、JD 生成分析、面试笔记生成分析、面试音频在转写完成后自动整理。重复导入同一文件且对应条目尚未整理时也会补跑一次；已整理过的不会重复执行。

## 预置题库与合并机制

题库页内置小林coding 面试题（来源：https://www.xiaolincoding.com/interview/ ，抓取日期 2026-12-21）：

- 本地文件：`presets/xiaolincoding/index.json`（只有目录、题量、推荐关键词）+ 25 个板块文件 `<bankId>.json`（一个板块一个文件，包含分节、题目和参考答案）。首页和推荐只读索引；打开某个题库才读取对应板块文件并缓存；搜索/匹配时才会按需加载全部板块。
- 首屏：当前简历条、根据简历/JD/薄弱点推荐的题库（带命中原因）、少量「我的题目」、10 个分组的折叠目录、搜索框。输入搜索词后才展示分页结果。
- 题库详情：每页 20 条题干，默认折叠；点开某题才请求单题参考答案（Markdown）。可按分类、掌握度筛选和题库内搜索；每行可「练这题」、修改掌握度、补充到我的题库。
- 渐进补充：未补充的预置题只在 `insights/presets-progress.json` 记掌握度和最近浏览；点「补充到我的题库」「练这题」或标记掌握度才把该题写入 `questions.json`（带 `preset` 引用，不复制答案）。取消补充/移出我的题库会保留已练进度。
- 与真实面试合并：整理面试/模拟时 `upsert_question` 会自动用规范化题干精确匹配预置题并关联；相似但不确定的只返回候选，由用户在「我的题目」里点「合并」或「不是同一题」（忽略会记住）。合并后的主记录保留真题证据、公司、被问次数、别名、我的提纲和预置引用；未关联的真题可随时「查找相似预置题」。
- 答案永远从预置板块文件按需读取；修改预置答案只需替换对应 `<bankId>.json`，主记录不受影响。抓取/生成脚本在 `scripts/build_xiaolincoding_presets.py`。

## 数据目录

```text
<dataDir>/
  resumes/res-…/     meta.json  原文.md  我的简历.md  source/
  jds/jd-…/          meta.json  原文.md  JD分析.md  source/
  interviews/iv-…/   meta.json  [面试笔记.md] [原始识别.md] [转写稿.md] [面试分析.md]  source/  chunks.jsonl  manifest.json
  mocks/mk-…/        meta.json  面试记录.md  评估.md        （最多 3 条已完成）
  preps/pr-…/        meta.json  准备大纲.md  备战计划.md  押题与提纲.md  自我介绍与项目讲述.md  复盘.md
  insights/          weaknesses.json  questions.json  practice-log.jsonl  presets-progress.json  preset-ignores.json
  settings.json      绑定的工作会话 { sessionId, boundAt }
  .uploads/          上传中的临时文件（完成后自动清理）
```

所有内容都是纯文本/JSON，可直接用编辑器或助手的文件工具查看。通过「选择文件」上传的音频会保存副本到 `interviews/iv-…/source/` 并记录哈希（用于去重）；通过高级「本机路径」导入的音频只记录原路径不复制。面板通过本机服务 `interview-workbench/media/<记录 ID>` 按需读取播放（仅本机所有者可访问，支持分段读取）；上传通过本机 `PUT /interview-workbench/upload/<一次性 token>` 流式写入，仅本机所有者可用。

## 配置

发布包不写死数据目录，默认使用 `~/Documents/dsh-interview-studio`。如需改到其他位置，在 dsh profile 的 `cordis.patch.yml` 中覆盖 `interview-workbench` 的配置：

```yaml
- id: interview-workbench
  name: dsh-interview-studio
  config:
    dataDir: '/path/to/interview-studio-data'
```

可配置项：

- `dataDir`：演练室数据根目录，默认 `~/Documents/dsh-interview-studio`。
- `language`：识别语言提示（`auto`、`zh`、`en`、`yue`、`ja`、`ko`）。
- `chunkSeconds` / `maxChunkSeconds`：录音切分的目标长度和上限。
- `speechProvider`：指定语音识别提供方 ID；留空优先用本机提供方。
- `pythonPath`：PDF 提取的 pypdf 备用方案使用的 Python 路径；Linux 装有 `pdftotext` 时不依赖它。
- `maxUploadMb`：单个音频/视频上传大小上限（MB），默认 500；文档类上传上限固定 30MB。

## 限制

- 转写依赖已安装并启用的语音识别插件（`speechToText`）；没有它时只有音频转写不可用，简历、JD、笔记、备战、模拟照常。
- PDF 在 macOS 优先用 PDFKit，在 Linux 优先用 `pdftotext`（poppler-utils），并以 `pypdf` 兜底；失败或乱码的条目会标为「待补文本」。DOCX 用内置解压、RTF 用内置解析，跨平台可用；旧版 DOC 在 macOS 用 `textutil`、在 Linux 用 `antiword` / `catdoc`。
- 说话人按问答语义推断，没有声纹分离；转写稿和分析里的推断需要本人核对。
- 岗位 JD 截图 OCR 不联网、不上传图片：macOS 使用 Vision（依赖 Xcode Command Line Tools 里的 `clang`，首次编译缓存本地小工具）；Linux 使用 Tesseract（需安装 `chi_sim` / `eng` 语言包）。缺少依赖或识别不出文字时会标为「待补文本」并提示安装命令，可换更清晰的截图或直接粘贴文字。OCR 结果可能有错字或断行，JD 分析时会标注需要核对的地方。
- 文件选择器选中的文件会复制到演练室目录；超过大小上限的文件请改用高级「本机路径」模式或压缩后导入。
- 模拟面试、复盘、大纲和计划由模型完成，插件负责资料、转写、存储、进度和归档；模拟记录仅保留最近 3 条已完成记录。

## 开发与测试

```bash
node --test
node --check client.js
```

项目无第三方运行时依赖，客户端通过 `window.__ModuleLoader__` 加载，不需要构建步骤。
