import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D, mergeByMaterial } from '@adatechnology/game-shapes-three'

import { buildWeaponModelById } from '../models'
import type { WeaponModel } from '../models'
import { sightLineOf } from '../models/sight-line'
import { BODY_HOLD, limitSupportSpan, placeOnBody } from './body-hold'
import { HAND_HOLD, createTargetsScratch, fistRound, handedHold, holdOfModel, targetsInto } from './hand-hold'
import type { HandAnchor, Hold } from './hand-hold'
import type { MeleeHaft } from './melee-in-hand'
import { VIEW_HOLD, heldOnBody, placeInView, viewKindOf } from './view-hold'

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
  /**
   * Aimed from an eye (the first person: the body seen from its own eye): the gun is put on the line of `camera`'s eye down its sights (`placeInView`, the viewmodel's aim) and both hands
   * reach it there; `root` is the body's root, whose space `place` answers in. Null: the gun at the shoulder, aimed down the body's own line (the third person).
   */
  setView(view: { readonly camera: THREE_NS.Camera; readonly root: THREE_NS.Object3D } | null): void
  /** The gun's own motion in the hands, a step of `dt` s: `fired` rounds kick it back and up into the shoulder (the arms follow), `reloading` takes the support hand to the magazine with the gun turned and lowered. */
  update(dt: number, motion: { readonly fired: number; readonly reloading: boolean }): void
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
/**
 * The kick of a round into the shoulder: metres back and radians up per round, how much of it is left after a second, and the most it adds up to (a burst rides up, then holds). A 5.45 mm
 * rifle's free recoil is about 3.5 J; the shoulder takes it as a push of 2 to 4 cm and a muzzle rise of 2 to 4 degrees that the shooter brings back within 0.15 to 0.2 s.
 */
const KICK = { back: 0.025, up: 0.05, decay: 1e-6, most: 3 }
/** A magazine change: the gun turned about its length and lowered toward the chest, the support hand at the magazine well; how fast it eases in and out (per second). */
/**
 * How far down the sights the gun is brought in the first person (0 the hip, 1 the eye on the sights, `placeInView`): short of the eye, so the gun shows in the view under the line of the
 * eye, its bore on that line's direction (an optic at the eye fills the view with its tube; the room's viewmodel draws that through a lens of its own).
 */
const VIEW_AIM = 0.7
const RELOAD = { roll: 0.45, down: 0.12, pull: 0.12, pitch: -0.25, ease: 4 }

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
  // the first person: the gun on the eye's line, down its sights
  const kind = viewKindOf(built.parts, false)
  const sightLine = sightLineOf(THREE, built, VIEW_HOLD[kind].eye)
  const restBox = box.clone()
  const noOffset = new THREE.Vector3()
  const rootInverse = new THREE.Matrix4()
  let view: { readonly camera: THREE_NS.Camera; readonly root: THREE_NS.Object3D } | null = null
  // the kick (rounds' worth, decaying) and the magazine change (0..1, eased)
  let kick = 0
  let reload = 0
  const magazine = anchorOn(THREE, built, (side === 'L' ? handedHold(base, 'L') : base).leftMagazine, proxy)
  const reloadHold: Hold | null = magazine ? (side === 'L' ? { ...hold, right: magazine } : { ...hold, left: magazine }) : null
  const reloadScratch = createTargetsScratch(THREE)
  const turn = new THREE.Quaternion()
  const xAxis = new THREE.Vector3(1, 0, 0)
  const zAxis = new THREE.Vector3(0, 0, 1)
  /** The kick and the magazine change laid on the placed gun, in the hand's frame (-z the aim, x right, y up). */
  const moveInHand = (): void => {
    if (kick > 1e-4) {
      hand.translateZ(KICK.back * kick)
      hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, KICK.up * kick))
    }
    if (reload > 1e-4) {
      const k = reload * reload * (3 - 2 * reload)
      hand.translateY(-RELOAD.down * k)
      hand.translateZ(RELOAD.pull * k)
      hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, RELOAD.pitch * k))
      hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, (side === 'L' ? -1 : 1) * RELOAD.roll * k))
    }
    hand.updateMatrixWorld(true)
  }
  /** The support hand on its way to the magazine, by the change's share: its target moved toward the magazine's (in place). */
  const toMagazine = (targets: HandTargets): void => {
    if (!reloadHold || reload <= 1e-4) return
    const at = targetsInto(reloadHold, rootQuaternion, reloadScratch)[supportSide]
    const held = targets[supportSide]
    if (!at || !held) return
    const k = reload * reload * (3 - 2 * reload)
    for (let axis = 0; axis < 3; axis++) held.position[axis] = held.position[axis]! + (at.position[axis]! - held.position[axis]!) * k
    const dot = held.quaternion[0] * at.quaternion[0] + held.quaternion[1] * at.quaternion[1] + held.quaternion[2] * at.quaternion[2] + held.quaternion[3] * at.quaternion[3]
    const sign = dot < 0 ? -1 : 1
    let length = 0
    for (let axis = 0; axis < 4; axis++) {
      held.quaternion[axis] = held.quaternion[axis]! + (sign * at.quaternion[axis]! - held.quaternion[axis]!) * k
      length += held.quaternion[axis]! * held.quaternion[axis]!
    }
    length = Math.sqrt(length) || 1
    for (let axis = 0; axis < 4; axis++) held.quaternion[axis] = held.quaternion[axis]! / length
  }

  // no part of the gun moves on its own here (the kick and the magazine change move the whole gun): with every anchor read, it is drawn as a mesh per material, not one per part (an AK-12 has 155)
  const drawn = mergeByMaterial(THREE, built.root, model)
  model.remove(built.root)
  for (const mesh of drawn) {
    mesh.castShadow = true
    model.add(mesh)
  }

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
    setView(next) {
      view = next
    },
    update(dt, motion) {
      kick = Math.min(KICK.most, kick * Math.pow(KICK.decay, dt) + motion.fired)
      reload = Math.max(0, Math.min(1, reload + (motion.reloading ? 1 : -1) * RELOAD.ease * dt))
    },
    place(body, other) {
      if (view) {
        // aimed from the eye: the viewmodel's aim down the sights, then taken into the body's root space (where the hands are asked for)
        placeInView({ THREE, hand, holder, camera: view.camera, right: working, box: restBox, kind, aim: VIEW_AIM, offset: noOffset, sightLine, ...(side === 'L' ? { mirror: true } : {}) })
        view.root.updateMatrixWorld(true)
        rootInverse.copy(view.root.matrixWorld).invert()
        hand.matrix.premultiply(rootInverse).decompose(hand.position, hand.quaternion, hand.scale)
        hand.updateMatrixWorld(true)
        moveInHand()
        proxy.getWorldQuaternion(rootQuaternion)
        proxy.getWorldPosition(placed.offset)
        placed.quaternion.copy(rootQuaternion)
        const aimed = targetsInto(hold, rootQuaternion, scratch)
        slideIntoReach(aimed, other)
        toMagazine(aimed)
        return aimed
      }
      // the bladed stance: the gun is placed from the working shoulder turned toward the support side, so the support arm reaches the forend; the body stands turned the other way (`blade`)
      bladed.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3]).premultiply(bladeTurn)
      frame.position = body.position
      frame.quaternion = [bladed.x, bladed.y, bladed.z, bladed.w]
      placeOnBody(heldOnBody({ THREE, hand, holder, frame, rear, lengthMetres, parts: built.parts, hold, oneHand: false, mirror: side === 'L' }))
      hand.updateMatrixWorld(true)
      moveInHand()
      proxy.getWorldQuaternion(rootQuaternion)
      proxy.getWorldPosition(placed.offset)
      placed.quaternion.copy(rootQuaternion)
      const targets = targetsInto(hold, rootQuaternion, scratch)
      slideIntoReach(targets, other)
      toMagazine(targets)
      // a long gun's forend past the span of the hands: the support hand slides back along it (the viewmodel's own rule)
      return limitSupportSpan(targets, side)
    },
    dispose() {
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
