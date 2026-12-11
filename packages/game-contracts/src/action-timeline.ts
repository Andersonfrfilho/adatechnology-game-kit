import type { Quat, Vec3 } from './destruction'
import type { HandPose, HandTargets } from './hands'

/** The view an action is watched from (§5). */
export type PoseCamera = 'first' | 'third'
/** How the body moves while it acts. */
export type Gait = 'still' | 'walking' | 'running' | 'crouched'
/** Where the aim points. */
export type Aim = 'high' | 'level' | 'low'

/** One combination an action's timeline is sampled in: whose body, which action, from which camera, moving how, aiming where. */
export interface TimelineCase {
  readonly subject: string
  readonly action: string
  readonly camera: PoseCamera
  readonly gait: Gait
  readonly aim: Aim
}

/** One joint of the body as drawn, world space; `parent` is the name of the joint it hangs from (null at the root). */
export interface JointSample {
  readonly name: string
  readonly position: Vec3
  readonly quaternion: Quat
  readonly parent: string | null
}

/**
 * The pose of the body at one instant of a phase of an action: `u` is how far into the phase (0 to 1), `k` the index of the sample in it. Every number is
 * world space, read from the body that owns it after the room posed it.
 */
export interface PoseSample {
  readonly phase: string
  readonly u: number
  readonly k: number
  readonly joints: readonly JointSample[]
  readonly hands: { readonly R: HandPose | null; readonly L: HandPose | null }
  readonly targets: HandTargets | null
  readonly camera: { readonly position: Vec3; readonly quaternion: Quat; readonly fov: number; readonly near: number }
  readonly held: { readonly position: Vec3; readonly quaternion: Quat; readonly scale: Vec3 } | null
  /** The hands the phase leaves free (not on the held thing). */
  readonly freeHands: readonly ('R' | 'L')[]
}

/**
 * What a sampler drives the action through: the public inputs of a headless test room, restated here (as `RoomAvatarLike` restates the room's avatar)
 * so this package does not depend on the room. The keys are the host's own (`key`): a headless room presses them on its window, the room itself has no method for them. `TScene` and `TCamera` are the renderer's scene and camera, opaque to the contract.
 */
export interface PoseHost<TScene = unknown, TCamera = unknown> {
  update(dt: number): void
  look(position: Vec3, target: Vec3): void
  setCameraMode(mode: PoseCamera): void
  setAvatarState(state: { crouch?: boolean; down?: boolean; armed?: boolean | null }): void
  handState(): { stance: string; triggerFinger: number | null; targets: HandTargets | null }
  setTool(weaponId: string): void
  /** Pulls the trigger or works the tool in hand, held `hold` seconds; the answer is the room's status of the use. */
  use(hold?: number): string
  reload(): void
  spawn(itemId: string, position?: Vec3, rotationY?: number): { objectId: string; itemId: string }
  grab(): boolean
  /** Presses (`down`) or lets go of the key `code` (a `KeyboardEvent.code`: `KeyW`, `KeyF`, `ShiftLeft`), as the player's keyboard does. */
  key(code: string, down: boolean): void
  readonly scene: TScene
  readonly camera: TCamera
  readonly log: { entries(filter?: { type?: string; objectId?: string }): readonly { readonly type: string }[] }
}

/** One phase of an action (draw, aim, a stage of a reload, a swing): started once, stepped until `done` or `maxSeconds`. */
export interface ActionPhase {
  readonly label: string
  start(host: PoseHost): void
  done(host: PoseHost): boolean
  readonly maxSeconds: number
  readonly freeHands?: readonly ('R' | 'L')[]
}

/** An action as its owning package drives it: `setup` puts the body in place, then each phase runs in order. */
export interface ActionDriver {
  readonly id: string
  setup(host: PoseHost): void
  readonly phases: readonly ActionPhase[]
}
