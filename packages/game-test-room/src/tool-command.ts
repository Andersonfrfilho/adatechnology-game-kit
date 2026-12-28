import type { ToolCommand, ToolCommandResult, ToolHand } from '@adatechnology/game-contracts'
import type { MountKind, WeaponState } from '@adatechnology/game-weapons'

/** The tool of each hand, for what is asked of one of them. */
export interface ToolHands {
  stateOf(hand: ToolHand): WeaponState | null
  /** The hand lets go of its tool; false: no reload was under way in it. */
  letGo(hand: ToolHand): boolean
}

/** What a module asks of the tool in hand (`ModuleHost.command`), answered by the rule. The room is the bench: every accessory can be fitted here, whatever it needs (a tool, a workbench). */
export const runToolCommand = (tool: WeaponState, request: ToolCommand, hands: ToolHands): ToolCommandResult => {
  const work = (done: ReturnType<WeaponState['fit']>): ToolCommandResult => (done.ok ? { ok: true, seconds: done.seconds } : { ok: false, reason: done.reason })
  switch (request.type) {
    case 'fit':
      return work(tool.fit(request.attachment, { install: 'bench', ...(request.mount ? { mount: request.mount as MountKind } : {}) }))
    case 'remove':
      return work(tool.remove(request.attachment, { install: 'bench' }))
    case 'toggle':
      return tool.toggle(request.attachment) === null ? { ok: false, reason: 'not_fitted' } : { ok: true }
    case 'stock':
      return tool.setStock(request.state) ? { ok: true } : { ok: false, reason: 'busy' }
    case 'underbarrel':
      return tool.useUnderbarrel(request.on) ? { ok: true } : { ok: false, reason: 'busy' }
    case 'stance': {
      const state = hands.stateOf(request.hand ?? 'R')
      if (!state) return { ok: false, reason: 'no_tool' }
      const { unsteadyDeg, aiming, supported, oneHanded } = request
      state.setStance({ ...(unsteadyDeg === undefined ? {} : { unsteadyDeg }), ...(aiming === undefined ? {} : { aiming }), ...(supported === undefined ? {} : { supported }), ...(oneHanded === undefined ? {} : { oneHanded }) })
      return { ok: true }
    }
    case 'let_go':
      return hands.letGo(request.hand ?? 'R') ? { ok: true } : { ok: false, reason: 'idle' }
    case 'rack':
      return tool.rackByHand() ? { ok: true } : { ok: false, reason: 'nothing' }
    default:
      return { ok: false, reason: 'unknown' }
  }
}
