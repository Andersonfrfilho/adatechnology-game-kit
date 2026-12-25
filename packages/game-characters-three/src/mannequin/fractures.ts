import { BONE_RADIUS, boneStrikeOf } from '@adatechnology/game-characters'
import type { BoneStrike, BulletRound, LongBone } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import type { MannequinShotHit } from './shot-ray'

/**
 * Broken bones of a mannequin's limbs. A bullet's line is compared with the shaft of the limb it comes out of, both in the body's rest frame (`SkinAnchor.restPosition`), so the answer is
 * the same in any pose; what it does to the bone is the pure rule's (`boneStrikeOf`). An open fracture is drawn where the bullet came out: the two ends of the shaft through torn flesh,
 * splinters round them, one mesh hung on the limb's own joint. The limb is not bent at the break.
 */
export type MannequinFractures = {
  /** What a round does to the bone on its way; null when it meets none (the trunk, the head, a hand, or the bullet stayed before the bone). */
  strike(hit: MannequinShotHit, round: BulletRound): BoneStrike | null
  /** Draws an open fracture at the exit; the radius of the hole it came through, metres (0: nothing drawn). */
  open(hit: MannequinShotHit, strike: BoneStrike): number
  readonly count: number
  setVisible(visible: boolean): void
  clear(): void
  /** A mesh with the fracture's material, for the host's warm-up. */
  probe(): THREE_NS.Mesh
  dispose(): void
}

/** At most this many drawn at once: the next one takes the oldest's place. */
export const MAX_FRACTURES = 6

/** The bone of each part and the joints its shaft runs between (`{side}`: L or R). */
const SHAFTS: readonly { readonly part: RegExp; readonly bone: LongBone; readonly from: string; readonly to: string }[] = [
  { part: /^hip([LR])$/, bone: 'femur', from: 'hip', to: 'knee' },
  { part: /^knee([LR])$/, bone: 'tibia', from: 'knee', to: 'ankle' },
  { part: /^shoulder([LR])$/, bone: 'humerus', from: 'shoulder', to: 'elbow' },
  { part: /^(?:elbow|forearm)([LR])$/, bone: 'forearm', from: 'elbow', to: 'wrist' },
]
/** The shaft ends before the joints: past these shares of its length the bullet is in the joint. */
const SHAFT = { from: 0.08, to: 0.92 } as const
/** Radius of the ends drawn: of the forearm's two bones, one. */
const DRAWN: Readonly<Record<LongBone, number>> = { ...BONE_RADIUS, forearm: 0.0085 }
/** The torn opening, times the bone's radius. */
const OPENING = 2.1
const SIDES = 12
/** Linear albedo. */
const COLOR = { bone: [0.62, 0.52, 0.36], blood: [0.16, 0.006, 0.005], marrow: [0.2, 0.02, 0.014], flesh: [0.27, 0.022, 0.016], wet: [0.1, 0.004, 0.004] } as const
type Color = readonly number[]

/** The same break for the same place, and another for the next (mulberry32). */
const randomFrom = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const mixed = (a: Color, b: Color, share: number): Color => a.map((value, i) => value + (b[i]! - value) * Math.min(1, Math.max(0, share)))

/** The corners of one surface that meet at a point share their normal there: it is lit as round. */
const roundOver = (geometry: THREE_NS.BufferGeometry, surfaces: readonly number[]): void => {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
  const sums = new Map<string, [number, number, number]>()
  const keyOf = (i: number): string => `${surfaces[i]}:${Math.round(position.getX(i) * 1e5)},${Math.round(position.getY(i) * 1e5)},${Math.round(position.getZ(i) * 1e5)}`
  for (let i = 0; i < position.count; i++) {
    if (surfaces[i] === 0) continue
    const sum = sums.get(keyOf(i)) ?? [0, 0, 0]
    sums.set(keyOf(i), [sum[0] + normal.getX(i), sum[1] + normal.getY(i), sum[2] + normal.getZ(i)])
  }
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(keyOf(i))
    if (!sum) continue
    const length = Math.hypot(...sum) || 1
    normal.setXYZ(i, sum[0] / length, sum[1] / length, sum[2] / length)
  }
}

export const createMannequinFractures = (THREE: Three, root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>): MannequinFractures => {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  /** Each limb joint's place at rest in the root's frame, and the way back into its own. */
  const rest = new Map<string, { readonly at: THREE_NS.Vector3; readonly inverse: THREE_NS.Matrix4 }>()
  for (const [name, node] of nodes) {
    if (!/^(hip|knee|ankle|shoulder|elbow|forearm|wrist)[LR]$/.test(name)) continue
    const matrix = toRoot.clone().multiply(node.matrixWorld)
    rest.set(name, { at: new THREE.Vector3().setFromMatrixPosition(matrix), inverse: matrix.invert() })
  }
  const shaftOf = (part: string): { readonly bone: LongBone; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3 } | null => {
    for (const { part: named, bone, from, to } of SHAFTS) {
      const side = named.exec(part)?.[1]
      const a = rest.get(`${from}${side}`)?.at, b = rest.get(`${to}${side}`)?.at
      if (side && a && b) return { bone, from: a.clone().lerp(b, SHAFT.from), to: a.clone().lerp(b, SHAFT.to) }
    }
    return null
  }
  let material: THREE_NS.MeshStandardMaterial | null = null
  const materialNow = (): THREE_NS.MeshStandardMaterial => (material ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, side: THREE.DoubleSide }))
  const drawn: THREE_NS.Mesh[] = []
  let visible = true
  const remove = (mesh: THREE_NS.Mesh): void => {
    mesh.removeFromParent()
    mesh.geometry.dispose()
  }

  const vector = (at: Vec3): THREE_NS.Vector3 => new THREE.Vector3(at[0], at[1], at[2])
  /** The bullet's line and the shaft's: how near they pass and how far along the bullet's way. */
  const passOf = (hit: MannequinShotHit): { readonly bone: LongBone; readonly miss: number; readonly before: number; readonly out: THREE_NS.Vector3; readonly axis: THREE_NS.Vector3; readonly onBone: THREE_NS.Vector3 } | null => {
    if (!hit.exit) return null
    const shaft = shaftOf(hit.exit.part)
    if (!shaft) return null
    const entry = vector(hit.anchor.restPosition), out = vector(hit.exit.anchor.restPosition)
    const ray = new THREE.Ray(entry, out.clone().sub(entry).normalize())
    const onWay = new THREE.Vector3(), onBone = new THREE.Vector3()
    const miss = Math.sqrt(ray.distanceSqToSegment(shaft.from, shaft.to, onWay, onBone))
    const before = onWay.distanceTo(entry)
    if (before > entry.distanceTo(out)) return null
    return { bone: shaft.bone, miss, before, out, axis: shaft.to.clone().sub(shaft.from).normalize(), onBone }
  }

  const build = (hit: MannequinShotHit, strike: BoneStrike): { readonly geometry: THREE_NS.BufferGeometry; readonly opening: number } | null => {
    const pass = passOf(hit)
    if (!pass || !hit.exit) return null
    const radius = DRAWN[strike.bone]
    const opening = radius * OPENING
    const { out, axis } = pass
    const normal = vector(hit.exit.anchor.restNormal)
    normal.addScaledVector(axis, -normal.dot(axis)).normalize()
    const across = new THREE.Vector3().crossVectors(normal, axis)
    /** The limb is round: the skin falls away to the sides of the wound. */
    const round = Math.max(0.03, out.distanceTo(pass.onBone))
    const random = randomFrom(Math.round((out.x * 7919 + out.y * 104729 + out.z * 1299709) * 1000))
    const positions: number[] = [], colors: number[] = []
    /** Per corner, the surface it is lit as part of (0: a flat broken face). */
    const surfaces: number[] = []
    let surface = 0
    type Corner = readonly [THREE_NS.Vector3, Color]
    const face = (...corners: readonly Corner[]): void => {
      for (const [at, color] of corners) {
        positions.push(at.x, at.y, at.z)
        colors.push(color[0]!, color[1]!, color[2]!)
        surfaces.push(surface)
      }
    }
    const quad = (a: Corner, b: Corner, c: Corner, d: Corner): void => {
      face(a, b, c)
      face(a, c, d)
    }
    /** A point over the skin by the wound: along the limb, across it, and up off the skin. */
    const over = (along: number, side: number, up: number): THREE_NS.Vector3 => out.clone().addScaledVector(axis, along).addScaledVector(across, side).addScaledVector(normal, up - Math.min(round, (side * side) / (2 * round)))

    /** One end of the shaft, broken aslant: from inside the limb out to `tip`, hollow, with the marrow in it. */
    const end = (tip: THREE_NS.Vector3, way: THREE_NS.Vector3, thick: number, length: number, shaft: number): void => {
      const u = new THREE.Vector3().crossVectors(way, across).normalize()
      const w = new THREE.Vector3().crossVectors(way, u)
      const slant = thick * (0.7 + 0.5 * random()), turned = random() * Math.PI * 2
      const rims = Array.from({ length: SIDES }, (_, i) => {
        const angle = (i / SIDES) * Math.PI * 2
        return { angle, back: slant * (1 - Math.cos(angle - turned)) + thick * 0.55 * random() }
      })
      const at = (i: number, share: number, back: number): THREE_NS.Vector3 => {
        const { angle } = rims[i % SIDES]!
        return tip.clone().addScaledVector(way, -back).addScaledVector(u, Math.cos(angle) * thick * share).addScaledVector(w, Math.sin(angle) * thick * share)
      }
      const stain = rims.map(() => random())
      const stained = (i: number, more: number): Color => mixed(COLOR.bone, COLOR.blood, 0.15 + 0.5 * stain[i % SIDES]! ** 2 + more)
      const pit = tip.clone().addScaledVector(way, -slant * 2 - thick * 0.9)
      for (let i = 0; i < SIDES; i++) {
        const j = i + 1
        const a = rims[i]!.back, b = rims[j % SIDES]!.back
        const middle = (back: number): number => back + thick * 0.9
        surface = shaft
        quad([at(i, 1, a), stained(i, 0)], [at(j, 1, b), stained(j, 0)], [at(j, 1, middle(b)), stained(j, 0.2)], [at(i, 1, middle(a)), stained(i, 0.2)])
        quad([at(i, 1, middle(a)), stained(i, 0.2)], [at(j, 1, middle(b)), stained(j, 0.2)], [at(j, 1, length), COLOR.blood], [at(i, 1, length), COLOR.blood])
        surface = 0
        // the broken edge, lighter: the wall of the shaft, and the hollow behind it
        quad([at(j, 1, b), mixed(stained(j, 0), COLOR.bone, 0.5)], [at(i, 1, a), mixed(stained(i, 0), COLOR.bone, 0.5)], [at(i, 0.58, a + thick * 0.12), COLOR.bone], [at(j, 0.58, b + thick * 0.12), COLOR.bone])
        face([at(j, 0.58, b + thick * 0.12), COLOR.marrow], [at(i, 0.58, a + thick * 0.12), COLOR.marrow], [pit, COLOR.wet])
      }
    }
    const upper = normal.clone().multiplyScalar(0.78).addScaledVector(axis, 0.62).normalize()
    const lower = normal.clone().multiplyScalar(0.7).addScaledVector(axis, -0.71).normalize()
    end(over(radius * 0.45, radius * 0.15, radius * 1.55), upper, radius, 0.05, 1)
    end(over(radius * 0.8, -radius * 0.2, radius * 0.55), lower, radius * 0.92, 0.04, 2)

    // the lip of torn flesh round the opening, and the tatters on it
    surface = 3
    const LIP = 26
    const lip = Array.from({ length: LIP }, (_, i) => ({ angle: (i / LIP) * Math.PI * 2, wide: 1 + 0.26 * (random() - 0.5), high: 0.0016 + 0.0028 * random() }))
    const ring = (i: number, share: number, up: number): THREE_NS.Vector3 => {
      const { angle, wide } = lip[i % LIP]!
      return over(Math.cos(angle) * opening * wide * share, Math.sin(angle) * opening * wide * share, up)
    }
    for (let i = 0; i < LIP; i++) {
      const j = i + 1, a = lip[i]!, b = lip[j % LIP]!
      quad([ring(i, 1.32, 0.0003), COLOR.blood], [ring(j, 1.32, 0.0003), COLOR.blood], [ring(j, 1.08, b.high), COLOR.flesh], [ring(i, 1.08, a.high), COLOR.flesh])
      quad([ring(i, 1.08, a.high), COLOR.flesh], [ring(j, 1.08, b.high), COLOR.flesh], [ring(j, 0.78, 0.0006), COLOR.wet], [ring(i, 0.78, 0.0006), COLOR.wet])
      if (i % 4 !== 0) continue
      const middle = lip[i]!.angle + 0.15
      const reach = 1.2 + 0.3 * random()
      const tatter = over(Math.cos(middle) * opening * reach, Math.sin(middle) * opening * reach, 0.001 + 0.003 * random())
      const ridge = ring(i, 1.1, a.high + 0.0012)
      face([ring(i, 1.02, a.high), COLOR.flesh], [ridge, COLOR.flesh], [tatter, COLOR.blood])
      face([ridge, COLOR.flesh], [ring(j, 1.02, b.high), COLOR.flesh], [tatter, COLOR.blood])
    }
    surface = 0
    // splinters of the shaft, standing in the flesh any way
    for (let i = 0; i < 7; i++) {
      const angle = random() * Math.PI * 2, away = opening * (0.65 + 0.55 * random())
      const foot = over(Math.cos(angle) * away, Math.sin(angle) * away, 0.001)
      const way = normal.clone().addScaledVector(axis, (random() - 0.5) * 1.8).addScaledVector(across, (random() - 0.5) * 1.8).normalize()
      const tip = foot.clone().addScaledVector(way, radius * (0.5 + 0.75 * random()))
      const wide = radius * (0.12 + 0.12 * random())
      const s = new THREE.Vector3().crossVectors(way, axis).normalize(), t = new THREE.Vector3().crossVectors(way, s)
      const feet = [0, 1, 2].map((k) => foot.clone().addScaledVector(s, Math.cos((k * Math.PI * 2) / 3) * wide).addScaledVector(t, Math.sin((k * Math.PI * 2) / 3) * wide * 0.6))
      const color = mixed(COLOR.bone, COLOR.blood, random() * 0.5)
      for (let k = 0; k < 3; k++) face([feet[k]!, COLOR.blood], [feet[(k + 1) % 3]!, COLOR.blood], [tip, color])
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.applyMatrix4(rest.get(hit.exit.part)!.inverse)
    geometry.computeVertexNormals()
    roundOver(geometry, surfaces)
    return { geometry, opening }
  }

  return {
    strike(hit, round) {
      const pass = passOf(hit)
      return pass && boneStrikeOf({ bone: pass.bone, miss: pass.miss, before: pass.before, round })
    },
    open(hit, strike) {
      const built = build(hit, strike)
      if (!built) return 0
      const mesh = new THREE.Mesh(built.geometry, materialNow())
      mesh.name = 'fracture'
      mesh.castShadow = mesh.receiveShadow = true
      mesh.visible = visible
      nodes.get(hit.exit!.part)!.add(mesh)
      drawn.push(mesh)
      if (drawn.length > MAX_FRACTURES) remove(drawn.shift()!)
      return built.opening
    },
    get count() {
      return drawn.length
    },
    setVisible(now) {
      visible = now
      for (const mesh of drawn) mesh.visible = now
    },
    clear() {
      for (const mesh of drawn.splice(0)) remove(mesh)
    },
    probe() {
      const geometry = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(9), 3))
      const mesh = new THREE.Mesh(geometry, materialNow().clone())
      mesh.name = 'fracture'
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    },
    dispose() {
      for (const mesh of drawn.splice(0)) remove(mesh)
      material?.dispose()
      material = null
    },
  }
}
