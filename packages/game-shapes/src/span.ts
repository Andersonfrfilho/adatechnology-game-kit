/**
 * Pure catenary + elastic tension solver for a wire/cable strung between two movable anchors (`from` and `to`).
 * Lives in `game-shapes` (L1) so `game-interactables*` and `game-urban*` share one canonical physics/geometry rule.
 */
export type SpanPoint = [number, number, number]
export type SpanVec3 = readonly [number, number, number]

const GRAVITY = 9.81
const SHAPE_STEPS = 60
const VERTICAL_SPAN = 1e-4

/** Conductor material properties in SI units (`MaterialDef.tension` + `density` from game-destruction). */
export type SpanMaterial = {
  /** kg/m³ of the conductor. */
  readonly density: number
  /** Modulus of elasticity, GPa. */
  readonly elasticGPa: number
  /** Ultimate tensile strength, MPa. */
  readonly ultimateMPa: number
}

/** A wire/cable strung between two points. */
export type Span = {
  /** Length of the wire as it was strung, metres. */
  readonly length: number
  /** Cross-section that carries the pull, m² (the conductors, not the insulation). */
  readonly section: number
  readonly material: SpanMaterial
}

/** Where a span's ends are and how it is sampled. */
export type SolveSpanParams = {
  readonly span: Span
  readonly from: SpanVec3
  readonly to: SpanVec3
  /** Points along the wire, both ends included (default 16). */
  readonly segments?: number
  /** Height of the ground under a point (x, z): the wire lies on it where it would hang lower. */
  readonly ground?: (x: number, z: number) => number
  /** How far above the ground the wire's axis lies (its radius). */
  readonly clearance?: number
}

/** The shape a span takes, the scalar & 3D vector pulls on its ends, and whether it snaps. */
export type SpanShape = {
  readonly points: SpanPoint[]
  /** The larger pull at an end, newtons. */
  readonly tension: number
  /** Tension magnitude at `from`, newtons. */
  readonly pullFrom: number
  /** Tension magnitude at `to`, newtons. */
  readonly pullTo: number
  /** 3D tension force vector exerted by the wire on `from`, newtons. */
  readonly forceFrom: SpanPoint
  /** 3D tension force vector exerted by the wire on `to`, newtons. */
  readonly forceTo: SpanPoint
  /** Pulled straight past its strung length. */
  readonly taut: boolean
  /** The end where the stress passed the material's strength, else null. */
  readonly snaps: 'from' | 'to' | null
}

/** Length of a polyline. */
export function polylineLength(points: readonly SpanVec3[]): number {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1], points[i]![2] - points[i - 1]![2])
  }
  return length
}

/** z with sinh(z) / z = ratio (ratio >= 1): the half span over the catenary's parameter. */
function shapeOf(ratio: number): number {
  let low = 1e-9
  let high = 1
  while (Math.sinh(high) / high < ratio && high < 700) high *= 2
  for (let i = 0; i < SHAPE_STEPS; i++) {
    const mid = (low + high) / 2
    if (Math.sinh(mid) / mid < ratio) low = mid
    else high = mid
  }
  return (low + high) / 2
}

/** The breaking pull of a span, newtons. */
export function spanStrength(span: Span): number {
  return span.material.ultimateMPa * 1e6 * span.section
}

type EndPulls = {
  readonly points: SpanPoint[]
  readonly pullFrom: number
  readonly pullTo: number
  readonly forceFrom: SpanPoint
  readonly forceTo: SpanPoint
}

function straight(params: SolveSpanParams, count: number, weight: number, chord: number): EndPulls {
  const { span, from, to } = params
  const pull = span.material.elasticGPa * 1e9 * span.section * ((chord - span.length) / span.length)
  const dx = to[0] - from[0]
  const rise = to[1] - from[1]
  const dz = to[2] - from[2]
  const inv = chord > 1e-9 ? 1 / chord : 0
  const ux = dx * inv
  const uy = rise * inv
  const uz = dz * inv
  const points = Array.from({ length: count }, (_, i): SpanPoint => {
    const t = i / (count - 1)
    return [from[0] + dx * t, from[1] + rise * t, from[2] + dz * t]
  })
  const pullFrom = pull + (weight * (span.length - rise)) / 2
  const pullTo = pull + (weight * (span.length + rise)) / 2
  return {
    points,
    pullFrom,
    pullTo,
    forceFrom: [ux * pullFrom, uy * pullFrom, uz * pullFrom],
    forceTo: [-ux * pullTo, -uy * pullTo, -uz * pullTo],
  }
}

function loop(params: SolveSpanParams, count: number, weight: number): EndPulls {
  const { span, from, to } = params
  const bottom = (from[1] + to[1] - span.length) / 2
  const down = Math.max(0, from[1] - bottom)
  const up = Math.max(0, to[1] - bottom)
  const points = Array.from({ length: count }, (_, i): SpanPoint => {
    const s = (i / (count - 1)) * span.length
    return s <= down ? [from[0], from[1] - s, from[2]] : [to[0], bottom + (s - down), to[2]]
  })
  const pullFrom = weight * down
  const pullTo = weight * up
  return {
    points,
    pullFrom,
    pullTo,
    forceFrom: [0, -pullFrom, 0],
    forceTo: [0, -pullTo, 0],
  }
}

function hanging(params: SolveSpanParams, count: number, weight: number, across: number): EndPulls {
  const { span, from, to } = params
  const dx = to[0] - from[0]
  const rise = to[1] - from[1]
  const dz = to[2] - from[2]
  const c = across / (2 * shapeOf(Math.sqrt(span.length * span.length - rise * rise) / across))
  const x0 = across / 2 - c * Math.atanh(rise / span.length)
  const base = Math.cosh(-x0 / c)
  const points = Array.from({ length: count }, (_, i): SpanPoint => {
    const t = i / (count - 1)
    return [from[0] + dx * t, from[1] + c * (Math.cosh((across * t - x0) / c) - base), from[2] + dz * t]
  })
  const hForce = weight * c
  const ux = dx / across
  const uz = dz / across
  const pullFrom = hForce * base
  const pullTo = hForce * Math.cosh((across - x0) / c)
  const fyFrom = hForce * Math.sinh(-x0 / c)
  const fyTo = -hForce * Math.sinh((across - x0) / c)
  return {
    points,
    pullFrom,
    pullTo,
    forceFrom: [hForce * ux, fyFrom, hForce * uz],
    forceTo: [-hForce * ux, fyTo, -hForce * uz],
  }
}

/** Solves the catenary/stretch shape of a span between `from` and `to`, end tensions and snap condition. */
export function solveSpan(params: SolveSpanParams): SpanShape {
  const { span, from, to } = params
  const count = Math.max(2, Math.floor(params.segments ?? 16))
  const weight = span.material.density * span.section * GRAVITY
  const across = Math.hypot(to[0] - from[0], to[2] - from[2])
  const chord = Math.hypot(across, to[1] - from[1])
  const taut = chord >= span.length
  const shape = taut ? straight(params, count, weight, chord) : across < VERTICAL_SPAN ? loop(params, count, weight) : hanging(params, count, weight, across)
  const ground = params.ground
  if (ground) for (const p of shape.points) p[1] = Math.max(p[1], ground(p[0], p[2]) + (params.clearance ?? 0))
  const tension = Math.max(shape.pullFrom, shape.pullTo)
  const snaps = tension > spanStrength(span) ? (shape.pullFrom >= shape.pullTo ? 'from' : 'to') : null
  return {
    points: shape.points,
    tension,
    pullFrom: shape.pullFrom,
    pullTo: shape.pullTo,
    forceFrom: shape.forceFrom,
    forceTo: shape.forceTo,
    taut,
    snaps,
  }
}

/** A wire hung by one end, the other loose: what a snapped span leaves on the end that held. */
export type HangTailParams = {
  readonly anchor: SpanVec3
  readonly length: number
  /** The way the loose end lies along the ground (horizontal; default +x). */
  readonly toward?: SpanVec3
  readonly segments?: number
  readonly ground?: (x: number, z: number) => number
  readonly clearance?: number
}

/** Straight down from its anchor to the ground, and the rest of its length lying along the ground toward `toward`. */
export function hangTail(params: HangTailParams): SpanPoint[] {
  const { anchor, length } = params
  const count = Math.max(2, Math.floor(params.segments ?? 16))
  const clearance = params.clearance ?? 0
  const floorAt = (x: number, z: number): number => (params.ground ? params.ground(x, z) + clearance : -Infinity)
  const drop = Math.max(0, Math.min(length, anchor[1] - floorAt(anchor[0], anchor[2])))
  const toward = params.toward ?? [1, 0, 0]
  const flat = Math.hypot(toward[0], toward[2]) || 1
  return Array.from({ length: count }, (_, i): SpanPoint => {
    const s = (i / (count - 1)) * length
    if (s <= drop) return [anchor[0], anchor[1] - s, anchor[2]]
    const x = anchor[0] + (toward[0] / flat) * (s - drop)
    const z = anchor[2] + (toward[2] / flat) * (s - drop)
    return [x, Math.max(anchor[1] - drop, floorAt(x, z)), z]
  })
}
