import { muscleScaleOf, skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { LIMB_CUT_BITS, MISSING, cutOfLimb } from '@adatechnology/game-crowd'
import type { Region } from '@adatechnology/game-crowd'

import { LIMB_CUTS } from '../mannequin-gpu/bake'
import { FLESH } from '../mannequin-gpu/decay'

import type { THREE_NS, Three } from '../three'
import { placeBone } from '../mannequin/anatomy/build'
import type { LoadedAnatomy } from '../mannequin/anatomy/build'
import { placeSkinnedPieces } from '../mannequin/anatomy/muscles'
import { registerGroups } from '../mannequin/anatomy/register'

const regions = [
  [MISSING.LEG_L, 'hipL'], [MISSING.LEG_R, 'hipR'],
  [MISSING.ARM_L, 'shoulderL'], [MISSING.ARM_R, 'shoulderR'],
  [MISSING.OPEN_CHEST, 'thoracic'],
] as const

/** Clip the registered pieces in joint space. Each muscle has its own oblique end and closed cut surface. `skin`: the baked body (`BakedMannequin.geometry`), for the flesh behind an open chest. */
export function woundGeometry(THREE: Three, skeleton: pure.Skeleton, loaded: LoadedAnatomy, joint: string, skin: THREE_NS.BufferGeometry | null = null) {
  const chest = joint === 'thoracic', leg = joint.startsWith('hip')
  const mirror = joint.endsWith('R') ? -1 : 1
  const origin = new THREE.Vector3().fromArray(skeleton.reference, skeleton.index.get(joint)! * 3)
  const length = leg ? skeleton.measures.thigh : origin.y - skeleton.reference[skeleton.index.get('elbowL')! * 3 + 1]!
  const maps = registerGroups(skeleton, loaded.asset)
  const position: number[] = [], color: number[] = []
  type Point = THREE_NS.Vector3
  const triangle = (a: Point, b: Point, c: Point, tint: THREE_NS.Color) => {
    for (const p of [a, b, c]) {
      position.push(p.x, p.y, p.z)
      color.push(tint.r, tint.g, tint.b)
    }
  }
  let serial = 0
  function append(rest: Float32Array, indices: Uint16Array, bone: boolean) {
    const n = serial++
    const tint = new THREE.Color(bone ? 0xb59a7b : chest ? 0x672f39 : [0x682423, 0x511f20, 0x79312d, 0x45191c][n % 4]!)
    const depth = length * (bone ? leg ? 0.758 : 0.46 : (leg ? 0.60 : 0.28) + (n * 7 % 11) * 0.011)
    const points = Array.from({ length: rest.length / 3 }, (_, i) => {
      const v = new THREE.Vector3().fromArray(rest, i * 3)
      v.x *= mirror
      v.sub(origin)
      // Keep the proximal margin inside the moving thigh, including on thin bodies.
      if (leg && !bone) {
        const t = Math.max(0, Math.min(1, (-v.y / length - 0.39) / 0.23))
        const width = 0.52 + 0.39 * t
        v.x *= width
        v.z *= width
      }
      if (chest) v.z *= 0.91
      return v
    })
    const cut = (p: Point) => p.y + depth + p.x * Math.sin(n + mirror) * 0.22 + p.z * Math.cos(n) * 0.24
    let crossings = 0
    const centre = new THREE.Vector3()
    const edges: Point[][] = []
    for (let i = 0; i < indices.length; i += 3) {
      const face = [points[indices[i]!]!, points[indices[i + 1]!]!, points[indices[i + 2]!]!]
      if (chest) {
        if (face.some(p => p.z > 0 && p.x > -0.015 && p.x < 0.16 && p.y > 0 && p.y < 0.24)) triangle(face[0]!, face[1]!, face[2]!, tint)
        continue
      }
      if (face.every(p => p.y > (leg ? -0.46 * length : 0.012))) continue
      const polygon: Point[] = [], edge: Point[] = []
      for (let k = 0; k < 3; k++) {
        const a = face[k]!, b = face[(k + 1) % 3]!
        const da = cut(a), db = cut(b)
        if (da >= 0) polygon.push(a)
        if ((da >= 0) !== (db >= 0)) {
          const v = a.clone().lerp(b, da / (da - db))
          polygon.push(v)
          edge.push(v)
          // The intersection is shared by adjoining faces. Vary its height by position, never by triangle.
          const tear = Math.sin(v.x * 373 + v.z * 134) + 0.65 * Math.sin(v.z * 529 - v.x * 277)
          v.y += tear * (bone ? 0.006 : 0.004)
          crossings++
          centre.add(v)
        }
      }
      if (edge.length === 2) edges.push(edge)
      for (let k = 2; k < polygon.length; k++) triangle(polygon[0]!, polygon[k - 1]!, polygon[k]!, tint)
    }
    if (!crossings) return
    centre.divideScalar(crossings)
    centre.y += bone ? 0.004 : -0.002
    const core = new THREE.Color(bone ? 0x64392f : 0x702429)
    for (const edge of edges) {
      const a = edge[0]!, b = edge[1]!
      const u = a.clone().lerp(centre, 0.38), v = b.clone().lerp(centre, 0.38)
      triangle(a, b, u, tint)
      triangle(u, b, v, tint)
      triangle(u, v, centre, core)
    }
  }
  for (const p of loaded.asset.pieces) {
    if (p.layer !== 'bone' || !(chest ? / rib$/.test(p.name) : p.group === (leg ? 'femur' : 'humerus'))) continue
    const { world, triangles } = placeBone(loaded.data, p, maps[p.group]!)
    append(world, triangles, true)
  }
  const include = chest ? /left lung/i : leg ? /vastus|rectus femoris|biceps femoris|semitendinosus|semimembranosus|adductor magnus|sartorius|gracilis/i : /deltoid|biceps brachii|triceps brachii|left brachialis/i
  for (const p of placeSkinnedPieces(loaded, {
    layer: chest ? 'organ' : 'muscle', maps: chest ? maps : registerGroups(skeleton, loaded.asset, muscleScaleOf(skeleton.measures)),
    include: piece => include.test(piece.name),
  })) append(p.rest, p.triangles, false)
  if (chest && skin) chestBed(THREE, skin, origin, triangle)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** Design values: how far past the hole the flesh behind the ribs goes (in its own radii), and how far under the skin it is there and in the middle (m). */
const BED = { past: 1.5, rim: 0.008, deep: 0.07 } as const
/**
 * What lies behind the ribs of an open chest, or the ground showed through the body between two of them: the skin over the hole and round it, sunk into the body. Taken from the skin of the body itself,
 * so its rim is under it on every build.
 */
function chestBed(THREE: Three, skin: THREE_NS.BufferGeometry, origin: THREE_NS.Vector3, triangle: (a: THREE_NS.Vector3, b: THREE_NS.Vector3, c: THREE_NS.Vector3, tint: THREE_NS.Color) => void): void {
  const [place, opening, flesh] = [skin.getAttribute('position'), skin.getAttribute('gStump'), skin.getAttribute('gFlesh')]
  const index = skin.getIndex()
  if (!index) return
  const outOf = (v: number): number =>
    opening.getW(v) !== 2 || opening.getZ(v) <= 0 || flesh.getX(v) > FLESH.LOWER ? Infinity : Math.hypot(opening.getX(v), opening.getY(v)) / BED.past
  const tint = new THREE.Color()
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const outs = corners.map(outOf)
    if (outs.some((out) => out > 1)) continue
    const [a, b, c] = corners.map((v, n) => new THREE.Vector3().fromBufferAttribute(place, v).sub(origin).setZ(place.getZ(v) - origin.z - BED.rim - (BED.deep - BED.rim) * (1 - outs[n]! ** 2)))
    triangle(a!, b!, c!, tint.set(0x46110f).multiplyScalar(0.5 + 0.5 * outs[0]!))
  }
}

/** The torn end of what came off, and of the neck: which joint it moves with, what its limb runs to, and where along it. */
const ENDS = [
  { flag: MISSING.ARM_L, joint: 'shoulderL', to: 'elbowL', share: LIMB_CUTS.arm, up: true },
  { flag: MISSING.ARM_R, joint: 'shoulderR', to: 'elbowR', share: LIMB_CUTS.arm, up: true },
  { flag: MISSING.LEG_L, joint: 'hipL', to: 'kneeL', share: LIMB_CUTS.leg, up: true },
  { flag: MISSING.LEG_R, joint: 'hipR', to: 'kneeR', share: LIMB_CUTS.leg, up: true },
  { flag: MISSING.SKULL, joint: 'neck', to: 'head', share: LIMB_CUTS.neck, up: false },
  // the lower tears have flesh on both sides of them: on the piece that came off and on what is left of the limb
  ...(['L', 'R'] as const).flatMap((side) => ([true, false] as const).flatMap((up) => [
    { flag: MISSING[`FOREARM_${side}`], joint: `elbow${side}`, to: `wrist${side}`, share: LIMB_CUTS.forearm, up },
    { flag: MISSING[`HAND_${side}`], joint: `elbow${side}`, to: `wrist${side}`, share: LIMB_CUTS.hand, up },
    { flag: MISSING[`SHIN_${side}`], joint: `knee${side}`, to: `ankle${side}`, share: LIMB_CUTS.shin, up },
    { flag: MISSING[`FOOT_${side}`], joint: `knee${side}`, to: `ankle${side}`, share: LIMB_CUTS.foot, up },
  ])),
] as const
type End = (typeof ENDS)[number]
/** The side of the chest a limb goes with (the open chest itself is drawn with the skin: `chest-flesh.ts`). */
const sideOver = (region: Region): number => (region === 2 ? MISSING.SIDE_L : region === 3 ? MISSING.SIDE_R : 0)
const LIMB_REGIONS = [2, 3, 4, 5] as const
/** The tears that show: the highest of each limb on the body (`isPart` false); of a piece that came off, its own, and the one below it where the rest had gone before. */
const endsShown = (missing: number, isPart: boolean): readonly End[] => {
  const shown: End[] = isPart || !(missing & MISSING.SKULL) ? [] : ENDS.filter(({ flag }) => flag === MISSING.SKULL)
  for (const region of LIMB_REGIONS) {
    const cut = cutOfLimb(missing, region)
    if (missing & sideOver(region)) {
      // the arm went with its side: only what it had lost before is open, on the side
      if (isPart && cut !== 3) for (const end of ENDS) if (end.flag === LIMB_CUT_BITS[region][cut] && !end.up) shown.push(end)
      continue
    }
    if (cut === 3) continue
    const bits = LIMB_CUT_BITS[region]
    const below = isPart ? bits.find((bit, n) => n > cut && missing & bit) : undefined
    for (const end of ENDS) if ((end.flag === bits[cut] && end.up === isPart) || (end.flag === below && !end.up)) shown.push(end)
  }
  return shown
}
/** Where a limb that lost something ends on the body: a share of the way from one joint to another, which is also the way it faces. Null while it is whole. */
export const openEndOf = (missing: number, region: Region): { readonly joint: string; readonly to: string; readonly share: number } | null => {
  if (missing & sideOver(region)) return { joint: 'thoracic', to: region === 2 ? 'shoulderL' : 'shoulderR', share: 0.45 }
  const cut = cutOfLimb(missing, region)
  if (cut === 3) return null
  return ENDS.find(({ flag }) => flag === LIMB_CUT_BITS[region as (typeof LIMB_REGIONS)[number]][cut]) ?? null
}
/** The section of a limb across a tear, and the bone in it (metres). */
const acrossOf = ({ measures: { sections } }: pure.Skeleton, { joint, share }: End) => {
  if (joint === 'neck') return { ...sections.neck, thin: 1, bone: 0.017 }
  if (joint.startsWith('hip')) return { ...sections.thigh.mid, thin: 0.86, bone: 0.0145 }
  if (joint.startsWith('shoulder')) return { ...sections.upperArm.mid, thin: 1, bone: 0.011 }
  const isLeg = joint.startsWith('knee')
  const stations = isLeg ? sections.shank : sections.forearm
  const section = Object.values(stations).reduce((best, station) => (Math.abs(station.at - share) < Math.abs(best.at - share) ? station : best))
  const { x, z } = pure.extentsOf(isLeg ? 'shank' : 'forearm', section)
  return { breadth: x, depth: z, thin: 0.95, bone: isLeg ? 0.0125 : 0.008 }
}
/** The keys of the plugs' batches start past the bits of a stump's. */
const PLUGS = 2 ** 24
const THROAT = PLUGS - 1
const PLUG = { rings: 7, around: 22, skirt: 0.07, within: 0.93 } as const

/**
 * The flesh that closes a torn limb: a lumpy end of muscle with the splintered bone out of it and a skirt down inside the skin, in the frame of the joint that moves it. `up`: it faces back to the
 * joint (the end of the part that came off), else away from it (the neck).
 */
export function plugGeometry(THREE: Three, skeleton: pure.Skeleton, end: End) {
  const reference = (id: string) => new THREE.Vector3().fromArray(skeleton.reference, skeleton.index.get(id)! * 3)
  const way = reference(end.to).sub(reference(end.joint))
  const at = way.clone().multiplyScalar(end.share)
  const { thin, bone: boneRadius, ...section } = acrossOf(skeleton, end)
  const rx = (section.breadth / 2) * PLUG.within * thin, rz = (section.depth / 2) * PLUG.within * thin
  const out = end.up ? way.clone().normalize().negate() : way.clone().normalize()
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out)
  const position: number[] = [], color: number[] = [], index: number[] = []
  const tint = new THREE.Color(), point = new THREE.Vector3()
  const meat = [0x682423, 0x511f20, 0x79312d, 0x3d1518].map((hex) => new THREE.Color(hex))
  const push = (x: number, y: number, z: number, of: THREE_NS.Color): void => {
    point.set(x, y, z).applyQuaternion(turn).add(at)
    position.push(point.x, point.y, point.z)
    color.push(of.r, of.g, of.b)
  }
  const strip = (first: number, rings: number, around: number): void => {
    for (let r = 0; r < rings - 1; r++) for (let k = 0; k < around; k++) {
      const a = first + r * around + k, b = first + r * around + ((k + 1) % around)
      index.push(a, b, a + around, b, b + around, a + around)
    }
  }
  const { rings, around, skirt } = PLUG
  for (let r = 0; r < rings; r++) {
    // the skirt first, then the end from its rim to the bone
    const s = r < 2 ? 1 : 1 - (r - 1) / (rings - 1)
    for (let k = 0; k < around; k++) {
      const angle = (k / around) * Math.PI * 2, c = Math.cos(angle), n = Math.sin(angle)
      const lump = 0.006 * Math.sin(angle * 3 + r * 1.7) + 0.005 * Math.sin(angle * 5 - r * 2.3) + 0.003 * Math.sin(angle * 11 + r)
      const y = r === 0 ? -skirt : (1 - s) * 0.012 + lump * (s > 0.2 ? 1 : 0.4)
      push(c * rx * s, y, n * rz * s, tint.copy(meat[(Math.floor((angle / (Math.PI * 2)) * 7) + (r > 3 ? 1 : 0)) % 4]!).multiplyScalar(r < 2 ? 0.5 : 0.75 + 0.25 * s))
    }
  }
  strip(0, rings, around)
  const bone = position.length / 3, white = new THREE.Color(0xb59a7b), marrow = new THREE.Color(0x4a1c18), sides = 10
  for (const [radius, height, isIn] of [[1, -0.02, false], [1, 0.03, false], [0.6, 0.028, false], [0.5, 0.012, true]] as const) for (let k = 0; k < sides; k++) {
    const angle = (k / sides) * Math.PI * 2
    const splinter = height > 0.02 ? 0.009 * Math.sin(angle * 2 + 1) + 0.005 * Math.sin(angle * 5) : 0
    push(Math.cos(angle) * boneRadius * radius, height + splinter, Math.sin(angle) * boneRadius * radius, isIn ? marrow : white)
  }
  strip(bone, 4, sides)
  index.push(...Array.from({ length: sides - 2 }, (_, k) => [bone + 3 * sides, bone + 3 * sides + k + 2, bone + 3 * sides + k + 1]).flat())
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * What is left where the jaw was, in the frame of the head: the roof of the mouth and the throat as one lump of wet flesh set back from the lips, the gullet open in it, and the tongue hanging
 * out with nothing under it. The sizes are of the head's own (`measures`).
 */
export function throatGeometry(THREE: Three, skeleton: pure.Skeleton) {
  const { measures } = skeleton
  const { face } = measures.sections.head
  const head = skeleton.index.get('head')! * 3, jaw = skeleton.index.get('jaw')! * 3
  const hinge = [skeleton.reference[jaw + 1]! - skeleton.reference[head + 1]!, skeleton.reference[jaw + 2]! - skeleton.reference[head + 2]!] as const
  const mouth = measures.headAboveJoint - measures.headHeight + face.lowerHeight - face.upperLip
  const depth = face.lowerDepth, half = face.mandibular / 2
  const position: number[] = [], color: number[] = [], index: number[] = []
  const meat = [0x682423, 0x511f20, 0x79312d, 0x3d1518].map((hex) => new THREE.Color(hex)), gullet = new THREE.Color(0x120304), tint = new THREE.Color()
  /** A lumpy ball of `of` colours: `at` its middle, `size` its half axes; `bend` drops its far end. */
  const lump = (at: readonly [number, number, number], size: readonly [number, number, number], rough: number, bend: number, colorAt: (x: number, y: number, z: number, n: number) => THREE_NS.Color): void => {
    const first = position.length / 3, rows = 14, around = 20
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= around; k++) {
      const a = (r / rows) * Math.PI, b = ((k % around) / around) * Math.PI * 2
      const x = Math.sin(a) * Math.sin(b), y = Math.cos(a), z = Math.sin(a) * Math.cos(b)
      const n = Math.sin(x * 7 + y * 5) * Math.sin(z * 9 - y * 4) + 0.5 * Math.sin(x * 17 + z * 13 + y * 11)
      const swell = 1 + rough * n
      const ahead = Math.max(0, z)
      position.push(at[0] + x * size[0] * swell, at[1] + y * size[1] * swell - bend * ahead * ahead, at[2] + z * size[2] * swell)
      const c = colorAt(x, y, z, n)
      color.push(c.r, c.g, c.b)
    }
    for (let r = 0; r < rows; r++) for (let k = 0; k < around; k++) {
      const a = first + r * (around + 1) + k, b = a + around + 1
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const middle = hinge[1] + depth * 0.3
  // the roof of the mouth: a thin vault under the cheeks and the upper teeth, set in from the skin all round
  lump([0, mouth + 0.014, middle], [half * 0.8, 0.018, depth * 0.36], 0.07, 0, (_x, y, z, n) => tint.copy(meat[Math.floor((n + 1.5) * 1.33) % 4]!).multiplyScalar(y < -0.4 ? 0.5 : 0.75 + 0.2 * z))
  // the throat, torn open where the floor of the mouth was: it slopes back from the vault to the neck, the gullet in the middle
  lump([0, mouth - 0.026, hinge[1] + depth * 0.2], [half * 0.66, 0.034, depth * 0.3], 0.12, 0, (x, y, z, n) =>
    z > 0.3 && Math.hypot(x * 1.3, y - 0.1) < 0.42 ? gullet : tint.copy(meat[Math.floor((n + 1.5) * 1.33) % 4]!).multiplyScalar(0.72 + 0.2 * z))
  // the tongue, rooted in the throat, down over the neck
  lump([0.003, mouth - 0.03, hinge[1] + depth * 0.44], [face.mouthWidth * 0.3, 0.009, depth * 0.2], 0.06, 0.05, (_x, _y, _z, n) => tint.set(0x6a2c31).multiplyScalar(0.85 + 0.15 * n))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** What of a body's bits opens its flesh here: all but a broken bone, and the eyes, which the skin draws. */
const TORN_OPEN = Object.entries(MISSING).reduce((bits, [name, bit]) => (/_BROKEN$|^EYE_/.test(name) ? bits : bits | bit), 0)

/** Only damaged bodies submit instances. All bodies of a build share the same pieces. `skinOf`: the baked body of a build. */
export function createWounds(THREE: Three, scene: THREE_NS.Object3D, loaded: LoadedAnatomy, skinOf: (skeleton: pure.Skeleton) => THREE_NS.BufferGeometry | null) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.78 })
  const batches = new Map<pure.Skeleton, Map<number, THREE_NS.InstancedMesh>>()
  const root = new THREE.Matrix4(), local = new THREE.Matrix4(), rotation = new THREE.Quaternion()
  const position = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1)
  return {
    begin() {
      for (const group of batches.values()) for (const mesh of group.values()) mesh.count = 0
    },
    /** `isPart`: the parts of `missing` themselves, off the body, are what is drawn. */
    draw(skeleton: pure.Skeleton, pose: skinning.BonePose, place: skinning.BodyPlace, missing = 0, isPart = false) {
      if (!(missing & TORN_OPEN)) return
      let group = batches.get(skeleton)
      if (!group) batches.set(skeleton, group = new Map())
      root.makeRotationY(place.yaw).setPosition(place.x, place.y ?? 0, place.z)
      const ends = endsShown(missing, isPart).map((end) => [end.flag * 2 + (end.up ? 1 : 0) + PLUGS, end.joint, end] as const)
      const stumps = regions.flatMap(([flag, joint]) => {
        const side = flag === MISSING.ARM_L || flag === MISSING.OPEN_CHEST ? MISSING.SIDE_L : flag === MISSING.ARM_R ? MISSING.SIDE_R : 0
        // the stump of an arm lost before its side is on the side
        return missing & flag && (missing & side) !== 0 === (isPart && flag !== MISSING.OPEN_CHEST) ? [[flag, joint, null] as const] : []
      })
      // the jaw's own place, closed (a head that is gone took it along)
      const throat = !isPart && missing & MISSING.JAW && !(missing & MISSING.SKULL) ? [[THROAT, 'head', null] as const] : []
      for (const [key, joint, end] of [...stumps, ...ends, ...throat]) {
        let mesh = group.get(key)
        if (!mesh || mesh.count === mesh.instanceMatrix.count) {
          const previous = mesh
          mesh = new THREE.InstancedMesh(previous?.geometry ?? (end ? plugGeometry(THREE, skeleton, end) : key === THROAT ? throatGeometry(THREE, skeleton) : woundGeometry(THREE, skeleton, loaded, joint, skinOf(skeleton))), material, previous ? previous.count * 2 : 8)
          mesh.name = 'anatomy:' + joint
          mesh.count = previous?.count ?? 0
          mesh.frustumCulled = false
          if (previous) {
            mesh.instanceMatrix.array.set(previous.instanceMatrix.array)
            previous.removeFromParent()
            previous.dispose()
          }
          group.set(key, mesh)
          scene.add(mesh)
        }
        const j = skeleton.index.get(joint)!
        local.compose(position.fromArray(pose.position, j * 3), rotation.fromArray(pose.orientation, j * 4), scale)
        mesh.setMatrixAt(mesh.count++, local.premultiply(root))
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      for (const group of batches.values()) for (const mesh of group.values()) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.dispose()
      }
      batches.clear()
      material.dispose()
    },
  }
}
