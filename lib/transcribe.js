/** Recording transcription jobs: decode, split, recognize chunk by chunk, and keep resumable results. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { BYTES_PER_SECOND, SAMPLE_RATE, buildWav, decodeToPcm16k, planChunks } from './audio.js'
import { OpError, ensureDir, formatDuration, formatTimestamp, nowIso, sha256File, writeJson } from './util.js'

const ACTIVE_PHASES = new Set(['queued', 'preparing-model', 'converting', 'chunking', 'transcribing'])
const CHUNKS_FILE = 'chunks.jsonl'
const MANIFEST_FILE = 'manifest.json'
const MAX_ATTEMPTS = 3
const POLL_MS = 1500
const RETRY_DELAY_MS = 5000
const MAX_PREPARE_FAILURES = 3

/**
 * Create the job runner.
 * @param {{library: object, getSpeech: () => any, config: object}} deps - library store, lazy speech service, plugin config.
 */
export function createTranscriber({ library, getSpeech, config }) {
  const jobs = new Map()
  let chain = Promise.resolve()
  let counter = 0

  const view = job => ({
    id: job.id,
    itemId: job.itemId,
    title: job.title,
    recordingPath: job.recordingPath,
    language: job.language,
    phase: job.phase,
    message: job.message,
    done: job.done,
    total: job.total,
    percent: job.total > 0 ? Math.round((job.done / job.total) * 100) : null,
    speech: job.speech,
    speechPhase: job.speechPhase,
    speechBytes: job.speechBytes,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    active: ACTIVE_PHASES.has(job.phase),
  })

  function start({ item, recordingPath, language }) {
    const id = `job-${Date.now().toString(36)}-${(++counter).toString(36)}`
    const job = {
      id,
      itemId: item.id,
      title: item.title,
      recordingPath,
      language: language ?? config.language ?? 'auto',
      phase: 'queued',
      message: '',
      done: 0,
      total: 0,
      speech: null,
      speechPhase: null,
      speechBytes: null,
      startedAt: Date.now(),
      finishedAt: null,
      error: null,
      progress: null,
      controller: new AbortController(),
    }
    jobs.set(id, job)
    chain = chain.then(() => execute(job)).catch(() => {})
    return view(job)
  }

  function pickProvider(snapshot, wanted) {
    const providers = snapshot.providers
    if (typeof wanted === 'string' && wanted !== '') return providers.find(p => p.id === wanted) ?? null
    return providers.find(p => p.location === 'host-local') ?? providers[0] ?? null
  }

  const isReady = provider => provider.preparation.phase === 'ready' || provider.preparation.phase === 'standby'

  function describePreparation(state) {
    switch (state.phase) {
      case 'downloading': {
        const mb = (state.completedBytes / 1048576).toFixed(1)
        return state.totalBytes === undefined ? `下载中 ${mb} MB` : `下载中 ${mb} / ${(state.totalBytes / 1048576).toFixed(1)} MB`
      }
      case 'failed': return `准备失败：${state.message}`
      case 'unavailable': return `不可用：${state.reason}`
      default: return state.phase
    }
  }

  /** Abortable pause; rejects as soon as the job is cancelled. */
  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(signal.reason ?? new Error('aborted')); return }
      const onAbort = () => { clearTimeout(timer); reject(signal.reason ?? new Error('aborted')) }
      const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
      signal.addEventListener('abort', onAbort, { once: true })
    })
  }

  /**
   * Make sure the chosen recognizer can transcribe: join or start its model preparation and wait until it is usable.
   * Preparation is requested only from a settled state, because a provider silently drops a request that arrives
   * while its own activation check is still running; a quiet interval re-issues one that was dropped.
   */
  async function ensureSpeechReady(speech, job, signal) {
    let provider = pickProvider(speech.snapshot(), config.speechProvider)
    if (!provider) {
      const wanted = typeof config.speechProvider === 'string' && config.speechProvider !== '' ? config.speechProvider : ''
      throw new OpError('speech-provider-missing', wanted === '' ? '没有可用的语音识别提供方' : `找不到配置的语音识别提供方：${wanted}`)
    }
    if (!provider.languages.includes(job.language)) job.language = 'auto'
    let failures = 0
    let refusals = 0
    let lastIssued = 0
    for (;;) {
      signal.throwIfAborted()
      provider = speech.snapshot().providers.find(p => p.id === provider.id) ?? provider
      const state = provider.preparation
      job.speech = describePreparation(state)
      job.speechPhase = state.phase
      job.speechBytes = state.phase === 'downloading' ? [state.completedBytes, state.totalBytes ?? null] : null
      if (isReady(provider)) return provider.id
      if (state.phase === 'unavailable') {
        throw new OpError('speech-unavailable', `语音识别提供方不可用（${describePreparation(state)}）。如需改用云端识别，请在插件配置里设置 speechProvider。`)
      }
      if (state.phase === 'cancelled') throw new OpError('speech-prepare-cancelled', '语音模型准备已取消')
      const settled = state.phase === 'unprepared' || state.phase === 'failed'
      if (settled && Date.now() - lastIssued >= RETRY_DELAY_MS) {
        lastIssued = Date.now()
        if (state.phase === 'failed') {
          failures++
          if (provider.location !== 'host-local' || failures >= MAX_PREPARE_FAILURES) throw new OpError('speech-prepare-failed', job.speech)
        }
        try {
          speech.prepare(provider.id)
          refusals = 0
        } catch (error) {
          // Another caller may own a preparation with its own download source; wait for it instead of failing at once.
          refusals++
          if (refusals >= MAX_PREPARE_FAILURES) {
            throw new OpError('speech-prepare-refused', `语音模型准备请求被拒绝：${error instanceof Error ? error.message : String(error)}`)
          }
        }
      }
      await sleep(POLL_MS, signal)
    }
  }

  /** Keep results of an earlier run whose chunk boundaries still match the plan. */
  async function loadExisting(dir, plan) {
    await ensureDir(dir)
    const file = path.join(dir, CHUNKS_FILE)
    const kept = new Map()
    let text = ''
    try {
      text = await fs.readFile(file, 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const byIndex = new Map(plan.map(chunk => [chunk.index, chunk]))
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue
      try {
        const entry = JSON.parse(line)
        const chunk = byIndex.get(entry.index)
        if (chunk && entry.ok !== false && entry.start_frame === chunk.startFrame && entry.end_frame === chunk.endFrame) {
          kept.set(entry.index, entry)
        }
      } catch {
        // A damaged line is simply re-recognized.
      }
    }
    await fs.writeFile(file, [...kept.values()].map(entry => `${JSON.stringify(entry)}\n`).join(''))
    return kept
  }

  async function transcribeChunk(speech, providerId, chunk, pcm, job, signal) {
    const audio = buildWav(pcm.subarray(chunk.startFrame * 2, chunk.endFrame * 2))
    const spec = speech.resolve({ audio, providerId, language: job.language })
    const started = Date.now()
    let text = ''
    let failure = null
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        const result = await speech.transcribe(spec, signal)
        text = (result.text ?? '').trim()
        failure = null
        break
      } catch (error) {
        if (signal.aborted) throw error
        failure = error instanceof Error ? error.message : String(error)
      }
    }
    return {
      index: chunk.index,
      start_frame: chunk.startFrame,
      end_frame: chunk.endFrame,
      start_seconds: Math.round(chunk.startSeconds * 1000) / 1000,
      end_seconds: Math.round(chunk.endSeconds * 1000) / 1000,
      boundary: chunk.boundary,
      text,
      ok: failure === null,
      error: failure,
      inference_ms: Date.now() - started,
    }
  }

  function summarize(list) {
    return {
      chunks: list.length,
      textChunks: list.filter(e => e.ok && e.text !== '').length,
      emptyChunks: list.filter(e => e.ok && e.text === '').length,
      failedChunks: list.filter(e => !e.ok).length,
    }
  }

  function rawMarkdown(item, job, list, manifest, partial) {
    const stats = summarize(list)
    const lines = [
      '# 原始识别分段',
      '',
      `- 面试记录：${item.title}（${item.id}）`,
      `- 录音：${job.recordingPath}`,
      `- 时长：${formatDuration(manifest.audio.duration_seconds)}（${manifest.audio.duration_seconds.toFixed(3)} 秒）`,
      `- 识别：${manifest.recognition.provider_name}，语言提示 ${manifest.recognition.language}`,
      `- 切片：${String(stats.chunks)} 段，有文字 ${String(stats.textChunks)} 段，空文字 ${String(stats.emptyChunks)} 段，失败 ${String(stats.failedChunks)} 段`,
      '',
      ...partial ? ['> 识别未完成，以下只是已识别的片段；重新开始转写会从断点继续。', ''] : [],
      '> 时间为音频切片范围，不是每句话的精确起止；空文字不等于没有说话。',
      '',
    ]
    for (const entry of list) {
      lines.push(`## [${String(entry.index + 1).padStart(4, '0')}] ${formatTimestamp(entry.start_seconds)} – ${formatTimestamp(entry.end_seconds)}`)
      lines.push('')
      lines.push(entry.ok ? (entry.text === '' ? '（空）' : entry.text) : `（识别失败：${entry.error ?? '未知错误'}）`)
      lines.push('')
    }
    return `${lines.join('\n').trim()}\n`
  }

  async function execute(job) {
    const signal = job.controller.signal
    let item = null
    try {
      item = await library.require(job.itemId)
      const dir = library.dirOf(item)
      const speech = getSpeech()
      if (!speech) throw new OpError('speech-unavailable', '当前环境没有语音识别服务（speechToText），无法转写录音')
      job.phase = 'preparing-model'
      const providerId = await ensureSpeechReady(speech, job, signal)
      const provider = speech.snapshot().providers.find(p => p.id === providerId)

      job.phase = 'converting'
      const pcm = await decodeToPcm16k(job.recordingPath)
      job.phase = 'chunking'
      const plan = planChunks(pcm, { chunkSeconds: config.chunkSeconds, maxChunkSeconds: config.maxChunkSeconds })
      if (plan.length === 0) throw new OpError('empty-audio', '录音里没有可识别的音频数据')
      job.total = plan.length

      const results = await loadExisting(dir, plan)
      job.done = results.size
      const manifest = {
        schema: 1,
        tool: 'dsh-interview-workbench',
        created_at: nowIso(),
        source: {
          path: job.recordingPath,
          filename: path.basename(job.recordingPath),
          bytes: (await fs.stat(job.recordingPath)).size,
          sha256: await sha256File(job.recordingPath),
        },
        audio: { sample_rate: SAMPLE_RATE, channels: 1, sample_width_bytes: 2, duration_seconds: pcm.length / BYTES_PER_SECOND },
        recognition: { provider_id: providerId, provider_name: provider?.name ?? providerId, language: job.language },
        splitting: {
          algorithm: 'rms-gap-v1',
          target_seconds: config.chunkSeconds ?? 20,
          maximum_seconds: config.maxChunkSeconds ?? 24,
          frame_seconds: 0.02,
          minimum_gap_seconds: 0.12,
        },
        chunks: plan.map(chunk => ({
          index: chunk.index,
          start_frame: chunk.startFrame,
          end_frame: chunk.endFrame,
          start_seconds: Math.round(chunk.startSeconds * 1000) / 1000,
          end_seconds: Math.round(chunk.endSeconds * 1000) / 1000,
          boundary: chunk.boundary,
        })),
      }
      await writeJson(path.join(dir, MANIFEST_FILE), manifest)
      job.progress = { plan, results, manifest }
      const persist = async (partial) => {
        const list = plan.map(c => results.get(c.index)).filter(Boolean)
        await library.writeDoc(item, 'raw', rawMarkdown(item, job, list, manifest, partial))
      }

      const handle = await fs.open(path.join(dir, CHUNKS_FILE), 'a')
      try {
        job.phase = 'transcribing'
        for (const chunk of plan) {
          signal.throwIfAborted()
          if (!results.has(chunk.index)) {
            const entry = await transcribeChunk(speech, providerId, chunk, pcm, job, signal)
            await handle.write(`${JSON.stringify(entry)}\n`)
            results.set(chunk.index, entry)
          }
          job.done = results.size
          job.message = `第 ${String(job.done)} / ${String(job.total)} 段`
          if (job.done % 8 === 0 || job.done === job.total) {
            await persist(job.done !== job.total)
          }
        }
      } finally {
        await handle.close()
      }

      const list = plan.map(c => results.get(c.index)).filter(Boolean)
      const stats = summarize(list)
      await persist(false)
      job.progress = null
      item.status = 'transcribed'
      item.stats = { durationSeconds: manifest.audio.duration_seconds, ...stats, finishedAt: nowIso() }
      await library.save(item)
      job.phase = 'done'
      job.message = `完成：${String(stats.textChunks)} 段有文字，${String(stats.emptyChunks)} 段空文字，${String(stats.failedChunks)} 段失败`
      job.finishedAt = Date.now()
    } catch (error) {
      const progress = job.progress
      job.progress = null
      job.finishedAt = Date.now()
      try {
        // The record no longer exists: leave nothing behind and end the job instead of resurrecting the item.
        const gone = item === null || await library.find(job.itemId).then(found => found === null, () => false)
        if (gone) {
          job.phase = 'cancelled'
          job.message = '记录已删除'
          return
        }
        if (progress !== null && progress.results.size > 0) {
          const list = progress.plan.map(c => progress.results.get(c.index)).filter(Boolean)
          await library.writeDoc(item, 'raw', rawMarkdown(item, job, list, progress.manifest, true))
        }
        if (signal.aborted) {
          job.phase = 'cancelled'
          job.message = '已取消，已识别的片段保留，可重新开始继续'
        } else {
          job.phase = 'failed'
          job.error = error instanceof Error ? error.message : String(error)
        }
        if (item.status === 'transcribing') {
          item.status = 'imported'
          await library.save(item)
        }
      } catch (cleanupError) {
        // The job must always reach a final state, even when saving what it already recognized fails.
        job.phase = 'failed'
        job.error = cleanupError instanceof Error ? cleanupError.message : String(cleanupError)
      }
    }
  }

  return {
    start,
    get: id => (jobs.has(id) ? view(jobs.get(id)) : null),
    list: () => [...jobs.values()].map(view).sort((a, b) => b.startedAt - a.startedAt),
    cancel(id) {
      const job = jobs.get(id)
      if (!job || !ACTIVE_PHASES.has(job.phase)) return false
      job.controller.abort()
      return true
    },
    /**
     * Wait until no active job for one item remains.
     * @param {string} itemId - the record whose jobs must settle.
     * @param {number} [timeoutMs] - how long to wait before giving up.
     * @returns {Promise<boolean>} whether every job for the item has settled.
     */
    async settle(itemId, timeoutMs = 10000) {
      const deadline = Date.now() + timeoutMs
      for (;;) {
        const active = [...jobs.values()].some(job => job.itemId === itemId && ACTIVE_PHASES.has(job.phase))
        if (!active) return true
        if (Date.now() >= deadline) return false
        await new Promise(resolve => setTimeout(resolve, 50))
      }
    },
    /** Abort running work when the plugin unloads; partial results stay on disk. */
    dispose() {
      for (const job of jobs.values()) job.controller.abort()
    },
  }
}
