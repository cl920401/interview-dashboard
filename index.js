/** Host half of the interview workbench bundle: workspace operations, RPC channel, agent tools, commands, and the skill. */
import { registerCommands } from './lib/commands.js'
import { registerMediaRoute, registerUploadRoute } from './lib/media.js'
import { createOperations } from './lib/operations.js'
import { registerRpc } from './lib/rpc.js'
import { SKILL } from './lib/skill.js'
import { registerTools } from './lib/tools.js'

/**
 * @param {any} ctx - Host context.
 * @param {{dataDir?: string, language?: string, chunkSeconds?: number, maxChunkSeconds?: number, speechProvider?: string, pythonPath?: string}} [config] - row config.
 */
export function apply(ctx, config = {}) {
  const ops = createOperations({ config, getSpeech: () => ctx.get('speechToText') })

  ctx.effect(() => () => { ops.dispose() }, 'interview-workbench: lifetime')
  registerRpc(ctx, ops)
  registerMediaRoute(ctx, ops)
  registerUploadRoute(ctx, ops)
  registerCommands(ctx, ops)
  ctx.inject(['tools'], (c) => c.effect(() => registerTools(c, ops), 'interview-workbench: tools'))
  ctx.inject(['skills'], (c) => c.effect(() => c.skills.register(SKILL), 'interview-workbench: skill'))
}
