import type * as THREE_NS from 'three'

import { buildWeaponModelById } from '../models'
import { modelKit } from '../models/kit'

/**
 * What a sidearm and its magazines are carried in, made to the measure of the very model: a moulded holster and a pouch of sleeves. Both are drawn in the frame of a body's socket
 * (`createCarrySockets` of game-characters-three): the origin on the body, z out of it, y up. A gun hangs muzzle down with its top to the body's front; a magazine base plate up.
 */
type Three = typeof THREE_NS
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

/** The holster's wall and the room it leaves round the gun, metres; how much of the slide's rear and of the grip it leaves out, and how much lower the mouth is cut at the front: the gun turns to the target as soon as its muzzle is over it. */
const SHELL = { wall: 0.0028, room: 0.0014, bare: 0.052, behindTrigger: 0.012, cut: 0.066 } as const
/**
 * How the gun hangs at the socket: `drop` under it and leaning by `cant` (below zero the muzzle to the front). Higher, or with the muzzle to the back,
 * the wrist would bend to the little finger past its 28 degrees and the elbow go behind the trunk past the 60 a shoulder extends.
 */
export const HOLSTER_HANG = {
  waist: { drop: 0.11, cant: -0.3 },
  thigh: { drop: -0.06, cant: 0 },
  chest: { drop: 0.03, cant: -1.4 },
  ankle: { drop: 0, cant: 0 },
} as const
export type HolsterPlace = keyof typeof HOLSTER_HANG
/** The hanger: a plate on the belt that goes down between the holster and the body, `behindGun` past the mouth. */
const BACKING = { thick: 0.003, breadth: 0.05, above: 0.024, behindGun: 0.075 } as const
/** The pouch: its wall, the room round a magazine, the share of the magazine it covers, the gap between two sleeves. */
const POUCH = { wall: 0.0024, room: 0.001, covers: 0.72, gap: 0.005 } as const

export interface PistolHolster {
  readonly root: THREE_NS.Group
  /** Where the gun's model stands when it is home, in the root's frame. */
  readonly gun: Frame
  /** How far the gun is drawn straight up before it is clear of the shell, metres. */
  readonly clear: number
  /** The way the gun is drawn, in the root's frame. */
  readonly out: THREE_NS.Vector3
  dispose(): void
}

export interface MagazinePouch {
  readonly root: THREE_NS.Group
  /** Where each magazine (the model's `parts.mag` frame) stands when it is home, in the root's frame. */
  readonly homes: readonly Frame[]
  readonly clear: number
  dispose(): void
}

const disposer = (root: THREE_NS.Object3D, owned: readonly { dispose(): void }[]) => (): void => {
  root.removeFromParent()
  for (const each of owned) each.dispose()
}

const boundsIn = (THREE: Three, root: THREE_NS.Object3D, part: THREE_NS.Object3D): THREE_NS.Box3 => {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const out = new THREE.Box3()
  const box = new THREE.Box3()
  part.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    out.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
  })
  return out
}

const leather = (THREE: Three, color: number, roughness: number): THREE_NS.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 })

/** The holster of a handgun for a body's right side (`side` 'L' its mirror image). Undefined for a weapon with no slide and trigger. */
export const buildPistolHolster = (THREE: Three, weapon: string, side: 'R' | 'L' = 'R', place: HolsterPlace = 'waist'): PistolHolster | undefined => {
  const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  if (!model?.parts.slide || !model.parts.trigger) return undefined
  const slide = boundsIn(THREE, model.root, model.parts.slide)
  const whole = boundsIn(THREE, model.root, model.root)
  const trigger = boundsIn(THREE, model.root, model.parts.trigger)
  const { wall, room, bare, behindTrigger, cut } = SHELL
  // the outline of what goes in, in the gun's frame: the slide and the dust cover, and the guard under them, open at the rear
  const guardFront = trigger.max.x + 0.024
  const guardLow = trigger.min.y - 0.012
  const cover = slide.min.y - 0.02
  const top = slide.max.y + room
  const front = whole.max.x + room + 0.002
  const rear = slide.min.x + bare
  const low = trigger.min.x - behindTrigger
  const outline = (off: number): THREE_NS.Vector2[] => [
    new THREE.Vector2(rear + cut, top + off),
    new THREE.Vector2(front + off, top + off),
    new THREE.Vector2(front + off, cover - off),
    new THREE.Vector2(guardFront + off + 0.012, cover - off),
    new THREE.Vector2(guardFront + off, guardLow - off),
    new THREE.Vector2(Math.max(rear, low), guardLow - off),
  ]
  const half = (Math.max(slide.max.z, -slide.min.z)) + room
  const material = leather(THREE, 0x232527, 0.62)
  const edge = leather(THREE, 0x17191b, 0.75)
  const inner = outline(0), outer = outline(wall)
  // the rim round the gun, open where the grip comes out
  const rim = new THREE.Shape([...outer, ...inner.slice().reverse()])
  const rimGeometry = new THREE.ExtrudeGeometry(rim, { depth: half * 2, bevelEnabled: false }).translate(0, 0, -half)
  const cheek = new THREE.Shape(outer)
  const cheekGeometry = new THREE.ExtrudeGeometry(cheek, { depth: wall, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelOffset: -0.0008, bevelSegments: 2 })
  const gun = new THREE.Group()
  const add = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, paint: THREE_NS.Material): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, paint)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  add(gun, rimGeometry, edge)
  add(gun, cheekGeometry, material).position.z = half
  add(gun, cheekGeometry, material).position.z = -half - wall
  // muzzle down, the slide's top to the front: +x of the socket on the right side, -x on the left one
  const facing = side === 'R' ? 1 : -1
  const muzzle = new THREE.Vector3(0, -1, 0)
  const up = new THREE.Vector3(facing, 0, 0)
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(muzzle, up, new THREE.Vector3().crossVectors(muzzle, up)))
  const out = BACKING.thick + wall + 0.0008 + half + 0.001
  // the trigger's height is what hangs at the socket, the slide's middle across it
  const hang = { ...HOLSTER_HANG[place], ...(globalThis as any).__K }
  // turned about the point of the slide's middle where the shell begins
  const pivot = new THREE.Vector3(rear, (slide.min.y + slide.max.y) / 2, 0)
  gun.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -facing * hang.cant))
  gun.position.set(0, -hang.drop + 0.03, out).sub(pivot.applyQuaternion(gun.quaternion))
  const root = new THREE.Group()
  root.name = `holster:${weapon}`
  root.add(gun)
  const kit = modelKit(THREE)
  const tall = BACKING.above + hang.drop - 0.03 + BACKING.behindGun
  // on the belt it hangs upright; on a vest or strapped to a limb it lies behind the shell, along it
  const mount = kit.pivot(root)
  if (place !== 'waist') {
    const middle = new THREE.Vector3((rear + front) / 2 - 0.02, (slide.min.y + slide.max.y) / 2, 0).applyQuaternion(gun.quaternion).add(gun.position)
    mount.position.set(middle.x, middle.y, 0)
    mount.rotation.z = -facing * hang.cant
  }
  const length = place === 'waist' ? tall : front - rear - 0.03
  const backing = kit.box(mount, place === 'waist' ? BACKING.breadth : 0.034, length, BACKING.thick, edge, 0, place === 'waist' ? BACKING.above - tall / 2 : 0, BACKING.thick / 2)
  backing.name = 'backing'
  for (const [x, y] of [[-0.018, 0.006], [0.018, 0.006]] as const) if (place === 'waist') kit.cylinderZ(root, 0.0036, 0.0016, kit.M.dark, x, y, BACKING.thick + 0.0008, 14)
  return { root, gun: { position: gun.position.clone(), quaternion: gun.quaternion.clone() }, clear: front - rear - cut + 0.006, out: new THREE.Vector3(-1, 0, 0).applyQuaternion(gun.quaternion), dispose: disposer(root, [rimGeometry, cheekGeometry, material, edge]) }
}

/** A pouch of `count` sleeves for the magazines of a handgun, side by side, their base plates out of the top. Undefined for a weapon with no box magazine. */
export const buildMagazinePouch = (THREE: Three, weapon: string, options: { readonly count?: number; /** The hand that takes the magazines. */ readonly hand?: 'R' | 'L' } = {}): MagazinePouch | undefined => {
  const { count = 2, hand = 'L' } = options
  const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  const magazine = model?.parts.mag
  if (!magazine) return undefined
  const box = boundsIn(THREE, magazine, magazine)
  const size = box.getSize(new THREE.Vector3())
  const middle = box.getCenter(new THREE.Vector3())
  const { wall, room, covers, gap } = POUCH
  // the body of the magazine, without the lip of its base plate
  const inside = { x: size.x + room * 2, z: size.z + room * 2, y: size.y * covers }
  const outside = { x: inside.x + wall * 2, z: inside.z + wall * 2 }
  const root = new THREE.Group()
  root.name = `pouch:${weapon}`
  const material = leather(THREE, 0x1c1e20, 0.78)
  const thread = leather(THREE, 0x4a4d50, 0.9)
  const round = Math.min(outside.x, outside.z) * 0.22
  const ring = (x: number, z: number, r: number): THREE_NS.Vector2[] => {
    const shape = new THREE.Shape()
    shape.absarc(x / 2 - r, z / 2 - r, r, 0, Math.PI / 2, false)
    shape.absarc(-x / 2 + r, z / 2 - r, r, Math.PI / 2, Math.PI, false)
    shape.absarc(-x / 2 + r, -z / 2 + r, r, Math.PI, Math.PI * 1.5, false)
    shape.absarc(x / 2 - r, -z / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false)
    return shape.getPoints(5)
  }
  const sleeve = new THREE.Shape(ring(outside.x, outside.z, round))
  sleeve.holes.push(new THREE.Path(ring(inside.x, inside.z, Math.max(0.001, round - wall)).reverse()))
  const walls = new THREE.ExtrudeGeometry(sleeve, { depth: inside.y, bevelEnabled: false }).rotateX(-Math.PI / 2)
  const floor = new THREE.ExtrudeGeometry(new THREE.Shape(ring(outside.x - 0.001, outside.z - 0.001, round)), { depth: wall, bevelEnabled: false }).rotateX(-Math.PI / 2)
  const kit = modelKit(THREE)
  const pitch = outside.x + gap
  const depth = BACKING.thick + outside.z / 2 - 0.0006
  const mouth = 0.018
  const homes: Frame[] = []
  const panel = { x: outside.x * 0.74, y: inside.y * 0.86 }
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch
    for (const [geometry, y] of [[walls, mouth - inside.y], [floor, mouth - inside.y - wall]] as const) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.position.set(x, y, depth)
      root.add(mesh)
    }
    // the leather face with its line of thread and its two rivets
    const face = depth + outside.z / 2
    kit.box(root, panel.x, panel.y, 0.0024, material, x, mouth - inside.y / 2, face + 0.0006)
    const line = face + 0.0021
    for (const s of [-1, 1]) kit.box(root, 0.0007, panel.y - 0.012, 0.0006, thread, x + s * (panel.x / 2 - 0.0032), mouth - inside.y / 2, line)
    for (const s of [-1, 1]) kit.cylinderZ(root, 0.0026, 0.0014, kit.M.dark, x + s * panel.x * 0.24, mouth - inside.y / 2 - panel.y * 0.36, face + 0.0024, 12)
    // base plate up; one hand finds the magazine as the mirror image of the other
    const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(hand === 'L' ? 0 : 1, 0, hand === 'L' ? 1 : 0), Math.PI)
    const position = new THREE.Vector3(x, mouth - inside.y + size.y / 2 + 0.0006, depth).sub(middle.clone().applyQuaternion(quaternion))
    homes.push({ position, quaternion })
  }
  const breadth = pitch * count - gap
  kit.box(root, breadth * 0.96, inside.y * 0.94, BACKING.thick, material, 0, mouth - inside.y / 2, BACKING.thick / 2)
  return { root, homes, clear: inside.y + 0.012, dispose: disposer(root, [walls, floor, material, thread]) }
}
