import type * as THREE_NS from 'three'

import { CALIBERS, REVOLVER_SEATED_SHARE, WEAPONS } from '@adatechnology/game-weapons'
import type { CartridgeDims } from '@adatechnology/game-weapons'

import type { ModelParts, WeaponModel } from '../models'
import { buildCasing, buildRound, cartridgeShape } from '../models/cartridge'
import type { CartridgeShape } from '../models/cartridge'
import { isFiredChamber } from './revolver-cylinder'
import { chamberAngleOf, cylinderWayOf } from '../models/cylinder-turn'
import { modelKit } from '../models/kit'
import type { Cue } from './sidearm-sounds'
import { buildSpeedLoader } from '../models/speed-loader'
import type { SpeedLoader } from '../models/speed-loader'
import { createFalling } from './falling'
import type { Falling, LooseWorld } from './falling'
import { casingCollider, magazineCollider, roundCollider } from '../engine-loose'
import type { GunDesk } from './sidearm-accessories'
import type { OnSidearmSound } from './sidearm-sound'

/**
 * The reload of a double-action revolver with a speed loader: the support hand frees the latch (the hand that holds the gun reaches it only by leaving its grip, 4 cm), swings the cylinder out to the left, pushes the ejector rod
 * with the muzzle up so the cases fall, takes a loader from the pouch, brings it behind the cylinder with the muzzle down, lets the rounds go in, drops the loader and closes the cylinder.
 * Round by round (`start(n)`) only the spent cases leave, and the hand makes `n` trips to the pouch, one round each, into the empty chambers.
 * To check it (`check()`) the cylinder is swung out, looked at with what it holds and closed: nothing leaves it.
 */
type Three = typeof THREE_NS
type Side = 'R' | 'L'
type Triple = readonly [number, number, number]
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
type Pose = { readonly fingers: Triple; readonly back: Triple; readonly palm: Triple }
export type CylinderHold = 'latch' | 'latch_in' | 'swing' | 'swung' | 'rod' | 'rod_in' | 'loader' | 'round' | 'shut' | 'shut_in'
export type CylinderTimes = typeof CYLINDER_SWAP

/** The moments, seconds of a reload of `end`: the thumb of the support hand on the latch, the latch pressed, the hand on the cylinder, the cylinder out, the thumb on the rod, pushed, back; over the pouch, on the loader, clear of the pouch, behind the cylinder, home, let go; the hand on the cylinder again, closed, back on the grip. */
export const CYLINDER_SWAP = { latchOn: 0.28, latch: 0.38, on: 0.56, open: 0.74, rodOn: 0.94, pushed: 1.08, back: 1.2, over: 1.58, take: 1.7, clear: 1.84, before: 2.24, home: 2.44, let: 2.54, swung: 2.9, closed: 3.06, end: 3.4 } as const

/** One trip for one round, seconds (a rule's `perRound`), and its moments as shares of it: over the pouch, on the round, off it, behind the chamber, in. */
export const ROUND_TRIP = { seconds: 1, over: 0.36, take: 0.46, before: 0.76, seated: REVOLVER_SEATED_SHARE } as const
/** A reload round by round opens as with the loader (until the rod is back), makes the trips and closes as with it (from where the loader is let go of). */
export const roundsReload = (count: number) => {
  const closes = CYLINDER_SWAP.back + count * ROUND_TRIP.seconds
  return { closes, swung: closes + CYLINDER_SWAP.swung - CYLINDER_SWAP.let, closed: closes + CYLINDER_SWAP.closed - CYLINDER_SWAP.let, end: closes + CYLINDER_SWAP.end - CYLINDER_SWAP.let, seats: (index: number): number => CYLINDER_SWAP.back + (index + ROUND_TRIP.seated) * ROUND_TRIP.seconds }
}
/** How long the cylinder stays out to be looked at, seconds. */
export const CYLINDER_LOOK = 1.3
const LOOK_CLOSES = CYLINDER_SWAP.open + CYLINDER_LOOK
export const CYLINDER_CHECK = { closes: LOOK_CLOSES, swung: LOOK_CLOSES + CYLINDER_SWAP.swung - CYLINDER_SWAP.let, closed: LOOK_CLOSES + CYLINDER_SWAP.closed - CYLINDER_SWAP.let, end: LOOK_CLOSES + CYLINDER_SWAP.end - CYLINDER_SWAP.let } as const
const CHECK_CUES: readonly Cue[] = [[CYLINDER_SWAP.open, 'cylinder_open'], [CYLINDER_CHECK.closed, 'cylinder_close']]
/** The sounds of a revolver's reload (`CYLINDER_SWAP`). */
export const CYLINDER_CUES: readonly Cue[] = [[CYLINDER_SWAP.open, 'cylinder_open'], [CYLINDER_SWAP.pushed, 'cylinder_eject'], [CYLINDER_SWAP.home, 'speedloader'], [CYLINDER_SWAP.closed, 'cylinder_close']]
/** The same round by round, `count` of them: one sound as each goes in. */
export const roundCues = (count: number): readonly Cue[] => {
  const { seats, closed } = roundsReload(count)
  return [[CYLINDER_SWAP.open, 'cylinder_open'], [CYLINDER_SWAP.pushed, 'cylinder_eject'], ...Array.from({ length: count }, (_, index): Cue => [seats(index), 'shell_insert']), [closed, 'cylinder_close']]
}
/** How far back along the axis the hand comes off a round it has put in, metres; how long the gun, the hand and its fingers take to leave where they were when the reload was cut short, seconds. */
const OFF_ROUND = 0.03
const CUT_BLEND = 0.35
/** How far under the straight way the hand goes back to the pouch, metres: straight, its fingers went through the frame. */
const UNDER_GUN = 0.09
/** It comes off a chamber straight back this far before it turns down, and goes to one from this far behind the straight way, metres; where the fingers hold a single round, behind where they hold the knob of a loader. */
const BACK_OFF = 0.14
const FROM_BEHIND = 0.07
const PINCH = -0.022

/**
 * Where the gun is held for it and how the support hand comes to each part, for the hand that holds the gun: the way the fingers point, the way the back of the hand faces and where the middle
 * of the palm is, in the gun's frame, from the latch (`latch`, with the digit that presses it), from the middle of the cylinder (`cylinder`), from the end of the rod (`rod`: the end of the thumb) and from the rims of the loader's rounds (`loader`);
 * `roll`: how far the hand on the loader is turned about its axis in the pouch from there; `round`: how far the hand on a single round is turned about its axis from how it holds the loader.
 * `eject`, `load` and `check`: where the gun is held for the cases to leave, to be loaded and to be looked at, the same in both cameras: found by a search over the drawn arms of a man and a woman that takes the
 * turn of both hands from what they hold and the parts of the body in each other as limits, and only then how near the middle of the view the cylinder is. The two sides are not each other's mirror image: the cylinder comes out to the left for both.
 */
export const CYLINDER_WORK: Record<Side, { eject: GunDesk; load: GunDesk; check: GunDesk; round: number; latch: Pose & { readonly digit: 'thumb' | 'index' }; cylinder: Pose; /** On the cylinder to close it. */ shut: Pose; rod: Pose; loader: Pose; roll: number }> = {
  R: {
    eject: { across: 0.12, up: 0.07, ahead: 0.373, pitch: 0.847, lean: 0.065, yaw: 0.738 },
    load: { across: 0.22, up: 0.026, ahead: 0.474, pitch: -0.147, lean: 0.513, yaw: 0.483 },
    check: { across: 0.12, up: 0.07, ahead: 0.373, pitch: 0.847, lean: 0.065, yaw: 0.738 },
    round: -0.35,
    latch: { digit: 'thumb', fingers: [0.37, 0.926, -0.079], back: [-0.44, 0.099, -0.892], palm: [0.024, -0.068, -0.082] },
    cylinder: { fingers: [0.822, 0.201, 0.534], back: [0.237, -0.972, 0], palm: [0.009, -0.046, -0.05] },
    shut: { fingers: [0.822, 0.201, 0.534], back: [0.237, -0.972, 0], palm: [0.009, -0.046, -0.05] },
    rod: { fingers: [0.302, 0.044, 0.952], back: [0.914, -0.298, -0.276], palm: [-0.01, -0.126, -0.025] },
    loader: { fingers: [0.119, 0.984, -0.13], back: [-0.044, -0.126, -0.991], palm: [-0.05, -0.008, -0.071] },
    roll: 3.812,
  },
  L: {
    eject: { across: 0.071, up: -0.099, ahead: 0.301, pitch: 0.836, lean: -0.107, yaw: 0.176 },
    load: { across: 0.132, up: 0.074, ahead: 0.41, pitch: -0.108, lean: -0.627, yaw: 0.038 },
    check: { across: 0.168, up: 0.087, ahead: 0.297, pitch: 0.43, lean: -0.742, yaw: 0.551 },
    round: 0.3,
    // the hand is on the other side of the gun: it comes from under it
    latch: { digit: 'index', fingers: [0.375, 0.669, -0.641], back: [0.447, -0.737, -0.508], palm: [0.007, -0.098, -0.042] },
    cylinder: { fingers: [0.617, 0.631, -0.47], back: [0.382, -0.762, -0.523], palm: [0.008, -0.058, 0.019] },
    // drawn home from over the top, as the hand comes from the loader
    shut: { fingers: [0.23, 0.443, -0.866], back: [0.275, 0.824, 0.495], palm: [-0.051, 0.081, 0.087] },
    rod: { fingers: [0.442, 0.21, -0.872], back: [0.872, 0.128, 0.473], palm: [0.042, -0.068, 0.078] },
    loader: { fingers: [0.808, 0.074, -0.585], back: [-0.024, 0.995, 0.093], palm: [-0.027, 0.054, -0.019] },
    roll: 0.745,
  },
}
/** How far the loader waits behind the cylinder before its bullets go in, past their length, metres; how far over the pouch the hand comes down on it. */
const BEHIND = 0.012
/** On its way there its tail is out to the left, clear of the grip and the hand on it, radians; it is in line once the bullets are this share in. */
const SLANT = { turn: 0.4, straight: 0.35 } as const
const OVER_POUCH = 0.05
/** The latch's travel, metres. */
const LATCH = 0.003
/** The way the cases leave, metres a second along the axis, and the turn they do it with. */
const LEAVE = { speed: 0.5, apart: 0.12, spin: 7 } as const
/** Radius of the end of the thumb that lies on the rod's end, metres. */
const THUMB = 0.009

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export type CylinderHoldAt = { readonly anchor: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }; /** The digit that works a part, and where its end lies, in the gun's frame. */ readonly digit?: { readonly digit: 'thumb' | 'index'; readonly at: THREE_NS.Vector3 }; readonly over: 'gun' | 'gun_open' | 'gun_pushed' | 'loader' | 'round' }

/** A speed loader with nothing in it, kg. */
const LOADER_KG = 0.03

export interface CylinderChange {
  readonly holds: Readonly<Record<CylinderHold, CylinderHoldAt>>
  readonly loader: SpeedLoader
  /** Where the loader is when its rounds are home, in the gun's frame. */
  readonly seated: Frame
  /** Where the loader is with its rounds `share` of the way in, the gun standing at `gun`. */
  behindCylinder(gun: Frame, share: number, into: Frame): Frame
  /** The one round the hand carries, round by round. */
  readonly single: THREE_NS.Object3D
  /** How many go in one at a time in this reload; null: all at once from the loader. */
  readonly rounds: number | null
  /** Seconds of this reload, and when its cylinder is closed: until then the hand is on it and the gun stays. */
  readonly end: number
  readonly closedAt: number
  readonly cues: readonly Cue[]
  /** `count`: that many, one at a time; absent: all at once from the loader. */
  start(count?: number): void
  /** Swings it out to be looked at and closes it (`CYLINDER_CHECK`). */
  check(): void
  /** The rule stopped a reload round by round `time` into it: what is in stays, and it closes. The time it goes on from; null: there was nothing to cut. */
  cut(time: number): number | null
  /** The chambers with no live round, as the weapon has them: their cases come out empty. With the hands on it the count only goes up, the rule fills the gun before the hands are done. */
  spent(count: number): void
  /** Turns and slides the parts to where they are `time` into it (null: not in it), and lets fall what is let go of. */
  update(dt: number, time: number | null): void
  desk(time: number): GunDesk
  /** How far the working thumb has gone out of the support hand's way, 0..1. */
  aside(time: number): number
  /** The support hand's place into `into` and what its fingers do, `time` into it; lays the loader. */
  hand(at: { readonly gun: Frame; readonly gunInverse: Frame; readonly grip: Frame; readonly socket: Frame; readonly home: Frame; readonly clear: number; readonly time: number }, into: Frame, fingers: (from: CylinderHold | 'grip' | 'free', to: CylinderHold | 'grip' | 'free', share: number) => void): void
  /** Lays what is falling. */
  lay(gun: Frame, gunInverse: Frame): void
  dispose(): void
  /** The hand has the loader now: moves it by hand (`follow`). */
  readonly held: { readonly object: THREE_NS.Object3D; readonly frame: Frame; readonly share: number } | null
}

/** The round a weapon of the catalogue fires, as it is drawn. */
export const cartridgeDrawnOf = (weapon: string): { readonly dims: CartridgeDims; readonly shape: CartridgeShape } | null => {
  const action = WEAPONS.find(({ id }) => id === weapon)?.action
  const caliber = action?.kind === 'firearm' ? CALIBERS.find(({ id }) => id === action.caliber) : undefined
  return caliber?.cartridge ? { dims: caliber.cartridge, shape: cartridgeShape(caliber, caliber.cartridge) } : null
}
const ringOf = (THREE: Three, { root, parts: { cylinder, chambers } }: WeaponModel): number => {
  root.updateMatrixWorld(true)
  const middle = cylinder!.getWorldPosition(new THREE.Vector3()), first = chambers![0]!.getWorldPosition(new THREE.Vector3())
  return Math.hypot(first.y - middle.y, first.z - middle.z)
}
/** The speed loader of a revolver, full; null for one without a cylinder that swings out. */
export const speedLoaderOf = (THREE: Three, model: WeaponModel, weapon: string): SpeedLoader | null => {
  const cartridge = cartridgeDrawnOf(weapon)
  const { crane, ejector, chambers } = model.parts
  return cartridge && crane && ejector && chambers ? buildSpeedLoader(modelKit(THREE), { chambers: chambers.length, ring: ringOf(THREE, model), way: model.parts.cylinderWay ?? cylinderWayOf(undefined), ...cartridge }) : null
}
/** Where the thumb lies on the latch, in the gun's frame: on it, and with it pressed. */
const latchPointsOf = (THREE: Three, root: THREE_NS.Object3D, parts: ModelParts): { readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3 } => {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(parts.latch!).applyMatrix4(root.matrixWorld.clone().invert())
  const from = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z - THUMB - 0.001)
  return { from, to: from.clone().setX(from.x + LATCH * (parts.latchWay ?? 1)) }
}

export const createCylinderChange = (options: { readonly THREE: Three; readonly model: WeaponModel; readonly side: Side; readonly cartridge: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }; readonly sound?: OnSidearmSound; /** Where what is let go of falls. */ readonly loose?: LooseWorld }): CylinderChange | null => {
  const { THREE, model, side, cartridge } = options
  const { crane, cylinder, ejector, cases, rounds, chambers, latch } = model.parts
  if (!crane || !cylinder || !ejector || !cases || !rounds || !chambers || !latch) return null
  const kit = modelKit(THREE)
  const open = -(model.parts.craneOpen ?? 1.7), stroke = model.parts.ejectorStroke ?? 0.024
  const work = CYLINDER_WORK[side]
  const way = model.parts.cylinderWay ?? cylinderWayOf(undefined)
  const frame = (): Frame => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const root = model.root
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const inModel = (object: THREE_NS.Object3D): THREE_NS.Vector3 => object.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse)
  const pivot = inModel(crane), closedAt = inModel(cylinder), arm = closedAt.clone().sub(pivot)
  const axisX = new THREE.Vector3(1, 0, 0)
  /** Where the middle of the cylinder is with the crane turned by `angle`. */
  const middleAt = (angle: number, into: THREE_NS.Vector3): THREE_NS.Vector3 => into.copy(arm).applyAxisAngle(axisX, angle).add(pivot)
  const openAt = middleAt(open, new THREE.Vector3())
  const first = inModel(chambers[0]!)
  const breech = first.x, ring = ringOf(THREE, model)
  const rodBox = new THREE.Box3().setFromObject(ejector).applyMatrix4(inverse)
  const thumbOut = new THREE.Vector3(rodBox.max.x + THUMB, openAt.y, openAt.z), thumbIn = thumbOut.clone().setX(thumbOut.x - stroke)
  const loader = buildSpeedLoader(kit, { chambers: chambers.length, ring, way, ...cartridge })
  loader.group.visible = false
  root.add(loader.group)
  const single = buildRound(kit, cartridge.dims, cartridge.shape).group
  single.name = 'revolver-round'
  single.visible = false
  const seated: Frame = { position: new THREE.Vector3(breech, openAt.y, openAt.z), quaternion: new THREE.Quaternion() }

  const placed = ({ fingers, back, palm }: Pose, at: THREE_NS.Vector3): { offset: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => {
    const x = new THREE.Vector3(...fingers).normalize(), up = new THREE.Vector3(...back)
    const y = up.addScaledVector(x, -up.dot(x)).normalize()
    return { offset: new THREE.Vector3(...palm).add(at), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))) }
  }
  const aboutRound = ({ offset, quaternion }: ReturnType<typeof placed>, turned: number): ReturnType<typeof placed> => {
    const about = new THREE.Quaternion().setFromAxisAngle(axisX, turned)
    return { offset: offset.applyQuaternion(about).setX(offset.x + PINCH), quaternion: quaternion.premultiply(about) }
  }
  const latchAt = latchPointsOf(THREE, root, model.parts)
  const onLatch = (at: THREE_NS.Vector3): CylinderHoldAt => ({ over: 'gun', anchor: placed(work.latch, at), digit: { digit: work.latch.digit, at } })
  const holds: Record<CylinderHold, CylinderHoldAt> = {
    latch: onLatch(latchAt.from),
    latch_in: onLatch(latchAt.to),
    swing: { over: 'gun', anchor: placed(work.cylinder, closedAt) },
    swung: { over: 'gun_open', anchor: placed(work.cylinder, openAt) },
    shut: { over: 'gun_open', anchor: placed(work.shut, openAt) },
    shut_in: { over: 'gun', anchor: placed(work.shut, closedAt) },
    rod: { over: 'gun_open', anchor: placed(work.rod, thumbOut), digit: { digit: 'thumb', at: thumbOut } },
    rod_in: { over: 'gun_pushed', anchor: placed(work.rod, thumbIn), digit: { digit: 'thumb', at: thumbIn } },
    loader: { over: 'loader', anchor: placed(work.loader, new THREE.Vector3()) },
    round: { over: 'round', anchor: aboutRound(placed(work.loader, new THREE.Vector3()), work.round) },
  }
  const latchRest = latch.position.x

  // what is let go of: the brass, the rounds that had not been fired, the empty loader
  const loose = options.loose ? { loose: options.loose } : {}
  const brass: Falling[] = [], live: Falling[] = []
  for (let i = 0; i < chambers.length; i++) {
    const shell = new THREE.Group(), round = new THREE.Group()
    const casing = buildCasing(kit, cartridge.dims, cartridge.shape)
    shell.add(casing.group)
    // drawn from its middle, a round from its rim
    const bullet = buildRound(kit, cartridge.dims, cartridge.shape)
    bullet.group.position.x = -casing.length / 2
    round.add(bullet.group)
    root.add(shell, round)
    brass.push(createFalling(THREE, shell, { radius: casing.radius, collider: () => casingCollider(casing.radius, casing.length), ...loose }))
    live.push(createFalling(THREE, round, { radius: bullet.radius, collider: () => roundCollider(bullet.radius, casing.length), ...loose }))
  }
  const emptied = loader.group.clone()
  emptied.children.slice(-loader.rounds.length).forEach((round) => (round.visible = false))
  root.add(emptied, single)
  const dropped = createFalling(THREE, emptied, { radius: loader.radius * 0.8, along: [0, 1, 0], collider: () => magazineCollider([loader.behind, loader.radius * 1.6, loader.radius * 1.6], [-loader.behind / 2, 0, 0], LOADER_KG), ...loose })
  const falling = [...brass, ...live]

  let spent = 0
  let before = 0
  let working = false
  let checking = false
  /** Chambers the last reload left empty: they have no case, unlike the ones fired since. */
  let holes = 0
  let ejected = false
  /** What is to be let go of on the next `lay`, where the gun is known. */
  let letsCases = false, letsLoader = false
  const A = frame(), B = frame(), C = frame(), D = frame(), loaderNow = frame(), spun = frame(), local = frame()
  const speed = new THREE.Vector3(), middle = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3()
  const held = { object: loader.group as THREE_NS.Object3D, frame: spun, share: 0 }
  let inHand = false
  const compose = (outer: Frame, position: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion, into: Frame): Frame => {
    into.position.copy(position).applyQuaternion(outer.quaternion).add(outer.position)
    into.quaternion.multiplyQuaternions(outer.quaternion, quaternion)
    return into
  }
  const between = (from: Frame, to: Frame, share: number, into: Frame): Frame => {
    into.position.lerpVectors(from.position, to.position, share)
    into.quaternion.slerpQuaternions(from.quaternion, to.quaternion, share)
    return into
  }
  const T = CYLINDER_SWAP
  let count: number | null = null
  let cues: readonly Cue[] = CYLINDER_CUES
  /** Seconds into it at which it was cut short, while the hand leaves where it was. */
  let cutAt = -1
  type Fingers = Parameters<Parameters<CylinderChange['hand']>[2]>
  let told: Fingers = ['grip', 'grip', 0], toldAtCut = told
  /** The round in the hand is let go of on the next `lay`. */
  let letsRound = false
  const last: Frame = frame(), from: Frame = frame(), chamber = new THREE.Vector3()
  /** The moment of the reload with the loader that the gun and the cylinder are in `time` into this one. */
  const phase = (time: number): number => {
    if (checking) return time < T.open ? time : time < CYLINDER_CHECK.closes ? T.open : T.let + time - CYLINDER_CHECK.closes
    if (count === null || time < T.back) return time
    const closes = roundsReload(count).closes
    return time < closes ? Math.min(T.let - 0.001, time) : T.let + time - closes
  }
  /** The chamber the `index`th round goes into: the last one fired first, so what the rule has in is where it shows it. */
  const chamberOf = (index: number): number => Math.max(0, spent - index) % chambers.length
  const isSpent = (index: number): boolean => isFiredChamber(index, chambers.length, spent)
  const hasCase = (index: number): boolean => isSpent(index) && !isFiredChamber(index, chambers.length, holes)
  const openShare = (time: number): number => eased(T.on, T.open, time) * (1 - eased(T.swung, T.closed, time))
  const pushShare = (time: number): number => eased(T.rodOn, T.pushed, time) * (1 - eased(T.pushed, T.back, time))
  const latchPressed = (time: number): number => eased(T.latchOn, T.latch, time) * (1 - eased(T.on, T.on + 0.08, time))
  const craneSpin = (): number => open + cylinder.rotation.x
  const deskNow: GunDesk = { ...work.eject }, deskCut: GunDesk = { ...work.eject }
  const deskKeys = Object.keys(work.eject) as (keyof GunDesk)[]
  /** The hand on the cylinder with the crane turned by `angle`, by its hold of it closed. */
  const onCylinder = (gun: Frame, angle: number, into: Frame, { anchor } = holds.swing): Frame => {
    middleAt(angle, middle).sub(closedAt).add(anchor.offset)
    return compose(gun, middle, anchor.quaternion, into)
  }

  /** The loader's axis with its rounds `share` of the way in. */
  const behindCylinder = (gun: Frame, share: number, into: Frame): Frame => {
    const slant = SLANT.turn * (1 - eased(0, SLANT.straight, share))
    turn.setFromAxisAngle(up.set(0, 1, 0), slant)
    middle.set(-(loader.ahead + BEHIND) * (1 - share), 0, 0).applyQuaternion(turn).add(seated.position)
    return compose(gun, middle, turn, into)
  }

  /** Where the chamber of the `index`th round is, in the gun's frame, with the cylinder out. */
  const chamberAt = (index: number, into: THREE_NS.Vector3): THREE_NS.Vector3 => {
    const angle = chamberAngleOf(chambers.length, chamberOf(index), way) + craneSpin()
    return into.set(breech, openAt.y + Math.cos(angle) * ring, openAt.z + Math.sin(angle) * ring)
  }
  /** The `index`th round `share` of the way into its chamber, the gun standing at `gun`. */
  const behindChamber = (gun: Frame, index: number, share: number, into: Frame): Frame => {
    turn.setFromAxisAngle(up.set(0, 1, 0), SLANT.turn * (1 - eased(0, SLANT.straight, share)))
    middle.set(-(loader.ahead + BEHIND) * (1 - share), 0, 0).applyQuaternion(turn).add(chamberAt(index, chamber))
    return compose(gun, middle, turn, into)
  }
  /** The hand off the `index`th round it has just put in, into `into`. */
  const offRound = (gun: Frame, index: number, share: number, into: Frame): Frame => {
    behindChamber(gun, index, 1, D)
    compose(D, holds.round.anchor.offset, holds.round.anchor.quaternion, into)
    into.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), OFF_ROUND * share)
    return into
  }

  /** The hand has a round, between the pouch and its chamber. */
  const isCarrying = (time: number): boolean => {
    if (count === null || time < T.back || time >= roundsReload(count).closes) return false
    const s = ((time - T.back) % ROUND_TRIP.seconds) / ROUND_TRIP.seconds
    return s >= ROUND_TRIP.take && s < ROUND_TRIP.seated
  }
  /** The `index`th trip: from the rod or the chamber before it to the pouch, with one round to its chamber. */
  const trip = (at: { readonly gun: Frame; readonly gunInverse: Frame; readonly socket: Frame; readonly home: Frame; readonly clear: number }, index: number, s: number, into: Frame, fingers: (from: CylinderHold | 'grip' | 'free', to: CylinderHold | 'grip' | 'free', share: number) => void): void => {
    const { gun, gunInverse, socket, home, clear } = at
    // the round in the pouch, clear of the loader that waits there
    compose(socket, home.position, turn.copy(home.quaternion).multiply(spunBy.setFromAxisAngle(axisX, work.roll)), A)
    up.set(0, 1, 0).applyQuaternion(socket.quaternion)
    A.position.addScaledVector(up, clear)
    const take = compose(A, holds.round.anchor.offset, holds.round.anchor.quaternion, loaderNow)
    if (s < ROUND_TRIP.take) {
      take.position.addScaledVector(up, OVER_POUCH * (1 - eased(ROUND_TRIP.over, ROUND_TRIP.take, s)))
      if (index === 0) compose(gun, holds.rod.anchor.offset, holds.rod.anchor.quaternion, C)
      else offRound(gun, index - 1, 1, C)
      between(C, take, eased(0, ROUND_TRIP.over, s), into)
      const gone = eased(0, ROUND_TRIP.over, s)
      into.position.addScaledVector(speed.set(0, -1, 0).applyQuaternion(gun.quaternion), UNDER_GUN * Math.sin(Math.PI * gone))
      into.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), BACK_OFF * Math.sin((Math.PI / 2) * Math.min(1, gone * 2)) * (1 - gone))
      if (s < ROUND_TRIP.over) fingers(index === 0 ? 'rod' : 'round', 'free', eased(0, 0.15, s))
      else fingers('free', 'round', eased(ROUND_TRIP.over, ROUND_TRIP.take, s))
      return
    }
    if (s >= ROUND_TRIP.seated) {
      offRound(gun, index, eased(ROUND_TRIP.seated, 1, s), into)
      fingers('round', 'free', 0)
      return
    }
    behindChamber(gun, index, eased(ROUND_TRIP.before, ROUND_TRIP.seated, s), C)
    between(A, C, eased(ROUND_TRIP.take, ROUND_TRIP.before, s), spun)
    compose(spun, holds.round.anchor.offset, holds.round.anchor.quaternion, into)
    into.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), FROM_BEHIND * Math.sin(Math.PI * eased(ROUND_TRIP.take, ROUND_TRIP.seated, s)))
    fingers('round', 'round', 1)
    held.object = single
    held.share = 1 - eased(ROUND_TRIP.before - 0.1, ROUND_TRIP.before + 0.04, s)
    inHand = held.share > 0
    compose(gunInverse, spun.position, spun.quaternion, local)
    single.position.copy(local.position)
    single.quaternion.copy(local.quaternion)
    single.visible = true
  }

  const spunBy = new THREE.Quaternion()
  const pose: CylinderChange['hand'] = ({ gun, gunInverse, grip, socket, home, clear, time: now }, into, fingers) => {
      // the moment of the reload with the loader the gun is in
      const time = phase(now)
      held.object = loader.group
      const angle = open * openShare(time)
      if (time < T.on) {
        compose(gun, holds.latch.anchor.offset, holds.latch.anchor.quaternion, A)
        A.position.addScaledVector(speed.copy(latchAt.to).sub(latchAt.from).applyQuaternion(gun.quaternion), eased(T.latchOn, T.latch, time))
        if (time < T.latch) {
          between(grip, A, eased(0, T.latchOn, time), into)
          if (time < T.latchOn) fingers('grip', 'latch', eased(0, T.latchOn, time))
          else fingers('latch', 'latch_in', eased(T.latchOn, T.latch, time))
        } else {
          between(A, onCylinder(gun, 0, B), eased(T.latch, T.on, time), into)
          fingers('latch_in', 'swing', eased(T.latch, T.on, time))
        }
        return
      }
      if (time < T.open) {
        onCylinder(gun, angle, into)
        fingers('swing', 'swung', eased(T.on, T.open, time))
        return
      }
      if (checking && now >= T.open && now < CYLINDER_CHECK.closes) {
        onCylinder(gun, open, into)
        fingers('swung', 'swung', 1)
        return
      }
      const rod = compose(gun, holds.rod.anchor.offset, holds.rod.anchor.quaternion, B)
      if (count !== null && now >= T.back && now < roundsReload(count).closes) {
        const gone = now - T.back
        const index = Math.floor(gone / ROUND_TRIP.seconds)
        trip({ gun, gunInverse, socket, home, clear }, index, gone / ROUND_TRIP.seconds - index, into, fingers)
        return
      }
      if (time < T.back) {
        if (time < T.rodOn) {
          between(onCylinder(gun, open, A), rod, eased(T.open, T.rodOn, time), into)
          fingers('swung', 'rod', eased(T.open, T.rodOn, time))
        } else {
          rod.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), stroke * pushShare(time))
          into.position.copy(rod.position)
          into.quaternion.copy(rod.quaternion)
          fingers('rod', 'rod_in', pushShare(time))
        }
        return
      }
      if (time < T.let) {
        // the loader from the pouch to the cylinder, its axis; the hand is fixed to it but for its turn about it
        compose(socket, home.position, turn.copy(home.quaternion).multiply(D.quaternion.setFromAxisAngle(axisX, work.roll)), A)
        behindCylinder(gun, eased(T.before, T.home, time), C)
        up.set(0, 1, 0).applyQuaternion(socket.quaternion)
        if (time < T.clear) {
          loaderNow.position.copy(A.position).addScaledVector(up, clear * eased(T.take, T.clear, time))
          loaderNow.quaternion.copy(A.quaternion)
        } else {
          A.position.addScaledVector(up, clear)
          between(A, C, eased(T.clear, T.before, time), loaderNow)
        }
        compose(loaderNow, holds.loader.anchor.offset, holds.loader.anchor.quaternion, D)
        if (time < T.take) {
          D.position.addScaledVector(up, OVER_POUCH * (1 - eased(T.over, T.take, time)))
          between(rod, D, eased(T.back, T.over, time), into)
          if (time < T.over) fingers('rod', 'free', eased(T.back, T.back + 0.12, time))
          else fingers('free', 'loader', eased(T.over, T.take, time))
          return
        }
        into.position.copy(D.position)
        into.quaternion.copy(D.quaternion)
        fingers('free', 'loader', 1 - 0.6 * eased(T.home, T.let, time))
        spun.position.copy(loaderNow.position)
        spun.quaternion.copy(loaderNow.quaternion).multiply(turn.setFromAxisAngle(axisX, craneSpin()))
        held.share = 1 - eased(T.before - 0.1, T.before + 0.04, time)
        inHand = held.share > 0
        compose(gunInverse, spun.position, spun.quaternion, local)
        loader.group.position.copy(local.position)
        loader.group.quaternion.copy(local.quaternion)
        return
      }
      if (time < T.swung) {
        if (checking) onCylinder(gun, open, A)
        else if (count === null) {
          compose(gun, seated.position, seated.quaternion, C)
          compose(C, holds.loader.anchor.offset, holds.loader.anchor.quaternion, A)
          // back off the loader first, then round to the cylinder
          A.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), 0.03 * eased(T.let, T.let + 0.08, time))
        } else if (count > 0) offRound(gun, count - 1, 1, A)
        else compose(gun, holds.rod.anchor.offset, holds.rod.anchor.quaternion, A)
        between(A, onCylinder(gun, open, B, holds.shut_in), eased(T.let + 0.04, T.swung, time), into)
        fingers('free', 'shut', eased(T.let + 0.08, T.swung, time))
        return
      }
      if (time < T.closed) {
        onCylinder(gun, angle, into, holds.shut_in)
        fingers('shut', 'shut_in', eased(T.swung, T.closed, time))
        return
      }
      between(onCylinder(gun, 0, A, holds.shut_in), grip, eased(T.closed, T.end, time), into)
      fingers('shut_in', 'grip', eased(T.closed + 0.06, T.end, time))
    }

  return {
    holds,
    loader,
    single,
    behindCylinder,
    seated,
    get held() {
      return inHand ? held : null
    },
    get rounds() {
      return count
    },
    get end() {
      if (checking) return CYLINDER_CHECK.end
      return count === null ? T.end : roundsReload(count).end
    },
    get closedAt() {
      if (checking) return CYLINDER_CHECK.closed
      return count === null ? T.closed : roundsReload(count).closed
    },
    get cues() {
      return cues
    },
    cut(time) {
      if (count === null || time >= roundsReload(count).closes) return null
      from.position.copy(last.position)
      from.quaternion.copy(last.quaternion)
      // a round already seated stays in, as the rule counts it (`REVOLVER_SEATED_SHARE`)
      const done = Math.max(0, Math.min(count, Math.floor((time - T.back) / ROUND_TRIP.seconds + 1 - ROUND_TRIP.seated)))
      letsRound = isCarrying(time)
      count = done
      cues = roundCues(done)
      if (time < T.back) return time
      cutAt = roundsReload(done).closes
      toldAtCut = told
      Object.assign(deskCut, deskNow)
      return cutAt
    },
    start(rounds) {
      count = rounds ?? null
      cues = count === null ? CYLINDER_CUES : roundCues(count)
      cutAt = -1
      before = 0
      working = true
      checking = ejected = false
      letsCases = letsLoader = letsRound = false
    },
    check() {
      this.start()
      checking = true
      cues = CHECK_CUES
    },
    spent(count) {
      if (!working || (before < T.pushed && count > spent)) spent = Math.min(chambers.length, count)
    },
    update(dt, time) {
      for (const each of falling) {
        const landing = each.update(dt)
        if (landing > 0) options.sound?.('casing_lands', { lead: 0, speed: landing })
      }
      const down = dropped.update(dt)
      if (down > 0) options.sound?.('magazine_lands', { lead: 0, speed: down })
      const at = time === null ? 0 : phase(time)
      crane.rotation.x = time === null ? 0 : open * openShare(at)
      ejector.position.x = time === null ? 0 : -stroke * pushShare(at)
      latch.position.x = latchRest + (time === null ? 0 : latchPressed(at) * LATCH * (model.parts.latchWay ?? 1))
      if (time !== null && !checking && before < T.pushed && at >= T.pushed) letsCases = ejected = true
      if (time !== null && !checking && count === null && before < T.let && at >= T.let) letsLoader = true
      before = at
      if (time === null && working && ejected) model.parts.emptyChambers = holes = count === null ? 0 : Math.max(0, spent - count)
      working = time !== null
      // out of the hands the rounds are the weapon's (`SidearmFire.draw`)
      if (time !== null && checking) for (let i = 0; i < rounds.length; i++) rounds[i]!.visible = !isSpent(i)
      if (time !== null && !checking && count === null) for (let i = 0; i < rounds.length; i++) rounds[i]!.visible = at >= T.home || (at < T.pushed && !isSpent(i))
      if (time !== null && count !== null) {
        // the live ones never left; the others are there once the hand has put them in
        const { seats } = roundsReload(count)
        for (let i = 0; i < rounds.length; i++) rounds[i]!.visible = !isSpent(i)
        for (let k = 0; k < count; k++) if (time >= seats(k)) rounds[chamberOf(k)]!.visible = true
      }
      // with the cylinder out a round is seen from behind by the head of its case: the one in a chamber, live or fired
      for (let i = 0; i < cases.length; i++) cases[i]!.visible = time !== null && (checking ? !isFiredChamber(i, chambers.length, holes) : rounds[i]!.visible || (at >= T.rodOn && at < T.pushed && (count === null || hasCase(i))))
      const struck = model.parts.struck
      if (struck && time !== null) for (let i = 0; i < struck.length; i++) struck[i]!.visible = cases[i]!.visible && !rounds[i]!.visible
      loader.group.visible = !checking && count === null && time !== null && at >= T.take && at < T.let
      for (const round of loader.rounds) round.visible = at < T.home
      // by the time alone, as the loader: the body may be posed before this frame of the weapon or after it
      single.visible = time !== null && isCarrying(time)
      inHand = false
    },
    desk(at) {
      // to be looked at it stays where the hand opened it: the chambers are to the eyes and the hand keeps the cylinder
      if (checking) return work.check
      // cut short before the first round, it closes as it was opened, muzzle up
      const time = count === 0 ? Math.min(phase(at), T.back) : phase(at)
      // the muzzle comes up again for the cylinder to be closed where the hand had opened it
      const share = eased(T.back, T.before - 0.1, time) * (1 - eased(T.let, T.swung - 0.06, time))
      const blend = cutAt < 0 ? 1 : eased(cutAt, cutAt + CUT_BLEND, at)
      for (const key of deskKeys) {
        const asked = work.eject[key] + (work.load[key] - work.eject[key]) * share
        ;(deskNow as Record<keyof GunDesk, number>)[key] = deskCut[key] + (asked - deskCut[key]) * blend
      }
      return deskNow
    },
    aside: (time) => eased(0, T.latchOn * 0.6, phase(time)) * (1 - eased(T.closed, T.end, phase(time))),
    hand(at, into, fingers) {
      pose(at, into, (...asked) => {
        told = asked
      })
      const { gun, gunInverse, time } = at
      // cut short: from where the hand was to the way it closes, not at once; its fingers open from what they had and close into what is asked
      if (cutAt >= 0 && time < cutAt + CUT_BLEND) {
        const share = eased(cutAt, cutAt + CUT_BLEND, time)
        compose(gun, from.position, from.quaternion, D)
        between(D, into, share, into)
        if (share < 0.5) fingers(toldAtCut[2] < 0.5 ? toldAtCut[0] : toldAtCut[1], 'free', share * 2)
        else fingers(told[0], told[1], told[2] * (share * 2 - 1))
      } else {
        compose(gunInverse, into.position, into.quaternion, last)
        fingers(...told)
      }
    },
    lay(gun, gunInverse) {
      if (letsCases) {
        letsCases = false
        const spin = craneSpin()
        for (let i = 0; i < chambers.length; i++) {
          const angle = chamberAngleOf(chambers.length, i, way) + spin
          const long = cartridge.dims.caseLength / 2000
          middle.set(breech - stroke + long, openAt.y + Math.cos(angle) * ring, openAt.z + Math.sin(angle) * ring)
          compose(gun, middle, turn.identity(), A)
          speed.set(-LEAVE.speed, Math.cos(angle) * LEAVE.apart, Math.sin(angle) * LEAVE.apart * 1.4).applyQuaternion(gun.quaternion)
          // round by round the live ones stay where they are
          if (count !== null && !isSpent(i)) continue
          if (isFiredChamber(i, chambers.length, holes)) continue
          ;(isSpent(i) ? brass : live)[i]!.leave(A, speed, LEAVE.spin * (i % 2 ? 1 : -0.7))
        }
      }
      if (letsLoader) {
        letsLoader = false
        compose(gun, seated.position, turn.setFromAxisAngle(axisX, craneSpin()), A)
        speed.set(-0.35, 0, -0.1).applyQuaternion(gun.quaternion)
        dropped.leave(A, speed, 5)
      }
      if (letsRound) {
        letsRound = false
        // from the fingers, as it was drawn there: a falling round is placed by its middle, the carried one by its rim
        middle.set(cartridge.dims.caseLength / 2000, 0, 0).applyQuaternion(single.quaternion).add(single.position)
        compose(gun, middle, single.quaternion, A)
        live[0]!.leave(A, speed.set(0, 0, 0), LEAVE.spin)
      }
      for (const each of falling) each.lay(gunInverse)
      dropped.lay(gunInverse)
    },
    dispose() {
      for (const each of falling) each.dispose()
      dropped.dispose()
    },
  }
}
