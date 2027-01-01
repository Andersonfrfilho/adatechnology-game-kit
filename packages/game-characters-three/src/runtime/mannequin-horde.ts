import { CORPSE_SINK_DEPTH, skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { BALANCE, BALANCE_DEFAULTS, CARRIED_BODY, CELL, CROWD_DEFAULTS, DROPS, FALL_SIDE, FREE_SLOT, HURLED, LIE_PARTS, LIE_PELVIS, LIMB_WINDUP, MISSING, STATE, agentLiesAt, corpseIdentityOf, corpseLiesAt, corpsePlaceAt, corpseSideOf, corpseYawAt, cutOfLimb, hitSecondsOf, liesOf, mix32, stoodPlaceOf, unit } from '@adatechnology/game-crowd'
import type { CrowdBodyHit, CrowdShotBodyVolume, Region, Corpse, CrowdStore } from '@adatechnology/game-crowd'
import type { Vec3 } from '@adatechnology/game-contracts'

import { defaultHairOf } from '../mannequin'
import type { HairStyle, MannequinColors } from '../mannequin'
import { MARKS_PER_BODY, bakeOf, createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, CrowdLook, CrowdSolve, MannequinClothes, MannequinCrowd, MarkRay, SkinMark } from '../mannequin-gpu'
import { CROSS_FADE, naturalSpeedOf } from '../avatar/mannequin-avatar'
import type { AvatarActionSource } from '../avatar/mannequin-avatar'
import type { HordeCrowd } from './horde-crowd'
import { CLIMB_WAYS, createPileClimb } from './pile-climb'
import { createBodyHeap, HEAP_DOWN, HEAP_UP } from './body-heap'
import { createBodySurroundings } from './body-surroundings'
import type { StandingBox } from './body-surroundings'
import type { JointCover } from '../mannequin/joint-skin'
import { EYE_OFF, FED, HELMET_OFF } from '../mannequin-gpu/decay'
import type { Decay } from '../mannequin-gpu/decay'
import type { BakedWear } from '../mannequin-gpu/bake'
import type { THREE_NS, Three } from '../three'
import { loadAnatomy } from '../mannequin/anatomy/load'
import { createWounds, openEndOf } from './wound-anatomy'
import { chestTearOf } from '../mannequin-gpu/chest-tear'
import { createSeveredParts } from './severed-parts'
import { limbSegmentsOf, mannequinVolumes } from './mannequin-volumes'
import { animationsFor, askGroundKeys, playerSkeletonOf, solveHere } from './player-mannequin'

/**
 * The horde of `game-crowd` drawn as mannequins on the GPU (owner, 2026-12-21: "o boneco novo é o único corpo"; spec of the hordes, 2026-12-20). This file only draws: the crowd decides where
 * each agent goes, whom it chases and when it attacks; each agent is a body of the mannequin crowd (`createMannequinCrowd`: one bake per kind of body, off the frame, every body of a kind in one
 * draw call per surface) posed by what the store says it does:
 * - on its feet, by its speed (`renderSpeed`): the rest, the walk or the run of the body's catalogue, at the rate that keeps its feet on the floor (`naturalSpeedOf`), the walk and the run apart
 *   by a band of `GAIT_BAND` m/s around the mean of their speeds; each agent with its own phase and its own cadence (`RATE_SPREAD` around the rate), from its identity: no two step together;
 * - chasing with the target within reach of its fist (`strikeEnterOf`: the reach the strike clip measures and a step), or grabbing: a strike of the catalogue (the cross or the jab, by identity) looped;
 * - knocked down (`BALANCE.FALLEN`): the limp fall of a knockout (`fallClipsOf`, cause `knockout`: never the `lie_down` clip) to the side the crowd says (`store.fallSide`), held on the floor;
 *   getting up, the knockout's own get-up clip of that side (`up`), at its own pace (the crowd lets the body go when the longest of them is over, and stands it where the clip leaves it,
 *   `getUpExits`: what follows begins from the pose it had there, taken to the agent's new place);
 * - dead while getting up: limp from the pose it had, to the lying pose its trunk is turned to (`restOf`);
 * - thrown by a blast (`crowd.thrown`), alive or dead: where the crowd has it in the air, limp and turning, laid flat by the time it lands (`flightPose`);
 * - dead (a corpse of the ledger): the fall of the side the ledger says, from the pose it had when it died and from as far down as it already was (`corpseStartOf`), at a pace of its own, held on
 *   the floor while the corpse lasts. All of it is read from the ledger: a corpse out of view and back is the same.
 * - hit by a round (`store.hitLeft`, `Corpse.flinch`): the jerk of the part hit laid over whatever it plays (`skeleton.flinchPose`), the fall it dies of included; only a body that reacts poses
 *   again for it. The fades go on under it, from the pose without it.
 * Every change of clip is a cross-fade of `CROSS_FADE` s (the player's avatar's) from the pose the body showed, the death included, mixed at the joints (`skeleton.mixPoses`); into a
 * knockout (knocked down or dead) the arms have no tone and fall on the SDK's clock (`LIMP_ARMS_DROP`).
 * These are the mannequin's own clips (owner, 2026-12-21: the undead clips come later, on their own front); a kind of body that lacks one draws the rest pose for it.
 *
 * The poses are sampled once per kind of body (a table of posed skeletons per clip, built off the frame a clip per macrotask), so a frame only picks each body's sample and writes its bones.
 * Bodies past `drawDistance`, or behind the view past `nearAll`, are taken out of the batches; the ones past `fullRate` metres write their bones one frame in `farEvery` and only move them to
 * their place on the others (`move`: the place never lags). The kinds of body are `looks` (default a man and a woman of the mannequin's own colours): an agent's kind is a function of its height, so its corpse is the same body.
 */

/**
 * A kind of body of the horde: its sex, its stature (metres, default the sex's median) and build (girths only, default 1), the colours of its mannequin (`MannequinColors`: the skin tone of
 * an undead look, the hair's colour), its hair (default the sex's usual cut; `none` is bald) and the clothes painted on its skin (`MannequinClothes`). Each kind is one bake and its own
 * batches: a few draw calls per kind.
 */
export type HordeLook = {
  readonly sex: 'male' | 'female'
  readonly age?: number
  readonly muscularity?: pure.Muscularity
  /** Resting finger flexion, relative to the relaxed hand. */
  readonly handCurl?: number
  readonly stature?: number
  readonly build?: number
  readonly colors?: Partial<MannequinColors>
  readonly hair?: HairStyle
  readonly clothes?: MannequinClothes
  /** Skin over the joints instead of the test body's balls and pins (`MannequinOptions.coverJoints`). */
  readonly coverJoints?: JointCover
  /** Drawn as a dead body: rotten skin, open wounds, ripped and filthy clothes (`Decay`). */
  readonly decay?: Decay
  /** What it wears over the clothes. */
  readonly wear?: BakedWear
  /** The outfit of the pack this body is drawn for (its id): the others never take it. None: anyone without a look of their outfit. */
  readonly outfit?: string
  /** A body of the cast, by this name: nobody is it by chance, only one that arrives as it (`MannequinHorde.arriveAs`). */
  readonly cast?: string
  /** The same body at each infection age of the pack (by `store.age`): what the ages add to `decay`. An age without an entry shows `decay`. */
  readonly stages?: readonly Decay[]
}

export type MannequinHordeOptions = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly crowd: HordeCrowd
  /** Solves the bake's fit and the fall's keys off the frame (`OffFrame.solve`); left out, on this thread between frames. */
  readonly solve?: CrowdSolve
  readonly looks?: readonly HordeLook[]
  /** Choose a stable skin by agent identity, including during flight and after death. */
  readonly lookByIdentity?: boolean
  /** The height of the ground under a body (the terrain); default the store's `y` (a corpse: 0). */
  readonly groundAt?: (x: number, z: number) => number
  /** A part came off agent `i`: `torn` says where its torn end is from then on, as it falls and lies there (null once it is gone). */
  readonly onPart?: (i: number, torn: () => Vec3 | null) => void
  /** The stretches of wall that stand now: a body is drawn with its limbs off them, on its feet or down (`body-surroundings.ts`); left out, only its middle is kept out of a wall, by the crowd. */
  readonly walls?: () => readonly StandingBox[]
  /** Metres past which a body is not drawn (default 90). */
  readonly drawDistance?: number
  /** Metres within which a body behind the view is still drawn (its shadow, a turn of the head; default 6). */
  readonly nearAll?: number
  /** Metres within which every body writes its bones every frame (default 25), and how many frames apart the farther ones do (default 3). */
  readonly fullRate?: number
  readonly farEvery?: number
  /** The rows of a batch at most (the renderer's `capabilities.maxTextureSize`; default 2048). */
  readonly maxRows?: number
  /** The bodies drawn at the full level of detail at most, the nearest moving ones (default `FULL_LEVEL_BUDGET` of the mannequin crowd); the corpses are drawn a level lower. */
  readonly fullBudget?: number
  /** The bodies cast shadows (default false: the shadow map draws each of them once more). */
  readonly castShadow?: boolean
  /** Told when a joint of a body cracks as it gets up (`skeleton.undeadCracksOf`) or it goes down again on the way: where (its hips, the world's) and how hard (0 to 1). Only the near ones. */
  readonly onBodySound?: (sound: 'crack' | 'fall', at: readonly [x: number, y: number, z: number], force: number) => void
  /** The living people among the horde (`createCivilians` of game-crowd: `Civilians.list`), drawn walking or running by their speed; the dead, the turned and the gone are not. */
  readonly civilians?: () => readonly HordeCivilian[]
  /** The kinds of body of the living (default `PLAIN_HORDE_LOOKS`); a civilian's kind is its `k` over them. */
  readonly civilianLooks?: readonly HordeLook[]
}

/** What the drawing reads of a civilian (`Civilian` of game-crowd is one): `id` is stable for its life (its phase and cadence are drawn from it). */
export type HordeCivilian = { readonly id: string; readonly k: number; readonly x: number; /** The floor it is on (m); left out, the ground. */ readonly y?: number; readonly z: number; readonly yaw: number; readonly vx: number; readonly vz: number; readonly state: string; /** The leg it spares. */ readonly limp?: 'L' | 'R' | null; /** Laid over its walk, as over an avatar's (`MannequinAvatar.setAction`): held by one of the dead, sick from a bite. */ readonly action?: AvatarActionSource | null }

/** The states of a civilian that are not drawn as one (a corpse is the ledger's, a turned one an agent). */
const NOT_A_PERSON: ReadonlySet<string> = new Set(['dead', 'undead', 'gone'])

/** Where the frame is seen from and whom the horde attacks. `viewYaw`: forward is `(-sin, -cos)`. */
export type HordeFrame = { readonly camera: { readonly x: number; readonly z: number }; readonly viewYaw: number; readonly target?: { readonly x: number; readonly z: number; readonly alive: boolean } | null }

/**
 * The one way a body is shown in, to look at it, instead of all of them in turn. `stance`: by its number, the crooked and then the twisted (`UNDEAD_STANCE_COUNTS`); `walk`: by its place in
 * `UNDEAD_WALKS`; `feet`: radians each foot is broken round (`breakFoot`), whole when left out.
 */
export type HordeLookAt = { readonly stance?: number; readonly walk?: number; readonly feet?: readonly [left: number, right: number] }

export type MannequinHorde = {
  /** Bakes every kind of body and samples its clips off the frame; resolves when the horde can be drawn (the fall when its keys are back too). */
  warm(): Promise<void>
  /** One frame of the drawing. */
  update(dt: number, frame: HordeFrame): void
  /** Bodies drawn in the last frame (agents and corpses). */
  readonly drawn: number
  readonly drawCalls: number
  /** Triangles of the bodies drawn in the last frame (each at its level of detail), and bytes of bones the last frame sent to the GPU. */
  readonly triangles: number
  readonly uploadedBytes: number
  /** False once a batch drew on a renderer without WebGL2. */
  readonly supported: boolean
  /** Per kind: whether it is ready to draw and the clips it samples. */
  readonly kinds: readonly { readonly ready: boolean; readonly fall: boolean; readonly clips: readonly string[]; readonly rises: readonly string[] }[]
  /** What agent `i` plays now ('none' when it is not drawn). */
  clipOf(i: number): string
  /** The pose agent `i` showed in the last frame its bones were written (null when it is not drawn). */
  poseOf(i: number): skinning.BonePose | null
  /** The last drawn segments in world space. Scratch shared by bodies of the same kind, consumed synchronously by a ray. */
  bodyVolumes(i: number): readonly CrowdShotBodyVolume[] | undefined
  /** Where a ray meets the skin of agent `i` as it is drawn now, and which part of it: null when it passes by, undefined when it is not drawn (`CrowdRayOptions.bodyHit`). */
  bodyHit(i: number, origin: Vec3, direction: Vec3): CrowdBodyHit | null | undefined
  /** The first dead body on the floor a ray meets within `reach`, by its skin. */
  corpseHit(origin: Vec3, direction: Vec3, reach: number, passes?: ReadonlySet<number>): (CrowdBodyHit & { readonly id: number; readonly point: Vec3 }) | null
  /** Agent `i` as it is drawn now, for a blow of the hand that goes to a region of it (`pure.createRegionAim`); null when it is not drawn. */
  aimBodyOf(i: number): pure.DrawnAimBody | null
  /** `wound` for corpse `id` of the ledger; it also gives under the hit, `share` 0 to 1 of a full jerk (default 0.5). */
  woundCorpse(id: number, ray: MarkRay, share?: number): readonly [number, number, number] | null
  /**
   * A round, a point or an edge meets agent `i` as it is drawn now: the hole and its blood stay on its skin, alive, thrown and dead (`radius`: of what it soaks, metres). Answers the point of the
   * skin it met, or null when the line passes by what is drawn. Before the damage: a body that dies leaves its row.
   */
  wound(i: number, ray: MarkRay): readonly [number, number, number] | null
  /** The pose a living civilian was last written with (null when it is not drawn). */
  civilianPoseOf(civilian: HordeCivilian): skinning.BonePose | null
  /** The body a civilian is drawn with, and how it stands now, for whatever takes hold of it or takes it over (`biteOf`, `arriveAs`): on its feet while it is not drawn; null till the horde is warm. */
  /** Marks the skin of a civilian where the ray meets it (`wound`), and tells the point; `null` as the ray: it is whole again. It gives under the hit by `share`, 0 (default) to 1 of a full jerk. */
  woundCivilian(civilian: HordeCivilian, ray: MarkRay | null, share?: number): readonly [number, number, number] | null
  /** The first of the living a ray meets within `reach`, by its skin. */
  civilianHit(origin: Vec3, direction: Vec3, reach: number, passes?: ReadonlySet<HordeCivilian>): (CrowdBodyHit & { readonly civilian: HordeCivilian; readonly point: Vec3 }) | null
  civilianBodyOf(civilian: HordeCivilian): { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton } | null
  /** The pose the dead body in slot `slot` of the thrown was last written with, its height in it (null when it is not drawn). */
  flightPoseOf(slot: number): skinning.BonePose | null
  /** Where the mouth of agent `i` was last drawn, in the world (null when it is not). */
  mouthOf(i: number): Vec3 | null
  /** Where what is left of a limb of agent `i` is open (region 2 to 5; the chest where its side went with it), in the world, and which way it faces. Null while the limb is whole or it is not drawn. */
  openEndOf(i: number, region: Region): { readonly point: Vec3; readonly direction: Vec3 } | null
  /** The eyes of agent `i` that a line passes within `reach` metres of (1 the left, 2 the right, 3 both): what an edge across the face takes. */
  eyesInWay(i: number, origin: Vec3, direction: Vec3, reach?: number): number
  /** Agent `i` has bitten someone: from now on there is blood from its mouth down its front, dead or alive. */
  feed(i: number): void
  /** The new body of identity `id` is one of the cast, and goes on from how it was drawn as a person. Before it is first drawn. */
  arriveAs(id: number, arrival: HordeArrival): void
  /** How agent `i` has its mouth on that part of a body of `victim`: where it stands from it, the pose of the one bitten and the point of the skin. Null while the agent is not drawn. */
  biteOf(i: number, victim: pure.Skeleton, site: pure.BiteSite, side: 'L' | 'R'): pure.BiteHold | null
  /** Brings the change of one that arrived (`HordeArrival.turnsIn`) `seconds` nearer: never past the start of what it does on the floor. */
  hastenTurn(id: number, seconds: number): void
  /** The same for one of a pack: from its `seat` of `PACK_SEATS`, `count` of them having hold of `victim`, who stands as `packPoseOf` says. Null for a body that crawls. */
  packBiteOf(i: number, victim: pure.Skeleton, seat: number, count: number): pure.BiteHold | null
  /** The body of identity `id`, held at its place (`biteOf`), closes on that part (`hold`: about to), bites it over and over, or tears it off; null: it lets go. */
  biteAs(id: number, bite: HordeBite | null): void
  /** The body of identity `id` is on its knees eating what lies `UNDEAD_FEEDING.ahead` before it, `meal.seconds` into its rounds (the caller's clock, read every frame); null: it gets up. */
  eatAs(id: number, meal: { readonly seconds: number } | null): void
  /** From now on the body of identity `id` is shown one way (null: its own ways again): for a room where each is looked at. */
  showAs(id: number, way: HordeLookAt | null): void
  /** The pose corpse `id` of the ledger was last written with (null when it is not drawn). */
  corpsePoseOf(id: number): skinning.BonePose | null
  /** Where corpse `id` was last drawn (its place in the ledger and the slide of the motion it died with), or null. */
  corpsePlaceOf(id: number): { readonly x: number; readonly z: number } | null
  /** Metres from the camera, on the ground, past which no body is drawn. */
  readonly drawDistance: number
  dispose(): void
}

/** The mannequin's own colours, a man and a woman: the plain horde. */
export const PLAIN_HORDE_LOOKS: readonly HordeLook[] = [{ sex: 'male' }, { sex: 'female' }]

/** The clips of a kind: the gaits, the strikes the attack loops, the fall and the lying face down, held (`prone`: where a body that dies on its hands and knees ends; ground clips: their keys asked off the frame; a knockout's, a down and an up for each side). */
export const HORDE_CLIPS = { walk: 'walk', run: 'run', strikes: ['punch_right', 'jab'], fall: { cause: 'knockout' }, prone: 'prone_idle', crawl: 'crawl_prone' } as const
/** The gaits of a horde whose pack fights by limbs (the undead): the living walk is not theirs. */
export const UNDEAD_CLIPS = { walk: 'undead_walk', limpLeft: 'undead_limp_left', limpRight: 'undead_limp_right', bite: 'undead_bite' } as const
/** Design value, no source: a dead body shambles up to this speed (m/s); only the fast kinds break into a run. */
const UNDEAD_RUN_FROM = 2.6
/** The second of the undead bite at which the body has its hold (its jaw closes right after). */
const BITE_CONTACT = 0.44
/** The sides a knockout throws a body to, in the order of the kind's tables (`KNOCKOUT_CLIPS`). */
const SIDES = ['back', 'left', 'right'] as const
const SIDE_DIRECTION: Readonly<Record<(typeof SIDES)[number], readonly [number, number]>> = { back: [0, -1], left: [1, 0], right: [-1, 0] }

/** The skeleton of a look's kind of body. */
export const hordeSkeletonOf = (look: HordeLook): pure.Skeleton =>
  playerSkeletonOf({ sex: look.sex, ...(look.age === undefined ? {} : { age: look.age }), ...(look.muscularity ? { muscularity: look.muscularity } : {}), ...(look.stature === undefined ? {} : { stature: look.stature }), ...(look.build === undefined ? {} : { build: look.build }) })

/** The ground clips every kind of body asks the keys of as the horde warms up. */
export const hordeGroundClips = (): readonly string[] => [
  HORDE_CLIPS.prone,
  HORDE_CLIPS.crawl,
  ...SIDES.flatMap((side) => {
    const clips = pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[side] })
    return clips ? [clips.down, clips.up] : []
  }),
]

/** Samples per second of a clip's table, and the samples of a gait cycle. */
const SAMPLES_PER_SECOND = 30
/** A fall's: at 30 the pelvis landing goes 11 cm from one sample to the next. */
const FALL_SAMPLES_PER_SECOND = 60
const CYCLE_SAMPLES = 32
/** The agent moves above this speed (m/s), and runs above the geometric mean of its kind's walk and run speeds. */
const MOVING = 0.15
/** Bodies whose marks are kept, the last ones hurt. */
const MARKED_BODIES = 512
const NO_MARKS: readonly SkinMark[] = []
// a standing body starts to walk only above this: pressed at the edge of its reach its speed swings across `MOVING`, and it must not flip between the rest and the walk
const SETTING_OFF = 0.35
const WHOLE_FEET = [0, 0] as const
const FALL_SIDE_NAMES = ['back', 'left', 'right', 'front'] as const
/** Design value: seconds a spine folded back takes to spring straight once the body is knocked out of its way up. */
const UNFOLD_SECONDS = 0.12
const MIN_RATE = 0.4
const MAX_RATE = 2
/** Design values, no source: the band between the walk and the run (m/s, half on each side of the mean of their speeds), the spread of an agent's cadence around its rate (±), the step a
 * strike takes past the fist's reach (m) and how much farther the target goes before the strike ends (m). */
export const GAIT_BAND = 0.3
export const RATE_SPREAD = 0.08
/** Design value: how far the fingers close as it drags itself by its hands (they claw at the floor), as a share of a hand hanging. */
const CRAWL_CURL = 0.8
/** Design value: the same of a body that falls, lies or strikes. */
const LYING_CURL = 0.75
export const STRIKE_STEP = 0.3
const STRIKE_LEAVE = 0.5
/** Design value, no source: a corpse's fall plays at its own pace, this much faster or slower (±) by its identity. */
const CORPSE_PACE_SPREAD = 0.15
/** Seconds over which the weight of a body that a round jerks passes from foot to foot. */
const LOAD_SECONDS = 0.1
/**
 * Design values, no source: a fall begins where the pelvis has sunk under `OFF_BALANCE` of its standing height (before it, a body still upright, which a body that dies running is not; it is where
 * the crowd's own tracks of a fall begin, `skeleton.KNOCKOUT_BODIES`), the dead's nearly from its start (`DEAD_OFF_BALANCE`: they shuffle, and from further down their head would jump), and the
 * trunk lands when the pelvis is under `LANDED` of it. A body that dies moving slides on to where the crowd says it lies (`corpsePlaceAt`, the crowd's `corpseLandingSeconds`).
 */
const OFF_BALANCE = 0.9
const DEAD_OFF_BALANCE = 0.985
const LANDED = 0.4
/** The motion of a fall is read this often to hold it to gravity (`fallTimesOf`). */
const FALL_READS_PER_SECOND = 240
/** How fast it may come down while it is not under its standing height yet, m/s (design value): the first of the fall lifts it by a millimetre. */
const SETS_OFF = 0.04
/** The most a limp hand goes in a fall, m/s (design value: a free fall from the shoulder arrives at 5). */
const LIMP_HAND_SPEED = 6

/** The seconds of a fall table at which the body is off balance and at which its trunk lands (under `offBalance` of its standing height, and `LANDED`), read from its pelvis. */
const fallMarksOf = (skeleton: pure.Skeleton, table: Table, offBalance: number): { readonly start: number; readonly landed: number } => {
  const pelvis = skeleton.index.get('pelvis')!
  const n = table.frames.length
  const standing = table.frames[0]!.position[pelvis * 3 + 1]!
  const at = (k: number): number => (k / Math.max(1, n - 1)) * table.duration
  let start = -1
  let landed = table.duration
  for (let k = 0; k < n; k++) {
    const y = table.frames[k]!.position[pelvis * 3 + 1]!
    if (start < 0 && y < standing * offBalance) start = at(k)
    if (y < standing * LANDED) {
      landed = at(k)
      break
    }
  }
  return { start: Math.max(0, start), landed }
}

/** The salts of the draws by identity (the drawing's own: `unit` of game-crowd, never the crowd's stream). */
const SALT = { PHASE: 0x9a5e1, RATE: 0x7a7e2, STRIKE: 0x5b1c3, PACE: 0xc0a5e, FED: 0xfed01, GAIT: 0x6a175 } as const
/** The agents that leave their row in a frame remembered (a death, a removal: the last agent takes the row). */
const LEAVERS = 128

const NO_CLIP = 0
const RISE_CLIP = 6
const THROWN_CLIP = 8
const CLIP_NAMES = ['none', 'idle', 'walk', 'run', 'strike', 'fall', 'rise', 'dead', 'thrown', 'crawl', 'limp_left', 'limp_right', 'reach', 'over', 'turning', 'feeding', 'roll', 'lunge', 'charge', 'brake', 'climb'] as const
const FADE_DONE = 1e9
/**
 * How the change into a knockout goes on (`1 - (1 - u)^LIMP_EASE`): most of it at once, as the tone goes, and less as the fall picks its speed up. Eased in as the other changes are, the legs of
 * the run held the body upright 0.13 s after its death. Design value, no source: at 2 the feet jump in the first frame.
 */
const LIMP_EASE = 1.5
/** Seconds in which what a dead body does by itself comes back after a clip that has none of it. */
/** A run is over sooner than a walk: how much faster it goes through the ways of running (design value). */
const RUN_MEDLEY_PACE = 1.7
const LIFE_IN = 0.6
/** Seconds a body thrown takes to go loose, and the ones before the landing in which it is let down to how it lies. */
const LIMP_IN = 0.12
const LIMP_OUT = 0.3
/** The bite of one that crawls: where it starts (m, middle to middle), a lunge's seconds and its angles (radians; under 0 up). Design values, no source. */
const CRAWL_BITE = { within: 1.15, seconds: 0.9, ease: 0.3, lift: -0.45, lunge: 0.4, jaw: 0.5, reach: -0.5, pull: -0.35 } as const
type ClipCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20
const REACH_CLIP = 12
/** Folding over a low wall (`store.over`). */
const OVER_CLIP = 13
/** A person that died of a bite becoming one of them where it lies (`undeadTurningOf`). */
const TURNING_CLIP = 14
const RUN_CLIP = 3
/** Seconds in which one that sets off at a run begins to lose its balance, and in which it has it again. */
const UNSTEADY_SECONDS = 0.3
const FEEDING_CLIP = 15
const ROLL_CLIP = 16
const LUNGE_CLIP = 17
/** Whether that clip has a body going down or lying: the knockout's fall, or the way down of one that turns. */
const isFalling = (clip: number): boolean => clip === 5 || clip === TURNING_CLIP
/** The last strides of one that charges, the shoulder first (a run), and its two steps to a stop. */
/** Metres up from which on a body that goes over a wall falls from there. */
const DROPS_FROM = 0.6
/** How soon it gets there, one a second: a critically damped spring. */
const HEAP_SPRING = 14
const CHARGE_CLIP = 18
const BRAKE_CLIP = 19
/** At the foot of a wall or on the others' backs (`pile-climb.ts`). */
const CLIMB_CLIP = 20
/** Metres the hips are under those of a body on its feet from which a fall begins lower down. */
const LOW_BY = 0.15
/** The place of the hurled fall among `Kind.rolls`, after the four sides. */
const HURLED_ROLL = 4
const isGait = (code: ClipCode): boolean => code === 2 || code === 3 || code === 10 || code === 11 || code === REACH_CLIP || code === CHARGE_CLIP
/** Design values, no source: a dead body lifts its arms at its prey from here, and lets them down past there, metres. */
const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** Metres off the floor that nobody sees. */
const ON_FLOOR_WITHIN = 0.001
/** Seconds in which a body that bites stops swaying. */
const BITES_STILL = 0.3
/** Metres between two frames that make an edge and not a slope, and the time in which a body is up on it. */
const STEP_EDGE = 0.02
const STEP_SECONDS = 0.09
/** Times the pace of the clip a dead body falls at, drawn anew each time. Design values, no source. */
const FALL_PACE = { slow: 0.72, fast: 1.45 } as const
const REACH_FROM = 3.2
const REACH_LEAVE = 4.4
/** The walks of `UNDEAD_WALKS` per side that drags: three with the arms down, then three that reach. */
const WALKS_PER_SIDE = 6
/** The runs of `UNDEAD_RUNS` per side that falls short. */
const RUNS_PER_SIDE = pure.UNDEAD_RUNS.length / 2
/** Of ten bodies: five let both arms hang; four of ten that reach do it with both. */
const firstArmsShare = (reaching: boolean): number => (reaching ? 0.4 : 0.5)

/** A clip sampled for one body: its posed skeletons from 0 to `duration` (a cycle: the last sample is the first's neighbour). */
/** Who a new body is (`HordeLook.cast`) and how it was seen till now: posed as another drawing had it, at that place. */
export type HordeArrival = { readonly cast: string; readonly posed: pure.PosedSkeleton; readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; /** The civilian it was: its wounds go over to it. */ readonly was?: HordeCivilian; /** Seconds in which the dead look comes over it (default none: it has it at once). One of a cast at a time. */ readonly turnsIn?: number }
export type HordeBite = { readonly hold: pure.BiteHold; readonly moment: 'hold' | 'bite' | 'tear' }
type BiteTables = Readonly<Record<keyof pure.BiteFrames, Table>>
type Table = {
  readonly frames: readonly pure.MixablePose[]
  readonly duration: number
  readonly cyclic: boolean
  /** A fall's: the second the body is off balance (it starts there: a body that dies or is knocked down while moving is already going) and the second its trunk lands. */
  readonly start?: number
  readonly landed?: number
  readonly contact?: number
}

type Kind = {
  readonly look: HordeLook
  readonly skeleton: pure.Skeleton
  readonly crowdLook: CrowdLook
  /** Its look at each infection age; they share a bake. */
  readonly stages: readonly CrowdLook[]
  /** The dead's walks: per side that drags, the ones with the arms down and the ones that reach for the prey. */
  readonly walks: Table[]
  /** The runs of a dead body (`UNDEAD_RUNS`), each at the speed its own feet go. */
  runs: (Table & { readonly speed: number })[]
  idle: Table | null
  walk: Table | null
  walkLimpLeft: Table | null
  walkLimpRight: Table | null
  run: Table | null
  crawl: Table | null
  strikes: Table[]
  /** A knockout's fall and get-up per side (`SIDES`); `fall` the back one, there once any is. */
  readonly falls: (Table | null)[]
  /** Over a low wall. */
  /** By way (`skeleton.OVER_WALL_WAYS`). */
  over: readonly Table[]
  /** What the last seconds of its death are, of one of the cast (`HordeArrival.turnsIn`). */
  turning: Table | null
  /** On its knees over one that lies there, one hand digging or the other. */
  feeding: readonly Table[]
  /** Off the one leg and off the other. */
  lunges: readonly Table[]
  /** By the leg that falls short (`UNDEAD_CHARGES`), and the stop after it. */
  charges: (Table & { readonly speed: number })[]
  brakes: readonly Table[]
  /** By way (`CLIMB_WAYS`), then mirrored. */
  climbs: readonly Table[]
  /** A hard fall and what it rolls on to, per side, and last the one hurled onto its back (`skeleton.UNDEAD_ROLLS`). */
  readonly rolls: (Table | null)[]
  /** The ways it gives way when a round switches it off (`skeleton.UNDEAD_DROPS`). */
  drops: readonly Table[]
  readonly rises: (Table | null)[]
  fall: Table | null
  /** Lying face down (one pose), once its keys are back. */
  prone: pure.MixablePose | null
  /** The ways a dead body stands: each keeps one for life. */
  stances: readonly pure.MixablePose[]
  /** How the twisted among them stand and get up (`UNDEAD_TWISTED`). */
  twistedStances: readonly pure.MixablePose[]
  /** By the side it lies on and the way it gets up (`store.riseWay`, from 1 on). */
  otherRises: (readonly (Table | null)[])[]
  /** The target's distance (squared) the strike begins and ends at. */
  strikeEnter2: number
  strikeLeave2: number
  walkSpeed: number
  /** The natural speeds of the limps (the bad leg the left, the right) and of the crawl. */
  limpSpeeds: [number, number]
  crawlSpeed: number
  runSpeed: number
  ready: boolean
}

type Placed = { x: number; y: number; z: number; yaw: number }

/** The way the blow of a knockout's fall goes, by its clip: the back one's for a clip of no side. */
const fallDirectionOf = (clip: string): readonly [number, number] => SIDE_DIRECTION[SIDES.find((side) => pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[side] })?.down === clip) ?? 'back']

/**
 * The knockout of ground clip `animation` as the SDK moves it (`fallMotionOf`, the player's own: the joints in sequence, the descent accelerating, the rebound), from its start until it lies still,
 * held to gravity: where the motion takes the pelvis or the head down faster than a free fall from its standing height would be going there, it takes the time the free fall takes. A limp body is not
 * thrown at the floor.
 */
export const sampleFall = (skeleton: pure.Skeleton, animation: pure.ground.GroundAnimation, direction: readonly [number, number] = fallDirectionOf(animation.id), handCurl = 0): Table => {
  const motion = pure.fallMotionOf(skeleton, pure.fallOf(skeleton, { cause: HORDE_CLIPS.fall.cause, direction, energy: 1 })!)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const { volume } = pure.ground.groundOf(skeleton)
  const read = (seconds: number): void => {
    const placeAt = motion.sample(seconds, pose)
    pure.slackHands(skeleton, pose, handCurl, handCurl)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, animation, placeAt, posed)
  }
  const falling = ['pelvis', 'head'].map((joint) => skeleton.index.get(joint)! * 3 + 1)
  read(0)
  const standing = falling.map((slot) => posed.position[slot]!)
  const last = [...standing]
  const hands = ['wristL', 'wristR'].map((joint) => skeleton.index.get(joint)! * 3)
  const before = Float64Array.from(posed.position)
  const reads = Math.ceil(motion.settle * FALL_READS_PER_SECOND)
  // the second of the fall each read of the motion comes at
  const times = new Float64Array(reads + 1)
  for (let k = 1; k <= reads; k++) {
    read((k / reads) * motion.settle)
    let step = motion.settle / reads
    falling.forEach((slot, n) => {
      const y = posed.position[slot]!
      const dropped = standing[n]! - (y + last[n]!) / 2
      if (y < last[n]!) step = Math.max(step, (last[n]! - y) / Math.max(SETS_OFF, Math.sqrt(2 * CROWD_DEFAULTS.numbers.gravity * Math.max(0, dropped))))
      last[n] = y
    })
    for (const h of hands) step = Math.max(step, Math.hypot(posed.position[h]! - before[h]!, posed.position[h + 1]! - before[h + 1]!, posed.position[h + 2]! - before[h + 2]!) / LIMP_HAND_SPEED)
    before.set(posed.position)
    times[k] = times[k - 1]! + step
  }
  const duration = times[reads]!
  const steps = Math.ceil(duration * FALL_SAMPLES_PER_SECOND)
  let k = 1
  const frames = Array.from({ length: steps + 1 }, (_, n) => {
    const t = (n / steps) * duration
    while (k < reads && times[k]! < t) k++
    const way = Math.min(1, (t - times[k - 1]!) / (times[k]! - times[k - 1]!))
    read(((k - 1 + way) / reads) * motion.settle)
    return pure.mixablePoseOf(skeleton, posed)
  })
  return { frames, duration, cyclic: false }
}

/** A clip of the catalogue sampled for `skeleton`: `samples` evenly over its duration (a ground clip placed on the floor by its frame). */
export const sampleClip = (skeleton: pure.Skeleton, animation: pure.BodyAnimation | pure.ground.GroundAnimation, samples: number, cyclic: boolean, handCurl = 0): Table => {
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const isGround = pure.ground.isGroundAnimation(animation)
  const volume = isGround ? pure.ground.groundOf(skeleton).volume : null
  const frames: pure.MixablePose[] = []
  const last = cyclic ? samples : samples - 1
  for (let k = 0; k < samples; k++) {
    const t = Math.min(animation.duration - 1e-6, (k / Math.max(1, last)) * animation.duration)
    pure.samplePose(compiled, t, pose)
    pure.slackHands(skeleton, pose, handCurl, handCurl)
    if (isGround && volume) {
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(volume, animation, t, posed)
    } else pure.poseSkeleton(skeleton, pose, posed, pure.standOf(compiled.sequence))
    frames.push(pure.mixablePoseOf(skeleton, posed))
  }
  return { frames, duration: animation.duration, cyclic }
}

/** The reach of a strike clip (m): the farthest a wrist goes from the body's place on the floor plane over the clip. */
export const strikeReachOf = (skeleton: pure.Skeleton, table: Table): number => {
  const wrists = [skeleton.index.get('wristR')!, skeleton.index.get('wristL')!]
  let reach = 0
  for (const frame of table.frames) for (const w of wrists) reach = Math.max(reach, Math.hypot(frame.position[w * 3]!, frame.position[w * 3 + 2]!))
  return reach
}
/** The target's distance (m) a strike begins at: its fist's reach and a step (`STRIKE_STEP`). */
export const strikeEnterOf = (reach: number): number => reach + STRIKE_STEP

const TURN = 2 * Math.PI
/** Seconds until a body at height `y` going up at `vy` is on the floor (the crowd's flight: gravity alone). */
const secondsToLand = (y: number, vy: number): number => {
  const g = CROWD_DEFAULTS.numbers.gravity
  return (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, y))) / g
}

/**
 * Design values, no source: a body that dies getting up goes limp from the pose it had. Its pelvis falls freely; its limbs unfold over `LIMP_UNFOLD` s more, and wait up to `LIMP_ROLL` s (a
 * quarter turn or more of roll) while it rolls over, as limbs unfolded under it would push it up.
 */
const LIMP_UNFOLD = 0.3
const LIMP_ROLL = 0.2

/**
 * The second of `fall` a corpse begins at, by how it died (`Corpse.balance`): on its feet, off balance; already down, as far into the fall as it was; from a flight, lying. A dead body never
 * comes up to go down.
 */
const corpseStartOf = (fall: Table, data: Corpse): number => {
  const start = fall.start ?? 0
  if (data.balance === BALANCE.FALLEN) return start + (data.balanceSeconds ?? 0)
  return data.balance === BALANCE.THROWN || data.balance === BALANCE.GETTING_UP ? fall.duration : start
}

const copyPose = (from: pure.MixablePose, to: pure.MixablePose): void => {
  to.position.set(from.position)
  to.orientation.set(from.orientation)
  to.angles.set(from.angles)
  to.low = from.low
}

const copyPlace = (from: Placed, to: Placed): void => {
  to.x = from.x
  to.y = from.y
  to.z = from.z
  to.yaw = from.yaw
}

/** `pose`, drawn at `was`, as the same body in the world drawn at `now`. */
const seenFrom = (skeleton: pure.Skeleton, pose: pure.MixablePose, was: Placed, now: Placed): void => {
  const c = Math.cos(now.yaw)
  const s = Math.sin(now.yaw)
  const dx = was.x - now.x
  const dz = was.z - now.z
  pure.movePose(skeleton, pose, c * dx - s * dz, was.y - now.y, s * dx + c * dz, was.yaw - now.yaw)
}

/** `pose` if it has room for `skeleton`'s bones, else a new one (made once per row, never per frame). */
const fitted = (pose: pure.MixablePose | null, skeleton: pure.Skeleton): pure.MixablePose => (pose && pose.position.length === skeleton.count * 3 && pose.angles.length === skeleton.poseSize ? pose : pure.createMixablePose(skeleton))

/** A hit a body still gives under. */
type Struck = { readonly flinch: number[]; seconds: number; readonly pose: pure.MixablePose }
/** Metres up to the middle of a body on its feet, and how far from there any of it is. */
const STANDING_MIDDLE = 0.9
const STANDING_REACH = 1.25
/** A stable 32-bit identity of a name (FNV-1a, then the crowd's `mix32`): a civilian's, made once when it is first drawn. */
const identityOfName = (name: string): number => {
  let hash = 0x811c9dc5
  for (let k = 0; k < name.length; k++) hash = Math.imul(hash ^ name.charCodeAt(k), 0x01000193)
  return mix32(hash >>> 0)
}

/** The strike of the kind an agent throws (the cross or the jab), by its identity. */
const strikeOf = (identity: number, kind: Kind): number => Math.floor(unit(identity, 0, SALT.STRIKE) * kind.strikes.length) % kind.strikes.length

/** Whether this arm is still present and can bear or swing; a broken arm remains drawn, but cannot strike. */
const armCanStrike = (store: CrowdStore, i: number, side: 'L' | 'R'): boolean => {
  const at = i * 2 + (side === 'L' ? 0 : 1)
  const missing = side === 'L' ? MISSING.ARM_L | MISSING.ARM_L_BROKEN : MISSING.ARM_R | MISSING.ARM_R_BROKEN
  return store.armHp[at]! > 0 && (store.missing[i]! & missing) === 0
}

/** Choose the healthier arm, with the same tie break as the simulation. */
const attackSideOf = (store: CrowdStore, i: number): 'L' | 'R' | null => {
  const left = armCanStrike(store, i, 'L')
  const right = armCanStrike(store, i, 'R')
  if (!left) return right ? 'R' : null
  if (!right) return 'L'
  const l = store.armHp[i * 2]!
  const r = store.armHp[i * 2 + 1]!
  return l >= r ? 'L' : 'R'
}

/** The kit's strike order is right cross, then left jab. A surviving arm always gets its own authored clip. */
const strikeForSide = (side: 'L' | 'R', kind: Kind): number => {
  const wanted = side === 'L' ? 1 : 0
  return wanted < kind.strikes.length ? wanted : 0
}

/** The two samples of `table` either side of `t` seconds and how far it is from the first to the second (a cycle wraps, a clip once holds its last). */
const BETWEEN = { at: 0, next: 0, way: 0 }
const between = (table: Table, t: number): typeof BETWEEN => {
  const n = table.frames.length
  const u = table.cyclic ? ((((t / table.duration) % 1) + 1) % 1) * n : Math.min(1, Math.max(0, t / table.duration)) * (n - 1)
  const at = Math.min(n - 1, Math.floor(u))
  BETWEEN.at = at
  BETWEEN.next = at + 1 < n ? at + 1 : table.cyclic ? 0 : at
  BETWEEN.way = BETWEEN.next === at ? 0 : u - at
  return BETWEEN
}

/** The sample of `table` nearest to `t` seconds. */
const frameAt = (table: Table, t: number): pure.MixablePose => {
  const { at, next, way } = between(table, t)
  return table.frames[way < 0.5 ? at : next]!
}

/** Under this share of a step the pose is the sample itself (the held end of a clip is one object: a body that lies still is not written again). */
const ON_A_SAMPLE = 1e-4

/**
 * The pose of `table` at `t` seconds, in `out` unless it falls on a sample. The samples are 1/30 s apart and a frame is shorter: read one by one a limb stood still for two frames and then
 * jumped (30 cm at a bite's wrist). Mixed at the joints (`mixPoses`): about 13 us a body, so only the ones near enough for it to be seen ask for it.
 */
export const poseAt = (skeleton: pure.Skeleton, table: Table, t: number, out: pure.MixablePose): pure.MixablePose => {
  const { at, next, way } = between(table, t)
  const [a, b] = [table.frames[at]!, table.frames[next]!]
  if (way < ON_A_SAMPLE) return a
  if (way > 1 - ON_A_SAMPLE) return b
  pure.mixPoses(skeleton, a, b, way, out)
  return out
}

/** A walk with one leg guarding its load: shorten its hip swing, keep its knee nearly straight and shift the trunk over the sound side. */
const limpWalkOf = (skeleton: pure.Skeleton, walk: Table, side: 'L' | 'R'): Table => {
  const slotOf = (joint: string, axis: string): number => {
    const index = skeleton.index.get(joint)
    if (index === undefined) return -1
    const axisIndex = skeleton.defs[index]!.axes.findIndex((entry) => entry.name === axis)
    return axisIndex < 0 ? -1 : skeleton.slot[index]! + axisIndex
  }
  const hip = slotOf(`hip${side}`, 'flexion')
  const knee = slotOf(`knee${side}`, 'flexion')
  const trunk = slotOf('pelvis', 'lateralFlexion')
  const posed = pure.createPosedSkeleton(skeleton)
  const frames = walk.frames.map((frame) => {
    const angles = Float64Array.from(frame.angles)
    if (hip >= 0) angles[hip] = angles[hip]! * 0.3
    if (knee >= 0) angles[knee] = angles[knee]! * 0.05
    if (trunk >= 0) angles[trunk] = angles[trunk]! + (side === 'L' ? -4 : 4)
    pure.poseSkeleton(skeleton, angles, posed)
    return pure.mixablePoseOf(skeleton, posed)
  })
  return { ...walk, frames }
}

/** The kind of body of an agent or its corpse: a function of its height (spawned once, kept by the corpse). */
export const hordeKindOf = (height: number, kinds: number): number => (kinds <= 1 ? 0 : Math.floor(Math.abs(height) * 9973) % kinds)

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** The horde drawn as mannequins (see the file's note). */
export const createMannequinHorde = (options: MannequinHordeOptions): MannequinHorde => {
  const { THREE, scene, crowd } = options
  const looks = options.looks && options.looks.length > 0 ? options.looks : PLAIN_HORDE_LOOKS
  const drawDistance = options.drawDistance ?? 90
  const nearAll = options.nearAll ?? 6
  const fullRate = options.fullRate ?? 25
  const farEvery = Math.max(1, Math.round(options.farEvery ?? 3))
  const solve = options.solve
  const gpu: MannequinCrowd = createMannequinCrowd(THREE, () => scene, { ...(options.castShadow ? { castShadow: true } : {}), ...(solve ? { solve } : {}), ...(options.maxRows !== undefined ? { maxRows: options.maxRows } : {}), ...(options.fullBudget !== undefined ? { fullBudget: options.fullBudget } : {}) })
  let alive = true
  const undead = crowd.pack?.types.some(type => type.traits?.limbCombat) ?? false
  const walkId = undead ? UNDEAD_CLIPS.walk : HORDE_CLIPS.walk
  const strikeIds: readonly string[] = undead ? [UNDEAD_CLIPS.bite] : HORDE_CLIPS.strikes
  const runFrom = (kind: Kind, isLiving = false): number => undead && !isLiving ? UNDEAD_RUN_FROM : Math.sqrt(kind.walkSpeed * kind.runSpeed)
  const skeletons = new Map<string, pure.Skeleton>()
  const kindOf = (look: HordeLook): Kind => {
    const body = `${look.sex}|${look.stature ?? ''}|${look.build ?? ''}|${look.age ?? ''}|${look.muscularity ?? ''}`
    let skeleton = skeletons.get(body)
    if (!skeleton) skeletons.set(body, (skeleton = hordeSkeletonOf(look)))
    const animationOf = animationsFor(skeleton)
    const extra = strikeIds.flatMap((id) => {
      const animation = animationOf(id)
      return animation ? [pure.compileSequence(skeleton, animation)] : []
    })
    const crowdLook: CrowdLook = { hair: look.hair ?? defaultHairOf({ sex: look.sex, age: 30 }), ...(look.colors ? { colors: look.colors } : {}), ...(look.clothes ? { clothes: look.clothes } : {}), ...(look.coverJoints ? { coverJoints: look.coverJoints } : {}), ...(look.decay ? { decay: look.decay } : {}), ...(look.wear ? { wear: look.wear } : {}), extra }
    // the strike's reach is measured once its clips are sampled (`sampleKind`), before the kind is ready
    return { look, skeleton, crowdLook, stages: (look.stages ?? []).map((decay) => ({ ...crowdLook, decay })), walks: [], runs: [], charges: [], brakes: [], climbs: [], idle: null, walk: null, walkLimpLeft: null, walkLimpRight: null, run: null, crawl: null, strikes: [], falls: [null, null, null, null], rolls: [null, null, null, null, null], drops: [], over: [], turning: null, feeding: [], lunges: [], rises: [null, null, null, null], fall: null, prone: null, stances: [], twistedStances: [], otherRises: [[], [], [], []], strikeEnter2: 0, strikeLeave2: 0, walkSpeed: 1, limpSpeeds: [1, 1], crawlSpeed: 0.4, runSpeed: 2.4, ready: false }
  }
  const kinds: Kind[] = looks.map(kindOf)
  /** The kinds of each outfit of the pack that has looks of its own, and of everyone else. */
  const plain = kinds.flatMap((kind, k) => (kind.look.outfit === undefined && kind.look.cast === undefined ? [k] : []))
  const anyone = plain.length > 0 ? plain : kinds.map((_, k) => k)
  const byOutfit = (crowd.pack?.outfits ?? []).map(({ id }) => kinds.flatMap((kind, k) => (kind.look.outfit === id ? [k] : [])))
  const arrivals = new Map<number, { readonly kind: number; arrival: HordeArrival | null; readonly turnsIn: number; seconds: number }>()
  const lookIndex = (height: number, id: number | undefined, outfit: number | undefined): number => {
    const arrived = id === undefined || arrivals.size === 0 ? undefined : arrivals.get(id)
    if (arrived) return arrived.kind
    const own = outfit === undefined ? undefined : byOutfit[outfit]
    const among = own && own.length > 0 ? own : anyone
    return among[options.lookByIdentity && id !== undefined ? mix32(id) % among.length : hordeKindOf(height, among.length)]!
  }
  // An injured arm sags towards rest. Keep table samples immutable and reuse the FK scratch of its kind.
  const armWriters = kinds.map(({ skeleton }) => {
    const posed = pure.createPosedSkeleton(skeleton)
    const arms = ['L', 'R'].map((side) => ['shoulder', 'elbow', 'forearm', 'wrist'].map((base) => skeleton.index.get(base + side)!))
    return (pose: pure.MixablePose, out: pure.MixablePose, left: number, right: number): pure.MixablePose => {
      out.angles.set(pose.angles)
      for (let side = 0; side < 2; side++) {
        const hp = side === 0 ? left : right
        if (hp > 0.5) continue
        const tone = Math.max(0, hp)
        for (const j of arms[side]!) {
          for (let k = 0; k < skeleton.slotCount[j]!; k++) out.angles[skeleton.slot[j]! + k]! *= tone
        }
      }
      pure.poseSkeleton(skeleton, out.angles, posed, false)
      out.position.set(posed.position)
      out.orientation.set(posed.orientation)
      out.low = pose.low
      return out
    }
  })
  // A shortened thigh drags outwards behind the hip instead of planting a missing knee. Rotate
  // the chain in the ground plane, so the planted hands and the height of the skin stay unchanged.
  const dragThigh = kinds.map(({ skeleton }) => {
    const chains = ['L', 'R'].map((side) => ['hip', 'knee', 'ankle', 'toes'].map((name) => skeleton.index.get(name + side)!))
    return (pose: pure.MixablePose, missing: number, phase: number, blend: number): void => {
      const p = pose.position, q = pose.orientation
      for (let side = 0; side < 2; side++) {
        if (!(missing & (side ? MISSING.LEG_R : MISSING.LEG_L))) continue
        const chain = chains[side]!
        const hip = chain[0]! * 3
        const angle = blend * (side ? 1 : -1) * (0.18 + 0.11 * Math.sin(phase + side * Math.PI))
        const c = Math.cos(angle), s = Math.sin(angle)
        const a = Math.cos(angle / 2), b = Math.sin(angle / 2)
        for (const j of chain) {
          const x = p[j * 3]! - p[hip]!, z = p[j * 3 + 2]! - p[hip + 2]!
          p[j * 3] = p[hip]! + c * x + s * z
          p[j * 3 + 2] = p[hip + 2]! - s * x + c * z
          const o = j * 4
          const u = q[o]!, v = q[o + 1]!, w = q[o + 2]!, r = q[o + 3]!
          q[o] = a * u + b * w
          q[o + 1] = a * v + b * r
          q[o + 2] = a * w - b * u
          q[o + 3] = a * r - b * v
        }
      }
    }
  })
  // One that crawls bites what it reaches, a leg: the neck lifts and lunges, the jaw works and one hand has the ankle while the other holds the floor. Written over the crawl as it lies.
  const lives = kinds.map(({ skeleton }) => pure.createUndeadLife(skeleton))
  const crawlBite = kinds.map(({ skeleton }) => {
    const chainOf = (id: string): number[] => {
      const root = skeleton.index.get(id)!
      const chain = [root]
      for (let j = root + 1; j < skeleton.count; j++) if (chain.includes(skeleton.parent[j]!)) chain.push(j)
      return chain
    }
    const [neck, head, jaw, armL, armR, foreL, foreR] = ['neck', 'head', 'jaw', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR'].map(chainOf) as [number[], number[], number[], number[], number[], number[], number[]]
    /** Turns a chain about its first joint by `angle` round the floor's way across the body (x: over 0, what points ahead goes down). */
    const pitch = (pose: pure.MixablePose, chain: readonly number[], angle: number): void => {
      const p = pose.position, q = pose.orientation
      const [oy, oz] = [p[chain[0]! * 3 + 1]!, p[chain[0]! * 3 + 2]!]
      const c = Math.cos(angle), s = Math.sin(angle), a = Math.cos(angle / 2), b = Math.sin(angle / 2)
      for (const j of chain) {
        const y = p[j * 3 + 1]! - oy, z = p[j * 3 + 2]! - oz
        p[j * 3 + 1] = oy + c * y - s * z
        p[j * 3 + 2] = oz + s * y + c * z
        const o = j * 4, u = q[o]!, v = q[o + 1]!, w = q[o + 2]!, r = q[o + 3]!
        q[o] = a * u + b * r
        q[o + 1] = a * v - b * w
        q[o + 2] = a * w + b * v
        q[o + 3] = a * r - b * u
      }
    }
    return (pose: pure.MixablePose, side: 0 | 1, seconds: number, weight: number): void => {
      const beat = 0.5 - 0.5 * Math.cos((seconds / CRAWL_BITE.seconds) * TURN)
      pitch(pose, neck, weight * (CRAWL_BITE.lift + CRAWL_BITE.lunge * beat))
      pitch(pose, head, weight * CRAWL_BITE.lunge * (beat - 0.4))
      // open on the way in, shut at the end of the lunge
      pitch(pose, jaw, weight * CRAWL_BITE.jaw * Math.max(0, Math.sin((seconds / CRAWL_BITE.seconds) * TURN)))
      pitch(pose, side === 0 ? armL : armR, weight * CRAWL_BITE.reach)
      pitch(pose, side === 0 ? foreL : foreR, weight * CRAWL_BITE.pull * beat)
    }
  })
  const volumeWriters = kinds.map((kind) => mannequinVolumes(kind.skeleton))
  /** The region of a crowd's body each joint moves (`Region`), and which joints are the jaw's. */
  const regionsFor = (skeleton: pure.Skeleton) => {
    const roots: Readonly<Record<string, Region>> = { head: 0, shoulderL: 2, shoulderR: 3, hipL: 4, hipR: 5 }
    const region = new Uint8Array(skeleton.count)
    const isJaw = new Uint8Array(skeleton.count)
    for (let j = 0; j < skeleton.count; j++) {
      const parent = skeleton.parent[j]!
      region[j] = roots[skeleton.defs[j]!.id] ?? (parent >= 0 ? region[parent]! : 1)
      isJaw[j] = skeleton.defs[j]!.id === 'jaw' || (parent >= 0 && isJaw[parent]) ? 1 : 0
    }
    return { region, isJaw, segment: limbSegmentsOf(skeleton), tear: chestTearOf(skeleton) }
  }
  const regionsOf = kinds.map(({ skeleton }) => regionsFor(skeleton))
  /** How a body gives where a ray hits it, turned to its `yaw`. */
  const struckBy = (region: Region, ray: MarkRay, yaw: number, share: number, isNumb: boolean, pose: pure.MixablePose): Struck => {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const flinch = new Array<number>(pure.FLINCH_SIZE).fill(0)
    pure.hitFlinch(flinch, 0, { region, x: c * ray.direction[0] - s * ray.direction[2], z: s * ray.direction[0] + c * ray.direction[2], twist: 0, side: 1, isNumb, share })
    return { flinch, seconds: 0, pose }
  }
  /** How near the tear of a side of the chest a hit is on that side already, metres. */
  const CHEST_MIDDLE = 0.02
  const skinHit = (body: CrowdBody, regions: ReturnType<typeof regionsFor>, origin: Vec3, direction: Vec3): (CrowdBodyHit & { readonly point: Vec3 }) | null => {
    const hit = gpu.restHitOf(body, { origin, direction, radius: 0 })
    if (!hit) return null
    const { region, isJaw, segment, tear } = regions
    const at = region[hit.bone]! as Region
    return { region: at, distance: hit.distance, point: [...hit.point], ...(at === 0 ? { fatalHit: !isJaw[hit.bone] } : {}), ...(at >= 2 ? { segment: segment[hit.bone]! } : at === 1 ? { segment: tear.past(hit.rest[0], hit.rest[1]) < -CHEST_MIDDLE ? 0 : hit.rest[0] > 0 ? 1 : 2 } : {}) }
  }
  /**
   * The eyes a line goes through (1 the left, 2 the right) and whether it misses the brain: from the side it takes them and goes on across the face. `reach`: how near them it is enough to pass
   * (m). The brain is a ball behind and over the eyes, in the head's own turn, and only a line that comes from its side can miss it: from the front an orbit leads into the skull,
   * however far back the head hangs. Design values for an adult's.
   */
  const EYE_REACH = 0.021
  /** How much of a line's way goes from one ear to the other for it to come from the side. */
  const FROM_SIDE = 0.6
  const BRAIN = { up: 0.03, back: 0.085, radius: 0.069 } as const
  const lineWay = new THREE.Vector3(), eyePoint = new THREE.Vector3(), brain = new THREE.Vector3(), headTurn = new THREE.Quaternion()
  const eyesInWay = (k: number, origin: Vec3, direction: Vec3, reach = EYE_REACH): { readonly eyes: number; readonly isFaceOnly: boolean } => {
    const pose = k < 0 ? null : (drawnPoses[k] ?? shown[k])
    const kind = kinds[bodyKind[k]!]
    if (!pose || !kind) return { eyes: 0, isFaceOnly: false }
    const { x, y, z, yaw } = drawnAt[k]!
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    // the line in the body's own frame
    const [ox, oy, oz] = [origin[0] - x, origin[1] - y, origin[2] - z]
    const from = [c * ox - s * oz, oy, s * ox + c * oz] as const
    const way = [c * direction[0] - s * direction[2], direction[1], s * direction[0] + c * direction[2]] as const
    const awayFrom = (point: THREE_NS.Vector3): number => {
      const [px, py, pz] = [point.x - from[0], point.y - from[1], point.z - from[2]]
      const along = px * way[0] + py * way[1] + pz * way[2]
      return Math.sqrt(Math.max(0, px * px + py * py + pz * pz - along * along))
    }
    let eyes = 0
    brain.set(0, 0, 0)
    for (const [bit, id] of [[1, 'eyeL'], [2, 'eyeR']] as const) {
      eyePoint.fromArray(pose.position, kind.skeleton.index.get(id)! * 3)
      brain.addScaledVector(eyePoint, 0.5)
      if (awayFrom(eyePoint) < reach) eyes |= bit
    }
    headTurn.fromArray(pose.orientation, kind.skeleton.index.get('head')! * 4)
    brain.add(eyePoint.set(0, BRAIN.up, -BRAIN.back).applyQuaternion(headTurn))
    const isFromSide = Math.abs(eyePoint.set(1, 0, 0).applyQuaternion(headTurn).dot(lineWay.set(way[0], way[1], way[2]))) > FROM_SIDE
    return { eyes, isFaceOnly: awayFrom(brain) > BRAIN.radius && isFromSide }
  }
  /** A body lies within this of its place, metres: past it from a ray, its skin is not asked. */
  const LYING_REACH = 2.1
  /** One more mark on the skin of whoever `identity` is; the last hurt goes last, the first of the map is the one to forget. */
  const markSkin = (identity: number, body: CrowdBody, mark: SkinMark): void => {
    const list = [...(marksOf.get(identity) ?? []), mark].slice(-MARKS_PER_BODY)
    marksOf.delete(identity)
    marksOf.set(identity, list)
    if (marksOf.size > MARKED_BODIES) marksOf.delete(marksOf.keys().next().value!)
    gpu.setMarks(body, list)
  }
  const civilianKinds: Kind[] = options.civilians ? (options.civilianLooks && options.civilianLooks.length > 0 ? options.civilianLooks : PLAIN_HORDE_LOOKS).map(kindOf) : []
  const civilianRegions = civilianKinds.map(({ skeleton }) => regionsFor(skeleton))
  const civilianBodies = new Map<HordeCivilian, { readonly body: CrowdBody; t: number; seen: number; readonly cadence: number; running: boolean; readonly sampled: pure.MixablePose; acted: { readonly pose: pure.MixablePose; readonly posed: pure.PosedSkeleton; readonly wanted: Float64Array } | null; pose: pure.MixablePose | null; struck: Struck | null }>()
  const civilianMarks = new WeakMap<HordeCivilian, readonly SkinMark[]>()
  /** A person's walk with its action over it, on its soles again. */
  const actedPose = (kind: Kind, action: AvatarActionSource, under: pure.MixablePose, held: { readonly running: boolean; acted: { readonly pose: pure.MixablePose; readonly posed: pure.PosedSkeleton; readonly wanted: Float64Array } | null }, dt: number): pure.MixablePose => {
    const { skeleton } = kind
    const isOnFeet = !held.running
    const { pose, posed, wanted } = (held.acted ??= { pose: pure.createMixablePose(skeleton), posed: pure.createPosedSkeleton(skeleton), wanted: new Float64Array(skeleton.poseSize) })
    wanted.set(under.angles)
    const { weight } = action(wanted, dt)
    for (let k = 0; k < wanted.length; k++) pose.angles[k] = under.angles[k]! + (wanted[k]! - under.angles[k]!) * weight
    pure.poseSkeleton(skeleton, pose.angles, posed, false)
    pose.position.set(posed.position)
    pose.orientation.set(posed.orientation)
    pose.low = under.low
    return isOnFeet ? onFloor(skeleton, pose, 0, pose) : pose
  }

  // per agent (by its index in the store): its body, its kind, its clip and that clip's clock (a gait's: its phase, 0 to 1), whose it is (`identity`), its cadence,
  // the seconds since its clip changed, the pose it showed then (`from`) and the mix it shows during the fade (`mixed`), and what it showed last (`shown`: a sample or its `mixed`)
  const capacity = crowd.store.capacity
  const bodies: (CrowdBody | null)[] = new Array<CrowdBody | null>(capacity).fill(null)
  const bodyKind = new Int16Array(capacity).fill(-1)
  const clip = new Uint8Array(capacity)
  const clipT = new Float32Array(capacity)
  const attackOn = new Uint8Array(capacity)
  const isBiteHeld = new Uint8Array(capacity)
  const runOn = new Uint8Array(capacity)
  const owner = new Uint32Array(capacity)
  const owned = new Uint8Array(capacity)
  const cadence = new Float32Array(capacity)
  const fade = new Float32Array(capacity).fill(FADE_DONE)
  /** Of a dead body: seconds since it got off the floor (less than 0 on the way up) and how many times it did, how much of its own movement shows, and the pose with it. */
  const sinceRise = new Float32Array(capacity).fill(1e3)
  /** The rises each has begun, counted by the clip it plays. */
  const risesDone = new Uint16Array(capacity)
  /** The pose each was last drawn in, its injuries included: what a shot meets. */
  const drawnPoses: (pure.MixablePose | null)[] = Array.from({ length: capacity }, () => null)
  const injured: (pure.MixablePose | null)[] = Array.from({ length: capacity }, () => null)
  /** Degrees the spine of each is folded back, three to a body. */
  const folds = new Float64Array(capacity * 3)
  const foldNow = new Float64Array(3)
  const medleyPose: (pure.MixablePose | null)[] = Array.from({ length: capacity }, () => null)
  const lifeShare = new Float32Array(capacity)
  const alivePose: (pure.MixablePose | null)[] = Array.from({ length: capacity }, () => null)
  let lifeClock = 0
  /** How much of a crawler's bite shows (0 to 1) and its seconds. */
  const biting = new Float32Array(capacity)
  const biteT = new Float32Array(capacity)
  const from: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const mixed: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const shown: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  // the pose of its clip between two samples (`poseAt`)
  const sampled: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  // the pose a body that was hit is drawn in: what it shows (`shown`) with its jerk over it; null while nothing hit it
  const jerked: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const isJerked = new Uint8Array(capacity)
  // the share of a jerked body its left foot carries, eased (`skeleton.flinchLoadOf`)
  const load = new Float64Array(capacity)
  // the bodies that left their row (or their slot of the thrown) this frame: whose, their clip, and the pose they showed
  const leaver = {
    count: 0,
    identity: new Uint32Array(LEAVERS),
    taken: new Uint8Array(LEAVERS),
    pose: new Array<pure.MixablePose | null>(LEAVERS).fill(null),
    clip: new Uint8Array(LEAVERS),
    clipT: new Float32Array(LEAVERS),
    attackOn: new Uint8Array(LEAVERS),
    runOn: new Uint8Array(LEAVERS),
    risesDone: new Uint16Array(LEAVERS),
    sinceRise: new Float32Array(LEAVERS),
    lifeShare: new Float32Array(LEAVERS),
  }
  // where each agent was last drawn (`leaver`: where it was before it left its row)
  const drawnAt = Array.from({ length: capacity }, (): Placed => ({ x: 0, y: 0, z: 0, yaw: 0 }))
  /** The row agent `i` was drawn in, -1 when it is not drawn: a body that dies gives its row of the store to the last one at once, and the drawing follows in the next frame. */
  const drawnRowOf = (i: number): number => {
    const identity = crowd.store.identity[i]!
    const row = owner[i] === identity ? i : owner.indexOf(identity)
    return row >= 0 && bodies[row] ? row : -1
  }
  const [leaverHeaped, leaverPace, leaverOff] = [new Float32Array(LEAVERS), new Float32Array(LEAVERS), new Float32Array(LEAVERS)]
  const leaverCarried = new Uint8Array(LEAVERS)
  const leaverUnsteady = new Float32Array(LEAVERS)
  const leaverWay = new Int8Array(LEAVERS)
  const leaverAt = Array.from({ length: LEAVERS }, (): Placed => ({ x: 0, y: 0, z: 0, yaw: 0 }))
  let lastN = 0
  type CorpseDrawn = {
  /** How high it is drawn for the ones under it. */
  heaped: number
    /** On its way off a wall. */
    isMoving?: boolean
    readonly body: CrowdBody
    readonly kind: number
    seen: number
    readonly side: number
    readonly pace: number
    /** The second of its fall it began at (`corpseStartOf`). */
    readonly start: number
    /** The lying pose a body that died getting up goes limp to (`restOf`, turned to its heading), or null: it falls by its clip. */
    readonly rest: pure.MixablePose | null
    readonly from: pure.MixablePose | null
    readonly mixed: pure.MixablePose | null
    /** Its pose with the jerk of the round it died of (`Corpse.flinch`), or null. */
    readonly jerked: pure.MixablePose | null
    /** Its pose put on the floor (`onFloor`), made the first time it needs it. */
    laid?: pure.MixablePose
    /** The pose of its fall between two samples (`poseAt`). */
    readonly sampled: pure.MixablePose
    /** The share its left foot carries, eased (`skeleton.flinchLoadOf`). */
    load: number
    /** The jerk of the last hit it took lying dead, and for how long. */
    struck: Struck | null
    last: pure.MixablePose | null
    /** Where it was last drawn (the ledger's place and the slide of its death's motion). */
    x: number
    z: number
  }
  const corpseBodies = new Map<number, CorpseDrawn>()
  // per slot of `crowd.thrown`: whose flight it is, for how long it has been drawn, the turn its spin loses over the flight so that it lands flat, and its pose; for a dead body, which has no row
  // in the store, also its GPU body and the change from the pose it died in
  type Flight = { on: boolean; identity: number; seconds: number; pitch: number; roll: number; sampled: pure.MixablePose | null; limp: pure.MixablePose | null; pose: pure.MixablePose | null; body: CrowdBody | null; kind: number; fade: number; from: pure.MixablePose | null; mixed: pure.MixablePose | null; shown: pure.MixablePose | null }
  const thrown = crowd.thrown
  const flights: Flight[] = Array.from({ length: thrown?.size ?? 0 }, () => ({ on: false, identity: 0, seconds: 0, pitch: 0, roll: 0, sampled: null, limp: null, pose: null, body: null, kind: -1, fade: FADE_DONE, from: null, mixed: null, shown: null }))
  // the poses of corpses gone, to the next (a death is an event, not a frame: still, nothing made per death once the pool holds enough)
  const spare: pure.MixablePose[] = []
  const takePose = (skeleton: pure.Skeleton): pure.MixablePose => {
    const pose = spare.pop()
    return fitted(pose ?? null, skeleton)
  }
  const place: Placed = { x: 0, y: 0, z: 0, yaw: 0 }
  /** `place` before the walls moved it (`surroundings.move`). */
  const unmoved: Placed = { x: 0, y: 0, z: 0, yaw: 0 }
  let frameNo = 0
  let drawn = 0

  /** Samples the clips of a kind once it is baked, a clip per macrotask; the fall once its keys are back. */
  /** `isLiving`: a person among them, who walks and runs as people do, whatever the horde is, and strikes nobody. */
  const sampleKind = async (kind: Kind, isLiving = false): Promise<void> => {
    const isDead = undead && !isLiving
    const ownWalk = isLiving ? HORDE_CLIPS.walk : walkId
    const animationOf = animationsFor(kind.skeleton)
    const rest = pure.createPosedSkeleton(kind.skeleton)
    const idle = pure.createPose(kind.skeleton)
    const handCurl = kind.look.handCurl ?? 1
    pure.slackHands(kind.skeleton, idle, handCurl, handCurl)
    pure.poseSkeleton(kind.skeleton, idle, rest)
    kind.idle = { frames: [pure.mixablePoseOf(kind.skeleton, rest)], duration: 1, cyclic: true }
    if (isDead) {
      kind.stances = pure.undeadStancesOf(kind.skeleton)
      kind.twistedStances = pure.undeadTwistedStancesOf(kind.skeleton)
    }
    const gait = (id: string): Table | null => {
      const animation = animationOf(id)
      return animation ? sampleClip(kind.skeleton, animation, CYCLE_SAMPLES, true, handCurl) : null
    }
    await later()
    if (!alive) return
    kind.walk = gait(ownWalk)
    if (kind.walk) {
      kind.walkLimpLeft = (isDead ? gait(UNDEAD_CLIPS.limpLeft) : null) ?? limpWalkOf(kind.skeleton, kind.walk, 'L')
      if (isDead) for (const { id } of pure.UNDEAD_WALKS) {
        await later()
        if (!alive) return
        const table = gait(id)
        if (table) kind.walks.push(table)
      }
      kind.walkLimpRight = (isDead ? gait(UNDEAD_CLIPS.limpRight) : null) ?? limpWalkOf(kind.skeleton, kind.walk, 'R')
    }
    const walkAnimation = animationOf(ownWalk)
    if (walkAnimation) kind.walkSpeed = naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, walkAnimation))
    kind.limpSpeeds = [UNDEAD_CLIPS.limpLeft, UNDEAD_CLIPS.limpRight].map((id) => {
      const animation = isDead ? animationOf(id) : undefined
      return animation ? naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, animation)) : kind.walkSpeed
    }) as [number, number]
    await later()
    if (!alive) return
    kind.run = gait(HORDE_CLIPS.run)
    const runAnimation = animationOf(HORDE_CLIPS.run)
    if (runAnimation) kind.runSpeed = naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, runAnimation))
    if (isDead) for (const { id } of [...pure.UNDEAD_RUNS, ...pure.UNDEAD_CHARGES]) {
      await later()
      if (!alive) return
      const animation = animationOf(id)
      const table = gait(id)
      if (animation && table) (kind.runs.length < 2 * RUNS_PER_SIDE ? kind.runs : kind.charges).push({ ...table, speed: naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, animation)) })
    }
    if (!isLiving) for (const id of strikeIds) {
      await later()
      if (!alive) return
      const animation = animationOf(id)
      if (animation) {
        const table = sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false, LYING_CURL)
        const wristZ = kind.skeleton.index.get(id === 'jab' ? 'wristL' : 'wristR')! * 3 + 2
        let peak = 0
        for (let k = 1; k < table.frames.length; k++) if (table.frames[k]!.position[wristZ]! > table.frames[peak]!.position[wristZ]!) peak = k
        kind.strikes.push({ ...table, contact: id === UNDEAD_CLIPS.bite ? BITE_CONTACT : table.duration * peak / (table.frames.length - 1) })
      }
    }
    const enter = strikeEnterOf(Math.max(0, ...kind.strikes.map((table) => strikeReachOf(kind.skeleton, table))))
    kind.strikeEnter2 = enter * enter
    kind.strikeLeave2 = (enter + STRIKE_LEAVE) ** 2
    kind.ready = true
  }

  /**
   * Asks the keys of a knockout's clips off the frame (a down and an up for each side) and samples each once they are back: the fall as `sampleFall` moves it, the get-up at the
   * clip's own pace.
   */
  const fallOfKind = (kind: Kind): Promise<void> => {
    const animationOf = animationsFor(kind.skeleton)
    const asClip = (animation: pure.ground.GroundAnimation): Table => sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false, LYING_CURL)
    const ground = (id: string, sampleOf: (animation: pure.ground.GroundAnimation) => Table = asClip): Promise<Table | null> =>
      new Promise((resolve) => {
        const sample = (): void => {
          const animation = animationOf(id)
          if (!alive || !animation || !pure.ground.groundKeysReady(kind.skeleton, id)) return resolve(null)
          resolve(pure.ground.isGroundAnimation(animation) ? sampleOf(animation) : null)
        }
        askGroundKeys(kind.skeleton, id, animationOf, solve ?? solveHere, () => alive, sample)
      })
    return Promise.all([
      ground(HORDE_CLIPS.prone).then((table) => void (kind.prone = table?.frames[0] ?? null)),
      ground(HORDE_CLIPS.crawl, (animation) => sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false, CRAWL_CURL)).then((table) => void (kind.crawl = table ? { ...table, cyclic: true } : null)),
      ...SIDES.map(async (side, n) => {
        const clips = pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[side] })
        if (!clips) return
        const down = await ground(clips.down, (animation) => sampleFall(kind.skeleton, animation, SIDE_DIRECTION[side], LYING_CURL))
        kind.falls[n] = down ? { ...down, ...fallMarksOf(kind.skeleton, down, OFF_BALANCE) } : null
        kind.rises[n] = await ground(clips.up)
        if (n === 0) kind.fall = kind.falls[0]!
      }),
    ]).then(() => {
      kind.fall ??= kind.falls.find((table) => table !== null) ?? null
    })
  }

  /** The dead's own way up from each side, and over a low wall: made of the kit's clips once they are in. */
  const riseAsDead = (kind: Kind): void => {
    if (!undead || !alive || !kind.idle) return
    const standing = kind.stances[0] ?? kind.idle.frames[0]!
    if (!kind.prone) return
    // a body with no life in it lies on all that can come down, its head and its legs too
    const prone = (kind.prone = pure.limpFaceDown(kind.skeleton, kind.prone))
    for (const side of [FALL_SIDE.back, FALL_SIDE.left, FALL_SIDE.right]) {
      const fall = kind.falls[side]
      const last = fall?.frames.at(-1)
      if (!fall || !last) continue
      const rest = side === FALL_SIDE.back ? pure.limpFaceUp(kind.skeleton, last) : pure.limpOnSide(kind.skeleton, last, side === FALL_SIDE.left ? 'L' : 'R')
      const limp: Table = { ...fall, frames: pure.limpFallOf(kind.skeleton, fall.frames, rest) }
      kind.falls[side] = { ...limp, ...fallMarksOf(kind.skeleton, limp, DEAD_OFF_BALANCE) }
    }
    kind.fall = kind.falls[FALL_SIDE.back] ?? kind.fall
    const lyingOf = (side: number): pure.MixablePose | undefined => kind.falls[side]?.frames.at(-1)
    const [back, left, right] = [FALL_SIDE.back, FALL_SIDE.left, FALL_SIDE.right].map(lyingOf)
    const duration = pure.knockoutRiseSecondsOf()
    if (undead) kind.lunges = [false, true].map((isMirrored) => ({ ...pure.undeadLungeOf(kind.skeleton, SAMPLES_PER_SECOND, isMirrored), cyclic: false }))
    if (undead) kind.brakes = [false, true].map((isMirrored) => ({ ...pure.undeadBrakeOf(kind.skeleton, SAMPLES_PER_SECOND, isMirrored), cyclic: false }))
    if (undead) kind.climbs = CLIMB_WAYS.flatMap((way) => [false, true].map((isMirrored) => ({ ...pure.undeadClimbOf(kind.skeleton, way, SAMPLES_PER_SECOND, isMirrored), cyclic: way !== 'hauls' })))
    if (undead) kind.feeding = [false, true].map((isMirrored) => ({ ...pure.undeadFeedingOf(kind.skeleton, SAMPLES_PER_SECOND, isMirrored), cyclic: true }))
    if (back && kind.look.cast !== undefined) kind.turning = { ...pure.undeadTurningOf(kind.skeleton, back, undefined, SAMPLES_PER_SECOND), cyclic: false }
    if (back && left && right) {
      const lying = { back, left, right, prone }
      for (const side of ['back', 'left', 'right', 'front'] as const) kind.rolls[FALL_SIDE[side]] = { ...pure.undeadRollFramesOf(kind.skeleton, standing, lying, side, SAMPLES_PER_SECOND), cyclic: false }
      kind.rolls[HURLED_ROLL] = { ...pure.undeadRollFramesOf(kind.skeleton, standing, lying, 'hurled', SAMPLES_PER_SECOND), cyclic: false }
      kind.drops = pure.UNDEAD_DROPS.map((_, n) => ({ ...pure.undeadDropFramesOf(kind.skeleton, standing, lying, n, SAMPLES_PER_SECOND), cyclic: false }))
      const count = Math.ceil(duration * SAMPLES_PER_SECOND)
      const rises = pure.undeadRisesOf(kind.skeleton, lying, standing, count)
      const relapseSeconds = pure.undeadRiseSecondsOf('relapse')
      const folded = pure.undeadRisesOf(kind.skeleton, lying, kind.twistedStances[0]!, count, 'folded')
      const relapse = pure.undeadRisesOf(kind.skeleton, lying, standing, Math.ceil(relapseSeconds * SAMPLES_PER_SECOND), 'relapse')
      const backwards: Table = { frames: pure.undeadBackRiseOf(kind.skeleton, back, standing, count), duration, cyclic: false }
      for (const side of ['back', 'left', 'right', 'front'] as const) {
        kind.rises[FALL_SIDE[side]] = { frames: rises[side].frames, duration, cyclic: false }
        kind.otherRises[FALL_SIDE[side]] = [{ frames: folded[side].frames, duration, cyclic: false }, { frames: relapse[side].frames, duration: relapseSeconds, cyclic: false }, ...(side === 'back' ? [backwards] : [])]
      }
    }
    kind.over = pure.OVER_WALL_WAYS.map((way, n) => ({ ...pure.overWallFramesOf(kind.skeleton, standing, (way.lies === 'back' && back) || prone, undefined, n), cyclic: false }))
    const onFace = { ...pure.undeadFrontFallOf(kind.skeleton, standing, prone, SAMPLES_PER_SECOND), cyclic: false }
    kind.falls[FALL_SIDE.front] = { ...onFace, ...fallMarksOf(kind.skeleton, onFace, DEAD_OFF_BALANCE) }
  }

  /** The marks on the skin of each body hurt, by its identity: they follow it from its row to the air and to the floor. */
  const fed = new Set<number>()
  const decayAt = (kind: Kind, age: number | undefined): CrowdLook => (age === undefined ? undefined : kind.stages[age]) ?? kind.crowdLook
  /** What the GPU is told of a body: the parts it lost and whether it has fed. */
  const DRAWN_BITS = (2 ** 24 - 1) & ~(MISSING.ARM_L_BROKEN | MISSING.ARM_R_BROKEN | MISSING.LEG_L_BROKEN | MISSING.LEG_R_BROKEN)
  const bitsOf = (look: CrowdLook, identity: number | undefined, lost: number, helmet: boolean): number => {
    // 24 bits go to the picture: the broken bones stay behind, and the eyes take their place
    const seen = (lost & DRAWN_BITS) | (lost & MISSING.EYE_L ? EYE_OFF.L : 0) | (lost & MISSING.EYE_R ? EYE_OFF.R : 0)
    const missing = look.wear && !helmet ? seen | HELMET_OFF : seen
    return identity !== undefined && look.decay && (fed.has(identity) || unit(identity, 0, SALT.FED) < (look.decay.fed ?? 0)) ? missing | FED : missing
  }
  const marksOf = new Map<number, readonly SkinMark[]>()
  const severed = createSeveredParts(THREE, gpu, crowd.store.capacity)
  // what each row had lost when last drawn, and whose row it was
  const hadLost = new Uint32Array(crowd.store.capacity)
  const lostBy = new Float64Array(crowd.store.capacity)
  let wounds: ReturnType<typeof createWounds> | undefined
  const skinOf = (skeleton: pure.Skeleton): THREE_NS.BufferGeometry | null => {
    const kind = [...kinds, ...civilianKinds].find((one) => one.skeleton === skeleton)
    return kind ? (bakeOf(THREE, skeleton, kind.crowdLook).baked?.geometry ?? null) : null
  }
  let warming: Promise<void> | null = null
  const warm = (): Promise<void> =>
    (warming ??= Promise.all([
      crowd.pack?.types.some(t => t.traits?.limbCombat) && loadAnatomy().then(loaded => {
        if (alive) wounds = createWounds(THREE, scene, loaded, skinOf)
      }),
      ...kinds.map((kind) => Promise.all([gpu.warm(kind.skeleton, kind.crowdLook).then(() => sampleKind(kind)), fallOfKind(kind)]).then(() => riseAsDead(kind))),
      ...civilianKinds.map((kind) => gpu.warm(kind.skeleton, kind.crowdLook).then(() => sampleKind(kind, true))),
    ]).then(() => undefined))

  const groundAt = options.groundAt
  const downBodies = crowd.downBodies ?? BALANCE_DEFAULTS.bodies
  const lies = liesOf(downBodies)
  /** Those who lie on one another. */
  const heap = createBodyHeap(crowd.store.capacity * 2)
  const surroundings = createBodySurroundings({ walls: options.walls, groundAt, heap })
  /** The ground each body stood on in the last frame, and what is left of the last edge it crossed: it climbs onto a slab, it does not appear on it. */
  const stoodAt = new Float32Array(crowd.store.capacity)
  /** Bodies first drawn as another drawing had them (`arriveAs`). */
  const isArriving = new Uint8Array(crowd.store.capacity)
  const stepLeft = new Float32Array(crowd.store.capacity)
  const steppedGround = (i: number, ground: number, dt: number, isNew: boolean): number => {
    const edge = isNew ? 0 : stoodAt[i]! - ground
    if (isNew) stepLeft[i] = 0
    else if (Math.abs(edge) > STEP_EDGE) stepLeft[i] = stepLeft[i]! + edge
    stoodAt[i] = ground
    stepLeft[i] = stepLeft[i]! * Math.exp(-dt / STEP_SECONDS)
    return ground + stepLeft[i]!
  }

  /** How high each body is drawn for the ones who lie under it: it drops onto them as it falls and climbs them as it goes. */
  const heaped = new Float32Array(crowd.store.capacity)
  const isLying = (i: number): boolean => crowd.store.balance[i] === BALANCE.FALLEN || crowd.store.balance[i] === BALANCE.GETTING_UP
  const corpseHeapId = (id: number, identity: number | undefined): number => identity ?? -1 - id
  /** Where the parts of the body being laid are, from its neck to its knees (`LIE_PARTS`): it lies off the place it stood at, by the side it fell to. */
  const parts = Array.from({ length: LIE_PARTS }, () => ({ x: 0, z: 0 }))
  const layParts = (id: number): void => {
    const [neck, hips, knees] = [parts[0]!, parts[LIE_PELVIS]!, parts[LIE_PARTS - 1]!]
    heap.lie(id, hips.x, hips.z, Math.atan2(neck.x - knees.x, neck.z - knees.z))
  }
  const layHeap = (): void => {
    const store = crowd.store
    heap.begin()
    for (let i = 0; i < store.n; i++) {
      if (!isLying(i)) continue
      for (let part = 0; part < LIE_PARTS; part++) agentLiesAt(store, i, lies, part, parts[part]!)
      layParts(store.identity[i]!)
    }
    for (const { id, data, sink } of crowd.corpses.entries) {
      if (sink !== 0) continue
      for (let part = 0; part < LIE_PARTS; part++) corpseLiesAt(data, downBodies, lies, part, parts[part]!)
      layParts(corpseHeapId(id, data.identity))
    }
    heap.stack()
  }
  const pileClimb = createPileClimb(crowd)
  /** Which of its clip's ways each body goes: what it does on a pile, or the foot it brakes with. */
  const ownWay = new Int8Array(crowd.store.capacity)
  /** What it does now it began with its hands on the top of a wall. */
  const leftWall = new Uint8Array(crowd.store.capacity)
  /** Which way the wall is that it goes up by its hands. */
  const wallYaw = new Float32Array(crowd.store.capacity)
  const wallAt: { -readonly [K in keyof pure.WallAtHand]: pure.WallAtHand[K] } = { height: 0, half: pure.WALL_HALF, along: 0, turn: 0, since: undefined, starts: false, hands: undefined }
  const isLeftAhead = (skeleton: pure.Skeleton, pose: pure.MixablePose): boolean => pose.position[skeleton.index.get('ankleL')! * 3 + 2]! > pose.position[skeleton.index.get('ankleR')! * 3 + 2]!
  /** How fast each goes up or down onto the others, m/s. */
  const heapPace = new Float32Array(crowd.store.capacity)
  /** What is left of how far off the crowd's own height each was drawn as it left the others' backs, and whether it goes by that height. */
  const heapOff = new Float32Array(crowd.store.capacity)
  const wasCarried = new Uint8Array(crowd.store.capacity)
  const lain = { x: 0, z: 0 }
  const heapedAt = (i: number, dt: number, isNew: boolean): number => {
    const store = crowd.store
    const id = store.identity[i]!
    const isOver = store.over[i]! > 0
    // (one that falls goes on falling all the way down: near the floor it is not set down)
    const isDropping = isOver && (store.y[i]! > DROPS_FROM || store.vy[i]! < 0)
    // on a slab, on the water, on the living steps: the crowd has it there, whoever lies round it
    const isDown = isLying(i)
    if (isDown) agentLiesAt(store, i, lies, LIE_PELVIS, lain)
    const stands = isDown ? pileClimb.standsAt(i, groundAt !== undefined, lain.x, lain.z) : pileClimb.standsAt(i, groundAt !== undefined)
    const high = isDown ? stands + heap.baseOf(id)
      // over a high wall from the others' backs: it drops as the crowd has it
      : isDropping ? store.y[i]!
      : isOver ? (store.over[i]! > pure.OVER_WALL_DOWN / 2 ? heap.top(store.x[i]!, store.z[i]!) : 0)
      : stands > 0 ? stands
      // who kneels to eat or holds somebody has its knees on the floor beside them
      : meals.has(id) || bites.has(id) ? 0 : heap.top(store.x[i]!, store.z[i]!)
    const off = high - heaped[i]!
    // in the air and by its hands it goes as the crowd has it, and what it was drawn off that goes out meanwhile
    const isCarried = isDropping || (stands > 0 && (store.state[i] === STATE.AIRBORNE || (crowd.hauling?.[i] ?? 0) > 0))
    if (isNew || isCarried) {
      heapOff[i] = isNew ? 0 : (wasCarried[i] ? heapOff[i]! : -off) * Math.exp(-HEAP_SPRING * dt)
      wasCarried[i] = isCarried ? 1 : 0
      const now = high + heapOff[i]!
      heapPace[i] = isNew || dt <= 0 ? 0 : Math.max(-HEAP_DOWN, Math.min(HEAP_UP, (now - heaped[i]!) / dt))
      return (heaped[i] = now)
    }
    wasCarried[i] = 0
    // its legs take it up and give as it comes down: it sets off and arrives by degrees
    const pace = Math.max(-HEAP_DOWN, Math.min(HEAP_UP, (heapPace[i]! + HEAP_SPRING * HEAP_SPRING * off * dt) / (1 + HEAP_SPRING * dt) ** 2))
    heapPace[i] = pace
    heaped[i] = heaped[i]! + pace * dt
    return heaped[i]!
  }

  const release = (i: number): void => {
    const body = bodies[i]
    if (body) gpu.remove(body)
    bodies[i] = null
    bodyKind[i] = -1
    clip[i] = NO_CLIP
    owned[i] = 0
    fade[i] = FADE_DONE
    shown[i] = null
    drawnPoses[i] = null
    folds.fill(0, i * 3, i * 3 + 3)
    isJerked[i] = 0
  }

  /** Body `identity` of kind `k` left where it was drawn: the pose it showed is kept for this frame, for whatever draws it next. Its place among the leavers, or -1. */
  const remember = (identity: number, k: number, pose: pure.MixablePose | null, was: ClipCode): number => {
    if (leaver.count >= LEAVERS || !pose || k < 0) return -1
    const l = leaver.count++
    leaver.identity[l] = identity
    leaver.taken[l] = 0
    leaver.clip[l] = was
    leaver.risesDone[l] = 0
    leaver.sinceRise[l] = 1e3
    leaver.lifeShare[l] = 0
    copyPose(pose, (leaver.pose[l] = fitted(leaver.pose[l]!, kinds[k]!.skeleton)))
    return l
  }
  /** The leaver that is body `identity`, taken, or -1. */
  const takeLeaver = (identity: number): number => {
    for (let l = 0; l < leaver.count; l++)
      if (!leaver.taken[l] && leaver.identity[l] === identity) {
        leaver.taken[l] = 1
        return l
      }
    return -1
  }

  /** The agent of row `i` left it (dead, removed, or moved to another row): what it was is kept for this frame. */
  const leave = (i: number): void => {
    owned[i] = 0
    const l = remember(owner[i]!, bodyKind[i]!, shown[i]!, clip[i]! as ClipCode)
    if (l < 0) return
    copyPlace(drawnAt[i]!, leaverAt[l]!)
    leaverHeaped[l] = heaped[i]!
    leaverPace[l] = heapPace[i]!
    leaverUnsteady[l] = unsteady[i]!
    leaverOff[l] = heapOff[i]!
    leaverCarried[l] = wasCarried[i]!
    leaverWay[l] = ownWay[i]!
    leaver.clipT[l] = clipT[i]!
    leaver.attackOn[l] = attackOn[i]!
    leaver.runOn[l] = runOn[i]!
    leaver.risesDone[l] = risesDone[i]!
    leaver.sinceRise[l] = sinceRise[i]!
    leaver.lifeShare[l] = lifeShare[i]!
  }

  /** Row `i` has a new agent: one that moved from another row goes on with its clip and fades from the pose it showed; a new one starts afresh. */
  const adopt = (i: number, kind: Kind): void => {
    const id = crowd.store.identity[i]!
    owner[i] = id
    owned[i] = 1
    // the dead's feet are planted at the clip's own speed: a cadence apart from it would drag them (each starts at its own phase, which is what keeps them apart)
    cadence[i] = undead ? 1 : 1 + RATE_SPREAD * (2 * unit(id, 0, SALT.RATE) - 1)
    const l = takeLeaver(id)
    if (l >= 0) {
      clip[i] = leaver.clip[l]!
      clipT[i] = leaver.clipT[l]!
      attackOn[i] = leaver.attackOn[l]!
      runOn[i] = leaver.runOn[l]!
      risesDone[i] = leaver.risesDone[l]!
      sinceRise[i] = leaver.sinceRise[l]!
      lifeShare[i] = leaver.lifeShare[l]!
      const was = (from[i] = fitted(from[i]!, kind.skeleton))
      copyPose(leaver.pose[l]!, was)
      copyPlace(leaverAt[l]!, drawnAt[i]!)
      heaped[i] = leaverHeaped[l]!
      unsteady[i] = leaverUnsteady[l]!
      heapPace[i] = leaverPace[l]!
      heapOff[i] = leaverOff[l]!
      wasCarried[i] = leaverCarried[l]!
      ownWay[i] = leaverWay[l]!
      shown[i] = was
      // one that has the wall in its hands does not take hold of it again
      fade[i] = clip[i] === CLIMB_CLIP && CLIMB_WAYS[ownWay[i]!] === 'hauls' && pure.isOnWallTop(kind.skeleton, was, crowd.hauling?.[i] ?? 0) ? FADE_DONE : 0
      leftWall[i] = 0
      return
    }
    const arrived = arrivals.size > 0 ? arrivals.get(id) : undefined
    if (arrived?.arrival) {
      const { posed, x, y, z, yaw } = arrived.arrival
      arrived.arrival = null
      clip[i] = 1
      shown[i] = pure.mixablePoseOf(kind.skeleton, posed)
      copyPlace({ x, y, z, yaw }, drawnAt[i]!)
      isArriving[i] = 1
      attackOn[i] = 0
      runOn[i] = 0
      return
    }
    clip[i] = NO_CLIP
    attackOn[i] = 0
    runOn[i] = 0
    risesDone[i] = 0
    sinceRise[i] = 1e3
    lifeShare[i] = 0
    fade[i] = FADE_DONE
    shown[i] = null
    drawnPoses[i] = null
    folds.fill(0, i * 3, i * 3 + 3)
  }

  /** The fall of `kind` to side `n` (the back one when that side's keys are not back). */
  const fallOf = (kind: Kind, n: number): Table => kind.falls[n] ?? kind.fall!
  /** The second of a fall it goes down from as it is: one on its knees, or not up yet, does not stand up to fall. */
  const fallFrom = (kind: Kind, table: Table, before: pure.MixablePose | null | undefined): number => {
    const start = table.start ?? 0
    if (!before) return start
    const hips = kind.skeleton.index.get('pelvis')! * 3 + 1
    const last = table.frames.length - 1
    const from = Math.round((start / table.duration) * last)
    if (before.position[hips]! > table.frames[from]!.position[hips]! - LOW_BY) return start
    let k = from
    while (k < last && table.frames[k]!.position[hips]! > before.position[hips]!) k++
    return (k / last) * table.duration
  }

  /**
   * Body `identity` in slot `slot` of the thrown, in the pose of its fall turned as the crowd's flight turns it, at the height the flight has it. The spin is a draw that knows nothing of the
   * floor: what it would be off flat at the landing is taken from it bit by bit over the whole flight, so the body lands lying on `side`, as the ledger and the store say, with no snap.
   */
  const flightPose = (kind: Kind, slot: number, side: number, dt: number): pure.MixablePose => {
    const flight = flights[slot]!
    const pool = thrown!
    const y = pool.y[slot]!
    const left = secondsToLand(y, pool.vy[slot]!)
    if (!flight.on || flight.identity !== pool.identity[slot]) {
      flight.on = true
      flight.identity = pool.identity[slot]!
      flight.seconds = 0
      const pitch = pool.pitch[slot]! + pool.spinPitch[slot]! * left
      const roll = pool.roll[slot]! + pool.spinRoll[slot]! * left
      flight.pitch = pitch - Math.round(pitch / TURN) * TURN
      flight.roll = roll - Math.round(roll / TURN) * TURN
    } else flight.seconds += dt
    const done = left > 0 ? flight.seconds / (flight.seconds + left) : 1
    const fall = fallOf(kind, side)
    const out = (flight.pose = fitted(flight.pose, kind.skeleton))
    const sample = poseAt(kind.skeleton, fall, (fall.start ?? 0) + flight.seconds, (flight.sampled = fitted(flight.sampled, kind.skeleton)))
    // no tone in it: the limbs, the back and the neck swing as it turns, and are let down into the way it lies as it comes to the floor
    const limp = (flight.limp = fitted(flight.limp, kind.skeleton))
    pure.limpPose(kind.skeleton, sample, flight.seconds, unit(pool.identity[slot]!, 0, SALT.PHASE), Math.min(1, flight.seconds / LIMP_IN) * Math.min(1, left / LIMP_OUT), limp)
    pure.tumblePose(kind.skeleton, limp, pool.pitch[slot]! - flight.pitch * done, pool.roll[slot]! - flight.roll * done, y, out)
    return out
  }
  /** The slot of the thrown agent `i` flies in, or -1 (not flying, or the drawing has no pool to read). */
  const slotOf = (i: number): number => {
    const slot = crowd.store.balance[i] === BALANCE.THROWN ? crowd.store.thrown[i]! : -1
    return thrown && slot >= 0 && thrown.agent[slot] === i ? slot : -1
  }

  /** What agent `i` plays this frame and the sample of it; a change of clip keeps the pose it showed to fade from. */
  /** The bodies shown one way (`showAs`), and those whose way was changed since they were last drawn. */
  const shownAs = new Map<number, HordeLookAt>()
  const changedWays = new Set<number>()
  /** The leg body `id` drags for life: 0 the left, 1 the right. */
  const dragSideOf = (id: number): 0 | 1 => (unit(id, 0, SALT.GAIT) < 0.5 ? 0 : 1)
  /** The walk of a dead body: the side it drags and what its arms do are its own for life; they come up when it is on its prey. */
  const undeadWalkOf = (kind: Kind, id: number, reaching: boolean): Table => {
    const asked = shownAs.get(id)?.walk
    if (asked !== undefined && kind.walks[asked]) return kind.walks[asked]
    const side = dragSideOf(id)
    const draw = unit(id, reaching ? 2 : 1, SALT.GAIT)
    const first = firstArmsShare(reaching)
    const arms = draw < first ? 0 : draw < (1 + first) / 2 ? 1 : 2
    return kind.walks[side * WALKS_PER_SIDE + (reaching ? 3 : 0) + arms] ?? kind.walk!
  }
  /** The leg body `id` runs short on: the one whose foot is broken, else the one it drags. */
  const shortSideOf = (id: number): 0 | 1 => {
    const [left, right] = feetOf(id)
    return left !== 0 ? 0 : right !== 0 ? 1 : dragSideOf(id)
  }
  /** The run of a dead body: the leg that falls short is the one it drags as it walks, and what its arms do is its own for life. */
  const undeadRunOf = (kind: Kind, id: number): Kind['runs'][number] | null => kind.runs[shortSideOf(id) * RUNS_PER_SIDE + Math.min(RUNS_PER_SIDE - 1, Math.floor(unit(id, 3, SALT.GAIT) * RUNS_PER_SIDE))] ?? null
  /** How agent `id` stands: a living body straight, a dead one its own crooked way. */
  const stanceOf = (kind: Kind, i: number): pure.MixablePose => {
    const asked = shownAs.get(owner[i]!)?.stance
    if (asked !== undefined) return (asked < kind.stances.length ? kind.stances[asked] : kind.twistedStances[asked - kind.stances.length]) ?? kind.idle!.frames[0]!
    const stances = isTwisted(i) ? kind.twistedStances : kind.stances
    // off the floor it goes on as its way up left it
    return stances[risesDone[i]! > 0 ? 0 : Math.floor(unit(owner[i]!, 3, SALT.GAIT) * stances.length)] ?? kind.idle!.frames[0]!
  }
  /** Whether agent `i` is a twisted one: it came in as one, and since it first got up it stands as it rose. */
  const isTwisted = (i: number): boolean => undead && (risesDone[i]! > 0 ? riseWayOf(i) === 'folded' : unit(owner[i]!, 5, SALT.GAIT) < pure.UNDEAD_TWISTED.share)
  /** The number of the way up agent `i` takes: one that will crawl only rolls onto its belly, as the plain way starts. */
  const riseNumberOf = (i: number): number => (crowd.store.crawl[i] ? 0 : crowd.store.riseWay[i]!)
  const riseWayOf = (i: number): pure.UndeadRiseWay => pure.UNDEAD_RISE_WAYS[riseNumberOf(i)] ?? 'hauled'
  /** The way up number `way` from `side`. */
  const riseOf = (kind: Kind, way: number, side: number): Table | null => (way > 0 ? kind.otherRises[side]?.[way - 1] : null) ?? kind.rises[side] ?? null
  /** The broken feet of the bodies met lately (`brokenFeetOf`): read for each body in each frame. */
  const feet = new Map<number, readonly [left: number, right: number]>()
  const feetOf = (id: number): readonly [left: number, right: number] => {
    if (!undead) return WHOLE_FEET
    const asked = shownAs.get(id)
    if (asked) return asked.feet ?? WHOLE_FEET
    let known = feet.get(id)
    if (!known) {
      if (feet.size > capacity * 4) feet.clear()
      feet.set(id, (known = pure.brokenFeetOf(id)))
    }
    return known
  }
  /** Agent `i` with its spine folded back as far as its way up has it (`skeleton.foldSpine`); knocked out of it, the spine springs straight. */
  const foldedPose = (kind: Kind, i: number, dt: number, pose: pure.MixablePose): pure.MixablePose => {
    if (!undead) return pose
    const isFolding = clip[i] === RISE_CLIP && riseWayOf(i) === 'backwards' && kind.otherRises[FALL_SIDE.back]!.length > 0
    if (isFolding) pure.spineFoldsAt(Math.min(1, clipT[i]! / pure.undeadRiseSecondsOf('backwards')), foldNow)
    let most = 0
    for (let n = 0; n < 3; n++) {
      const at = i * 3 + n
      folds[at] = isFolding ? foldNow[n]! : folds[at]! * Math.exp(-dt / UNFOLD_SECONDS)
      foldNow[n] = folds[at]!
      most = Math.max(most, foldNow[n]!)
    }
    if (most < 0.5) return pose
    const out = (injured[i] = fitted(injured[i]!, kind.skeleton))
    copyPose(pose, out)
    pure.foldSpine(kind.skeleton, out, foldNow)
    return out
  }
  /** How much of its balance each has to fight for: all of it at a run, none on its feet. */
  const unsteady = new Float32Array(crowd.store.capacity)
  const balanceNow = new Float64Array(6)
  /** Agent `i` at a run, its trunk lost to one side and brought back by its hips (`skeleton.undeadBalanceAt`), each at its own moments. */
  const balancedPose = (kind: Kind, i: number, dt: number, pose: pure.MixablePose): pure.MixablePose => {
    if (!undead) return pose
    const isRunning = clip[i] === RUN_CLIP && kind.runs.length > 0
    unsteady[i] = Math.min(1, Math.max(0, unsteady[i]! + (isRunning ? dt : -dt) / UNSTEADY_SECONDS))
    if (unsteady[i]! <= 0) return pose
    const out = (injured[i] = fitted(injured[i]!, kind.skeleton))
    if (out !== pose) copyPose(pose, out)
    pure.undeadBalanceAt(owner[i]!, lifeClock, balanceNow)
    pure.tipBalance(kind.skeleton, out, balanceNow, smooth(unsteady[i]!))
    return out
  }
  /** Says what is heard of agent `i` as it gets up: the joints that crack since the last frame, and the fall of a try that failed. */
  const soundRise = (kind: Kind, i: number, dt: number, pose: pure.MixablePose): void => {
    const way = riseWayOf(i)
    const seconds = pure.undeadRiseSecondsOf(way)
    const [was, now] = [(clipT[i]! - dt) / seconds, clipT[i]! / seconds]
    const say = (sound: 'crack' | 'fall', force: number): void => options.onBodySound!(sound, [place.x + pose.position[0]! * Math.cos(place.yaw) + pose.position[2]! * Math.sin(place.yaw), place.y + pose.position[1]!, place.z + pose.position[2]! * Math.cos(place.yaw) - pose.position[0]! * Math.sin(place.yaw)], force)
    for (const [at, force] of pure.undeadCracksOf(way)) if (at > was && at <= now) say('crack', force)
    const down = way === 'relapse' ? pure.undeadRelapseDownAt(FALL_SIDE_NAMES[crowd.store.fallSide[i]!]!) : -1
    if (down > was && down <= now) say('fall', 0.6)
  }
  /** How fast agent `i` goes down this time: some drop, some crumple. */
  const fallPaceOf = (i: number): number => {
    const draw = unit(owner[i]!, 7 + (risesDone[i]! % 16), SALT.GAIT)
    return FALL_PACE.slow + (FALL_PACE.fast - FALL_PACE.slow) * draw
  }
  const brokenPoses = new Map<pure.Skeleton, pure.MixablePose>()
  /** `pose` as body `id` is drawn: with the foot it has broken round, if it has one and its legs. Without `into`, what it says holds until the next call for the same kind of body. */
  const withBrokenFoot = (skeleton: pure.Skeleton, id: number, missing: number, pose: pure.MixablePose, into?: pure.MixablePose): pure.MixablePose => {
    const [left, right] = feetOf(id)
    const isLeft = left !== 0 && cutOfLimb(missing, 4) === 3
    const isRight = right !== 0 && cutOfLimb(missing, 5) === 3
    if (!isLeft && !isRight) return pose
    let out = into ?? brokenPoses.get(skeleton)
    if (!out) brokenPoses.set(skeleton, (out = pure.createMixablePose(skeleton)))
    if (out !== pose) copyPose(pose, out)
    if (isLeft) pure.breakFoot(skeleton, out, 'L', left)
    if (isRight) pure.breakFoot(skeleton, out, 'R', right)
    return out
  }
  const contacts = new WeakMap<pure.Skeleton, ReturnType<typeof pure.createFloorContact>>()
  const limbsOff = { armL: false, armR: false, legL: false, legR: false, shinL: false, shinR: false, footL: false, footR: false }
  const limbsOffOf = (missing: number): typeof limbsOff => {
    limbsOff.armL = (missing & MISSING.ARM_L) !== 0
    limbsOff.armR = (missing & MISSING.ARM_R) !== 0
    limbsOff.legL = (missing & MISSING.LEG_L) !== 0
    limbsOff.legR = (missing & MISSING.LEG_R) !== 0
    limbsOff.shinL = (missing & MISSING.SHIN_L) !== 0
    limbsOff.shinR = (missing & MISSING.SHIN_R) !== 0
    limbsOff.footL = (missing & MISSING.FOOT_L) !== 0
    limbsOff.footR = (missing & MISSING.FOOT_R) !== 0
    return limbsOff
  }
  /** The body as it is drawn, on the floor: poses that each touch it are mixed, bent and broken into one that does not. `into` is written only when it moves. */
  const onFloor = (skeleton: pure.Skeleton, pose: pure.MixablePose, missing: number, into: pure.MixablePose): pure.MixablePose => {
    let liftOf = contacts.get(skeleton)
    if (!liftOf) contacts.set(skeleton, (liftOf = pure.createFloorContact(skeleton)))
    const lift = liftOf(pose, limbsOffOf(missing))
    if (Math.abs(lift) < ON_FLOOR_WITHIN) return pose
    if (into !== pose) copyPose(pose, into)
    for (let n = 1; n < into.position.length; n += 3) into.position[n] = into.position[n]! + lift
    into.low = 0
    return into
  }
  /** What each pair of bodies does in a bite, solved the first time it is asked. */
  const holdsOf = new WeakMap<pure.Skeleton, WeakMap<pure.Skeleton, Map<string, pure.BiteHold>>>()
  const tablesOf = new WeakMap<pure.BiteHold, BiteTables>()
  const bites = new Map<number, { tables: BiteTables; moment: HordeBite['moment']; seconds: number; isLying: boolean; isLow: boolean }>()
  const meals = new Map<number, { readonly seconds: number }>()
  const holdOf = (i: number, victim: pure.Skeleton, key: string, solveFor: (skeleton: pure.Skeleton) => pure.BiteHold): pure.BiteHold | null => {
    const skeleton = i < crowd.store.n ? kinds[bodyKind[i]!]?.skeleton : undefined
    if (!skeleton) return null
    const ofBiter = holdsOf.get(skeleton) ?? new WeakMap<pure.Skeleton, Map<string, pure.BiteHold>>()
    holdsOf.set(skeleton, ofBiter)
    const known = ofBiter.get(victim) ?? new Map<string, pure.BiteHold>()
    ofBiter.set(victim, known)
    const hold = known.get(key) ?? solveFor(skeleton)
    known.set(key, hold)
    return hold
  }
  const biteTablesOf = (skeleton: pure.Skeleton, hold: pure.BiteHold): BiteTables => {
    const known = tablesOf.get(hold)
    if (known) return known
    const frames = pure.biteFramesOf(skeleton, hold)
    const tableFor = (moment: keyof pure.BiteFrames): Table => ({ frames: frames[moment], duration: pure.BITE_SECONDS[moment], cyclic: false })
    const made = { strain: tableFor('strain'), lunge: tableFor('lunge'), chew: tableFor('chew'), tear: tableFor('tear') }
    tablesOf.set(hold, made)
    return made
  }
  const bitePose = (bite: { tables: BiteTables; moment: HordeBite['moment']; seconds: number }, dt: number, read: (table: Table, t: number) => pure.MixablePose): pure.MixablePose => {
    const { strain, lunge, chew, tear } = bite.tables
    bite.seconds += dt
    if (bite.moment === 'hold') return read(strain, bite.seconds % strain.duration)
    if (bite.moment === 'tear') return read(tear, Math.min(tear.duration, bite.seconds))
    return bite.seconds < lunge.duration ? read(lunge, bite.seconds) : read(chew, (bite.seconds - lunge.duration) % chew.duration)
  }
  /** Whether body `id`, dead on its back, is in the last of the seconds it turns in; past them it stays as that left it. */
  const isTurning = (kind: Kind, id: number, was: ClipCode): boolean => {
    if (!kind.turning) return false
    if (was === TURNING_CLIP) return true
    const arrived = arrivals.get(id)
    const left = arrived ? arrived.turnsIn - arrived.seconds : 0
    return left > 0 && left <= kind.turning.duration
  }
  const rollTableOf = (kind: Kind, rolling: number, side: number): Table | null | undefined => (rolling >= DROPS ? kind.drops[rolling - DROPS] : kind.rolls[rolling === HURLED ? HURLED_ROLL : side])
  const agentPose = (kind: Kind, i: number, dt: number, target: HordeFrame['target'], isNear: boolean): pure.MixablePose => {
    const store = crowd.store
    const id = owner[i]!
    const balance = store.balance[i]!
    const was = clip[i]! as ClipCode
    const speed = store.renderSpeed[i]!
    const slot = slotOf(i)
    const limbCombat = crowd.pack?.types[store.type[i]!]?.traits?.limbCombat === true
    const side = store.fallSide[i]!
    const read = (table: Table, t: number): pure.MixablePose => (isNear ? poseAt(kind.skeleton, table, t, (sampled[i] = fitted(sampled[i]!, kind.skeleton))) : frameAt(table, t))
    let next: ClipCode
    const bitten = bites.size > 0 && balance === BALANCE.STANDING ? bites.get(id) : undefined
    // one that crawls has only the bite of its own floor
    const held = bitten && (!store.crawl[i] || bitten.isLying) ? bitten : undefined
    const climbWas = was === CLIMB_CLIP ? ownWay[i]! : -1
    const climbs = undead && kind.climbs.length > 0 && balance === BALANCE.STANDING ? pileClimb.wayOf(i, climbWas, dt) : -1
    if (store.over[i]! > 0 && kind.over.length > 0) next = OVER_CLIP
    else if (store.lunge[i]! > 0 && kind.lunges.length > 0) next = LUNGE_CLIP
    else if (store.charge[i]! > 0 && kind.charges.length > 0) next = CHARGE_CLIP
    else if (store.brake[i]! > 0 && kind.brakes.length > 0) next = BRAKE_CLIP
    else if (slot >= 0) next = kind.fall ? THROWN_CLIP : 1
    else if (climbs >= 0) next = CLIMB_CLIP
    else if (held) next = 4
    else if (meals.size > 0 && balance === BALANCE.STANDING && !store.crawl[i] && kind.feeding.length > 0 && meals.has(id)) next = FEEDING_CLIP
    else if (store.crawl[i] && kind.crawl && (balance === BALANCE.STANDING || (balance === BALANCE.GETTING_UP && !(undead && kind.rises[side])))) next = 9
    else if (balance === BALANCE.FALLEN && store.rolling[i] && rollTableOf(kind, store.rolling[i]!, store.fallSide[i]!)) next = ROLL_CLIP
    else if (balance === BALANCE.FALLEN && side === FALL_SIDE.back && isTurning(kind, id, was)) next = TURNING_CLIP
    else if (balance === BALANCE.FALLEN || balance === BALANCE.THROWN) next = kind.fall ? 5 : 1
    else if (balance === BALANCE.GETTING_UP) next = kind.fall ? RISE_CLIP : 1
    else {
      const state = store.state[i]!
      const chosenArm = limbCombat && (state === STATE.SWING || state === STATE.GRAB) && store.strikeArm[i]! < 2
        ? (store.strikeArm[i] === 0 ? 'L' : 'R')
        : attackSideOf(store, i)
      // only a pack that fights by limbs loses its strike with its arms
      const armStillWorks = !limbCombat || (chosenArm !== null && armCanStrike(store, i, chosenArm))
      let attacking = (state === STATE.GRAB || state === STATE.SWING) && armStillWorks
      // a dead body keeps at the bite between the crowd's swings while its prey is within reach: the swing only times the contact
      const keepsBiting = undead && was === 4
      if ((!limbCombat || keepsBiting) && !attacking && state === STATE.CHASE && target?.alive) {
        const dx = store.x[i]! - target.x
        const dz = store.z[i]! - target.z
        attacking = armStillWorks && dx * dx + dz * dz < (attackOn[i] ? kind.strikeLeave2 : kind.strikeEnter2)
      }
      attackOn[i] = attacking ? 1 : 0
      // the walk and the run apart by a band around the mean of their speeds: a body at the edge does not flip between them
      const mean = runFrom(kind)
      const [brokenLeft, brokenRight] = feetOf(id)
      const limpSide = store.limp[i] ? (store.legHp[i * 2]! <= store.legHp[i * 2 + 1]! ? 'L' : 'R') : brokenLeft !== 0 ? 'L' : brokenRight !== 0 ? 'R' : null
      // a foot that is only broken does not stop one that runs (nothing hurts it): it falls short on that side; a leg that was hurt does
      const running = (limpSide === null || (undead && !store.limp[i] && kind.runs.length > 0)) && speed > mean + (runOn[i] ? -GAIT_BAND / 2 : GAIT_BAND / 2)
      runOn[i] = running ? 1 : 0
      const walking = isGait(was)
      next = attacking && kind.strikes.length > 0 ? 4 : store.crawl[i] && kind.crawl ? 9 : speed < (walking ? MOVING : SETTING_OFF) ? 1 : running && kind.run ? 3 : limpSide === 'L' && kind.walkLimpLeft ? 10 : limpSide === 'R' && kind.walkLimpRight ? 11 : kind.walk ? 2 : 1
      // a broken foot drags as its own walk does; only a leg that was hurt keeps to the limp
      if ((next === 2 || (!store.limp[i] && (next === 10 || next === 11))) && kind.walks.length > 0 && state === STATE.CHASE && target?.alive) {
        const far = Math.hypot(store.x[i]! - target.x, store.z[i]! - target.z)
        if (far < (was === REACH_CLIP ? REACH_LEAVE : REACH_FROM)) next = REACH_CLIP
      }
    }
    // shown another way at the same thing: it goes over to it as to another clip
    const isChanged = (changedWays.size > 0 && (next === 1 || next === 4 || isGait(next)) && changedWays.delete(id)) || (next === CLIMB_CLIP && was === CLIMB_CLIP && climbs !== climbWas)
    if (next !== was || isChanged) {
      if (next === RISE_CLIP) risesDone[i] = risesDone[i]! + 1
      // the fade starts from the pose the body showed (none for a body new to the drawing)
      const before = shown[i]
      if (was !== NO_CLIP && before) {
        const kept = (from[i] = fitted(from[i]!, kind.skeleton))
        if (before !== kept) copyPose(before, kept)
        // the crowd has stood it where the rise left it: the same body, seen from there
        if (was === RISE_CLIP || was === OVER_CLIP || was === ROLL_CLIP || (was === THROWN_CLIP && next === ROLL_CLIP) || (was === 5 && next === 9) || (isFalling(was) && next === THROWN_CLIP) || isArriving[i] === 1) seenFrom(kind.skeleton, kept, drawnAt[i]!, place)
        fade[i] = 0
        isArriving[i] = 0
      } else fade[i] = FADE_DONE
      leftWall[i] = climbWas >= 0 && CLIMB_WAYS[climbWas] === 'hauls' ? 1 : 0
      const gait = isGait(next)
      // a gait goes on from where the other was (walk and run share the phase), else it starts at the agent's own phase; a strike at its own moment; a fall and a get-up
      // from as far as the crowd has them (their start, when the drawing saw them begin)
      // the foot it has ahead is the one it digs in
      if (next === BRAKE_CLIP) ownWay[i] = before && isLeftAhead(kind.skeleton, before) ? 1 : 0
      if (next === CLIMB_CLIP) {
        ownWay[i] = climbs
        clipT[i] = unit(id, climbs, SALT.PHASE) * kind.climbs[climbs * 2]!.duration
      } else if (gait && !isGait(was)) clipT[i] = unit(id, 0, SALT.PHASE)
      else if (next === 4) {
        clipT[i] = limbCombat ? 0 : unit(id, 1, SALT.STRIKE) * kind.strikes[strikeOf(id, kind)]!.duration
      }
      // a body knocked down is already off balance: the fall starts there (its motion is the crowd's: it slides on the push); one that came down from a flight lies already
      else if (next === 5) clipT[i] = store.landed[i] ? fallOf(kind, side).duration : fallFrom(kind, fallOf(kind, side), was === NO_CLIP ? null : before) + store.balanceTimer[i]!
      else if (next === TURNING_CLIP) clipT[i] = 0
      else if (next === RISE_CLIP) clipT[i] = riseOf(kind, riseNumberOf(i), side) ? store.balanceTimer[i]! : was === 5 ? Math.min(clipT[i]!, fallOf(kind, side).duration) : fallOf(kind, side).duration
      clip[i] = next
    }
    if (fade[i]! < FADE_DONE) fade[i]! += dt
    switch (next) {
      case 2:
      case 3:
      case 10:
      case REACH_CLIP:
      case 11: {
        const ownRun = next === 3 ? undeadRunOf(kind, id) : null
        const table = next === 3 ? ownRun ?? kind.run! : next === 10 ? kind.walkLimpLeft! : next === 11 ? kind.walkLimpRight! : undeadWalkOf(kind, id, next === REACH_CLIP)
        const natural = next === 3 ? ownRun?.speed ?? kind.runSpeed : next === 10 ? kind.limpSpeeds[0] : next === 11 ? kind.limpSpeeds[1] : kind.walkSpeed
        // the phase of the gait advances by the clip's rate (the feet go back under the body at its speed) times the agent's own cadence
        clipT[i] = (clipT[i]! + (dt * cadence[i]! * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / natural))) / table.duration) % 1
        return read(table, clipT[i]! * table.duration)
      }
      case 9: {
        const table = kind.crawl
        if (!table) return kind.prone ?? kind.idle!.frames[0]!
        clipT[i] = (clipT[i]! + dt * cadence[i]! * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / kind.crawlSpeed))) % table.duration
        return read(table, clipT[i]!)
      }
      case 4: {
        if (held) return bitePose(held, dt, read)
        const strike = limbCombat ? strikeForSide(store.strikeArm[i] === 0 ? 'L' : 'R', kind) : strikeOf(id, kind)
        const table = kind.strikes[strike]!
        if (limbCombat) {
          // Finish the reach when the simulation checks contact, then hold the hand there during a grab.
          // a clip that goes on past its contact (the bite) loops that part while the hold lasts
          const after = table.duration - (table.contact ?? table.duration)
          // once it reached contact the loop goes on: the next swing does not wind the body back to the start
          const wasHeld = was === 4 && isBiteHeld[i] === 1
          isBiteHeld[i] = undead && after > 0 && (store.state[i] !== STATE.SWING || wasHeld) ? 1 : 0
          if (isBiteHeld[i]) {
            if (!wasHeld) clipT[i] = 0
            clipT[i] = (clipT[i]! + dt) % after
            return read(table, table.contact! + clipT[i]!)
          }
          // the crowd thinks a few times a second and its timer goes in those steps: the reach has a clock of its own, never behind the crowd's
          clipT[i] = Math.min(LIMB_WINDUP, Math.max(clipT[i]! + dt, LIMB_WINDUP - store.stateTimer[i]!))
          const progress = store.state[i] === STATE.GRAB ? 1 : clipT[i]! / LIMB_WINDUP
          return read(table, progress * (table.contact ?? table.duration))
        }
        clipT[i] = (clipT[i]! + dt) % table.duration
        return read(table, clipT[i]!)
      }
      case 5:
        clipT[i] = clipT[i]! + dt * (undead ? fallPaceOf(i) : 1)
        return read(fallOf(kind, side), clipT[i]!)
      case FEEDING_CLIP: {
        const table = kind.feeding[id % 2]!
        return read(table, (clipT[i] = (meals.get(id)?.seconds ?? 0) % table.duration))
      }
      case CHARGE_CLIP: {
        const table = kind.charges[shortSideOf(id)]!
        clipT[i] = (clipT[i]! + (dt * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / table.speed))) / table.duration) % 1
        return read(table, clipT[i]! * table.duration)
      }
      case CLIMB_CLIP: {
        const table = kind.climbs[ownWay[i]! * 2 + (id % 2)]!
        // its hands stay on the top of the wall: it is as far as they are over its feet
        if (CLIMB_WAYS[ownWay[i]!] === 'hauls') wallYaw[i] = store.yaw[i]!
        if (CLIMB_WAYS[ownWay[i]!] === 'hauls') return read(table, (clipT[i] = Math.min(table.duration, Math.max(0, (pure.UNDEAD_HAUL.from - (crowd.hauling?.[i] ?? 0)) / pure.UNDEAD_HAUL.pace))))
        // each at its own pace, and one that gets nowhere claws slower than one that goes up
        const pace = (0.8 + 0.4 * unit(id, 1, SALT.RATE)) * (CLIMB_WAYS[ownWay[i]!] === 'scrambles' ? Math.min(1.25, Math.max(0.45, speed / 1.2)) : 1)
        clipT[i] = (clipT[i]! + dt * pace) % table.duration
        return read(table, clipT[i]!)
      }
      case BRAKE_CLIP:
        return read(kind.brakes[ownWay[i]!]!, (clipT[i] = store.brake[i]!))
      case LUNGE_CLIP:
        return read(kind.lunges[id % 2]!, (clipT[i] = store.lunge[i]!))
      case TURNING_CLIP:
        return read(kind.turning!, (clipT[i] = Math.min(kind.turning!.duration, clipT[i]! + dt)))
      case ROLL_CLIP:
        return read(rollTableOf(kind, store.rolling[i]!, store.fallSide[i]!)!, (clipT[i] = store.balanceTimer[i]!))
      case OVER_CLIP:
        return read(kind.over[store.overWay[i]!] ?? kind.over[0]!, (clipT[i] = store.over[i]!))
      case RISE_CLIP: {
        const rise = riseOf(kind, riseNumberOf(i), side)
        if (rise) {
          clipT[i] = Math.min(rise.duration, clipT[i]! + dt)
          return read(rise, clipT[i]!)
        }
        // no get-up clip yet: the fall played back
        clipT[i] = Math.max(0, clipT[i]! - dt)
        return read(fallOf(kind, side), clipT[i]!)
      }
      case THROWN_CLIP:
        return flightPose(kind, slot, side, dt)
      default:
        return stanceOf(kind, i)
    }
  }

  /**
   * `out` the pose `seconds` into the change from `was` to `sample`: a cross-fade of `CROSS_FADE` s, eased. Into a knockout (`limp`) the arms have no tone: they fall from where they were over
   * `LIMP_ARMS_DROP` s, as an arm dropped from the shoulder does (the rule of the SDK's fall motion).
   */
  const fadeInto = (skeleton: pure.Skeleton, was: pure.MixablePose, sample: pure.MixablePose, seconds: number, limp: boolean, out: pure.MixablePose, lasts = CROSS_FADE): void => {
    const u = Math.min(1, seconds / lasts)
    const eased = limp ? 1 - (1 - u) ** LIMP_EASE : u * u * (3 - 2 * u)
    pure.mixPoses(skeleton, was, sample, eased, out, limp ? Math.min(1, (seconds / pure.LIMP_ARMS_DROP) ** 2) : eased)
  }
  /** Seconds a change of clip lasts: into a knockout, until the limp arms are down. */
  const fadeSecondsOf = (limp: boolean): number => (limp ? Math.max(CROSS_FADE, pure.LIMP_ARMS_DROP) : CROSS_FADE)

  /** The lying pose a body in `pose` goes limp to: on its back or face down when its trunk is within 45 degrees of facing up or down, else on the side it is nearer to. */
  const restOf = (kind: Kind, pose: pure.MixablePose): pure.MixablePose => {
    const q = pose.orientation
    // the height of the trunk's front (+z of the pelvis)
    const up = 2 * (q[1]! * q[2]! - q[3]! * q[0]!)
    const lying = (n: number): pure.MixablePose => {
      const { frames } = fallOf(kind, n)
      return frames[frames.length - 1]!
    }
    if (up > Math.SQRT1_2) return lying(FALL_SIDE.back)
    if (up < -Math.SQRT1_2 && kind.prone) return kind.prone
    const left = lying(FALL_SIDE.left)
    const right = lying(FALL_SIDE.right)
    return pure.tiltBetween(pose, left) <= pure.tiltBetween(pose, right) ? left : right
  }
  /** `out` the body of `was` gone limp for `seconds` on its way to `rest`; true once it lies there. */
  const goLimp = (skeleton: pure.Skeleton, was: pure.MixablePose, rest: pure.MixablePose, seconds: number, out: pure.MixablePose): boolean => {
    const drop = Math.sqrt((2 * was.position[1]!) / CROWD_DEFAULTS.numbers.gravity)
    if (seconds >= drop + LIMP_UNFOLD) return true
    const wait = LIMP_ROLL * Math.min(1, pure.tiltBetween(was, rest) / (Math.PI / 2))
    const u = Math.max(0, (seconds - wait) / (drop + LIMP_UNFOLD - wait))
    const unfolded = u * u * (3 - 2 * u)
    pure.mixPoses(skeleton, was, rest, unfolded, out, unfolded, Math.min(1, (seconds / drop) ** 2))
    return false
  }

  /** The wall agent `i`, drawn at `place`, has its hands on, goes over or has just let go of; undefined: none. */
  const wallOf = (i: number, dt: number): pure.WallAtHand | undefined => {
    const isOver = clip[i] === OVER_CLIP
    const isHauling = clip[i] === CLIMB_CLIP && CLIMB_WAYS[ownWay[i]!] === 'hauls'
    const { store, grid } = crowd
    if (!grid || (!isOver && !isHauling && leftWall[i] === 0)) return undefined
    const cell = grid.cellOf(store.overX[i]!, store.overZ[i]!)
    // a low one is gone over at a run, in less time than the arms take to get round it: taken out of it they jerk, which shows more than a hand in it
    if (cell < 0 || grid.occ[cell] === CELL.LOW_WALL) return undefined
    const yaw = isOver ? store.yaw[i]! : wallYaw[i]!
    wallAt.hands = isHauling ? 'take' : isOver ? (leftWall[i] === 1 ? 'leave' : 'over') : undefined
    wallAt.along = (place.x - store.overX[i]!) * Math.sin(yaw) + (place.z - store.overZ[i]!) * Math.cos(yaw)
    // (the frame before is still in the memory it is mixed in)
    wallAt.since = dt
    wallAt.starts = fade[i]! <= dt * 1.5
    wallAt.turn = Math.atan2(Math.sin(place.yaw - yaw), Math.cos(place.yaw - yaw))
    wallAt.height = grid.occH[cell]! - heaped[i]! - (isOver ? pure.overWallLiftAt(store.over[i]!, store.overHeight[i]!, store.overWay[i]!) : 0)
    return wallAt
  }

  /** The pose agent `i` shows: the sample, or during a fade its mix with the pose it showed at the change. */
  const shownPose = (kind: Kind, i: number, sample: pure.MixablePose, isNear: boolean, dt: number): pure.MixablePose => {
    const was = from[i]
    const limp = clip[i] === 5 || clip[i] === THROWN_CLIP
    // the dead change one part after another
    const follows = undead && !limp
    const lasts = follows ? pure.UNDEAD_FOLLOW_SECONDS : CROSS_FADE
    if (!was || fade[i]! >= Math.max(lasts, fadeSecondsOf(limp))) return sample
    const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
    if (follows) pure.undeadFollow(kind.skeleton, was, sample, fade[i]!, out, isNear ? wallOf(i, dt) : undefined)
    else fadeInto(kind.skeleton, was, sample, fade[i]!, limp, out, lasts)
    // in the air the body is where the flight has it, whatever pose it is leaving
    if (clip[i] === THROWN_CLIP) pure.liftPose(out, sample.position[1]!)
    return out
  }

  /** How much of what never stops in a dead body shows in each thing it does, and how far it leans over its feet meanwhile (`createUndeadLife`). */
  const LIFE: Partial<Record<ClipCode, readonly [share: number, leans: number]>> = { 1: [1, 1], 2: [0.7, 0], 3: [0.45, 0], 10: [0.7, 0], 11: [0.7, 0], [REACH_CLIP]: [0.55, 0], 4: [0.4, 0.4], [RISE_CLIP]: [0, 0] }
  /** The ways of standing and of walking a body goes through (`undeadMedley`), of each kind. */
  const pools = new WeakMap<Kind, { readonly stand: readonly pure.MedleyWay[]; /** By the side it drags: the trunk goes with the legs. */ readonly walk: readonly (readonly pure.MedleyWay[])[]; readonly reach: readonly (readonly pure.MedleyWay[])[]; readonly run: readonly (readonly pure.MedleyWay[])[]; /** How it carries its head as it walks: as the walks do, or as one that stands. */ readonly heads: readonly pure.MedleyWay[] }>()
  const poolsOf = (kind: Kind) => {
    let pool = pools.get(kind)
    if (!pool) {
      const walks = (isReaching: boolean): Table[][] => [0, 1].map((side) => kind.walks.slice(side * WALKS_PER_SIDE, (side + 1) * WALKS_PER_SIDE).filter((_, n) => n >= 3 === isReaching))
      pools.set(kind, (pool = { stand: [...kind.stances, ...kind.twistedStances].map((pose) => ({ frames: [pose] })), walk: walks(false), reach: walks(true), run: [0, 1].map((side) => kind.runs.slice(side * RUNS_PER_SIDE, (side + 1) * RUNS_PER_SIDE)), heads: [...walks(false).flat(), ...kind.stances.map((pose) => ({ frames: [pose] }))] }))
    }
    return pool
  }
  /** `pose` with its trunk, head and arms on their way through the ways of doing what it does, `weight` of it. */
  const medleyOf = (kind: Kind, i: number, weight: number, pose: pure.MixablePose): pure.MixablePose => {
    const code = clip[i]! as ClipCode
    if (code !== 1 && (!isGait(code) || code === CHARGE_CLIP)) return pose
    const asked = shownAs.get(owner[i]!)
    if (asked && (asked.stance !== undefined || asked.walk !== undefined)) return pose
    const pools = poolsOf(kind)
    const side = code === 10 ? 0 : code === 11 ? 1 : code === 3 ? shortSideOf(owner[i]!) : dragSideOf(owner[i]!)
    const pool = code === 1 ? pools.stand : pools[code === REACH_CLIP ? 'reach' : code === 3 ? 'run' : 'walk'][side]!
    const out = (medleyPose[i] = fitted(medleyPose[i]!, kind.skeleton))
    pure.undeadMedley(kind.skeleton, pose, pool, code === 1 ? 0 : clipT[i]!, code === 3 ? lifeClock * RUN_MEDLEY_PACE : lifeClock, owner[i]!, weight, out, code === 1 || code === 3 ? pool : pools.heads)
    return out
  }
  /** Agent `i` in `pose`, with what its slack body does by itself; a living one as it is. */
  const livingPose = (kind: Kind, k: number, i: number, dt: number, pose: pure.MixablePose): pure.MixablePose => {
    const { store } = crowd
    if (clip[i] === RISE_CLIP) {
      sinceRise[i] = Math.min(-1e-3, store.balanceTimer[i]! - pure.undeadRiseSecondsOf(riseWayOf(i)))
    } else sinceRise[i] = Math.max(0, sinceRise[i]!) + dt
    const life = undead && !store.crawl[i] ? LIFE[clip[i]! as ClipCode] : undefined
    // with its hands or its mouth on someone it moves as the hold has it: its sway would take the hands off and the face through the skin
    const isOn = bites.size > 0 && bites.has(owner[i]!)
    lifeShare[i] = !life ? 0 : isOn ? Math.max(0, lifeShare[i]! - dt / BITES_STILL) : Math.min(1, lifeShare[i]! + dt / LIFE_IN)
    if (!life) return pose
    const out = (alivePose[i] = fitted(alivePose[i]!, kind.skeleton))
    const eased = lifeShare[i]!
    lives[k]!(medleyOf(kind, i, eased, pose), lifeClock + unit(owner[i]!, 4, SALT.GAIT) * 600, owner[i]!, life[0] * eased * (isTwisted(i) ? pure.UNDEAD_TWISTED.jerks : 1), life[1] * eased, sinceRise[i]!, risesDone[i]!, out)
    return out
  }

  /** The pose agent `i` is drawn in: `pose`, with the jerk of the rounds that hit it lately. */
  const jerkedPose = (kind: Kind, i: number, dt: number, pose: pure.MixablePose): pure.MixablePose => {
    const { store } = crowd
    const wasJerked = isJerked[i] === 1
    isJerked[i] = store.hitLeft[i]! > 0 ? 1 : 0
    if (!isJerked[i]) return pose
    const carried = pure.flinchLoadOf(kind.skeleton, pose)
    load[i] = wasJerked ? load[i]! + (carried - load[i]!) * (1 - Math.exp(-dt / LOAD_SECONDS)) : carried
    const out = (jerked[i] = fitted(jerked[i]!, kind.skeleton))
    pure.flinchPose(kind.skeleton, pose, store.flinch, i * pure.FLINCH_SIZE, hitSecondsOf(store, i), out, load[i]!)
    return out
  }

  const forgetCorpse = (id: number, held: CorpseDrawn): void => {
    gpu.remove(held.body)
    if (held.from) spare.push(held.from)
    if (held.mixed) spare.push(held.mixed)
    if (held.rest) spare.push(held.rest)
    if (held.jerked) spare.push(held.jerked)
    if (held.laid) spare.push(held.laid)
    if (held.struck) spare.push(held.struck.pose)
    spare.push(held.sampled)
    corpseBodies.delete(id)
  }

  /** Slot `slot` holds no dead body any more (it landed, or the slot is another's): its pose goes to its corpse, its GPU body away. */
  const endFlight = (slot: number): void => {
    const flight = flights[slot]!
    flight.on = false
    if (!flight.body) return
    remember(flight.identity, flight.kind, flight.shown, THROWN_CLIP)
    gpu.remove(flight.body)
    flight.body = null
    flight.shown = null
  }

  return {
    warm,
    update(dt, frame) {
      if (!warming) void warm()
      wounds?.begin()
      frameNo++
      lifeClock += dt
      drawn = 0
      const store = crowd.store
      const cx = frame.camera.x
      const cz = frame.camera.z
      const fx = -Math.sin(frame.viewYaw)
      const fz = -Math.cos(frame.viewYaw)
      const far2 = drawDistance * drawDistance
      const near2 = nearAll * nearAll
      const full2 = fullRate * fullRate
      const seen = (x: number, z: number): number => {
        const dx = x - cx
        const dz = z - cz
        const d2 = dx * dx + dz * dz
        if (d2 > far2) return -1
        if (d2 > near2 && dx * fx + dz * fz < 0) return -1
        return d2
      }
      // the agents that left their row since the last frame (the store moves its last agent into the row of one removed)
      leaver.count = 0
      const rows = Math.max(lastN, store.n)
      for (let i = 0; i < rows; i++) if (owned[i] && (i >= store.n || owner[i] !== store.identity[i])) leave(i)
      for (let slot = 0; slot < flights.length; slot++) if (flights[slot]!.on && (thrown!.agent[slot] === FREE_SLOT || flights[slot]!.identity !== thrown!.identity[slot])) endFlight(slot)
      for (let i = store.n; i < lastN; i++) release(i)
      lastN = store.n
      layHeap()
      for (let i = 0; i < store.n; i++) {
        const d2 = seen(store.x[i]!, store.z[i]!)
        const k = lookIndex(store.height[i]!, store.identity[i], store.outfit[i])
        const kind = kinds[k]!
        if (d2 < 0 || !kind.ready) {
          if (bodies[i]) release(i)
          continue
        }
        if (bodies[i] && bodyKind[i] !== k) release(i)
        let fresh = false
        if (!bodies[i]) {
          const body = gpu.add(kind.skeleton, decayAt(kind, store.age[i]), store.capacity)
          if (!body) continue
          bodies[i] = body
          bodyKind[i] = k
          fresh = true
        }
        if (!owned[i]) {
          adopt(i, kind)
          gpu.setMarks(bodies[i]!, marksOf.get(owner[i]!) ?? NO_MARKS)
        }
        const turning = arrivals.size > 0 ? arrivals.get(owner[i]!) : undefined
        if (turning && turning.seconds <= turning.turnsIn) {
          gpu.setDecayShare(bodies[i]!, turning.turnsIn > 0 ? smooth(turning.seconds / turning.turnsIn) : 1)
          turning.seconds = turning.seconds + dt > turning.turnsIn && turning.seconds < turning.turnsIn ? turning.turnsIn : turning.seconds + dt
        }
        stoodPlaceOf(store, i, lies, place)
        copyPlace(place, unmoved)
        surroundings.move(owner[i]!, place)
        // a flight's height is in its pose
        const flies = slotOf(i) >= 0 && kind.fall !== null
        place.y = (groundAt ? steppedGround(i, groundAt(place.x, place.z), dt, fresh) : 0) + (flies ? 0 : heapedAt(i, dt, fresh))
        if (store.over[i]! > 0) place.y += pure.overWallLiftAt(store.over[i]!, store.overHeight[i]!, store.overWay[i]!)
        place.yaw = store.renderYaw[i]!
        const sample = agentPose(kind, i, dt, frame.target, d2 <= full2)
        copyPlace(place, drawnAt[i]!)
        drawn++
        // a far body writes its bones one frame in `farEvery`; on the others they only go to its place. One that a round jerks is over in a few frames: it writes every one, and the one it is over in
        if (!fresh && !flies && !isJerked[i] && store.hitLeft[i]! <= 0 && d2 > full2 && (frameNo + i) % farEvery !== 0) {
          if (shown[i]) wounds?.draw(kind.skeleton, drawnPoses[i] ?? shown[i]!, place, store.missing[i])
          gpu.move(bodies[i]!, place)
          continue
        }
        // what it does by itself is in what it changes to, never laid over the change: the pose it leaves has its own in it already
        let pose = shownPose(kind, i, d2 <= full2 ? livingPose(kind, k, i, dt, sample) : sample, d2 <= full2, dt)
        const pack = crowd.pack
        if (pack?.types[store.type[i]!]?.traits?.limbCombat && !store.crawl[i] && store.balance[i] === BALANCE.STANDING) {
          const left = store.missing[i]! & MISSING.ARM_L ? 1 : store.armHp[i * 2]! / pack.segments.arm
          const right = store.missing[i]! & MISSING.ARM_R ? 1 : store.armHp[i * 2 + 1]! / pack.segments.arm
          if (left <= 0.5 || right <= 0.5) {
            const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
            pose = armWriters[k]!(pose, out, left, right)
          }
        }
        if (clip[i] === 9 && kind.crawl && (store.missing[i]! & (MISSING.LEG_L | MISSING.LEG_R))) {
          const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
          if (out !== pose) copyPose(pose, out)
          dragThigh[k]!(out, store.missing[i]!, TURN * clipT[i]! / kind.crawl.duration, Math.min(1, fade[i]! / CROSS_FADE))
          pose = out
        }
        const isAtLeg = clip[i] === 9 && frame.target?.alive === true && (store.missing[i]! & MISSING.JAW) === 0 && Math.hypot(store.x[i]! - frame.target.x, store.z[i]! - frame.target.z) < CRAWL_BITE.within
        biting[i] = clip[i] === 9 ? Math.min(1, Math.max(0, biting[i]! + (isAtLeg ? dt : -dt) / CRAWL_BITE.ease)) : 0
        if (biting[i]! > 0) {
          biteT[i] = biteT[i]! + dt
          const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
          if (out !== pose) copyPose(pose, out)
          crawlBite[k]!(out, armCanStrike(store, i, 'R') ? 1 : 0, biteT[i]!, biting[i]!)
          pose = out
        }
        shown[i] = pose
        const jerkedBody = jerkedPose(kind, i, dt, pose)
        const ownPose = (injured[i] = fitted(injured[i]!, kind.skeleton))
        const brokenPose = withBrokenFoot(kind.skeleton, owner[i]!, store.missing[i]!, balancedPose(kind, i, dt, foldedPose(kind, i, dt, jerkedBody)), ownPose)
        // a run leaves the floor, a flight and the way over a wall are where they are
        const isGrounded = !flies && clip[i] !== 3 && clip[i] !== CHARGE_CLIP && clip[i] !== BRAKE_CLIP && clip[i] !== THROWN_CLIP && clip[i] !== OVER_CLIP && clip[i] !== LUNGE_CLIP && clip[i] !== CLIMB_CLIP
        const isDown = isGrounded && (store.crawl[i] === 1 || store.balance[i] === BALANCE.FALLEN || store.balance[i] === BALANCE.GETTING_UP) && !bites.has(owner[i]!)
        const flat = isGrounded && d2 <= full2 ? onFloor(kind.skeleton, brokenPose, store.missing[i]!, ownPose) : brokenPose
        const drawnPose = (drawnPoses[i] = isDown && d2 <= full2 ? surroundings.settle(kind.skeleton, flat, place, ownPose, copyPose, isLying(i) ? { id: owner[i]!, base: heaped[i]!, dt, frame: frameNo } : undefined) : flat)
        // by its hands it is as far off the wall as they have it, and it throws itself at the top: on it they are not in the wall
        const isHauling = clip[i] === CLIMB_CLIP && CLIMB_WAYS[ownWay[i]!] === 'hauls'
        unmoved.yaw = place.yaw
        surroundings.look(owner[i]!, kind.skeleton, drawnPose, unmoved, store.x[i]!, store.z[i]!, limbsOffOf(store.missing[i]!), (isGrounded || (clip[i] === CLIMB_CLIP && !isHauling)) && !bites.has(owner[i]!), dt, frameNo, isHauling)
        if (undead && clip[i] === RISE_CLIP && options.onBodySound && d2 <= full2) soundRise(kind, i, dt, drawnPose)
        wounds?.draw(kind.skeleton, drawnPose, place, store.missing[i])
        if (lostBy[i] !== store.identity[i]) lostBy[i] = store.identity[i]!
        else if (store.missing[i]! & ~hadLost[i]!) for (const torn of severed.sever(kind.skeleton, decayAt(kind, store.age[i]), drawnPose, place, store.missing[i]! & ~hadLost[i]!, hadLost[i]!)) options.onPart?.(i, torn)
        hadLost[i] = store.missing[i]!
        gpu.set(bodies[i]!, drawnPose, place, 0, bitsOf(decayAt(kind, store.age[i]), store.identity[i], store.missing[i]!, store.helmet[i] === 1))
      }
      severed.update(dt, (skeleton, pose, at, flag) => wounds?.draw(skeleton, pose, at, flag, true))
      // the dead still in the air: they left the store when they died and are in the ledger only when they land
      for (let slot = 0; slot < flights.length; slot++) {
        const data = thrown!.agent[slot] === CARRIED_BODY ? thrown!.corpse[slot] : null
        if (!data) continue
        const flight = flights[slot]!
        const k = lookIndex(data.height, data.identity, data.outfit)
        const kind = kinds[k]!
        const x = thrown!.x[slot]!
        const z = thrown!.z[slot]!
        if (seen(x, z) < 0 || !kind.ready || !kind.fall) {
          if (flight.body) gpu.remove(flight.body)
          flight.body = null
          flight.shown = null
          continue
        }
        place.x = x
        place.z = z
        place.y = groundAt ? groundAt(x, z) : 0
        place.yaw = data.yaw
        if (!flight.body) {
          flight.body = gpu.add(kind.skeleton, decayAt(kind, data.infectionAge), store.capacity)
          if (!flight.body) continue
          flight.kind = k
          gpu.setMarks(flight.body, marksOf.get(thrown!.identity[slot]!) ?? NO_MARKS)
          const l = takeLeaver(thrown!.identity[slot]!)
          // one that was already drawn flying goes on as it was; else it leaves the ground from the pose it showed
          flight.fade = l >= 0 && leaver.clip[l] !== THROWN_CLIP ? 0 : FADE_DONE
          if (l >= 0) {
            copyPose(leaver.pose[l]!, (flight.from = fitted(flight.from, kind.skeleton)))
            // one that lay was drawn from where it stood, its flight from where the crowd had it
            if (flight.fade === 0) seenFrom(kind.skeleton, flight.from, leaverAt[l]!, place)
          }
        } else if (flight.fade < FADE_DONE) flight.fade += dt
        let pose = flightPose(kind, slot, corpseSideOf(data), dt)
        if (flight.fade < fadeSecondsOf(true)) {
          const out = (flight.mixed = fitted(flight.mixed, kind.skeleton))
          fadeInto(kind.skeleton, flight.from!, pose, flight.fade, true, out)
          pure.liftPose(out, pose.position[1]!)
          pose = out
        }
        flight.shown = pose
        pose = withBrokenFoot(kind.skeleton, corpseIdentityOf(data), data.missing, pose)
        drawn++
        wounds?.draw(kind.skeleton, pose, place, data.missing)
        gpu.set(flight.body, pose, place, 0, bitsOf(decayAt(kind, data.infectionAge), data.identity, data.missing, data.helmet === true))
      }
      // the dead: a knockout's fall from the moment they died (from the pose they showed, when the drawing saw them die), held on the floor
      for (const entry of crowd.corpses.entries) {
        const { data } = entry
        const k = lookIndex(data.height, data.identity, data.outfit)
        const kind = kinds[k]!
        let held = corpseBodies.get(entry.id)
        // the ledger's place is where the body ends; it is drawn, and seen, where it is now on the way there from where it died
        corpsePlaceAt(data, entry.age, place)
        copyPlace(place, unmoved)
        if (data.identity !== undefined) surroundings.move(data.identity, place)
        const d2 = seen(place.x, place.z)
        if (d2 < 0 || !kind.ready || !kind.fall) {
          if (held) forgetCorpse(entry.id, held)
          continue
        }
        if (!held) {
          const body = gpu.add(kind.skeleton, decayAt(kind, data.infectionAge), store.capacity)
          if (!body) continue
          // a corpse falls once and holds on the floor: a level of detail lower than a body on its feet
          gpu.setStill(body, true)
          if (data.identity !== undefined) gpu.setMarks(body, marksOf.get(data.identity) ?? NO_MARKS)
          // the pose it showed last, when the drawing saw it die or land
          const l = data.identity === undefined ? -1 : takeLeaver(data.identity)
          let was: pure.MixablePose | null = null
          let mix: pure.MixablePose | null = null
          if (l >= 0) {
            was = takePose(kind.skeleton)
            copyPose(leaver.pose[l]!, was)
            mix = takePose(kind.skeleton)
            // killed in the step that stood it up: the pose is from where it rose, the ledger from where it stood
            if (leaver.clip[l] === RISE_CLIP && data.balance !== BALANCE.GETTING_UP) {
              place.y = groundAt ? groundAt(place.x, place.z) : 0
              place.yaw = data.yaw
              seenFrom(kind.skeleton, was, leaverAt[l]!, place)
            }
          }
          const n = corpseSideOf(data)
          // one that died getting up goes on from there: the pose the drawing showed, else its get-up at that second (what the ledger says is enough to choose where it ends)
          const rise = data.balance === BALANCE.GETTING_UP ? riseOf(kind, 0, n) : null
          // A crawler already lies on the ground. Blend out of that pose instead of replaying a standing death.
          const rising = l >= 0 && leaver.clip[l] === 9 && was ? was : rise && frameAt(rise, data.balanceSeconds ?? 0)
          if (rising && !was) {
            was = takePose(kind.skeleton)
            copyPose(rising, was)
            mix = takePose(kind.skeleton)
          }
          // it falls the way it faces: the lying pose turned to its heading, or it would spin on the floor to the clip's
          const rest = rising && takePose(kind.skeleton)
          if (rest) pure.facePose(kind.skeleton, restOf(kind, rising), rising, rest)
          held = { body, kind: k, seen: frameNo, side: n, heaped: l >= 0 ? leaverHeaped[l]! : heap.baseOf(corpseHeapId(entry.id, data.identity)), pace: 1 + CORPSE_PACE_SPREAD * (2 * unit(corpseIdentityOf(data), 0, SALT.PACE) - 1), start: corpseStartOf(fallOf(kind, n), data), rest, from: was, mixed: mix, jerked: data.flinch ? takePose(kind.skeleton) : null, sampled: takePose(kind.skeleton), load: -1, struck: null, last: null, x: data.x, z: data.z }
          corpseBodies.set(entry.id, held)
        } else held.seen = frameNo
        drawn++
        const rolls = data.roll && rollTableOf(kind, data.roll.rolling, data.roll.side)
        const fall = rolls ?? fallOf(kind, held.side)
        // the fall from where the body was when it died, at the corpse's pace; the body goes on from where it died at the speed it had, then slides to a stop where the crowd says it lies
        const t = rolls ? data.roll!.from + entry.age : held.start + entry.age * held.pace
        const sample = held.rest ?? (d2 <= full2 ? poseAt(kind.skeleton, fall, t, held.sampled) : frameAt(fall, t))
        const heapId = corpseHeapId(entry.id, data.identity)
        // past the fall, the slide and the fade the pose holds: its bones are written again only when it is new, still falling, sliding or sinking
        const still = held.last === sample && entry.sink === 0 && t >= fall.duration && held.x === unmoved.x && held.z === unmoved.z && unmoved.x === data.x && unmoved.z === data.z && !held.isMoving && Math.abs(heap.baseOf(heapId) - held.heaped) < 1e-3
        const onto = heap.baseOf(heapId) - held.heaped
        held.heaped += Math.max(-HEAP_DOWN * dt, Math.min(HEAP_UP * dt, onto))
        held.x = unmoved.x
        held.z = unmoved.z
        place.y = (groundAt ? groundAt(place.x, place.z) : 0) + held.heaped - entry.sink * CORPSE_SINK_DEPTH
        place.yaw = corpseYawAt(data, entry.age)
        if (still && !held.struck) {
          surroundings.keep(heapId, frameNo)
          wounds?.draw(kind.skeleton, sample, place, data.missing)
          continue
        }
        let pose = sample
        if (held.rest) {
          if (!goLimp(kind.skeleton, held.from!, held.rest, entry.age, held.mixed!)) pose = held.mixed!
        } else if (held.from && held.mixed && entry.age < fadeSecondsOf(true)) {
          fadeInto(kind.skeleton, held.from, pose, entry.age, true, held.mixed)
          pose = held.mixed
        }
        if (held.jerked && data.flinch && entry.age < pure.FLINCH_SECONDS) {
          const carried = pure.flinchLoadOf(kind.skeleton, pose)
          held.load = held.load < 0 ? carried : held.load + (carried - held.load) * (1 - Math.exp(-dt / LOAD_SECONDS))
          pure.flinchPose(kind.skeleton, pose, data.flinch, 0, entry.age, held.jerked, held.load)
          pose = held.jerked
        }
        held.last = pose
        if (held.struck) {
          held.struck.seconds += dt
          pure.flinchPose(kind.skeleton, pose, held.struck.flinch, 0, held.struck.seconds, held.struck.pose, 0)
          pose = held.struck.pose
          if (held.struck.seconds >= pure.FLINCH_SECONDS) {
            // written once more, as it lay
            spare.push(held.struck.pose)
            held.struck = null
            held.last = null
          }
        }
        pose = withBrokenFoot(kind.skeleton, corpseIdentityOf(data), data.missing, pose)
        if (d2 <= full2) {
          const laid = (held.laid ??= takePose(kind.skeleton))
          pose = surroundings.settle(kind.skeleton, onFloor(kind.skeleton, pose, data.missing, laid), place, laid, copyPose, { id: heapId, base: held.heaped, dt, frame: frameNo })
        }
        unmoved.yaw = place.yaw
        held.isMoving = (data.identity !== undefined && surroundings.look(data.identity, kind.skeleton, pose, unmoved, unmoved.x + (data.hips?.dx ?? 0), unmoved.z + (data.hips?.dz ?? 0), limbsOffOf(data.missing), true, dt, frameNo)) || (d2 <= full2 && surroundings.isSettling(heapId))
        wounds?.draw(kind.skeleton, pose, place, data.missing)
        gpu.set(held.body, pose, place, 0, bitsOf(decayAt(kind, data.infectionAge), data.identity, data.missing, data.helmet === true))
      }
      if (frameNo % 600 === 0) surroundings.sweep(frameNo)
      // the living among the horde: the walk or the run by their speed
      for (const civilian of options.civilians?.() ?? []) {
        const kind = civilianKinds[Math.abs(civilian.k) % civilianKinds.length]!
        const had = civilianBodies.get(civilian)
        const d2 = seen(civilian.x, civilian.z)
        if (NOT_A_PERSON.has(civilian.state) || d2 < 0 || !kind.ready) {
          if (had) {
            gpu.remove(had.body)
            civilianBodies.delete(civilian)
          }
          continue
        }
        let held = had
        if (!held) {
          const body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          // its own phase and cadence from its id, as an agent's from its identity
          const id = identityOfName(civilian.id)
          gpu.setMarks(body, civilianMarks.get(civilian) ?? NO_MARKS)
          civilianBodies.set(civilian, (held = { body, t: unit(id, 0, SALT.PHASE), seen: frameNo, cadence: 1 + RATE_SPREAD * (2 * unit(id, 0, SALT.RATE) - 1), running: false, sampled: pure.createMixablePose(kind.skeleton), acted: null, pose: null, struck: null }))
        } else held.seen = frameNo
        const speed = Math.hypot(civilian.vx, civilian.vz)
        const running = !civilian.limp && speed > runFrom(kind, true) + (held.running ? -GAIT_BAND / 2 : GAIT_BAND / 2) && kind.run !== null
        held.running = running
        const table = speed < MOVING ? null : running ? kind.run : civilian.limp ? (civilian.limp === 'L' ? kind.walkLimpLeft : kind.walkLimpRight) : kind.walk
        let pose = kind.idle!.frames[0]!
        if (table) {
          held.t = (held.t + (dt * held.cadence * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / (running ? kind.runSpeed : kind.walkSpeed)))) / table.duration) % 1
          pose = d2 <= full2 ? poseAt(kind.skeleton, table, held.t * table.duration, held.sampled) : frameAt(table, held.t * table.duration)
        }
        if (civilian.action) pose = actedPose(kind, civilian.action, pose, held, dt)
        if (held.struck) {
          held.struck.seconds += dt
          pure.flinchPose(kind.skeleton, pose, held.struck.flinch, 0, held.struck.seconds, held.struck.pose)
          pose = held.struck.pose
          if (held.struck.seconds >= pure.FLINCH_SECONDS) held.struck = null
        }
        drawn++
        place.x = civilian.x
        place.z = civilian.z
        place.y = civilian.y ?? (groundAt ? groundAt(civilian.x, civilian.z) : 0)
        place.yaw = civilian.yaw
        held.pose = pose
        gpu.set(held.body, pose, place)
      }
      for (const [civilian, held] of civilianBodies)
        if (held.seen !== frameNo) {
          gpu.remove(held.body)
          civilianBodies.delete(civilian)
        }
      for (const [id, held] of corpseBodies) if (held.seen !== frameNo) forgetCorpse(id, held)
      gpu.commit(frame.camera)
    },
    drawDistance,
    get drawn() {
      return drawn
    },
    get drawCalls() {
      return gpu.drawCalls
    },
    get triangles() {
      return gpu.triangles
    },
    get uploadedBytes() {
      return gpu.uploadedBytes
    },
    get supported() {
      return gpu.supported
    },
    get kinds() {
      return kinds.map((kind) => ({
        ready: kind.ready,
        fall: kind.fall !== null,
        clips: [...(kind.walk ? [HORDE_CLIPS.walk] : []), ...(kind.run ? [HORDE_CLIPS.run] : []), ...HORDE_CLIPS.strikes.slice(0, kind.strikes.length)],
        rises: SIDES.flatMap((name, n) => (kind.rises[n] ? [pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[name] })!.up] : [])),
      }))
    },
    clipOf(i) {
      return bodies[i] ? CLIP_NAMES[clip[i]!]! : 'none'
    },
    poseOf(i) {
      return bodies[i] ? (drawnPoses[i] ?? shown[i]!) : null
    },
    openEndOf(i, region) {
      const k = drawnRowOf(i)
      const pose = k < 0 ? null : (drawnPoses[k] ?? shown[k])
      const kind = kinds[bodyKind[k]!]
      const end = pose && kind ? openEndOf(crowd.store.missing[i]!, region) : null
      if (!pose || !kind || !end) return null
      const { x, y, z, yaw } = drawnAt[k]!
      const [from, to] = [kind.skeleton.index.get(end.joint)! * 3, kind.skeleton.index.get(end.to)! * 3]
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
      const way = [0, 1, 2].map((axis) => pose.position[to + axis]! - pose.position[from + axis]!) as [number, number, number]
      const at = way.map((value, axis) => pose.position[from + axis]! + value * end.share) as [number, number, number]
      const length = Math.hypot(...way) || 1
      return { point: [x + c * at[0] + s * at[2], y + at[1], z - s * at[0] + c * at[2]], direction: [(c * way[0] + s * way[2]) / length, way[1] / length, (c * way[2] - s * way[0]) / length] }
    },
    mouthOf(i) {
      const k = drawnRowOf(i)
      const pose = k < 0 ? null : (drawnPoses[k] ?? shown[k])
      const kind = kinds[bodyKind[k]!]
      if (!pose || !kind) return null
      const head = kind.skeleton.index.get('head')!
      const [x, y, z] = pure.mouthPointOf(kind.skeleton)
      const [qx, qy, qz, qw] = [0, 1, 2, 3].map((n) => pose.orientation[head * 4 + n]!) as [number, number, number, number]
      const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)]
      const px = pose.position[head * 3]! + x + qw * tx + qy * tz - qz * ty
      const py = pose.position[head * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
      const pz = pose.position[head * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
      const at = drawnAt[k]!
      const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)]
      return [at.x + c * px + s * pz, at.y + py, at.z - s * px + c * pz]
    },
    bodyVolumes(i) {
      const k = drawnRowOf(i)
      const pose = k < 0 ? null : (drawnPoses[k] ?? shown[k])
      return pose ? volumeWriters[bodyKind[k]!]!(pose, drawnAt[k]!, crowd.store.missing[i]!) : undefined
    },
    wound(i, ray) {
      const k = drawnRowOf(i)
      const body = bodies[k]
      if (!body) return null
      const hit = gpu.restHitOf(body, ray)
      if (!hit) return null
      markSkin(owner[k]!, body, { x: hit.rest[0], y: hit.rest[1], z: hit.rest[2], radius: ray.radius })
      return hit.point
    },
    bodyHit(i, origin, direction) {
      const k = drawnRowOf(i)
      const body = bodies[k]
      if (!body) return undefined
      const hit = skinHit(body, regionsOf[bodyKind[k]!]!, origin, direction)
      if (hit?.region !== 0) return hit
      const { eyes, isFaceOnly } = eyesInWay(k, origin, direction)
      return eyes ? { ...hit, eyes, ...(isFaceOnly ? { fatalHit: false } : {}) } : hit
    },
    eyesInWay: (i, origin, direction, reach) => eyesInWay(drawnRowOf(i), origin, direction, reach).eyes,
    aimBodyOf(i) {
      const k = drawnRowOf(i)
      const pose = k < 0 ? null : (drawnPoses[k] ?? shown[k])
      const kind = kinds[bodyKind[k]!]
      if (!pose || !kind) return null
      const { x, y, z, yaw } = drawnAt[k]!
      return { skeleton: kind.skeleton, posed: pose, id: owner[k]!, frame: { x, y, z, yaw } }
    },
    corpseHit(origin, direction, reach, passes) {
      let best: ReturnType<MannequinHorde['corpseHit']> = null
      for (const [id, held] of corpseBodies) {
        if (passes?.has(id)) continue
        const y = (groundAt ? groundAt(held.x, held.z) : 0) + 0.2
        const along = (held.x - origin[0]) * direction[0] + (y - origin[1]) * direction[1] + (held.z - origin[2]) * direction[2]
        const off2 = (held.x - origin[0]) ** 2 + (y - origin[1]) ** 2 + (held.z - origin[2]) ** 2 - along * along
        if (off2 > LYING_REACH ** 2 || along < -LYING_REACH || along - LYING_REACH > (best?.distance ?? reach)) continue
        const hit = skinHit(held.body, regionsOf[held.kind]!, origin, direction)
        if (hit && hit.distance < (best?.distance ?? reach)) best = { ...hit, id }
      }
      return best
    },
    woundCorpse(id, ray, share = 0.5) {
      const held = corpseBodies.get(id)
      const data = crowd.corpses.entries.find((entry) => entry.id === id)?.data
      const hit = held && gpu.restHitOf(held.body, ray)
      if (!held || !data || !hit) return null
      const { skeleton } = kinds[held.kind]!
      const mark = { x: hit.rest[0], y: hit.rest[1], z: hit.rest[2], radius: ray.radius }
      if (data.identity === undefined) gpu.setMarks(held.body, [mark])
      else markSkin(data.identity, held.body, mark)
      held.struck = struckBy(regionsOf[held.kind]!.region[hit.bone]! as Region, ray, data.yaw, share, true, held.struck?.pose ?? takePose(skeleton))
      return hit.point
    },
    civilianPoseOf(civilian) {
      return civilianBodies.get(civilian)?.pose ?? null
    },
    woundCivilian(civilian, ray, share = 0) {
      const held = civilianBodies.get(civilian)
      const body = held?.body
      if (!ray) {
        civilianMarks.delete(civilian)
        if (body) gpu.setMarks(body, NO_MARKS)
        return null
      }
      const hit = body ? gpu.restHitOf(body, ray) : null
      if (!body || !hit) return null
      const marks = [...(civilianMarks.get(civilian) ?? []), { x: hit.rest[0], y: hit.rest[1], z: hit.rest[2], radius: ray.radius }].slice(-MARKS_PER_BODY)
      civilianMarks.set(civilian, marks)
      gpu.setMarks(body, marks)
      const kind = Math.abs(civilian.k) % civilianKinds.length
      if (held && share > 0) held.struck = struckBy(civilianRegions[kind]!.region[hit.bone]! as Region, ray, civilian.yaw, share, false, held.struck?.pose ?? pure.createMixablePose(civilianKinds[kind]!.skeleton))
      return hit.point
    },
    civilianHit(origin, direction, reach, passes) {
      let best: ReturnType<MannequinHorde['civilianHit']> = null
      for (const [civilian, held] of civilianBodies) {
        if (passes?.has(civilian)) continue
        const y = (groundAt ? groundAt(civilian.x, civilian.z) : 0) + STANDING_MIDDLE
        const along = (civilian.x - origin[0]) * direction[0] + (y - origin[1]) * direction[1] + (civilian.z - origin[2]) * direction[2]
        const off2 = (civilian.x - origin[0]) ** 2 + (y - origin[1]) ** 2 + (civilian.z - origin[2]) ** 2 - along * along
        if (off2 > STANDING_REACH ** 2 || along < -STANDING_REACH || along - STANDING_REACH > (best?.distance ?? reach)) continue
        const hit = skinHit(held.body, civilianRegions[Math.abs(civilian.k) % civilianKinds.length]!, origin, direction)
        if (hit && hit.distance < (best?.distance ?? reach)) best = { ...hit, civilian }
      }
      return best
    },
    civilianBodyOf(civilian) {
      const { skeleton, idle } = civilianKinds[Math.abs(civilian.k) % civilianKinds.length]!
      const pose = civilianBodies.get(civilian)?.pose ?? idle?.frames[0]
      if (!pose) return null
      const posed = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pose.angles, posed, false)
      posed.position.set(pose.position)
      posed.orientation.set(pose.orientation)
      return { skeleton, posed }
    },
    flightPoseOf(slot) {
      return flights[slot]?.shown ?? null
    },
    showAs(id, way) {
      if (way) shownAs.set(id, way)
      else if (!shownAs.delete(id)) return
      changedWays.add(id)
    },
    arriveAs(id, arrival) {
      const kind = kinds.findIndex(({ look }) => look.cast === arrival.cast)
      if (kind < 0) return
      const marks = arrival.was && civilianMarks.get(arrival.was)
      if (marks) marksOf.set(id, marks)
      arrivals.set(id, { kind, arrival, turnsIn: arrival.turnsIn ?? 0, seconds: 0 })
      if (arrivals.size > MARKED_BODIES) arrivals.delete(arrivals.keys().next().value!)
    },
    hastenTurn(id, seconds) {
      const arrived = arrivals.get(id)
      const kind = arrived && kinds[arrived.kind]
      if (!arrived || !kind) return
      const start = arrived.turnsIn - (kind.turning?.duration ?? 0)
      if (arrived.seconds < start) arrived.seconds = Math.min(start, arrived.seconds + seconds)
    },
    biteOf(i, victim, site, side) {
      const isLying = site === 'leg' && crowd.store.crawl[i] === 1
      return holdOf(i, victim, `${site}:${side}:${isLying}`, (skeleton) => pure.biteHoldOf(skeleton, victim, site, side, isLying))
    },
    packBiteOf(i, victim, seat, count) {
      if (crowd.store.crawl[i]) return null
      return holdOf(i, victim, `pack:${seat}:${count}`, (skeleton) => pure.packHoldOf(skeleton, victim, seat, count))
    },
    biteAs(id, bite) {
      const was = bites.get(id)
      if (!bite) {
        if (bites.delete(id)) changedWays.add(id)
        return
      }
      const i = crowd.store.identity.subarray(0, crowd.store.n).indexOf(id)
      const kind = i >= 0 ? kinds[bodyKind[i]!] : undefined
      if (!kind) return
      const tables = biteTablesOf(kind.skeleton, bite.hold)
      // dragged to another place with its teeth in, or let go of the skin to bite again: over to it, not at once
      const isElsewhere = was !== undefined && was.tables !== tables
      if (!was || isElsewhere || (was.moment === 'hold') !== (bite.moment === 'hold')) changedWays.add(id)
      bites.set(id, { tables, moment: bite.moment, seconds: isElsewhere && was.moment === bite.moment ? was.seconds : 0, isLying: bite.hold.isLying, isLow: bite.hold.isLow })
    },
    eatAs(id, meal) {
      if (meal) meals.set(id, meal)
      else meals.delete(id)
    },
    feed(i) {
      const id = crowd.store.identity[i]
      if (id === undefined || i >= crowd.store.n) return
      fed.delete(id)
      fed.add(id)
      if (fed.size > MARKED_BODIES) fed.delete(fed.values().next().value!)
    },
    corpsePoseOf(id) {
      return corpseBodies.get(id)?.last ?? null
    },
    corpsePlaceOf(id) {
      const held = corpseBodies.get(id)
      return held ? { x: held.x, z: held.z } : null
    },
    dispose() {
      alive = false
      wounds?.dispose()
      gpu.dispose()
      bodies.fill(null)
      shown.fill(null)
      from.fill(null)
      mixed.fill(null)
      jerked.fill(null)
      leaver.pose.fill(null)
      spare.length = 0
      flights.length = 0
      corpseBodies.clear()
      marksOf.clear()
      fed.clear()
      civilianBodies.clear()
    },
  }
}
