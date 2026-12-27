import { ATTACK_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { mirrorPoseClip } from '@adatechnology/game-characters'
import type { PoseClip } from '@adatechnology/game-characters'
import type { ArmShell, BlowPhases, BodyClearance, HandPose, HandTargets } from '@adatechnology/game-contracts'

import type { ReachEnvelope, ReachEnvelopeQuery, ReachView } from './arm-reach'
import type { Outfit } from './outfit'
import type { AvatarClimbPose, AvatarFixturePose, AvatarItemUsePose, AvatarSwimPose, AvatarViewOptions, PlayerAvatar, TrialPoses } from './avatar'
import type { BodySlotName } from './body-slots'
import type { AvatarViewMode } from './head-hiding'
import type { THREE_NS } from '../three'
import type { BodyFoamAmounts } from './body-foam'

/** What `@adatechnology/game-test-room` calls a `RoomAvatar`, restated here so this package does not depend on the room. */
export type RoomAvatarLike = {
  root: THREE_NS.Object3D
  update(dt: number, state: { speed: number; running: boolean; crouch: boolean; squat?: number; rise?: number; down: boolean; fallForward?: boolean; armed: boolean; pitch: number; pitchPaced?: boolean; push?: { readonly phase: 'grip' | 'push' | 'strain'; readonly progress: number } | null; door?: { readonly phase: 'reach' | 'swing' | 'push' | 'release' | 'rattle'; readonly progress: number; readonly height: number; readonly pull: boolean } | null; holding?: boolean; itemUse?: AvatarItemUsePose | null; seat?: { readonly pose: 'sit' | 'lie'; readonly surface: number; readonly progress?: number; readonly recline?: number } | null; fixture?: AvatarFixturePose | null; climb?: AvatarClimbPose | null; swim?: AvatarSwimPose | null; clipRate?: number; foam?: BodyFoamAmounts }): void
  hand(side: 'R' | 'L'): THREE_NS.Object3D
  shoulder(side: 'R' | 'L'): THREE_NS.Object3D
  /** The joint of a shoulder as the body is drawn now (`PlayerAvatar.drawnShoulder`). */
  drawnShoulder(side: 'R' | 'L'): THREE_NS.Object3D
  /** The chest the shoulders hang from (`PlayerAvatar.chest`). */
  chest(): THREE_NS.Object3D
  /** That arm's shell in a blow (`PlayerAvatar.armShell`). */
  armShell(side: 'R' | 'L'): ArmShell
  /** The head and the trunk a blow's tool keeps out of (`PlayerAvatar.clearance`); absent, a body that does not say. */
  clearance?(): BodyClearance
  armLength(side: 'R' | 'L'): number
  /** How near and how far from the shoulder joint that arm delivers the palm (`PlayerAvatar.reachEnvelope`). */
  reachEnvelope(side: 'R' | 'L', query?: ReachEnvelopeQuery): ReachEnvelope
  /** A place on the body that takes a weapon put away (`PlayerAvatar.slot`): the room answers `ModuleHost.bodySlot` from it. */
  slot(name: BodySlotName): THREE_NS.Object3D
  /** What the body wears (`PlayerAvatar.outfit`). */
  readonly outfit: Outfit
  /** Where the body's eyes are after its pose (`RoomAvatar.eye`): the room draws the body in both views and puts the first-person camera there. */
  eye(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** The eye drawn back to no more than `ahead` metres in front of the body's middle, the neck straightening first (`PlayerAvatar.eyeWithin`, `RoomAvatar.eyeWithin`). */
  eyeWithin(ahead: number, out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** Hides the head and neck from `camera` in first person, and the arms with `arms` (`RoomAvatar.setView`). */
  setView(mode: AvatarViewMode, camera: THREE_NS.Object3D | null, options?: AvatarViewOptions): void
  /** Brings the body's hands to the tool in them, in both views; `view` keeps them in the first-person view (`RoomAvatar.reach`). */
  reach(targets: HandTargets | null, view?: ReachView | null): void
  /** Where a hand ended after `reach` (`RoomAvatar.reached`): the tool held rigid in it goes there. */
  reached(side: 'R' | 'L'): HandPose | null
  /** The body as drawn has come to its pose (`PlayerAvatar.posed`). */
  posed(): boolean
  /** Where `reach` would bring each hand now, the arms put back after (`RoomAvatar.trialReach`). */
  trialReach(targets: HandTargets, view?: ReachView | null): TrialPoses | null
  /** `read` on the body as its `update` left it, also after a reach (`PlayerAvatar.whileUpdated`, `RoomAvatar.whileUpdated`). */
  whileUpdated<T>(read: () => T): T
  /** Closes the fingers of a hand on the thing seated in it (`RoomAvatar.grasp`). */
  grasp(side: 'R' | 'L', held: THREE_NS.Object3D | null): void
  /** Plays a strike on the body (the only source of it, in both views) and answers the seconds to its impact (`RoomAvatar.strike`). */
  strike(clipId: string, options?: { leg?: 'left' | 'right'; hand?: 'left' | 'right' }): number | null
  /** The body is playing the last `strike` still (`RoomAvatar.striking`). */
  striking(): boolean
  /** The strike, impact and recover seconds of a strike clip `strike` plays, from its own events (`RoomAvatar.strikePhases`); null for an unknown clip or one without them. */
  strikePhases(clipId: string): BlowPhases | null
  /** The foot the walk put down since the last call (`RoomAvatar.footfall`), or null. */
  footfall(): 'left' | 'right' | null
  /** The avatar it wraps. */
  readonly avatar: PlayerAvatar
  /** The body's sex (`RoomAvatar.sex`): the room tells the objects a body uses (a toilet). */
  readonly sex: 'male' | 'female'
}

export type ToRoomAvatarOptions = {
  /** The third-person strike clips `strike` finds by id (`defaultCharacterClips()` of game-kit-defaults, or the game's own). Default `ATTACK_CLIPS` of game-characters-people, which is deprecated: pass them. */
  strikeClips?: readonly PoseClip[]
  /** The looping clip the body holds between punches (a clip of `strikeClips`), so a combo goes guard, punch, guard instead of dropping the hands each time; `false` for none. Default `'fight_guard'`. */
  guardClip?: string | false
  /** Seconds the guard stays up after a punch ends. Default 1.2. */
  guardHold?: number
  /** Seconds a punch takes to blend in over the walk (or the guard it comes from). Default 0.05: the fist leaves at once. */
  punchBlend?: number
}

/** The impact second of a clip: the time of its first `impact` event. */
const impactOf = (clip: PoseClip): number | null => clip.events?.find((event) => event.type === 'impact')?.t ?? null
/** A punch is a clip whose impact is a `punch` (the hands close for it); after one the body keeps the guard. */
const isPunch = (clip: PoseClip): boolean => clip.events?.some((event) => event.type === 'impact' && event.data?.kind === 'punch') ?? false
/** Below this ground speed (m/s) the body does not walk, so its feet do not fall. */
const FOOTFALL_SPEED = 0.3
/** Radians the legs must be apart at the turn for it to be a step (not the sway of standing). */
const FOOTFALL_SPREAD = 0.08
/** Below this ground speed the body stands to keep the guard; walking gives the legs back to the gait. */
const GUARD_SPEED = 0.3

/**
 * Fits the player's body to the test room's `RoomAvatar` (`room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE)))`). It changes the sign of the pitch: the room
 * counts a look up as positive, the team game's `view.pitch` (what `AvatarUpdate.pitch` reads) counts a look down as positive. The same body is the first-person view (`eye`, `setView`), and `strike(clipId)` plays the strike on the body (the attack clips) and answers the seconds to its
 * impact, which are the same in both views. A kick with the left leg (`leg: 'left'`) or a punch with the left hand (`hand: 'left'`) plays the mirror of the clip written for the right.
 * After a punch the body holds the guard (`guardClip`) for `guardHold` seconds while it stands, so the next punch leaves from the guard.
 */
export const toRoomAvatar = (avatar: PlayerAvatar, options: ToRoomAvatarOptions = {}): RoomAvatarLike => {
  const strikes = new Map((options.strikeClips ?? ATTACK_CLIPS).map((clip) => [clip.id, clip]))
  const mirrored = new Map<string, PoseClip>()
  /** The clip for a kick with the left leg or a punch with the left hand: the mirror of the one that is written for the right. */
  const leftOf = (clip: PoseClip): PoseClip => {
    let found = mirrored.get(clip.id)
    if (!found) mirrored.set(clip.id, (found = mirrorPoseClip(clip, `${clip.id}_left`)))
    return found
  }
  const guard = options.guardClip === false ? undefined : strikes.get(options.guardClip ?? 'fight_guard')
  const guardHold = options.guardHold ?? 1.2
  const punchBlend = options.punchBlend ?? 0.05
  let strikeLeft = 0 // seconds of the punch still to play
  // Heel strikes, read off the legs the walk drew: the hip angles of the two legs (more negative is further forward) part and close; each time
  // their difference turns back, one leg is at its furthest forward and its heel is down. The left leg is `legL` (+x).
  let footDown: 'left' | 'right' | null = null
  let walking = false
  let lastSpread: number | null = null
  let lastSlope = 0
  const updateFeet = (state: Parameters<RoomAvatarLike['update']>[1]): void => {
    walking = state.speed >= FOOTFALL_SPEED && !state.down && !state.seat && !state.climb && !state.swim
    if (!walking) {
      lastSpread = null
      lastSlope = 0
    }
  }
  const readFeet = (): void => {
    if (!walking) return
    const { legL: left, legR: right } = avatar.rig
    const spread = (left.g as unknown as THREE_NS.Object3D).rotation.x - (right.g as unknown as THREE_NS.Object3D).rotation.x
    if (lastSpread !== null) {
      const slope = spread - lastSpread
      if (Math.abs(spread) > FOOTFALL_SPREAD) {
        if (lastSlope < 0 && slope >= 0) footDown = 'left'
        else if (lastSlope > 0 && slope <= 0) footDown = 'right'
      }
      if (slope !== 0) lastSlope = slope
    }
    lastSpread = spread
  }
  let guardLeft = 0 // seconds the guard stays up after it
  let guarding = false
  let struck: string | null = null // the clip of the last `strike`
  const stepGuard = (dt: number, state: Parameters<RoomAvatarLike['update']>[1]): void => {
    if (!guard) return
    const free = state.speed < GUARD_SPEED && !state.down && !state.armed && !state.holding && !state.push && !state.door && !state.itemUse && !state.running
    if (strikeLeft > 0) {
      strikeLeft -= dt
      if (strikeLeft <= 0 && guardLeft > 0 && free) {
        avatar.play(guard)
        guarding = true
      }
      return
    }
    guardLeft = Math.max(0, guardLeft - dt)
    if (guarding && (guardLeft <= 0 || !free || avatar.playing !== guard.id)) {
      if (avatar.playing === guard.id) avatar.stop()
      guarding = false
    }
  }
  return {
    root: avatar.root,
    avatar,
    sex: avatar.sex,
    eye: (out) => avatar.eye(out),
    eyeWithin: (ahead, out) => avatar.eyeWithin(ahead, out),
    setView: (mode, camera, options) => avatar.setView(mode, camera, options),
    update: (dt, state) => {
      stepGuard(dt * (state.clipRate ?? 1), state)
      updateFeet(state)
      avatar.update(dt, {
        speed: state.speed,
        running: state.running,
        crouch: state.crouch,
        ...(state.squat !== undefined ? { squat: state.squat } : {}),
        ...(state.rise !== undefined ? { rise: state.rise } : {}),
        down: state.down,
        armed: state.armed,
        pitch: -state.pitch,
        ...(state.pitchPaced ? { pitchPaced: true } : {}),
        ...(state.holding !== undefined ? { holding: state.holding } : {}),
        ...(state.itemUse !== undefined ? { itemUse: state.itemUse } : {}),
        ...(state.push !== undefined ? { push: state.push } : {}),
        ...(state.seat !== undefined ? { seat: state.seat } : {}),
        ...(state.fixture !== undefined ? { fixture: state.fixture } : {}),
        ...(state.climb !== undefined ? { climb: state.climb } : {}),
        ...(state.swim !== undefined ? { swim: state.swim } : {}),
        ...(state.door !== undefined ? { door: state.door } : {}),
        ...(state.fallForward !== undefined ? { fallForward: state.fallForward } : {}),
        ...(state.clipRate !== undefined ? { clipRate: state.clipRate } : {}),
        ...(state.foam !== undefined ? { foam: state.foam } : {}),
      })
      readFeet()
    },
    footfall: () => {
      const foot = footDown
      footDown = null
      return foot
    },
    hand: (side) => avatar.hand(side),
    shoulder: (side) => avatar.shoulder(side),
    drawnShoulder: (side) => avatar.drawnShoulder(side),
    chest: () => avatar.chest(),
    armShell: (side) => avatar.armShell(side),
    clearance: () => avatar.clearance(),
    armLength: (side) => avatar.armLength(side),
    reachEnvelope: (side, query) => avatar.reachEnvelope(side, query),
    slot: (name) => avatar.slot(name),
    outfit: avatar.outfit,
    reach: (targets, view) => avatar.reach(targets, view),
    reached: (side) => avatar.reached(side),
    posed: () => avatar.posed(),
    // a blow tried before its clip plays (`HandStrike.clip`) is tried on the clip `strike` will play: a left hand's is the mirror
    trialReach: (targets, view) => {
      const clip = targets.strike?.clip ? strikes.get(targets.strike.clip) : undefined
      return avatar.trialReach(targets, view, clip ? ((targets.strike?.clipHand ?? targets.working) === 'L' ? leftOf(clip) : clip) : null)
    },
    grasp: (side, held) => avatar.grasp(side, held),
    whileUpdated: (read) => avatar.whileUpdated(read),
    strike: (clipId, strikeOptions) => {
      const clip = strikes.get(clipId)
      if (!clip) return null
      const left = strikeOptions?.leg === 'left' || strikeOptions?.hand === 'left'
      const punch = guard !== undefined && isPunch(clip)
      const played = left ? leftOf(clip) : clip
      avatar.play(played, punch ? { blend: punchBlend } : undefined)
      struck = played.id
      strikeLeft = punch ? clip.duration : 0
      guardLeft = punch ? guardHold : 0
      guarding = false
      return impactOf(clip)
    },
    striking: () => struck !== null && avatar.playing === struck,
    strikePhases: (clipId) => {
      const clip = strikes.get(clipId)
      const phases = clip ? phasesOfClip(clip) : null
      return clip && phases ? { ...phases, end: clip.duration } : null
    },
  }
}
