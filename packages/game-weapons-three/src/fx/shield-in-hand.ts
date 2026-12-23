import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { SHIELDS, shieldWidth } from '@adatechnology/game-weapons'
import type { ShieldAttack, ShieldContract, ShieldId, ShieldPlace } from '@adatechnology/game-weapons'

import { SLING_RING } from '../models/shield'
import { fistRound } from './hand-hold'
import type { HandAnchor } from './hand-hold'
import type { MeleeHaft } from './melee-in-hand'

export type ShieldAction = 'hang' | 'take' | ShieldAttack['id']

/** A shield held before the body by the hand that works no weapon; it fits the mannequin's `HeldTool`, as a tool placed on the body. */
export interface ShieldInHand {
  readonly id: ShieldId
  readonly contract: ShieldContract
  readonly side: ToolHand
  readonly hands: 1
  /** Stands where the shield is; the shield itself is hung in it, or follows it from the world (`drawn`). */
  readonly model: THREE_NS.Group
  readonly working: HandAnchor
  readonly workingNow: HandAnchor
  readonly support: null
  readonly hafts: { readonly working: MeleeHaft; readonly support: null }
  readonly placed: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  readonly released: { readonly working: number; readonly support: number }
  readonly elapsed: number
  readonly action: ShieldAction | null
  /** On its sling, the hand free. */
  readonly hung: boolean
  /** The hand is the shield's; otherwise it is the gun's, or on its way there. */
  readonly keepsHand: boolean
  /** Hangs it from the sling, takes it back or strikes with it; false when it cannot now. */
  act(action: ShieldAction): boolean
  /** Told once when a blow lands. */
  onBlow: ((attack: ShieldAttack) => void) | null
  /** The gun of the other hand, as it was last placed in the body's space: the shield keeps its edge beside it. Null: none there. */
  beside(gun: { readonly offset: THREE_NS.Vector3 } | null): void
  update(dt: number): void
  motionOf(name: string): undefined
  place(body: HoldFrame): HandTargets
  dispose(): void
}

/** The middle of the shield stands this far to the side of the hand that carries it, so the view port is before both eyes and the gun has room past the edge, metres. */
const OFF_MIDDLE = 0.09
/** Half the space between the eyes, metres. */
const EYE_OFF = 0.032
/** How fast the shield follows the gun beside it (1/s). */
const FOLLOWS = 14
/** Where the sling leaves the neck: a share of the way out to the shoulder, over it and ahead of it, metres. */
const NECK = { out: 0.45, up: 0.035, ahead: 0.035 } as const
const STRAP = { wide: 0.03, thick: 0.0018 } as const
/** The share of the way up from the bar on which the hand follows the shield's own path; past it, it goes over to the gun. */
const BEHIND_UNTIL = 0.45

const eased = (share: number): number => share * share * (3 - 2 * share)

export const createShieldInHand = ({ THREE, side, id = 'ballistic_shield' }: { readonly THREE: typeof THREE_NS; readonly side: ToolHand; readonly id?: ShieldId }): ShieldInHand => {
  const contract = SHIELDS[id]
  const { grip, poses, seconds, size, viewPort } = contract
  /** To the side of the hand that carries it: -1 the left. */
  const out = side === 'L' ? -1 : 1
  const model = new THREE.Group()
  model.name = `${id}_held`
  const hollow = fistRound(grip.half)
  // the fingers ahead, the back of the hand outward and the thumb up
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, out), new THREE.Vector3(0, -out, 0)))
  const working: HandAnchor = { part: model, offset: new THREE.Vector3(-hollow.along, hollow.depth, 0).applyQuaternion(turn).add(new THREE.Vector3(...grip.at)), quaternion: turn }
  const strapLook = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.95 })
  const strapShape = new THREE.BoxGeometry(STRAP.thick, 1, STRAP.wide)
  const straps = [-1, 1].map((edge) => {
    const mesh = new THREE.Mesh(strapShape, strapLook)
    mesh.name = 'sling'
    mesh.castShadow = true
    model.add(mesh)
    return { mesh, ring: new THREE.Vector3(-0.012 - SLING_RING.half, size.height * SLING_RING.up, edge * (size.middle / 2 + size.wing * 0.3)) }
  })
  const placed = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const released = { working: 0, support: 0 }
  const target = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
  const targets: HandTargets = { [side]: target, working: side }
  const right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ahead = new THREE.Vector3(), back = new THREE.Vector3()
  const frameTurn = new THREE.Quaternion(), inverse = new THREE.Quaternion()
  const middle = new THREE.Vector3(), point = new THREE.Vector3(), neck = new THREE.Vector3(), way = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const tipTurn = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), yAxis = new THREE.Vector3(0, 1, 0)
  const halfWidth = shieldWidth(contract) / 2
  const viewUp = size.height / 2 - viewPort.below - viewPort.height / 2
  let action: ShieldAction | null = null
  let time = 0, elapsed = 0
  /** 0 in the hand, 1 on the sling. */
  let hung = 0
  /** 0 the hand on the bar, 1 gone from it. */
  let off = 0
  let struck = false
  let gun: { readonly offset: THREE_NS.Vector3 } | null = null
  /** The middle's place across, out to the carrying side, followed. */
  let across = OFF_MIDDLE
  let onBlow: ShieldInHand['onBlow'] = null
  const attackOf = (name: ShieldAction | null): ShieldAttack | undefined => contract.attacks.find((attack) => attack.id === name)
  /** How far out a blow has the shield, 0..1. */
  const thrust = (): number => {
    const attack = attackOf(action)
    if (!attack) return 0
    const share = time / attack.seconds
    return share < attack.lands ? eased(share / attack.lands) : 1 - eased(Math.min(1, (share - attack.lands) / (1 - attack.lands)))
  }
  const between = (name: keyof ShieldPlace, share: number): number => poses.guard[name] + (poses.hung[name] - poses.guard[name]) * share
  return {
    id, contract, side, hands: 1, model, working, workingNow: working, support: null,
    hafts: { working: { along: hollow.along, depth: hollow.depth, half: grip.half }, support: null },
    placed,
    get released() {
      released.working = eased(Math.max(0, (off - BEHIND_UNTIL) / (1 - BEHIND_UNTIL)))
      return released
    },
    get elapsed() {
      return elapsed
    },
    get action() {
      return action
    },
    get hung() {
      return off >= 1
    },
    get keepsHand() {
      return action === 'hang' ? off <= 0 : off <= BEHIND_UNTIL
    },
    get onBlow() {
      return onBlow
    },
    set onBlow(next) {
      onBlow = next
    },
    act(next) {
      if (next === 'hang' ? !contract.sling || action === 'hang' || off >= 1 : next === 'take' ? action === 'take' || hung <= 0 : action !== null || hung > 0 || !attackOf(next)) return false
      action = next
      time = 0
      struck = false
      return true
    },
    beside(next) {
      gun = next
    },
    update(dt) {
      elapsed = dt
      if (!action) return
      time += dt
      const attack = attackOf(action)
      if (attack) {
        if (!struck && time >= attack.seconds * attack.lands) {
          struck = true
          onBlow?.(attack)
        }
        if (time >= attack.seconds) action = null
        return
      }
      // the hand lowers it and then lets go; it comes back to the bar before it raises it
      if (action === 'hang') {
        if (hung < 1) hung = Math.min(1, hung + dt / seconds.hang)
        else off = Math.min(1, off + dt / seconds.reach)
        if (off >= 1) action = null
      } else {
        if (off > 0) off = Math.max(0, off - dt / seconds.reach)
        else hung = Math.max(0, hung - dt / seconds.take)
        if (hung <= 0) action = null
      }
    },
    motionOf: () => undefined,
    place(body) {
      const share = eased(hung)
      frameTurn.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3])
      right.set(1, 0, 0).applyQuaternion(frameTurn)
      ahead.set(0, 0, -1).applyQuaternion(frameTurn)
      const eye = body.eye ?? body.position
      middle.set(eye[0], eye[1], eye[2]).addScaledVector(right, -out * EYE_OFF)
      // the edge beside the gun: past it, the round would go through the shield
      const gunAt = gun ? point.copy(gun.offset).sub(middle).dot(right) * -out : Infinity
      const wanted = Math.max(OFF_MIDDLE, halfWidth + contract.gunGap - gunAt)
      across += (wanted * (1 - share) - across) * (elapsed > 0 ? 1 - Math.exp(-FOLLOWS * elapsed) : 1)
      const chest = point.set(body.position[0], body.position[1], body.position[2]).sub(middle).dot(ahead)
      const attack = attackOf(action)
      const y = Math.max(size.height / 2 + poses.floor, middle.y + between('up', share) - viewUp)
      placed.offset.copy(middle).addScaledVector(right, out * across).addScaledVector(ahead, chest + between('ahead', share) + (attack ? attack.reach * thrust() : 0))
      placed.offset.y = y
      placed.quaternion.setFromRotationMatrix(basis.makeBasis(ahead, up, right)).multiply(tipTurn.setFromAxisAngle(zAxis, between('tip', share)))
      inverse.copy(placed.quaternion).invert()
      point.copy(working.offset).applyQuaternion(placed.quaternion).add(placed.offset)
      // up behind the shield, never through its top edge
      if (off > 0) point.y += ((middle.y + poses.guard.up - viewUp + grip.at[1]) - point.y) * eased(Math.min(1, off / BEHIND_UNTIL))
      point.toArray(target.position)
      tipTurn.copy(placed.quaternion).multiply(working.quaternion).toArray(target.quaternion)
      // the sling, from the neck to its rings
      neck.set(body.position[0], body.position[1], body.position[2]).sub(middle)
      const outward = neck.dot(right) * NECK.out
      neck.copy(middle).addScaledVector(right, outward).addScaledVector(ahead, chest + NECK.ahead)
      neck.y = body.position[1] + NECK.up
      neck.sub(placed.offset).applyQuaternion(inverse)
      for (const { mesh, ring } of straps) {
        way.copy(ring).sub(neck)
        const long = way.length()
        mesh.position.copy(neck).add(ring).multiplyScalar(0.5)
        mesh.scale.y = long
        mesh.quaternion.setFromUnitVectors(yAxis, back.copy(way).divideScalar(long))
      }
      return targets
    },
    dispose() {
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
