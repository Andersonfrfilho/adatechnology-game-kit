import type * as THREE_NS from 'three'
import { createRng } from './math'

/** Points round each ring of a puncture: enough for petals and chips, few enough for one small mesh per hole. */
export const PUNCTURE_SIDES = 30

/** What a round through painted sheet metal leaves: the hole's radius (in the units of the mesh it marks), the paint, the bare metal under it and the event's seed. */
export interface PunctureLook {
  readonly radius: number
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
/** The chipped paint's edge about the hole, and nearest it comes, in shares of the hole's radius: past the wipe ring (1.3) always. */
const CHIPS = 2.3
const CHIPS_LEAST = 1.55
/** How far into the hole the tips of the petals reach, as a share of its radius. */
const PETAL_REACH = 0.6

/**
 * The lip of the hole, one radius per `PUNCTURE_SIDES` angle, about 1: the metal torn into a few petals bent into the hole, each a tongue whose tip reaches in toward
 * the middle, with the torn gaps between them reaching the full radius.
 */
export function punctureLip(seed: number): Float32Array {
  const rnd = createRng(seed ^ 0x27d4eb2f)
  const petals = 4 + Math.floor(rnd() * 3)
  const phase = rnd() * Math.PI * 2
  const out = new Float32Array(PUNCTURE_SIDES)
  for (let i = 0; i < PUNCTURE_SIDES; i++) {
    const a = (i / PUNCTURE_SIDES) * Math.PI * 2 + phase
    const along = ((a / (Math.PI * 2)) * petals) % 1
    const peak = 1 - Math.abs(along - 0.5) * 2
    out[i] = 1 - PETAL_REACH * peak ** 1.5 * (0.8 + 0.4 * rnd())
  }
  return out
}

/** The edge of the paint chipped off round the hole, one radius per angle in shares of the hole's radius: a couple of big flakes and a jag per point. */
export function punctureChips(seed: number): Float32Array {
  const rnd = createRng(seed ^ 0x165667b1)
  const lobe2 = 0.2 + 0.25 * rnd()
  const phase2 = rnd() * Math.PI * 2
  const lobe3 = 0.12 + 0.18 * rnd()
  const phase3 = rnd() * Math.PI * 2
  const out = new Float32Array(PUNCTURE_SIDES)
  for (let i = 0; i < PUNCTURE_SIDES; i++) {
    const a = (i / PUNCTURE_SIDES) * Math.PI * 2
    out[i] = Math.max(CHIPS_LEAST, CHIPS * (1 + lobe2 * Math.cos(2 * a + phase2) + lobe3 * Math.cos(3 * a + phase3) + (rnd() - 0.5) * 0.35))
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
  const lip = punctureLip(look.seed)
  const chips = punctureChips(look.seed)
  const linear = (hex: number, k = 1): Rgb => {
    const c = new THREE.Color(hex).multiplyScalar(k)
    return [c.r, c.g, c.b]
  }
  const hole = linear(HOLE)
  const petal = linear(look.bare, PETAL_SHADE)
  const wipe = linear(look.bare, WIPE_SHADE)
  const bare = linear(look.bare)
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
  // the petals: where the lip reaches in, its tip is bent metal; where it stays at the full radius, the torn gap shows the dark inside
  const tips = ring((i) => lip[i]!, (i) => (lip[i]! < 0.8 ? petal : hole))
  for (let i = 0; i < PUNCTURE_SIDES; i++) indices.push(0, tips + i, tips + ((i + 1) % PUNCTURE_SIDES))
  const root = ring(() => 1.05, () => petal)
  join(tips, root)
  const wiped = ring(() => 1.3, () => wipe)
  join(root, wiped)
  const metal = ring((i) => 1.3 + (chips[i]! - 1.3) * 0.5, () => bare)
  join(wiped, metal)
  const chipped = ring((i) => chips[i]!, () => bare)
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
