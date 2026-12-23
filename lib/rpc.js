/** Client-callable Host entry points: one private RPC channel over the Connection transport. */
import { OpError } from './util.js'

const ROUTES = {
  'overview': ops => ops.overview(),
  'items.list': (ops, input) => ops.list(input),
  'document.get': (ops, input) => ops.get(input),
  'resume.import': (ops, input) => ops.importResume(input),
  'resume.setDefault': (ops, input) => ops.setDefaultResume(input),
  'resume.remove': (ops, input) => ops.removeItem(input),
  'jd.import': (ops, input) => ops.importJd(input),
  'jd.remove': (ops, input) => ops.removeItem(input),
  'interview.importAudio': (ops, input) => ops.importAudio(input),
  'interview.importNotes': (ops, input) => ops.importNotes(input),
  'interview.remove': (ops, input) => ops.removeInterview(input),
  'transcribe.start': (ops, input) => ops.startTranscription(input),
  'transcribe.status': (ops, input) => ops.jobStatus(input),
  'transcribe.list': ops => ops.jobs(),
  'transcribe.cancel': (ops, input) => ops.cancelJob(input),
  'mock.create': (ops, input) => ops.createMock(input),
  'mock.remove': (ops, input) => ops.removeMock(input),
  'prep.create': (ops, input) => ops.createPrep(input),
  'prep.update': (ops, input) => ops.updatePrep(input),
  'prep.plan': (ops, input) => ops.getPlan(input),
  'prep.toggle': (ops, input) => ops.togglePlanItem(input),
  'prep.remove': (ops, input) => ops.removeItem(input),
  'weakness.list': (ops, input) => ops.listWeaknesses(input),
  'weakness.setStatus': (ops, input) => ops.setWeaknessStatus(input),
  'weakness.remove': (ops, input) => ops.removeWeakness(input),
  'question.list': (ops, input) => ops.listQuestions(input),
  'preset.list': ops => ops.listPresetBanks(),
  'preset.recommend': ops => ops.recommendPresetBanks(),
  'preset.questions': (ops, input) => ops.presetQuestions(input),
  'preset.question': (ops, input) => ops.presetQuestion(input),
  'preset.search': (ops, input) => ops.searchPresetQuestions(input),
  'preset.supplement': (ops, input) => ops.supplementPresetQuestion(input),
  'preset.mark': (ops, input) => ops.markPresetQuestion(input),
  'preset.unlink': (ops, input) => ops.unlinkQuestionPreset(input),
  'preset.match': (ops, input) => ops.matchPresetQuestion(input),
  'preset.ignore': (ops, input) => ops.ignorePresetSuggestion(input),
  'preset.visit': (ops, input) => ops.visitPreset(input),
  'question.setMastery': (ops, input) => ops.setQuestionMastery(input),
  'question.remove': (ops, input) => ops.removeQuestion(input),
  'settings.get': ops => ops.getSettings(),
  'settings.bind': (ops, input) => ops.bindSession(input),
  'settings.clear': ops => ops.clearSession(),
  'upload.begin': (ops, input) => ops.uploadBegin(input),
  'upload.finish': (ops, input) => ops.uploadFinish(input),
  'upload.abort': (ops, input) => ops.uploadAbort(input),
}

const messageOf = error => (error instanceof Error ? error.message : String(error))

/**
 * Register the `/interview-workbench` channel when a Connection transport and its web server both exist.
 * @param {any} ctx - Host context.
 * @param {object} ops - operations facade; `setRpc` receives the channel's registration state.
 */
export function registerRpc(ctx, ops) {
  const fiber = ctx.inject(['connection', 'webServer'], (c) => {
    const dispose = c.connection.rpc.handle('/interview-workbench', async (endpoint, payload, _signal, peer) => {
      if (peer === undefined || peer.principal === undefined || peer.principal.kind !== 'owner') {
        return { ok: false, error: { code: 'interview-workbench/forbidden', message: '只有本机所有者可以访问面试演练室。', details: {} } }
      }
      const route = ROUTES[endpoint]
      if (!route) return { ok: false, error: { code: 'unknown-endpoint', message: `未知接口：${endpoint}`, details: {} } }
      const input = payload !== null && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
      try {
        return { ok: true, value: await route(ops, input) }
      } catch (error) {
        if (error instanceof OpError) return { ok: false, error: { code: error.code, message: error.message, details: error.details } }
        return { ok: false, error: { code: 'internal', message: messageOf(error), details: {} } }
      }
    })
    return c.effect(() => {
      ops.setRpc({ state: 'registered', error: null })
      return () => {
        ops.setRpc({ state: 'pending', error: null })
        dispose()
      }
    }, 'interview-workbench: rpc channel')
  })
  if (fiber !== undefined && fiber !== null && typeof fiber.then === 'function') {
    fiber.then(undefined, (error) => {
      ops.setRpc({ state: 'failed', error: messageOf(error) })
      ctx.logger?.warn?.('interview-workbench: RPC channel registration failed: %s', messageOf(error))
    })
  }
  return fiber
}
