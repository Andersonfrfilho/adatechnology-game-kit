import type * as THREE_NS from 'three'

import { CALIBERS, WEAPONS } from '@adatechnology/game-weapons'
import type { CartridgeDims } from '@adatechnology/game-weapons'

import type { ModelParts, WeaponModel } from '../models'
import { buildCasing, buildRound, cartridgeShape } from '../models/cartridge'
import type { CartridgeShape } from '../models/cartridge'
import { modelKit } from '../models/kit'
import { buildSpeedLoader } from '../models/speed-loader'
import type { SpeedLoader } from '../models/speed-loader'
import { createFalling } from './falling'
import type { Falling, LooseWorld } from './falling'
import { casingCollider, magazineCollider, roundCollider } from '../engine-loose'
import type { GunDesk } from './sidearm-accessories'
import type { OnSidearmSound } from './sidearm-sounds'

/**
 * The reload of a double-action revolver with a speed loader: the support hand frees the latch (the hand that holds the gun reaches it only by leaving its grip, 4 cm), swings the cylinder out to the left, pushes the ejector rod
 * with the muzzle up so the cases fall, takes a loader from the pouch, brings it behind the cylinder with the muzzle down, lets the rounds go in, drops the loader and closes the cylinder.
 */
type Three = typeof THREE_NS
type Side = 'R' | 'L'
type Triple = readonly [number, number, number]
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
type Pose = { readonly fingers: Triple; readonly back: Triple; readonly palm: Triple }
export type CylinderHold = 'latch' | 'latch_in' | 'swing' | 'swung' | 'rod' | 'rod_in' | 'loader' | 'shut' | 'shut_in'
export type CylinderTimes = typeof CYLINDER_SWAP

/** The moments, seconds of a reload of `end`: the thumb of the support hand on the latch, the latch pressed, the hand on the cylinder, the cylinder out, the thumb on the rod, pushed, back; over the pouch, on the loader, clear of the pouch, behind the cylinder, home, let go; the hand on the cylinder again, closed, back on the grip. */
export const CYLINDER_SWAP = { latchOn: 0.28, latch: 0.38, on: 0.56, open: 0.74, rodOn: 0.94, pushed: 1.08, back: 1.2, over: 1.58, take: 1.7, clear: 1.84, before: 2.24, home: 2.44, let: 2.54, swung: 2.9, closed: 3.06, end: 3.4 } as const

/**
 * Where the gun is held for it and how the support hand comes to each part, for the hand that holds the gun: the way the fingers point, the way the back of the hand faces and where the middle
 * of the palm is, in the gun's frame, from the latch (`latch`, with the digit that presses it), from the middle of the cylinder (`cylinder`), from the end of the rod (`rod`: the end of the thumb) and from the rims of the loader's rounds (`loader`);
 * `roll`: how far the hand on the loader is turned about its axis in the pouch from there. The two sides are not each other's mirror image: the cylinder comes out to the left for both.
 */
export const CYLINDER_WORK: Record<Side, { eject: GunDesk; load: GunDesk; latch: Pose & { readonly digit: 'thumb' | 'index' }; cylinder: Pose; /** On the cylinder to close it. */ shut: Pose; rod: Pose; loader: Pose; roll: number }> = {
  R: {
    eject: { across: 0.12, up: 0.07, ahead: 0.373, pitch: 0.847, lean: 0.065, yaw: 0.738 },
    load: { across: 0.255, up: -0.176, ahead: 0.4, pitch: -0.658, lean: 0.854, yaw: 0.008 },
    latch: { digit: 'thumb', fingers: [0.37, 0.926, -0.079], back: [-0.44, 0.099, -0.892], palm: [0.024, -0.068, -0.082] },
    cylinder: { fingers: [0.822, 0.201, 0.534], back: [0.237, -0.972, 0], palm: [0.009, -0.046, -0.05] },
    shut: { fingers: [0.822, 0.201, 0.534], back: [0.237, -0.972, 0], palm: [0.009, -0.046, -0.05] },
    rod: { fingers: [0.302, 0.044, 0.952], back: [0.914, -0.298, -0.276], palm: [-0.01, -0.126, -0.025] },
    loader: { fingers: [0.119, 0.984, -0.13], back: [-0.044, -0.126, -0.991], palm: [-0.05, -0.008, -0.071] },
    roll: 3.018,
  },
  L: {
    eject: { across: 0.058, up: -0.083, ahead: 0.367, pitch: 0.88, lean: 0.288, yaw: 0.611 },
    load: { across: 0.18, up: -0.343, ahead: 0.366, pitch: -0.576, lean: -0.009, yaw: 0.24 },
    // the hand is on the other side of the gun: it comes from under it
    latch: { digit: 'index', fingers: [0.375, 0.669, -0.641], back: [0.447, -0.737, -0.508], palm: [0.007, -0.098, -0.042] },
    cylinder: { fingers: [0.617, 0.631, -0.47], back: [0.382, -0.762, -0.523], palm: [0.006, -0.053, 0.022] },
    // drawn home from over the top, as the hand comes from the loader
    shut: { fingers: [0.23, 0.443, -0.866], back: [0.275, 0.824, 0.495], palm: [-0.051, 0.081, 0.087] },
    rod: { fingers: [0.442, 0.21, -0.872], back: [0.872, 0.128, 0.473], palm: [0.042, -0.068, 0.078] },
    loader: { fingers: [0.808, 0.074, -0.585], back: [-0.024, 0.995, 0.093], palm: [-0.027, 0.054, -0.019] },
    roll: -0.178,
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

/** What the eyes add to where the gun is loaded: from there the player sees the rounds go in. */
const IN_VIEW: Record<Side, Partial<GunDesk>> = { R: { up: 0.12, across: -0.05, ahead: 0.03 }, L: { up: 0.29, across: -0.05, ahead: 0.03 } }

export type CylinderHoldAt = { readonly anchor: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }; /** The digit that works a part, and where its end lies, in the gun's frame. */ readonly digit?: { readonly digit: 'thumb' | 'index'; readonly at: THREE_NS.Vector3 }; readonly over: 'gun' | 'gun_open' | 'gun_pushed' | 'loader' }

/** A speed loader with nothing in it, kg. */
const LOADER_KG = 0.03

export interface CylinderChange {
  readonly holds: Readonly<Record<CylinderHold, CylinderHoldAt>>
  readonly loader: SpeedLoader
  /** Where the loader is when its rounds are home, in the gun's frame. */
  readonly seated: Frame
  /** Where the loader is with its rounds `share` of the way in, the gun standing at `gun`. */
  behindCylinder(gun: Frame, share: number, into: Frame): Frame
  start(): void
  /** A round has gone: its case comes out empty. */
  fired(rounds: number): void
  /** Turns and slides the parts to where they are `time` into it (null: not in it), and lets fall what is let go of. */
  update(dt: number, time: number | null): void
  desk(time: number, seen: boolean): GunDesk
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
  return cartridge && crane && ejector && chambers ? buildSpeedLoader(modelKit(THREE), { chambers: chambers.length, ring: ringOf(THREE, model), ...cartridge }) : null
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
  const loader = buildSpeedLoader(kit, { chambers: chambers.length, ring, ...cartridge })
  loader.group.visible = false
  root.add(loader.group)
  const seated: Frame = { position: new THREE.Vector3(breech, openAt.y, openAt.z), quaternion: new THREE.Quaternion() }

  const placed = ({ fingers, back, palm }: Pose, at: THREE_NS.Vector3): { offset: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => {
    const x = new THREE.Vector3(...fingers).normalize(), up = new THREE.Vector3(...back)
    const y = up.addScaledVector(x, -up.dot(x)).normalize()
    return { offset: new THREE.Vector3(...palm).add(at), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))) }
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
  root.add(emptied)
  const dropped = createFalling(THREE, emptied, { radius: loader.radius * 0.8, along: [0, 1, 0], collider: () => magazineCollider([loader.behind, loader.radius * 1.6, loader.radius * 1.6], [-loader.behind / 2, 0, 0], LOADER_KG), ...loose })
  const falling = [...brass, ...live]

  let spent = 0
  let before = 0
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
  const openShare = (time: number): number => eased(T.on, T.open, time) * (1 - eased(T.swung, T.closed, time))
  const pushShare = (time: number): number => eased(T.rodOn, T.pushed, time) * (1 - eased(T.pushed, T.back, time))
  const latchPressed = (time: number): number => eased(T.latchOn, T.latch, time) * (1 - eased(T.on, T.on + 0.08, time))
  const craneSpin = (): number => open + cylinder.rotation.x
  const deskNow: GunDesk = { ...work.eject }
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

  return {
    holds,
    loader,
    behindCylinder,
    seated,
    get held() {
      return inHand ? held : null
    },
    start() {
      before = 0
      letsCases = letsLoader = false
    },
    fired(count) {
      spent = Math.min(chambers.length, spent + count)
    },
    update(dt, time) {
      for (const each of falling) {
        const landing = each.update(dt)
        if (landing > 0) options.sound?.('casing_lands', { lead: 0, speed: landing })
      }
      const down = dropped.update(dt)
      if (down > 0) options.sound?.('magazine_lands', { lead: 0, speed: down })
      const at = time ?? 0
      crane.rotation.x = time === null ? 0 : open * openShare(at)
      ejector.position.x = time === null ? 0 : -stroke * pushShare(at)
      latch.position.x = latchRest + (time === null ? 0 : latchPressed(at) * LATCH * (model.parts.latchWay ?? 1))
      if (time !== null && before < T.pushed && at >= T.pushed) letsCases = true
      if (time !== null && before < T.let && at >= T.let) letsLoader = true
      before = at
      const inside = time === null || at < T.pushed || at >= T.home
      for (const head of rounds) head.visible = inside
      for (const shell of cases) shell.visible = time !== null && at >= T.rodOn && at < T.pushed
      loader.group.visible = time !== null && at >= T.take && at < T.let
      for (const round of loader.rounds) round.visible = at < T.home
      inHand = false
    },
    desk(time, seen) {
      // the muzzle comes up again for the cylinder to be closed where the hand had opened it
      const k = eased(T.back, T.before - 0.1, time) * (1 - eased(T.let, T.swung - 0.06, time))
      for (const key of Object.keys(deskNow) as (keyof GunDesk)[]) (deskNow as Record<keyof GunDesk, number>)[key] = work.eject[key] + (work.load[key] + (seen ? (IN_VIEW[side][key] ?? 0) : 0) - work.eject[key]) * k
      return deskNow
    },
    aside: (time) => eased(0, T.latchOn * 0.6, time) * (1 - eased(T.closed, T.end, time)),
    hand({ gun, gunInverse, grip, socket, home, clear, time }, into, fingers) {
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
      const rod = compose(gun, holds.rod.anchor.offset, holds.rod.anchor.quaternion, B)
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
        compose(gun, seated.position, seated.quaternion, C)
        compose(C, holds.loader.anchor.offset, holds.loader.anchor.quaternion, A)
        // back off the loader first, then round to the cylinder
        A.position.addScaledVector(speed.set(-1, 0, 0).applyQuaternion(gun.quaternion), 0.03 * eased(T.let, T.let + 0.08, time))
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
    },
    lay(gun, gunInverse) {
      if (letsCases) {
        letsCases = false
        const spin = craneSpin()
        for (let i = 0; i < chambers.length; i++) {
          const angle = (i * 2 * Math.PI) / chambers.length + spin
          const long = cartridge.dims.caseLength / 2000
          middle.set(breech - stroke + long, openAt.y + Math.cos(angle) * ring, openAt.z + Math.sin(angle) * ring)
          compose(gun, middle, turn.identity(), A)
          speed.set(-LEAVE.speed, Math.cos(angle) * LEAVE.apart, Math.sin(angle) * LEAVE.apart * 1.4).applyQuaternion(gun.quaternion)
          ;(i < spent ? brass : live)[i]!.leave(A, speed, LEAVE.spin * (i % 2 ? 1 : -0.7))
        }
        spent = 0
      }
      if (letsLoader) {
        letsLoader = false
        compose(gun, seated.position, turn.setFromAxisAngle(axisX, craneSpin()), A)
        speed.set(-0.35, 0, -0.1).applyQuaternion(gun.quaternion)
        dropped.leave(A, speed, 5)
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
