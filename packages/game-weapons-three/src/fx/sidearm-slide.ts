import type * as THREE_NS from 'three'

import { lockedSlideOf, strokeOf } from '../animation/context'
import type { WeaponModel } from '../models'
import { buildCasing, buildRound } from '../models/cartridge'
import type { CartridgeShape } from '../models/cartridge'
import { casingCollider, roundCollider } from '../engine-loose'
import { ejectDirection } from '../models/eject-port'
import { modelKit } from '../models/kit'
import { createFalling } from './falling'
import type { LooseWorld } from './falling'
import type { CartridgeDims } from '@adatechnology/game-weapons'

/**
 * What the hands do with a pistol's slide, and what the port throws out. `rack` pulls it all the way (a loaded chamber throws its whole round), `clear` is the tap on the magazine and the
 * rack that clears a stoppage, `check` opens it a finger's breadth to see the brass in the chamber and lets it snap shut, `inspect` turns the gun over to look at both its sides.
 */
type Three = typeof THREE_NS
export type SlideAction = 'rack' | 'clear' | 'check' | 'inspect'
/** What leaves the port: a whole round (chambered, or a dud), an empty case (a stoppage), nothing. */
export type Thrown = 'round' | 'casing' | 'nothing'

/** The moments of a rack, seconds: the hand on the slide, closed on it, at the back, let go, the slide home, the hand back on the grip. */
export interface RackTimes { readonly on: number; readonly held: number; readonly back: number; readonly let: number; readonly home: number; readonly end: number }
export const RACKS = {
  rack: { on: 0.42, held: 0.52, back: 0.72, let: 0.82, home: 0.86, end: 1.3 },
  clear: { on: 0.8, held: 0.9, back: 1.08, let: 1.16, home: 1.2, end: 1.65 },
  check: { on: 0.42, held: 0.54, back: 0.78, let: 1.8, home: 1.84, end: 2.3 },
} as const satisfies Record<string, RackTimes>
/** The tap under the magazine before the rack of a `clear`: the palm under it, on it. */
export const TAP = { under: 0.26, hit: 0.36, off: 0.44, below: 0.06 } as const
/** Where the hand goes as it lets the slide go: on back and up, off its end, before it turns round the gun to the grip (metres; `checked`: from beside it, near the chest, it goes out to its side and hardly back), and how long that takes, seconds. */
export const LET_GO = { back: 0.045, checked: 0.01, up: 0.025, seconds: 0.1 } as const
/** How far a chamber is opened to look into it, metres: the case stands that far out of it, on the extractor. */
export const CHECK_OPEN = 0.018
/** How the gun is held to look into its chamber: up before the face and turned over to the support side, the port under the eye. */
export const CHECK_DESK = { across: 0.161, up: -0.005, ahead: 0.359, pitch: 0.559, lean: -0.938, yaw: -0.168 } as const
/** The same with the slide standing open after the last shot: its port lies further back, so the gun is held further out and higher. */
export const CHECK_OPEN_DESK = { ...CHECK_DESK, up: 0.085, ahead: 0.42 } as const
/** The turns of an `inspect`: when, and how the gun is pitched up and leaned over (positive: its working side up), radians. */
const INSPECT = [
  { at: 0, pitch: 0.5, lean: 0.5 },
  { at: 0.55, pitch: 0.55, lean: 0.95 },
  { at: 1.15, pitch: 0.55, lean: 0.95 },
  { at: 1.75, pitch: 0.6, lean: -0.6 },
  { at: 2.35, pitch: 0.6, lean: -0.6 },
  { at: 2.8, pitch: 0.5, lean: 0.5 },
] as const
export const INSPECT_END = 3.1
/** The way out of the port, metres a second, and the turn it leaves with, radians a second. */
const THROW = { speed: 1.9, spin: 11, share: 0.8 } as const

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** Where a slide stands `time` into a rack that found it at `from` and pulls it to `to`. */
export const slideDuring = (times: RackTimes, time: number, from: number, to: number): number =>
  time < times.back ? from + (to - from) * eased(times.held, times.back, time) : time < times.let ? to : to * (1 - eased(times.let, times.home, time))

export const pulledTo = (model: WeaponModel, action: 'rack' | 'clear' | 'check' | 'reload_empty'): number => (action === 'check' ? -CHECK_OPEN : strokeOf(model.parts))
export const foundAt = (model: WeaponModel, action: string): number => (action === 'reload_empty' ? lockedSlideOf(model.parts) : 0)

/** How the gun is turned to be looked at, into `into`. */
export const inspectTilt = (time: number, into: { pitch: number; lean: number }): void => {
  let k = 0
  while (k < INSPECT.length - 2 && time >= INSPECT[k + 1]!.at) k++
  const a = INSPECT[k]!, b = INSPECT[k + 1]!
  const share = eased(a.at, b.at, time)
  into.pitch = a.pitch + (b.pitch - a.pitch) * share
  into.lean = a.lean + (b.lean - a.lean) * share
}

export interface ThrownRound {
  /** Leaves the port of the gun standing at `position`, `quaternion` (root space). */
  leave(what: Thrown, position: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion): void
  /** The round in the chamber, as far out of it as the slide is `open` (metres back from home): seen in the port. */
  seat(open: number, /** It is the spent case of the shot, not a whole round. */ spent?: boolean): void
  /** Moves it on; the speed it comes down with on the frame it lands, else 0. */
  update(dt: number): number
  /** Lays it on its way, in the frame of the gun it was a child of. */
  lay(gunInverse: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
  dispose(): void
}

/** The round and the case of a gun, drawn out of it until they lie on the ground. */
export const createThrownRound = (THREE: Three, model: WeaponModel, cartridge: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }, loose?: LooseWorld): ThrownRound => {
  const kit = modelKit(THREE)
  const round = buildRound(kit, cartridge.dims, cartridge.shape), casing = buildCasing(kit, cartridge.dims, cartridge.shape)
  const length = cartridge.dims.caseLength / 1000
  // the one in the chamber, drawn from its rim, is not the one lying on the floor since the last rack
  const chambered = round.group
  chambered.visible = false
  const whole = new THREE.Group(), drawnRound = buildRound(kit, cartridge.dims, cartridge.shape).group
  drawnRound.position.x = -length / 2
  whole.add(drawnRound)
  const spentCase = buildCasing(kit, cartridge.dims, cartridge.shape).group
  spentCase.visible = false
  spentCase.name = 'chambered-case'
  chambered.name = 'chambered-round'
  model.root.add(chambered, whole, casing.group, spentCase)
  const flying = {
    round: createFalling(THREE, whole, { radius: round.radius, collider: () => roundCollider(round.radius, length), ...(loose ? { loose } : {}) }),
    casing: createFalling(THREE, casing.group, { radius: casing.radius, collider: () => casingCollider(casing.radius, casing.length), ...(loose ? { loose } : {}) }),
  }
  const both = Object.values(flying)
  const port = new THREE.Vector3()
  if (model.parts.eject) model.root.worldToLocal(model.parts.eject.getWorldPosition(port))
  const direction = ejectDirection(THREE, 'right')
  const from = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, velocity = new THREE.Vector3()
  const chamber = model.parts.chamber ? model.root.worldToLocal(model.parts.chamber.getWorldPosition(new THREE.Vector3())) : null
  return {
    leave(what, at, facing) {
      chambered.visible = spentCase.visible = false
      if (what === 'nothing') return
      from.position.copy(port).applyQuaternion(facing).add(at)
      from.quaternion.copy(facing)
      flying[what].leave(from, velocity.copy(direction).applyQuaternion(facing).multiplyScalar(THROW.speed), THROW.spin)
    },
    seat(open, spent = false) {
      if (!chamber) return
      chambered.visible = !spent && open > 0.001
      spentCase.visible = spent && open > 0.001
      chambered.position.copy(chamber).x -= open
      // a case lies about its middle, a round from its base
      spentCase.position.copy(chamber).x += length / 2 - open
    },
    update: (dt) => Math.max(...both.map((each) => each.update(dt))),
    lay(gunInverse) {
      for (const each of both) each.lay(gunInverse)
    },
    dispose() {
      for (const each of both) each.dispose()
    },
  }
}
export const THROWN_AT = THROW.share
