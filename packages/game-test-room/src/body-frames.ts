/**
 * Where the room's body measures from: the pocket of a shoulder a stock rests in, turned to the aim (`ModuleHost.holdFrame`), a shoulder joint in the world, the eye a use
 * is measured from (the camera in first person, the body's own eyes in third: the camera is out on the boom there, and a hand sent by it goes to the sky), and the point the
 * crosshair is on (`ModuleHost.aimTarget`), where the bore of the tool in the hands is turned.
 */
import type * as THREE_NS from 'three'
import type { HoldFrame, ReachTrial, ToolHand, Vec3 } from '@adatechnology/game-contracts'

import type { RoomAvatar } from './avatar'

/** How far inside the shoulder joint, toward the middle of the chest, the pocket a stock rests in sits (m). */
const SHOULDER_POCKET_IN = 0.1
/** How far along the crosshair's ray its point is looked for (m): past it the bore of a gun held a few centimetres off the eye's line is parallel to it within a hundredth of a degree. */
const AIM_REACH = 200

export type BodyFramesDeps = {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.Object3D
  readonly avatar: () => Pick<RoomAvatar, 'shoulder' | 'drawnShoulder' | 'chest' | 'armShell' | 'clearance' | 'armLength' | 'eye' | 'reachEnvelope' | 'whileUpdated'> | null
  /** The first-person arms' shell of a side while they are drawn (`RoomFirstPersonArms.shell`), null in the third person. */
  readonly firstShell?: (side: ToolHand) => { readonly near: number; readonly far: number } | null
  /** The view's turn: yaw and pitch, radians. */
  readonly view: () => { readonly yaw: number; readonly pitch: number }
  /** The third-person view is on with a body in it. */
  readonly thirdActive: () => boolean
  /** The shoulder view's ray (unit direction): the crosshair's in third person (in first person it is the camera's own). */
  readonly thirdRay: () => { readonly position: Vec3; readonly direction: Vec3 }
  /** The first surface of the world along a ray, not counting what the player carries. */
  readonly ray: (origin: Vec3, direction: Vec3, max: number) => { readonly distance: number } | null
  /** The simulation's clock: the world the crosshair meets moves only when it runs. */
  readonly now: () => number
}

/** A blow is reached with the room's view, which gives way to the blow (no view bend: `HandTargets.strike`). */
const STRIKE_QUERY = { view: true, strike: true } as const

export function createBodyFrames({ THREE, camera, avatar, view, thirdActive, thirdRay, ray, now, firstShell }: BodyFramesDeps) {
  const pocketAt = new THREE.Vector3()
  // the crosshair's point is asked by each tool in the hands every frame: one ray per frame and per look
  const eyeAt = new THREE.Vector3()
  const eyeAhead = new THREE.Vector3()
  const eyeTurn = new THREE.Quaternion()
  const aimed = { at: Number.NaN, origin: new THREE.Vector3(), direction: new THREE.Vector3(), target: [0, 0, 0] as [number, number, number] }
  const aimTurn = new THREE.Quaternion()
  const aimEuler = new THREE.Euler(0, 0, 0, 'YXZ')
  const bodyEyes = new THREE.Object3D()
  const shoulderR = new THREE.Vector3()
  const shoulderL = new THREE.Vector3()
  // the shoulders of a tried pose (`triedBody`)
  const triedShoulders = { R: new THREE.Vector3(), L: new THREE.Vector3() }
  const triedBody = { shoulder: (side: 'R' | 'L'): THREE_NS.Vector3 => triedShoulders[side] }
  const chestTurn = new THREE.Quaternion()
  const frameOf = (body: ReturnType<BodyFramesDeps['avatar']>, hand: ToolHand): HoldFrame | null => {
    const shoulder = body?.shoulder?.(hand)
    if (!shoulder) return null
    const { yaw, pitch } = view()
    shoulder.getWorldPosition(pocketAt)
    const joint: [number, number, number] = [pocketAt.x, pocketAt.y, pocketAt.z]
    // the view's right at this yaw is (cos, 0, -sin): the pocket is that much inside the joint (toward the right of the view for the left shoulder)
    const inward = hand === 'L' ? -SHOULDER_POCKET_IN : SHOULDER_POCKET_IN
    pocketAt.x -= Math.cos(yaw) * inward
    pocketAt.z += Math.sin(yaw) * inward
    aimTurn.setFromEuler(aimEuler.set(pitch, yaw, 0, 'YXZ'))
    const position: [number, number, number] = [pocketAt.x, pocketAt.y, pocketAt.z]
    const quaternion: [number, number, number, number] = [aimTurn.x, aimTurn.y, aimTurn.z, aimTurn.w]
    const strike = body?.reachEnvelope?.(hand, STRIKE_QUERY)
    const chestBone = body?.chest?.()
    const chest = chestBone ? { position: chestBone.getWorldPosition(pocketAt).toArray() as Vec3, quaternion: chestBone.getWorldQuaternion(chestTurn).toArray() as [number, number, number, number] } : null
    const bodyShell = body?.armShell?.(hand)
    const first = firstShell?.(hand)
    // through a blow the first person's arm hangs from the body's own shoulder, slid by its shoulder blade toward the hand (`RoomFirstPersonArms` is given the body): it reaches its
    // own length past that slide, not past the joint at rest
    const bones = bodyShell?.bones
    const slid = bodyShell && bones ? Math.max(0, bodyShell.far - bones.upper - bones.fore - bones.palm) : 0
    const shell = bodyShell ? { joint: [...bodyShell.joint] as Vec3, near: Math.max(bodyShell.near, first?.near ?? 0), far: Math.min(bodyShell.far, (first?.far ?? Infinity) + slid), ...(bodyShell.cock !== undefined ? { cock: bodyShell.cock } : {}), ...(bones ? { bones: { ...bones, right: [...bones.right] as Vec3 } } : {}) } : null
    const clearance = body?.clearance?.()
    const frame = { position, quaternion, joint, ...(body?.armLength ? { reach: body.armLength(hand) } : {}), ...(chest ? { chest } : {}), ...(shell ? { shell } : {}), ...(clearance ? { clearance } : {}) }
    return strike ? { ...frame, strike: { near: strike.near, far: strike.far, ...(strike.step !== undefined ? { step: strike.step } : {}) } } : frame
  }
  return {
    /**
     * The pocket of the body's shoulder, turned to the aim, in both views; null for no body or a body that names no shoulder. Read on the body as its `update` left it, also when
     * asked after the room's reach (a module's deferred job), so it is the frame a decision before the reach reads (`RoomAvatar.whileUpdated`).
     */
    holdFrame(hand: ToolHand = 'R'): HoldFrame | null {
      const body = avatar()
      return body?.whileUpdated ? body.whileUpdated(() => frameOf(body, hand)) : frameOf(body, hand)
    },
    /** Where the crosshair's ray meets the world (`ModuleHost.aimTarget`), or the point `AIM_REACH` along it. */
    aimTarget(): Vec3 {
      const third = thirdActive() ? thirdRay() : null
      if (third) {
        eyeAt.set(...third.position)
        eyeAhead.set(...third.direction)
      } else {
        camera.getWorldPosition(eyeAt)
        eyeAhead.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(eyeTurn))
      }
      const at = now()
      if (at === aimed.at && eyeAt.equals(aimed.origin) && eyeAhead.equals(aimed.direction)) return aimed.target
      aimed.at = at
      aimed.origin.copy(eyeAt)
      aimed.direction.copy(eyeAhead)
      const distance = ray([eyeAt.x, eyeAt.y, eyeAt.z], [eyeAhead.x, eyeAhead.y, eyeAhead.z], AIM_REACH)?.distance ?? AIM_REACH
      eyeAt.addScaledVector(eyeAhead, distance)
      aimed.target[0] = eyeAt.x
      aimed.target[1] = eyeAt.y
      aimed.target[2] = eyeAt.z
      return aimed.target
    },
    /** The body's shoulder joints in the world, for the first-person arms through a blow (`FirstPersonArmsState.body`): the same vector per side, written in place. */
    bodyShoulders: {
      shoulder: (side: 'R' | 'L'): THREE_NS.Vector3 => {
        const at = side === 'R' ? shoulderR : shoulderL
        const body = avatar()
        const joint = body?.drawnShoulder?.(side) ?? body?.shoulder?.(side)
        return joint ? joint.getWorldPosition(at) : at
      },
    },
    /**
     * The body's shoulders as a trial of it has them (`ReachTrial.shoulders`, a blow tried at its moment), for the first-person arms' trial of that moment: the same object, written
     * in place; null when the trial names no shoulders.
     */
    triedBody(trial: ReachTrial | null | undefined): { shoulder(side: 'R' | 'L'): THREE_NS.Vector3 } | null {
      const tried = trial?.shoulders
      if (!tried?.R || !tried.L) return null
      triedShoulders.R.fromArray(tried.R)
      triedShoulders.L.fromArray(tried.L)
      return triedBody
    },
    /** The shoulder joint of `side` in the world, or null with no body or one that names no shoulder. */
    shoulderAt: (side: 'R' | 'L') => avatar()?.shoulder?.(side).getWorldPosition(pocketAt).toArray() ?? null,
    /** Body eye position for carrying an item in view (same in first and third person so switching views keeps the same hand pose). */
    carryEye: (): readonly [number, number, number] | null => {
      const body = avatar()
      if (!thirdActive() || !body?.eye) return [camera.position.x, camera.position.y, camera.position.z]
      body.eye(bodyEyes.position)
      bodyEyes.updateMatrixWorld(true)
      return [bodyEyes.position.x, bodyEyes.position.y, bodyEyes.position.z]
    },
    /** What a use is measured from. */
    useEye(): THREE_NS.Object3D {
      const body = avatar()
      if (!thirdActive() || !body?.eye) return camera
      body.eye(bodyEyes.position)
      bodyEyes.updateMatrixWorld(true)
      return bodyEyes
    },
  }
}
