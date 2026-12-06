import type { Vec3 } from './destruction'
import type { EffectPose } from './effects'

/** The effects of the host's fire (`game-vfx`): flames with embers, and the smoke alone. */
export const SUSTAINED_FIRE_EFFECT = 'volumetric_fire'
export const SUSTAINED_SMOKE_EFFECT = 'volumetric_smoke'

/** Half width of the fire or the smoke plume, as a share of the source's size. */
const RADIUS_PER_SIZE = 0.5
/** Puffs of smoke per second at full intensity. */
const SMOKE_RATE = 1.2
/** What makes a smoke: water boiling off (a radiator, a kettle), oil burning (a hurt engine), or a fire (wood, fuel, a burning part). */
export const SmokeCause = { STEAM: 'steam', OIL: 'oil', FIRE: 'fire' } as const
export type SmokeCause = (typeof SmokeCause)[keyof typeof SmokeCause]

/** The colour of a smoke by its cause (`0xRRGGBB`), one table for every package that lights a smoke: steam white, oil black, a fire's smoke dark grey. */
export const SMOKE_COLOR_OF_CAUSE: Readonly<Record<SmokeCause, number>> = { [SmokeCause.STEAM]: 0xe2e6e8, [SmokeCause.OIL]: 0x1b1b1c, [SmokeCause.FIRE]: 0x55595c }
/** Radius of the plume of smoke, per metre of the source's size, against the radius of the SDK's smallest puff (0.6 m) and what each metre of the fire's radius adds. */
const PLUME_PER_SIZE = 0.8
const PUFF_BASE = 0.6
const PUFF_PER_RADIUS = 0.3
const CEILING_SECONDS = 3600
/** A source that moved farther than this (m) relights its fire where it now stands (a source with `track` is followed by the host instead). */
const MOVE_TOLERANCE = 0.05
/** A source whose intensity changed by more than this relights, so the plume follows how hard it burns. */
const INTENSITY_TOLERANCE = 0.25
const FALLBACK_SIZE = 0.2

/** What a lasting fire asks the host's effects world: `EffectSink` of this package fits, and so does every package's structural copy of it. */
export interface SustainedFireSink {
  play(request: { readonly effect: string; readonly point: Vec3; readonly values: Readonly<Record<string, number>>; readonly track?: () => EffectPose | null }): unknown
  stop?(handle: unknown): void
}

/** One thing that burns or smokes, asked every frame it keeps burning. */
export interface SustainedSource {
  /** Identifies the source from frame to frame (`object:id`); built by the caller, so a frame that asks nothing new allocates nothing here. */
  readonly key: string
  readonly kind: 'fire' | 'smoke'
  /** Where it burns, in the world. A source with `track` may change it in place every frame: the host moves the fire with it. */
  readonly pos: Vec3
  /** Across, metres: the fire's and the plume's width follow it. */
  readonly size: number
  /** 0 to 1: how hard it smokes. */
  readonly intensity: number
  /** What makes the smoke (default a fire): its colour is `SMOKE_COLOR_OF_CAUSE` of it, for the plume and for a fire's own smoke. */
  readonly smokeCause?: SmokeCause
  /** The colour of the puffs, `0xRRGGBB`, when it is none of the causes' (default: the colour of `smokeCause`). */
  readonly smokeColor?: number
  /** Fire only: puffs of smoke a second the flames give off themselves, with the SDK's soot (default 0: a smoke source of its own gives it). */
  readonly ownSmoke?: number
  /** Smoke only: multiplies the plume's width (default 1). */
  readonly smokeScale?: number
  /** Seconds it burns before the SDK's fire dies down by itself (default: until the source stops asking). */
  readonly life?: number
  /** The host follows this pose every frame while the fire lives, so a source that moves is not relit. */
  readonly track?: () => EffectPose | null
}

interface Lit {
  handle: unknown
  readonly pos: [number, number, number]
  intensity: number
  seen: boolean
}

/**
 * One lasting fire (or plume of smoke) of the host's effects world per burning source: the flames and smoke are the SDK's, the ones a burning part gives off, never
 * a cloud of glowing dots. Lit when the source burns, moved when it moves, put out when it stops asking.
 */
export class SustainedFires {
  private readonly lit = new Map<string, Lit>()
  // `forEach` with callbacks made once: a frame that lights and ends nothing allocates nothing here
  private readonly forget = (fire: Lit): void => {
    fire.seen = false
  }
  private readonly endUnseen = (fire: Lit, key: string): void => {
    if (!fire.seen) this.end(key, fire)
  }
  private readonly endAll = (fire: Lit, key: string): void => this.end(key, fire)

  constructor(private readonly effects: () => SustainedFireSink | undefined) {}

  /** Starts a frame: what no `burn` of it asks for ends at `settle`. */
  begin(): void {
    this.lit.forEach(this.forget)
  }

  burn(source: SustainedSource): void {
    const sink = this.effects()
    if (!sink) return
    const known = this.lit.get(source.key)
    if (known && !this.changed(known, source)) {
      known.seen = true
      return
    }
    if (known) this.end(source.key, known)
    const handle = sink.play({
      effect: source.kind === 'smoke' ? SUSTAINED_SMOKE_EFFECT : SUSTAINED_FIRE_EFFECT,
      point: [source.pos[0], source.pos[1], source.pos[2]],
      values: this.valuesOf(source),
      ...(source.track ? { track: source.track } : {}),
    })
    // a host that does not know the effect answers `null`: it is not asked again every frame, only when the source moves
    this.lit.set(source.key, { handle, pos: [source.pos[0], source.pos[1], source.pos[2]], intensity: source.intensity, seen: true })
  }

  /** Ends the fires no source asked for since `begin`. */
  settle(): void {
    this.lit.forEach(this.endUnseen)
  }

  clear(): void {
    this.lit.forEach(this.endAll)
  }

  private valuesOf(source: SustainedSource): Record<string, number> {
    const size = source.size > 0 ? source.size : FALLBACK_SIZE
    const radius = size * RADIUS_PER_SIZE
    const life = source.life ?? CEILING_SECONDS
    const smokeColor = source.smokeColor ?? SMOKE_COLOR_OF_CAUSE[source.smokeCause ?? SmokeCause.FIRE]
    if (source.kind === 'fire') return { radius, life, smoke: source.ownSmoke ?? 0, smokeColor }
    // the household's smoke emitter gives the smoke: the fire it burns from gives none of its own
    const plume = ((PLUME_PER_SIZE * size) / (PUFF_BASE + PUFF_PER_RADIUS * radius)) * (source.smokeScale ?? 1)
    return { radius, life, smoke: SMOKE_RATE * Math.min(1, source.intensity), smokeScale: plume, smokeHeat: 0, smokeColor }
  }

  private changed(fire: Lit, source: SustainedSource): boolean {
    if (Math.abs(fire.intensity - source.intensity) > INTENSITY_TOLERANCE) return true
    if (source.track) return false
    return Math.hypot(fire.pos[0] - source.pos[0], fire.pos[1] - source.pos[1], fire.pos[2] - source.pos[2]) > MOVE_TOLERANCE
  }

  private end(key: string, fire: Lit): void {
    if (fire.handle !== null && fire.handle !== undefined) this.effects()?.stop?.(fire.handle)
    this.lit.delete(key)
  }
}
