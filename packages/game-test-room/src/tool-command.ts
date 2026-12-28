import type { ToolCommand, ToolCommandResult } from '@adatechnology/game-contracts'
import type { MountKind, WeaponState } from '@adatechnology/game-weapons'

/** What a module asks of the tool in hand (`ModuleHost.command`), answered by the rule. The room is the bench: every accessory can be fitted here, whatever it needs (a tool, a workbench). */
export const runToolCommand = (tool: WeaponState, request: ToolCommand): ToolCommandResult => {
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
    case 'stance':
      tool.setStance({ ...(request.aiming === undefined ? {} : { aiming: request.aiming }), ...(request.supported === undefined ? {} : { supported: request.supported }), ...(request.oneHanded === undefined ? {} : { oneHanded: request.oneHanded }) })
      return { ok: true }
    case 'rack':
      return tool.rackByHand() ? { ok: true } : { ok: false, reason: 'nothing' }
    default:
      return { ok: false, reason: 'unknown' }
  }
}
