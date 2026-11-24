import type { DistributionSpec, PoleOptions } from './poles'
import type { UrbanBuilder } from './scene'

/** A point in the world, metres. */
export type WirePoint = readonly [number, number, number]

/** Where each conductor of a power line rests on one distribution pole, in the world. */
export type PoleAttachments = {
  /** The three medium-voltage phases, on the pin insulators of the crossarm. */
  readonly mediumVoltage: readonly WirePoint[]
  /** The low-voltage secondary, one per spool of the rack, neutral first (the top). */
  readonly lowVoltage: readonly WirePoint[]
  /** The telecom cable's clamp. */
  readonly telecom: WirePoint
  /** The eye bolts a house's drop leaves from: the road face and the field face, at the rack's lowest spool. */
  readonly drop: { readonly road: WirePoint; readonly field: WirePoint }
  /** With a transformer: its leads, from each bushing up to its phase and from the drum to the rack (two points per lead). */
  readonly leads: { readonly mediumVoltage: readonly WirePoint[]; readonly lowVoltage: readonly WirePoint[] }
}

/** Where the conductors rest on a distribution pole placed with `o` (its spec is `concrete_distribution`'s, or a pack's of the same shape). */
export function poleAttachmentsOf(spec: DistributionSpec, o: Pick<PoleOptions, 'x' | 'z' | 'ry' | 'transformer'>): PoleAttachments {
  const ry = o.ry ?? 0
  const at = (x: number, y: number, z = 0): WirePoint => [o.x + x * Math.cos(ry) + z * Math.sin(ry), y, o.z - x * Math.sin(ry) + z * Math.cos(ry)]
  const phaseY = spec.crossarm.y + spec.crossarm.height + spec.insulators.height
  const mediumVoltage = spec.insulators.at.map((x) => at(x, phaseY))
  const conductorX = spec.rack.x - spec.rack.width - spec.rack.spool.radius * 2
  const lowVoltage = spec.rack.levels.map((y) => at(conductorX, y))
  const t = spec.transformer
  const bushings = [-0.18, 0, 0.18].map((z) => at(t.x, t.y + t.height + t.bushing.height, z))
  const leads = o.transformer
    ? {
        mediumVoltage: bushings.flatMap((bushing, index) => [bushing, mediumVoltage[index] as WirePoint]),
        lowVoltage: lowVoltage.flatMap((point) => [at(t.x + t.radius * 0.7, t.y + 0.1), point]),
      }
    : { mediumVoltage: [], lowVoltage: [] }
  return { mediumVoltage, lowVoltage, telecom: at(spec.telecom.x - 0.05, spec.telecom.y), drop: { road: at(spec.drop.road, spec.drop.y), field: at(spec.drop.field, spec.drop.y) }, leads }
}

/** The eye bolt a drop to `target` leaves from: the face of the pole turned toward it (a drop never crosses the mast). */
export function dropPointOf(attachments: PoleAttachments, target: readonly [number, number]): WirePoint {
  const { road, field } = attachments.drop
  const distance = (point: WirePoint): number => Math.hypot(point[0] - target[0], point[2] - target[1])
  return distance(road) <= distance(field) ? road : field
}

/** How much each kind of conductor hangs at mid-span, metres per metre of span: tight aluminium phases, the heavier secondary, the slack telecom cable. */
export type PowerLineSag = { readonly mediumVoltage: number; readonly lowVoltage: number; readonly telecom: number }

export type PowerLineOptions = {
  /** Default `POWER_LINE_DEFAULTS.sag` (about 25, 40 and 50 cm over a 32 m span). */
  readonly sag?: Partial<PowerLineSag>
  /** Straight pieces a span is drawn with. Default 10. */
  readonly pieces?: number
  readonly colors?: Partial<{ readonly mediumVoltage: number; readonly lowVoltage: number; readonly telecom: number }>
  /** Draw the telecom cable. Default true. */
  readonly telecom?: boolean
}

export const POWER_LINE_DEFAULTS = {
  sag: { mediumVoltage: 0.008, lowVoltage: 0.012, telecom: 0.016 },
  pieces: 10,
  colors: { mediumVoltage: 0xa4aab0, lowVoltage: 0x1e1f21, telecom: 0x141414 },
} as const

/** The low point of a span between `a` and `b` hanging `sag` metres under their chord at the middle (a parabola, the catenary of a tight conductor). */
export function spanPoint(a: WirePoint, b: WirePoint, sag: number, t: number): WirePoint {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
}

/** The pieces of one span from `a` to `b` (two points per piece). */
export function spanSegments(a: WirePoint, b: WirePoint, sag: number, pieces: number): WirePoint[] {
  const points: WirePoint[] = []
  for (let index = 0; index < pieces; index++) points.push(spanPoint(a, b, sag, index / pieces), spanPoint(a, b, sag, (index + 1) / pieces))
  return points
}

/** The wires of a power line by kind, two points per piece: what `drawPowerLines` hands the builder. */
export type PowerLineWires = { mediumVoltage: WirePoint[]; lowVoltage: WirePoint[]; telecom: WirePoint[] }

/**
 * The spans of the power lines: each run is the poles of one line in order along it, and every conductor runs from its place on one pole to the same place on the next (phase to phase,
 * spool to spool), sagging by its span's length; the transformers' leads join the same kinds. Pure: the same runs give the same wires.
 */
export function powerLineWiresOf(runs: readonly (readonly PoleAttachments[])[], options: PowerLineOptions = {}): PowerLineWires {
  const sag = { ...POWER_LINE_DEFAULTS.sag, ...options.sag }
  const pieces = options.pieces ?? POWER_LINE_DEFAULTS.pieces
  const wires: PowerLineWires = { mediumVoltage: [], lowVoltage: [], telecom: [] }
  const join = (into: WirePoint[], from: readonly WirePoint[], to: readonly WirePoint[], perMetre: number): void => {
    from.forEach((a, index) => {
      const b = to[index]
      if (b) into.push(...spanSegments(a, b, perMetre * Math.hypot(b[0] - a[0], b[2] - a[2]), pieces))
    })
  }
  for (const run of runs) {
    run.forEach((pole, index) => {
      wires.mediumVoltage.push(...pole.leads.mediumVoltage)
      wires.lowVoltage.push(...pole.leads.lowVoltage)
      const next = run[index + 1]
      if (!next) return
      join(wires.mediumVoltage, pole.mediumVoltage, next.mediumVoltage, sag.mediumVoltage)
      join(wires.lowVoltage, pole.lowVoltage, next.lowVoltage, sag.lowVoltage)
      if (options.telecom !== false) join(wires.telecom, [pole.telecom], [next.telecom], sag.telecom)
    })
  }
  return wires
}

/** Draws the spans of the power lines (`powerLineWiresOf`) as at most three parts, one per kind of conductor: the whole network costs three draw calls. */
export function drawPowerLines(b: UrbanBuilder, runs: readonly (readonly PoleAttachments[])[], options: PowerLineOptions = {}): PowerLineWires {
  const wires = powerLineWiresOf(runs, options)
  const colors = { ...POWER_LINE_DEFAULTS.colors, ...options.colors }
  const copy = (points: readonly WirePoint[]): [number, number, number][] => points.map((point) => [point[0], point[1], point[2]])
  b.wires(copy(wires.mediumVoltage), colors.mediumVoltage)
  b.wires(copy(wires.lowVoltage), colors.lowVoltage)
  b.wires(copy(wires.telecom), colors.telecom)
  return wires
}
