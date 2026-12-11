import type { HangSpec, PartKind, PottedSpec, Vec3 } from '../types'
import type { ArchResult, Ctx } from '../ctx'
import { TAU } from '../math'
import { jitter, rgb, shade } from '../color'
import { tube } from '../geometry/tube'
import { generate } from '../generate'

/** Radius of a hanger's cord (m): a 6 mm cotton rope. */
const CORD_RADIUS = 0.003
/** Radius and height of the hook the cords are knotted to (m). */
const HOOK_RADIUS = 0.007
const HOOK_HEIGHT = 0.04

interface HangerParams {
  readonly hang: HangSpec
  /** Radius of the pot's rim, where the cords are tied (m). */
  readonly rim: number
  /** Height of the rim (m). */
  readonly top: number
}

/** The cords from the rim of a hanging pot up to its hook, and the hook: the `hanger` piece, the root the pot hangs from. */
function drawHanger(ctx: Ctx, { hang, rim, top }: HangerParams): void {
  ctx.piece('hanger', 'hanger')
  const cords = Math.max(2, Math.round(hang.cords ?? 3))
  const rope = rgb(hang.color ?? 0xd8ccb0)
  const knot = top + hang.drop
  for (let i = 0; i < cords; i++) {
    const a = (i / cords) * TAU + Math.PI / 6
    // tied just under the rim's outside, knotted inside the hook's foot: the cords never meet one another's faces
    const foot: Vec3 = [Math.cos(a) * (rim + CORD_RADIUS), top - 0.02, Math.sin(a) * (rim + CORD_RADIUS)]
    const head: Vec3 = [Math.cos(a) * HOOK_RADIUS * 0.4, knot - HOOK_HEIGHT * 0.2, Math.sin(a) * HOOK_RADIUS * 0.4]
    tube(ctx.wood, [foot, head], { sides: ctx.pick(5, 4, 3), radii: [CORD_RADIUS, CORD_RADIUS], color: (t) => shade(rope, 0.85 + 0.15 * t), sway: () => 0, end: 'none', smooth: true })
  }
  const metal: Vec3 = [0.55, 0.55, 0.55]
  tube(ctx.wood, [[0, knot - HOOK_HEIGHT * 0.3, 0], [0, knot + HOOK_HEIGHT * 0.7, 0]], { sides: ctx.pick(8, 6, 4), radii: [HOOK_RADIUS, HOOK_RADIUS], color: () => metal, sway: () => 0, end: 'flat', smooth: true })
}

/** How far up its wall a pot's base stands (m): over twice the game's depth precision, so it never fights the surface the pot stands on. */
const POT_BASE_LIFT = 0.003
/** The soil's height in the pot, a share of the pot's. */
const SOIL_HEIGHT = 0.93
/** How far (m) under the soil the lid that closes the pot lies: hidden, and clear of the soil disc for the depth buffer (`FACE_GAP` of separateFaces is 2.2 mm). */
const POT_LID_DEPTH = 0.005

/** Plant in a pot: pot shell, soil disc, then the wrapped plant generated at the same lod / condition / season. */
export function generatePotted(spec: PottedSpec, ctx: Ctx): ArchResult {
  const pot = spec.pot ?? {}
  const shape = pot.shape ?? 'terracotta'
  const R = pot.radius ?? 0.2
  const h = pot.height ?? R * 1.6
  const col = rgb(pot.color ?? (shape === 'cachepot' ? 0xe8e2d4 : shape === 'cylinder' ? 0x6a6e72 : 0xb5603c))
  const sides = ctx.pick(shape === 'square' ? 4 : 12, shape === 'square' ? 4 : 8, shape === 'square' ? 4 : 5)
  const prof: { y: number; r: number }[] = []
  switch (shape) {
    case 'terracotta':
      prof.push({ y: 0, r: R * 0.62 }, { y: h * 0.1, r: R * 0.66 }, { y: h * 0.7, r: R * 0.92 }, { y: h * 0.78, r: R * 1.06 }, { y: h * 0.95, r: R * 1.08 }, { y: h * 0.98, r: R * 0.96 })
      break
    case 'cylinder':
      prof.push({ y: 0, r: R * 0.97 }, { y: h * 0.04, r: R }, { y: h * 0.92, r: R }, { y: h * 0.97, r: R * 1.03 }, { y: h * 0.98, r: R * 0.94 })
      break
    case 'square':
      prof.push({ y: 0, r: R * 1.0 }, { y: h * 0.92, r: R * 1.2 }, { y: h * 0.97, r: R * 1.24 }, { y: h * 0.98, r: R * 1.12 })
      break
    default: // cachepot
      prof.push({ y: 0, r: R * 0.8 }, { y: h * 0.12, r: R * 0.95 }, { y: h * 0.55, r: R * 1.12 }, { y: h * 0.88, r: R * 1.04 }, { y: h * 0.95, r: R * 1.06 }, { y: h * 0.98, r: R * 0.95 })
  }
  ctx.piece('pot', 'pot', pot.hang ? 'hanger' : undefined)
  const path: Vec3[] = prof.map((p) => [0, p.y, 0])
  tube(ctx.wood, path, {
    sides,
    radii: prof.map((p) => p.r),
    color: (t, a) => {
      const c = jitter(col, ctx.rng.fork(1), 0.004, 0.02, 0.02)
      const k = 0.7 + 0.35 * t + 0.04 * Math.cos(a * TAU * 2)
      return t > 0.93 ? shade(c, 1.12) : shade(c, k)
    },
    sway: () => 0,
    end: 'none',
    smooth: shape !== 'square',
  })
  // the pot's base, facing down: a pot is closed under its soil; lifted inside the wall so it never lies on the shelf or cloth the pot stands on
  const base = prof[0]?.r ?? R
  const lift = POT_BASE_LIFT
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * TAU
    const a1 = ((i + 1) / sides) * TAU
    ctx.wood.flatTri([0, lift, 0], [Math.cos(a0) * base, lift, Math.sin(a0) * base], [Math.cos(a1) * base, lift, Math.sin(a1) * base], shade(col, 0.6), shade(col, 0.6), shade(col, 0.6), 0, 0, 0, [0, -1, 0])
  }
  // the pot is full of soil: a lid on its wall just under the soil disc closes it, and it is the closed solid it is held as (`PlantPiece.solids`), not an empty shell
  const soilY = h * SOIL_HEIGHT
  const lidY = soilY - POT_LID_DEPTH
  const k = Math.max(1, prof.findIndex((p) => p.y >= lidY))
  const [below, above] = [prof[k - 1]!, prof[k]!]
  const lidR = below.r + ((above.r - below.r) * (lidY - below.y)) / (above.y - below.y || 1)
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * TAU
    const a1 = ((i + 1) / sides) * TAU
    ctx.wood.flatTri([0, lidY, 0], [Math.cos(a1) * lidR, lidY, Math.sin(a1) * lidR], [Math.cos(a0) * lidR, lidY, Math.sin(a0) * lidR], shade(col, 0.5), shade(col, 0.5), shade(col, 0.5), 0, 0, 0, [0, 1, 0])
  }
  // soil disc
  ctx.piece('soil', 'soil', 'pot')
  const soil: Vec3 = [0.22, 0.15, 0.1]
  const rim = (prof[prof.length - 2]?.r ?? R) * 0.96
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * TAU
    const a1 = ((i + 1) / sides) * TAU
    ctx.wood.flatTri([0, soilY, 0], [Math.cos(a1) * rim, soilY, Math.sin(a1) * rim], [Math.cos(a0) * rim, soilY, Math.sin(a0) * rim], shade(soil, 0.9), soil, soil, 0, 0, 0, [0, 1, 0])
  }
  if (pot.hang) drawHanger(ctx, { hang: pot.hang, rim: prof[prof.length - 2]?.r ?? R, top: h })
  // inner plant
  const inner = generate(spec.plant, { seed: ctx.rng.fork('plant').seed(), lod: ctx.lod, condition: ctx.condition, season: ctx.season })
  const yOff = soilY - 0.02
  const tagsOf = (part: PartKind): ((t: number) => string) | undefined => {
    const mesh = inner.parts[part]
    if (!mesh) return undefined
    const tags = new Array<string>(mesh.triangleCount).fill('')
    for (const pc of inner.pieces) {
      if (pc.part !== part) continue
      // the plant's tubes stay in its own builders: the solids of its pieces come with them, raised onto the soil
      const solids = pc.solids?.map((solid) => ({ ...solid, center: [solid.center[0], solid.center[1] + yOff, solid.center[2]] as Vec3 }))
      const known = ctx.pieceMeta.get(pc.id)
      if (!known) ctx.pieceMeta.set(pc.id, { kind: pc.kind, parent: pc.parent, pivot: [pc.pivot[0], pc.pivot[1] + yOff, pc.pivot[2]], ...(pc.radius === undefined || pc.length === undefined || !pc.axis || !pc.base ? {} : { geom: { radius: pc.radius, length: pc.length, axis: pc.axis, base: [pc.base[0], pc.base[1] + yOff, pc.base[2]] as Vec3 } }), ...(solids ? { solids } : {}) })
      // the root stem's name is taken before the pot is drawn (`generate`): it gets the solids of the plant's stem
      else if (solids && !known.solids) known.solids = solids
      for (let t = pc.indexStart / 3; t < (pc.indexStart + pc.indexCount) / 3; t++) tags[t] = pc.id
    }
    return (t) => tags[t]
  }
  if (inner.parts.wood) ctx.wood.appendMesh(inner.parts.wood, 0, yOff, 0, 0, 1, tagsOf('wood'))
  if (inner.parts.spines) ctx.spines.appendMesh(inner.parts.spines, 0, yOff, 0, 0, 1, tagsOf('spines'))
  if (inner.parts.foliage) ctx.foliage.appendMesh(inner.parts.foliage, 0, yOff, 0, 0, 1, tagsOf('foliage'))
  if (inner.parts.flowers) ctx.flowers.appendMesh(inner.parts.flowers, 0, yOff, 0, 0, 1, tagsOf('flowers'))
  if (inner.parts.fruit) ctx.fruit.appendMesh(inner.parts.fruit, 0, yOff, 0, 0, 1, tagsOf('fruit'))
  return {
    collider: { kind: 'cylinder', radius: Math.max(R * 1.1, 0.1), height: h },
    bendable: inner.bendable,
    thorny: inner.thorny,
    foliageMaterial: inner.parts.foliage?.material,
  }
}
