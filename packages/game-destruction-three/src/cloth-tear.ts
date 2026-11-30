import type * as THREE_NS from 'three'
import { createRng } from './math'

/** Points round the outline of a tear in a coat that tears (cloth, paper): enough for a ragged edge, few enough for one small mesh per tear. */
export const TEAR_SIDES = 32

/** Linear RGB, as three's vertex colours take it. */
export type Rgb = readonly [number, number, number]

/** The tones a tear is drawn in: the cover's own drawn colour, the darker frayed rim of it and the core seen inside (foam, stuffing). */
export interface TearTones {
  readonly cloth: Rgb
  readonly rim: Rgb
  readonly core: Rgb
}

/** The rim of a tear is the cover darkened this much: the cut threads and the shadow of the lip of cloth over the hole. */
export const TEAR_RIM_SHADE = 0.4

/**
 * Radii of the outline of a tear about its centre, one per `TEAR_SIDES` angle, around `radius` (same units): two low lobes and a jag per point, seeded so
 * the same event always tears the same way. A tear that grows keeps every point of the `previous` outline it grew from and adds its new lobes, so it is
 * never a bigger copy of the old one.
 */
export function tearOutline(radius: number, seed: number, previous?: ArrayLike<number>): Float32Array {
  const rnd = createRng(seed)
  const lobe2 = 0.1 + 0.12 * rnd()
  const phase2 = rnd() * Math.PI * 2
  const lobe3 = 0.06 + 0.1 * rnd()
  const phase3 = rnd() * Math.PI * 2
  const out = new Float32Array(TEAR_SIDES)
  for (let i = 0; i < TEAR_SIDES; i++) {
    const a = (i / TEAR_SIDES) * Math.PI * 2
    const jag = (rnd() - 0.5) * 0.32
    const r = radius * (1 + lobe2 * Math.cos(2 * a + phase2) + lobe3 * Math.cos(3 * a + phase3) + jag)
    out[i] = Math.max(r, previous?.[i] ?? 0)
  }
  return out
}

/** Rings of the inside of a tear, as shares of the outline radius, and how bright the core is on each: dim deep in the middle, darkest under the lip. */
const CORE_RINGS: ReadonlyArray<readonly [number, number]> = [
  [0.3, 0.85],
  [0.55, 0.95],
  [0.78, 0.7],
  [0.93, 0.32],
]
/** Brightness of the core at the very middle (the bottom of the hole). */
const CORE_MIDDLE = 0.6
/** The outer edge of the dark rim band, as a share of the outline radius. */
const RIM_BAND = 1.1

const scaled = (c: Rgb, k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k]
const mixed = (a: Rgb, b: Rgb, t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Triangles of a tear in its own plane (z 0): positions, vertex colours and indices. */
export interface TearMesh {
  readonly positions: Float32Array
  readonly colors: Float32Array
  readonly indices: number[]
}

/**
 * A tear drawn from its outline: the core inside it in rings, porous (each point a little lighter or darker, some dark as a pore) and shaded deeper toward
 * the rim, where the lip of cloth hangs over it; a dark band of cut cloth along the outline; and loose threads past it, darker cloth fading to the cover.
 */
export function tearMesh(radii: ArrayLike<number>, tones: TearTones, seed: number): TearMesh {
  const rnd = createRng(seed ^ 0x9e3779b9)
  const n = radii.length
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const vertex = (x: number, y: number, c: readonly number[]): number => {
    positions.push(x, y, 0)
    colors.push(c[0]!, c[1]!, c[2]!)
    return positions.length / 3 - 1
  }
  const ring = (share: (i: number) => number, color: (i: number) => readonly number[]): number => {
    const first = positions.length / 3
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const r = radii[i]! * share(i)
      vertex(Math.cos(a) * r, Math.sin(a) * r, color(i))
    }
    return first
  }
  const join = (inner: number, outer: number): void => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      indices.push(inner + i, outer + i, outer + j, inner + i, outer + j, inner + j)
    }
  }
  const pore = (k: number): number => k * (rnd() < 0.3 ? 0.5 : 0.82 + 0.26 * rnd())
  const middle = vertex(0, 0, scaled(tones.core, CORE_MIDDLE))
  let previous = -1
  for (const [share, bright] of CORE_RINGS) {
    const at = ring(() => share, () => scaled(tones.core, pore(bright)))
    if (previous < 0) for (let i = 0; i < n; i++) indices.push(middle, at + i, at + ((i + 1) % n))
    else join(previous, at)
    previous = at
  }
  const edge = ring(() => 1, () => tones.rim)
  join(previous, edge)
  const band = ring(() => RIM_BAND + 0.08 * rnd(), () => mixed(tones.rim, tones.cloth, 0.45))
  join(edge, band)
  // loose threads: a thin spike of fraying cloth out of the band between two of its points, every so often
  for (let i = 0; i < n; i++) {
    if (rnd() > 0.55) continue
    const a = ((i + 0.5) / n) * Math.PI * 2
    const r = ((radii[i]! + radii[(i + 1) % n]!) / 2) * (RIM_BAND + 0.12 + 0.35 * rnd())
    const tip = vertex(Math.cos(a) * r, Math.sin(a) * r, mixed(tones.rim, tones.cloth, 0.8))
    indices.push(band + i, tip, band + ((i + 1) % n))
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), indices }
}

/** Points of a small ragged hole of radius about 1 (a round through cloth or foam): a polygon with a seeded jag per point, for a fan. */
export function raggedDisc(seed: number, sides = 11): Float32Array {
  const rnd = createRng(seed ^ 0x85ebca6b)
  const out: number[] = [0, 0, 0]
  for (let i = 0; i <= sides; i++) {
    const a = ((i % sides) / sides) * Math.PI * 2
    const r = i === sides ? Math.hypot(out[3]!, out[4]!) : 0.62 + 0.5 * rnd()
    out.push(Math.cos(a) * r, Math.sin(a) * r, 0)
  }
  return new Float32Array(out)
}

/** What a tear is drawn from: its `radius` (in the units of the mesh it marks), the cover's drawn colour, the colour of the core inside and the event's seed. */
export interface TearLook {
  readonly radius: number
  readonly cloth: number
  readonly core: number
  readonly seed: number
}

/** What a tear keeps on its object (`userData.tear`): its outline, to grow from, and the colours it was drawn in (`0xRRGGBB`). */
export interface TearData {
  readonly radii: Float32Array
  readonly cloth: number
  readonly rim: number
  readonly core: number
}

/** The tear drawn on `obj` lies at `pos`, facing as `quat`, within `tolerance`: the world widened that tear. */
export function sameTear(obj: THREE_NS.Object3D, pos: THREE_NS.Vector3, quat: THREE_NS.Quaternion, tolerance: number): boolean {
  return obj.userData.tear !== undefined && obj.position.distanceTo(pos) < tolerance && obj.quaternion.angleTo(quat) < 0.01
}

/**
 * The mesh of a tear at `pos`, facing as `quat` (its +z out of the face), in the mesh's space: a ragged outline grown from the `previous` tear's when the world widened it, the cover's colour
 * darkened on the frayed rim, the core with depth inside. Drawn under the bullet holes (`renderOrder` 1), over the face by polygon offset (CLAUDE.md §13).
 */
export function tearDecal(
  THREE: typeof THREE_NS,
  material: THREE_NS.Material,
  at: { readonly look: TearLook; readonly pos: THREE_NS.Vector3; readonly quat: THREE_NS.Quaternion; readonly previous: THREE_NS.Object3D | undefined },
): THREE_NS.Mesh {
  const { look, previous } = at
  const radii = tearOutline(look.radius, look.seed, (previous?.userData.tear as TearData | undefined)?.radii)
  const linear = (hex: number, k = 1): Rgb => {
    const c = new THREE.Color(hex).multiplyScalar(k)
    return [c.r, c.g, c.b]
  }
  const tones = { cloth: linear(look.cloth), rim: linear(look.cloth, TEAR_RIM_SHADE), core: linear(look.core) }
  const mesh = tearMesh(radii, tones, look.seed)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(mesh.colors, 3))
  geo.setIndex(mesh.indices)
  const tear = new THREE.Mesh(geo, material)
  tear.position.copy(at.pos)
  tear.quaternion.copy(at.quat)
  tear.renderOrder = 1
  const data: TearData = { radii, cloth: look.cloth, rim: new THREE.Color(...tones.rim).getHex(), core: look.core }
  tear.userData.tear = data
  return tear
}

/** The geometry of a small ragged hole (`raggedDisc`), a fan about its middle. */
export function raggedHoleGeometry(THREE: typeof THREE_NS, seed: number): THREE_NS.BufferGeometry {
  const points = raggedDisc(seed)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  const fan: number[] = []
  for (let i = 1; i < points.length / 3 - 1; i++) fan.push(0, i, i + 1)
  geo.setIndex(fan)
  return geo
}
