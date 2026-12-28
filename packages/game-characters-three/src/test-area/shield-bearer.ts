import { createCarrySockets } from '../mannequin/carry-slots'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { THREE_NS, Three } from '../three'
import { createLooseGun } from './loose-gun'
import type { LooseGun } from './loose-gun'
import type { GunnerGun, GunnerGuns, GunnerShield, GunnerShields } from './mannequin-gunner'
import { handsUseOf } from './mannequin-hands'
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

/** Puts a handgun and a shield in the hands of a target: the rounds meet the shield first, whoever fires them. Down, or with an arm that no longer holds its own, it lets go of both; up again it has them back, a hurt arm once it is healed too. */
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
  /** Its arm gave way: what it let go of stays on the floor until it has been down and up. */
  let isDisarmed = false
  let held: { readonly gun: GunnerGun; readonly gunRig: HeldRig; readonly shield: GunnerShield; readonly shieldRig: HeldRig; /** The arms have been laid on them. */ isPlaced: boolean } | null = null
  /** What it let go of, on the floor. */
  let dropped: { readonly gun: GunnerGun; readonly loose: LooseGun; readonly shield: GunnerShield } | null = null
  const at = new THREE.Vector3(), turned = new THREE.Quaternion(), unit = new THREE.Vector3()
  const clearFloor = (): void => {
    dropped?.loose.dispose()
    dropped?.gun.dispose()
    dropped?.shield.body.remove()
    dropped = null
  }
  const take = (): void => {
    const gun = options.guns.create({ THREE, weapon: options.weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })
    const shield = gun && options.shields.create({ THREE, id: options.shield, side: 'L', isOthers: true, onBlow: () => undefined })
    if (!gun || !shield) return gun?.dispose()
    clearFloor()
    gun.tool.setView(null)
    gun.tool.setPitch(0)
    gun.tool.alone = true
    gun.tool.outward = shield.tool.contract.gunOut
    const mine: NonNullable<typeof held> = (held = { isPlaced: false, gun, shield, gunRig: createHeldRig(skeleton, mannequin, gun.tool, { sockets: createCarrySockets(THREE, mannequin) }), shieldRig: createHeldRig(skeleton, mannequin, shield.tool) })
    avatar.setHeld({
      tool: gun.tool,
      apply(pose, posed, motion, share) {
        mine.gunRig.apply(pose, posed, motion, share)
        shield.tool.beside(gun.tool.placed ?? null)
        mine.shieldRig.apply(pose, posed, motion, share)
        mine.isPlaced = true
      },
    })
  }
  const settle = (): void => {
    const placed = held?.shield.tool.placed
    if (!placed || !held?.isPlaced) return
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
    avatar.setHeld(null)
    gun.tool.model.updateWorldMatrix(true, false)
    gun.tool.model.matrixWorld.decompose(at, turned, unit)
    gunRig.dispose()
    shieldRig.dispose()
    shield.tool.dispose()
    shield.body.letGo?.()
    const loose = createLooseGun({ THREE, model: gun.tool.model, parent, ...(options.physics ? { physics: options.physics } : {}), at, turned, velocity: new THREE.Vector3(0, LETS_GO.up, 0), spin: new THREE.Vector3(...LETS_GO.spin), groundAt: options.groundAt })
    dropped = { gun, loose, shield }
  }
  return {
    get shield() {
      return held?.shield.tool ?? null
    },
    get front() {
      return held?.isPlaced ? (held.shield.tool.placed?.offset.z ?? 0) + SHIELD_THICK : 0
    },
    update(dt) {
      if (!hands.both) isDisarmed = true
      else if (target.down) isDisarmed = false
      if (target.down || isDisarmed) letGo()
      else if (!held) take()
      dropped?.loose.update(dt)
      if (!held) return
      const { gun, shield } = held
      gun.tool.update?.(dt, NOT_FIRED)
      shield.tool.update?.(dt, NOT_FIRED)
    },
    settle,
    dispose() {
      if (held) {
        avatar.setHeld(null)
        held.gunRig.dispose()
        held.shieldRig.dispose()
        held.shield.tool.dispose()
        held.shield.body.remove()
        held.gun.dispose()
      }
      held = null
      clearFloor()
    },
  }
}
