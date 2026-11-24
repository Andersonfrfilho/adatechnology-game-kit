import { flickerPhaseOf } from './lamps'
import type { UrbanBuilder } from './scene'
import type { PartStyle } from './types'

/** The pole that carries the lamp: a tapered cylinder. */
export type MastSpec = { radiusTop: number; radiusBottom: number; height: number; color: number; segments?: number; style?: PartStyle }
/** A bar or a box of the pole, placed by its base `y`. `reach` is how far from the mast its centre sits. */
export type BarSpec = { reach: number; y: number; width: number; height: number; depth: number; color: number }
/** The box of a lamp head: its colour is the lens, lit or unlit. */
export type LampSpec = { reach: number; y: number; width: number; height: number; depth: number }
/** Colour of the lamp lens when the lamp is on (it glows) and when it is off. */
export type LensSpec = { lit: number; unlit: number }
/** The real light a lamp that is on may get from the budget. `reach` moves it along the arm. */
export type LampLightSpec = { color: number; intensity: number; distance: number; y: number; reach?: number; z?: number }

/** Double arm with two LED heads (the avenue pole of the downtown pattern). */
export type DoubleArmSpec = { mast: MastSpec; arm: BarSpec; lamp: LampSpec; lens: LensSpec; light: LampLightSpec }
/** Concrete pole with one arm and a sodium lamp, with an optional transformer drum. */
export type SingleArmSpec = {
  mast: MastSpec
  arm: BarSpec
  lamp: LampSpec
  lens: LensSpec
  light: LampLightSpec
  transformer: { offset: number; y: number; radius: number; height: number; color: number; segments: number }
}
/** Short iron post with a lantern box and a pointed cap. */
export type LanternSpec = { mast: MastSpec; lamp: LampSpec; cap: { y: number; radius: number; height: number; color: number; segments: number }; lens: LensSpec; light: LampLightSpec }
/** Wooden pole with a crossarm and a hanging lamp. */
export type CrossarmSpec = { mast: MastSpec; arm: BarSpec; lamp: LampSpec; lens: LensSpec; light: LampLightSpec }
/**
 * Concrete distribution pole of a Brazilian street (NBR 8451 class, 10.5 m out of the ground), every number in the pole's frame: +x reaches over the road (the turned `ry`), z runs along
 * the street. At the top a crossarm across the street with three pin insulators carrying the medium-voltage phases; under it the transformer on its bracket (when asked); lower, the
 * low-voltage secondary on a vertical rack of spool insulators on the field side; under the rack the street light's arm over the road; lowest, the telecom clamp.
 */
export type DistributionSpec = {
  mast: MastSpec
  /** The crossarm, its centre `reach` from the mast. */
  crossarm: BarSpec
  /** Pin insulators on the crossarm: `at` their x, their `height` over its top; a phase rests on each one's top. */
  insulators: { at: readonly number[]; radius: number; height: number; color: number }
  /** The secondary rack: a strap on the mast's field face (`x`, its own `width` out of the mast) and one spool per conductor at `levels` (neutral first, at the top); a conductor rests on the spool's outer side (`x - spool.radius * 2`). */
  rack: { x: number; width: number; depth: number; color: number; levels: readonly number[]; spool: { radius: number; height: number; color: number } }
  /** The pole-mounted transformer: a drum on the field side (`x`), its base at `y`, with three bushings on its lid. */
  transformer: { x: number; y: number; radius: number; height: number; color: number; segments: number; bushing: { radius: number; height: number; color: number } }
  /** Where a drop leaves the pole for a house: on the eye bolt of the road face (`road`) or of the field face (`field`), at `y`, the lowest spool of the rack. */
  drop: { y: number; road: number; field: number }
  /** The telecom cable's clamp on the field face. */
  telecom: { x: number; y: number }
  arm: BarSpec
  lamp: LampSpec
  lens: LensSpec
  light: LampLightSpec
}
/** Four-legged tower with a deck and a row of floodlights. */
export type FloodTowerSpec = {
  legs: { offset: number; height: number; size: number; color: number }
  deck: BarSpec
  heads: { count: number; start: number; spacing: number; y: number; z: number; width: number; height: number; depth: number }
  lens: LensSpec
  light: LampLightSpec
}

/** What a game says when it places a pole. */
export type PoleOptions = {
  x: number
  z: number
  /** Lit lamp (glowing lens and, while the budget lasts, a real light). Default true. */
  on?: boolean
  /**
   * Turns the whole pole about y (radians, as three.js turns an object): its arm, lamp and light leave the mast along the turned +x, so a pole by a street running along x reaches over
   * the road with `ry = ±π/2`. Default 0 (the arm along +x).
   */
  ry?: number
  /** The real light flickers (a failing lamp). */
  flicker?: boolean
  /** Which way the arm points along the turned x, 1 or -1 (single arm). Default 1. */
  dir?: number
  /** Adds the transformer drum (single arm). */
  transformer?: boolean
}

/** Draws a pole from its `spec`. Declared as a method so the registry can hold each builder with its own spec type (the `PoleDef` names the builder that reads its spec). */
export type PoleShapeBuilder<TSpec extends object = object> = { build(b: UrbanBuilder, spec: TSpec, o: PoleOptions): void }['build']

export type PoleDef = {
  id: string
  /** Key of the shape builder that reads `spec`. */
  shape: string
  spec: object
}

const on = (o: PoleOptions): boolean => o.on ?? true
/** The lens of a lamp: glowing when on, and a failing lamp's lens flickers on the phase of its light. */
const lensOf = (o: PoleOptions, parent?: number): { emissive: boolean; parent?: number; flickerPhase?: number } => ({
  emissive: on(o),
  ...(parent === undefined ? {} : { parent }),
  ...(on(o) && o.flicker ? { flickerPhase: flickerPhaseOf(o.x, o.z) } : {}),
})

/** A point `reach` metres from the mast along the pole's turned +x (`ry` about y, as three.js turns an object: +x goes to (cos ry, -sin ry)). */
const along = (o: PoleOptions, reach: number): { x: number; z: number } => ({ x: o.x + reach * Math.cos(o.ry ?? 0), z: o.z - reach * Math.sin(o.ry ?? 0) })

function drawMast(b: UrbanBuilder, mast: MastSpec, x: number, z: number, parent = -1): void {
  b.cylinder(x, 0, z, mast.radiusTop, mast.radiusBottom, mast.height, mast.color, parent, mast.segments, mast.style)
}

function spendLight(b: UrbanBuilder, light: LampLightSpec, x: number, z: number, o: PoleOptions): void {
  const ry = o.ry ?? 0
  const [reach, side] = [light.reach ?? 0, light.z ?? 0]
  if (on(o) && b.lights.take()) b.light({ x: x + reach * Math.cos(ry) + side * Math.sin(ry), y: light.y, z: z - reach * Math.sin(ry) + side * Math.cos(ry), color: light.color, intensity: light.intensity, distance: light.distance, flicker: o.flicker ?? false, ...(o.flicker ? { flickerPhase: flickerPhaseOf(o.x, o.z) } : {}) })
}

const doubleArm: PoleShapeBuilder = (b, spec: DoubleArmSpec, o) => {
  const group = b.group(o.x, 0, o.z, o.ry ?? 0)
  drawMast(b, spec.mast, 0, 0, group)
  for (const side of [-1, 1]) {
    b.box(side * spec.arm.reach, spec.arm.y, 0, spec.arm.width, spec.arm.height, spec.arm.depth, spec.arm.color, { parent: group })
    b.box(side * spec.lamp.reach, spec.lamp.y, 0, spec.lamp.width, spec.lamp.height, spec.lamp.depth, on(o) ? spec.lens.lit : spec.lens.unlit, lensOf(o, group))
  }
  spendLight(b, spec.light, o.x, o.z, { ...o, ry: 0 })
}

const singleArm: PoleShapeBuilder = (b, spec: SingleArmSpec, o) => {
  const dir = o.dir ?? 1
  const ry = o.ry ?? 0
  const arm = along(o, dir * spec.arm.reach)
  const lamp = along(o, dir * spec.lamp.reach)
  const drum = along(o, -dir * spec.transformer.offset)
  drawMast(b, spec.mast, o.x, o.z)
  b.box(arm.x, spec.arm.y, arm.z, spec.arm.width, spec.arm.height, spec.arm.depth, spec.arm.color, { ry })
  b.box(lamp.x, spec.lamp.y, lamp.z, spec.lamp.width, spec.lamp.height, spec.lamp.depth, on(o) ? spec.lens.lit : spec.lens.unlit, { ...lensOf(o), ry })
  if (o.transformer) b.cylinder(drum.x, spec.transformer.y, drum.z, spec.transformer.radius, spec.transformer.radius, spec.transformer.height, spec.transformer.color, -1, spec.transformer.segments)
  spendLight(b, { ...spec.light, reach: dir * (spec.light.reach ?? spec.lamp.reach) }, o.x, o.z, o)
}

const lantern: PoleShapeBuilder = (b, spec: LanternSpec, o) => {
  const lamp = along(o, spec.lamp.reach)
  drawMast(b, spec.mast, o.x, o.z)
  b.box(lamp.x, spec.lamp.y, lamp.z, spec.lamp.width, spec.lamp.height, spec.lamp.depth, on(o) ? spec.lens.lit : spec.lens.unlit, { ...lensOf(o), ry: o.ry ?? 0 })
  b.cone(o.x, spec.cap.y, o.z, spec.cap.radius, spec.cap.height, spec.cap.color, -1, spec.cap.segments)
  spendLight(b, spec.light, o.x, o.z, o)
}

const crossarm: PoleShapeBuilder = (b, spec: CrossarmSpec, o) => {
  const ry = o.ry ?? 0
  const arm = along(o, spec.arm.reach)
  const lamp = along(o, spec.lamp.reach)
  drawMast(b, spec.mast, o.x, o.z)
  b.box(arm.x, spec.arm.y, arm.z, spec.arm.width, spec.arm.height, spec.arm.depth, spec.arm.color, { ry })
  b.box(lamp.x, spec.lamp.y, lamp.z, spec.lamp.width, spec.lamp.height, spec.lamp.depth, on(o) ? spec.lens.lit : spec.lens.unlit, { ...lensOf(o), ry })
  spendLight(b, { ...spec.light, reach: spec.light.reach ?? spec.lamp.reach }, o.x, o.z, o)
}

/** The distribution pole: the mast, the transformer's drum, the light's arm and head are parts; the small hardware (crossarm, insulators, rack, spools, bracket, bushings, clamp) are instanced items, so a street of poles costs a few draws more than its masts. */
const distribution: PoleShapeBuilder = (b, spec: DistributionSpec, o) => {
  const ry = o.ry ?? 0
  /** A point of the pole's frame in the world. */
  const at = (x: number, z = 0): { x: number; z: number } => ({ x: o.x + x * Math.cos(ry) + z * Math.sin(ry), z: o.z - x * Math.sin(ry) + z * Math.cos(ry) })
  const item = (x: number, y: number, z: number, width: number, height: number, depth: number, color: number): void => {
    const point = at(x, z)
    b.item(point.x, y, point.z, width, height, depth, color, ry)
  }
  drawMast(b, spec.mast, o.x, o.z)
  item(spec.crossarm.reach, spec.crossarm.y, 0, spec.crossarm.width, spec.crossarm.height, spec.crossarm.depth, spec.crossarm.color)
  const top = spec.crossarm.y + spec.crossarm.height
  const pin = spec.insulators.radius * 2
  for (const x of spec.insulators.at) item(x, top, 0, pin, spec.insulators.height, pin, spec.insulators.color)
  const { rack } = spec
  const [low, high] = [Math.min(...rack.levels), Math.max(...rack.levels)]
  item(rack.x - rack.width / 2, low - rack.spool.height, 0, rack.width, high - low + rack.spool.height * 2, rack.depth, rack.color)
  const spool = rack.spool.radius * 2
  for (const level of rack.levels) item(rack.x - rack.width - rack.spool.radius, level - rack.spool.height / 2, 0, spool, rack.spool.height, spool, rack.spool.color)
  if (o.transformer) {
    const t = spec.transformer
    const drum = at(t.x)
    b.cylinder(drum.x, t.y, drum.z, t.radius, t.radius, t.height, t.color, -1, t.segments)
    item((t.x + t.radius) / 2, t.y + t.height * 0.55, 0, Math.abs(t.x + t.radius) + 0.1, 0.08, 0.12, rack.color)
    const bushing = t.bushing.radius * 2
    for (const z of [-0.18, 0, 0.18]) item(t.x, t.y + t.height, z, bushing, t.bushing.height, bushing, t.bushing.color)
  }
  item(spec.telecom.x - 0.02, spec.telecom.y - 0.05, 0, 0.06, 0.1, 0.08, rack.color)
  const lampArm = at(spec.arm.reach)
  const lamp = at(spec.lamp.reach)
  b.box(lampArm.x, spec.arm.y, lampArm.z, spec.arm.width, spec.arm.height, spec.arm.depth, spec.arm.color, { ry })
  b.box(lamp.x, spec.lamp.y, lamp.z, spec.lamp.width, spec.lamp.height, spec.lamp.depth, on(o) ? spec.lens.lit : spec.lens.unlit, { ...lensOf(o), ry })
  spendLight(b, { ...spec.light, reach: spec.light.reach ?? spec.lamp.reach }, o.x, o.z, o)
}

const floodTower: PoleShapeBuilder = (b, spec: FloodTowerSpec, o) => {
  for (const a of [-1, 1]) for (const c of [-1, 1]) b.box(o.x + a * spec.legs.offset, 0, o.z + c * spec.legs.offset, spec.legs.size, spec.legs.height, spec.legs.size, spec.legs.color)
  b.box(o.x + spec.deck.reach, spec.deck.y, o.z, spec.deck.width, spec.deck.height, spec.deck.depth, spec.deck.color)
  for (let index = 0; index < spec.heads.count; index++) {
    b.box(o.x + spec.heads.start + index * spec.heads.spacing, spec.heads.y, o.z + spec.heads.z, spec.heads.width, spec.heads.height, spec.heads.depth, on(o) ? spec.lens.lit : spec.lens.unlit, lensOf(o))
  }
  spendLight(b, spec.light, o.x, o.z, o)
}

/** The shape builders the five default poles use; a game adds its own through `createUrban({ shapes })`. */
export const POLE_SHAPES: Readonly<Record<string, PoleShapeBuilder>> = { double_arm: doubleArm, single_arm: singleArm, lantern, crossarm, flood_tower: floodTower, distribution }

const LED: DoubleArmSpec = {
  mast: { radiusTop: 0.1, radiusBottom: 0.14, height: 9, color: 0x55595e, style: { metalness: 0.6, roughness: 0.5 } },
  arm: { reach: 0.8, y: 8.8, width: 1.6, height: 0.1, depth: 0.12, color: 0x55595e },
  lamp: { reach: 1.5, y: 8.6, width: 0.6, height: 0.12, depth: 0.3 },
  lens: { lit: 0xeef4ff, unlit: 0x3a3a3a },
  light: { color: 0xdfe8ff, intensity: 1.3, distance: 24, y: 8 },
}

const CONCRETE: SingleArmSpec = {
  mast: { radiusTop: 0.12, radiusBottom: 0.2, height: 8, color: 0x8a8a84, segments: 4 },
  arm: { reach: 0.7, y: 7.6, width: 1.4, height: 0.1, depth: 0.1, color: 0x6a6a66 },
  lamp: { reach: 1.35, y: 7.45, width: 0.5, height: 0.16, depth: 0.3 },
  lens: { lit: 0xffa040, unlit: 0x3a3a3a },
  light: { color: 0xff9a40, intensity: 1.3, distance: 20, y: 7.2 },
  transformer: { offset: 0.35, y: 6.2, radius: 0.28, height: 0.7, color: 0x5a5e62, segments: 8 },
}

const IRON: LanternSpec = {
  mast: { radiusTop: 0.06, radiusBottom: 0.12, height: 4, color: 0x1e2022, segments: 8 },
  lamp: { reach: 0, y: 4, width: 0.42, height: 0.5, depth: 0.42 },
  cap: { y: 4.5, radius: 0.36, height: 0.3, color: 0x1e2022, segments: 4 },
  lens: { lit: 0xffd090, unlit: 0x2a2a2a },
  light: { color: 0xffc880, intensity: 1, distance: 14, y: 3.9 },
}

const WOOD: CrossarmSpec = {
  mast: { radiusTop: 0.11, radiusBottom: 0.14, height: 7, color: 0x5a4630, segments: 6 },
  arm: { reach: 0, y: 6.6, width: 1.2, height: 0.08, depth: 0.08, color: 0x4a3a28 },
  lamp: { reach: 0.5, y: 6.35, width: 0.16, height: 0.22, depth: 0.16 },
  lens: { lit: 0xffe08a, unlit: 0x3a3a3a },
  light: { color: 0xffd27a, intensity: 0.9, distance: 16, y: 6.2 },
}

const DISTRIBUTION: DistributionSpec = {
  mast: { radiusTop: 0.1, radiusBottom: 0.17, height: 10.5, color: 0x9a9a94, segments: 4 },
  crossarm: { reach: 0.2, y: 9.85, width: 2.0, height: 0.1, depth: 0.09, color: 0x8c8c86 },
  insulators: { at: [-0.65, 0.45, 1.05], radius: 0.04, height: 0.16, color: 0xd8d4c8 },
  rack: { x: -0.11, width: 0.03, depth: 0.05, color: 0x6a6c6e, levels: [7.8, 7.6, 7.4, 7.2], spool: { radius: 0.04, height: 0.08, color: 0xd8d4c8 } },
  transformer: { x: -0.5, y: 8.35, radius: 0.3, height: 0.85, color: 0x6f7478, segments: 10, bushing: { radius: 0.025, height: 0.14, color: 0xa8b0b8 } },
  drop: { y: 7.1, road: 0.16, field: -0.16 },
  telecom: { x: -0.12, y: 5.8 },
  arm: { reach: 0.85, y: 6.9, width: 1.7, height: 0.08, depth: 0.08, color: 0x6a6a66 },
  lamp: { reach: 1.75, y: 6.78, width: 0.5, height: 0.14, depth: 0.26 },
  lens: { lit: 0xffa040, unlit: 0x3a3a3a },
  light: { color: 0xff9a40, intensity: 1.3, distance: 22, y: 6.6 },
}

const FLOOD: FloodTowerSpec = {
  legs: { offset: 0.4, height: 12, size: 0.12, color: 0x6a6c6e },
  deck: { reach: 0, y: 12, width: 2, height: 0.15, depth: 1.2, color: 0x6a6c6e },
  heads: { count: 3, start: -0.6, spacing: 0.6, y: 12.2, z: 0.4, width: 0.45, height: 0.35, depth: 0.2 },
  lens: { lit: 0xfff2d8, unlit: 0x3a3a3a },
  light: { color: 0xfff0d0, intensity: 1.6, distance: 34, y: 11.5, z: 2 },
}

/**
 * The five poles of the neighbourhood patterns and the distribution pole of a street's power line (`concrete_distribution`, see `power-lines.ts`), with the numbers of the Galeria (heights, arms, lens colours, the colour,
 * strength and reach of the real light). A game patches a number by id or adds a pole with its own shape.
 */
export const DEFAULT_POLES: readonly PoleDef[] = [
  { id: 'led_double', shape: 'double_arm', spec: LED },
  { id: 'concrete_arm', shape: 'single_arm', spec: CONCRETE },
  { id: 'cast_iron', shape: 'lantern', spec: IRON },
  { id: 'wood_crossarm', shape: 'crossarm', spec: WOOD },
  { id: 'flood_tower', shape: 'flood_tower', spec: FLOOD },
  { id: 'concrete_distribution', shape: 'distribution', spec: DISTRIBUTION },
]
