import type { ActiveEmitter } from '@adatechnology/game-interactables'

import type { ParticleEffects } from './routed-particles'

/** The effects of the host's fire (`game-vfx`): flames with embers, and the smoke alone. */
const FIRE_EFFECT = 'volumetric_fire'
const SMOKE_EFFECT = 'volumetric_smoke'
/** Half width of the fire or the smoke plume, as a share of the emitter's size. */
const RADIUS_PER_SIZE = 0.5
/** Puffs of smoke per second at full intensity, and how long the host's fire is told to last (the emitter ends it). */
const SMOKE_RATE = 1.2
/** Grey of the smoke of a household fire (`0xRRGGBB`): the SDK's default is soot black, the smoke of a burning part. */
const SMOKE_COLOR = 0x9a958f
/** Radius of the plume of smoke, per metre of the emitter's size, against the radius of the SDK's smallest puff (0.6 m) and what each metre of the fire's radius adds. */
const PLUME_PER_SIZE = 0.8
const PUFF_BASE = 0.6
const PUFF_PER_RADIUS = 0.3
const CEILING_SECONDS = 3600
/** An emitter that moved farther than this (m) relights its fire where it now stands. */
const MOVE_TOLERANCE = 0.05

interface Lit {
  handle: unknown
  readonly pos: readonly [number, number, number]
  seen: boolean
}

/** Whether the host draws this kind itself, as one lasting fire per emitter, instead of one sprite per particle. */
export const isSustainedKind = (kind: ActiveEmitter['kind']): boolean => kind === 'fire' || kind === 'smoke'

/**
 * One lasting fire (or plume of smoke) of the host's effects world per burning emitter: the flames and smoke are the SDK's, the ones a burning part gives off, never
 * a cloud of glowing dots. Lit when the emitter burns, moved when it moves, put out when it stops.
 */
export class SustainedFires {
  private readonly lit = new Map<string, Lit>()

  constructor(private readonly effects: () => ParticleEffects | undefined) {}

  /** Starts a frame: what no `burn` of it asks for ends at `settle`. */
  begin(): void {
    for (const fire of this.lit.values()) fire.seen = false
  }

  burn(emitter: ActiveEmitter): void {
    const sink = this.effects()
    if (!sink) return
    const key = `${emitter.object}:${emitter.id}`
    const known = this.lit.get(key)
    if (known && !this.moved(known, emitter)) {
      known.seen = true
      return
    }
    if (known) this.end(key, known)
    const k = Math.min(1, emitter.intensity)
    const radius = (emitter.size > 0 ? emitter.size : 0.2) * RADIUS_PER_SIZE
    const smoke = emitter.kind === 'smoke'
    // the household's smoke emitter gives the smoke: the fire it burns from gives none of its own
    const plume = (PLUME_PER_SIZE * (emitter.size > 0 ? emitter.size : 0.2)) / (PUFF_BASE + PUFF_PER_RADIUS * radius)
    const values: Record<string, number> = smoke ? { radius, life: CEILING_SECONDS, smoke: SMOKE_RATE * k, smokeScale: plume, smokeHeat: 0, smokeColor: SMOKE_COLOR } : { radius, life: CEILING_SECONDS, smoke: 0 }
    const handle = sink.play({ effect: smoke ? SMOKE_EFFECT : FIRE_EFFECT, point: [emitter.pos[0], emitter.pos[1], emitter.pos[2]], values })
    // a host that does not know the effect answers `null`: it is not asked again every frame, only when the emitter moves
    this.lit.set(key, { handle, pos: [emitter.pos[0], emitter.pos[1], emitter.pos[2]], seen: true })
  }

  /** Ends the fires no emitter asked for since `begin`. */
  settle(): void {
    for (const [key, fire] of this.lit) if (!fire.seen) this.end(key, fire)
  }

  clear(): void {
    for (const [key, fire] of this.lit) this.end(key, fire)
  }

  private moved(fire: Lit, emitter: ActiveEmitter): boolean {
    return Math.hypot(fire.pos[0] - emitter.pos[0], fire.pos[1] - emitter.pos[1], fire.pos[2] - emitter.pos[2]) > MOVE_TOLERANCE
  }

  private end(key: string, fire: Lit): void {
    if (fire.handle !== null && fire.handle !== undefined) this.effects()?.stop?.(fire.handle)
    this.lit.delete(key)
  }
}
