import type { GroundLoss, HostEvent, ModuleHost } from '@adatechnology/game-contracts'
import type { FluidWorld } from '@adatechnology/game-fluids'
import type { KitWorldGround } from '@adatechnology/game-kit-defaults/world'
import type { WeaponEvent, WeaponPhase } from '@adatechnology/game-weapons'

const NO_RECOIL: [number, number] = [0, 0]

export interface HostEventOptions {
  recoil?: [number, number]
  /** What the weapon is busy with when the event is drained: the start of a phase takes its duration from it. */
  phase?: WeaponPhase | null
}

const durationOf = (phase: WeaponPhase | null | undefined, id: WeaponPhase['id']): { duration?: number } => (phase?.id === id ? { duration: Math.round((phase.end - phase.start) * 1e6) / 1e6 } : {})

/** What the host tells a module about a weapon event: the whole cycle, with the seconds the rule gave each phase. */
export const toHostEvent = (weapon: string, event: WeaponEvent, options: HostEventOptions = {}): HostEvent | null => {
  const { recoil = NO_RECOIL, phase } = options
  switch (event.type) {
    case 'draw':
      return event.phase === 'start' ? { type: 'tool', weapon, ...durationOf(phase, 'draw') } : null
    // a launcher spends a round and throws one projectile: the weapon counts none because it is a throw, a host counts the one that leaves
    case 'shot':
      return { type: 'shot', weapon, shots: Math.max(1, event.shots), recoil, rounds: event.rounds, mode: event.mode, ...(event.suppressed ? { suppressed: true } : {}) }
    case 'misfire':
      return { type: 'misfire', weapon }
    case 'reload':
      return { type: 'reload', weapon, phase: event.phase, ...(event.phase === 'start' ? { kind: event.kind, ...durationOf(phase, 'reload'), ...(event.rounds ? { rounds: event.rounds } : {}) } : {}) }
    case 'reload_stage':
      return { type: 'stage', weapon, stage: event.stage }
    case 'feed':
      return { type: 'feed', weapon }
    case 'cycle':
      return { type: 'cycle', weapon, phase: event.phase, ...(event.phase === 'start' ? durationOf(phase, 'cycle') : {}) }
    case 'empty':
      return { type: 'empty', weapon }
    case 'mode':
      return { type: 'mode', weapon, mode: event.mode }
    case 'fault':
      return { type: 'fault', weapon, fault: event.fault }
    case 'clear':
      return { type: 'clear', weapon, fault: event.fault, phase: event.phase, ...(event.phase === 'start' ? durationOf(phase, 'clear') : {}) }
    case 'safety':
      return { type: 'safety', weapon, on: event.on }
    case 'hammer':
      return { type: 'hammer', weapon, cocked: event.cocked }
    case 'cook':
      return { type: 'cook', weapon, phase: event.phase, fuse: event.fuse }
    case 'attachment':
      return { type: 'attachment', weapon, action: event.action, attachment: event.id, mount: event.mount, ...(event.action === 'break' ? {} : durationOf(phase, 'fit')) }
    case 'toggle':
      return { type: 'toggle', weapon, attachment: event.id, on: event.on }
    case 'stock':
      return { type: 'stock', weapon, state: event.state, kind: event.kind, ...durationOf(phase, 'stock') }
    case 'underbarrel':
      return { type: 'underbarrel', weapon, on: event.on, ...durationOf(phase, 'switch') }
    default:
      return null
  }
}

/** What the host lends a module of its ground and liquids: each bowl a blow digs (`onCrater`, its floor as deep as the column is now) and a tap it opens (`addTap`). */
export const groundHostOf = (ground: KitWorldGround, fluids: FluidWorld): Required<Pick<ModuleHost, 'onCrater' | 'addTap'>> => ({
  onCrater: (listener) =>
    ground.on('blow', (result) => {
      if (result.radius <= 0) return
      const crater: GroundLoss = { x: result.point[0], z: result.point[2], radius: result.radius, depth: result.totalDepth, source: 'crater' }
      listener(crater)
    }),
  addTap: (tap) => {
    const id = fluids.addTap({ id: tap.id, position: [...tap.position], ...(tap.direction ? { direction: [...tap.direction] } : {}), liquid: tap.liquid, rate: tap.rate })
    return () => fluids.removeTap(id)
  },
})
