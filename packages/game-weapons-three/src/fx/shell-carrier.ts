import type * as THREE_NS from 'three'

import { buildRound } from '../models/cartridge'
import type { CartridgeShape } from '../models/cartridge'
import { modelKit } from '../models/kit'
import { ACROSS, bandIndex, eased, faceOf, layRow, raiseOf, rowFrames, straighten, tiltOf, WEBBING } from './webbing-band'
import { limbField } from './worn-on-skin'
import type { LimbField } from './worn-on-skin'
import { discardObject3D, followWith, holdReader, holdsOn } from '@adatechnology/game-shapes-three'
import type { SurfaceHold } from '@adatechnology/game-shapes-three'
import type { CartridgeDims } from '@adatechnology/game-weapons'

type Three = typeof THREE_NS

/** A shell's place on the belt, in the frame of the belt's socket (y up, z out of the body). Its axis is the shell's x, from the rim: rim down. */
export interface ShellHome {
  readonly position: THREE_NS.Vector3
  readonly quaternion: THREE_NS.Quaternion
  /** The socket it is a place of; absent: the belt's. */
  readonly socket?: string
}

export interface ShellCarrier {
  readonly root: THREE_NS.Group
  readonly homes: readonly ShellHome[]
  /** The shell drawn in each loop: hidden while it is out of it. */
  readonly shells: readonly THREE_NS.Object3D[]
  /** The places by the order they are emptied: the bandoliers on the chest, then the belt from the end nearest the hand that takes them. */
  readonly order: readonly number[]
  /** The two bandoliers crossed on the chest, hung on `socket`. */
  readonly bandolier: { readonly root: THREE_NS.Group; readonly socket: string }
  dispose(): void
}

/** `above`: how much higher than halfway each shell sits in its loop, so its rim stays on the belt and not on the thigh, metres. */
const CARRIER = { count: 8, gap: 0.004, skin: 0.0035, out: 0.003, band: 0.03, thick: 0.004, above: 0.002 } as const

/**
 * The bandoliers, metres: the layers off the skin, where each leaves the shoulder's roof and the opposite flank (from the middle) the foot of the line they follow (`waist` on the chest, `loin` on the back) and the height they go round the flank at. `across`: +1 from
 * the shoulder of the hand on the grip, -1 from the other; the loops are at shares of the way down the front, clear of the crossing and of where the butt goes. Over the shoulder (`bend` under its
 * top and up) the band turns to run at `over` from the middle, on the trapezius, out of the way of the arm's cap.
 */
const BANDOLIER = { off: [0.006, 0.01], arm: 0.006, cap: 0.09, shoulder: 0.11, waist: 0.114, loin: 0.095, under: 0.035, low: 0.03, flank: 0.052, bend: 0.06, over: 0.095, overVest: 0.094, roof: 0.012, curve: 0.06, lean: 0.009, step: 0.012, smooth: 6, about: 2, loops: [{ across: -1, at: [0.34, 0.43] }, { across: 1, at: [0.3, 0.4, 0.65, 0.75, 0.85] }], turn: -Math.PI * 0.64 } as const

/** How far an arm presses into shells held in loops on webbing, metres: the loop and the strap give and the shell rolls, a plate does not. */
const SHELLS_GIVE = 0.025
/** The same into the shells of the belt, on leather close to the hip: less. */
const BELT_GIVE = 0.006
/** The least a loop of the belt is over the floor its body lies on, metres. */
const OVER_FLOOR = 0.002

/** How far over a band the skin past its edges is looked for from, metres: the root of the neck rises that much beside it. */
const PAST_REACH = 0.08

type Profile = readonly (readonly [number, number])[]

/** A profile (y, z) as webbing drawn tight over it lies: its convex hull, from its first point to its last the long way (over the top). */
const tight = (points: Profile): Profile => {
  const turn = (o: readonly [number, number], p: readonly [number, number], q: readonly [number, number]): number => (p[1] - o[1]) * (q[0] - o[0]) - (p[0] - o[0]) * (q[1] - o[1])
  const out: (readonly [number, number])[] = []
  for (const point of points) {
    while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, point) <= 0) out.pop()
    out.push(point)
  }
  return out
}

const lengthOf = (line: Profile): number => line.reduce((sum, point, i) => (i ? sum + Math.hypot(point[0] - line[i - 1]![0], point[1] - line[i - 1]![1]) : 0), 0)

/** The point `share` of the way along the line by its length, and the way out of it (y, z). */
const along = (line: Profile, share: number): { y: number; z: number; out: [number, number] } => {
  let left = lengthOf(line) * share
  for (let i = 1; ; i++) {
    const [ay, az] = line[i - 1]!, [by, bz] = line[i]!
    const length = Math.hypot(by - ay, bz - az)
    if (left <= length || i === line.length - 1) {
      const k = length > 0 ? Math.min(1, left / length) : 0
      return { y: ay + (by - ay) * k, z: az + (bz - az) * k, out: [-(bz - az) / length, (by - ay) / length] }
    }
    left -= length
  }
}

/** The gentler of the slopes on each side of a point; none over a ridge or a hollow. */
const gentler = (before: number, after: number): number => (before * after <= 0 ? 0 : Math.abs(before) < Math.abs(after) ? before : after)

/** A bandolier drawn: three outer corners a row, then its underside, and how each row lay when it was fitted. */
interface Band {
  readonly geometry: THREE_NS.BufferGeometry
  readonly rows: readonly { readonly across: THREE_NS.Vector3; readonly normal: THREE_NS.Vector3 }[]
}

/** The corner `i` of a band follows the one a row away (`from`), lifted `step` less than it. */
const spread = (position: THREE_NS.BufferAttribute, push: Float32Array, i: number, from: number): void => {
  const x = push[from * 3]!, y = push[from * 3 + 1]!, z = push[from * 3 + 2]!
  const length = Math.sqrt(x * x + y * y + z * z), own = push[i * 3]! ** 2 + push[i * 3 + 1]! ** 2 + push[i * 3 + 2]! ** 2
  const left = length - BANDOLIER.step / 2
  if (left <= 0 || left * left <= own) return
  const k = left / length
  position.setXYZ(i, position.getX(i) + x * k - push[i * 3]!, position.getY(i) + y * k - push[i * 3 + 1]!, position.getZ(i) + z * k - push[i * 3 + 2]!)
  push[i * 3] = x * k
  push[i * 3 + 1] = y * k
  push[i * 3 + 2] = z * k
}

/**
 * How far each corner of a band went from where it was laid (`went`, three numbers a corner), eased along the band: held to a strap at one row and to a fold of the skin at the next, they went each its own way.
 * The line is closed: its last row is its first.
 */
const easeAlong = (went: Float32Array, spare: Float32Array): void => {
  const row = ACROSS.length * 3, around = went.length - row
  for (let pass = 0; pass < BANDOLIER.smooth; pass++) {
    spare.set(went)
    for (let i = 0; i < went.length; i++) went[i] = (spare[(i + around - row) % around]! + spare[i]! * 2 + spare[(i + row) % around]!) / 4
  }
}

/** The meshes shown on `body`, whether or not the body itself is: seen through its own eyes it is hidden, and it is still what the gear is fitted to. */
const shownOn = (body: THREE_NS.Object3D): THREE_NS.Mesh[] => {
  const out: THREE_NS.Mesh[] = []
  for (const child of body.children) child.traverseVisible((node) => void ((node as THREE_NS.Mesh).isMesh && out.push(node as THREE_NS.Mesh)))
  return out
}

/** Loops of shells on the front of the belt and on two bandoliers crossed on the chest, rim down, where the support hand takes them one at a time. */
export const buildShellCarrier = (THREE: Three, cartridge: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }, side: 'R' | 'L' = 'R'): ShellCarrier => {
  const kit = modelKit(THREE)
  const root = new THREE.Group()
  root.name = 'shell-carrier'
  const radius = cartridge.dims.caseDiameter / 2000, length = cartridge.dims.caseLength / 1000
  const pitch = radius * 2 + CARRIER.gap
  const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
  const out = CARRIER.thick + radius + CARRIER.out
  const homes: ShellHome[] = [], shells: THREE_NS.Object3D[] = [], bands: THREE_NS.Mesh[] = [], loops: THREE_NS.Mesh[] = []
  for (let i = 0; i < CARRIER.count; i++) {
    const x = (i - (CARRIER.count - 1) / 2) * pitch
    const shell = buildRound(kit, cartridge.dims, cartridge.shape).group
    shell.position.set(x, -length / 2 + CARRIER.above, out)
    shell.quaternion.copy(upright)
    root.add(shell)
    // its piece of the band and the loop round it
    bands.push(kit.box(root, pitch, CARRIER.band, CARRIER.thick, kit.M.dark, x, 0, CARRIER.thick / 2))
    loops.push(kit.box(root, pitch * 0.96, CARRIER.band * 0.6, CARRIER.thick / 2, kit.M.dark, x, 0, out + radius))
    // a place is where its shell is drawn: the belt moves with the body
    homes.push(shell)
    shells.push(shell)
  }
  /** Each loop laid on what the belt is worn on, straight behind it: the band goes round the body with the belt, not across it. */
  const fit = (body: THREE_NS.Object3D): void => {
    body.updateMatrixWorld(true)
    const own = new Set<THREE_NS.Object3D>()
    root.traverse((node) => void own.add(node))
    const worn: THREE_NS.Object3D[] = shownOn(body).filter((node) => !own.has(node))
    const turn = root.getWorldQuaternion(new THREE.Quaternion()), back = new THREE.Vector3(0, 0, -1).applyQuaternion(turn)
    const ray = new THREE.Raycaster()
    const depths = bands.map((_, i) => {
      const x = (i - (CARRIER.count - 1) / 2) * pitch
      ray.set(root.localToWorld(new THREE.Vector3(x, 0, 0.12)), back)
      ray.far = 0.3
      const hit = ray.intersectObjects(worn, false)[0]
      return hit ? root.worldToLocal(hit.point.clone()).z : 0
    })
    const way = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), toward = new THREE.Vector3()
    /** How much further out the piece of the band at `x`, `z`, facing `way`, has to lie for none of it to be in what it goes round: the body curves under its height. */
    const proud = (x: number, z: number): number => {
      let most = 0
      toward.copy(way).negate().applyQuaternion(turn)
      for (const high of [-0.5, 0.5]) {
        root.localToWorld(from.set(x, high * CARRIER.band, z).addScaledVector(way, 0.06))
        ray.set(from, toward)
        const hit = ray.intersectObjects(worn, false)[0]
        if (hit) most = Math.max(most, 0.06 - hit.distance)
      }
      return most
    }
    for (let i = 0; i < CARRIER.count; i++) {
      const before = Math.max(0, i - 1), after = Math.min(CARRIER.count - 1, i + 1)
      // the way out of the surface, from the depths beside it
      const angle = Math.atan2(depths[before]! - depths[after]!, (after - before) * pitch)
      way.set(Math.sin(angle), 0, Math.cos(angle))
      const x = (i - (CARRIER.count - 1) / 2) * pitch
      // off the skin: the hips turn under it as the stance blades
      const z = depths[i]! + proud(x, depths[i]!) + CARRIER.skin
      const lay = (object: THREE_NS.Object3D, off: number, y: number): void => {
        object.position.set(x + way.x * off, y, z + way.z * off)
        object.quaternion.setFromAxisAngle(up, angle)
      }
      lay(bands[i]!, CARRIER.thick / 2, 0)
      lay(loops[i]!, out + radius, 0)
      lay(shells[i]!, out, -length / 2 + CARRIER.above)
      shells[i]!.userData.bend = shells[i]!.quaternion.clone()
      shells[i]!.quaternion.multiply(upright)
    }
    rideOn(body)
  }
  /** Each loop goes with the piece of the belt or of the vest it was laid on: that is pushed out where the hips and the belly fold. None goes into the floor `body` lies on. */
  const rideOn = (body: THREE_NS.Object3D): void => {
    const socket = root.parent
    const worn = socket?.parent?.children.find(({ name }) => name === (/Waist|Front/.test(socket.name) ? 'carry:belt' : 'carry:vest'))
    const ride = worn?.userData.ride as ((point: THREE_NS.Vector3) => void) | undefined
    const outAt = worn?.userData.outAt as ((angle: number) => number) | undefined
    if (!socket || !ride) return
    const seat = (socket.userData.seat ?? socket) as { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
    /** How far off the belt a point of the socket's is. */
    const offBelt = (point: THREE_NS.Vector3): number => {
      const { x, z } = point.clone().applyQuaternion(seat.quaternion).add(seat.position)
      return outAt ? Math.hypot(x, z) - outAt(Math.atan2(x, z)) : 0
    }
    // half the size of a piece of the band, of a loop and of a shell, each along its own axes
    const halves = [new THREE.Vector3(pitch / 2, CARRIER.band / 2, CARRIER.thick / 2), new THREE.Vector3(pitch * 0.48, CARRIER.band * 0.3, CARRIER.thick / 4), new THREE.Vector3(length / 2, radius, radius)]
    // each piece by its two ends, the shell's rim and mouth: laid on a fold it bridges it, as anything stiff does
    const pieces = [...bands, ...loops, ...shells.slice(0, CARRIER.count)].map((part, i) => {
      const [from, to] = i < CARRIER.count ? [-CARRIER.band / 2, CARRIER.band / 2] : i < CARRIER.count * 2 ? [-CARRIER.band * 0.3, CARRIER.band * 0.3] : [0, length]
      const way = new THREE.Vector3(i < CARRIER.count * 2 ? 0 : 1, i < CARRIER.count * 2 ? 1 : 0, 0).applyQuaternion(part.quaternion)
      const low = part.position.clone().addScaledVector(way, from), high = part.position.clone().addScaledVector(way, to)
      return { part, turn: part.quaternion.clone(), way, low, high, off: [offBelt(low), offBelt(high)] as const, share: -from / (to - from), half: halves[Math.floor(i / CARRIER.count)]! }
    })
    const a = new THREE.Vector3(), b = new THREE.Vector3(), turned = new THREE.Quaternion(), back = new THREE.Quaternion(), toBody = new THREE.Matrix4(), upward = new THREE.Vector3()
    const moved = (point: THREE_NS.Vector3, off: number): void => {
      point.applyQuaternion(seat.quaternion).add(seat.position)
      // the socket slides to the hip of a body that lies down: each loop stays as far off the belt as it was, which bends another way there
      const out = outAt ? (outAt(Math.atan2(point.x, point.z)) + off) / Math.hypot(point.x, point.z) : 1
      ride(point.set(point.x * out, point.y, point.z * out))
      point.sub(socket.position).applyQuaternion(back)
    }
    followWith(root, () => {
      back.copy(socket.quaternion).invert()
      for (const { part, turn, way, low, high, off, share } of pieces) {
        moved(a.copy(low), off[0])
        moved(b.copy(high), off[1])
        part.position.lerpVectors(a, b, share)
        part.quaternion.copy(turn).premultiply(turned.setFromUnitVectors(way, b.sub(a).normalize()))
      }
      // the floor presses a loop, with its shell and its piece of the band, back to the body
      const { elements } = toBody.copy(body.matrixWorld).invert().multiply(root.matrixWorld)
      const up = upward.set(elements[1]!, elements[5]!, elements[9]!)
      for (let i = 0; i < CARRIER.count; i++) {
        let sunk = 0
        for (let k = i; k < pieces.length; k += CARRIER.count) {
          const { part, half } = pieces[k]!
          // a shell is placed by its rim, the rest by the middle
          const middle = part.position.dot(up) + (k >= CARRIER.count * 2 ? a.set(half.x, 0, 0).applyQuaternion(part.quaternion).dot(up) : 0)
          b.copy(up).applyQuaternion(back.copy(part.quaternion).invert())
          sunk = Math.max(sunk, OVER_FLOOR - elements[13]! - middle + Math.abs(b.x) * half.x + Math.abs(b.y) * half.y + Math.abs(b.z) * half.z)
        }
        if (sunk > 0) for (let k = i; k < pieces.length; k += CARRIER.count) pieces[k]!.part.position.addScaledVector(up, sunk)
      }
    })
  }
  const read = holdReader(THREE)
  root.userData.fit = fit

  const bandolier = new THREE.Group()
  bandolier.name = 'shell-bandolier'
  bandolier.userData.gives = SHELLS_GIVE
  root.userData.gives = BELT_GIVE
  const chestSocket = `pouchChest${side === 'R' ? 'L' : 'R'}`
  /** The firing side, as the chest's x (its left). */
  const firing = side === 'R' ? -1 : 1
  const onChest = BANDOLIER.loops.flatMap(({ across, at }) => at.map((share) => ({ across, share })))
  const chestShells = onChest.map(() => {
    const shell = buildRound(kit, cartridge.dims, cartridge.shape).group
    bandolier.add(shell)
    homes.push({ position: shell.position, quaternion: shell.quaternion, socket: chestSocket })
    shells.push(shell)
    return shell
  })
  const chestLoops = onChest.map(() => kit.box(bandolier, radius * 2.3, CARRIER.band * 0.6, CARRIER.thick / 2, kit.M.dark, 0, 0, 0))
  const straps = BANDOLIER.loops.map(() => {
    const strap = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }))
    strap.name = 'bandolier-strap'
    bandolier.add(strap)
    return strap
  })
  /** The two bands laid on the drawn skin of the body that wears them, each over a shoulder, down the back and round the other flank, and each loop and shell on its band. */
  const fitChest = (body: THREE_NS.Object3D): void => {
    body.updateMatrixWorld(true)
    const chest = body.getObjectByName('thoracic')
    const skin = body.getObjectByName('skin:thoracic') as THREE_NS.Mesh | undefined
    const socket = bandolier.parent
    if (!chest || !skin || !socket) return
    skin.geometry.computeBoundingBox()
    const top = skin.geometry.boundingBox!.clone().applyMatrix4(chest.matrixWorld.clone().invert().multiply(skin.matrixWorld)).max.y - BANDOLIER.under
    // the trunk's skin and a vest over it: never an arm, nor what is in the hands
    const worn = shownOn(body).filter((node) => /^skin:(pelvis|lumbar|thoracic|neck)/.test(node.name) || node.parent?.name === 'carry:vest')
    // a piece of the vest may be wound inward on its far face: both faces of what is worn count, while it is fitted
    const materials = [...new Set(worn.map((node) => (node as THREE_NS.Mesh).material as THREE_NS.Material))]
    const sides = materials.map((material) => material.side)
    for (const material of materials) material.side = THREE.DoubleSide
    const toSocket = socket.matrixWorld.clone().invert().multiply(chest.matrixWorld)
    const turn = chest.getWorldQuaternion(new THREE.Quaternion())
    const ray = new THREE.Raycaster()
    ray.far = 0.8
    /** The first skin met from `from` going `way` (the chest's frame), or null. */
    const meet = (from: THREE_NS.Vector3, way: THREE_NS.Vector3): THREE_NS.Vector3 | null => {
      ray.set(chest.localToWorld(from.clone()), way.clone().applyQuaternion(turn))
      const hit = ray.intersectObjects(worn, false)[0]
      return hit ? chest.worldToLocal(hit.point.clone()) : null
    }
    /** The skin at `x`, `y` of the chest, seen from its front (1) or its back (-1), `off` metres out of it. */
    const on = (x: number, y: number, face: 1 | -1, off: number): THREE_NS.Vector3 => {
      const hit = meet(new THREE.Vector3(x, y, face * 0.4), new THREE.Vector3(0, 0, -face))
      return new THREE.Vector3(x, y, (hit ? hit.z : face * 0.06) + face * off)
    }
    const geometries: Band[] = []
    const fronts = BANDOLIER.loops.map(({ across }, n) => {
      const from = across * firing * BANDOLIER.shoulder, flank = -across * firing
      const off = BANDOLIER.off[n]!, over = across * firing * (worn.some((node) => node.parent?.name === 'carry:vest') ? BANDOLIER.overVest : BANDOLIER.over), bend = top - BANDOLIER.bend
      const line = (y: number, foot: number): number => from + ((flank * foot - from) * (top - y)) / (top - BANDOLIER.low)
      // the band's way in its own profile (y up, z ahead): up the front, over the shoulder and down the back
      const profile: [number, number][] = []
      const middle = (on(over, bend, 1, 0).z + on(over, bend, -1, 0).z) / 2
      const levels = 12, turns = 24
      const flat = (i: number): number => BANDOLIER.flank + ((bend - BANDOLIER.flank) * i) / levels
      for (let i = 0; i < levels; i++) profile.push([flat(i), on(line(flat(i), BANDOLIER.waist), flat(i), 1, 0).z])
      for (let i = 0; i <= turns; i++) {
        const angle = -Math.PI / 2 + (Math.PI * i) / turns
        const way = new THREE.Vector3(0, Math.cos(angle), -Math.sin(angle))
        const hit = meet(new THREE.Vector3(over, bend, middle).addScaledVector(way, 0.4), way.clone().negate())
        if (hit) profile.push([hit.y, hit.z])
      }
      for (let i = levels - 1; i >= 0; i--) profile.push([flat(i), on(line(flat(i), BANDOLIER.loin), flat(i), -1, 0).z])
      const drawn = tight(profile)
      const steps = Math.ceil(lengthOf(drawn) / BANDOLIER.step)
      const way: THREE_NS.Vector3[] = [], normals: THREE_NS.Vector3[] = []
      for (let i = 0; i <= steps; i++) {
        const { y, z, out } = along(drawn, i / steps)
        // it never faces down: where it leaves the edge of a plate for the flank the profile drops away, and the lift along that slope drew a corner far down the back
        normals.push(out[0] < 0 ? new THREE.Vector3(0, 0, Math.sign(out[1])) : new THREE.Vector3(0, out[0], out[1]))
        way.push(new THREE.Vector3(line(y, z > middle ? BANDOLIER.waist : BANDOLIER.loin), y, z))
      }
      // from where it leaves the line to the shoulder's roof it goes across by its own length: by its height it turned on the edge of a plate, where it goes back and hardly up, and folded there
      const roof = way.reduce((most, { y }) => Math.max(most, y), -Infinity) - BANDOLIER.roof
      const cross = (from: number, step: 1 | -1): void => {
        let first = from
        while (way[first]!.y < bend) first += step
        let last = first
        while (way[last]!.y < roof) last += step
        const left = way[first]!.x
        for (let i = first; i !== last; i += step) way[i]!.x = left + ((over - left) * (i - first)) / (last - first)
      }
      cross(0, 1)
      cross(steps, -1)
      for (const point of way) if (point.y >= roof) point.x = over
      // round the other flank, from the back end to the front one, drawn tight as the rest
      const axis = new THREE.Vector3(0, BANDOLIER.flank, middle)
      const [rear, fore] = [way[way.length - 1]!, way[0]!]
      const bearing = (point: THREE_NS.Vector3): number => Math.atan2((point.x - axis.x) * flank, point.z - axis.z)
      const [start, end] = [bearing(rear), bearing(fore)]
      const round = 18
      const girth: [number, number][] = [[(fore.x - axis.x) * flank, fore.z]]
      for (let i = 1; i < round; i++) {
        const angle = end + ((start - end) * i) / round
        const hit = meet(axis.clone().add(new THREE.Vector3(Math.sin(angle) * flank, 0, Math.cos(angle)).multiplyScalar(0.4)), new THREE.Vector3(-Math.sin(angle) * flank, 0, -Math.cos(angle)))
        if (hit) girth.push([(hit.x - axis.x) * flank, hit.z])
      }
      girth.push([(rear.x - axis.x) * flank, rear.z])
      // from one plate to the other it bridges the step down to the flank
      const belt = tight(girth), pieces = Math.ceil(lengthOf(belt) / BANDOLIER.step)
      for (let i = pieces - 1; i > 0; i--) {
        const { y: aside, z, out } = along(belt, i / pieces)
        way.push(new THREE.Vector3(axis.x + aside * flank, BANDOLIER.flank, z))
        normals.push(new THREE.Vector3(out[0] * flank, 0, out[1]))
      }
      way.push(fore.clone())
      normals.push(normals[0]!)
      // it turns from the front to the flank over a few rows, not in a fold
      let highs = way.map(({ y }) => y)
      for (let pass = 0; pass < 12; pass++) highs = eased(highs)
      way.forEach((point, i) => { if (point.y < BANDOLIER.flank + BANDOLIER.curve) point.y = highs[i]! })
      const frames = rowFrames(THREE, way, normals)
      const spot = new THREE.Vector3()
      /** How far out of the band's own layer `point` of a row that faces `normal` has to go to be off the skin under it; negative over a hollow. */
      const heightAt = (point: THREE_NS.Vector3, normal: THREE_NS.Vector3): number => {
        const hit = meet(spot.copy(point).addScaledVector(normal, 0.08), normal.clone().negate())
        return hit ? hit.sub(point).dot(normal) + off : -Infinity
      }
      // each row is straight across: it leans with the skin under its edges and none of it goes under
      const heights = way.map((point, i) => ACROSS.map((edge) => heightAt(point.clone().addScaledVector(frames[i]!.across, edge * WEBBING.half), frames[i]!.normal)) as [number, number, number])
      // over a hollow it leans out as the shoulder it hangs from does, facing the chest under it
      const tilts = eased(eased(heights.map(([low, middle, high], i) => {
        if (Math.max(low, middle, high) < -WEBBING.tilt) return -Math.sign(frames[i]!.across.x * over) * BANDOLIER.lean
        return tiltOf(low - Math.max(off, middle), high - Math.max(off, middle))
      })))
      const rows = way.map((middle, i) => ({ middle, ...frames[i]!, tilt: tilts[i]!, raise: raiseOf(heights[i]![0], Math.max(off, heights[i]![1]), heights[i]![2], tilts[i]!), low: heights[i]![0], high: heights[i]![2], at: ACROSS.map(() => new THREE.Vector3()) }))
      for (const row of rows) layRow(row.at, row)
      // nor any face between two rows: where the band turns, one can cut a corner of the body
      const between = new THREE.Vector3()
      for (let i = 1; i < rows.length; i++) {
        const [before, after] = [rows[i - 1]!, rows[i]!]
        const sunk = Math.max(0, ...ACROSS.map((_, k) => heightAt(between.addVectors(before.at[k]!, after.at[k]!).multiplyScalar(0.5), after.normal)))
        if (sunk < 1e-4) continue
        for (const row of [before, after]) {
          row.raise += sunk
          row.low += sunk
          row.high += sunk
          layRow(row.at, row)
        }
      }
      // the line is closed: its two ends are one row
      const [head, tail] = [rows[0]!, rows[rows.length - 1]!]
      head.raise = tail.raise = Math.max(head.raise, tail.raise)
      for (const row of [head, tail]) layRow(row.at, row)
      const outer = rows.flatMap(({ at }) => at.map((corner) => corner.clone().applyMatrix4(toSocket)))
      const facing = rows.map((row) => faceOf(new THREE.Vector3(), row).transformDirection(toSocket))
      const inner = outer.map((corner, i) => corner.clone().addScaledVector(facing[Math.floor(i / 3)]!, -WEBBING.thick))
      const geometry = straps[n]!.geometry
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([...outer, ...inner].flatMap((corner) => corner.toArray()), 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute([1, -1].flatMap((face) => facing.flatMap((out) => ACROSS.flatMap(() => out.clone().multiplyScalar(face).toArray()))), 3))
      geometry.setIndex(bandIndex(rows.length))
      geometries.push({ geometry, rows: rows.map(({ across, normal }) => ({ across: across.clone().transformDirection(toSocket), normal: normal.clone().transformDirection(toSocket) })) })
      /** The band's front where it is `share` of the way down from the shoulder. */
      const at = (share: number): THREE_NS.Vector3 => {
        const y = top + (BANDOLIER.low - top) * share
        const over = Math.max(1, rows.findIndex((row) => row.at[1]!.y >= y))
        const [below, above] = [rows[over - 1]!.at[1]!, rows[over]!.at[1]!]
        return new THREE.Vector3().lerpVectors(below, above, (y - below.y) / (above.y - below.y))
      }
      return { at }
    })
    const basis = new THREE.Matrix4(), away = new THREE.Vector3(), up = new THREE.Vector3(), flank = new THREE.Vector3()
    onChest.forEach(({ across, share }, i) => {
      const band = fronts[across < 0 ? 0 : 1]!
      const at = band.at(share)
      const step = 0.02
      // it lies on the side it is held by: at the edge of a plate the chest is far behind it, and across that edge a shell lay down pointing ahead
      const slope = (x: number, y: number): number => gentler(on(at.x + x, at.y + y, 1, 0).z - on(at.x, at.y, 1, 0).z, on(at.x, at.y, 1, 0).z - on(at.x - x, at.y - y, 1, 0).z) / step
      away.set(-slope(step, 0), -slope(0, step), 1).normalize()
      up.set(0, 1, 0).addScaledVector(away, -away.y).normalize()
      basis.makeBasis(up, flank.crossVectors(away, up), away)
      const lay = (object: THREE_NS.Object3D, off: number, along: number, shell: boolean): void => {
        object.position.copy(at).addScaledVector(away, off).addScaledVector(up, along).applyMatrix4(toSocket)
        object.quaternion.setFromRotationMatrix(basis).premultiply(new THREE.Quaternion().setFromRotationMatrix(toSocket))
        if (!shell) object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2))
      }
      lay(chestShells[i]!, CARRIER.out + radius, -length / 2, true)
      // a shell turned in its loop looks the same, and the hand comes to it from across the chest, not from inside it
      chestShells[i]!.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), BANDOLIER.turn))
      lay(chestLoops[i]!, CARRIER.out + radius * 2, 0, false)
    })
    // what an arm lifts goes away from the middle of the shoulders, and only there does an arm come under a band
    const shoulders = new THREE.Vector3(0, top - BANDOLIER.cap, 0)
    wear(body, worn, geometries, shoulders.applyMatrix4(toSocket), new THREE.Vector3(0, 1, 0).transformDirection(toSocket))
    materials.forEach((material, i) => { material.side = sides[i]! })
  }
  /** Each corner of the bands held to the skin under it, and over the cap of an arm that comes up under one. */
  const wear = (body: THREE_NS.Object3D, worn: readonly THREE_NS.Mesh[], bands: readonly Band[], shoulders: THREE_NS.Vector3, up: THREE_NS.Vector3): void => {
    const limbs: LimbField[] = []
    body.traverse((node) => void ((node as THREE_NS.Mesh).isMesh && node.name === 'skin:upperArm' && limbs.push(limbField(THREE, node as THREE_NS.Mesh))))
    bandolier.updateWorldMatrix(true, false)
    const held = bands.map(({ geometry, rows }) => {
      const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute, normal = geometry.getAttribute('normal') as THREE_NS.BufferAttribute
      position.setUsage(THREE.DynamicDrawUsage)
      const corners = Array.from({ length: rows.length * 3 }, (_, i) => i)
      const holds = holdsOn(THREE, {
        meshes: worn,
        points: corners.map((i) => bandolier.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i))),
        ways: corners.map((i) => new THREE.Vector3().fromBufferAttribute(normal, i).transformDirection(bandolier.matrixWorld)),
      })
      // the skin under each edge and on past it, out to as far as a fold can bring it in: an edge the skin brought nearer the middle goes on over that
      const edges = corners.filter((i) => i % 3 !== 1)
      const outward = [0, 1, 2].map((step) => holdsOn(THREE, {
        meshes: worn,
        points: edges.map((i) => bandolier.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i).addScaledVector(rows[(i - (i % 3)) / 3]!.across, ((i % 3) - 1) * step * (WEBBING.half / 2)))),
        ways: edges.map((i) => rows[(i - (i % 3)) / 3]!.normal.clone().transformDirection(bandolier.matrixWorld)),
        reach: PAST_REACH,
      }).map((hold) => hold && { ...hold, over: new THREE.Vector3() }))
      const past = edges.map((_, i) => outward.map((holds) => holds[i]!))
      // under the armpit the band goes between the arm and the flank
      const ways = holds.map((_, i) => {
        const way = new THREE.Vector3().fromBufferAttribute(position, i).sub(shoulders)
        return way.dot(up) > 0 ? way.normalize() : null
      })
      return { geometry, rows, position, normal, holds, past, ways, rest: Float32Array.from(position.array), push: new Float32Array(corners.length * 3), went: new Float32Array(corners.length * 3), eased: new Float32Array(corners.length * 3) }
    })
    const edge = new THREE.Vector3(), frame = new THREE.Matrix4()
    /** Where a band is at one of its rows, and which way it lies there. */
    const rowOf = ({ position }: { readonly position: THREE_NS.BufferAttribute }, row: number, into: { readonly at: THREE_NS.Vector3; readonly turn: THREE_NS.Quaternion }): void => {
      into.at.fromBufferAttribute(position, row * 3 + 1)
      along.fromBufferAttribute(position, row * 3 + 4).sub(edge.fromBufferAttribute(position, row * 3 - 2)).normalize()
      across.fromBufferAttribute(position, row * 3 + 2).sub(edge.fromBufferAttribute(position, row * 3))
      across.addScaledVector(along, -across.dot(along)).normalize()
      into.turn.setFromRotationMatrix(frame.makeBasis(along, across, edge.crossVectors(along, across)))
    }
    const corners = ACROSS.map(() => new THREE.Vector3()), laid = { middle: new THREE.Vector3(), across: new THREE.Vector3(), normal: new THREE.Vector3(), raise: 0, tilt: 0, low: 0, high: 0 }
    const room = { spare: new THREE.Vector3(), slope: new THREE.Vector3(), bend: new THREE.Vector3() }
    const foot = new THREE.Vector3(), onward = new THREE.Vector3(), reached = new THREE.Vector3()
    /** An edge the skin brought nearer `middle` than half the breadth goes on along the skin past it: straight on, it went into the root of a turned neck. */
    const goOn = (corner: THREE_NS.Vector3, middle: THREE_NS.Vector3, skin: readonly (SurfaceHold | null)[]): void => {
      reached.subVectors(corner, middle)
      if (reached.lengthSq() >= WEBBING.half ** 2 || !skin[0]) return
      read(skin[0], bandolier, foot, edge)
      for (let i = 1; i < skin.length; i++) {
        const next = skin[i]
        if (!next) return
        read(next, bandolier, onward, edge)
        edge.copy(onward)
        onward.sub(foot)
        foot.copy(edge)
        // how much of this step brings it to half the breadth from the middle
        const a = onward.lengthSq(), b = reached.dot(onward), c = reached.lengthSq() - WEBBING.half ** 2
        if (a === 0) continue
        const share = Math.min(1, (Math.sqrt(b * b - a * c) - b) / a)
        reached.addScaledVector(onward, share)
        corner.addVectors(middle, reached)
        if (share < 1) return
      }
    }
    /** Webbing does not bend across: each corner went with the skin right under it, and where a shoulder came down the one past the edge of a vest hung from the band in a point. */
    const lineUp = (position: THREE_NS.BufferAttribute, normal: THREE_NS.BufferAttribute, row: number, stood: Band['rows'][number], count: number, past: readonly (readonly (SurfaceHold | null)[])[]): void => {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, row * 3 + k))
      goOn(corners[0]!, corners[1]!, past[row * 2]!)
      goOn(corners[2]!, corners[1]!, past[row * 2 + 1]!)
      laid.across.copy(stood.across).transformDirection(slid)
      laid.normal.copy(stood.normal).transformDirection(slid)
      straighten(corners, laid, room)
      const out = faceOf(edge, laid)
      corners.forEach(({ x, y, z }, k) => {
        const i = row * 3 + k, under = count * 3 + i
        position.setXYZ(i, x, y, z)
        position.setXYZ(under, x - out.x * WEBBING.thick, y - out.y * WEBBING.thick, z - out.z * WEBBING.thick)
        normal.setXYZ(i, out.x, out.y, out.z)
        normal.setXYZ(under, -out.x, -out.y, -out.z)
      })
    }
    const slid = new THREE.Matrix4()
    const along = new THREE.Vector3(), across = new THREE.Vector3(), rowNow = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }
    // each shell and its loop go with the row of the band they are on, wherever the skin or an arm takes it
    const loaded = onChest.map((place, i) => {
      const band = held[place.across < 0 ? 0 : 1]!
      let row = 1, least = Infinity
      for (let k = 1; k < band.rows.length - 1; k++) {
        const far = edge.fromBufferAttribute(band.position, k * 3 + 1).distanceToSquared(chestLoops[i]!.position)
        if (far >= least) continue
        least = far
        row = k
      }
      const stood = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }
      rowOf(band, row, stood)
      const back = stood.turn.clone().invert()
      return { band, row, parts: [chestShells[i]!, chestLoops[i]!].map((part) => ({ part, off: part.position.clone().sub(stood.at).applyQuaternion(back), turn: part.quaternion.clone().premultiply(back) })) }
    })
    const point = new THREE.Vector3(), out = new THREE.Vector3(), local = new THREE.Vector3(), way = new THREE.Vector3(), own = new THREE.Vector3(), best = new THREE.Vector3()
    const toLimb = new THREE.Matrix4()
    // the socket slides on the vest of a body that lies down, the bands do not
    const seat = bandolier.parent!, stood = seat.matrix.clone()
    // a vest under them goes with the skin by itself, and its turn comes after theirs: left to it, the bands lay on where it was a frame before
    const vests = new Set(worn.flatMap((mesh) => (mesh.parent?.name === 'carry:vest' ? [mesh.parent] : [])))
    followWith(bandolier, () => {
      for (const vest of vests) vest.updateMatrixWorld()
      slid.copy(seat.matrix).invert().multiply(stood)
      for (const { geometry, rows, position, normal, holds, past, ways, rest, push, went, eased } of held) {
        for (let i = 0; i < holds.length; i++) {
          const hold = holds[i]
          if (!hold) {
            // over a gap of what is worn: where it was laid on the chest, never where the last frame's arm left it
            point.fromArray(rest, i * 3).applyMatrix4(slid)
            position.setXYZ(i, point.x, point.y, point.z)
            continue
          }
          read(hold, bandolier, point, out)
          position.setXYZ(i, point.x, point.y, point.z)
          normal.setXYZ(i, out.x, out.y, out.z)
        }
        push.fill(0)
        for (const limb of limbs) {
          limb.mesh.updateWorldMatrix(true, false)
          toLimb.copy(limb.mesh.matrixWorld).invert().multiply(bandolier.matrixWorld)
          for (let i = 0; i < holds.length; i++) {
            const lifted = ways[i]
            if (!lifted) continue
            local.fromBufferAttribute(position, i).applyMatrix4(toLimb)
            // the shortest way out of the arm: up over its cap, away from the shoulders, or straight off the skin
            let least = Infinity, chosen = up
            for (let k = 0; k < 3; k++) {
              const candidate = k === 0 ? up : k === 1 ? lifted : own.fromBufferAttribute(normal, i)
              const far = limb.clear(local, way.copy(candidate).transformDirection(toLimb), BANDOLIER.arm)
              if (far < least) {
                least = far
                chosen = best.copy(candidate)
              }
              if (far === 0) break
            }
            if (least === 0) continue
            position.setXYZ(i, position.getX(i) + chosen.x * least, position.getY(i) + chosen.y * least, position.getZ(i) + chosen.z * least)
            push[i * 3] = push[i * 3]! + chosen.x * least
            push[i * 3 + 1] = push[i * 3 + 1]! + chosen.y * least
            push[i * 3 + 2] = push[i * 3 + 2]! + chosen.z * least
          }
        }
        // one band: a corner lifted takes the ones about it up with it, less each step away
        for (let i = 3; i < holds.length; i++) spread(position, push, i, i - 3)
        for (let i = holds.length - 4; i >= 0; i--) spread(position, push, i, i + 3)
        for (let i = 0; i < holds.length; i++) point.fromBufferAttribute(position, i).sub(local.fromArray(rest, i * 3).applyMatrix4(slid)).toArray(went, i * 3)
        easeAlong(went, eased)
        for (let i = 0; i < holds.length; i++) {
          // never lower than what is under it took it, nor than what is under the place it is eased to
          way.copy(rows[(i - (i % 3)) / 3]!.normal).transformDirection(slid)
          local.fromArray(rest, i * 3).applyMatrix4(slid).add(own.fromArray(went, i * 3))
          let lift = Math.max(0, point.fromBufferAttribute(position, i).sub(local).dot(way)), least = Infinity, under = 0
          for (let k = Math.max(0, i - (i % 3) - BANDOLIER.about * 3); k < Math.min(holds.length, i - (i % 3) + (BANDOLIER.about + 1) * 3); k++) {
            const up = point.fromBufferAttribute(position, k).sub(local).dot(way), aside = point.lengthSq() - up * up
            if (aside >= least) continue
            least = aside
            under = up
          }
          lift = Math.max(lift, under)
          local.addScaledVector(way, lift).toArray(eased, i * 3)
        }
        for (let i = 0; i < holds.length; i++) position.setXYZ(i, eased[i * 3]!, eased[i * 3 + 1]!, eased[i * 3 + 2]!)
        rows.forEach((row, i) => lineUp(position, normal, i, row, rows.length, past))
        position.needsUpdate = normal.needsUpdate = true
        geometry.boundingSphere = geometry.boundingBox = null
      }
      for (const { band, row, parts } of loaded) {
        rowOf(band, row, rowNow)
        for (const { part, off, turn } of parts) {
          part.position.copy(off).applyQuaternion(rowNow.turn).add(rowNow.at)
          part.quaternion.copy(turn).premultiply(rowNow.turn)
        }
      }
    })
  }
  bandolier.userData.fit = fitChest
  // the shells of each stretch of a band, for the arms to go round
  bandolier.userData.loads = [{ across: -1, from: 0, to: 1 }, { across: 1, from: 0, to: 0.5 }, { across: 1, from: 0.5, to: 1 }].map((stretch) => chestShells.filter((_, i) => onChest[i]!.across === stretch.across && onChest[i]!.share >= stretch.from && onChest[i]!.share < stretch.to))

  const belt = Array.from({ length: CARRIER.count }, (_, i) => (side === 'R' ? CARRIER.count - 1 - i : i))
  const order = [...onChest.map((_, i) => CARRIER.count + i), ...belt]

  return {
    root,
    homes,
    shells,
    order,
    bandolier: { root: bandolier, socket: chestSocket },
    dispose() {
      discardObject3D(root)
      discardObject3D(bandolier)
      bandolier.removeFromParent()
    },
  }
}
