import type * as THREE_NS from 'three'

import { buildWeaponModelById } from '../models'
import type { WeaponModel } from '../models'
import { modelKit } from '../models/kit'
import type { SpeedLoader } from '../models/speed-loader'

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
/** The pouch: its wall, the room round a magazine, the share of the magazine it covers, the gap between two sleeves., and how wide the sleeves side by side may be. */
const POUCH = { wall: 0.0024, room: 0.001, covers: 0.72, gap: 0.005, widest: 0.13 } as const

/** An accessory on the gun: where it is mounted and the room it takes, in the gun's frame. */
export type Fitted = { readonly mount: string; readonly room: THREE_NS.Box3 }
/** How much of the shell is left whole at the end when it is cut for a suppressor, metres. */
const ENDS = 0.035
/** The widest accessory a holster is stood off the body for, metres across. */
const WIDEST = 0.034

export interface PistolHolster {
  readonly root: THREE_NS.Group
  /** Where the gun's model stands when it is home, in the root's frame. */
  readonly gun: Frame
  /** How far the gun is drawn straight up before it is clear of the shell, metres, with what it has on now. */
  readonly clear: number
  /** Another shell for what the gun has on: deeper under a light, open at the end for a suppressor to go through, cut lower for a sight on the barrel. */
  suit(on: readonly Fitted[]): void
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

export const boundsIn = (THREE: Three, root: THREE_NS.Object3D, part: THREE_NS.Object3D): THREE_NS.Box3 => {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const out = new THREE.Box3()
  const into = new THREE.Matrix4(), point = new THREE.Vector3()
  // point by point: the box of a box turned with a raked magazine is half as wide again as what is drawn
  part.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    const at = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    into.multiplyMatrices(inverse, mesh.matrixWorld)
    for (let i = 0; at && i < at.count; i++) out.expandByPoint(point.fromBufferAttribute(at, i).applyMatrix4(into))
  })
  return out
}

/** The box of the upper part of a magazine in its own frame: its body, without the base plate. */
const topOf = (THREE: Three, magazine: THREE_NS.Object3D, whole: THREE_NS.Box3): THREE_NS.Box3 => {
  const from = whole.min.y + (whole.max.y - whole.min.y) * 0.6
  const inverse = magazine.matrixWorld.clone().invert()
  const out = new THREE.Box3(), point = new THREE.Vector3(), into = new THREE.Matrix4()
  magazine.traverse((object) => {
    const at = (object as THREE_NS.Mesh).geometry?.getAttribute('position')
    into.multiplyMatrices(inverse, object.matrixWorld)
    for (let i = 0; at && i < at.count; i++) if (point.fromBufferAttribute(at, i).applyMatrix4(into).y > from) out.expandByPoint(point)
  })
  return out.isEmpty() ? whole : out
}

const leather = (THREE: Three, color: number, roughness: number): THREE_NS.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 })

/** The pouch of a handgun's accessories on the belt: its outside, metres, and how much of it is under the belt's line. */
const KIT = { wide: 0.066, tall: 0.112, deep: 0.05, wall: 0.0026, under: 0.092 } as const
export interface AccessoryPouch {
  readonly root: THREE_NS.Group
  /** The middle of its floor, in the root's frame. */
  readonly floor: THREE_NS.Vector3
  /** How far a piece is lifted to be out of it, metres. */
  readonly clear: number
  dispose(): void
}

/** An open pouch for a light, a laser, a suppressor or a sight, its flap folded back against the body. */
export const buildAccessoryPouch = (THREE: Three): AccessoryPouch => {
  const { wide, tall, deep, wall, under } = KIT
  const root = new THREE.Group()
  root.name = 'pouch:accessories'
  const cloth = leather(THREE, 0x2b2d29, 0.92), trim = leather(THREE, 0x1b1c1a, 0.85)
  const kit = modelKit(THREE)
  const middle = tall / 2 - under, front = BACKING.thick + deep
  kit.box(root, wide, tall, BACKING.thick, cloth, 0, middle, BACKING.thick / 2)
  kit.box(root, wide, tall, wall, cloth, 0, middle, front - wall / 2)
  for (const side of [-1, 1]) kit.box(root, wall, tall - 0.001, deep - wall, cloth, side * (wide / 2 - wall / 2 - 0.0004), middle, BACKING.thick + (deep - wall) / 2)
  kit.box(root, wide - 0.001, wall, deep - wall, cloth, 0, wall / 2 - under + 0.0004, BACKING.thick + (deep - wall) / 2)
  kit.box(root, wide * 0.96, 0.034, 0.0022, trim, 0, tall - under + 0.012, BACKING.thick + 0.0014)
  kit.box(root, 0.018, tall * 0.7, 0.0016, trim, 0, middle - tall * 0.1, front + 0.0005)
  return { root, floor: new THREE.Vector3(0, wall - under + 0.001, BACKING.thick + deep / 2 - wall / 2), clear: tall + 0.01, dispose: disposer(root, [cloth, trim]) }
}

/** What of a revolver goes into its holster, as the slide of a pistol does: from the rear of the drum's window to the muzzle, as wide as the barrel. */
const revolverTop = (THREE: Three, model: WeaponModel, drum: THREE_NS.Box3): THREE_NS.Box3 => {
  const whole = boundsIn(THREE, model.root, model.root)
  // `SHELL.bare` is measured from the rear of a slide: the shell of a revolver begins just behind its drum
  return new THREE.Box3(new THREE.Vector3(drum.min.x - SHELL.bare - 0.004, drum.min.y, -0.0105), new THREE.Vector3(whole.max.x, whole.max.y, 0.0105))
}
/** The points of an outline on one side of `x` (`way` -1 behind it, 1 ahead), with those where it crosses. `cutLine` leaves an open line open; `cutAt` closes it. */
const cutLine = (THREE: Three, line: readonly THREE_NS.Vector2[], x: number, way: 1 | -1, closed = false): THREE_NS.Vector2[] => {
  const out: THREE_NS.Vector2[] = []
  line.forEach((point, index) => {
    if ((point.x - x) * way >= 0) out.push(point)
    const next = line[index + 1] ?? (closed ? line[0] : undefined)
    if (next && (point.x - x) * (next.x - x) < 0) out.push(new THREE.Vector2(x, point.y + ((next.y - point.y) * (x - point.x)) / (next.x - point.x)))
  })
  return out
}
const cutAt = (THREE: Three, line: readonly THREE_NS.Vector2[], x: number, way: 1 | -1): THREE_NS.Vector2[] => cutLine(THREE, line, x, way, true)

/** The box round what is drawn of a gun past `value` of an axis (`way` 1 above it, -1 under), in its frame; of a piece that begins before it, from where it crosses. */
const drawnPast = (THREE: Three, root: THREE_NS.Object3D, axis: 'x' | 'y', value: number, way: 1 | -1): THREE_NS.Box3 => {
  const box = new THREE.Box3(), into = new THREE.Matrix4(), corners = [0, 1, 2].map(() => new THREE.Vector3()), cross = new THREE.Vector3()
  root.updateWorldMatrix(true, true)
  root.traverse((object) => {
    const { geometry } = object as THREE_NS.Mesh
    const at = geometry?.getAttribute('position')
    if (!at) return
    into.copy(root.matrixWorld).invert().multiply(object.matrixWorld)
    const count = geometry.index?.count ?? at.count
    for (let i = 0; i < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(at, geometry.index?.getX(i + k) ?? i + k).applyMatrix4(into))
      corners.forEach((corner, k) => {
        const next = corners[(k + 1) % 3]!
        if ((corner[axis] - value) * way >= 0) box.expandByPoint(corner)
        if ((corner[axis] - value) * (next[axis] - value) < 0) box.expandByPoint(cross.lerpVectors(corner, next, (value - corner[axis]) / (next[axis] - corner[axis])))
      })
    }
  })
  return box
}

/** The holster of a handgun for a body's right side (`side` 'L' its mirror image). Undefined for a weapon with neither a slide nor a cylinder. */
export const buildPistolHolster = (THREE: Three, weapon: string, side: 'R' | 'L' = 'R', place: HolsterPlace = 'waist'): PistolHolster | undefined => {
  const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  const { slide: slidePart, trigger: triggerPart, cylinder: drum } = model?.parts ?? {}
  if (!model || !triggerPart || !(slidePart || drum)) return undefined
  const drumRoom = drum ? boundsIn(THREE, model.root, drum) : null
  // a revolver has no slide: its top strap, its barrel and the drum are what goes in
  const slide = slidePart ? boundsIn(THREE, model.root, slidePart) : revolverTop(THREE, model, drumRoom!)
  const whole = boundsIn(THREE, model.root, model.root)
  const trigger = boundsIn(THREE, model.root, triggerPart)
  const { wall, room, bare, behindTrigger, cut } = SHELL
  // the outline of what goes in, in the gun's frame: the slide and the dust cover, and the guard under them, open at the rear
  const guardLow = trigger.min.y - 0.012
  // both as they are drawn, a rail lower on one than on another and a guard longer: at one measure for all, the rail of a P320 and the guard of a Glock came out through the leather
  const ahead = drawnPast(THREE, model.root, 'x', trigger.max.x + 0.04, 1)
  const guardFront = Math.max(trigger.max.x + 0.024, drawnPast(THREE, model.root, 'y', ahead.min.y - 0.003, -1).max.x + room)
  const rear = slide.min.x + bare
  const low = trigger.min.x - behindTrigger
  const slim = Math.max(slide.max.z, -slide.min.z, ahead.max.z, -ahead.min.z) + room
  /** The shell bulges over the drum of a revolver as far as `to`, `half` on each side. */
  const bulge = drumRoom ? { to: drumRoom.max.x + room + 0.002, half: Math.max(drumRoom.max.z, -drumRoom.min.z) + room } : null
  /** The shell's measures round the gun with what is on it. */
  const shellFor = (on: readonly Fitted[]) => {
    const can = on.find(({ mount }) => mount === 'muzzle'), light = on.find(({ mount }) => mount === 'rail_bottom'), sight = on.find(({ mount }) => mount === 'rail_top')
    const front = Math.max(whole.max.x + room + 0.002, light ? light.room.max.x + room : 0)
    // for a suppressor the mouth is cut nearly to the end: the gun is that much longer to draw
    const mouth = Math.max(rear + cut, sight ? sight.room.max.x + 0.004 : 0, can ? front - ENDS : 0)
    const deep = Math.min(slide.min.y - 0.02, ahead.min.y - room, light ? light.room.min.y - room : 0, can ? can.room.min.y - room : 0)
    return {
      half: Math.max(slim, ...on.filter(({ mount }) => mount !== 'rail_top').map(({ room: takes }) => Math.max(takes.max.z, -takes.min.z) + room)),
      cover: deep,
      /** The cover is a step above the trigger guard's; or the shell is one line under both. */
      stepped: deep - guardLow > 0.012,
      top: Math.max(slide.max.y + room, can ? can.room.max.y + room : 0),
      front,
      mouth,
      open: Boolean(can),
      clear: (can ? can.room.max.x : front) - mouth + 0.006,
    }
  }
  const { front } = shellFor([])
  const material = leather(THREE, 0x232527, 0.62)
  const edge = leather(THREE, 0x17191b, 0.75)
  const gun = new THREE.Group()
  const add = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, paint: THREE_NS.Material): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, paint)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const shell = new THREE.Group()
  gun.add(shell)
  let made: readonly THREE_NS.BufferGeometry[] = []
  let suited = '', clear = 0
  const suit = (on: readonly Fitted[]): void => {
    const key = JSON.stringify(on.map(({ mount, room: { min, max } }) => [mount, ...min.toArray(), ...max.toArray()]))
    if (key === suited) return
    suited = key
    shell.clear()
    for (const geometry of made) geometry.dispose()
    const fits = shellFor(on)
    const { half, cover, top, front: end, mouth, open, stepped } = fits
    const lowest = Math.min(cover, guardLow), front = stepped ? cover : lowest
    clear = fits.clear
    const outline = (off: number): THREE_NS.Vector2[] => [
      new THREE.Vector2(mouth, top + off),
      new THREE.Vector2(end + (open ? 0 : off), top + off),
      new THREE.Vector2(end + (open ? 0 : off), front - off),
      ...(stepped ? [new THREE.Vector2(guardFront + off + 0.012, cover - off), new THREE.Vector2(guardFront + off, guardLow - off)] : []),
      new THREE.Vector2(Math.max(rear, low), lowest - off),
    ]
    const inner = outline(0), outer = outline(wall)
    // the rim round the gun, open where the grip comes out, and at the end for what goes through it
    const rims = (open ? [[0, 2], [2, outer.length]] : [[0, outer.length]]).map(([from, to]) => new THREE.Shape([...outer.slice(from, to), ...inner.slice(from, to).reverse()]))
    const rimGeometry = new THREE.ExtrudeGeometry(rims, { depth: half * 2, bevelEnabled: false }).translate(0, 0, -half)
    const cheekOf = (points: readonly THREE_NS.Vector2[]): THREE_NS.BufferGeometry => new THREE.ExtrudeGeometry(new THREE.Shape([...points]), { depth: wall, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelOffset: -0.0008, bevelSegments: 2 })
    const cheeks = (geometry: THREE_NS.BufferGeometry, off: number): void => {
      add(shell, geometry, material).position.z = off
      add(shell, geometry, material).position.z = -off - wall
    }
    if (!bulge || bulge.half <= half) {
      const cheekGeometry = cheekOf(outer)
      made = [rimGeometry, cheekGeometry]
      add(shell, rimGeometry, edge)
      cheeks(cheekGeometry, half)
      return
    }
    // two cheeks on each side, over the drum and along the barrel, and the step between them; the rim as wide as each
    const over = cutAt(THREE, outer, bulge.to, -1), along = cutAt(THREE, outer, bulge.to, 1)
    const rimOf = (points: readonly THREE_NS.Vector2[], lining: readonly THREE_NS.Vector2[], breadth: number): THREE_NS.BufferGeometry => new THREE.ExtrudeGeometry(new THREE.Shape([...points, ...[...lining].reverse()]), { depth: breadth * 2, bevelEnabled: false }).translate(0, 0, -breadth)
    const wide = rimOf(cutLine(THREE, outer, bulge.to, -1), cutLine(THREE, inner, bulge.to, -1), bulge.half), narrow = rimOf(cutLine(THREE, outer, bulge.to, 1), cutLine(THREE, inner, bulge.to, 1), half)
    const ys = over.filter(({ x }) => Math.abs(x - bulge.to) < 1e-9).map(({ y }) => y)
    const step = new THREE.BoxGeometry(wall, Math.max(...ys) - Math.min(...ys), bulge.half - half)
    made = [wide, narrow, cheekOf(over), cheekOf(along), step]
    rimGeometry.dispose()
    add(shell, wide, edge)
    add(shell, narrow, edge)
    cheeks(made[2]!, bulge.half)
    cheeks(made[3]!, half)
    for (const s of [-1, 1]) add(shell, step, material).position.set(bulge.to - wall / 2 - 0.0009, (Math.max(...ys) + Math.min(...ys)) / 2, (s * (bulge.half + half)) / 2)
  }
  suit([])
  // muzzle down, the slide's top to the front: +x of the socket on the right side, -x on the left one
  const facing = side === 'R' ? 1 : -1
  const muzzle = new THREE.Vector3(0, -1, 0)
  const up = new THREE.Vector3(facing, 0, 0)
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(muzzle, up, new THREE.Vector3().crossVectors(muzzle, up)))
  const out = BACKING.thick + wall + 0.0008 + Math.max(slim, bulge?.half ?? 0, WIDEST / 2 + room) + 0.001
  // the trigger's height is what hangs at the socket, the slide's middle across it
  const hang = HOLSTER_HANG[place]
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
  return { root, gun: { position: gun.position.clone(), quaternion: gun.quaternion.clone() }, get clear() { return clear }, suit, out: new THREE.Vector3(-1, 0, 0).applyQuaternion(gun.quaternion), dispose: disposer(root, [{ dispose: () => made.forEach((geometry) => geometry.dispose()) }, material, edge]) }
}

/** A pouch of `count` sleeves for the magazines of a handgun, side by side, their base plates out of the top. Undefined for a weapon with no box magazine. */
export const buildMagazinePouch = (THREE: Three, weapon: string, options: { readonly count?: number; /** The hand that takes the magazines. */ readonly hand?: 'R' | 'L' } = {}): MagazinePouch | undefined => {
  const { hand = 'L' } = options
  const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  const magazine = model?.parts.mag
  if (!magazine) return undefined
  const box = boundsIn(THREE, magazine, magazine)
  const size = box.getSize(new THREE.Vector3())
  const middle = box.getCenter(new THREE.Vector3())
  const { wall, room, covers, gap, widest } = POUCH
  // the body of the magazine goes in the sleeve, its base plate stays out: a plate may be nearly twice as long as the body
  const body = topOf(THREE, magazine, box)
  const across = body.getCenter(new THREE.Vector3())
  const inside = { x: body.max.x - body.min.x + room * 2, z: body.max.z - body.min.z + room * 2, y: size.y * covers }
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
  const pitch = Math.max(outside.x, size.x) + gap
  // as many as were asked for and fit side by side on the belt
  const count = Math.max(1, Math.min(options.count ?? 2, Math.floor((widest + gap) / pitch)))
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
    const position = new THREE.Vector3(x, mouth - inside.y + size.y / 2 + 0.0006, depth).sub(new THREE.Vector3(across.x, middle.y, across.z).applyQuaternion(quaternion))
    homes.push({ position, quaternion })
  }
  const breadth = pitch * (count - 1) + outside.x
  kit.box(root, breadth * 0.96, inside.y * 0.94, BACKING.thick, material, 0, mouth - inside.y / 2, BACKING.thick / 2)
  return { root, homes, clear: inside.y + 0.012, dispose: disposer(root, [walls, floor, material, thread]) }
}

/** The pouch of two speed loaders: its wall, the room round a loader, how much of the body stands out of it to be taken, how far the cups are apart. */
const LOADER_POUCH = { wall: 0.0024, room: 0.0012, out: 0.006, gap: 0.004 } as const
/** A pouch of round cups for the speed loaders of a revolver, their bullets down and their knobs out of the top. */
export const buildLoaderPouch = (THREE: Three, loader: SpeedLoader, count = 2): MagazinePouch => {
  const { wall, room, out, gap } = LOADER_POUCH
  const root = new THREE.Group()
  root.name = 'pouch:loader'
  const cloth = leather(THREE, 0x1c1e20, 0.78), trim = leather(THREE, 0x121314, 0.85)
  const kit = modelKit(THREE)
  const inside = loader.radius + room, outside = inside + wall
  const mouth = 0.018, deep = loader.ahead + 0.013 - out + 0.003
  const wallGeometry = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(outside, 0), new THREE.Vector2(outside, deep), new THREE.Vector2(inside, deep), new THREE.Vector2(inside, wall), new THREE.Vector2(0, wall)], 24)
  const middle = BACKING.thick + outside - 0.001
  const homes: Frame[] = []
  // the bullets down: x of the loader to -y of the socket
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2)
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (outside * 2 + gap)
    const cup = new THREE.Mesh(wallGeometry, cloth)
    cup.castShadow = cup.receiveShadow = true
    cup.position.set(x, mouth - deep, middle)
    root.add(cup)
    kit.box(root, outside * 1.1, 0.012, 0.0022, trim, x, mouth - 0.012, middle + outside + 0.0006)
    homes.push({ position: new THREE.Vector3(x, mouth - deep + wall + 0.0006 + loader.ahead, middle), quaternion: quaternion.clone() })
  }
  kit.box(root, (outside * 2 + gap) * count - gap - 0.004, deep * 0.94, BACKING.thick, trim, 0, mouth - deep / 2, BACKING.thick / 2)
  return { root, homes, clear: loader.ahead + 0.014, dispose: disposer(root, [wallGeometry, cloth, trim]) }
}
