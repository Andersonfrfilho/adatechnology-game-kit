import type { BodyAnimation } from '../animation-catalogue'
import type { CompiledSequence, SequenceKey } from '../demo-sequences'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import type { BodyInteraction, HandSide } from './contract'
import type { ReachPoint } from './reach'
import type { BodyShell } from './shell'

// What a staged interaction is made of: read by the staging (`stage.ts`) and by what is made again from a worker's answer (`staged.ts`), so neither imports the other's types.

/** Where a participant stands: its own axis at (x, z) on the floor, turned `yaw` radians about the vertical (three.js `rotation.y`: yaw 0 looks to +z). */
export type Placement = { readonly x: number; readonly z: number; readonly yaw: number }

export type HandGeometry = {
  /** Reference positions of the palm centre, the knuckle and the normal point. */
  readonly palm: readonly [number, number, number]
  readonly knuckle: readonly [number, number, number]
  readonly normal: readonly [number, number, number]
  readonly thickness: number
}

/** One body of a staged interaction and what the staging and the check read from it. */
export type Participant = {
  readonly skeleton: Skeleton
  readonly shell: BodyShell
  readonly placement: Placement
  readonly hands: Readonly<Record<HandSide, HandGeometry>>
  /** The reach points of the solver: the three points of the right hand, of the left hand, then the elbow, the forearm's middle and the middle fingertip of each side, then the thumbs' bases and knuckles. */
  readonly points: readonly ReachPoint[]
  /** The skin's radius around each reach point (half the palm's thickness, the forearm's, a finger's), metres: what keeps out of a partner is the skin, not the centre line. */
  readonly radii: Float64Array
  /** The body as it stands at the start of the interaction (its gesture at 0 s): the line a strike is thrown along (`StrikeContact` `miss`). */
  readonly opening: PosedSkeleton
  /** How deep each point of the arms' skin lies in the body's own trunk in the reference pose (`armTrunkDepths`), metres: the soft tissue the resting arm presses into, what the same point of a posed arm may press. */
  readonly restTrunk: Float64Array
  /** The skin radius of each reach point that has a place on the shell's arm capsules (the ones the self check reads), 0 for the others (fingers, thumbs): what keeps the point out of the body's own trunk. */
  readonly selfRadii: Float64Array
  /** How deep each reach point's skin (`selfRadii`) lies in the body's own trunk in the reference pose, metres. */
  readonly restPoints: Float64Array
}

export type StagedInteraction = {
  readonly interaction: BodyInteraction
  readonly participants: readonly Participant[]
  /** Between the facing axes, metres. */
  readonly distance: number
  /** One animation per participant, in the participants' order: the role's gesture with the contacts solved and the gaze turned, sampled into keys. */
  readonly animations: readonly BodyAnimation[]
  readonly compiled: readonly CompiledSequence[]
  /** Each role's gesture keys, before the contacts were solved (what the bodies are placed by): `stagedKeysOf` carries them so `stagedInteractionOf` need not make them again. */
  readonly gestures: readonly (readonly SequenceKey[])[]
}
