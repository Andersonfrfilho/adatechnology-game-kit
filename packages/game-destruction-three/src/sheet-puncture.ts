import type * as THREE_NS from 'three'
import { createRng } from './math'

/** Points round each ring of a puncture: enough for petals and chips, few enough for one small mesh per hole. */
export const PUNCTURE_SIDES = 30

/**
 * What a round through painted sheet metal leaves: the hole's radius (in the units of the mesh it marks), the paint, the bare metal under it, the event's seed and the
 * material's `ductility` (`MaterialDef.ductility`: how far the lip bends in as petals, how clean the chipped paint's edge stays; default steel's 0.9).
 */
export interface PunctureLook {
  readonly radius: number
  readonly ductility?: number
  readonly paint: number
  readonly bare: number
  readonly seed: number
}

/** What a puncture keeps on its object (`userData.puncture`): the radii of the hole's lip (the petals) and of the edge of the chipped paint, and its tones (`0xRRGGBB`). */
export interface PunctureData {
  readonly lip: Float32Array
  readonly chips: Float32Array
  readonly paint: number
  readonly bare: number
  readonly hole: number
}

type Rgb = readonly [number, number, number]

/** The dark of the hole itself: the inside of a hollow body seen through it. */
const HOLE = 0x0a0b0c
/** The petals are bent in, away from the light: their bare metal is shaded this much. */
const PETAL_SHADE = 0.55
/** The ring of the round's wipe on the lip: the bare metal blackened this much. */
const WIPE_SHADE = 0.35
/** The paint along the edge of a chip lifts and throws a thin shadow: this much darker. */
const CHIP_EDGE_SHADE = 0.75
/**
 * The chipped paint's edge about the hole, and nearest it comes, in shares of the hole's radius: past the wipe ring (1.3) always. A round's chipped paint is a narrow
 * ring about the hole, not a crater: the same ring for every metal, its edge as true as the metal is ductile (`chipJag`).
 */
const CHIPS = 1.75
const CHIPS_LEAST = 1.4
/** Out-of-round of the chipped edge (share of its radius, peak to peak): a broad oval and a jag per point, more of the jag the more brittle the metal. */
const CHIP_OVAL = 0.04
const CHIP_JAG_DUCTILE = 0.08
const CHIP_JAG_BRITTLE = 0.22
/** How much of the bare metal's brightness the chipped edge keeps where it meets the paint: the ring fades into the paint, it is not a flat grey cut-out. */
const CHIP_EDGE_BARE = 0.5
/**
 * How far into the hole the tips of the petals reach, as a share of its radius, in the most brittle metal and in the most ductile. Petalling, the metal torn into tongues bent
 * along the round, is how thin ductile plate fails to a round (Backman and Goldsmith 1978, "The mechanics of penetration of projectiles into targets"); a brittle one (grey
 * cast iron, ductility 0.2) breaks out without bending, so its petals shrink to nothing and its paint edge gets rougher (`CHIP_JAG_BRITTLE`). The proportions are the ones of the
 * drawing (legible from a metre away), not measured: the sources give the mechanism, not the radii.
 */
const PETAL_REACH_BRITTLE = 0
const PETAL_REACH_DUCTILE = 0.35
/** Share of the circle one petal's tongue takes up: tongues nearly as wide as their sector, the torn gaps between them thin. */
const PETAL_WIDTH = 0.85
/** A lip point reaching in less than this share of the radius is bent metal (a petal); the rest of the way round is the torn gap showing the dark inside. */
const TORN_GAP = 0.97
/** The dark of the hole reaches this share of the way to the tip of a petal. */
const TIP_GAP = 0.97
/** Ductility of the steel the look is drawn for when the caller gives none. */
const STEEL_DUCTILITY = 0.9

/**
 * The lip of the hole, one radius per `PUNCTURE_SIDES` angle, about 1: the metal torn into a few petals bent into the hole, each a tongue whose tip reaches in toward
 * the middle, with the torn gaps between them reaching the full radius.
 */
export function punctureLip(seed: number, ductility = STEEL_DUCTILITY): Float32Array {
  const rnd = createRng(seed ^ 0x27d4eb2f)
  const reach = PETAL_REACH_BRITTLE + (PETAL_REACH_DUCTILE - PETAL_REACH_BRITTLE) * Math.min(1, Math.max(0, ductility))
  const petals = 5 + Math.floor(rnd() * 3)
  const phase = rnd() * Math.PI * 2
  const out = new Float32Array(PUNCTURE_SIDES)
  for (let i = 0; i < PUNCTURE_SIDES; i++) {
    const a = (i / PUNCTURE_SIDES) * Math.PI * 2 + phase
    const along = ((a / (Math.PI * 2)) * petals) % 1
    const peak = Math.max(0, 1 - (Math.abs(along - 0.5) * 2) / PETAL_WIDTH)
    out[i] = 1 - reach * peak * (0.8 + 0.4 * rnd())
  }
  return out
}

/** The edge of the paint chipped off round the hole, one radius per angle in shares of the hole's radius: nearly round, a broad oval and a jag per point (`CHIP_JAG_*`). */
export function punctureChips(seed: number, ductility = STEEL_DUCTILITY): Float32Array {
  const rnd = createRng(seed ^ 0x165667b1)
  const jag = CHIP_JAG_BRITTLE + (CHIP_JAG_DUCTILE - CHIP_JAG_BRITTLE) * Math.min(1, Math.max(0, ductility))
  const oval = CHIP_OVAL * (0.5 + 0.5 * rnd())
  const phase = rnd() * Math.PI * 2
  const out = new Float32Array(PUNCTURE_SIDES)
  for (let i = 0; i < PUNCTURE_SIDES; i++) {
    const a = (i / PUNCTURE_SIDES) * Math.PI * 2
    out[i] = Math.max(CHIPS_LEAST, CHIPS * (1 + oval * Math.cos(2 * a + phase) + (rnd() - 0.5) * jag))
  }
  return out
}

/**
 * The mesh of a puncture at `pos`, facing as `quat` (its +z out of the face), in the mesh's space: the dark hole with the petals bent into it, the round's black wipe on
 * the lip, bare metal out to a chipped edge of paint with its thin shadow, fading into the paint. Drawn over the face by polygon offset (CLAUDE.md §13).
 */
export function punctureDecal(
  THREE: typeof THREE_NS,
  material: THREE_NS.Material,
  at: { readonly look: PunctureLook; readonly pos: THREE_NS.Vector3; readonly quat: THREE_NS.Quaternion },
): THREE_NS.Mesh {
  const { look } = at
  const lip = punctureLip(look.seed, look.ductility)
  const chips = punctureChips(look.seed, look.ductility)
  const linear = (hex: number, k = 1): Rgb => {
    const c = new THREE.Color(hex).multiplyScalar(k)
    return [c.r, c.g, c.b]
  }
  const hole = linear(HOLE)
  const petal = linear(look.bare, PETAL_SHADE)
  const wipe = linear(look.bare, WIPE_SHADE)
  const bare = linear(look.bare)
  const rimmed: Rgb = [0, 1, 2].map((k) => bare[k]! * CHIP_EDGE_BARE + linear(look.paint)[k]! * (1 - CHIP_EDGE_BARE)) as unknown as Rgb
  const edge = linear(look.paint, CHIP_EDGE_SHADE)
  const paint = linear(look.paint)
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const ring = (radius: (i: number) => number, color: (i: number) => Rgb): number => {
    const first = positions.length / 3
    for (let i = 0; i < PUNCTURE_SIDES; i++) {
      const a = (i / PUNCTURE_SIDES) * Math.PI * 2
      const r = look.radius * radius(i)
      positions.push(Math.cos(a) * r, Math.sin(a) * r, 0)
      const c = color(i)
      colors.push(c[0], c[1], c[2])
    }
    return first
  }
  const join = (inner: number, outer: number): void => {
    for (let i = 0; i < PUNCTURE_SIDES; i++) {
      const j = (i + 1) % PUNCTURE_SIDES
      indices.push(inner + i, outer + i, outer + j, inner + i, outer + j, inner + j)
    }
  }
  positions.push(0, 0, 0)
  colors.push(...hole)
  // the petals: where the lip reaches in, its tip is bent metal; where it stays at the full radius, the torn gap shows the dark inside. The hole itself is dark right up
  // to the tips (a core ring just inside them), so the bent metal stands out against it instead of fading into it
  const core = ring((i) => lip[i]! * TIP_GAP, () => hole)
  for (let i = 0; i < PUNCTURE_SIDES; i++) indices.push(0, core + i, core + ((i + 1) % PUNCTURE_SIDES))
  const tips = ring((i) => lip[i]!, (i) => (lip[i]! < TORN_GAP ? petal : hole))
  join(core, tips)
  const root = ring(() => 1.05, () => petal)
  join(tips, root)
  const wiped = ring(() => 1.3, () => wipe)
  join(root, wiped)
  const metal = ring((i) => 1.3 + (chips[i]! - 1.3) * 0.5, () => bare)
  join(wiped, metal)
  const chipped = ring((i) => chips[i]!, () => rimmed)
  join(metal, chipped)
  const shadow = ring((i) => chips[i]! * 1.06, () => edge)
  join(chipped, shadow)
  const fade = ring((i) => chips[i]! * 1.16, () => paint)
  join(shadow, fade)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.copy(at.pos)
  mesh.quaternion.copy(at.quat)
  mesh.renderOrder = 2
  const data: PunctureData = { lip, chips, paint: look.paint, bare: look.bare, hole: HOLE }
  mesh.userData.puncture = data
  return mesh
}
