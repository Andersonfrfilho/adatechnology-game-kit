/**
 * The pose sampler of the action matrix (spec 025 TA.0): drives an action through a headless room (`PoseHost`, the room's public inputs and its keys), steps it at a fixed
 * 1/60 s and reads the body that owns the pose after the room posed it, 24 samples per phase. No pose path of its own: the room poses the body as in the game, and each
 * package that owns an action hands in its driver (`ActionDriver`, CLAUDE.md §17). Engine-agnostic over the host; three.js comes from the body.
 */
import type { ActionDriver, ActionPhase, Gait, HandPose, JointSample, PoseHost, PoseSample, Quat, TimelineCase, Vec3 } from '@adatechnology/game-contracts'
import { HAND_PALM } from '@adatechnology/game-contracts'

import { HAND_GROUP_BASIS } from '../player/arm-reach'
import type { PlayerAvatar } from '../player/avatar'
import type { FirstPersonArms } from '../first-person/types'
import type { THREE_NS } from '../three'

/** The host the sampler drives: a headless room, its scene and camera three.js's. */
export type TimelineHost = PoseHost<THREE_NS.Scene, THREE_NS.PerspectiveCamera>

/** The body the room poses: the player's avatar (read in third person, and in first person as the hidden body) and the first-person arms (read in first person). */
export type TimelineBody = {
  readonly avatar: PlayerAvatar
  readonly arms: FirstPersonArms
  /** The thing in the hands, drawn in the world (a weapon, an item): its pose goes in each sample. Absent or null: none. */
  readonly held?: () => THREE_NS.Object3D | null
}

/** Samples taken from each phase, at `u = k / (SAMPLES_PER_PHASE - 1)`. */
export const SAMPLES_PER_PHASE = 24
/** The fixed step: the room's blends keep state from frame to frame, so a phase is never skipped through. */
const DT = 1 / 60
/**
 * Where each aim looks, from the eye: the aims of the arm and grip sweeps (game-weapons-three `arm-joints`, `melee-grip`: from [0, 1.7, 5] to [0, 1.6 | 9 | -6, -11]),
 * as the rise over the run ahead of the eye.
 */
export const AIM_LOOK: Readonly<Record<TimelineCase['aim'], { readonly rise: number; readonly run: number }>> = {
  level: { rise: -0.1, run: 16 },
  high: { rise: 7.3, run: 16 },
  low: { rise: -7.7, run: 16 },
}
/** The keys held down for each gait (`KeyboardEvent.code`; the test room's player: W walks, Shift runs, C crouches). */
const GAIT_KEYS: Readonly<Record<Gait, readonly string[]>> = { still: [], walking: ['KeyW'], running: ['ShiftLeft', 'KeyW'], crouched: ['KeyC'] }

type FirstPersonArm = {
  /** The joints and the hand in the camera's space, as the arms draw them. */
  readonly shoulder: THREE_NS.Vector3
  readonly elbow: THREE_NS.Vector3
  readonly wrist: THREE_NS.Vector3
  readonly hand: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  /** The palm (the hand's pose) and the hand's turn in the world. */
  readonly palm: THREE_NS.Vector3
  readonly turn: THREE_NS.Quaternion
}

/**
 * The first-person arm of `side` as drawn: the arms draw in the camera's space (`joints`, `handPose`), and the palm and the hand's turn go to the world through the camera's
 * matrix. The one reading of the first-person arm: the arm sweeps (game-weapons-three `tests/support/arm-joints.ts`) and the sampler both use it.
 */
export function firstPersonArmOf(arms: FirstPersonArms, camera: THREE_NS.Camera, side: 'R' | 'L'): FirstPersonArm {
  const joints = arms.joints(side)
  const pose = arms.handPose(side)
  const hand = { position: pose.position.clone(), quaternion: pose.quaternion.clone() }
  camera.updateMatrixWorld(true)
  const palm = hand.position.clone().applyMatrix4(camera.matrixWorld)
  const turn = camera.getWorldQuaternion(hand.quaternion.clone()).multiply(hand.quaternion)
  return { shoulder: joints.shoulder.clone(), elbow: joints.elbow.clone(), wrist: joints.wrist.clone(), hand, palm, turn }
}

const vec = (v: THREE_NS.Vector3): Vec3 => [v.x, v.y, v.z]
const quat = (q: THREE_NS.Quaternion): Quat => [q.x, q.y, q.z, q.w]
const handPose = (position: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion): HandPose => ({ position: vec(position), quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w] })

/** Reads the pose of the body the room left: built once per run (its scratch objects reused). */
function bodyReader(host: TimelineHost, body: TimelineBody): (camera: TimelineCase['camera']) => Pick<PoseSample, 'joints' | 'hands' | 'held'> {
  const THREE = body.avatar.three
  const rig = body.avatar.rig
  const node = (n: unknown): THREE_NS.Object3D => n as THREE_NS.Object3D
  // the side of a limb: the puppet's left is +x (game-characters-three `avatar.ts`, arms[0] at +x)
  const sideOf = (limb: THREE_NS.Object3D): 'L' | 'R' => (limb.position.x > 0 ? 'L' : 'R')
  const groupToPose = {
    R: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...HAND_GROUP_BASIS.R.x), new THREE.Vector3(...HAND_GROUP_BASIS.R.y), new THREE.Vector3(...HAND_GROUP_BASIS.R.z))),
    L: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...HAND_GROUP_BASIS.L.x), new THREE.Vector3(...HAND_GROUP_BASIS.L.y), new THREE.Vector3(...HAND_GROUP_BASIS.L.z))),
  }
  // the body's joints, parent first: the hips, the trunk, the neck and the head, each arm (shoulder, elbow, hand) and each leg (hip, knee)
  const chain: { name: string; object: THREE_NS.Object3D; parent: string | null }[] = [
    { name: 'body', object: node(rig.fig), parent: null },
    { name: 'trunk', object: node(rig.upper), parent: 'body' },
    ...(rig.neck ? [{ name: 'neck', object: node(rig.neck), parent: 'trunk' }] : []),
    { name: 'head', object: node(rig.headG), parent: rig.neck ? 'neck' : 'trunk' },
  ]
  const hands: Partial<Record<'R' | 'L', THREE_NS.Object3D>> = {}
  for (const arm of rig.arms) {
    const side = sideOf(node(arm.g))
    const hand = node(arm.el).getObjectByName(`hand_group_${side}`)
    chain.push({ name: `shoulder_${side}`, object: node(arm.g), parent: 'trunk' }, { name: `elbow_${side}`, object: node(arm.el), parent: `shoulder_${side}` })
    if (hand) {
      chain.push({ name: `hand_${side}`, object: hand, parent: `elbow_${side}` })
      hands[side] = hand
    }
  }
  for (const leg of rig.legs) {
    const side = sideOf(node(leg.g))
    chain.push({ name: `hip_${side}`, object: node(leg.g), parent: 'body' }, { name: `knee_${side}`, object: node(leg.kn), parent: `hip_${side}` })
  }
  const position = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const palm = new THREE.Vector3()

  const rigHand = (side: 'R' | 'L'): HandPose | null => {
    const group = hands[side]
    if (!group) return null
    group.getWorldQuaternion(turn).multiply(groupToPose[side])
    // the palm, where a hand target puts it: a palm's depth under the hand group (`arm-reach` `wristOf`)
    return handPose(group.localToWorld(palm.set(0, -HAND_PALM.fromWrist, 0)), turn)
  }
  return (camera) => {
    body.avatar.root.updateMatrixWorld(true)
    // the body as drawn, also in first person where it is hidden: a measure of its bones there reads what the room left on them
    const joints: JointSample[] = chain.map(({ name, object, parent }) => {
      object.matrixWorld.decompose(position, turn, scale)
      return { name, position: vec(position), quaternion: quat(turn), parent }
    })
    let sampleHands: PoseSample['hands'] = { R: rigHand('R'), L: rigHand('L') }
    if (camera === 'first') {
      // the arms of the view: joints `view_*` (positions only, the arms draw no bones' turn: the shoulder and the elbow carry the view's), the hands from them
      const view = host.camera.getWorldQuaternion(new THREE.Quaternion())
      const fromView = { R: firstPersonArmOf(body.arms, host.camera, 'R'), L: firstPersonArmOf(body.arms, host.camera, 'L') }
      for (const side of ['R', 'L'] as const) {
        const arm = fromView[side]
        const world = (v: THREE_NS.Vector3): Vec3 => vec(v.clone().applyMatrix4(host.camera.matrixWorld))
        joints.push(
          { name: `view_shoulder_${side}`, position: world(arm.shoulder), quaternion: quat(view), parent: null },
          { name: `view_elbow_${side}`, position: world(arm.elbow), quaternion: quat(view), parent: `view_shoulder_${side}` },
          { name: `view_wrist_${side}`, position: world(arm.wrist), quaternion: quat(arm.turn), parent: `view_elbow_${side}` },
        )
      }
      sampleHands = { R: handPose(fromView.R.palm, fromView.R.turn), L: handPose(fromView.L.palm, fromView.L.turn) }
    }
    const thing = body.held?.() ?? null
    let held: PoseSample['held'] = null
    if (thing) {
      thing.updateWorldMatrix(true, false)
      thing.matrixWorld.decompose(position, turn, scale)
      held = { position: vec(position), quaternion: quat(turn), scale: vec(scale) }
    }
    return { joints, hands: sampleHands, held }
  }
}

/** Points the eye at the case's aim from where it stands, straight ahead along the way the body faces. */
function aimAt(host: TimelineHost, aim: TimelineCase['aim']): void {
  const camera = host.camera
  camera.updateMatrixWorld(true)
  const eye = camera.position
  const ahead = camera.getWorldDirection(camera.position.clone())
  const flat = Math.hypot(ahead.x, ahead.z) || 1
  const { rise, run } = AIM_LOOK[aim]
  host.look([eye.x, eye.y, eye.z], [eye.x + (ahead.x / flat) * run, eye.y + rise, eye.z + (ahead.z / flat) * run])
}

/** Steps one phase to its end (`done`, or `maxSeconds`), recording the pose after every frame, and keeps `SAMPLES_PER_PHASE` of them by the nearest frame to each `u`. */
function samplePhase(host: TimelineHost, phase: ActionPhase, read: () => Omit<PoseSample, 'phase' | 'u' | 'k' | 'freeHands'>): PoseSample[] {
  phase.start(host)
  const frames: Omit<PoseSample, 'phase' | 'u' | 'k' | 'freeHands'>[] = []
  const most = Math.max(1, Math.round(phase.maxSeconds / DT))
  for (let frame = 0; frame < most; frame++) {
    host.update(DT)
    frames.push(read())
    if (phase.done(host)) break
  }
  const freeHands = phase.freeHands ?? []
  return Array.from({ length: SAMPLES_PER_PHASE }, (_, k) => {
    const u = k / (SAMPLES_PER_PHASE - 1)
    const frame = frames[Math.round(u * (frames.length - 1))]!
    return { phase: phase.label, u, k, ...frame, freeHands }
  })
}

/**
 * Runs `driver` in the case `c` on `host` and answers its pose timeline: `SAMPLES_PER_PHASE` samples per phase, in the order of the phases. The driver's `setup` puts the body in place,
 * then the case's camera is set, the eye aimed and the gait's keys held for every phase (let go at the end). Every number is world space; each sample has the body's joints (with
 * the arms of the view, `view_*`, in first person), the hands drawn in the case's camera, the room's hand targets, the camera and the thing held.
 */
export function sampleActionTimeline(host: TimelineHost, body: TimelineBody, driver: ActionDriver, c: TimelineCase): readonly PoseSample[] {
  driver.setup(host)
  host.setCameraMode(c.camera)
  aimAt(host, c.aim)
  const read = bodyReader(host, body)
  const camera = host.camera
  const snapshot = (): Omit<PoseSample, 'phase' | 'u' | 'k' | 'freeHands'> => {
    camera.updateMatrixWorld(true)
    const position = camera.getWorldPosition(camera.position.clone())
    const turn = camera.getWorldQuaternion(camera.quaternion.clone())
    const targets = host.handState().targets
    return { ...read(c.camera), targets: targets ? structuredClone(targets) : null, camera: { position: vec(position), quaternion: quat(turn), fov: camera.fov, near: camera.near } }
  }
  const keys = GAIT_KEYS[c.gait]
  for (const code of keys) host.key(code, true)
  try {
    return driver.phases.flatMap((phase) => samplePhase(host, phase, snapshot))
  } finally {
    for (const code of keys) host.key(code, false)
  }
}
