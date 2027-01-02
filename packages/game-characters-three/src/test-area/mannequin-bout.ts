import { skeleton as pure } from '@adatechnology/game-characters'
import { createFightVitals } from '@adatechnology/game-player'
import type { FightVitals } from '@adatechnology/game-player'

import type { Mannequin } from '../mannequin'
import { createFighterHop } from './mannequin-back-hop'
import type { FighterHop, RoomLets } from './mannequin-back-hop'
import { CHEST_HEIGHT, HEAD_SHARE } from './mannequin-blow-sounds'
import type { BlowSounds } from './mannequin-blow-sounds'
import { fallRiseClipIdsOf, handedFallOf } from './mannequin-fall-rise'
import { aimWeightOf, naturalSpeedOf } from '../avatar/mannequin-avatar'
import type { MannequinBody } from './mannequin-bodies'
import { createFighterClinch, overOf, readClinch } from './mannequin-clinch'
import type { ClinchBody, ClinchRead } from './mannequin-clinch'
import { GUARD_CLIP, createFight, legSlotsOf } from '../avatar/mannequin-fight'
import type { Fight } from '../avatar/mannequin-fight'
import { solidOf } from './mannequin-near'
import { castingOf, createStepClips, hurtWeightOf, layFlinch, lookWanted, newGaze, skillOf, stepGaze } from '../avatar/mannequin-npc'
import type { Casting, GazeState, StepClips, StepPlanId } from '../avatar/mannequin-npc'
import type { FloorPlace } from '../avatar/mannequin-play-logic'
import type { OffFrame } from '../runtime/off-frame'
import { giveGroundKeys } from '../runtime/player-mannequin'

/**
 * The bout of the play mode (owner, 2026-12-19: "monte uma simulação de dois npcs lutando sério até um cair desmaiado"): two bodies of the area walk to the middle and fight until one is knocked
 * out. The choices are the SDK's (`createBout` of game-characters), the health, stamina and stun game-player's (`createFightVitals`); this plays them on the two mannequins: each blow its clip
 * (the fighting layer, `createFight`) with the fist aimed at the other body (`createStrikeArm`), the guard held as the stamina lets it (a tired body's drops), the low guard and the slips, the
 * flinch and the fold of a blow taken, the steps and pivots by their clips, and the knockout by the ground clips of `fallOf` (cause `knockout`): it falls the way the blow threw it, lies, gets
 * up. The winner lets its guard down. No three.js here: the mannequins are given.
 */

/** A body the bout takes over: its grid entry, skeleton, mannequin, where it stands and its rest pose. */
export type BoutBody = { readonly body: MannequinBody; readonly skeleton: pure.Skeleton; readonly mannequin: Mannequin; readonly place: FloorPlace; readonly rest: Float64Array
  /** Lays over a standing pose what the body still carries from before the bout (its hips coming home from a fold). */
  readonly settle?: (pose: Float64Array, dt: number) => void
  /** The body's own hop back (`createFighterHop`): one cut short by the bout is handed over by it, and the other way round. Left out, the bout makes one. */
  readonly hop?: FighterHop }

export type MannequinBoutOptions = {
  readonly animationOf: (skeleton: pure.Skeleton, id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  readonly solve: OffFrame['solve']
  /** The bout is still wanted (the jobs it asked off the frame are dropped once not). */
  readonly wanted: () => boolean
  /** The seed of the bout's choices. */
  readonly seed?: number
  /** How body `id` is cast (its temperament, style and the side that leads in its guard): `castingOf` unless the host cast it (`MannequinPlay.cast`). */
  readonly casting?: (id: string) => Casting
  /** The sounds of the blows (`createBlowSounds`): the two swing and hit with them; left out, a silent bout. */
  readonly blows?: BlowSounds
  /** Free floor behind a fighter at `place`, metres (`freeBehindOf`); left out, open floor. */
  readonly room?: (place: FloorPlace) => number
  /** The bodies about the two and the ways the room allows, for a clinch that moves; left out, open floor. */
  readonly around?: { readonly bodies: () => readonly FloorPlace[]; readonly lets: RoomLets }
  /** Whether they grab each other when they are too close (default true). */
  readonly clinch?: boolean | undefined
  /** Whether a body has both its hands to hold with (its wounds); left out, it has. */
  readonly hands?: ((id: string) => boolean) | undefined
}

/** One fighter as the bench and the tests read it. */
export type BoutFighterView = {
  readonly id: string
  readonly phase: pure.BoutPhase
  readonly health: number
  readonly stamina: number
  readonly stun: number
  readonly maxHealth: number
  readonly maxStamina: number
  readonly place: FloorPlace
  readonly guard: number
  /** Hopping back out of a clinch. */
  readonly hopping: boolean
  /** Holding the other in a clinch, or held by it. */
  readonly clinching: 'holder' | 'held' | null
  /** Where that clinch is, and how it ends. */
  readonly clinch: ClinchRead | null
  readonly move: string | null
  readonly down: 'fall' | 'lie' | 'rise' | null
  readonly downClip: string | null
  readonly count: { readonly thrown: number; readonly landed: number; readonly blocked: number; readonly slipped: number; readonly missed: number }
}

export type BoutView = {
  /** `preparing` while the clips are solved off the frame, `fighting`, `over`. */
  readonly stage: 'preparing' | 'fighting' | 'over'
  readonly clock: number
  readonly fighters: readonly [BoutFighterView, BoutFighterView]
  readonly loser: number | null
  readonly knockoutAt: number | null
  readonly winner: number | null
  /** The last blows (newest last), for the screen: who, which, what came of it. */
  readonly log: readonly string[]
}

export type MannequinBout = {
  /** Takes the two bodies and starts the bout at `centre` (their clips are asked first: `stage` `preparing`). */
  start(bodies: readonly [BoutBody, BoutBody], centre: { readonly x: number; readonly z: number }): void
  /** Advances and draws the bout. */
  step(dt: number): void
  /** Lets the bodies go: answers where each one stands now. */
  stop(): readonly [FloorPlace, FloorPlace] | null
  readonly active: boolean
  readonly view: BoutView | null
}

const DEG = Math.PI / 180
const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2
/** The longest the bout waits for its clips before it starts anyway (seconds). */
const PREPARE_AT_MOST = 12
/** Step-clip samples solved a frame (as the area's bodies do). */
const SAMPLES_A_FRAME = 3
/** The guard's weight follows its wanted level with this time (seconds to most of the way). */
const GUARD_FOLLOW = 0.15
/** A fighter's guard: full while it has breath; a spent body's drops to this share of it ("sem fôlego, a guarda baixa"). */
const GUARD_SPENT = 0.45
/** The steps of the bout (`BOUT_RULES`): asked ahead, so they are there when the fighters take them. */
const STEP_IDS = (lead: 'L' | 'R'): StepPlanId[] => [
  'step:10',
  'step:20',
  'step:30',
  'step:-25',
  'aside:25',
  'aside:-25',
  ...pure.BOUT_RULES.pivots.flatMap((angle) => [`pivot:${angle}:${lead}` as const, `pivot:${-angle}:${lead}` as const]),
]
const LOG_KEPT = 6
/** The seconds a blow taken still has the fighter reacting to it. */
const HURT_SHOWN = 0.7

type Down = { phase: 'fall' | 'lie' | 'rise'; t: number; readonly plan: pure.FallPlan; readonly from: Float64Array; readonly down: pure.ground.GroundAnimation; readonly up: pure.ground.GroundAnimation; readonly downCompiled: pure.CompiledSequence; readonly upCompiled: pure.CompiledSequence; readonly motion: pure.FallMotion; readonly rise: pure.RiseMotion }

type Corner = {
  readonly who: BoutBody
  readonly lead: 'L' | 'R'
  readonly vitals: FightVitals
  readonly fight: Fight
  readonly clips: StepClips
  readonly legs: Uint8Array
  readonly shown: Float64Array
  readonly posed: pure.PosedSkeleton
  readonly scratch: Float64Array
  readonly gaze: GazeState
  readonly range: pure.GazeRange
  readonly bodyBlow: pure.BodyBlowLayer
  readonly kickLayer: pure.KickReactionLayer
  readonly arms: pure.FightArms
  readonly clearance: pure.ArmClearance
  /** This body as the other's arms keep out of it (a list of one); the first corner's arms give way to the second's, so the two never push each other back and forth. */
  readonly solid: readonly [pure.ClearanceBody]
  readonly shell: pure.interaction.BodyShell
  guardPose: Float64Array | null
  lowPose: Float64Array | null
  walk: { readonly compiled: pure.CompiledSequence; readonly speed: number } | null
  walkTime: number
  guard: number
  low: number
  readonly hop: FighterHop
  /** The blow playing: its move, side, the fighting layer's count at its start, and where the fist goes (world, kept from the commit). */
  attack: { readonly move: pure.BoutMove; readonly hand: 'L' | 'R'; readonly started: number; readonly aim: Float64Array; frozen: boolean } | null
  /** A blow taken: the place it landed and seconds since. */
  hurt: { readonly zone: pure.BoutZone; readonly kick: pure.KickPlace | null; readonly body: pure.BodyBlowPlace | null; t: number } | null
  down: Down | null
  /** The step playing as the bout's (its id and the clip once it is there). */
  breath: number
}

/** A point of a body's frame carried to the world, into `out`; and back. */
const toWorld = (place: FloorPlace, p: ArrayLike<number>, out: Float64Array): void => {
  const c = Math.cos(place.yaw)
  const s = Math.sin(place.yaw)
  out[0] = place.x + p[0]! * c + p[2]! * s
  out[1] = p[1]!
  out[2] = place.z - p[0]! * s + p[2]! * c
}
const toFrame = (place: FloorPlace, p: ArrayLike<number>, out: Float64Array): void => {
  const c = Math.cos(place.yaw)
  const s = Math.sin(place.yaw)
  const dx = p[0]! - place.x
  const dz = p[2]! - place.z
  out[0] = dx * c - dz * s
  out[1] = p[1]!
  out[2] = dx * s + dz * c
}
const yawDelta = (from: number, to: number): number => {
  let d = (to - from) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return d
}
/** Which side of a body turned to `targetYaw` (+1 its left, -1 its right) faces the fist of `hand` of a body turned to `yaw` (as the play mode reads it). */
const facingSideOf = (yaw: number, hand: 'L' | 'R', targetYaw: number): number => {
  const outward = hand === 'R' ? -1 : 1
  const wx = outward * Math.cos(yaw)
  const wz = -outward * Math.sin(yaw)
  return Math.sign(wx * Math.cos(targetYaw) - wz * Math.sin(targetYaw)) || 1
}

export const createMannequinBout = (options: MannequinBoutOptions): MannequinBout => {
  let corners: [Corner, Corner] | null = null
  let bout: pure.Bout | null = null
  let stage: BoutView['stage'] = 'preparing'
  let preparing = 0
  let clock = 0
  /** The knockouts so far: each fall's seed is salted with who fell and this count (`pure.fallSeedOf`), so two knockouts of a body differ and every run is alike. */
  let falls = 0
  let centre = { x: 0, z: 0 }
  const log: string[] = []
  const clinch = createFighterClinch()
  const AIM = new Float64Array(6)
  const SHOULDER = new Float64Array(3)
  const LOCAL = new Float64Array(3)
  const POINT = new Float64Array(3)

  const asked = new Set<string>()
  /** Asks the ground clip or the kick clip `id` of `skeleton` off the frame, once. */
  const askGround = (skeleton: pure.Skeleton, clip: string): void => {
    const key = `${skeleton.measures.stature}:${skeleton.measures.sex}:${skeleton.measures.age}:g:${clip}`
    if (pure.ground.groundKeysReady(skeleton, clip) || asked.has(key)) return
    asked.add(key)
    options.solve(
      pure.groundKeysKind,
      { measures: skeleton.measures, clip },
      () => ({ clip, keys: (options.animationOf(skeleton, clip) as pure.ground.GroundAnimation).keys }),
      options.wanted,
      (out) => giveGroundKeys(skeleton, out),
      () => asked.delete(key),
    )
  }
  const askKick = (skeleton: pure.Skeleton, clip: string): void => {
    const key = `${skeleton.measures.stature}:${skeleton.measures.sex}:${skeleton.measures.age}:k:${clip}`
    if (pure.kickKeysReady(skeleton, clip) || asked.has(key)) return
    asked.add(key)
    options.solve(
      pure.kickKeysKind,
      { measures: skeleton.measures, clip },
      () => ({ clip, keys: pure.solveKickKeys(skeleton, clip) }),
      options.wanted,
      (out) => pure.seedKickKeys(skeleton, out.clip, out.keys),
      () => asked.delete(key),
    )
  }
  const kickClipsOf = (lead: 'L' | 'R'): string[] => pure.BOUT_MOVES.filter((move) => move.kind === 'kick').map((move) => pure.boutClipOf(move, lead))
  const readyOf = (corner: Corner): boolean => {
    const skeleton = corner.who.skeleton
    return pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(corner.lead)) && kickClipsOf(corner.lead).every((clip) => pure.kickKeysReady(skeleton, clip)) && corner.clips.waiting === 0
  }

  const cornerOf = (who: BoutBody, i: number): Corner => {
    const casting = (options.casting ?? castingOf)(who.body.id)
    const lead = casting.lead ?? 'L'
    const skeleton = who.skeleton
    const posed = pure.createPosedSkeleton(skeleton)
    const corner: Corner = {
      who,
      lead,
      vitals: createFightVitals(),
      fight: createFight({ skeleton, animationOf: (id) => options.animationOf(skeleton, id), lead: () => lead }),
      clips: createStepClips(skeleton),
      legs: legSlotsOf(skeleton),
      shown: pure.createPose(skeleton),
      posed,
      scratch: pure.createPose(skeleton),
      gaze: newGaze(),
      range: pure.gazeRangeOf(skeleton),
      bodyBlow: pure.createBodyBlowLayer(skeleton),
      kickLayer: pure.createKickReactionLayer(skeleton),
      arms: pure.createFightArms(skeleton),
      clearance: pure.createArmClearance(skeleton),
      solid: [{ skeleton, posed, x: 0, y: 0, z: 0, yaw: 0, arms: false }],
      shell: pure.interaction.bodyShellOf(skeleton),
      guardPose: null,
      lowPose: null,
      walk: null,
      walkTime: 0,
      guard: 0,
      low: 0,
      hop: who.hop ?? createFighterHop(skeleton, legSlotsOf(skeleton)),
      attack: null,
      hurt: null,
      down: null,
      breath: i * 1.3,
    }
    for (const id of STEP_IDS(lead)) corner.clips.want(id)
    // the knockout's clips, its one-leg rises with the leg of the corner's strong side ahead (`mannequin-fall-rise.ts`)
    for (const clip of fallRiseClipIdsOf(['knockout'], pure.handednessOfLead(lead))) askGround(skeleton, clip)
    for (const clip of kickClipsOf(lead)) askKick(skeleton, clip)
    return corner
  }
  const guardPoseOf = (corner: Corner): Float64Array | null => {
    if (corner.guardPose) return corner.guardPose
    const animation = options.animationOf(corner.who.skeleton, GUARD_CLIP)
    if (!animation || pure.ground.isGroundAnimation(animation)) return null
    corner.guardPose = pure.createPose(corner.who.skeleton)
    pure.samplePose(pure.compileSequence(corner.who.skeleton, pure.fightGuardOf(animation, corner.lead)), 0, corner.guardPose)
    return corner.guardPose
  }
  const lowPoseOf = (corner: Corner): Float64Array | null => {
    if (corner.lowPose) return corner.lowPose
    const guard = guardPoseOf(corner)
    if (!guard) return null
    corner.lowPose = pure.createPose(corner.who.skeleton)
    pure.lowGuardPoseOf(corner.who.skeleton, corner.shell, guard, corner.lowPose)
    return corner.lowPose
  }
  const walkOf = (corner: Corner): NonNullable<Corner['walk']> => {
    if (corner.walk) return corner.walk
    const compiled = pure.compileSequence(corner.who.skeleton, options.animationOf(corner.who.skeleton, 'walk') as pure.BodyAnimation)
    corner.walk = { compiled, speed: naturalSpeedOf(corner.who.skeleton, compiled) }
    return corner.walk
  }
  /** The fall times of a fighter thrown `direction`: its knockout clips (fall at the plan's rate, the lie, the rise). */
  const fallTimesOf = (corner: Corner, direction: readonly [number, number]): pure.BoutFallTimes => {
    const skeleton = corner.who.skeleton
    if (!pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(corner.lead))) return { fall: 0.9, lie: pure.KNOCKOUT_LIE, rise: 3.8 }
    const clips = pure.fallClipsOf({ cause: 'knockout', direction })!
    const groundOf = (id: string): pure.ground.GroundAnimation => options.animationOf(skeleton, id) as pure.ground.GroundAnimation
    return { fall: groundOf(clips.down).duration / pure.fallRateOf(skeleton, clips.down), lie: pure.KNOCKOUT_LIE, rise: groundOf(clips.up).duration }
  }

  /** Where the fist of `corner`'s blow goes on the other body now (world, into `out`): its face, its stomach or ribs, or its guard when it holds the guard at that height. */
  const landingOf = (corner: Corner, other: Corner, attack: NonNullable<Corner['attack']>, out: Float64Array): boolean => {
    const kind = pure.interaction.strikeKindOf(attack.move.clip)
    if (!kind) return false
    const skin = pure.interaction.strikeSkinOf(corner.who.skeleton)
    const target = other.who.place
    const side = facingSideOf(corner.who.place.yaw, attack.hand, target.yaw)
    const j = corner.who.skeleton.index.get(`shoulder${attack.hand}`)! * 3
    toWorld(corner.who.place, corner.posed.position.subarray(j, j + 3), SHOULDER)
    const head = attack.move.zone === 'head'
    const fighter = bout?.fighters[corners![0] === other ? 0 : 1]
    const blocking = fighter?.block !== null && fighter?.block !== undefined && (fighter.block === 'high') === head
    if (!head) {
      pure.bodyBlowPointOf(other.shell, other.posed, attack.move.zone === 'stomach' ? 'stomach' : 'ribs', side, skin, AIM)
      if (blocking) {
        toFrame(target, SHOULDER, LOCAL)
        pure.lowBlockPointOf(other.who.skeleton, other.posed, attack.hand === 'R' ? 'L' : 'R', AIM[1]!, LOCAL[0]!, LOCAL[1]!, LOCAL[2]!, skin, AIM)
      }
    } else if (blocking) {
      toFrame(target, SHOULDER, LOCAL)
      pure.interaction.strikeGuardPointOf(other.who.skeleton, other.posed, { hand: attack.hand === 'R' ? 'left' : 'right', part: kind.block }, LOCAL[0]!, LOCAL[1]!, LOCAL[2]!, skin, AIM)
    } else pure.interaction.strikeLandingOf(corner.who.skeleton, other.shell, other.posed, kind.target, side, skin, AIM)
    toWorld(target, AIM, out)
    return true
  }
  /** The arm of `corner`'s blow taken from its clip to the other body (the play mode's own aiming): followed until just before the contact, then kept. */
  const aim = (corner: Corner, other: Corner, dt: number): void => {
    const attack = corner.attack
    const timeline = corner.fight.timeline
    const fist = corner.fight.fistOf(attack?.move.clip ?? '')
    if (!attack || !timeline || !fist || corner.fight.started !== attack.started) {
      corner.attack = null
      return
    }
    const times = timeline.times
    const toContact = times.contact - times.start - timeline.time
    if (!attack.frozen) {
      if (!landingOf(corner, other, attack, attack.aim)) return
      if (toContact <= 0.15) attack.frozen = true
    }
    const weight = corner.fight.weight * aimWeightOf(timeline.time, times.contact - times.start, times.end - times.start)
    toFrame(corner.who.place, attack.aim, POINT)
    corner.arms.aim(corner.shown, true, POINT, weight, corner.fight.weight, dt)
  }

  /** The bout's events laid on the bodies: a blow's clip, a block's guard, a blow taken, a knockout. */
  const play = (events: readonly pure.BoutEvent[]): void => {
    if (!corners || !bout) return
    for (const event of events) {
      if (event.type === 'strike') {
        const corner = corners[event.by]!
        const clip = pure.boutClipOf(event.move, corner.lead)
        if (corner.fight.press(clip) === null) continue
        const hand = pure.boutSideOf(event.move, corner.lead)
        corner.arms.begin(corner.fight.fistOf(clip))
        options.blows?.thrown(clip, [corner.who.place.x, CHEST_HEIGHT, corner.who.place.z], event.move.contact / Math.max(0.3, corner.vitals.speed()))
        corner.attack = event.move.kind === 'punch' ? { move: event.move, hand, started: corner.fight.started, aim: new Float64Array(3), frozen: false } : null
      } else if (event.type === 'contact') {
        const by = corners[event.by]!
        const other = corners[1 - event.by]!
        const name = by.who.body.id
        log.push(`${name}: ${event.move.id} → ${event.outcome}`)
        if (log.length > LOG_KEPT) log.shift()
        // a slip and a miss touch nothing
        if (event.outcome === 'landed' || event.outcome === 'blocked') {
          const height = event.move.zone === 'head' ? other.who.skeleton.measures.stature * HEAD_SHARE : CHEST_HEIGHT
          options.blows?.landed(pure.boutClipOf(event.move, by.lead), event.move.zone === 'head' ? 'head' : 'body', [other.who.place.x, height, other.who.place.z], event.move.force, { blocked: event.outcome === 'blocked' })
        }
        if (event.outcome !== 'landed') continue
        const hand = pure.boutSideOf(event.move, by.lead)
        const side = facingSideOf(by.who.place.yaw, hand, other.who.place.yaw)
        const kick = event.move.kind === 'kick' ? pure.kickPlaceOf(event.move.zone === 'ribs' ? 'ribs' : event.move.zone === 'thigh' ? 'thigh' : 'trunk', side) : null
        const body = event.move.kind === 'punch' && event.move.zone !== 'head' ? pure.bodyBlowPlaceOf(event.move.zone === 'stomach' ? 'stomach' : 'ribs', side) : null
        other.hurt = { zone: event.move.zone, kick, body, t: 0 }
      } else if (event.type === 'knockout') {
        const corner = corners[event.who]!
        const request: pure.FallRequest = { direction: event.direction, cause: 'knockout', energy: 1 }
        const seed = pure.fallSeedOf(request, `${corner.who.body.id}#${++falls}`)
        const plan = pure.fallReady(corner.who.skeleton, 'knockout', undefined, pure.handednessOfLead(corner.lead)) ? pure.fallOf(corner.who.skeleton, handedFallOf(request, pure.handednessOfLead(corner.lead), corner.vitals.tiredness()), seed) : null
        log.push(`${corner.who.body.id}: ${event.cause === 'stun' ? 'KO' : 'KO (saúde)'}`)
        if (!plan) continue
        const skeleton = corner.who.skeleton
        const down = options.animationOf(skeleton, plan.down) as pure.ground.GroundAnimation
        const up = options.animationOf(skeleton, plan.up) as pure.ground.GroundAnimation
        const downCompiled = pure.compileSequence(skeleton, down)
        const upCompiled = pure.compileSequence(skeleton, up)
        corner.down = { phase: 'fall', t: 0, plan, from: Float64Array.from(corner.shown), down, up, downCompiled, upCompiled, motion: pure.fallMotionOf(skeleton, plan, downCompiled, true, seed), rise: pure.createRiseMotion(skeleton, upCompiled, up) }
        corner.attack = null
        corner.hurt = null
      }
    }
  }

  /** The two right against each other: one of them hops back out of it or grabs the other (the more tired first), standing in its guard with no blow of either on its way. */
  let close = pure.CLOSE_STATE_START
  /** The luck of each against the other, drawn once until it acts: one that would grab waits for its moment, it does not draw again. */
  const luck: (number | null)[] = [null, null]
  const weighClose = (b: pure.Bout, dt: number): void => {
    const [a, z] = b.fighters
    const distance = Math.hypot(a.place.x - z.place.x, a.place.z - z.place.z)
    close = pure.closeStateAfter({ state: close, distance, dt })
    if (!close.close) return
    const first = corners![1]!.vitals.tiredness() > corners![0]!.vitals.tiredness() ? 1 : 0
    for (let n = 0; n < 2; n++) {
      const i = n === 0 ? first : 1 - first
      const corner = corners![i]!
      const fighter = b.fighters[i]!
      const other = b.fighters[1 - i]!
      const facing = Math.abs(yawDelta(fighter.place.yaw, Math.atan2(other.place.x - fighter.place.x, other.place.z - fighter.place.z))) <= pure.BOUT_RULES.faceOver * DEG
      const busy = fighter.phase !== 'guard' || fighter.t <= 0 || !facing || corner.attack !== null || (corner.hurt !== null && corner.hurt.t < HURT_SHOWN) || corner.vitals.state.stun > 0.5 || other.phase === 'strike' || other.phase === 'walk' || corners![1 - i]!.down !== null
      const pair = [0, 1].map((k) => ({ skeleton: corners![k]!.who.skeleton, place: b.fighters[k]!.place })) as [ClinchBody, ClinchBody]
      const mayGrab = (options.clinch ?? true) && haveHands()
      if (mayGrab) clinch.solve(pair, overOf(pair, i))
      const canGrab = mayGrab && clinch.ready(pair, overOf(pair, i))
      if (busy || close.seconds < pure.CLOSE_QUARTERS.dwell || close.since < pure.CLOSE_QUARTERS.cooldown) continue
      const action = pure.closeActionOf({ state: close, distance, room: options.room?.(fighter.place) ?? Infinity, tiredness: corner.vitals.tiredness(), temperament: (options.casting ?? castingOf)(corner.who.body.id).temperament, busy, roll: canGrab ? (luck[i] ??= b.roll()) : 0, longest: pure.backHopLongestOf(corner.who.skeleton.measures), canGrab })
      if (action.kind === 'none') continue
      if (action.kind === 'grab') {
        // (a blow landed is still on its way back while the bout has the fighter in its guard: it waits, it does not hop for it)
        const isItsMoment = corners!.every(({ fight }) => fight.state !== 'strike') && (corners![1 - i]!.hurt?.t ?? HURT_SHOWN) >= HURT_SHOWN
        if (!isItsMoment || !b.clinch(i)) continue
        luck[i] = null
        // the fighting stance held all along: the feet come back to where it stands
        for (const { fight } of corners!) fight.guard(true)
        clinch.begin({ bodies: pair, holder: overOf(pair, i), by: i, shown: [corners![0]!.shown, corners![1]!.shown], tiredness: [corners![0]!.vitals.tiredness(), corners![1]!.vitals.tiredness()], rolls: [b.roll(), b.roll(), b.roll(), b.roll()] })
        return
      }
      corner.hop.begin(corner.shown, fighter.place, action.distance)
      if (!b.hop(i, { seconds: corner.hop.seconds, backAt: corner.hop.backAt })) corner.hop.cancel()
      else {
        close = pure.closeStateActed(close)
        luck[i] = null
      }
      return
    }
  }

  const haveHands = (): boolean => corners!.every(({ who }) => options.hands?.(who.body.id) ?? true)

  /** One frame of a clinch: where the two stand, its knee, its end. */
  const stepClinch = (b: pure.Bout, dt: number): void => {
    const { move } = clinch
    if (!move) return
    b.fighters.forEach((fighter, i) => {
      if (fighter.phase !== 'clinch') clinch.lose(i)
    })
    if (!haveHands()) move.clinch.letGo()
    for (const event of clinch.step(dt, options.around?.bodies() ?? [], options.around?.lets ?? (() => true))) if (event === 'knee') b.knee(move.clinch.by === 0 ? clinch.holder : 1 - clinch.holder)
    b.fighters.forEach((fighter, i) => {
      if (fighter.phase === 'clinch') fighter.place = clinch.placeOf(i)
    })
    if (!move.over) return
    clinch.cancel()
    for (const { fight } of corners!) fight.guard(false)
    b.part()
    close = pure.closeStateActed(close)
  }

  /** One frame of a body down: falling at the plan's rate, lying, getting up; on its feet it stands where the getting up left its pelvis. */
  const stepDown = (corner: Corner, fighter: pure.BoutFighter, dt: number): void => {
    const down = corner.down!
    down.t += dt
    if (down.phase === 'fall' && down.t * down.plan.rate >= down.down.duration) {
      down.phase = 'lie'
      down.t = 0
    } else if (down.phase === 'lie' && fighter.phase === 'rise') {
      down.phase = 'rise'
      down.t = 0
    } else if (down.phase === 'rise' && down.t >= down.up.duration) {
      const skeleton = corner.who.skeleton
      pure.samplePose(down.upCompiled, down.up.duration - 1e-6, corner.scratch)
      pure.poseSkeleton(skeleton, corner.scratch, corner.posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, down.up, down.up.duration - 1e-6, corner.posed)
      const pelvis = skeleton.index.get('pelvis')! * 3
      const x = corner.posed.position[pelvis]! - skeleton.reference[pelvis]!
      const z = corner.posed.position[pelvis + 2]! - skeleton.reference[pelvis + 2]!
      const place = fighter.place
      const c = Math.cos(place.yaw)
      const s = Math.sin(place.yaw)
      fighter.place = { x: place.x + x * c + z * s, z: place.z - x * s + z * c, yaw: place.yaw + pure.ground.endHeadingOf(down.up) }
      corner.down = null
    }
  }
  /** Draws a body down: its ground clip on the floor (`placeGroundFrame`), the first instants blended from the pose it had standing. */
  const poseDown = (corner: Corner, place: FloorPlace, dt: number): void => {
    const down = corner.down!
    const skeleton = corner.who.skeleton
    const falling = down.phase === 'fall'
    const animation = down.phase === 'rise' ? down.up : down.down
    // the SDK's motion: the joints in sequence, the descent accelerating, the rebound at the impact, the limp arms falling from the guard; getting up, the hip first and the head last
    const t = down.phase === 'rise' ? down.rise.sample(down.t, corner.shown) : down.motion.sample(falling ? down.t : down.motion.duration + down.t, corner.shown, falling ? down.from : null)
    corner.hop.blend(corner.shown)
    if (falling && down.t < 0.08) pure.poseSkeleton(skeleton, corner.shown, corner.posed)
    else {
      pure.poseSkeleton(skeleton, corner.shown, corner.posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, corner.posed)
    }
    corner.hop.settle(corner.posed, corner.shown)
    const mannequin = corner.who.mannequin
    mannequin.root.position.set(place.x, 0, place.z)
    mannequin.root.rotation.y = place.yaw
    mannequin.apply(corner.posed, inhaleAt(clock + corner.breath), 0, 0, dt)
    // out cold, the eyes are shut; coming to, they open
    mannequin.setEyelids(down.phase === 'rise' ? Math.max(0, 1 - down.t / 0.8) : down.phase === 'lie' ? 1 : Math.min(1, down.t / 0.15))
  }

  /** One frame of a fighter standing: its pose from the bout's phase and its layers, drawn. */
  const poseStanding = (i: number, dt: number): void => {
    const corner = corners![i]!
    const other = corners![1 - i]!
    const fighter = bout!.fighters[i]!
    const { shown, legs } = corner
    const skeleton = corner.who.skeleton
    shown.set(corner.who.rest)
    // walking to the middle: the walk clip at the pace it goes
    if (fighter.phase === 'walk') {
      const walk = walkOf(corner)
      corner.walkTime += (pure.BOUT_RULES.walkSpeed * dt) / walk.speed
      pure.samplePose(walk.compiled, corner.walkTime, shown)
    }
    // the guard: up in the fight, lower as the stamina runs out, down for the winner once it is over
    const fighting = fighter.phase !== 'walk' && fighter.phase !== 'done' && !(fighter.phase === 'won' && fighter.t > pure.BOUT_RULES.winnerGuard * 0.5)
    const wanted = fighting ? GUARD_SPENT + (1 - GUARD_SPENT) * corner.vitals.guard() : 0
    corner.guard += (wanted - corner.guard) * (1 - Math.exp(-dt / GUARD_FOLLOW))
    const guardPose = corner.guard > 1e-3 ? guardPoseOf(corner) : null
    if (guardPose) for (let k = 0; k < shown.length; k++) if (!legs[k]) shown[k] = shown[k]! + (guardPose[k]! - shown[k]!) * corner.guard
    // the block: the high guard full up (`guard` 1 over the tired one), or the low guard against a body blow
    const blockLow = fighter.block === 'low' ? 1 : 0
    corner.low += (blockLow - corner.low) * (1 - Math.exp((-dt * 3) / pure.interaction.duelMoveOf('block')))
    if (fighter.block === 'high' && guardPose) for (let k = 0; k < shown.length; k++) if (!legs[k]) shown[k] = shown[k]! + (guardPose[k]! - shown[k]!) * 0.9
    if (corner.low > 1e-3) {
      const low = lowPoseOf(corner)
      if (low) for (let k = 0; k < shown.length; k++) if (!legs[k]) shown[k] = shown[k]! + (low[k]! - shown[k]!) * corner.low
    }
    // its blow: the fighting layer (a tired body's goes slower: the bout's clock of the blow runs at its speed)
    corner.fight.step(dt * corner.vitals.speed(), fighter.phase === 'step' || fighter.phase === 'slip')
    if (corner.fight.weight > 0) for (let k = 0; k < shown.length; k++) shown[k] = shown[k]! + (corner.fight.pose[k]! - shown[k]!) * corner.fight.weight * corner.fight.mask[k]!
    // a blow taken: the flinch (the head), the fold over the stomach or the ribs, a kick's reaction
    const hurt = corner.hurt
    if (hurt) {
      hurt.t += dt
      const w = hurtWeightOf(hurt.t * 1.6)
      if (hurt.kick) corner.kickLayer.lay(shown, hurt.kick, w)
      else if (hurt.body) corner.bodyBlow.lay(shown, hurt.body, w)
      else layFlinch(skeleton, shown, w)
      if (hurt.t > 2) corner.hurt = null
    }
    // its steps and pivots: the clip's legs
    const step = fighter.step
    const clip = step ? corner.clips.clip(step.id as StepPlanId) : null
    if (step && clip) {
      pure.samplePose(clip.compiled, Math.min(step.t, clip.plan.duration - 1e-6), corner.scratch)
      for (let k = 0; k < shown.length; k++) if (legs[k]) shown[k] = corner.scratch[k]!
      shown[0] = 0
      shown[2] = 0
    }
    corner.hop.lay(shown)
    // the look: on the other's face
    const place = fighter.place
    const otherPlace = bout!.fighters[1 - i]!.place
    const err = yawDelta(place.yaw, Math.atan2(otherPlace.x - place.x, otherPlace.z - place.z)) / DEG
    const near = Math.max(0.05, Math.hypot(otherPlace.x - place.x, otherPlace.z - place.z))
    const pitch = Math.atan2(-(other.who.skeleton.measures.eyeHeight - skeleton.measures.eyeHeight), near) / DEG
    stepGaze(corner.gaze, fighter.phase === 'walk' ? { yaw: 0, pitch: 0 } : lookWanted(corner.range, err, pitch), dt)
    pure.applyGazeToward(skeleton, shown, lookWanted(corner.range, corner.gaze.yaw, corner.gaze.pitch))
    if (clinch.move) return
    drawStanding(i, dt)
  }
  /** The end of it: the fist aimed, the arms out of the other, drawn. */
  const drawStanding = (i: number, dt: number): void => {
    const corner = corners![i]!
    const other = corners![1 - i]!
    const { shown } = corner
    const skeleton = corner.who.skeleton
    const place = bout!.fighters[i]!.place
    if (corner.attack) aim(corner, other, dt)
    else corner.arms.settle(shown, corner.fight.weight, dt)
    const { x, z, yaw } = other.who.place
    solidOf(other.solid[0], other.who.skeleton, other.posed, x, 0, z, yaw, corner === corners?.[0] && !other.attack)
    // in a clinch the arms are on the other: what keeps them out of it is the clinch's own
    if (clinch.move) corner.clearance.reset()
    else corner.clearance.clear(shown, true, place, other.solid, other.down ? 0 : 1, corner.attack?.hand ?? 'L', dt)
    corner.who.settle?.(shown, dt)
    corner.hop.blend(shown)
    corner.hop.keep(shown)
    pure.poseSkeleton(skeleton, shown, corner.posed)
    corner.hop.settle(corner.posed)
    const mannequin = corner.who.mannequin
    mannequin.root.position.set(place.x, 0, place.z)
    mannequin.root.rotation.y = place.yaw
    mannequin.apply(corner.posed, inhaleAt(clock + corner.breath), 0, 0, dt)
    mannequin.setEyelids(0)
  }
  /** Draws both bodies as they stand while the bout waits for its clips. */
  const poseWaiting = (dt: number): void => {
    for (const corner of corners!) {
      corner.shown.set(corner.who.rest)
      corner.who.settle?.(corner.shown, dt)
      corner.hop.drift(dt)
      corner.hop.blend(corner.shown)
      pure.poseSkeleton(corner.who.skeleton, corner.shown, corner.posed)
      corner.hop.settle(corner.posed)
      corner.who.mannequin.root.position.set(corner.who.place.x, 0, corner.who.place.z)
      corner.who.mannequin.root.rotation.y = corner.who.place.yaw
      corner.who.mannequin.apply(corner.posed, inhaleAt(clock + corner.breath))
    }
  }

  const viewOf = (i: number): BoutFighterView => {
    const corner = corners![i]!
    const fighter = bout?.fighters[i]
    const v = corner.vitals
    return {
      id: corner.who.body.id,
      phase: fighter?.phase ?? 'walk',
      health: v.state.health,
      stamina: v.state.stamina,
      stun: v.state.stun,
      maxHealth: v.maxHealth,
      maxStamina: v.maxStamina,
      place: fighter?.place ?? corner.who.place,
      guard: corner.guard,
      hopping: fighter?.phase === 'hop',
      clinching: fighter?.phase !== 'clinch' ? null : clinch.holder === i ? 'holder' : 'held',
      clinch: fighter?.phase === 'clinch' ? readClinch(clinch.move) : null,
      move: fighter?.move?.id ?? null,
      down: corner.down?.phase ?? null,
      downClip: corner.down ? (corner.down.phase === 'rise' ? corner.down.plan.up : corner.down.plan.down) : null,
      count: { ...(fighter?.count ?? { thrown: 0, landed: 0, blocked: 0, slipped: 0, missed: 0 }) },
    }
  }

  return {
    get active() {
      return corners !== null
    },
    start(bodies, at) {
      centre = { x: at.x, z: at.z }
      clock = 0
      falls = 0
      close = pure.CLOSE_STATE_START
      clinch.cancel()
      preparing = 0
      stage = 'preparing'
      log.length = 0
      corners = [cornerOf(bodies[0], 0), cornerOf(bodies[1], 1)]
      bout = null
    },
    step(dt) {
      if (!corners) return
      clock += dt
      // the step clips, a few samples a frame
      let budget = SAMPLES_A_FRAME
      for (const corner of corners) while (budget > 0 && corner.clips.work()) budget--
      // the clips of the blows, one a frame
      corners.some((corner) => corner.fight.prepare())
      if (stage === 'preparing') {
        preparing += dt
        if ((readyOf(corners[0]) && readyOf(corners[1])) || preparing > PREPARE_AT_MOST) {
          const specs = corners.map((corner) => ({
            id: corner.who.body.id,
            skill: skillOf((options.casting ?? castingOf)(corner.who.body.id).temperament),
            style: (options.casting ?? castingOf)(corner.who.body.id).style,
            lead: corner.lead,
            hip: Math.abs(corner.who.skeleton.reference[corner.who.skeleton.index.get('ankleL')! * 3]!),
          })) as [pure.BoutFighterSpec, pure.BoutFighterSpec]
          bout = pure.createBout({
            seed: options.seed ?? 0x5eed,
            fighters: specs,
            vitals: [corners[0].vitals, corners[1].vitals],
            places: [corners[0].who.place, corners[1].who.place],
            centre,
            fallTimes: (who, direction) => fallTimesOf(corners![who]!, direction),
            canStep: (who, id) => corners![who]!.clips.clip(id as StepPlanId) !== null,
          })
          stage = 'fighting'
        } else {
          poseWaiting(dt)
          return
        }
      }
      const b = bout!
      play(b.step(dt))
      for (let i = 0; i < 2; i++) {
        const { hop } = corners[i]!
        const fighter = b.fighters[i]!
        // out of the hop by a fall: it comes down from where it was, with what it still had of its way back
        if (fighter.phase !== 'hop') hop.drop()
        else hop.step(dt)
        const drift = hop.drift(dt)
        if (drift) fighter.place = { ...fighter.place, x: fighter.place.x + drift.x, z: fighter.place.z + drift.z }
      }
      stepClinch(b, dt)
      if (!clinch.move) weighClose(b, dt)
      if (b.over) stage = 'over'
      for (let i = 0; i < 2; i++) {
        const corner = corners[i]!
        const fighter = b.fighters[i]!
        if (corner.down) {
          stepDown(corner, fighter, dt)
          if (corner.down) {
            poseDown(corner, fighter.place, dt)
            continue
          }
        }
        poseStanding(i, dt)
      }
      if (clinch.move) {
        clinch.lay([corners[0].shown, corners[1].shown])
        for (const i of [0, 1]) if (!corners[i]!.down) drawStanding(i, dt)
      }
    },
    stop() {
      if (!corners) return null
      const places: [FloorPlace, FloorPlace] = [bout?.fighters[0].place ?? corners[0].who.place, bout?.fighters[1].place ?? corners[1].who.place]
      corners = null
      bout = null
      clinch.cancel()
      return places
    },
    get view(): BoutView | null {
      if (!corners) return null
      return {
        stage,
        clock,
        fighters: [viewOf(0), viewOf(1)] as const,
        loser: bout?.loser ?? null,
        knockoutAt: bout?.knockoutAt ?? null,
        winner: bout?.loser === null || bout?.loser === undefined ? null : 1 - bout.loser,
        log: [...log],
      }
    },
  }
}
