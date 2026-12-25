import type * as THREE_NS from 'three'
import type { DestructibleSpec, PartSpec, Vec3 } from '@adatechnology/game-contracts'
import { SHIELDS, forArm } from '@adatechnology/game-weapons'
import type { ShieldContract, ShieldId } from '@adatechnology/game-weapons'

import { fistRound } from '../fx/hand-hold'

type Three = typeof THREE_NS

/** How far the grip's stand-offs, the edging and the frame of the view port stand out of the panel, metres. */
const EDGE = { out: 0.004, over: 0.014 } as const
const FRAME = { wide: 0.014, out: 0.012 } as const
const POST = { half: 0.008, foot: 0.022 } as const
/** The sling's rings on the back, a share of the height over the middle. */
export const SLING_RING = { up: 0.26, half: 0.011 } as const
/** The pad under the forearm: half its height, metres. */
export const PAD = { half: 0.032 } as const
/** Clear of the panels beside it, so no two faces lie in one plane. */
const CLEAR = 0.0015
const COLOURS = { panel: 0x23272b, edge: 0x0c0d0e, metal: 0x3a3e42, view: 0xc2d6d6 } as const

type Slab = { readonly id: string; readonly material: string; readonly thickness: number; readonly low: number; readonly high: number }

/** The flat panels of the middle, top to bottom: the clear part stands between two of the panel. */
const middleOf = ({ size, viewPort, layers }: ShieldContract): readonly Slab[] => {
  const top = size.height / 2, viewTop = top - viewPort.below, viewLow = viewTop - viewPort.height
  return [
    { id: 'panel_top', ...layers.panel, low: viewTop, high: top },
    { id: 'view_port', ...layers.viewPort, low: viewLow, high: viewTop },
    { id: 'panel', ...layers.panel, low: -top, high: viewLow },
  ]
}

const partOf = (id: string, material: string, size: Vec3, position: Vec3, turn = 0): PartSpec => ({
  id, material, shape: { kind: 'box', size }, position, thickness: Math.min(...size), ...(turn ? { rotation: [0, turn, 0] as Vec3 } : {}),
})

/** How far behind the panel the middle of the forearm lies with the fist on the bar, metres. */
export const forearmDepth = ({ grip }: ShieldContract): number => -grip.at[0] - fistRound(grip.half).depth

/** What the shield is to the destruction: its layers as thick as they are, fastened to the middle panel. */
export const shieldSpec = (id: ShieldId = 'ballistic_shield', arm: 'R' | 'L' = 'L'): DestructibleSpec => {
  const shield = SHIELDS[id]
  const { size, layers, grip } = shield
  const { thickness } = layers.panel
  const parts = middleOf(shield).map((slab) => {
    const at = slab.id === 'view_port' ? layers.panel.thickness / 2 : slab.thickness / 2
    return partOf(slab.id, slab.material, [slab.thickness, slab.high - slab.low, size.middle], [at, (slab.high + slab.low) / 2, 0])
  })
  for (const [name, side] of [['wing_left', -1], ['wing_right', 1]] as const) {
    const [x, z] = alongWing(shield, side, size.wing / 2, thickness / 2)
    parts.push(partOf(name, layers.panel.material, [thickness, size.height, size.wing], [x, 0, z], -side * size.wingTurn))
  }
  parts.push({ ...partOf('grip', 'steel', [2 * grip.half, grip.length, 2 * grip.half], [grip.at[0], grip.at[1], forArm(arm, grip.at[2])]), rotation: [-forArm(arm, grip.lean), 0, 0] as Vec3, fill: 0.3 })
  return { name: id, parts, joints: parts.filter((part) => part.id !== 'panel').map((part) => ({ a: 'panel', b: part.id, kind: part.id === 'grip' ? ('bolt' as const) : ('fused' as const) })) }
}

/** A point of a wing: `along` it from the middle panel's edge and `out` of its back. */
const alongWing = ({ size }: ShieldContract, side: number, along: number, out: number): readonly [number, number] => [
  -along * Math.sin(size.wingTurn) + out * Math.cos(size.wingTurn),
  side * (size.middle / 2 + along * Math.cos(size.wingTurn) + out * Math.sin(size.wingTurn)),
]

/** The item of the world a shield made for each arm is. */
export const shieldItemId = (id: ShieldId, arm: 'R' | 'L'): string => (arm === 'L' ? id : `${id}_right`)

/** The shield as drawn, in the frame of its contract. Every mesh says the part it draws, so a hole and a mark stay on it. */
export const buildShieldModel = (THREE: Three, id: ShieldId = 'ballistic_shield', /** The arm it is made for. */ arm: 'R' | 'L' = 'L'): THREE_NS.Group => {
  const shield = SHIELDS[id]
  const { size, layers, grip, viewPort } = shield
  const { thickness } = layers.panel
  const root = new THREE.Group()
  root.name = id
  const painted = (color: number, roughness: number, metalness = 0): THREE_NS.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const materials = {
    panel: painted(COLOURS.panel, 0.82), edge: painted(COLOURS.edge, 0.95), metal: painted(COLOURS.metal, 0.5, 0.6),
    view: new THREE.MeshStandardMaterial({ color: COLOURS.view, roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false }),
  }
  const add = (geometry: THREE_NS.BufferGeometry, look: keyof typeof materials, part: string, material: string): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, materials[look])
    mesh.name = `${part}:${look}`
    mesh.castShadow = look !== 'view'
    mesh.receiveShadow = true
    Object.assign(mesh.userData, { destructionPart: part, destructionMaterial: material })
    root.add(mesh)
    return mesh
  }
  const block = (from: Vec3, to: Vec3): THREE_NS.BufferGeometry =>
    new THREE.BoxGeometry(to[0] - from[0], to[1] - from[1], to[2] - from[2]).translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2)
  /** An upright plate with this outline seen from over it (x, z), from `low` to `high`. */
  const plate = (outline: readonly (readonly [number, number])[], low: number, high: number): THREE_NS.BufferGeometry => {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))
    return new THREE.ExtrudeGeometry(shape, { depth: high - low, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, low, 0)
  }
  const merged = (list: readonly THREE_NS.BufferGeometry[]): THREE_NS.BufferGeometry => {
    const flat = list.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry))
    const out = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'uv'] as const) {
      const arrays = flat.map((geometry) => geometry.getAttribute(name).array)
      const all = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0))
      let at = 0
      for (const array of arrays) {
        all.set(array, at)
        at += array.length
      }
      out.setAttribute(name, new THREE.BufferAttribute(all, name === 'uv' ? 2 : 3))
    }
    return out
  }
  const top = size.height / 2, half = size.middle / 2
  // the plates meet on the mitre of the two faces, so there is no wedge of air at the fold
  const mitre = Math.tan(size.wingTurn / 2)
  const middle = (out: number, back: number): readonly (readonly [number, number])[] => [[-back, -half + back * mitre], [-back, half - back * mitre], [out, half + out * mitre], [out, -half - out * mitre]]
  const wing = (side: number, out: number, back: number, from = 0): readonly (readonly [number, number])[] => {
    const inner = from > 0 ? [alongWing(shield, side, from, -back), alongWing(shield, side, from, out)] : [[-back, side * (half - back * mitre)] as const, [out, side * (half + out * mitre)] as const]
    return [inner[0]!, alongWing(shield, side, size.wing + (from > 0 ? EDGE.out : 0), -back), alongWing(shield, side, size.wing + (from > 0 ? EDGE.out : 0), out), inner[1]!]
  }
  const rim = { out: thickness + EDGE.out, back: EDGE.out }
  for (const slab of middleOf(shield)) {
    if (slab.id === 'view_port') {
      const [x0, x1] = [(thickness - slab.thickness) / 2, (thickness + slab.thickness) / 2]
      add(block([x0, slab.low + CLEAR, -half + 4 * CLEAR], [x1, slab.high - CLEAR, half - 4 * CLEAR]), 'view', slab.id, slab.material)
      const front = x1 + FRAME.out / 3
      add(merged([-1, 1].flatMap((side) => {
        const z = side * (half - 5 * CLEAR)
        const inner = z - side * FRAME.wide
        return [block([x1 + 0.0004, slab.low + CLEAR * 2, Math.min(z, inner)], [front, slab.high - CLEAR * 2, Math.max(z, inner)])]
      })), 'edge', slab.id, slab.material)
      continue
    }
    add(plate(middle(thickness, 0), slab.low, slab.high), 'panel', slab.id, slab.material)
    const atTop = slab.id === 'panel_top'
    const [low, high] = atTop ? [top - EDGE.over, top + EDGE.out] : [-top - EDGE.out, -top + EDGE.over]
    const [frameLow, frameHigh] = atTop ? [slab.low + CLEAR, slab.low + FRAME.wide] : [slab.high - FRAME.wide, slab.high - CLEAR]
    add(merged([plate(middle(rim.out, rim.back), low, high), block([thickness + 0.0004, frameLow, -half + 5 * CLEAR], [thickness + FRAME.out, frameHigh, half - 5 * CLEAR])]), 'edge', slab.id, slab.material)
  }
  const ringAt = size.height * SLING_RING.up
  for (const [name, side] of [['wing_left', -1], ['wing_right', 1]] as const) {
    add(plate(wing(side, thickness, 0), -top, top), 'panel', name, layers.panel.material)
    add(merged([
      plate(wing(side, rim.out, rim.back), top - EDGE.over, top + EDGE.out),
      plate(wing(side, rim.out, rim.back), -top - EDGE.out, -top + EDGE.over),
      plate(wing(side, rim.out, rim.back, size.wing - EDGE.over), -top + EDGE.over, top - EDGE.over),
    ]), 'edge', name, layers.panel.material)
    const [x, z] = alongWing(shield, side, size.wing * 0.35, -0.006)
    add(new THREE.TorusGeometry(SLING_RING.half, 0.0028, 6, 14).rotateY(Math.PI / 2 - side * size.wingTurn).translate(x, ringAt, z), 'metal', name, layers.panel.material)
  }
  const [gx, gy] = grip.at, gz = forArm(arm, grip.at[2])
  /** Square to the leaning bar, about its middle: y along it, z along the forearm. */
  const leant = (geometry: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry => geometry.rotateX(-forArm(arm, grip.lean)).translate(0, gy, gz)
  add(leant(new THREE.CylinderGeometry(grip.half, grip.half, grip.length, 16).translate(gx, 0, 0)), 'edge', 'grip', 'steel')
  // the two posts hold the bar at its ends, past the fist
  add(leant(merged([-1, 1].flatMap((end) => {
    const y = end * (grip.length / 2 + POST.half)
    return [
      block([gx - grip.half * 0.9, y - POST.half, -POST.half * 1.4], [-0.004, y + POST.half, POST.half * 1.4]),
      block([-0.0039, y - POST.foot, -POST.foot], [-0.0004, y + POST.foot, POST.foot]),
    ]
  }))), 'metal', 'grip', 'steel')
  const { along, broad, round } = shield.forearm
  const from = forArm(arm, -along - broad), to = forArm(arm, -along + broad)
  add(leant(block([-forearmDepth(shield) + round, -PAD.half, Math.min(from, to)], [-0.0004, PAD.half, Math.max(from, to)])), 'edge', 'panel', layers.panel.material)
  root.userData.viewPortAt = [thickness / 2, top - viewPort.below - viewPort.height / 2, 0]
  return root
}
