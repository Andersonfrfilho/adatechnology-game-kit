import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { THREE_NS, Three } from '../three'
import type { MannequinKit } from './kit'
import { ringPoint } from './loft'
import type { Ring } from './loft'

/**
 * The skin over the joints (`MannequinOptions.coverJoints`): the mannequin is one rigid piece per segment with its balls and pins in view in the gaps; here a closed sleeve runs from the last ring of
 * the piece above a joint to the first ring of the piece below it and bends with them, so the limb is one surface (skin, or the cloth painted on it) and the test hardware is out of sight.
 * Each line of the sleeve is a cubic that leaves one piece along its surface and arrives along the other's: straight it continues the limb, bent it rounds the elbow or the knee. A turn about
 * the limb (the forearm's pronation) is not wrung out in the sleeve: its lines meet the ring below where the turn has taken it.
 */

/** `limbs`: the elbows, wrists, knees and ankles (bodies drawn from afar); `all`: every finger too. */
export type JointCover = 'limbs' | 'all'

/** One end of a sleeve, in the frame of the node it moves with: `points` around the ring and the way the surface runs there (from the upper piece to the lower one), unit. */
type SleeveEnd = { readonly node: THREE_NS.Object3D; readonly points: Float32Array; readonly ways: Float32Array }

/** Rings of a sleeve (its two ends included) and lines round it: as many as the pieces have. */
const LIMB = { rows: 8, segments: 24 } as const
const DIGIT = { rows: 6, segments: 24 } as const
/** The pull of a cubic's ends as a share of its chord: 1 straight, 1.17 for a quarter of a circle. */
const PULL = 1.1
/**
 * Where the lines of a sleeve are not the piece's own (the forearm turns under it, the thigh has more of them), it starts this far back over the piece and this much over its skin, metres: edge to
 * edge, they let specks of light through. Everywhere else it is welded edge to edge.
 */
const LAP = { back: 0.004, over: 0.0003 } as const
/** A finger's sleeve starts this deep over its root, in its own breadths, this much narrower there: inside the palm, or the ball of the thumb. */
const ROOT = { deep: 0.5, narrow: 0.6 } as const
/**
 * The ball of the thumb and the web to the index finger: each row is the outline round two circles, one on the thumb's first bone and one in the palm's edge, from over the root (`from`, in the
 * thumb's breadths) to this share of the bone (`to`); the palm's circle comes away to the thumb as the web ends. `fat`: the circle on the bone over the thumb's own; the mound rounds up over its first `rounds`, its root `tuck` of the thumb's breadth into the wrist.
 */
const BALL = { rows: 11, segments: 20, from: 0.6, to: 0.94, fat: 1.06, palmar: 0.08, rounds: 0.42, tuck: 0.9 } as const
const TAU = Math.PI * 2

const pointsOf = (ring: Ring, segments: number): Float32Array => {
  const out = new Float32Array(segments * 3)
  for (let k = 0; k < segments; k++) {
    const [x, z] = ring.outline ? ring.outline[Math.round((k / segments) * ring.outline.length)]! : ringPoint(ring, (k / segments) * TAU)
    out.set([x, ring.y, z], k * 3)
  }
  return out
}

/** The end of a sleeve at `ring`, its surface running from `before` to `after` (one of them the ring itself). */
const endAt = (node: THREE_NS.Object3D, ring: Ring, before: Ring, after: Ring, segments: number, isWelded = false): SleeveEnd => {
  const from = pointsOf(before, segments), to = pointsOf(after, segments), ways = new Float32Array(segments * 3)
  for (let k = 0; k < segments; k++) {
    const x = to[k * 3]! - from[k * 3]!, y = to[k * 3 + 1]! - from[k * 3 + 1]!, z = to[k * 3 + 2]! - from[k * 3 + 2]!
    const length = Math.hypot(x, y, z) || 1
    ways.set([x / length, y / length, z / length], k * 3)
  }
  const points = pointsOf(ring, segments), onto = before === ring ? 1 : -1
  if (!isWelded) for (let k = 0; k < segments; k++) {
    const o = k * 3, dx = points[o]! - (ring.cx ?? 0), dz = points[o + 2]! - (ring.cz ?? 0), out = Math.hypot(dx, dz) || 1
    points[o] = points[o]! + ways[o]! * LAP.back * onto + (dx / out) * LAP.over
    points[o + 1] = points[o + 1]! + ways[o + 1]! * LAP.back * onto
    points[o + 2] = points[o + 2]! + ways[o + 2]! * LAP.back * onto + (dz / out) * LAP.over
  }
  return { node, points, ways }
}

/** A ring moved: what a sleeve starts from inside a piece that has no ring there (a finger's root in the palm, the ankle in the foot). */
const moved = (ring: Ring, by: { readonly x?: number; readonly y: number; readonly z?: number; readonly scale?: number }): Ring => ({
  ...ring, y: by.y, breadth: ring.breadth * (by.scale ?? 1), depth: ring.depth * (by.scale ?? 1), cx: (ring.cx ?? 0) + (by.x ?? 0), cz: (ring.cz ?? 0) + (by.z ?? 0), outline: undefined, station: undefined,
})

export type JointSkins = { /** Moves the sleeves to where the nodes are; one whose joint has not moved costs a comparison. */ follow(): void }

export const createJointSkins = (options: { readonly THREE: Three; readonly kit: MannequinKit; readonly nodes: ReadonlyMap<string, THREE_NS.Object3D>; readonly cover: JointCover }): JointSkins => {
  const { THREE, kit, nodes, cover } = options
  const at = (id: string): THREE_NS.Object3D => {
    const node = nodes.get(id)
    if (!node) throw new Error(`joint skins: the mannequin has no joint "${id}"`)
    return node
  }
  const pieceOf = (id: string, name: string): readonly Ring[] => {
    const piece = at(id).children.find((child) => child.name === name)
    if (!piece) throw new Error(`joint skins: no piece "${name}" under "${id}"`)
    return piece.userData.rings as readonly Ring[]
  }
  const hardwareOf = (id: string): THREE_NS.Mesh | undefined => at(id).children.find((child) => child.name === `joint:${id}`) as THREE_NS.Mesh | undefined
  const last = (node: string, rings: readonly Ring[], segments: number, isWelded = false): SleeveEnd => endAt(at(node), rings[rings.length - 1]!, rings[rings.length - 2]!, rings[rings.length - 1]!, segments, isWelded)
  const first = (node: string, rings: readonly Ring[], segments: number, isWelded = false): SleeveEnd => endAt(at(node), rings[0]!, rings[0]!, rings[1]!, segments, isWelded)

  type Sleeve = { readonly upper: SleeveEnd; readonly lower: SleeveEnd; readonly position: THREE_NS.BufferAttribute; readonly normal: THREE_NS.BufferAttribute; readonly mesh: THREE_NS.Mesh; readonly rows: number; readonly segments: number; readonly seen: Float64Array }
  const sleeves: Sleeve[] = []
  const add = (joint: string, upper: SleeveEnd, lower: SleeveEnd, { rows, segments }: { readonly rows: number; readonly segments: number }): void => {
    const geometry = new THREE.BufferGeometry()
    const position = new THREE.BufferAttribute(new Float32Array(rows * segments * 3), 3), normal = new THREE.BufferAttribute(new Float32Array(rows * segments * 3), 3)
    position.setUsage(THREE.DynamicDrawUsage)
    normal.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', position)
    geometry.setAttribute('normal', normal)
    const index: number[] = []
    for (let row = 0; row < rows - 1; row++) {
      for (let k = 0; k < segments; k++) {
        const a = row * segments + k, b = row * segments + ((k + 1) % segments)
        index.push(a, a + segments, b, b, a + segments, b + segments)
      }
    }
    geometry.setIndex(index)
    const mesh = new THREE.Mesh(geometry, kit.material('body'))
    mesh.name = `skin:over:${joint}`
    lower.node.add(mesh)
    const hardware = hardwareOf(joint)
    if (hardware) hardware.visible = false
    sleeves.push({ upper, lower, position, normal, mesh, rows, segments, seen: new Float64Array(7).fill(Number.NaN) })
  }

  type Ball = { readonly bone: THREE_NS.Object3D; readonly wrist: THREE_NS.Object3D; /** The middles of each row's two circles and their radii: `onBone` in the bone's frame, `inPalm` in the wrist's. */ readonly onBone: Float32Array; readonly inPalm: Float32Array; readonly radii: Float32Array; readonly along: THREE_NS.Vector3; readonly mesh: THREE_NS.Mesh; readonly seen: Float64Array }
  const balls: Ball[] = []
  const addBall = (side: 'L' | 'R', palm: readonly Ring[]): void => {
    const { rows, segments, from, to, fat, palmar, rounds, tuck } = BALL
    const bone = at(`thumbCMC${side}`), wrist = at(`wrist${side}`), rings = pieceOf(`thumbCMC${side}`, `skin:thumbCMC${side}`)
    const width = rings[0]!.breadth, offset = bone.position.clone().sub(wrist.position), end = at(`thumbMCP${side}`).position.clone().sub(bone.position)
    const along = end.clone().normalize(), length = end.length()
    const onBone = new Float32Array(rows * 3), inPalm = new Float32Array(rows * 3), radii = new Float32Array(rows * 2)
    for (let row = 0; row < rows; row++) {
      const s = row / (rows - 1), d = -from * width + (to * length + from * width) * s
      const point = along.clone().multiplyScalar(d)
      // the root of the mound runs into the wrist
      const sunk = width * tuck * Math.max(0, 1 - s / rounds) ** 2, from0 = Math.hypot(offset.x, offset.z) || 1
      onBone.set([point.x - (offset.x / from0) * sunk, point.y, point.z - (offset.z / from0) * sunk], row * 3)
      // the palm's ring at this height, and in from its edge on the thumb's side by the circle's own radius
      const y = Math.max(palm[2]!.y, Math.min(palm[0]!.y, offset.y + point.y)), high = y > palm[1]!.y ? 0 : 1, share = (palm[high]!.y - y) / (palm[high]!.y - palm[high + 1]!.y)
      const mix = (of: (ring: Ring) => number): number => of(palm[high]!) + (of(palm[high + 1]!) - of(palm[high]!)) * share
      const deep = mix((ring) => ring.breadth), flat = mix((ring) => ring.depth), cx = mix((ring) => ring.cx ?? 0), cz = mix((ring) => ring.cz ?? 0)
      // the hand's thickness is across x at rest, its breadth along z
      const [thick, broad] = deep < flat ? [deep, flat] : [flat, deep], radius = (thick / 2) * 0.96
      const web = s * s * s, bx = offset.x + point.x, bz = offset.z + point.z
      const px = cx + Math.sign(offset.x - cx || 1) * thick * palmar * (1 - s), pz = cz + Math.sign(offset.z - cz || 1) * (broad / 2 - radius * 1.5)
      inPalm.set([px + (bx - px) * web, offset.y + point.y, pz + (bz - pz) * web], row * 3)
      // it closes over the root and at the web's end
      const closes = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - s / rounds) ** 2))
      radii.set([(width / 2) * (fat - (fat - 0.97) * s) * Math.max(0.2, closes), (radius + ((width / 2) * 0.9 - radius) * web) * Math.max(0.2, closes)], row * 2)
    }
    const geometry = new THREE.BufferGeometry(), index: number[] = []
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * segments * 3), 3).setUsage(THREE.DynamicDrawUsage))
    for (let row = 0; row < rows - 1; row++) for (let k = 0; k < segments; k++) {
      const a = row * segments + k, b = row * segments + ((k + 1) % segments)
      index.push(a, b, a + segments, b, b + segments, a + segments)
    }
    for (let k = 1; k < segments - 1; k++) index.push(0, k + 1, k)
    geometry.setIndex(index)
    const mesh = new THREE.Mesh(geometry, kit.material('body'))
    mesh.name = `skin:over:thumb${side}`
    wrist.add(mesh)
    balls.push({ bone, wrist, onBone, inPalm, radii, along, mesh, seen: new Float64Array(4).fill(Number.NaN) })
  }

  for (const side of ['L', 'R'] as const) {
    const arm = pieceOf(`shoulder${side}`, 'skin:upperArm'), forearm = pieceOf(`forearm${side}`, 'skin:forearm'), palm = pieceOf(`wrist${side}`, 'skin:palm')
    const thigh = (at('pelvis').children.find((child) => child.name === 'skin:pelvis')!.userData.thighRings as readonly Ring[]), shank = pieceOf(`knee${side}`, 'skin:shank')
    // the left thigh is what the rings are drawn for: the right one is its mirror
    const mirrored = side === 'L' ? thigh : thigh.map((ring): Ring => ({ ...ring, cx: -(ring.cx ?? 0), outline: undefined }))
    add(`elbow${side}`, last(`shoulder${side}`, arm, LIMB.segments, true), first(`forearm${side}`, forearm, LIMB.segments), LIMB)
    add(`wrist${side}`, last(`forearm${side}`, forearm, LIMB.segments, true), first(`wrist${side}`, palm, LIMB.segments, true), LIMB)
    add(`knee${side}`, last(`hip${side}`, mirrored, LIMB.segments), first(`knee${side}`, shank, LIMB.segments, true), LIMB)
    const calf = shank[shank.length - 1]!, ankle = calf.breadth / 2
    // the shank's length is where its own last ring ends over the ankle: the same section goes on into the foot
    const drop = at(`knee${side}`).position.clone().sub(at(`ankle${side}`).position)
    const inFoot = (y: number): Ring => moved(calf, { x: drop.x, y, z: drop.z })
    add(`ankle${side}`, last(`knee${side}`, shank, LIMB.segments, true), endAt(at(`ankle${side}`), inFoot(-ankle), inFoot(0), inFoot(-ankle), LIMB.segments), LIMB)
    if (cover !== 'all') continue
    addBall(side, palm)
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'little']) {
      const chain = finger === 'thumb' ? ['CMC', 'MCP', 'IP'] : ['MCP', 'PIP', 'DIP']
      chain.forEach((joint, i) => {
        const id = `${finger}${joint}${side}`, rings = pieceOf(id, `skin:${id}`), root = rings[0]!
        if (i > 0) return add(id, last(`${finger}${chain[i - 1]!}${side}`, pieceOf(`${finger}${chain[i - 1]!}${side}`, `skin:${finger}${chain[i - 1]!}${side}`), DIGIT.segments, true), first(id, rings, DIGIT.segments, true), DIGIT)
        // the thumb's own is under the ball of the thumb
        if (finger === 'thumb') {
          const pin = hardwareOf(id)
          if (pin) discardObject3D(pin)
          return
        }
        // the root of a finger comes out of the palm, along itself as the hand lies at rest
        const wrist = at(`wrist${side}`), offset = at(id).position.clone().sub(wrist.position), lean = ((rings[1]!.cx ?? 0) - (root.cx ?? 0)) / (rings[1]!.y - root.y)
        const deep = root.breadth * ROOT.deep
        const inPalm = (y: number): Ring => moved(root, { x: offset.x + lean * (y - root.y), y: offset.y + y, z: offset.z, scale: 1 - (1 - ROOT.narrow) * (y / deep) })
        add(id, endAt(wrist, inPalm(deep), inPalm(deep), inPalm(0), DIGIT.segments, true), first(id, rings, DIGIT.segments, true), DIGIT)
      })
    }
  }
  // what no sleeve covers (the toes' pins, the fingers' from afar) takes the skin's colour
  for (const [id] of nodes) {
    const hardware = hardwareOf(id)
    if (hardware?.visible && !Array.isArray(hardware.material) && hardware.material === kit.material('joint')) hardware.material = kit.material('body')
  }

  const inverse = new THREE.Quaternion(), relative = new THREE.Quaternion(), offset = new THREE.Vector3()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), leaves = new THREE.Vector3(), arrives = new THREE.Vector3(), round = new THREE.Vector3(), along = new THREE.Vector3()
  const place = (sleeve: Sleeve): void => {
    const { upper, lower, position, normal, rows, segments, seen } = sleeve
    inverse.copy(lower.node.quaternion).invert()
    relative.copy(inverse).multiply(upper.node.quaternion)
    offset.copy(upper.node.position).sub(lower.node.position).applyQuaternion(inverse)
    if (seen[0] === relative.x && seen[1] === relative.y && seen[2] === relative.z && seen[3] === relative.w && seen[4] === offset.x && seen[5] === offset.y && seen[6] === offset.z) return
    seen[0] = relative.x
    seen[1] = relative.y
    seen[2] = relative.z
    seen[3] = relative.w
    seen[4] = offset.x
    seen[5] = offset.y
    seen[6] = offset.z
    // the turn about the limb between the two pieces, in lines of the ring below
    let twist = 2 * Math.atan2(relative.y, relative.w)
    if (twist > Math.PI) twist -= TAU
    else if (twist < -Math.PI) twist += TAU
    const turned = (twist / TAU) * segments
    const P = position.array as Float32Array, N = normal.array as Float32Array
    for (let k = 0; k < segments; k++) {
      const t = (((k + turned) % segments) + segments) % segments, low = Math.floor(t) % segments, high = (low + 1) % segments, share = t - Math.floor(t)
      a.fromArray(upper.points, k * 3).applyQuaternion(relative).add(offset)
      leaves.fromArray(upper.ways, k * 3).applyQuaternion(relative)
      b.fromArray(lower.points, low * 3).lerp(along.fromArray(lower.points, high * 3), share)
      arrives.fromArray(lower.ways, low * 3).lerp(along.fromArray(lower.ways, high * 3), share).normalize()
      const pull = PULL * a.distanceTo(b)
      for (let row = 0; row < rows; row++) {
        const s = row / (rows - 1), s2 = s * s, s3 = s2 * s
        const h0 = 2 * s3 - 3 * s2 + 1, h1 = (s3 - 2 * s2 + s) * pull, h2 = 3 * s2 - 2 * s3, h3 = (s3 - s2) * pull
        const o = (row * segments + k) * 3
        P[o] = a.x * h0 + leaves.x * h1 + b.x * h2 + arrives.x * h3
        P[o + 1] = a.y * h0 + leaves.y * h1 + b.y * h2 + arrives.y * h3
        P[o + 2] = a.z * h0 + leaves.z * h1 + b.z * h2 + arrives.z * h3
        // the way the line runs here, kept in the normals until the lines beside it are known
        const d0 = 6 * s2 - 6 * s, d1 = (3 * s2 - 4 * s + 1) * pull, d3 = (3 * s2 - 2 * s) * pull
        N[o] = d0 * (a.x - b.x) + d1 * leaves.x + d3 * arrives.x
        N[o + 1] = d0 * (a.y - b.y) + d1 * leaves.y + d3 * arrives.y
        N[o + 2] = d0 * (a.z - b.z) + d1 * leaves.z + d3 * arrives.z
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < segments; k++) {
        const o = (row * segments + k) * 3, before = (row * segments + ((k + segments - 1) % segments)) * 3, after = (row * segments + ((k + 1) % segments)) * 3
        round.set(P[after]! - P[before]!, P[after + 1]! - P[before + 1]!, P[after + 2]! - P[before + 2]!)
        along.set(N[o]!, N[o + 1]!, N[o + 2]!).cross(round).normalize()
        N[o] = along.x
        N[o + 1] = along.y
        N[o + 2] = along.z
      }
    }
    position.needsUpdate = true
    normal.needsUpdate = true
    sleeve.mesh.geometry.boundingSphere = null
    sleeve.mesh.geometry.boundingBox = null
  }
  const placeBall = ({ bone, wrist, onBone, inPalm, radii, along: way, mesh, seen }: Ball): void => {
    inverse.copy(wrist.quaternion).invert()
    relative.copy(inverse).multiply(bone.quaternion)
    if (seen[0] === relative.x && seen[1] === relative.y && seen[2] === relative.z && seen[3] === relative.w) return
    relative.toArray(seen)
    offset.copy(bone.position).sub(wrist.position).applyQuaternion(inverse)
    const position = mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute, { rows, segments } = BALL
    leaves.copy(way).applyQuaternion(relative)
    for (let row = 0; row < rows; row++) {
      a.fromArray(onBone, row * 3).applyQuaternion(relative).add(offset)
      b.fromArray(inPalm, row * 3)
      // out from the palm to the bone, square to the bone; and square to both
      arrives.copy(a).sub(b)
      arrives.addScaledVector(leaves, -arrives.dot(leaves))
      if (arrives.lengthSq() < 1e-10) arrives.set(0, 0, 1)
      arrives.normalize()
      round.crossVectors(leaves, arrives)
      for (let k = 0; k < segments; k++) {
        // half the row on each circle: the straight sides between them are the skin stretched over
        const angle = (k / segments) * TAU, c = Math.cos(angle), s = Math.sin(angle), onto = c >= 0 ? a : b, radius = radii[row * 2 + (c >= 0 ? 0 : 1)]!
        position.setXYZ(row * segments + k, onto.x + (arrives.x * c + round.x * s) * radius, onto.y + (arrives.y * c + round.y * s) * radius, onto.z + (arrives.z * c + round.z * s) * radius)
      }
    }
    position.needsUpdate = true
    mesh.geometry.computeVertexNormals()
    mesh.geometry.boundingSphere = null
    mesh.geometry.boundingBox = null
  }
  const follow = (): void => {
    for (const ball of balls) placeBall(ball)
    for (const sleeve of sleeves) place(sleeve)
  }
  follow()
  return { follow }
}
