import { createCarrySockets } from '../mannequin/carry-slots'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { THREE_NS, Three } from '../three'
import { createLooseGun } from './loose-gun'
import type { LooseGun } from './loose-gun'
import type { GunnerGun, GunnerGuns, GunnerShield, GunnerShields } from './mannequin-gunner'
import { createArmEase } from './arm-ease'
import { createAimShake, handsUseOf } from './mannequin-hands'
import type { MannequinTarget } from './mannequin-target'

/** What it lets go of leaves its hand this fast, m/s and rad/s. */
const LETS_GO = { up: 0.3, spin: [1, 2, 1] } as const
/** From the back of a shield to its front, metres. */
const SHIELD_THICK = 0.03
const NOT_FIRED = { fired: 0, reloading: false } as const

export type ShieldBearer = {
  /** The shield before it; null while it is down. */
  readonly shield: GunnerShield['tool'] | null
  /** How far the front of its shield is before the body's axis, metres; 0 without it. */
  readonly front: number
  update(dt: number): void
  /** The shield of the world goes where the hand has it: before the host's physics steps (the `input` phase), or its solid stays where it was made. */
  settle(): void
  dispose(): void
}

/** Puts a handgun and a shield in the hands of a target: the rounds meet the shield first, whoever fires them. Down it lets go of both, and a hand or an arm that gives way of its own (a hurt arm that still holds shakes); up again, or healed, it has them back. */
export const createShieldBearer = (options: {
  readonly THREE: Three
  readonly target: MannequinTarget
  readonly guns: Pick<GunnerGuns, 'create'>
  readonly shields: GunnerShields
  readonly weapon: string
  readonly shield: string
  readonly parent: THREE_NS.Object3D
  readonly physics?: unknown
  readonly groundAt: (x: number, z: number) => number
}): ShieldBearer => {
  const { THREE, target, parent } = options
  const { avatar } = target
  const { skeleton, mannequin } = avatar
  const hands = handsUseOf(target.wounds.capabilities)
  const shake = createAimShake(THREE), arms = createArmEase(skeleton)
  let gun: { readonly made: GunnerGun; readonly rig: HeldRig } | null = null
  let shield: { readonly made: GunnerShield; readonly rig: HeldRig; /** The arm has been laid on it. */ isPlaced: boolean } | null = null
  /** What it let go of, on the floor. */
  let gunDown: { readonly made: GunnerGun; readonly loose: LooseGun } | null = null
  let shieldDown: GunnerShield | null = null
  const at = new THREE.Vector3(), turned = new THREE.Quaternion(), unit = new THREE.Vector3()
  const clearGun = (): void => {
    gunDown?.loose.dispose()
    gunDown?.made.dispose()
    gunDown = null
  }
  const clearShield = (): void => {
    shieldDown?.body.remove()
    shieldDown = null
  }
  const takeGun = (): void => {
    const made = options.guns.create({ THREE, weapon: options.weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })
    if (!made) return
    clearGun()
    made.tool.setView(null)
    made.tool.setPitch(0)
    made.tool.alone = true
    if (shield) made.tool.outward = shield.made.tool.contract.gunOut
    gun = { made, rig: createHeldRig(skeleton, mannequin, made.tool, { sockets: createCarrySockets(THREE, mannequin) }) }
  }
  const takeShield = (): void => {
    const made = options.shields.create({ THREE, id: options.shield, side: 'L', isOthers: true, onBlow: () => undefined })
    if (!made) return
    clearShield()
    if (gun) gun.made.tool.outward = made.tool.contract.gunOut
    shield = { made, rig: createHeldRig(skeleton, mannequin, made.tool), isPlaced: false }
  }
  avatar.setHeld({
    apply(pose, posed, motion, share) {
      if (gun) {
        gun.rig.apply(pose, posed, motion, share)
        arms.keep('R', pose)
      }
      if (shield) {
        shield.made.tool.beside(gun?.made.tool.placed ?? null)
        shield.rig.apply(pose, posed, motion, share)
        shield.isPlaced = true
        arms.keep('L', pose)
      }
      arms.lay(pose, posed)
    },
  })
  const settle = (): void => {
    const placed = shield?.made.tool.placed
    if (!placed || !shield?.isPlaced) return
    const root = shield.made.body.root as THREE_NS.Object3D
    avatar.root.updateMatrixWorld()
    root.position.copy(placed.offset).applyMatrix4(avatar.root.matrixWorld)
    root.quaternion.copy(placed.quaternion).premultiply(avatar.root.getWorldQuaternion(turned))
    root.updateMatrixWorld(true)
  }
  const dropGun = (): void => {
    if (!gun) return
    const { made, rig } = gun
    gun = null
    arms.parts('R')
    made.tool.model.updateWorldMatrix(true, false)
    made.tool.model.matrixWorld.decompose(at, turned, unit)
    rig.dispose()
    const loose = createLooseGun({ THREE, model: made.tool.model, parent, ...(options.physics ? { physics: options.physics } : {}), at, turned, velocity: new THREE.Vector3(0, LETS_GO.up, 0), spin: new THREE.Vector3(...LETS_GO.spin), groundAt: options.groundAt })
    gunDown = { made, loose }
  }
  const dropShield = (): void => {
    if (!shield) return
    settle()
    const { made, rig } = shield
    shield = null
    arms.parts('L')
    rig.dispose()
    made.tool.dispose()
    made.body.letGo?.()
    shieldDown = made
  }
  return {
    get shield() {
      return shield?.made.tool ?? null
    },
    get front() {
      return shield?.isPlaced ? (shield.made.tool.placed?.offset.z ?? 0) + SHIELD_THICK : 0
    },
    update(dt) {
      if (target.down || !hands.keeps('R')) dropGun()
      else if (!gun) takeGun()
      if (target.down || !hands.works('L')) dropShield()
      else if (!shield) takeShield()
      arms.step(dt)
      shake.step(dt, hands.shake('R'))
      gunDown?.loose.update(dt)
      if (gun) {
        gun.made.tool.strain = shake.now
        gun.made.tool.update?.(dt, NOT_FIRED)
      }
      shield?.made.tool.update?.(dt, NOT_FIRED)
    },
    settle,
    dispose() {
      avatar.setHeld(null)
      gun?.rig.dispose()
      gun?.made.dispose()
      shield?.rig.dispose()
      shield?.made.tool.dispose()
      shield?.made.body.remove()
      gun = null
      shield = null
      clearGun()
      clearShield()
    },
  }
}
