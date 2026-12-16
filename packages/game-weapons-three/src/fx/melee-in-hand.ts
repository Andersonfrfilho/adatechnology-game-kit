import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { meleeGripOf } from '@adatechnology/game-weapons'
import type { WeaponDef } from '@adatechnology/game-weapons'

import { REACH_PASSES, TOOL_REACH, blowWeight } from '../box-fx'
import { handModelOf } from '../hand-model'
import type { ItemModels } from '../item-models'
import { buildWeaponModel } from '../weapon-item-model'
import { BODY_HOLD, reachScale } from './body-hold'
import { createTargetsScratch, fistRound, handedHold, haftHalf, holdOfProp, oneHandAtBase, oneHandHold, targetsInto } from './hand-hold'
import type { HandAnchor, Hold } from './hand-hold'
import { TOOL_MOTIONS, edgeLeadRoll, mirrorToolMotion, sampleToolMotionInto, sampleToolSpin } from './tool-motion'
import type { ToolMotion } from './tool-motion'

type Three = typeof THREE_NS

/** A round haft as a hand closes on it, in the frame of the hand (`HandPose`): `along` the fingers and `depth` out of the palm from the palm's middle, `half` the haft's radius, metres. */
export type MeleeHaft = { readonly along: number; readonly depth: number; readonly half: number }

export interface MeleeInHandOptions {
  readonly THREE: Three
  readonly def: WeaponDef
  /** The item models that draw the weapon (`itemModels` of game-items-three); the default ones when absent. */
  readonly items?: ItemModels
  /** The hand that works the weapon: 'L' is a left-handed player's (the mirror image of the right-handed hold, from the left shoulder). */
  readonly side: ToolHand
  /** In how many hands: a tool made for two may be swung in one, and one for one never in two (`MeleeGrip.hands`). */
  readonly hands: 1 | 2
}

/**
 * A melee weapon or a tool of the hand held on a body in third person, placed the way the game places it (`createBoxFx`, `placeOnBody`, `applyMotion`): the model of the SDK
 * (`buildWeaponModel`), the grips of `holdOfProp` (mirrored for a left hand, taken in one hand at the base of the haft), where the body holds it (`BODY_HOLD`), the motion of its blow
 * (`TOOL_MOTIONS`) by the share of the blow, the roll that has its edge lead (`edgeLeadRoll`), and the least pulls that keep both grips within reach of their shoulders.
 * It makes no object after it is made: `place` writes the model's pose and the hands' targets in place, so a body may call it every frame.
 */
export interface MeleeInHand {
  readonly id: string
  readonly side: ToolHand
  readonly hands: 1 | 2
  /** The weapon as drawn, in its own frame: the body hangs it on the wrist of its working hand (`working` is the hand's pose in this frame). */
  readonly model: THREE_NS.Group
  /** Where the working hand and the support hand close, in the model's own frame (`HandAnchor` of `holdOfProp`): `quaternion` is the hand's (`HandPose` frame) there. */
  readonly working: HandAnchor
  /** The working hand's grip as `place` left it: `working`, turned back about the handle while a tool on a side handle spins (the fist does not follow the spin). */
  readonly workingNow: HandAnchor
  readonly support: HandAnchor | null
  readonly hafts: { readonly working: MeleeHaft; readonly support: MeleeHaft | null }
  /** The motions this weapon makes by name, written for the right hand (`TOOL_MOTIONS`); `place` takes the one it is to play already mirrored for the left. */
  readonly motions: ReadonlyMap<string, ToolMotion>
  /** The motion of the blow `name` for the hand that works the weapon (the mirror image for the left), or undefined. */
  motionOf(name: string): ToolMotion | undefined
  /**
   * Poses the model for the share `share` (0..1) of `motion` (null: the weapon at rest, the one-hand tool carried up) from the shoulders' frames (`body`: the working shoulder's pocket,
   * x to its right, y up, -z the way it looks, `reach` the arm's length; `other`: the other shoulder's, for the support hand) and returns what the hands are asked for, in the same space.
   * The targets and the model's pose are the same objects every call.
   */
  place(body: HoldFrame, other: HoldFrame | null, motion: ToolMotion | null, share: number): HandTargets
  /** The head of the weapon (the part that strikes) as a point of the model: the middle of its outer quarter along its length, in the model's frame. */
  readonly head: { readonly x: number; readonly y: number; readonly z: number }
  dispose(): void
}

const MIRRORED_NAME = new Set(['L'])

/** Where a tool points when held: the model's length (+x) goes down the aim (-z); a tool on a side handle holds in guard (`BoxFx`). */
const pointTurn = (THREE: Three): THREE_NS.Quaternion => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
const guardTurn = (THREE: Three): THREE_NS.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)))

/** The haft an anchor closes on: the hollow of its fist on the named mark nearest it along the length, as `holdOfProp` measured it. */
const haftOf = (THREE: Three, model: THREE_NS.Object3D, anchor: HandAnchor): MeleeHaft => {
  let near: THREE_NS.Object3D | undefined
  for (const name of ['handle', 'support', 'handleRest']) {
    const mark = model.getObjectByName(name)
    if (mark && (!near || Math.abs(mark.position.x - anchor.offset.x) < Math.abs(near.position.x - anchor.offset.x))) near = mark
  }
  const at = near?.position ?? anchor.offset
  const half = haftHalf(THREE, model, at, new THREE.Vector3(0, 1, 0))
  const hollow = fistRound(half)
  return { along: hollow.along, depth: hollow.depth, half: half ?? 0.016 }
}

export function createMeleeInHand(options: MeleeInHandOptions): MeleeInHand {
  const { THREE, def, side, hands } = options
  const leftHanded = side === 'L'
  const model = handModelOf(THREE, buildWeaponModel(THREE, def, options.items))
  const box = new THREE.Box3().setFromObject(model)
  const rear = box.min.x
  const length = box.max.x - box.min.x
  const sideHandled = model.getObjectByName('sideHandle') !== undefined
  const edged = model.getObjectByName('bladeEdge') !== undefined
  const base = holdOfProp(THREE, model, def.category, 1)
  // the placement runs on a stand-in of the model (`proxy`, the model's own frame): the model itself hangs on the body's wrist, so the grips are read off the stand-in
  const proxy = new THREE.Group()
  const onProxy = (anchor: HandAnchor | null | undefined): HandAnchor | null => (anchor ? { ...anchor, part: proxy } : null)
  const placed: Hold = {
    ...base,
    right: onProxy(base.right),
    rightRest: onProxy(base.rightRest),
    left: onProxy(base.left),
    slideLeft: base.slideLeft ? { ...base.slideLeft, part: proxy } : null,
  }
  // the hold the grips make: every hold is written for the right hand; a left-handed player takes its mirror image, a tool in one hand takes the working hand's grip alone
  const hold: Hold = hands === 1 ? (meleeGripOf(def.id)?.hands === 'two' ? oneHandAtBase(placed, side) : oneHandHold(placed, side)) : leftHanded ? handedHold(placed, 'L') : placed
  const working = (leftHanded ? hold.left : hold.right) as HandAnchor
  const support = hands === 2 ? ((leftHanded ? hold.right : hold.left) ?? null) : null
  const hafts = { working: haftOf(THREE, model, working), support: support ? haftOf(THREE, model, support) : null }
  const headAt = model.getObjectByName('head')?.position
  const headPoint = { x: rear + length * 0.875, y: headAt?.y ?? 0, z: headAt?.z ?? 0 }

  // the group the body places: the hand's frame (`hand`) with the model's stand-in in it turned to point down the aim
  const hand = new THREE.Group()
  const baseTurn = sideHandled ? guardTurn(THREE) : pointTurn(THREE)
  proxy.quaternion.copy(baseTurn)
  hand.add(proxy)
  const written = TOOL_MOTIONS.get(def.id) ?? new Map<string, ToolMotion>()
  const motions = written

  const scratch = createTargetsScratch(THREE)
  const at = { offset: [0, 0, 0] as [number, number, number], turn: [0, 0, 0] as [number, number, number] }
  const euler = new THREE.Euler()
  const q = new THREE.Quaternion()
  const q2 = new THREE.Quaternion()
  const turnFrame = new THREE.Quaternion()
  const frameQuaternion = new THREE.Quaternion()
  const rootQuaternion = new THREE.Quaternion()
  const gripBefore = new THREE.Vector3()
  const gripAfter = new THREE.Vector3()
  const v = new THREE.Vector3()
  const v2 = new THREE.Vector3()
  const wantGrip = new THREE.Vector3()
  const along = new THREE.Vector3(0, 0, 1)
  const xAxis = new THREE.Vector3(1, 0, 0)
  const shoulderA = new THREE.Vector3()
  const shoulderB = new THREE.Vector3()
  const segment = new THREE.Line3()
  const point = new THREE.Vector3()
  const haft = new THREE.Vector3()
  const toShoulder = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const handleAt = new THREE.Vector3()
  const handleAxis = new THREE.Vector3(1, 0, 0)
  const spinTurn = new THREE.Quaternion()
  const spunHold: Hold = { ...hold }
  const spunAnchor: HandAnchor = { part: working.part, offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  if (sideHandled) handleAt.copy(model.getObjectByName('handle')?.position ?? v.set(0, 0, 0))
  let spinning = false
  const rolls = new Map<ToolMotion, number>()
  const rollOf = (clip: ToolMotion, scale: number): number => {
    const known = rolls.get(clip)
    if (known !== undefined) return known
    let roll = 0
    if (edged) {
      const toHead = new THREE.Vector3(0, 0, -Math.max(0, rear + length * 0.875 - working.offset.x))
      if (clip.pivot === 'grip') roll = edgeLeadRoll(THREE, clip, toHead)
      else {
        const ready = BODY_HOLD.handleGrip
        roll = edgeLeadRoll(THREE, clip, toHead.add(new THREE.Vector3(leftHanded ? -ready[0] : ready[0], ready[1], ready[2]).multiplyScalar(scale)))
      }
    }
    rolls.set(clip, roll)
    return roll
  }
  const mirrored = new Map<string, ToolMotion>()

  const gripOf = (anchor: HandAnchor, out: THREE_NS.Vector3): THREE_NS.Vector3 => anchor.part.localToWorld(out.copy(anchor.offset))
  /** Turns the tool by `turn` (world) about the working grip: the grip stays where it is. */
  const turnAboutGrip = (turn: THREE_NS.Quaternion): void => {
    hand.updateMatrixWorld(true)
    gripOf(working, gripBefore)
    hand.quaternion.premultiply(turn)
    hand.updateMatrixWorld(true)
    hand.position.add(gripBefore.sub(gripOf(working, gripAfter)))
    hand.updateMatrixWorld(true)
  }
  const pull = (target: THREE_NS.Vector3, from: THREE_NS.Vector3, within: number): boolean => {
    const away = target.sub(from)
    const distance = away.length()
    if (distance <= within) return false
    hand.position.sub(away.multiplyScalar(1 - within / distance))
    hand.updateMatrixWorld(true)
    return true
  }
  /** The nearest point of the shaft the support hand slides on to `shoulder`, or its grip on a tool without one. */
  const supportPoint = (anchor: HandAnchor, shoulder: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    const shaft = hold.slideLeft
    if (!shaft) return gripOf(anchor, out)
    segment.set(shaft.part.localToWorld(point.copy(shaft.from)), shaft.part.localToWorld(v2.copy(shaft.to)))
    return segment.closestPointToPoint(shoulder, true, out)
  }
  const keepInReach = (body: HoldFrame, other: HoldFrame | null): void => {
    const reach = TOOL_REACH * reachScale(body)
    hand.updateMatrixWorld(true)
    // the reach is measured from the shoulder joint, the pocket the grips are placed from is over it (`HoldFrame.joint`)
    const from = body.joint ?? body.position
    shoulderA.set(from[0], from[1], from[2])
    if (!support || !other) {
      pull(gripOf(working, v), shoulderA, reach)
      return
    }
    const joint = other.joint ?? other.position
    shoulderB.set(joint[0], joint[1], joint[2])
    const supportReach = other.reach ?? BODY_HOLD.reach
    for (let pass = 0; pass < REACH_PASSES; pass++) {
      const movedWorking = pull(gripOf(working, v), shoulderA, reach)
      const movedSupport = pull(supportPoint(support, shoulderB, toShoulder), shoulderB, supportReach)
      if (!movedWorking && !movedSupport) return
    }
    pull(gripOf(working, v), shoulderA, reach)
    // the shaft still out of the support arm's reach: turn the tool about the working grip toward the support shoulder by the least angle that brings it in (law of cosines)
    gripOf(working, point)
    haft.copy(supportPoint(support, shoulderB, toShoulder)).sub(point)
    axis.copy(shoulderB).sub(point)
    const a = haft.length()
    const b = axis.length()
    if (a < 1e-6 || b < 1e-6) return
    const now = Math.acos(Math.max(-1, Math.min(1, along.copy(haft).normalize().dot(axis.normalize()))))
    const needed = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - supportReach * supportReach) / (2 * a * b))))
    if (now <= needed) return
    axis.crossVectors(haft, axis)
    if (axis.lengthSq() < 1e-12) return
    turnAboutGrip(q.setFromAxisAngle(axis.normalize(), now - needed))
  }

  const place = (body: HoldFrame, other: HoldFrame | null, motion: ToolMotion | null, share: number): HandTargets => {
    const ready = motion ? blowWeight(share) : 0
    const scale = reachScale(body)
    frameQuaternion.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3])
    // the tool lies down the aim in the pocket of the shoulder, its working grip at the body's ready hold for it (a tool in two hands before the chest, one in one hand low)
    hand.position.set(body.position[0], body.position[1], body.position[2])
    hand.quaternion.copy(frameQuaternion)
    proxy.position.set(0, 0, 0)
    proxy.quaternion.copy(baseTurn)
    hand.updateMatrixWorld(true)
    const grip = hands === 2 ? BODY_HOLD.handleGrip : BODY_HOLD.toolGrip
    wantGrip.set(leftHanded ? -grip[0] : grip[0], grip[1], grip[2]).multiplyScalar(scale).applyQuaternion(frameQuaternion).add(hand.position)
    hand.position.add(wantGrip.sub(gripOf(working, v)))
    hand.updateMatrixWorld(true)
    turnFrame.copy(frameQuaternion)
    // carried at rest, a tool in one hand is held up, its head raised about the grip; through its blow it comes down to the ready placement its clip was made for
    if (hands === 1 && ready < 1) {
      axis.copy(xAxis).applyQuaternion(frameQuaternion)
      turnAboutGrip(q.setFromAxisAngle(axis, BODY_HOLD.toolRestTilt * (1 - ready)))
    }
    if (motion) {
      sampleToolMotionInto(motion, share, at)
      if (motion.pivot === 'grip') gripOf(working, gripBefore)
      // the clip's turns are about the axes of the placement it was made for
      q.setFromEuler(euler.set(at.turn[0], at.turn[1], at.turn[2]))
      hand.quaternion.premultiply(q.premultiply(turnFrame).multiply(q2.copy(turnFrame).invert()))
      const roll = rollOf(motion, scale)
      if (roll) hand.quaternion.multiply(q.setFromAxisAngle(along, roll * ready))
      if (motion.pivot === 'grip') {
        hand.updateMatrixWorld(true)
        hand.position.add(gripBefore.sub(gripOf(working, gripAfter)))
      }
      hand.position.add(v.set(at.offset[0], at.offset[1], at.offset[2]).applyQuaternion(turnFrame))
      hand.updateMatrixWorld(true)
      keepInReach(body, other)
    } else keepInReach(body, other)
    // a tool on a side handle spins about that handle (the working fist stays where it was: `spunHold`)
    let spin = 0
    if (sideHandled && motion) spin = sampleToolSpin(motion, share)
    spinning = spin !== 0
    if (spin !== 0) {
      spinTurn.setFromAxisAngle(handleAxis, spin)
      proxy.position.add(v.copy(handleAt).applyQuaternion(proxy.quaternion)).sub(v2.copy(handleAt).applyQuaternion(spinTurn).applyQuaternion(proxy.quaternion))
      proxy.quaternion.multiply(spinTurn)
    }
    hand.updateMatrixWorld(true)
    proxy.getWorldQuaternion(rootQuaternion)
    if (spin === 0) return targetsInto(hold, rootQuaternion, scratch)
    // the fist does not follow the spin: its anchor turned back about the handle by the spin
    spinTurn.setFromAxisAngle(handleAxis, -spin)
    spunAnchor.part = working.part
    spunAnchor.offset.copy(working.offset).sub(handleAt).applyQuaternion(spinTurn).add(handleAt)
    spunAnchor.quaternion.copy(spinTurn).multiply(working.quaternion)
    if (leftHanded) spunHold.left = spunAnchor
    else spunHold.right = spunAnchor
    return targetsInto(spunHold, rootQuaternion, scratch)
  }

  return {
    id: def.id,
    side,
    hands,
    model,
    working,
    support,
    hafts,
    get workingNow() {
      return spinning ? spunAnchor : working
    },
    motions,
    motionOf(name) {
      const clip = motions.get(name)
      if (!clip || !MIRRORED_NAME.has(side)) return clip
      let flipped = mirrored.get(name)
      if (!flipped) {
        flipped = mirrorToolMotion(clip)
        mirrored.set(name, flipped)
      }
      return flipped
    },
    place,
    head: headPoint,
    dispose() {
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
