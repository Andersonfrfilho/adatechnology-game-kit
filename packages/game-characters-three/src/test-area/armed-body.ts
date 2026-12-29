import type { Vec3 } from '@adatechnology/game-contracts'
import { skeleton as pure } from '@adatechnology/game-characters'

import { createCarrySockets, gearBlock } from '../mannequin/carry-slots'
import type { CarrySlot } from '../mannequin/carry-slots'
import { createCarryWear } from '../mannequin/carry-wear'
import type { CarryLook, CarryWear } from '../mannequin/carry-wear'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { THREE_NS, Three } from '../three'
import { createLooseGun } from './loose-gun'
import type { LooseGun } from './loose-gun'
import { CORNERS_CUT, withoutCorners } from './mannequin-gunner'
import type { GunnerGun, GunnerGuns, GunnerShield, GunnerShields } from './mannequin-gunner'
import type { MannequinTarget } from './mannequin-target'

/** What it lets go of leaves its hand this fast, m/s and rad/s. */
const LETS_GO = { up: 0.3, spin: [1, 2, 1] } as const
/** From the back of a shield to its front, metres. */
const SHIELD_THICK = 0.03

export type ArmedBody = {
  /** What it holds now; null while it is down. */
  readonly gun: GunnerGun['tool'] | null
  /** The shield before it; null while it is down, or it carries none. */
  readonly shield: GunnerShield['tool'] | null
  /** How far the front of its shield is before the body's axis, metres; 0 without it. */
  readonly front: number
  /** The hands are free to fire: the gun is at the aim, nothing is being done to it. */
  readonly isReady: boolean
  /** How far over the level it aims, radians: set before `update`. */
  pitch: number
  /** Where a round leaves now and which way (world); null: it holds nothing. */
  bore(): { readonly origin: Vec3; readonly direction: Vec3 } | null
  /** A round goes with the next `update`; `isLast`: the gun is empty after it. */
  fire(isLast?: boolean): void
  /** The hands reload (`reload` of the arsenal's rules, that many seconds); a gun loaded a round at a time is fed by `loaded`. */
  reload(isEmpty: boolean, seconds: number): boolean
  loaded(step: 'round' | 'work' | 'done'): void
  /** Strikes with the shield; false: it has none, or not now. */
  bash(): boolean
  update(dt: number): void
  /** The shield of the world goes where the hand has it: before the host's physics steps (the `input` phase), or its solid stays where it was made. */
  settle(): void
  dispose(): void
}

export type ArmedBodyOptions = {
  readonly THREE: Three
  readonly target: MannequinTarget
  readonly guns: Pick<GunnerGuns, 'create'>
  readonly weapon: string
  /** With a handgun only. Absent: both hands are the gun's. */
  readonly shield?: { readonly id: string; readonly shields: GunnerShields; readonly onBlow?: (energy: number, impulse?: number) => void }
  /** The gun stays in its holster (`wear` puts one on): the hands are the shield's only. */
  readonly isHolstered?: boolean
  /** The belt, and the vest when the look has one, with the holster and the pouch on them. Absent: it wears nothing. */
  readonly wear?: CarryLook
  readonly parent: THREE_NS.Object3D
  readonly physics?: unknown
  readonly groundAt: (x: number, z: number) => number
}

/** Puts a gun, and a shield with it, in the hands of a target, for whoever decides what it does with them. Down, it lets go of both; up again it has them back. */
export const createArmedBody = (options: ArmedBodyOptions): ArmedBody => {
  const { THREE, target, parent } = options
  const { avatar } = target
  const { skeleton, mannequin } = avatar
  type Held = { readonly gun: GunnerGun; readonly gunRig: HeldRig; readonly shield: GunnerShield | null; readonly shieldRig: HeldRig | null; /** The arms have been laid on them. */ isPlaced: boolean }
  let held: Held | null = null
  /** What it let go of, on the floor. */
  let dropped: { readonly gun: GunnerGun; readonly loose: LooseGun; readonly shield: GunnerShield | null } | null = null
  let pitch = 0
  let fired = 0
  let isLast = false
  const at = new THREE.Vector3(), turned = new THREE.Quaternion(), unit = new THREE.Vector3()
  const sockets = createCarrySockets(THREE, mannequin)

  const worn: CarryWear[] = []
  let vest: CarryWear | null = null
  if (options.wear) {
    // cut on the body as it was built, whatever it is doing now
    const atRest = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), atRest, true)
    mannequin.apply(atRest)
    mannequin.root.updateMatrixWorld(true)
    const wear = createCarryWear(THREE, mannequin, options.wear)
    worn.push(wear.belt())
    if (options.wear.vest) worn.push((vest = wear.vest()))
  }

  const clearFloor = (): void => {
    dropped?.loose.dispose()
    dropped?.gun.dispose()
    dropped?.shield?.body.remove()
    dropped = null
  }
  const take = (): void => {
    const gun = options.guns.create({ THREE, weapon: options.weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })
    if (!gun) return
    const { shield: carried } = options
    const shield = carried ? carried.shields.create({ THREE, id: carried.id, side: 'L', isOthers: true, onBlow: carried.onBlow ?? (() => undefined) }) : null
    if (carried && !shield) return gun.dispose()
    clearFloor()
    gun.tool.setView(null)
    gun.tool.setPitch(pitch)
    if (shield) {
      gun.tool.alone = true
      gun.tool.outward = shield.tool.contract.gunOut
    }
    gun.tool.wornOn?.(avatar.root)
    if (options.wear) {
      for (const piece of [gun.holster, gun.pouch]) if (piece) sockets[piece.socket as CarrySlot].add(piece.root)
    }
    if (options.isHolstered) gun.tool.putAway()
    const gear = vest ? [withoutCorners(gearBlock(THREE, vest.root, vest.root), CORNERS_CUT.vest)] : []
    const mine: Held = (held = {
      isPlaced: false,
      gun,
      shield,
      gunRig: createHeldRig(skeleton, mannequin, gun.tool, { sockets, gear, isPlated: vest !== null }),
      shieldRig: shield ? createHeldRig(skeleton, mannequin, shield.tool) : null,
    })
    avatar.setHeld({
      tool: gun.tool,
      apply(pose, posed, motion, share) {
        mine.gunRig.apply(pose, posed, motion, share)
        shield?.tool.beside(gun.tool.placed ?? null)
        mine.shieldRig?.apply(pose, posed, motion, share)
        mine.isPlaced = true
      },
      slack: (pose) => mine.gunRig.slack(pose),
    })
  }
  const settle = (): void => {
    const placed = held?.shield?.tool.placed
    if (!placed || !held?.shield || !held.isPlaced) return
    const root = held.shield.body.root as THREE_NS.Object3D
    avatar.root.updateMatrixWorld()
    root.position.copy(placed.offset).applyMatrix4(avatar.root.matrixWorld)
    root.quaternion.copy(placed.quaternion).premultiply(avatar.root.getWorldQuaternion(turned))
    root.updateMatrixWorld(true)
  }
  const letGo = (): void => {
    if (!held) return
    settle()
    const { gun, shield, gunRig, shieldRig } = held
    held = null
    fired = 0
    avatar.setHeld(null)
    gun.tool.model.updateWorldMatrix(true, false)
    gun.tool.model.matrixWorld.decompose(at, turned, unit)
    gunRig.dispose()
    shieldRig?.dispose()
    shield?.tool.dispose()
    shield?.body.letGo?.()
    const loose = createLooseGun({ THREE, model: gun.tool.model, parent, ...(options.physics ? { physics: options.physics } : {}), at, turned, velocity: new THREE.Vector3(0, LETS_GO.up, 0), spin: new THREE.Vector3(...LETS_GO.spin), groundAt: options.groundAt })
    dropped = { gun, loose, shield }
  }
  return {
    get gun() {
      return held?.gun.tool ?? null
    },
    get shield() {
      return held?.shield?.tool ?? null
    },
    get front() {
      return held?.isPlaced && held.shield ? (held.shield.tool.placed?.offset.z ?? 0) + SHIELD_THICK : 0
    },
    get isReady() {
      return held !== null && held.isPlaced && !held.gun.tool.action && !held.gun.tool.holstered && fired === 0
    },
    get pitch() {
      return pitch
    },
    set pitch(next) {
      pitch = next
    },
    bore() {
      if (!held?.isPlaced) return null
      const { model, muzzle } = held.gun.tool
      model.updateWorldMatrix(true, false)
      const origin = at.set(muzzle.x, muzzle.y, 0).applyMatrix4(model.matrixWorld).toArray() as [number, number, number]
      return { origin, direction: unit.set(1, 0, 0).transformDirection(model.matrixWorld).toArray() as [number, number, number] }
    },
    fire(last = false) {
      fired = 1
      isLast = last
    },
    reload: (isEmpty, seconds) => held?.gun.tool.act(isEmpty ? 'reload_empty' : 'reload', undefined, seconds) ?? false,
    loaded(step) {
      held?.gun.tool.loaded?.(step)
    },
    bash: () => held?.shield?.tool.act('bash') ?? false,
    update(dt) {
      if (target.down) letGo()
      else if (!held) take()
      dropped?.loose.update(dt)
      if (!held) return
      const { gun, shield } = held
      gun.tool.setPitch(pitch)
      gun.tool.update?.(dt, { fired, reloading: false, last: isLast })
      shield?.tool.update?.(dt, { fired: 0, reloading: false })
      fired = 0
    },
    settle,
    dispose() {
      if (held) {
        avatar.setHeld(null)
        held.gunRig.dispose()
        held.shieldRig?.dispose()
        held.shield?.tool.dispose()
        held.shield?.body.remove()
        held.gun.dispose()
      }
      held = null
      clearFloor()
      for (const piece of worn) piece.dispose()
    },
  }
}
