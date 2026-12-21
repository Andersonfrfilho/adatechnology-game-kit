import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { buildWeaponModelById } from '../models'
import type { WeaponModel } from '../models'
import { BODY_HOLD, limitSupportSpan, placeOnBody } from './body-hold'
import { HAND_HOLD, createTargetsScratch, fistRound, handedHold, holdOfModel, targetsInto } from './hand-hold'
import type { HandAnchor, Hold } from './hand-hold'
import type { MeleeHaft } from './melee-in-hand'
import { heldOnBody } from './view-hold'

type Three = typeof THREE_NS

export interface FirearmInHandOptions {
  readonly THREE: Three
  /** The weapon's id in the arsenal (`ak_12`, `glock_17`...): its model of the SDK (`buildWeaponModelById`). */
  readonly weapon: string
  /** The hand on the grip: 'L' is a left-handed body's (the mirror image of the right-handed hold, from the left shoulder). Default 'R'. */
  readonly side?: ToolHand
}

/**
 * A firearm held on a body in third person, the way the player's gun is held on its body (`placeOnBody` through `heldOnBody`, the same placement the viewmodel gives a gun on the body):
 * a long gun with its stock in the shoulder pocket and its bore down the aim, a handgun before the chest in both hands. The grips are the model's own (`holdOfModel`: the pistol grip,
 * the forend). It fits the mannequin's `HeldTool` of `game-characters-three` without importing it, as a tool placed on the body (`placed`): the gun stands where the placement puts it
 * and both arms reach for its grips by their own IK (`createHeldRig`), so the arm's limits move a hand on the grip, never the gun off the aim. It makes no object after it is made: `place` writes the stand-in's pose and the hands' targets in place, so a body may call it every frame.
 */
export interface FirearmInHand {
  readonly id: string
  readonly side: ToolHand
  readonly hands: 1 | 2
  /** The gun as drawn, in its model's frame (the barrel along +x): the body hangs it on the wrist of its working hand. */
  readonly model: THREE_NS.Group
  /** Where the working hand and the support hand close, in the model's frame. */
  readonly working: HandAnchor
  readonly workingNow: HandAnchor
  readonly support: HandAnchor | null
  readonly hafts: { readonly working: MeleeHaft; readonly support: MeleeHaft | null }
  /** Where the last `place` put the model, in the shoulders' frames' space: the gun stands there (on the body), and both hands reach for its grips. */
  readonly placed: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  /** The muzzle, a point of the model's frame (the front end of the barrel). */
  readonly muzzle: { readonly x: number; readonly y: number; readonly z: number }
  /** The turn about the vertical the gun is placed with, radians (a long gun's bladed stance, 0 for a handgun): a body turns its yaw by minus this to put the bore on its aim. */
  readonly blade: number
  /** A gun has no blow: always undefined. */
  motionOf(name: string): undefined
  /** Places the gun from the shoulders' frames (`body`: the working shoulder's pocket, -z the aim) and returns what the hands are asked for, in the same space. */
  place(body: HoldFrame, other: HoldFrame | null, motion: object | null, share: number): HandTargets
  dispose(): void
}

/** The share of the arm's stretched reach a support hand is held within (a straight arm locks the elbow), and the least span between the two hands, metres. */
const REACH_SHARE = 0.96
const SUPPORT_MIN_SPAN = 0.16
/** Half the thickness of a pistol grip and of a handguard, metres, for the fists that close on them. */
const SUPPORT_HALF = 0.02
/**
 * The bladed stance of a long gun, radians: the shooter stands turned 20 to 45 degrees from the aim, the support shoulder ahead, so the support arm reaches the forend (a square
 * stance leaves a rifle's forend past a short arm). The gun is placed from the shoulders turned this much toward the support side; the body turns back by `blade` to aim.
 */
const BLADE_TURN = 0.4

/** An anchor of the model moved onto `part`, its offset in the model root's frame (the anchors of moving parts are on those parts). */
const anchorOn = (THREE: Three, model: WeaponModel, anchor: HandAnchor | null | undefined, part: THREE_NS.Object3D): HandAnchor | null => {
  if (!anchor) return null
  const offset = model.root.worldToLocal(anchor.part.localToWorld(anchor.offset.clone()))
  return { part, offset: new THREE.Vector3().copy(offset), quaternion: anchor.quaternion.clone() }
}

export function createFirearmInHand(options: FirearmInHandOptions): FirearmInHand {
  const { THREE, weapon } = options
  const side = options.side ?? 'R'
  const built = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
  if (!built) throw new Error(`createFirearmInHand: the SDK has no model of "${weapon}"`)
  built.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(built.root)
  const rear = box.min.x
  const lengthMetres = box.max.x - box.min.x
  const base = holdOfModel(THREE, built, 1)
  const model = new THREE.Group()
  model.name = `firearm-in-hand:${weapon}`
  model.add(built.root)

  // the placement runs on a stand-in of the model (`proxy`): the model itself hangs on the body's wrist
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  const proxy = new THREE.Group()
  hand.add(holder)
  holder.add(proxy)
  const onProxy: Hold = { ...base, right: anchorOn(THREE, built, base.right, proxy), rightRest: null, left: anchorOn(THREE, built, base.left, proxy), leftMagazine: null, slideLeft: null, place: null }
  const hold = side === 'L' ? handedHold(onProxy, 'L') : onProxy
  const working = (side === 'L' ? hold.left : hold.right) as HandAnchor
  if (!working) throw new Error(`createFirearmInHand: the model of "${weapon}" has no grip`)
  const support = (side === 'L' ? hold.right : hold.left) ?? null
  const gripFist = fistRound(HAND_HOLD.gripHalfWidth)
  const supportFist = fistRound(SUPPORT_HALF)
  const hafts = { working: { ...gripFist, half: HAND_HOLD.gripHalfWidth }, support: support ? { ...supportFist, half: SUPPORT_HALF } : null }
  const scratch = createTargetsScratch(THREE)
  const supportSide = side === 'L' ? 'R' : 'L'
  /**
   * The support hand out of its arm's reach (a forend ahead of a short arm): it slides back along the barrel toward the grip until the arm reaches it, no nearer the grip than
   * `SUPPORT_MIN_SPAN`, as a shooter's hand closes on the handguard where the arm gets to.
   */
  const slideIntoReach = (targets: HandTargets, other: HoldFrame | null): void => {
    const held = targets[supportSide]
    const grip = targets[side]
    if (!held || !grip || !other) return
    const joint = other.joint ?? other.position
    const reach = (other.reach ?? BODY_HOLD.reach) * REACH_SHARE
    const at = held.position
    const bx = at[0] - grip.position[0], by = at[1] - grip.position[1], bz = at[2] - grip.position[2]
    const span = Math.hypot(bx, by, bz)
    if (span < 1e-6) return
    const ux = bx / span, uy = by / span, uz = bz / span
    // p(s) = at - u s; |p(s) - joint| = reach: s² - 2 s (u·f) + |f|² - reach² = 0 with f = at - joint
    const fx = at[0] - joint[0], fy = at[1] - joint[1], fz = at[2] - joint[2]
    const c = fx * fx + fy * fy + fz * fz - reach * reach
    if (c <= 0) return
    const b = ux * fx + uy * fy + uz * fz
    const disc = b * b - c
    const slide = Math.min(Math.max(0, span - SUPPORT_MIN_SPAN), disc >= 0 ? b - Math.sqrt(disc) : b)
    if (slide <= 0) return
    at[0] -= ux * slide
    at[1] -= uy * slide
    at[2] -= uz * slide
  }
  const rootQuaternion = new THREE.Quaternion()
  const placed = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const blade = support ? (side === 'L' ? -1 : 1) * BLADE_TURN : 0
  const bladeTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), blade)
  const bladed = new THREE.Quaternion()
  const frame: { position: HoldFrame['position']; quaternion: HoldFrame['quaternion']; reach?: number } = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }

  return {
    id: weapon,
    side,
    hands: support ? 2 : 1,
    model,
    working,
    workingNow: working,
    support,
    hafts,
    placed,
    blade,
    muzzle: { x: box.max.x, y: (box.min.y + box.max.y) / 2, z: 0 },
    motionOf: () => undefined,
    place(body, other) {
      // the bladed stance: the gun is placed from the working shoulder turned toward the support side, so the support arm reaches the forend; the body stands turned the other way (`blade`)
      bladed.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3]).premultiply(bladeTurn)
      frame.position = body.position
      frame.quaternion = [bladed.x, bladed.y, bladed.z, bladed.w]
      placeOnBody(heldOnBody({ THREE, hand, holder, frame, rear, lengthMetres, parts: built.parts, hold, oneHand: false, mirror: side === 'L' }))
      hand.updateMatrixWorld(true)
      proxy.getWorldQuaternion(rootQuaternion)
      proxy.getWorldPosition(placed.offset)
      placed.quaternion.copy(rootQuaternion)
      const targets = targetsInto(hold, rootQuaternion, scratch)
      slideIntoReach(targets, other)
      // a long gun's forend past the span of the hands: the support hand slides back along it (the viewmodel's own rule)
      return limitSupportSpan(targets, side)
    },
    dispose() {
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
