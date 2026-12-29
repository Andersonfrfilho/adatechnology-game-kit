import type { THREE_NS, Three } from '../three'
import { BELT_ABOVE_HIP } from './belt-line'
import { labelTexture } from './label-texture'
import { loftGeometry, ringPoint } from './loft'
import type { Ring } from './loft'
import type { Mannequin } from './mannequin'

/**
 * The pieces of a uniform over the clothes painted on the skin (`MannequinClothes`): boots, cuffs, thigh pockets, knee pads, shoulder patches, a cap or a riot helmet with its visor, and what
 * hangs on the belt and the chest. Each is a shell or a band laid a few millimetres over the drawn rings of that very body and goes with the joint it is worn on. The vest, the duty belt and the
 * holsters are of `createCarryWear`, which the gun needs with or without a uniform.
 */
export type UniformLook = {
  /** The colour of what is sewn on (cuffs, pockets) and of the cap. */
  readonly cloth: number
  /** The colour of the boots, the knee pads and the gear. Default near black. */
  readonly gear?: number
  /** Without the boots: the feet are the body's own (paint them with no `MannequinClothes.boots`). */
  readonly isBarefoot?: boolean
  /** Only shoes over somebody's own clothes: nothing sewn on them. */
  readonly isPlain?: boolean
  readonly head?: 'cap' | 'helmet'
  readonly kneePads?: boolean
  /** On the shoulder patches and the cap: a short text over two colours. */
  readonly patch?: { readonly text: string; readonly field: number; readonly border: number }
  /** A radio on the chest, over the left strap of the vest. */
  readonly radio?: boolean
  /** Handcuffs' case and flashlight at the back of the belt. */
  readonly beltGear?: boolean
}

export type Uniform = { readonly pieces: readonly THREE_NS.Object3D[]; dispose(): void }

const GEAR = 0x15161a
/** The least a piece stands off what it is laid on, metres: nearer, the two faces flicker (CLAUDE.md §13). */
const CLEAR = 0.0022
const TAU = Math.PI * 2
/** Metres over the skin, and along it. */
const BOOT = { over: 0.007, lip: 0.0095, tall: 0.15, lipTall: 0.016, foot: 0.004, ankle: 0.0085, toe: 0.032 } as const
const CUFF = { over: 0.0035, tall: 0.034 } as const
const POCKET = { from: 0.34, to: 0.62, half: 0.62, over: [CLEAR, 0.013], flap: 0.2, flapOver: 0.016 } as const
const PAD = { above: 0.01, below: 0.12, half: 1.0, over: [CLEAR, 0.017] } as const
const PATCH = { from: 0.24, tall: 0.07, half: 0.62, over: [CLEAR, 0.004] } as const
/** `tilt`: how much lower its rim is for each metre behind the brow, down to over the nape. */
const CAP = { over: 0.013, band: 0.045, peak: 0.07, peakHalf: 0.95, dip: 0.02, tilt: 0.27, pressed: 0.82 } as const
const HELMET = { over: 0.032, below: 0.035, rim: 0.006, visor: { over: 0.058, half: 1.25, up: 0.06, down: 0.115 } } as const
/** The roundness of a cap or a helmet (2 an ellipsoid; more is fuller: the skull's own top is). */
const DOME = 2.3
const BESIDE_FROM = 0.7

const grown = (ring: Ring, by: number, y = ring.y): Ring => {
  const [cx, cz] = [ring.cx ?? 0, ring.cz ?? 0]
  const outline = ring.outline?.map(([x, z]): [number, number] => {
    const far = Math.hypot(x - cx, z - cz) || 1
    return [x + ((x - cx) / far) * by, z + ((z - cz) / far) * by]
  })
  return { ...ring, y, breadth: ring.breadth + 2 * by, depth: ring.depth + 2 * by, outline, station: undefined }
}

/** A shell over the whole of a piece: `by` out all round and past both its ends, or its caps lie on the piece's own. */
const sheathed = (rings: readonly Ring[], by: number): Ring[] => {
  const last = rings.length - 1
  return rings.map((ring, k) => grown(ring, by, ring.y + (k === 0 ? Math.sign(ring.y - rings[1]!.y) : k === last ? Math.sign(ring.y - rings[last - 1]!.y) : 0) * by))
}

/** The ring of a piece at height `y`, between the two it was drawn through. */
const ringAt = (rings: readonly Ring[], y: number): Ring => {
  const down = [...rings].sort((a, b) => b.y - a.y)
  const low = Math.min(down.length - 1, Math.max(1, down.findIndex((ring) => ring.y <= y) === -1 ? down.length - 1 : down.findIndex((ring) => ring.y <= y)))
  const [a, b] = [down[low - 1]!, down[low]!], share = Math.min(1, Math.max(0, (a.y - y) / (a.y - b.y || 1)))
  const mix = (p = 0, q = 0): number => p + (q - p) * share
  const outline = a.outline && b.outline && a.outline.length === b.outline.length ? a.outline.map(([x, z], k): [number, number] => [mix(x, b.outline![k]![0]), mix(z, b.outline![k]![1])]) : undefined
  return { y, breadth: mix(a.breadth, b.breadth), depth: mix(a.depth, b.depth), cx: mix(a.cx, b.cx), cz: mix(a.cz, b.cz), shape: mix(a.shape ?? 2, b.shape ?? 2), outline }
}

const pointOf = (ring: Ring, angle: number): readonly [number, number] => {
  if (!ring.outline) return ringPoint(ring, angle)
  const n = ring.outline.length, at = (((angle / TAU) % 1) + 1) % 1 * n, k = Math.floor(at), share = at - k
  const [p, q] = [ring.outline[k % n]!, ring.outline[(k + 1) % n]!]
  return [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share]
}

export const createUniform = (THREE: Three, mannequin: Mannequin, look: UniformLook): Uniform => {
  const { root, nodes, shot } = mannequin
  root.updateMatrixWorld(true)
  const pieces: THREE_NS.Object3D[] = []
  const made = new Set<{ dispose(): void }>()
  const material = (color: number, roughness: number, more: THREE_NS.MeshStandardMaterialParameters = {}): THREE_NS.MeshStandardMaterial => {
    const one = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...more })
    made.add(one)
    return one
  }
  const gear = material(look.gear ?? GEAR, 0.6), leather = material(look.gear ?? GEAR, 0.45), cloth = material(look.cloth, 0.92)
  const node = (id: string): THREE_NS.Object3D => {
    const found = nodes.get(id)
    if (!found) throw new Error(`uniform: the mannequin has no joint "${id}"`)
    return found
  }
  const childOf = (id: string, name: string): THREE_NS.Object3D => {
    const found = node(id).children.find((child) => child.name === name)
    if (!found) throw new Error(`uniform: no piece "${name}" under "${id}"`)
    return found
  }
  const ringsOf = (id: string, name: string): readonly Ring[] => childOf(id, name).userData.rings as readonly Ring[]
  const put = (joint: string, name: string, geometry: THREE_NS.BufferGeometry, of: THREE_NS.Material): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, of)
    mesh.name = `uniform:${name}`
    mesh.receiveShadow = true
    made.add(geometry)
    node(joint).add(mesh)
    pieces.push(mesh)
    return mesh
  }
  const shell = (joint: string, name: string, rings: readonly Ring[], of: THREE_NS.Material, caps = { start: true, end: true }): THREE_NS.Mesh => {
    const geometry = loftGeometry(THREE, rings, caps, rings[0]!.outline?.length)
    geometry.clearGroups()
    return put(joint, name, geometry, of)
  }
  /** A pad on part of a limb: from `low` to `high` along it, `half` radians either side of `middle`, between two heights over the skin; its outer face takes a label. */
  const pad = (joint: string, name: string, rings: readonly Ring[], [low, high]: readonly [number, number], middle: number, half: number, [under, over]: readonly [number, number], of: THREE_NS.Material): THREE_NS.Mesh => {
    const across = 12, up = 6, position: number[] = [], uv: number[] = [], index: number[] = []
    // rounded off toward its edges: the outer face comes down to the skin over the last share of the way
    const rise = (u: number, v: number): number => Math.min(1, Math.min(u, 1 - u) / 0.09) * Math.min(1, Math.min(v, 1 - v) / 0.17)
    for (let row = 0; row <= up; row++) {
      const v = row / up, ring = ringAt(rings, low + (high - low) * v), centre = [ring.cx ?? 0, ring.cz ?? 0] as const
      for (let k = 0; k <= across; k++) {
        const u = k / across, [x, z] = pointOf(ring, middle + (u * 2 - 1) * half), far = Math.hypot(x - centre[0], z - centre[1]) || 1, off = under + (over - under) * Math.sqrt(rise(u, v))
        position.push(x + ((x - centre[0]) / far) * off, ring.y, z + ((z - centre[1]) / far) * off)
        uv.push(u, v)
      }
    }
    for (let row = 0; row < up; row++) for (let k = 0; k < across; k++) {
      const a = row * (across + 1) + k, b = a + across + 1
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return put(joint, name, geometry, of)
  }
  const label = look.patch ? labelTexture(THREE, look.patch, [256, 160]) : null
  if (label) made.add(label)
  const patch = look.patch ? material(label ? 0xffffff : look.patch.field, 0.85, label ? { map: label } : {}) : null

  // ---- the limbs
  const thigh = childOf('pelvis', 'skin:pelvis').userData.thighRings as readonly Ring[]
  for (const side of ['L', 'R'] as const) {
    const lateral = side === 'L' ? Math.PI / 2 : -Math.PI / 2
    const shank = ringsOf(`knee${side}`, 'skin:shank'), end = shank[shank.length - 1]!.y, top = end + BOOT.tall
    const shaft = [top, top - BOOT.lipTall].map((y) => grown(ringAt(shank, y), BOOT.lip)).concat([0.985, 0.7, 0.4, 0.15, 0].map((s) => grown(ringAt(shank, end + (BOOT.tall - BOOT.lipTall) * s), BOOT.over)))
    if (!look.isBarefoot) {
      // open below, where the leg's own cap is: the ankle's piece goes on from inside it
      shell(`knee${side}`, 'boot-shaft', shaft, leather, { start: true, end: false })
      // the boot over the foot; its toe is one piece, not five
      const foot = childOf(`ankle${side}`, 'skin:foot'), footRings = foot.userData.rings as readonly Ring[]
      const boot = shell(`ankle${side}`, 'boot', sheathed(footRings, BOOT.foot), leather)
      boot.rotation.copy(foot.rotation)
      // and round the ankle, from inside the shaft into the foot
      const calf = shank[shank.length - 1]!, drop = node(`knee${side}`).position.clone().sub(node(`ankle${side}`).position)
      shell(`ankle${side}`, 'boot-ankle', [0.75, 0.4, 0, -0.5, -1].map((s) => grown({ ...calf, outline: undefined, cx: (calf.cx ?? 0) + drop.x, cz: (calf.cz ?? 0) + drop.z }, BOOT.ankle + 0.004 * Math.max(0, -s), (calf.breadth / 2) * s)), leather)
      const toes = node(`toes${side}`).children.filter((child) => child.name.startsWith('skin:toe') || child.name === `joint:toes${side}`)
      const each = toes.flatMap((toe) => (toe.userData.rings as readonly Ring[] | undefined) ?? []), last = footRings[footRings.length - 1]!
      const [left, right, tip, back] = [Math.min(...each.map((r) => (r.cx ?? 0) - r.breadth / 2)), Math.max(...each.map((r) => (r.cx ?? 0) + r.breadth / 2)), Math.max(...each.map((r) => r.y)), Math.min(...each.map((r) => r.y))]
      const soleAt = Math.max(...each.map((r) => (r.cz ?? 0) + r.depth / 2))
      const tall = Math.max(BOOT.toe, last.depth * 0.8)
      const cap = [[-0.25, 1, 1], [0.2, 1.02, 1], [0.5, 0.98, 0.96], [0.75, 0.86, 0.86], [0.92, 0.62, 0.7], [1, 0.3, 0.4]].map(([s, wide, high]): Ring => ({ y: back + (tip + 0.006 - back) * s!, breadth: (right - left + 2 * BOOT.foot) * wide!, depth: tall * high! + BOOT.foot, cx: (left + right) / 2, cz: soleAt + (BOOT.foot - tall * high!) / 2, shape: 2.6 }))
      shell(`toes${side}`, 'boot-toe', cap, leather).rotation.x = Math.PI / 2
      for (const toe of toes) toe.visible = false
    }

    const forearm = ringsOf(`forearm${side}`, 'skin:forearm'), wrist = forearm[forearm.length - 1]!.y
    if (look.isPlain) continue
    shell(`forearm${side}`, 'cuff', [wrist + CUFF.tall, wrist + CLEAR].map((y) => grown(ringAt(forearm, y), CUFF.over)), cloth)
    const leg = side === 'L' ? thigh : thigh.map((ring): Ring => ({ ...ring, cx: -(ring.cx ?? 0), outline: undefined })), long = Math.abs(node(`knee${side}`).position.y - node(`hip${side}`).position.y)
    pad(`hip${side}`, 'pocket', leg, [-long * POCKET.to, -long * POCKET.from], lateral, POCKET.half, POCKET.over, cloth)
    pad(`hip${side}`, 'pocket-flap', leg, [-long * (POCKET.from + (POCKET.to - POCKET.from) * POCKET.flap), -long * POCKET.from + 0.004], lateral, POCKET.half + 0.03, [POCKET.over[0], POCKET.flapOver], cloth)
    if (look.kneePads) pad(`knee${side}`, 'knee-pad', [grown(ringAt(leg, -long), 0, PAD.above), ...shank], [-PAD.below, PAD.above], 0, PAD.half, PAD.over, gear)
    if (patch) {
      const arm = ringsOf(`shoulder${side}`, 'skin:upperArm'), reach = Math.abs(arm[arm.length - 1]!.y)
      pad(`shoulder${side}`, 'patch', arm, [-reach * PATCH.from - PATCH.tall, -reach * PATCH.from], lateral, PATCH.half, PATCH.over, patch)
    }
  }
  // ---- the head
  if (look.head) {
    // a crop fits under a cap; nothing does under a helmet's padding
    mannequin.setHair(look.head === 'cap' ? 'fade' : 'none')
    const skull = [...ringsOf('head', 'cranium')].sort((a, b) => a.y - b.y), crown = skull[skull.length - 1]!.y
    const brow = Math.max(...node('head').children.filter((child) => child.name === 'brow').map((child) => child.position.y))
    /** A dome over the skull from the ring at `from` up, `by` clear of it all round and at the top. */
    const over = (from: number, by: number, steps: number): Ring[] => {
      const rim = grown(ringAt(skull, from), by), tall = crown + by - from, [cx, cz] = [rim.cx ?? 0, rim.cz ?? 0]
      return Array.from({ length: steps }, (_, k) => {
        const s = Math.sin((k / (steps - 1)) * (Math.PI / 2)), wide = Math.max(0.02, (1 - s ** DOME) ** (1 / DOME))
        return { ...rim, y: from + tall * s, breadth: rim.breadth * wide, depth: rim.depth * wide, outline: rim.outline?.map(([x, z]): [number, number] => [cx + (x - cx) * wide, cz + (z - cz) * wide]) }
      })
    }
    if (look.head === 'cap') {
      const low = brow + 0.012
      const front = grown(ringAt(skull, low + 0.004), CAP.over - 0.002), ahead = pointOf(front, 0)[1]
      /** How much lower the cap is at the back, all of it at its rim and none at its crown. */
      const drop = (y: number, z: number): number => Math.max(0, ahead - z) * CAP.tilt * Math.min(1, Math.max(0, (crown - y) / (crown - low)))
      const tilted = (geometry: THREE_NS.BufferGeometry): void => {
        const at = geometry.getAttribute('position')
        for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) - drop(at.getY(i), at.getZ(i)))
        geometry.computeVertexNormals()
      }
      tilted(shell('head', 'cap', over(low, CAP.over, 14), cloth).geometry)
      // the hair is pressed flat inside it
      const { cx = 0, cz = 0 } = ringAt(skull, low)
      const strands: THREE_NS.Mesh[] = []
      node('head').traverse((child) => child.name.startsWith('hair:') && strands.push(child as THREE_NS.Mesh))
      for (const hair of strands) {
        const at = hair.geometry.getAttribute('position')
        for (let i = 0; i < at.count; i++) {
          const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
          if (y > low - drop(low, z) + CAP.band / 4) at.setXYZ(i, cx + (x - cx) * CAP.pressed, low + (y - low) * CAP.pressed, cz + (z - cz) * CAP.pressed)
        }
        at.needsUpdate = true
      }
      const position: number[] = [], index: number[] = [], across = 16, out = 4
      for (const lift of [0.003, 0]) for (let j = 0; j <= out; j++) for (let k = 0; k <= across; k++) {
        const a = ((k / across) * 2 - 1) * CAP.peakHalf, [x, z] = pointOf(front, a), s = j / out, reach = CAP.peak * Math.cos((a / CAP.peakHalf) * (Math.PI / 2)) ** 0.6 * s
        position.push(x, low + 0.004 + lift - CAP.dip * s * s, z + reach)
      }
      const row = across + 1, sheet = (out + 1) * row
      for (let j = 0; j < out; j++) for (let k = 0; k < across; k++) {
        const a = j * row + k
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1, sheet + a, sheet + a + 1, sheet + a + row, sheet + a + 1, sheet + a + row + 1, sheet + a + row)
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      geometry.setIndex(index)
      tilted(geometry)
      put('head', 'cap-peak', geometry, gear)
      if (patch) pad('head', 'cap-badge', [grown(ringAt(skull, low), CAP.over), grown(ringAt(skull, low + CAP.band), CAP.over)], [low + 0.008, low + CAP.band - 0.004], 0, 0.3, [CLEAR, 0.004], patch)
    } else {
      const low = brow - HELMET.below, hard = material(look.gear ?? GEAR, 0.35), clear = material(0xbfd4dc, 0.1, { transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
      // open for the face: the front of the lowest rings is cut back to the brow
      const rings = over(brow + 0.012, HELMET.over, 12)
      shell('head', 'helmet', rings, hard)
      const { visor } = HELMET
      for (const [name, middle, half] of [['helmet-nape', Math.PI, 1.75]] as const) pad('head', name, [grown(ringAt(skull, low - 0.05), 0), grown(ringAt(skull, brow + 0.02), 0)], [low - 0.05, brow + 0.02], middle, half, [HELMET.over - 0.012, HELMET.over], hard)
      const faces = [low - visor.down, brow, brow + visor.up].map((y) => ({ ...grown(ringAt(skull, brow), 0), y }))
      pad('head', 'visor', faces, [brow - visor.down, brow + visor.up], 0, visor.half, [visor.over - 0.004, visor.over], clear)
    }
  }

  // ---- what hangs on the trunk, stood on whatever is worn there: a ray in from outside at an angle about it
  const mount = (joint: string, name: string, angle: number, height: number, off: number, parts: readonly (readonly [THREE_NS.BufferGeometry, THREE_NS.Material, readonly [number, number, number]])[]): void => {
    const way = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)), from = way.clone().multiplyScalar(BESIDE_FROM).setY(height)
    const hit = shot.ray({ origin: root.localToWorld(from.clone()).toArray(), direction: way.clone().negate().transformDirection(root.matrixWorld).toArray(), maxDistance: BESIDE_FROM, pass: --passes, ignored: (part) => !/pelvis|lumbar|thoracic|hip/.test(part) })
    if (!hit) return
    const group = new THREE.Group()
    group.name = `uniform:${name}`
    group.position.copy(from.addScaledVector(way, off - hit.distance)).sub(node(joint).position)
    group.rotation.y = angle
    for (const [geometry, of, at] of parts) {
      const mesh = new THREE.Mesh(geometry, of)
      mesh.position.set(...at)
      made.add(geometry)
      group.add(mesh)
    }
    node(joint).add(group)
    pieces.push(group)
  }
  if (look.radio) mount('thoracic', 'radio', 0.62, node('clavicleL').position.y - 0.12, 0.046, [[new THREE.BoxGeometry(0.052, 0.1, 0.03), gear, [0, 0, 0]], [new THREE.CylinderGeometry(0.0045, 0.006, 0.12, 10), gear, [0.014, 0.108, 0]], [new THREE.CylinderGeometry(0.008, 0.008, 0.014, 12), gear, [-0.012, 0.056, 0]]])
  if (look.beltGear) {
    const belt = node('hipL').position.y + BELT_ABOVE_HIP
    // the case's back clear of the belt's webbing under it
    mount('pelvis', 'cuffs', 2.75, belt - 0.01, 0.022, [[new THREE.BoxGeometry(0.06, 0.08, 0.026), leather, [0, 0, 0]], [new THREE.BoxGeometry(0.064, 0.03, 0.031), leather, [0, 0.028, 0]]])
    mount('pelvis', 'flashlight', -2.75, belt - 0.03, 0.026, [[new THREE.CylinderGeometry(0.013, 0.013, 0.13, 14), gear, [0, 0, 0]], [new THREE.CylinderGeometry(0.018, 0.014, 0.035, 14), gear, [0, 0.075, 0]]])
  }
  return {
    pieces,
    dispose() {
      for (const piece of pieces) piece.removeFromParent()
      for (const one of made) one.dispose()
    },
  }
}
/** A pass of rays of its own (`MannequinShot.ray`): the body stands still while its uniform is cut. */
let passes = -1e6
