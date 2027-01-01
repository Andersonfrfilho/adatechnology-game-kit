import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleControl, ModuleHost, ModuleMetric, Vec3 } from '@adatechnology/game-contracts'
import { createFightVitals } from '@adatechnology/game-player'
import type { FightVitals, FightZone } from '@adatechnology/game-player'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { createMannequin, defaultHairOf } from '../mannequin'
import type { Mannequin } from '../mannequin'
import { ASSISTED_ACTIONS, ASSISTED_BLEND_OUT } from '../avatar/assisted'
import type { AssistedAction } from '../avatar/assisted'
import { FIGHT_BLEND_IN, FIGHT_STRIKES, GUARD_CLIP, createFight, legSlotsOf } from '../avatar/mannequin-fight'
import type { Fight } from '../avatar/mannequin-fight'
import { ROLL_FROM_SEAT, crawlFromOf, createFallSeeds, createPlayerFallRise, createRiseCarry, createRiseView, fallReadinessOf, fallRequestFor, fallRiseClipIdsOf, downOf, handedFallOf, isFallDown, loseToneOf, riseAtLastOf, risesLikeOf, risesOf, roomToRiseOf, sampleDownOf } from './mannequin-fall-rise'
import type { DownState } from './mannequin-fall-rise'
import { aimWeightOf, createMannequinAvatar, naturalSpeedOf, PRONE_CLIP, SHOVE_ROOM, STOOP_SPARE } from '../avatar/mannequin-avatar'
import type { AvatarDownSource, AvatarHit, FacedBody, MannequinAvatar, StrikeAim } from '../avatar/mannequin-avatar'
import { closeMoveOf, createFighterHop, freeBehindOf } from './mannequin-back-hop'
import type { FighterHop } from './mannequin-back-hop'
import { createMannequinBout } from './mannequin-bout'
import { hasHands, readClinch } from './mannequin-clinch'
import type { ClinchBody, ClinchRead } from './mannequin-clinch'
import { HELD_FRONT, createPlayerClinch } from './mannequin-player-clinch'
import type { PlayerClinch } from './mannequin-player-clinch'
import { ARMS_NEAR, createArmsAround, solidOf } from './mannequin-near'
import { kickBlowOf, punchBlowOf, shoveBlowOf } from './mannequin-street-blows'
import { CHEST_HEIGHT, HEAD_SHARE, createBlowSounds } from './mannequin-blow-sounds'
import type { StreetBlow } from './mannequin-street'
import { KICK_STEPS_AHEAD, KICK_STEP_WAIT, kickStepOf, trunkKickShownAt } from './mannequin-kick-step'
import type { KickStep } from './mannequin-kick-step'
import { SHOVE_CLIP_SAMPLES, SHOVE_CLIP_WAIT, SHOVE_CONE, SHOVE_COUNTS, SHOVE_REACH, SHOVE_SECTORS_AHEAD, createShoveLayer, shoveBalanceOf, shoveImpulseOf, shovePlanIdOf, shovePlanOf, stumbleSourceOf, twistSourceOf, wayInFrame } from './mannequin-shove'
import type { PlayerPush, ShoveLayer, Shoved } from './mannequin-shove'
import { createSlipLayer, slipSideOf } from './mannequin-slip'
import type { Slip, SlipLayer } from './mannequin-slip'
import type { BoutBody, BoutView, MannequinBout } from './mannequin-bout'
import { createVitalsHud } from './mannequin-vitals-hud'
import type { AimReadout, ShownMark } from './mannequin-aim-readout'
import { groundKickChoiceOf, groundKickPartOf, groundKickResultOf, groundKickWayOf, groundKickedOf, groundKickedOver, groundPunchResultOf, groundReactionOf, groundRegionTopOf, layGroundKicked, leaveLegsOut, stepGroundKicked } from './mannequin-ground-kick'
import type { GroundKicked, GroundPunchLanded } from './mannequin-ground-kick'
import { createPlayerFloor } from './mannequin-player-floor'
import { createRisenAt, createRisingAim, downedOf, fellAgainOf, isLow, isMoving, isNearlyUp, isRising, lyingFor, lyingLeftOf, nearestPartOf, spotOf, stillBent, stompedOf, stoodOf } from './mannequin-hit-rising'
import { besideOf as palmBesideOf, toFrame, toWorld } from '../avatar/mannequin-shove-palms'
import type { Frame } from '../avatar/mannequin-shove-palms'
import { createRoomBumper } from './mannequin-room-bump'
import { armArrives, blowByArms, handOfBlow, handsUseOf } from './mannequin-hands'
import type { HandsUse } from './mannequin-hands'
import { WOUND_OTHER, WOUND_PLAYER, createBodyWounds, createStroll, vitalsWithWounds, woundControls, woundedBodyOf } from './mannequin-wounds'
import type { BodyWounds, Stroll, WoundedWalker } from './mannequin-wounds'
import type { VitalsCard, VitalsHud } from './mannequin-vitals-hud'
import type { MannequinBody } from './mannequin-bodies'
import {
  AIM_COMMIT,
  BACK_AT,
  CORNERED_FOR,
  ENGAGED_FOR,
  HEAR_DISTANCE,
  HEAR_REACTION,
  PIVOT_ANGLES,
  LEAD_STRIKES,
  RANGE_STEPS,
  rangeStepOf,
  stepBackBy,
  STEP_IN,
  WARY_LEVEL,
  createHurtHand,
  GUARD_DISTANCE,
  GUARD_UP,
  UNARMED_EXTRA,
  HAND_DOWN,
  HAND_HELD,
  WARY_FOR,
  bearingTo,
  castingOf,
  counterOf,
  GLANCE_YAW,
  createStepClips,
  defenceOf,
  glancingAt,
  hurtPlaceOf,
  hurtWeightOf,
  layFlinch,
  leadWaitOf,
  lookWanted,
  newGaze,
  pivotFor,
  sees,
  skillOf,
  stepGaze,
  turnFor,
} from '../avatar/mannequin-npc'
import type { BlowNews, Casting, Defence, GazeState, HurtHand, HurtPlace, StepClip, StepClips, StepPlanId, Style, Temperament } from '../avatar/mannequin-npc'
import { CANCEL_DISTANCE, cancelTimeline, facingIndexOf, newTimeline, otherPlaceOf, playPhaseOf, stepToward, yawDelta } from '../avatar/mannequin-play-logic'
import type { FloorPlace, PlayPhase, PlayTimeline } from '../avatar/mannequin-play-logic'
import { pairPlacesOf, pairStepsOf, stanceStepsOf } from './mannequin-pair'
import { PRONE_CLIPS, PRONE_PRESS_CLIPS, PRONE_EYE, PRONE_EYE_STATURE, createProneDriver } from '../avatar/mannequin-prone'
import type { ProneDriver } from '../avatar/mannequin-prone'
import { createGroundBeside } from './mannequin-ground-beside'
import type { GroundBeside, GroundBesideAim } from './mannequin-ground-beside'
import { groundStandOf, stepRoundOf } from './mannequin-ground-stand'
import type { RoundStep } from './mannequin-ground-stand'
import { PUNCH_DRIFT, PUNCH_OPENING, aimLookOf, createPunchAim, punchZoneOf, stoopedLockOf } from './mannequin-punch-aim'
import { besideOf, risingPunchOf } from './mannequin-punch-rising'
import { createKickAim } from './mannequin-kick-aim'
import { createShoveAim, PALMS_ON } from './mannequin-shove-aim'
import type { ShoveLock } from './mannequin-shove-aim'
import type { KickLock } from './mannequin-kick-aim'
import { FACED, standingTurnOf } from '../avatar/mannequin-stoop'
import { reachIndexOf, turnAim } from './mannequin-reach'
import { stoopedContactOf } from '../avatar/mannequin-stoop'
import { KICK_STEP_FROM, kickStepSecondsOf } from '../avatar/mannequin-stride'
import type { AimMark, PunchLock } from './mannequin-punch-aim'
import type { PairWalker } from './mannequin-pair'
import type { OffFrame } from '../runtime/off-frame'
import { createThirdFree } from './third-free'
import type { ThirdFree, ThirdFreeView } from './third-free'
import type { THREE_NS, Three } from '../three'
import { giveGroundKeys } from '../runtime/player-mannequin'

/**
 * The play mode of the mannequin area: the player walks as one of the area's bodies (the room's own controller, both cameras: `MannequinAvatar` is the room's avatar), other bodies
 * stand around breathing, a pair talks and spars on its own, and the body in front of the player takes an action from the bench or the keys 1 to 8 (the assisted mode's list: the
 * duel's strikes, the wave, the handshake, the conversation): the other body steps to the place the staging gives it beside the player (the player is not moved), both play their
 * roles and settle back. 9 turns who acts (the player, or the other body on the player). Moving cuts an action short. The bodies about strike the player too: a fighter counters a blow it
 * answered and strikes first at a player in guard near it (`lead`), a defensive body only when cornered, with the player's own fighting layer and arm aiming (`createStrikeArm`) at the player's
 * face, or at its guard when it holds it up (the right button); a blow that lands is the room's (`MannequinPlayerSlot.struck`).
 */

/** How the area hands its body to the room (`TestRoom.setAvatar`, passed in by the page so the module imports no room). */
export type MannequinPlayerSlot = {
  set(avatar: MannequinAvatar): void
  /** Gives the room back the body it had before `set`. */
  clear(): void
  /**
   * A blow of a body standing about landed on the player (`TestRoom.strikePlayer`: the view jolts in the first person, the edge of the screen flashes, the room's body flinches). Left out, the
   * player's body is told directly (`MannequinAvatar.hitBy`).
   */
  struck?(hit: AvatarHit): void
  /**
   * The player was knocked out (`TestRoom.knockOutPlayer`: the first-person view falls to the floor and the screen darkens): `away` the way the blow threw it (world), `lieSeconds` how long it stays
   * down before the view rises; `longer`, the one it is in lasts that much more. The third-person body falls by itself (`MannequinAvatar.setDown`).
   */
  knocked?(knock: { readonly away: readonly [number, number, number]; readonly lieSeconds: number; readonly blackout: boolean; readonly longer?: boolean }): void
  /** The player is on its feet before `knocked` is over, by a blow as it got up (`TestRoom.standPlayer`). */
  stood?(): void
  /**
   * The player was shoved and keeps its feet (`TestRoom.shovePlayer`): the first-person view snaps back and sways and the player is carried `distance` metres along `away` (world) over `seconds`;
   * the third-person body stumbles by itself (`MannequinAvatar.setStumble`). A shove that fells the player is `knocked`, without the blackout.
   */
  shoved?(shove: { readonly away: readonly [number, number, number]; readonly distance: number; readonly seconds: number; readonly strength: number; readonly view?: 'none' }): void
  /** The room's view and body heading (`TestRoom.viewControl`): with it, Shift + a direction far from the front turns the body and runs there, and the middle button or Home brings the camera behind it (`third-free.ts`). */
  readonly view?: ThirdFreeView
}

/** The bench's button (and Shift+L in play) that starts a bout of two bodies about (`MannequinPlay.toggleBout`), and stops it. */
export const PLAY_BOUT = 'play_bout'

/** A body's vitals in a fight as the bench reads them (`createFightVitals`): health, stamina and stun, their maxima, and whether it is knocked out. */
export type MannequinVitals = { readonly health: number; readonly maxHealth: number; readonly stamina: number; readonly maxStamina: number; readonly stun: number; readonly knockedOut: boolean }

type Locale = 'en' | 'pt-BR'

export type MannequinPlayOptions = {
  readonly locale: Locale
  readonly host: () => ModuleHost | null
  readonly slot: MannequinPlayerSlot
  readonly solve: OffFrame['solve']
  readonly ready: OffFrame['ready']
  /** The solves asked before they are needed (the clips the bodies about go down with): in a count of their own, `ready` never waits for them. */
  readonly solveAhead: OffFrame['solve']
  /** Every body the area knows (the grid): the player's and the others' are picked from it. */
  readonly grid: readonly MannequinBody[]
  readonly skeletonOf: (body: MannequinBody) => pure.Skeleton
  readonly animationOf: (skeleton: pure.Skeleton, id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  readonly skill: () => pure.SkillLevel
  /** How far to a side of the way the player looks a body in reach is still struck when none is in front, degrees (default `AIM_ROUND`). */
  readonly aimRound?: number
  /** The longest step the player takes with a blow to a body past its arm or its leg, metres (default `STRIKE_STEP.max` of game-characters; 0: it strikes on the spot). Needs the room's walk (`MannequinPlayerSlot.view`). */
  readonly strikeStep?: number
  /** The blows that reach no body about land on the walkers of the street (`MannequinStreet.strike`), when the area has one. */
  readonly strikeStreet?: (blow: StreetBlow) => { readonly id: number; readonly kind: pure.BumpKind | null } | null
  /** Whether a walker of the street is where such a blow would take it, none struck (`MannequinStreet.reaches`). */
  readonly streetReaches?: (blow: Pick<StreetBlow, 'player' | 'reach' | 'angle'>) => boolean
  /** Which keys throw the strikes and the staged actions: the digit row and the numpad (default, the room's own tool keys give way while the mode is on) or the numpad alone (the room's tool bar keeps the digit row). */
  readonly keys?: 'digits' | 'numpad'
  /** Reads the region under the aim on the screen (`mannequin-aim-readout.ts`); without it nothing is shown. */
  readonly aimReadout?: AimReadout | undefined
  /** Who may kick whom in the groin with the front kick (default `GROIN_KICK_RULE` of game-characters: a woman, a man); null, nobody. */
  readonly groinKick?: pure.GroinKickRule | null | undefined
  /** Whether two that fight grab each other when they are too close (default true); without it they hop back or do nothing. */
  readonly clinch?: boolean | undefined
}

/** What `enter` lays: the bodies standing about and the pair (default), or the player's body alone. */
export type MannequinEnterOptions = { readonly crowd?: boolean }

/** The action playing: its id, the other body, who acts, where it is (`phase`) and the seconds into the interaction's own clock (`local`). */
export type MannequinPlayAction = { readonly id: string; readonly other: string; readonly theyAct: boolean; readonly phase: PlayPhase['phase']; readonly local: number }

/** What a body standing about is doing, for the tests and the bench: its look, its steps, its answer to blows. */
export type MannequinNpcState = {
  readonly temperament: Temperament
  readonly style: Style
  /** The side that leads in its guard: `L` orthodox (right-handed), `R` southpaw (left-handed). */
  readonly leadSide: 'L' | 'R'
  /** `idle`, `guard` (hands up), `reacting` (answering or taking a blow), `hurt`, `backing`, `turning`, `wary`, `striking` (a blow of its own at the player), `stepping` (one step in to reach). */
  readonly state: 'idle' | 'guard' | 'reacting' | 'hurt' | 'backing' | 'turning' | 'wary' | 'striking' | 'stepping'
  /** The look as it is drawn, degrees from the body's front: yaw to the left, pitch down (the trunk's, the neck's and the head's together). */
  readonly head: { readonly yaw: number; readonly pitch: number }
  /** Where the head points in the room's yaw (radians): the body's yaw plus the head's. */
  readonly headYaw: number
  readonly bodyYaw: number
  readonly turning: boolean
  /** The turn is a fighter's pivot (`fightPivotOf`), not the slow step turn. */
  readonly pivoting: boolean
  readonly backing: boolean
  /** It has the player in its arms (`mannequin-player-clinch.ts`). */
  readonly clinching: boolean
  /** Where that clinch is, and how it ends. */
  readonly clinch: ClinchRead | null
  /** Hopping back out of a clinch with the player. */
  readonly hopping: boolean
  /** Seconds the player has been right against it, and seconds it has been under the player's blows. */
  readonly pressed: { readonly close: number; readonly battered: number }
  /** Steps taken (two to a turn, one to a step back). */
  readonly steps: number
  readonly armed: number
  /** The blow in reach answered last: `dodge`, `block` or `receive`. */
  readonly outcome: Defence | null
  /** The distance of the hand from the place hurt while it goes there (metres), else null. */
  readonly handError: number | null
  /** The place the body was hit (on its head or its chest) while it is hurt, else null. */
  readonly hurt: HurtPlace | null
  /** How much the blow taken shows (`hurtWeightOf`, 0 to 1) and the place on the body it folds over (`BodyBlowPlace`), null for a blow to the head. */
  readonly hurtWeight: number
  readonly hurtBody: pure.BodyBlowPlace | null
  /** The body's skeleton, to read its shown pose with. */
  readonly skeleton: pure.Skeleton
  /** Its own blow at the player playing (a counter or one it throws first), where it goes (`head`, or the body's `stomach` or `ribs`), or null. */
  readonly striking: { readonly id: string; readonly kind: OwnKind; readonly hand: 'L' | 'R'; readonly shortBy: number; readonly target: OwnTarget } | null
  /** Its last own blow at the contact: how far its knuckles were from where they went on the player (the face, or the guard when the player held it up), and what came of it. */
  readonly lastBlow: OwnBlow | null
  /** The seconds the player has been near it in guard (a fighter strikes first past `leadWait`) and that wait. */
  readonly lead: number
  readonly leadWait: number
  /** How far it stands from the player (its place from the player's, metres) and its punching range (where its jab lands at full extension: `CROWDED`), once its clips are compiled. */
  readonly range: { readonly distance: number; readonly punching: number } | null
  /**
   * What it reads of the player's guard (owner, 2026-12-19: "o NPC lê a guarda"): the guard's level as held now (null: not held), its own blows to the face the player's guard stopped in a row,
   * and where its next blow goes (`blowHeightFor`); the face blow it follows a body blow with (`bodyComboOf`), waiting for that blow's contact, or null.
   */
  readonly read: { readonly guard: pure.GuardLevel | null; readonly faceBlocked: number; readonly next: pure.BlowHeight }
  readonly combo: string | null
  /** How much of its low guard shows (0 to 1): its elbows dropped to cover the trunk against a blow to the body it read. */
  readonly low: number
  /**
   * Kicks (owner, 2026-12-19: "chutes"): the defence it met the player's last kick with (`pure.KickDefence`), how much of its check or lifted foot shows, the place of a kick it is taking, whether it
   * is down after a sweep (`fall`, `lie`, `rise`), its own kick playing (how far its foot stops short of where it goes, metres), the last one's outcome, whether its fall's ground clips are there (`fallReady`; `fallReadiness`: with its one-leg rises, only the firm ones, or none) and whether its step back's clip is (`backReady`).
   */
  /** Its vitals in a fight (`createFightVitals`): every blow of the player that lands or is blocked counts; at zero health or full stun it is knocked out (`kick.down` then plays the knockout's fall). */
  readonly vitals: MannequinVitals
  readonly kick: { readonly met: pure.KickDefence | null; readonly check: number; readonly kicked: pure.KickPlace | null; readonly groundKicked: pure.GroundBlowRegion | null; readonly down: 'fall' | 'lie' | 'rise' | null; readonly kicking: string | null; readonly shortBy: number; readonly last: OwnKickBlow | null; readonly fallReady: boolean; readonly fallReadiness: 'handed' | 'firm' | null; readonly backReady: boolean }
}

/** What a body's own kick came to at its contact: where it went on the player, how far the foot was from it, and `landed`, `blocked` (the player's low guard) or `missed`. */
export type OwnKickBlow = { readonly id: string; readonly target: pure.KickTarget; readonly off: number; readonly outcome: 'landed' | 'blocked' | 'missed' }

/** A body's own blow: a counter (after it dodged or blocked one) or one it throws first (`lead`). */
export type OwnKind = 'counter' | 'lead'
/** Where a body's own blow goes: the head, or the body's stomach or ribs (`BodyBlowTarget`). */
export type OwnTarget = 'head' | pure.BodyBlowTarget
/** What a body's own blow came to at its contact: `landed` on the player's face, `blocked` on the player's guard, `missed` (the fist stopped short, or the player moved out). */
export type OwnBlow = {
  readonly id: string
  readonly kind: OwnKind
  readonly target: OwnTarget
  readonly off: number
  readonly outcome: 'landed' | 'blocked' | 'missed'
  /** Where it was thrown from at the contact: the body's place from the player's (metres), and its punching range then. */
  readonly distance: number
  readonly range: number
}

export type MannequinPlay = {
  readonly active: boolean
  /** Enters the play mode as `bodyId` (a grid id; the last one picked, else the average man). */
  enter(bodyId?: string, options?: MannequinEnterOptions): void
  exit(): void
  /** Changes the player's body (in play, at once). */
  setBody(bodyId: string): void
  readonly bodyId: string
  /** Throws the strike `id` (keys 1 to 5: `FIGHT_STRIKES`) at once in the air, or plays the action `id` (keys 6 to 8, an id of `ASSISTED_ACTIONS`) with the body the player faces; `theyAct` makes the other body act on the player (default: the toggle of key 9). False when no body is faced. */
  act(id: string, options?: { readonly theyAct?: boolean }): boolean
  /** Turns the toggle of who acts (key 9). */
  toggleTheyAct(): void
  readonly theyAct: boolean
  /** The body the player faces now (nearest within 2 m and 45 degrees of the view), or null. */
  nearest(): { readonly id: string; readonly name: string; readonly distance: number } | null
  /** The bodies standing about and the pair, where they are now. */
  readonly others: readonly { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly pair: boolean }[]
  readonly action: MannequinPlayAction | null
  /** The player's fighting layer: its state, the strike playing (or the last), the strikes started and contacts reached, the bodies hit and the ones reacting now. */
  readonly fight: {
    readonly state: Fight['state']
    readonly strike: string | null
    readonly started: number
    readonly contacts: number
    /** The body and the region the player's punch in flight (or the last) goes to, whether the arm gets there, and the region under the aim it would have to stoop for; null in the air. */
    readonly punch: { readonly body: string; readonly region: pure.AimRegion; readonly inReach: boolean; readonly stoopFor: pure.AimRegion | null } | null
    /** The body and the region the player's kick in flight (or the last) goes to, whether that is known to be in the leg's reach yet (`KickLock.settled`), and how far the foot is from the body's skin (metres); null in the air. */
    readonly kick: { readonly body: string; readonly region: pure.AimRegion; readonly settled: boolean; readonly gap: number } | null
    /** The body and the place the player's shove in flight (or the last) goes to, and how far the nearer palm is from its skin (metres); null in the air. */
    readonly shove: { readonly body: string; readonly place: pure.PushPlace; readonly gap: number } | null
    /** The blows whose contact found a body in reach: landed, blocked or dodged. */
    readonly hits: number
    readonly reacting: readonly string[]
    /** Of those, the ones taken, blocked and dodged, the counters thrown at the player, and those of them that were within reach of the player. */
    readonly landed: number
    readonly blocked: number
    /** Of the blocked, those a body's raised guard stopped without a staged block (`guardCovers`). */
    readonly guardStops: number
    readonly dodged: number
    readonly counters: number
    readonly counterHits: number
    /** The blows the bodies about threw first, and of all their blows (counters too) the ones that landed on the player, were blocked by its guard, or missed. */
    readonly attacks: number
    readonly taken: number
    readonly guarded: number
    readonly missed: number
    /**
     * Blows to the body (owner, 2026-12-19: "golpes por baixo"): those the bodies about threw at the player's body, the combinations they followed one with, and of the player's own thrown low
     * (looking down), those that landed on a body's stomach or ribs and those a body stopped on its low guard.
     */
    readonly bodyAttacks: number
    readonly combos: number
    readonly bodyLanded: number
    readonly lowStops: number
    /**
     * Kicks (owner, 2026-12-19): the player's thrown, those that landed, were met on a forearm or a shin (`blocked`), dodged (a step back or aside, the foot lifted from a sweep) or stopped short;
     * of the sweeps, the bodies tripped; those that fell by a kick; those that landed in the groin (`groins`); the kicks the bodies about threw at the player and those that landed and the player's low guard stopped.
     */
    readonly kicks: { readonly thrown: number; readonly landed: number; readonly blocked: number; readonly dodged: number; readonly missed: number; readonly trips: number; readonly falls: number; readonly groins: number; readonly atPlayer: number; readonly playerTaken: number; readonly playerGuarded: number }
    /**
     * Kicks at a body on the floor (owner, 2026-12-21: "chutar quem está no chão"): thrown, landed, stopped short; the last one landed: the kick, the region, how far the foot stopped from
     * the point it was aimed at on the body (metres) and the health it took (`mannequin-ground-kick.ts`).
     */
    readonly groundKicks: { readonly thrown: number; readonly landed: number; readonly missed: number; /** kicks that moved a body knocked out already (no damage) */ readonly unconscious: number; readonly last: GroundKickLanded | null }
    /** The last punch that landed on a body on the floor, or null. */
    readonly groundPunch: GroundPunchLanded | null
    /** The bodies about the player knocked out, and the times they knocked the player out (`createFightVitals`). */
    readonly knockouts: number
    readonly playerKnockouts: number
  }
  readonly avatar: MannequinAvatar | null
  /** How far the fist of strike `id` goes from the player's feet at its contact (metres, measured on the posed body); 0 before the clip is compiled. */
  strikeReach(id: string): number
  /** The pose (live) of the body `id` standing about or of the pair, or null: the tests read a reaction off it. It is the track playing, before the body's own layers (`shownPoseOf`). */
  poseOf(id: string): Float64Array | null
  /** The pose of a body standing about as it is drawn: the track with the guard, the flinch, the steps, the look and the hand over it; or null. */
  shownPoseOf(id: string): Float64Array | null
  /** What the body `id` standing about is doing, or null. */
  npcOf(id: string): MannequinNpcState | null
  /**
   * Throws the player's kick: `kind` (`front` K, `side` K K, `round` Shift+K, `sweep` J) with the rear leg, or the lead leg (`lead`: Alt). False when its clip is not solved yet (it is asked for as
   * the player's body is made) or no body is played.
   */
  kick(kind: pure.KickKind, lead?: boolean): boolean
  /** Hands the kicks' rolls (the defence a body picks, the luck of a sweep) to `roll` (a number in [0, 1) each call), or back to the mode's seeded one (null): the tests pick the outcome. */
  setKickRoll(roll: (() => number) | null): void
  /** Casts the body `id` standing about as `temperament` (and `style` for a fighter): the default is `castingOf` of its id. False for a body that is not standing about. */
  cast(id: string, temperament: Temperament, style?: Style, handedness?: pure.Handedness): boolean
  /** The hand the player fights with: `right` (orthodox: the left fist and foot ahead) or `left` (southpaw: the right ones ahead; Shift+H). Left-handed, its guard, punches, kicks and the stagings are the mirror. */
  readonly handedness: pure.Handedness
  setHandedness(handedness: pure.Handedness): void
  /** The pair playing its script: the entry it is on (counted from 1), its phase (`approach`: the bodies stepping to their places), the steps its bodies took, and each body; or null. */
  readonly pair: {
    readonly entry: number
    readonly action: string | null
    readonly phase: PlayPhase['phase']
    readonly steps: number
    readonly bodies: readonly { readonly id: string; readonly place: FloorPlace; readonly pose: Float64Array; readonly skeleton: pure.Skeleton }[]
  } | null
  /** The stagings asked for ahead of the first blow, and how many of them are in the cache (the tests wait on both). */
  readonly prewarmed: { readonly asked: number; readonly cached: number }
  /** The status line: the body faced and the keys, or what is being prepared. */
  readonly status: string
  /** Resolves when the bodies are built, the player's clips compiled and nothing is solved off the frame. */
  ready(): Promise<void>
  step(dt: number): void
  /**
   * Starts a bout (owner, 2026-12-19: "dois NPCs lutando sério até um cair desmaiado"): two bodies about walk to a spot ahead of the player and fight (`createMannequinBout`) until one is knocked
   * out and gets up again; called again (or Shift+L), it stops it. Asked before the bodies are laid, it starts once they are. False when the mode is off.
   */
  toggleBout(): boolean
  /** The bout as it goes (its fighters' vitals and phases, the knockout), or null. */
  readonly bout: BoutView | null
  /** The vitals of the player (`'player'`) or of the body about `id`, live: a script lowers them to reach a knockout in a few blows. Null for no such body. */
  fightVitals(id: string): FightVitals | null
  /** The player knocked out or shoved down: falling, lying or getting up (its body plays the ground clips), or null. */
  readonly playerDown: 'fall' | 'lie' | 'rise' | null
  /** The player struck on the floor or as it gets up (the checks): the part of it answering, and whether it went back down on its way up. */
  readonly playerStruck: { readonly region: pure.GroundBlowRegion | null; readonly again: boolean }
  /**
   * The player on the floor under its own keys (owner, 2026-12-20: C twice lies the body face down, a run into it dives, lying it crawls under the movement keys, C gets up): the stance
   * (`pure.ProneStance`), the ground clip it plays and its time, or null while the keys are not taken (the clips are still being solved). The checks read it.
   */
  readonly prone: { readonly state: pure.ProneState; readonly diving: boolean; readonly crawling: boolean; readonly ready: boolean; readonly clip: string | null; readonly t: number } | null
  /** Presses C at `now` (seconds) as the player's key would, answering whether the stance took it: the checks double-tap with it. False when the keys are not taken (the clips are not solved). */
  pressC(now: number): boolean
  /**
   * The player's shove (owner, 2026-12-20: Shift + left click): both palms at the body in front within `SHOVE_REACH` and `SHOVE_CONE`; it stumbles, stands firm or falls (`pure.shoveOutcomeOf`).
   * `impulse` (N s) overrides the push's (`shoveImpulseOf`: the player's, less as it tires). False when it cannot be thrown (knocked out, down, no stamina, the clip not there).
   */
  shove(options?: { readonly impulse?: number }): boolean
  /** A body of the area shoving the player at once (the tests): `from` the body `id`; false when no such body. */
  shoveFrom(id: string, impulse?: number): boolean
  /** The body `id` throwing `strike` (a punch at the head, or a kick by its clip) at the player at once (the tests), by its own rules; false when it cannot now. */
  blowFrom(id: string, strike: string): boolean
  /**
   * The player pushed from outside the area's bodies (a walker of the street bumping it: `mannequin-street.ts`): `away` the way it is thrown (world x, z, unit), `energy` the push (0 to 1,
   * `pure.shoveEnergyOf`), `cause` a shove or a bump (a light bump is a jolt of the body's trunk, the shoulder of the contact going back, as the walkers' (`pure.staggerOf`); the view sways with it in the
   * first person only, the player keeps walking). A bump's `balance` is the base the flow read off the body as it met the other (running: on one leg; it saw it coming: braced) and `give` how loose
   * its trunk was (`pure.BumpBody.give`). Answers what it did, or null when the player cannot take it now.
   */
  pushPlayer(push: PlayerPush): pure.BumpKind | null
  /**
   * Fells the player at once (the checks and the prints of the falls): `cause` any fall of the SDK, `direction` the way it is thrown in the body's own frame (x its left, z its front). False
   * when it cannot now (down, lying, the clips of that fall not there yet: they are asked by the call, so a later one goes). `outcome` asks for a fall on the hands and knees (`partial`) or all
   * the way down (the next fall count that gives it: `pure.fallOutcomeOf`); left out, the seed decides. `tiredness` (0 to 1) sets how tired the body rises (`pure.riseFormOf`); left out, its vitals'. `wobble` makes a one-leg rise the wobbling one; `rise` forces the form (left out, the seed draws it).
   */
  fallPlayer(request: { readonly cause: pure.FallCause; readonly direction: readonly [number, number]; readonly energy?: number; readonly outcome?: pure.FallOutcome; readonly tiredness?: number; readonly wobble?: boolean; readonly rise?: pure.RiseForm }): boolean
  /**
   * Fells the body `id` standing about at once, as `fallPlayer` does the player (a check of each way of getting up: `rise`, `wobble`), its clips solved on the spot: the id of the clip it will get up
   * with, or null when it cannot (down already, nobody of that id).
   */
  fallNpc(id: string, request: { readonly cause: pure.FallCause; readonly direction: readonly [number, number]; readonly energy?: number; readonly outcome?: pure.FallOutcome; readonly wobble?: boolean; readonly rise?: pure.RiseForm }): string | null
  /** The shoves: thrown by the player, landed on a body and what each did (stumbled, stood firm, fell), thrown at the player and how each went (stumbled, stood firm, felled it). */
  /** Falls that got up firm because their one-leg rises had not come by the rise (`riseAtLastOf`). */
  readonly firmRises: number
  readonly shoves: { readonly thrown: number; readonly landed: number; readonly staggered: number; readonly resisted: number; readonly felled: number; readonly atPlayer: number; readonly playerStaggered: number; readonly playerResisted: number; readonly playerFelled: number; readonly byNpc: number }
  /** What a shove did to the body `id` standing about right now (its outcome, its steps, seconds into it), or null. */
  shovedOf(id: string): { readonly kind: pure.ShoveKind | 'twist'; readonly steps: number; readonly ratio: number; readonly seconds: number; readonly stepping: boolean } | null
  /** The weights of the layers held over the pose of the body `id` standing about (its guard, low guard, kick check, fighter's stance, hurt) and whether it is knocked out: all 0 once it is (`pure.KNOCKOUT_TONE_LOSS`). */
  layersOf(id: string): { readonly guard: number; readonly low: number; readonly check: number; readonly stance: number; readonly hurt: number; readonly knockedOut: boolean; readonly down: 'fall' | 'lie' | 'rise' | null } | null
  /** The player's bumps against the bodies about (`mannequin-room-bump.ts`), the last 50: the body (`pair:<id>` for one of the pair), what it did to the player (null: the player could not take it) and to the body, the closing speed (m/s). */
  readonly roomBumps: readonly { readonly id: string; readonly player: pure.BumpKind | null; readonly body: pure.BumpKind; readonly closing: number }[]
  /** The touches of the player and a body about that did nothing to either (both shrugged it off, or no closing speed: the player put against it), counted apart from `roomBumps`. */
  readonly roomShrugs: number
  /** The player's stumble now (steps, seconds into it), or null. */
  readonly playerStumble: { readonly steps: number; readonly seconds: number } | null
  /** The jolt of a bump the player's body plays now (seconds into it, of its length), or null. */
  readonly playerJolt: { readonly seconds: number; readonly of: number } | null
  /** Sets the wounds of the player (`WOUND_PLAYER`) or of the body nearest to it (`WOUND_OTHER`: the one walking to and fro, if any) by the id of a preset (`woundControls`), and that body walking to and fro or stopping. */
  setWound(who: string, preset: string): void
  toggleStroll(): void
  /** The wounds of the body `id`, or of `player`. */
  woundsOf(id: string): BodyWounds | null
  /** The bench's controls of the mode: the button that enters and leaves it (`toggle`) and the choice of the player's body (`body`). */
  controls(toggle: string, body: string): ModuleControl[]
  /** The status line on the bench. */
  readonly metric: ModuleMetric
}

/** The bodies that stand about (in this order, the ones the grid has), and the pair that plays on its own. */
/** With no leg to stand on the player goes down on its front (the fall that ends in the crawl), tried this often, seconds. */
const CRIPPLED_FALL = { cause: 'shove', direction: [0, 1], energy: 1 } as const
const CRIPPLED_EVERY = 0.5
/** With clips of the crawl that never come (their solve fails), the most it lies waiting for them, seconds: then it gets up as from any fall. CHOSEN. */
const CRIPPLED_WAIT = 8
/** The cosine of how far from straight behind the crawling body the camera may be for the crawl to follow the view. */
const BEHIND = Math.cos((2 * Math.PI) / 180)
/** Seconds the status says what a wound keeps the player from. */
const NOTICE_FOR = 2.5
/** The keys of the room's walk (the crawl goes while one is held), and a run (the speed above which a double press of C is a dive). */
const WALK_KEYS: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
const DIVE_SPEED = 1.5

const STANDING_IDS = ['average_f', 'child', 'elder_m', 'tall_m', 'strong_m'] as const
const STANDING_COUNT = 4
const PAIR_IDS = ['strong_m', 'average_f'] as const
/** The bodies the bout takes (the first two standing about, in this order, that the grid has and are not the player's), and how far ahead of the player they meet (metres). */
const BOUT_IDS = ['tall_m', 'average_f', 'elder_m', 'strong_m'] as const
const BOUT_AHEAD = 3.2
/** The spots tried for the bout's arena (metres ahead of the player, to its left): the one farthest from every body looking on wins, the first on a tie. */
const BOUT_SPOTS: readonly (readonly [number, number])[] = [
  [BOUT_AHEAD, 0],
  [3, 4.5],
  [3, -4.5],
  [0.5, 4.5],
  [0.5, -4.5],
  [9, 0],
]
/** The player held walking back pulls again after so many seconds. CHOSEN. */
const PULL_EVERY = 0.3
/** The force of a kick (0 to 1, as the bout's `BOUT_MOVES`): the sweep only trips, the roundhouse is the strongest. */
const KICK_FORCE: Readonly<Record<pure.KickKind, number>> = { front: 0.9, side: 0.9, round: 1, sweep: 0.3, low: 0.8, stomp: 1 }
/** The vitals show on the screen this long after the player's last blow thrown or taken (seconds). */
const VITALS_SHOWN = 8
/** The room's own rise of the first-person view after a knockout (`RISE_SECONDS` of the room, seconds). */
const ROOM_RISE = 0.6
/** The players' default body. */
const DEFAULT_BODY = 'average_m'
/** Where the bodies stand from the player when the mode begins: this far ahead, this far apart side to side (metres); the pair farther on. */
const STANDING_AHEAD = 3
const STANDING_APART = 2
const PAIR_AHEAD = 6.5
/** A body is a disc of this radius the player cannot walk into (metres). */
const BODY_RADIUS = 0.2
/**
 * Two bodies' places never come nearer than this (metres; the player's disc of the room, 0.3, and a body's, `BODY_RADIUS`): a trunk is 0.15 m deep in front of its spine at most (the chest's
 * `front` of the measures), so two trunks facing each other keep 20 cm of air at the least. A body about that a step of its own would bring nearer is held off (`keepApart`).
 */
const SEPARATION = 0.5
/** The player's disc in the room (metres), and how finely the way of a step past a body lying is looked at. */
const PLAYER_RADIUS = 0.3
const STEP_LOOK = 0.05
/** A step that brings the player this much nearer to a body it already touches is the last digits of a number, not a step (metres). */
const TOUCH_SLACK = 1e-6
/** How fast the player's place goes to where the player is drawn out of a body it felled (metres per second): a slow walk. */
const ROOM_FROM_FALLEN = 0.8
/** Who swept a body steps aside of where it comes down, at `OUT_OF_FALL`, until its middle is this far from the line of that body (metres: half a trunk and half a stance). */
const FALL_ROOM = 0.42
/** And the body that still comes down on its legs is turned aside by them this fast at the most (metres per second). */
const FALL_ASIDE = 5
/** The blow over, it begins to be turned aside this much before it touches them (metres): a trunk over a leg is off it only by its whole breadth. */
const FALL_SPARE = 0.04
/** How fast it goes into that room, metres a second. */
const SPARE_ASIDE = 2
/** And goes on being turned for this long once it lies, seconds: the legs that felled it are still going back to their stance. */
const FALL_SETTLES = 0.4
/** Who felled a body is off it for good once it has been clear of it this long, seconds. */
const CLEAR_FOR = 0.7
/** The leg a kick at a body lying is thrown standing on is in the body deeper than this (metres): the player goes round it (`kickStandOf`). */
const STOOD_IN = 0.01
/** That leg has this much between it and the body, metres: the knee gives as the kick lands, most under a stomp. With no such place, one out of the body. */
const STOOD_SPARE = { low: [0.03, 0], stomp: [0.06, 0.03, 0] } as const
/** With no place at the distance the player is from the hips, they are looked for this much farther out each time, metres. */
const STAND_WIDER = 0.1
/** Moved in a frame by more than this over the room it gives (metres), the player goes on its own. */
const WALKED = 0.004
/**
 * CHOSEN: what the player over a body going back down keeps between its own middle and the nearest bone of it, metres (the feet of its stance and the body's flesh), and how fast it steps back for it
 * (metres per second): the body is down in a few tenths of a second.
 */
const ROOM_TO_FALL = 0.5
const OUT_OF_FALL = 1.6
/** A body standing about looks at the player within this distance (metres): the head first, the body when the head cannot follow (`mannequin-npc.ts`). */
const NOTICE_DISTANCE = 4
/** The seconds after a blow a fighter that answered it counters, and after which a defensive body steps back. */
const COUNTER_AFTER = 0.3
const BACK_AFTER = 0.2
/** A body's own blow (a counter, or one it throws first) is thrown only at a player within this angle of the front of the body (degrees): it is thrown on the spot, so it must face the player. */
const COUNTER_ANGLE = 20
/** The player's guard covers a blow from a body within this angle of the front of the player's body (radians, 60 degrees). */
const GUARD_COVER = (60 * Math.PI) / 180
/** How hard each blow lands on the player (0 to 1, declared: the jab is the light one; `AvatarHit.strength`). */
const BLOW_STRENGTH: Readonly<Record<string, number>> = { jab: 0.5, punch_right: 0.8, hook: 0.75, uppercut: 0.75, shove_two_hands: 0.4 }
/**
 * A combination's face blow is thrown this long after its body blow's contact (seconds; declared: a beat, as the one hit folds over the stomach: the fold is in place by the time the fist is
 * committed, `AIM_COMMIT`, so the face it goes to stays where it was aimed), and let go when it cannot be thrown within `COMBO_WITHIN` after that.
 */
const COMBO_DELAY = 0.3
const COMBO_WITHIN = 0.6
/** A low guard raised against a body blow is held this long after its contact (seconds, declared). */
const LOW_HOLD = 0.6
/** Samples of the step clips solved a frame (a sample is a millisecond or two once the solver is warm). */
const CLIP_SAMPLES_A_FRAME = 2
/**
 * Seconds a step clip's legs take to come in over the legs the body stood on when it began (rest legs into a fighter's stance, or the stance into a step from rest): without it the feet
 * and the pelvis jump to the clip's first frame (the stance's pelvis is some 8 cm lower than the rest's). Measured (owner, 2026-12-20: the pelvis fell on the first pivot): at a tenth of a second the pelvis fell 3.1 cm in a frame, at a fifth 1.5 (the test asks 2 cm at most).
 */
const RUN_INTO = 0.2
/** Seconds a fighter's stance (the legs a pivot ends on, held while the body is in the fight) takes to go back to the rest's legs once it is out of the fight. Chosen, not measured. */
const STANCE_BACK = 0.4
/** The pair's script: the conversation, then a jab each way. */
const PAIR_SCRIPT: readonly { readonly action: string; readonly order: readonly [number, number] }[] = [
  { action: 'conversation', order: [0, 1] },
  { action: 'jab', order: [0, 1] },
  { action: 'jab', order: [1, 0] },
]
const PAIR_SKILL_DEFENCE: pure.interaction.DuelDefenceChoice = 'receive'
/** A strike reaches this much farther than the fist does at its contact (metres, from the feet): the body is a disc, not a point. */
const HIT_REACH_EXTRA = 0.3
/** A body is hit when it is within this angle of where the player looks (radians, about 35 degrees). */
const HIT_ANGLE = (35 * Math.PI) / 180
/** A fist lands only if the arm's reach takes the knuckles to within this of the point they are aimed at (metres): past it the blow stops short and hits nothing. */
const FIST_TOLERANCE = 0.03
/** What a punch to a leg pushes the body back with, a share of a kick's there. Chosen. */
const LEG_PUNCH_PUSH = 0.3
/** How far the skin of a trunk is in front of the body's place at the least, metres: with a step in, a body is in reach only where the blow does land. */
const TRUNK_FRONT = 0.1
/** The body the last punch went to stays the one of the next for this long, seconds, though it backed out of reach by up to one more step: the punch comes after it, and the one after that lands. */
const CHASE_FOR = 2.5
const REAR_STRAIGHT = 'punch_right'
/** The punches whose way down to a body on the floor is planned before they are thrown: what a click throws (`lowStrikeOf`). */
const LOW_PUNCHES = ['jab', REAR_STRAIGHT] as const
const UPPERCUT = 'uppercut'
/** A target of the uppercut this far under its shoulder, a share of its arm, is low: the trunk of a child. Nobody grown has one there. */
const UPPERCUT_LOW = 0.75
/** The player's clips compiled before the bodies about are laid: the walk and the run of the first press of W (the rest come once the mode is built: `later`). */
const FIRST_PLAYER_CLIPS: readonly string[] = ['walk', 'run']
/** Stagings kept (the oldest goes first). */
const STAGED_KEPT = 128
/**
 * The keys of the stagings solved in this page, by what they are solved from (the action's ref and the bodies' measures, which make the skeletons): a play made again (the
 * area opened in another room, or its module made anew) takes them from here instead of solving its 46 stagings again (34 s on the main thread). The oldest goes first.
 */
const SOLVED_STAGINGS = new Map<string, pure.interaction.StagedKeys>()
/**
 * Kicks (owner, 2026-12-19: "chutes, com as duas pernas"; the clips and their measures: `pure.kickAnimationOf`). The player's guard is orthodox (left lead) unless it is left-handed (Shift+H, southpaw): K kicks with the rear leg, Alt+K with
 * the lead leg. Declared: a second K within `KICK_DOUBLE` s, before the first kick's contact, turns the front kick into the side kick; a striking point within `KICK_TOLERANCE` of its target lands (a
 * foot is a wider striker than a fist); a body reaches `KICK_REACH_EXTRA` past its kick's contact point; a kick taken pushes the body over `PUSH_SECONDS`; a swept body falls and gets up by the generic fall
 * (`pure.fallOf`); a fighter's every `KICK_EVERY`th blow it throws first is a kick; out of its punches' reach with a kick in reach, it takes turns between the step in for a punch (its even
 * leads, the punches' rule kept) and the kick (its odd leads), and kicks whenever a step in would not bring a punch to the player.
 */
const KICK_DOUBLE = 0.25
/** The foot of a kick at a body lying is there this long before that body gets up, seconds. */
const STEP_IN_SPARE = 0.05
const KICK_TOLERANCE = 0.06
/** CHOSEN: how much longer than a blow's own step the straight way to the place round a body lying may be, to punch it from there (0.75 m of 0.6 m): the head past the hips is punched from up to 0.75 m off, by a player 0.9 m from the chest. */
const ROUND_STRIDE = 1.25
/** The way to where the legs are out of a body lying is this many steps of a blow at the most, and the body stays up for the time it takes at this speed (metres a second), this long at the most: its feet get over the one lying with the legs still long. CHOSEN. */
const BESIDE_STRIDE = 1.6
/** In the first person the region struck is no farther than this under the middle of the view, the body down for it (degrees; half a view is 36 high). CHOSEN. */
const BESIDE_SEEN = 33
const BESIDE_SPEED = 3
const BESIDE_UP = 0.15
/** A place found is still the one while nothing moved more than this (metres, radians), the region less than this (metres), for this long (seconds), so many are kept, and they are looked for before the press with somebody lying this near (metres). */
const BESIDE_STILL = 0.03
const BESIDE_TURNED = 0.15
const BESIDE_KEPT = 0.01
const BESIDES = 8
const BESIDE_NEAR = 2
const KICK_REACH_EXTRA = 0.3
/** However near its own clip kicks (a sweep with the lead leg), a kick is thrown at a body whose middle is this far from the feet, plus the extra: the body leans to it (`createPlantedKick`), metres. */
const KICK_REACH_LEAST = 0.75
/** A kick lands from this much farther than its clip's foot goes with no step, the body leaning to it, metres. */
const KICK_LEAN = 0.25
/** The sweep's key at a body on the floor goes at it whatever the look: as much down as the kick there asks (radians). */
const DOWNWARD = -0.01
/** A part of a body on the floor is kicked from where the clip's foot gets to it, or up to this much farther, metres: nearer, the standing foot is on the body, and the toes of the one that stomps start in it. */
const GROUND_ROOM = 0.1
/** A step back that goes less than this share of its way has no room. */
const ROOM_ENOUGH = 0.8
/** And steps in this far for it at the most (metres). */
const GROUND_STEP = 0.3
/**
 * The least a kick at a region is thrown from, place to place (a share of the player's stature): a step back takes the body there. MEASURED: from 0.86 m a roundhouse at the chest ended on the thigh or the hips, from 1 m on
 * the chest.
 */
const KICK_FROM_LEAST: Partial<Readonly<Record<pure.KickKind, (region: pure.AimRegion) => number>>> = {
  round: (region) => (region === 'chest' ? 0.57 : 0),
}
/** The lead leg sweeps standing on the rear foot, behind: it gets to a body this near (a share of the player's stature, place to place; MEASURED: 1.6 cm short of the skin at 0.34, 4 at 0.46). Farther the rear leg sweeps. */
const LEAD_SWEEP_REACH = 0.38
/** Within its reach the lead leg sweeps from about this far, place to place (a share of the player's stature): a step takes the body there, in or back. */
const LEAD_SWEEP_FROM = 0.315
/** A kick of the player lands with its foot (or its shin) this near the skin, metres: a posture is taken from 3 cm (`AIMED_FAIR`), and laying it leaves a hair more. */
const KICK_CONTACT = 0.032
const PUSH_SECONDS = 0.25
const DOWN_BLEND = 0.08
/** CHOSEN: the seconds the player put on its feet by a blow takes from the pose of its rise into the one of its feet: about what the rise had left. */
const INTO_FEET = 0.5
/** Seconds a body struck as it finished getting up reads no blow, and the height the player's kicks start from (metres). Chosen. */
const CAUGHT_FOR = 0.8
/** A body caught getting up against another, and that one, go out of each other this fast, metres a second: all at once its hips went 27 cm in a frame. CHOSEN. */
const RISEN_APART = 1
const KICK_FROM = 0.9
/** What of a body standing the player's shove takes, and how far it slides one lying (metres; chosen: under a kick's, `pure.GROUND_KICK.push`). */
const SHOVE_REGIONS: readonly pure.AimRegion[] = ['chest']
const SHOVE_SLIDE = 0.06
/** CHOSEN: nearer than this to who it shoves (metres, place to place) the arms have no room to lay both palms on the region marked (`createShoveAim`): they go folded to the chest, as a short punch does. */
const SHOVE_FOLDED = 0.55
/** The palms go to a region of a body lying that the plan of the stoop leaves them this near (metres): the arm with its hand bent back ends a centimetre or two off by itself, and all of it has to stay under `FIST_TOLERANCE`. */
const PALM_PLANNED = 0.01
/** CHOSEN: how much of its recoil (seconds of it) a body struck as it gets up shows in the frame of the contact, and with a leg struck, which moves little of the body. */
const RECOIL_SHOWN = 1 / 240
const RECOIL_SHOWN_LEG = 1 / 80
/** CHOSEN: how fast the leg struck of a body going back down is drawn in, of what it is in one that lies still: the fall bends it already. */
const RECOIL_PACE_LEG = 0.85
const KICK_EVERY = 3
/** A fighter with no arm for a blow steps in for a kick from as far as this past the reach of its leg, metres: a step a wait, as for a punch. */
const KICK_STEPS_IN = STEP_IN * 2
/** The steps a body meets a kick with: one back (centimetres, `step:`), and out to a side (`aside:`). */
const KICK_BACK_STEP = 30
/**
 * A body in reach of a kick of its own: the player's trunk at most this far past the kick's contact point (the leg straightens and the body glides in: `KICK_GLIDE`), or this far inside it (the body
 * glides out: the leg cannot pull the foot back at the height of the trunk with the hip near the end of its flexion, 120 degrees, S8), metres. Past it, half the glide; inside it, less than
 * half (the leg pulls back worse than it reaches): the rest covers the player's guard and where the kick's target sits on the trunk, so the foot lands within `KICK_TOLERANCE`.
 */
const KICK_FAR = pure.KICK_GLIDE / 2
const KICK_NEAR = pure.KICK_GLIDE * 0.4
/** How near the player squaring up to a body (in guard or kicking) has its fall's ground clips asked (metres, declared: a long step past a kick's reach; they take seconds to solve, so not every body is asked as the mode opens). */
const FALL_ASK_NEAR = 2
/** The clips a body goes down with (`isFallDown`) go ahead of the other ground clips, and next to them the rise of a body that is on the floor already: it lies there until it has it. */
const FALL_DOWN_KIND: typeof pure.groundKeysKind = { ...pure.groundKeysKind, priority: pure.groundKeysKind.priority + 2 }
const RISE_NOW_KIND: typeof pure.groundKeysKind = { ...pure.groundKeysKind, priority: pure.groundKeysKind.priority + 1 }
/**
 * How long a body out waits on its feet for the clip it goes down with, in line behind the long solves already handed to a worker, before it is solved here (CHOSEN: a few milliseconds, once,
 * against the many seconds of that line; one body's a frame: `knockoutReadinessOf`).
 */
const STUCK_FOR = 0.3
/** A body on the floor whose rises failed this many times, or that lay on for them this many seconds, gets up by any rise there is (`anyRiseOf`). CHOSEN: past the longest line seen on a loaded machine (13 s). */
const RISE_TRIES = 6
const RISE_WAIT = 45
/** What is left of the lie as the clip of a rise that was waited for comes: less than a frame. */
const LIES_ON = 1e-6
/** The room keeps the player's view down this many seconds more at a time while its rise is not there (CHOSEN: well over a frame, under any rise). */
const VIEW_LIES_ON = 1
/** The ends of a lying body looked at besides its hips, for the floor it takes. */
const LYING_ENDS = ['head', 'toesL', 'toesR'] as const
/** The strike clip of the shove (two palms on the chest), and the seconds between the times a body in a fight weighs shoving the player pressed against it (declared: a decision, not a frame). */
const SHOVE_STRIKE = 'shove_two_hands'
const SHOVE_EVERY = 0.5
/** Pressed against for this long, seconds, a body no longer waits for the end of its defence or for its hand to leave the place hurt to hop out or to grab: under blow after blow that end never comes. The blow itself it still takes to the end (`isTakingBlow`). Chosen. */
const PRESSED = 0.8
/** Under blows for this long, seconds, it no longer waits for the end of what the last one does to it, only for the worst of it (`RECOIL`, seconds from the contact). Chosen: a blow thrown and answered takes 1.3. */
const BATTERED = 2.25
/** A blow that comes this soon after the last one was over, seconds, goes on with it. In time and not in frames: thrown every 1.4 s they leave a few hundredths between them. Chosen. */
const SPARED = 0.25
const RECOIL = 0.3
/** With the player's blow this near its contact, seconds, a body that shoves takes its hips back no faster than one that only stands there. Chosen: three frames. */
const SHOVE_HELD = 0.05
/** A seeded roll (mulberry32): the defences against kicks and the luck of a sweep, the same run after run. */
const seededRoll = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const KICK_RISE = 0.06
/** How much of a kick's reaction shows `t` seconds after it (over `duration`): in at once, held, then out. */
const kickReactionWeightOf = (t: number, duration: number): number => {
  if (t < KICK_RISE) return t / KICK_RISE
  const out = Math.min(1, Math.max(0, (t - duration * 0.45) / (duration * 0.55)))
  return 1 - out * out * (3 - 2 * out)
}

const NAMES: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  average_m: { en: 'Man', 'pt-BR': 'Homem' },
  average_f: { en: 'Woman', 'pt-BR': 'Mulher' },
  child: { en: 'Child', 'pt-BR': 'Criança' },
  elder_m: { en: 'Old man', 'pt-BR': 'Idoso' },
  elder_f: { en: 'Old woman', 'pt-BR': 'Idosa' },
  tall_m: { en: 'Tall man', 'pt-BR': 'Homem alto' },
  tall_f: { en: 'Tall woman', 'pt-BR': 'Mulher alta' },
  strong_m: { en: 'Strong man', 'pt-BR': 'Homem forte' },
  strong_f: { en: 'Strong woman', 'pt-BR': 'Mulher forte' },
}
const TEXT = {
  en: { preparing: 'preparing', air: 'strikes in the air', ahead: 'with whoever is in front (within 2 m)', hit: 'hit', low: 'look down: body blows, low guard', theyAct: 'they act on me', iAct: 'I act', building: 'laying the bodies', counter: 'counters', lead: 'attacks', taken: 'blows taken', blocked: 'blocked', kicks: 'K kick (K K side, Shift+K roundhouse, J sweep, Alt the lead leg)', down: 'down', kickedBy: 'kicks', bout: 'Bout (Shift+L stops)', knockout: 'knockout', you: 'you', fight: 'Fight' },
  'pt-BR': { preparing: 'preparando', air: 'golpes no ar', ahead: 'com quem está à frente (até 2 m)', hit: 'acertou', low: 'olhar para baixo: golpes no tronco, guarda baixa', theyAct: 'ele age em mim', iAct: 'eu ajo', building: 'montando os corpos', counter: 'contra-ataca', lead: 'ataca', taken: 'golpes levados', blocked: 'bloqueados', kicks: 'K chute (K K lateral, Shift+K circular, J rasteira, Alt a perna da frente)', down: 'no chão', kickedBy: 'chuta', bout: 'Luta (Shift+L para)', knockout: 'nocaute', you: 'você', fight: 'Luta' },
} as const

const DEG = Math.PI / 180
const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2

/** A body the player does not drive: posed by the play mode every frame. */
/** A kick at a body on the floor that landed: the kick, the region, how far the foot stopped from the point aimed at (metres), the health taken and the body's id. */
export type GroundKickLanded = { readonly kind: 'low' | 'stomp'; readonly region: pure.GroundBlowRegion; /** The region it was aimed at. */ readonly aimed: pure.AimRegion; readonly short: number; readonly damage: number; readonly body: string }
type Other = {
  readonly body: MannequinBody
  readonly skeleton: pure.Skeleton
  readonly mannequin: Mannequin
  readonly pose: Float64Array
  readonly rest: Float64Array
  readonly posed: pure.PosedSkeleton
  place: FloorPlace
  walk: { readonly compiled: pure.CompiledSequence; readonly speed: number } | null
  walkTime: number
  /** The breath's offset, so the bodies do not breathe together. */
  readonly breath: number
  /** The pose as it is drawn: `pose` (the track playing) with the body's own layers over it (the guard, the flinch, the steps, the look, the hand), what the tests read of the look and the steps. */
  readonly shown: Float64Array
  /** The eyelids the track asks for (the body's own blink is laid over them by the mannequin). */
  lids: number
  /** The person the body is: where it looks, what it does when it is struck at. Null for the pair, which plays its script. */
  readonly npc: Npc | null
  /** A bump's jolt of the trunk laid over the pose of a body that plays a script (the pair: its steps go on), seconds into it. */
  jolt: { readonly twist: pure.BumpTwist; t: number; readonly layer: ShoveLayer } | null
  /** What the blows that touched it do to it from the frame of the contact on, over whatever it plays (`pure.blowReactionOf`). */
  readonly blows: pure.BlowReactionLayer
  /** The pose it had when a blow came, carried into what it plays from there on. */
  readonly carry: pure.PoseCarry
}
/** A punch of the player: the body and the region it goes to (null in the air), kept from its press to its end. */
type PlayerStrike = { readonly id: string; readonly target: FightZone; readonly lock: PunchLock<Other> | null; readonly n: number; readonly blind: ReadonlySet<Npc>; /** The strike playing as it was pressed (`Fight.started`): its own, or the one it waits for. */ readonly started: number }
/** A kick of the player: the body it is thrown at, what that body reads and answers it as (the target and its side), and the region it goes to (null for the clip alone). */
type PlayerKick = { readonly id: string; readonly kind: pure.KickKind; readonly leg: 'L' | 'R'; readonly target: pure.KickTarget; readonly n: number; readonly other: Other | null; readonly side: number; readonly lock: KickLock<Other> | null }
type PlayerRisingKick = { readonly id: string; readonly other: Other; readonly region: pure.AimRegion; /** By the contact the body is on its feet: the kick goes as its clip, by the reach alone, as at any body standing. */ readonly up?: boolean; /** It goes at a body going back down as it is then (the play's clock): what it is aimed at, and stepped in to, until there. */ readonly meets?: number; /** The seconds its clip waits for the step in it gets there by, 0 with none. */ readonly wait?: number }
/** A step clip playing: the clip, where the body stood when it began, and its clock. */
type Run = { readonly clip: StepClip; readonly start: FloorPlace; t: number; /** A fighter's pivot (not a step turn). */ readonly pivot: boolean; /** Its legs come in over `RUN_INTO` (the body stood on other legs when it began). */ readonly into: boolean; /** The shoulder a body backing away looks over: +1 the left, -1 the right (away from the player). */ readonly shoulder: 1 | -1 }
/** A body a blow is thrown at: its skeleton as drawn, where it stands. */
type Target = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly frame: Frame }
/** A body's own blow playing: the strike, its hand, the fight layer's count when it began, where the fist goes (world: followed until `AIM_COMMIT` before the contact, then kept), the contact reached this frame. */
type OwnStrike = { readonly id: string; readonly hand: 'L' | 'R'; readonly kind: OwnKind; readonly target: OwnTarget; readonly started: number; readonly aim: Float64Array; frozen: boolean; contact: boolean; shortBy: number }
/** A body's own kick playing: the clip, its leg and kind, where it goes on the player, the fighting layer's count when it began, where the foot goes (world, kept from `AIM_COMMIT`), the contact reached. */
type OwnKick = { readonly id: string; readonly leg: 'L' | 'R'; readonly kind: pure.KickKind; readonly target: pure.KickTarget; readonly started: number; readonly aim: Float64Array; frozen: boolean; contact: boolean; shortBy: number }
type Npc = {
  casting: Casting
  /** Its wounds, and how it walks and stands with them. */
  readonly limp: WoundedWalker
  /** What its hands may still do. */
  readonly hands: HandsUse
  /** The hop back out of a clinch, and how long the player has been against it (`mannequin-back-hop.ts`). */
  readonly hop: FighterHop
  close: pure.CloseState
  /** Seconds it has been taking blows, how long ago the last of them was over, and the clock of the last one that touched it (`isTakingBlow`). */
  battered: number
  spared: number
  struckAt: number
  readonly range: pure.GazeRange
  readonly gaze: GazeState
  readonly clips: StepClips
  readonly scratch: Float64Array
  /** The pose before the look, and what the look added to it on the last frame with no blow showing. */
  readonly unlooked: Float64Array
  readonly lookTurn: Float64Array
  readonly legs: Uint8Array
  guard: Float64Array | null
  /** The hand on the place hurt. */
  readonly hand: HurtHand
  /** Its own blows: the fighting layer the player's body throws with (made at its first), the arms that aim them (`createFightArms`, the player's own) and keep out of the player, the one playing and the last's end. */
  fight: Fight | null
  readonly arms: pure.FightArms
  readonly clearance: pure.ArmClearance
  /** Its hips give way for its head while it folds over a blow of the player right ahead (`pure.HEAD_ROOM`). */
  readonly headRoom: pure.HeadRoom
  attack: OwnStrike | null
  lastBlow: OwnBlow | null
  /** Seconds the player has been near it in guard, the wait before it strikes first (`leadWaitOf`), the blows thrown so far (the wait's seed), and whether it stepped in for this one. */
  lead: number
  leadWait: number
  leads: number
  stepped: boolean
  /** Seconds a defensive body has blocked with the player within its arm's reach. */
  cornered: number
  /** Its punching range from the player as they stand (metres, `punchingOf`), NaN before its jab's clip is compiled. */
  punching: number
  /** One step in toward the player, to reach it. */
  advance: Run | null
  /** The legs the last pivot ended on (a fighter's stance, in the body's frame) and their weight over the track's: 1 while the body is in the fight, going to 0 over `STANCE_BACK` after. */
  stance: Float64Array | null
  stanceWeight: number
  /** The look as it is drawn: yaw to the left and pitch down from the front, degrees (the trunk's turn, the neck's and the head's). */
  head: { yaw: number; pitch: number }
  /** The guard's weight, 0 to 1, and until when (seconds on the mode's clock) it is held up. */
  armed: number
  armedUntil: number
  /**
   * From when to when (seconds on the mode's clock) the player's blow keeps it in the fight (`ENGAGED_FOR`): it faces the player by pivots, not by the slow turn. A blow it saw, or one that
   * landed, starts it at once; one it only heard behind it (`HEAR_DISTANCE`), after its reaction (`HEAR_REACTION`).
   */
  engagedFrom: number
  engagedUntil: number
  turn: Run | null
  /** The body has turned and its head is still off the front: it goes on turning until the head is near it. */
  catching: boolean
  back: Run | null
  /** The blow taken: seconds since it, the place the hand goes to, the steps back, and the place on the body (a blow to the stomach or the ribs folds it: `createBodyBlowLayer`) or null. */
  hurt: { t: number; readonly place: HurtPlace; readonly count: number; backed: boolean; readonly body: pure.BodyBlowPlace | null; /** It has a reaction of its own (`Npc.kicked`), not the flinch. */ readonly own?: boolean; /** Hit from behind: no hand goes to the place. */ readonly behind?: boolean } | null
  readonly bodyBlow: pure.BodyBlowLayer
  /** Its own blows to the face the player's guard stopped in a row (`GuardRead.faceBlocked`), and the face blow it follows a body blow with: after the contact of `after` (`started`), until `until`. */
  faceBlocked: number
  /** The target of its last blow to the body (`bodyLeadOf` takes turns between the stomach and the ribs), null before the first. */
  lastBody: pure.BodyBlowTarget | null
  combo: { readonly id: string; readonly after: number; at: number; until: number; ready: boolean } | null
  /** The low guard (`lowGuardPoseOf`): its pose (solved once), how much shows, when it starts coming down and until when it is held for the player's body blow `lowFor` (`Fight.started`). */
  lowPose: Float64Array | null
  low: number
  lowAt: number
  lowUntil: number
  lowFor: number
  after: { readonly kind: 'counter' | 'back'; readonly at: number; readonly attack: string; readonly count: number } | null
  /** Seconds of wariness left. */
  wary: number
  /** Steps taken (two to a turn, one to a step back). */
  steps: number
  /** The distance of the hand from the place hurt (metres) while it goes there, else null. */
  handError: number | null
  /** What the last blow in reach was answered with. */
  outcome: Defence | null
  /** The lateral slip of a dodge it began at a blow's set-up, and the layer that lays it (`mannequin-slip.ts`). */
  slip: Slip | null
  slipLayer: SlipLayer
  /** The player's kick it met (`pure.kickDefenceOf`) for the player's blow `n`: from `at` its defence shows, until `until`. */
  kickMet: { readonly n: number; readonly defence: pure.KickDefence; readonly at: number; readonly until: number } | null
  /** How much of its check (the shin raised) or its lifted foot shows (0 to 1), and the pose (`pure.kickCheckPoseOf`, solved once). */
  check: number
  checkPose: Float64Array | null
  /** A kick taken: the place, seconds since it, the push's way (unit, world) and length, and how much of it is done. */
  kicked: { readonly place: pure.KickPlace; /** A leg hit that stays under the body (`pure.createLegBlowLayer`). */ readonly leg?: pure.LegBlow; /** The trunk thrown or folded (`pure.createTrunkKickLayer`), and the step it takes with it until that has begun. */ readonly trunk?: pure.TrunkKick; step?: KickStep | null; t: number; readonly way: readonly [number, number]; readonly push: number; done: number; /** Landed this very frame, which is drawn as the contact: the reaction only begins to show (`RECOIL_SHOWN`), and goes on from the next one. */ fresh?: boolean } | null
  /** A kick taken lying on the floor (`mannequin-ground-kick.ts`): its reaction laid over the lying pose and its push. */
  groundKicked: GroundKicked | null
  readonly kickLayer: pure.KickReactionLayer
  readonly legLayer: pure.LegBlowLayer
  readonly trunkLayer: pure.TrunkKickLayer
  /** Down on the floor (the generic fall, `pure.fallOf`: a sweep now): falling (its `down` clip at `rate`), lying, getting up (`up`); the pose it had when it went, blended out of. */
  down: (DownState & { readonly from: Float64Array }) | null
  /** The rate it falls at (`pure.fallRateOf`), once its ground clips are there (0 before); and whether they were asked for. */
  fallRate: number
  fallAsked: boolean
  fallAskedAt: number
  groinAsked: boolean
  /** Until when (seconds on the mode's clock) a body struck as it finished getting up reads no blow. */
  caughtUntil: number
  /** Its vitals in a fight, and the way the knockout blow threw it (its own frame) while its fall waits for its clips. */
  readonly vitals: FightVitals
  knockedWay: readonly [number, number] | null
  /** When (the mode's clock) it was knocked out. */
  knockedAt: number
  /** Its own kick at the player playing (a fighter's: `lead`), and the legs that aim them (`pure.createKickLeg`). */
  kick: OwnKick | null
  readonly kickLegs: Map<string, pure.KickLeg>
  lastKick: OwnKickBlow | null
  /** How many kicks it has thrown at the player (its first a front kick, then the roundhouse and the front kick take turns). */
  kicksThrown: number
  /** A shove taken: the stumble, the firm stand or none (null); the layer that opens its arms. */
  shoved: Shoved | null
  readonly shoveLayer: ShoveLayer
  /** Its own shove at the player playing (`contact`: the palms arrived), when its last was, and when it next weighs one. */
  shoving: { contact: boolean; readonly at: number } | null
  lastShove: number
  shoveNext: number
}
type Staged = pure.interaction.StagedInteraction
/** A body taking a blow: the receiver's track of the staged strike, on the spot, from the strike's contact on; `from` is the pose it had when the blow came, blended out of in `FIGHT_BLEND_IN`. */
type Reaction = {
  readonly staged: Staged
  /** The track of the staging the body plays: the receiver's (1) or, in a counter, the actor's (0). */
  readonly role: 0 | 1
  readonly from: Float64Array
  /** What the blow was answered with (null: taken). */
  readonly defence: Defence | null
  /**
   * How the legs follow the track: `clip` as it is; `delta` its change from its first pose over the body's own legs (a guard stance's feet are not where this body's feet are); `rest`
   * not at all (the body's own steps are its legs).
   */
  readonly legs: 'clip' | 'delta' | 'rest'
  /** How much of the body's guard layer showed when the track began (1 with no track before it): it goes out as the track comes in and comes back as the track ends (`guardLeftOf`). */
  readonly guardFrom: number
  /** The track at its first instant, for `delta`. */
  readonly origin: Float64Array | null
  /** Seconds into the track's own clock where it ends, and the seconds the pose the body had blends into it. */
  readonly end: number
  readonly blendIn: number
  local: number
  blend: number
}
type Running = {
  readonly action: AssistedAction
  readonly other: Other
  readonly theyAct: boolean
  readonly staged: Staged
  /** The role the player plays and the other's. */
  readonly playerRole: number
  readonly otherRole: number
  readonly start: { readonly x: number; readonly z: number }
  readonly target: FloorPlace
  readonly yaw: number
  readonly timeline: PlayTimeline
  at: PlayPhase
}
/**
 * The pair: the entry of the script it plays, the staging and its clock, and where each body stands for it (`to`, by body). Between two stagings (the timeline's approach) the bodies
 * walk to their places by steps (`walkers`); `from` is where they stood when the staging began to settle in.
 */
type PairPlay = {
  readonly bodies: readonly [Other, Other]
  readonly walkers: readonly [PairWalker, PairWalker]
  index: number
  staged: Staged | null
  timeline: PlayTimeline
  at: PlayPhase
  from: FloorPlace[]
  to: FloorPlace[]
  /** Where the pair was laid (the middle between the two): the steps keep it there over the rounds. */
  readonly home: { readonly x: number; readonly z: number }
  steps: number
}

/** Seconds the pose a body had takes to go into the track of a blow it takes. */
const TAKEN_BLEND_IN = 0.15
/** How much of a track that is ending still shows, 1 before its end. */
const trackLeftOf = (reaction: Reaction): number => {
  const u = Math.max(0, reaction.local - reaction.end) / ASSISTED_BLEND_OUT
  return u >= 1 ? 0 : 1 - u * u * (3 - 2 * u)
}
/** How much of the body's guard layer shows under a track: out as the track comes in, back as it ends. */
const guardLeftOf = (reaction: Reaction): number => {
  const into = reaction.blend * reaction.blend * (3 - 2 * reaction.blend)
  return Math.max(reaction.guardFrom * (1 - into), 1 - trackLeftOf(reaction))
}

export const createMannequinPlay = (options: MannequinPlayOptions): MannequinPlay => {
  const { locale } = options
  /** The host's three.js, taken when the mode is entered. */
  let THREE = null as unknown as Three
  const text = TEXT[locale]
  const gridBody = (id: string): MannequinBody | undefined => options.grid.find((entry) => entry.id === id)
  const nameOf = (body: MannequinBody): string => NAMES[body.id]?.[locale] ?? body.id
  let active = false
  let bodyId = DEFAULT_BODY
  let theyAct = false
  let clock = 0
  /** How long the last frame was: a body moves after the player does, by as much again. */
  let frameSeconds = 0
  let avatar: MannequinAvatar | null = null
  /** The side that leads in the player's guard: the left of a right-handed body (orthodox), the right of a left-handed one (southpaw, Shift+H or `setHandedness`). */
  let playerLead: pure.Side = 'L'
  let askPlayerClips: (() => void) | null = null
  let others: Other[] = []
  let pair: PairPlay | null = null
  let running: Running | null = null
  /** A press waiting for its staging: played when it comes if the player has not moved. */
  let pending: { readonly action: AssistedAction; readonly other: Other; readonly theyAct: boolean; readonly key: string; readonly at: { x: number; z: number } } | null = null
  let facing: Other | null = null
  /** The height of the player's eyes (metres) and the vector it is read into, once a frame. */
  let playerEyeY = 1.6
  let eyeVector: THREE_NS.Vector3 | null = null
  let status = ''
  let hits = 0
  let landed = 0
  let blocked = 0
  let guardStops = 0
  let dodged = 0
  let counters = 0
  let counterHits = 0
  let attacks = 0
  let taken = 0
  let guarded = 0
  let missed = 0
  let bodyAttacks = 0
  let combos = 0
  let bodyLanded = 0
  let lowStops = 0
  /** The kicks' counts (`MannequinPlay.fight.kicks`), the player's last kick key (the double press) and its kick playing, and the rolls. */
  const kickCount = { thrown: 0, landed: 0, blocked: 0, dodged: 0, missed: 0, trips: 0, falls: 0, groins: 0, atPlayer: 0, playerTaken: 0, playerGuarded: 0 }
  let lastKickKey = -10
  let playerKickStarted = -1
  /** The shortest way aside of where a body comes down (world, unit), and how far along it the player's place is clear of that body. */
  type WayAside = { readonly x: number; readonly z: number; readonly clearAt: number }
  /** The player's kick at a body on the floor: whom, where on it, and how. */
  type GroundKickThrow = { readonly id: string; readonly other: Other; readonly region: pure.AimRegion; readonly kind: 'low' | 'stomp'; readonly stand?: readonly [number, number]; readonly near?: number }
  /** The player's kick at a body on the floor playing (`mannequin-ground-kick.ts`), its counts and the last one landed. */
  let groundKick: GroundKickThrow | null = null
  /** The lock of the last kick at a body on the floor, and the strike it was of (`Fight.started`). */
  let groundLock: { readonly started: number; readonly lock: KickLock<Other> } | null = null
  /** The mark a kick was pressed at: the screen keeps it until the kick ends. */
  let kickMark: AimMark<Other> | null = null
  /** The player's kick on its way to a body still low as it gets up, and the region of it the foot goes at. */
  let risingKick: PlayerRisingKick | null = null
  /** The kick pressed last (thrown at once, or kept until the blow playing opens): it is `playerKick`, `groundKick` or `risingKick` once it begins (`kickBegins`). */
  let pressedKick: PlayerKick | null = null
  let pressedGroundKick: GroundKickThrow | null = null
  let pressedRisingKick: PlayerRisingKick | null = null
  const risingAim = createRisingAim()
  const groundKickCount = { thrown: 0, landed: 0, missed: 0, unconscious: 0 }
  let lastGroundKick: GroundKickLanded | null = null
  let lastGroundPunch: GroundPunchLanded | null = null
  /** The punch whose fist stopped short of its point at the contact: it still counts if the hand drawn there is on the body (`touchHit`). */
  let shortPunch: string | null = null
  /** A fist landed this frame on a body on its feet, which is posed only now: the fist goes on with its skin (`MannequinAvatar.followStruck`). */
  let landedStanding = false
  const touchOf = pure.createStrikeTouch()
  let playerKick: PlayerKick | null = null
  /** The kick whose contact came this frame: answered once the leg is where it goes (`kickAimOf`), by how near the skin the foot is. */
  let landingKick: string | null = null
  /** The kick the whole body is taken to its place by (`KickLock.lay`): its contact is answered once it is laid. */
  let laidKick: string | null = null
  const kickAims = createKickAim<Other>()
  const lyingSkin = pure.createBodySkin()
  /** A body as a blow it took on the floor curls it up, for the player's legs to stop it (`leaveLegsOut`). */
  const curledSkin = pure.createBodySkin()
  const readLying = ({ skeleton, posed, place }: Other): void => lyingSkin.read({ skeleton, posed, frame: { x: place.x, y: 0, z: place.z, yaw: place.yaw } })
  const seeded = seededRoll(0x9e3779b9)
  let roll: () => number = seeded
  /**
   * The punch in flight, and the one pressed last (thrown at once, or kept until the one playing opens): where each lands (`punches`), its number, and `blind` the bodies that did not see it
   * thrown (`struck`): a guard they raise while it comes, turning to its sound, does not cover it (`guardCovers`).
   */
  let playerStrike: PlayerStrike | null = null
  let pressedStrike: PlayerStrike | null = null
  const punches = createPunchAim<Other>()
  /** Who the player's last punch was thrown at, and until when the next goes after it (`CHASE_FOR`). */
  let foe: { readonly other: Other; readonly until: number } | null = null
  let playerStrikes = 0
  let lastHit = ''
  const reactions = new Map<Other, Reaction>()
  /** Building the mode one piece per frame (a body drawn, a clip compiled), so entering never holds a frame for all of it. */
  let queue: (() => void)[] = []
  /**
   * What the mode compiles once it is built, one piece per frame (the player's clips past its first steps, its fighting layer's): the mode is playable without them (a clip
   * asked for before its turn is compiled then), and `ready()` waits for them too.
   */
  let later: (() => void)[] = []
  const waiters: (() => void)[] = []
  const cleanups: (() => void)[] = []
  let marker: { ring: THREE_NS.Mesh; label: THREE_NS.Sprite; shownFor: Other | null } | null = null

  const sceneOf = (): THREE_NS.Object3D | null => (options.host()?.scene as THREE_NS.Object3D | undefined) ?? null
  const playerPlace = (): { x: number; z: number; yaw: number } => {
    const player = options.host()?.player()
    return player ? { x: player.position[0], z: player.position[2], yaw: player.yaw } : { x: 0, z: 0, yaw: 0 }
  }

  // ---- the stagings, solved off the frame and kept --------------------------------------------------------------------------------------------------------------------
  const stagedCache = new Map<string, Staged>()
  const asked = new Set<string>()
  /** The side that leads in the guard of `body`: the player's (`playerLead`) or the body about's (its casting), orthodox for any other. */
  const leadOfBody = (body: MannequinBody | undefined): pure.Side => {
    if (!body) return 'L'
    if (body.id === bodyId) return playerLead
    return others.find((other) => other.body.id === body.id)?.npc?.casting.lead ?? 'L'
  }
  /**
   * The staging of `action` for these bodies in role order (the actor first): from the cache, or `ask` solves it off the frame (once) and calls `then` when it is back. A duel is
   * staged for the `defence` of its second body and the `skill` of both (the pair's and the strikes' receiving body's: the player's setting).
   */
  const stagingOf = (
    action: AssistedAction,
    bodies: readonly (readonly [MannequinBody, pure.Skeleton])[],
    defence: pure.interaction.DuelDefenceChoice = PAIR_SKILL_DEFENCE,
    skill: pure.SkillLevel = options.skill(),
  ): { key: string; staged: Staged | null; ask: (then: () => void) => void } => {
    // the side each body leads with: the first of the pair attacks, the second answers
    const leads: pure.interaction.DuelLeads = { attacker: leadOfBody(bodies[0]![0]), defender: leadOfBody(bodies[1]?.[0]) }
    const ref = action.refOf(skill, defence, leads)
    const key = JSON.stringify([ref, bodies.map(([body]) => body.id)])
    const skeletons = bodies.map(([, skeleton]) => skeleton)
    return {
      key,
      staged: stagedCache.get(key) ?? null,
      ask: (then) => {
        if (asked.has(key) || stagedCache.has(key)) return
        asked.add(key)
        const interaction = action.interactionOf(skill, defence, leads)
        const measures = skeletons.map((skeleton) => skeleton.measures)
        const solvedKey = JSON.stringify([ref, measures])
        const solved = SOLVED_STAGINGS.get(solvedKey)
        if (solved) {
          // solved before in this page: no job for the workers nor for the main thread, the staging is laid in a microtask (as an answer comes, never inside the ask)
          queueMicrotask(() => {
            asked.delete(key)
            if (!active) return
            stagedCache.set(key, pure.interaction.stagedInteractionOf(interaction, skeletons, solved))
            if (stagedCache.size > STAGED_KEPT) stagedCache.delete(stagedCache.keys().next().value!)
            then()
          })
          return
        }
        options.solve(
          pure.stageInteractionKind,
          { interaction: ref, measures },
          () => pure.interaction.stagedKeysOf(pure.interaction.stageInteraction(interaction, skeletons)),
          () => active,
          (keys) => {
            SOLVED_STAGINGS.set(solvedKey, keys)
            if (SOLVED_STAGINGS.size > STAGED_KEPT) SOLVED_STAGINGS.delete(SOLVED_STAGINGS.keys().next().value!)
            stagedCache.set(key, pure.interaction.stagedInteractionOf(interaction, skeletons, keys))
            if (stagedCache.size > STAGED_KEPT) stagedCache.delete(stagedCache.keys().next().value!)
            then()
          },
          () => asked.delete(key),
        )
      },
    }
  }

  // ---- the bodies ------------------------------------------------------------------------------------------------------------------------------------------------------------
  const newNpc = (body: MannequinBody, skeleton: pure.Skeleton, wounded = woundedBodyOf(skeleton)): Npc => ({
    casting: castingOf(body.id),
    hop: createFighterHop(skeleton, legSlotsOf(skeleton)),
    close: pure.CLOSE_STATE_START,
    battered: 0,
    spared: 0,
    struckAt: -Infinity,
    range: pure.gazeRangeOf(skeleton),
    gaze: newGaze(),
    clips: createStepClips(skeleton),
    scratch: pure.createPose(skeleton),
    unlooked: pure.createPose(skeleton),
    lookTurn: pure.createPose(skeleton),
    legs: legSlotsOf(skeleton),
    guard: null,
    hand: createHurtHand(skeleton, false),
    fight: null,
    arms: pure.createFightArms(skeleton),
    clearance: pure.createArmClearance(skeleton),
    headRoom: pure.createHeadRoom(skeleton),
    attack: null,
    lastBlow: null,
    lead: 0,
    leadWait: leadWaitOf(body.id, 0),
    leads: 0,
    stepped: false,
    cornered: 0,
    punching: NaN,
    advance: null,
    stance: null,
    stanceWeight: 0,
    head: { yaw: 0, pitch: 0 },
    armed: 0,
    armedUntil: 0,
    engagedFrom: 0,
    engagedUntil: 0,
    turn: null,
    catching: false,
    back: null,
    hurt: null,
    after: null,
    wary: 0,
    steps: 0,
    handError: null,
    outcome: null,
    bodyBlow: pure.createBodyBlowLayer(skeleton),
    faceBlocked: 0,
    lastBody: null,
    combo: null,
    lowPose: null,
    low: 0,
    lowAt: Infinity,
    lowUntil: 0,
    lowFor: -1,
    slip: null,
    slipLayer: createSlipLayer(skeleton),
    kickMet: null,
    check: 0,
    checkPose: null,
    kicked: null,
    groundKicked: null,
    kickLayer: pure.createKickReactionLayer(skeleton),
    legLayer: pure.createLegBlowLayer(skeleton),
    trunkLayer: pure.createTrunkKickLayer(skeleton),
    down: null,
    fallRate: 0,
    fallAsked: false,
    fallAskedAt: 0,
    groinAsked: false,
    caughtUntil: 0,
    ...wounded,
    hands: handsUseOf(wounded.limp.wounds.capabilities),
    knockedWay: null,
    knockedAt: 0,
    kick: null,
    kickLegs: new Map(),
    lastKick: null,
    kicksThrown: 0,
    shoved: null,
    shoveLayer: createShoveLayer(skeleton),
    shoving: null,
    lastShove: -100,
    shoveNext: 0,
  })
  const makeOther = (body: MannequinBody, place: FloorPlace, breath: number, standing = false): Other => {
    const skeleton = options.skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: defaultHairOf(body) })
    mannequin.root.name = `play-${body.id}`
    sceneOf()?.add(mannequin.root)
    const other: Other = { body, skeleton, mannequin, pose: pure.createPose(skeleton), rest: pure.createPose(skeleton), posed: pure.createPosedSkeleton(skeleton), place, walk: null, walkTime: 0, breath, shown: pure.createPose(skeleton), lids: 0, npc: standing ? newNpc(body, skeleton) : null, jolt: null, blows: pure.createBlowReactionLayer(skeleton), carry: pure.createPoseCarry(skeleton) }
    poseOther(other, 0)
    // what it goes down with, there before anybody strikes it (a few milliseconds a clip)
    // (with no workers they are solved with the rest of the opening, between frames, and kept for the page: `ready` waits for them)
    if (standing) askGroundClips(skeleton, pure.FALL_CAUSES_MADE.flatMap((cause) => pure.fallClipIdsOf(cause)).filter(isFallDown), () => undefined, () => undefined, pure.groundKeysKind, options.host()?.workers !== undefined)
    return other
  }
  /** The player's body as the arms of the bodies about keep out of it (its arms keep out of theirs: `armsAround`). */
  const PLAYER_SOLID: pure.ClearanceBody[] = []
  /** The bodies standing or lying near the player, as its arms keep out of them (not one that falls from its feet); none while a staged action has both bodies. */
  const armsAround = createArmsAround(playerPlace, (visit) => {
    if (running) return
    for (const other of others) {
      const down = other.npc?.down
      // one lying is kept out of too, but for its arms: the hands of a player down over it went through its hips
      // getting up, or going back down out of it, the same (struck as it got to its feet, its shoulder comes down over the fist going back): a hand sank 4 to 6 cm in the trunk that folded against it
      // kicked in the groin he folds slowly over them where he stands: his head came down on her guard, a hand 7.7 cm in it
      const moving = !!down && (down.phase === 'rise' || !!down.again || down.plan.request.cause === 'groin')
      // the one its shove felled: the palms stay on the skin of the chest that goes away, not in it
      const pushed = down?.phase === 'fall' && avatar?.fight.strike === SHOVE_STRIKE && shovedLast === other
      // (shoved down again as it got to its feet, the player still stands: its arms come down over the hands going back)
      // (and the one shoved from half a metre, with no lock: a palm that rests on its arm stays on it as it goes, and does not fly 12 cm off it in the frame of the contact)
      const overHands = pushed && shoveLock?.onSkin !== false && !(roundFor === avatar?.fight.started && playerStrike?.lock?.lying)
      // (the one struck where it lies curls up round the fist in this very frame: it is kept out of as it will be drawn, and it no longer goes on from there)
      const curls = down?.phase === 'lie' && struckOf(other) !== null && playerStrike?.lock?.body === other
      if (curls) visit({ skeleton: other.skeleton, posed: nextPosed(other, frameSeconds), place: other.place }, false, true)
      // (and the one its shove sends back down folds over the arms, its head 5 cm a frame: read a frame late it came to 5 cm from the eye)
      else if (pushed && down.again && down.t > down.again.at) visit({ skeleton: other.skeleton, posed: nextPosed(other, frameSeconds), place: other.place }, (isNearlyUp(other) || overHands) && !other.npc?.attack, true, clock < (other.npc?.caughtUntil ?? 0))
      else if (!down || down.phase === 'lie' || moving || pushed) visit(other, (!down || isNearlyUp(other) || overHands) && !other.npc?.attack, down?.phase === 'fall' && down.t === down.again?.at, clock < (other.npc?.caughtUntil ?? 0))
    }
    for (const other of pair?.bodies ?? []) visit(other)
  })
  const walkOf = (other: Other): NonNullable<Other['walk']> => {
    if (other.walk) return other.walk
    const animation = options.animationOf(other.skeleton, 'walk')!
    const compiled = pure.compileSequence(other.skeleton, animation)
    other.walk = { compiled, speed: naturalSpeedOf(other.skeleton, compiled) }
    return other.walk
  }
  const disposeOther = (other: Other): void => {
    other.mannequin.root.parent?.remove(other.mannequin.root)
    other.mannequin.dispose()
  }
  /** The player as a solid the bodies about keep out of, where it is drawn now. */
  const playerSolid = (me: MannequinAvatar): pure.ClearanceBody =>
    (PLAYER_SOLID[0] = solidOf((PLAYER_SOLID[0] ??= { skeleton: me.skeleton, posed: me.drawn, x: 0, y: 0, z: 0, yaw: 0, arms: false }), me.skeleton, me.drawn, me.root.position.x, me.root.position.y, me.root.position.z, me.root.rotation.y, false))
  /** A body near the player keeps its head off the player's, folding over a blow, leaning in its guard or over a shove of its own as the player comes down on it with a punch (its head comes forward faster than the hips of one that only stands near go back), over all it plays (not while it strikes: its fist is aimed from where it stands). `own` false (a staged action has it): the hips come home. */
  const giveHeadRoom = (other: Other, npc: Npc, dt: number, own: boolean): void => {
    const near = own && !npc.attack && avatar && !playerDown && distanceOf(other) < ARMS_NEAR ? playerSolid(avatar) : null
    // with no blow of the player coming down on it, its shove leaves the hips their own pace: farther back, its palms stop short of the player, and the fist at its head off the skin
    const struck = avatar !== null && isStruckAt(other)
    const shoves = npc.shoving !== null && avatar !== null && avatar.stooped > 0 && (struck || npc.hurt !== null)
    // (the fist about to touch follows the skin: the hips it goes to hold their own pace then)
    const held = struck && avatar !== null && toContactOf(avatar.fight) < SHOVE_HELD
    const taking = npc.hurt !== null || npc.kicked !== null || (shoves && !held) || other.blows.playing > 0
    npc.headRoom.lay(other.shown, other.place, near, own && taking, dt, shoves ? SHOVE_ROOM : 0)
  }
  /** Poses a body from its `pose` (or the rest pose breathing when `pose` was left at rest), at its place; `layered` lays the body's own layers over it (`layerNpc`). */
  const poseOther = (other: Other, lids: number, layered = false, dt = 0): void => {
    // a blow that took it in the middle of a hop came after its step of this frame
    if (other.npc && (other.npc.down || other.npc.shoved || other.npc.knockedWay)) other.npc.hop.drop()
    if (other.npc?.down) {
      other.blows.reset()
      other.npc.headRoom.reset()
      // (the pose it had as the blow came is not carried into the one it gets up to)
      other.carry.reset()
      poseDown(other, other.npc, other.npc.down, dt)
      other.mannequin.setEyelids(Math.max(lids, downLids(other.npc.down)))
      return
    }
    other.shown.set(other.pose)
    other.blows.step(dt)
    if (other.jolt) other.jolt.layer.jolt(other.shown, other.jolt.twist, other.jolt.t)
    if (layered && other.npc) layerNpc(other, other.npc, dt)
    else {
      other.blows.lay(other.shown)
      other.carry.lay(other.shown, dt)
    }
    if (other.npc) giveHeadRoom(other, other.npc, dt, layered)
    other.npc?.hop.blend(other.shown)
    other.npc?.hop.keep(other.shown)
    if (clinched.other === other) clinched.lay(other.shown)
    pure.poseSkeleton(other.skeleton, other.shown, other.posed)
    other.npc?.hop.settle(other.posed)
    other.mannequin.root.position.set(other.place.x, 0, other.place.z)
    other.mannequin.root.rotation.y = other.place.yaw
    other.mannequin.apply(other.posed, inhaleAt(clock + other.breath), 0, 0, dt)
    other.mannequin.setEyelids(lids)
  }
  // ---- the people standing about -----------------------------------------------------------------------------------------------------------------------------------
  /** The mode's clock when the last own blow of a body was thrown, by whom, and which (for the status line). */
  let counterAt = -10
  let counterBy = ''
  let counterKind: OwnKind = 'counter'
  const guardPoseOf = (other: Other, npc: Npc): Float64Array | null => {
    if (npc.guard) return npc.guard
    const animation = options.animationOf(other.skeleton, GUARD_CLIP)
    if (!animation) return null
    const guard = pure.createPose(other.skeleton)
    // the guard on its lead side (orthodox unless cast southpaw)
    pure.samplePose(pure.compileSequence(other.skeleton, pure.ground.isGroundAnimation(animation) ? animation : pure.fightGuardOf(animation, npc.casting.lead ?? 'L')), 0, guard)
    npc.guard = guard
    return guard
  }
  /** The low guard of a body about (`lowGuardPoseOf`, from its own guard): solved once, the first time it reads a body blow coming. */
  const lowPoseOfNpc = (other: Other, npc: Npc): Float64Array | null => {
    if (npc.lowPose) return npc.lowPose
    const guard = guardPoseOf(other, npc)
    if (!guard) return null
    npc.lowPose = pure.createPose(other.skeleton)
    pure.lowGuardPoseOf(other.skeleton, shellOf(other.skeleton), guard, npc.lowPose)
    return npc.lowPose
  }
  /** The body's own layers over the track it plays: the guard, its low guard, its own blow, the flinch (or the fold of a blow to the body), the steps of a turn, of backing away or of stepping in, the look, the aimed fist and the hand on the place hurt. */
  const layerNpc = (other: Other, npc: Npc, dt: number): void => {
    const { skeleton, shown } = other
    const reaction = reactions.get(other)
    // the guard: hands up before a blow, half up when wary; while the body answers, its track brings its own and this goes out as the track comes in
    const guard = npc.armed * (reaction ? guardLeftOf(reaction) : 1)
    if (guard > 0.001) {
      const pose = guardPoseOf(other, npc)
      if (pose) for (let k = 0; k < shown.length; k++) if (!npc.legs[k]) shown[k] = shown[k]! + (pose[k]! - shown[k]!) * guard
    }
    // the low guard: the elbows dropped onto the flanks against a body blow it read
    if (npc.low > 0.001) {
      const low = lowPoseOfNpc(other, npc)
      if (low) for (let k = 0; k < shown.length; k++) if (!npc.legs[k]) shown[k] = shown[k]! + (low[k]! - shown[k]!) * npc.low
    }
    // its own blow: the fighting layer, as the player's body lays it
    const fight = npc.fight
    if (fight && fight.weight > 0) for (let k = 0; k < shown.length; k++) shown[k] = shown[k]! + (fight.pose[k]! - shown[k]!) * fight.weight * fight.mask[k]!
    // the lateral slip of a dodge: the trunk bends out of the line from the blow's set-up
    if (npc.slip && npc.slipLayer.lay(shown, npc.slip, clock) === 0 && clock - npc.slip.since > npc.slip.toContact) npc.slip = null
    const hurtWeight = npc.hurt ? hurtWeightOf(npc.hurt.t) : 0
    // a kick taken lays its own reaction (below), not the flinch
    if (!npc.hurt?.body && !npc.hurt?.own && !npc.kicked) layFlinch(skeleton, shown, hurtWeight)
    // the fighter's stance a pivot ended on, held while the body is in the fight (the next pivot begins on it), going back to the rest's legs after
    if (npc.stance && npc.stanceWeight > 0.001) {
      const w = npc.stanceWeight
      for (let k = 0; k < shown.length; k++) if (npc.legs[k]) shown[k] = shown[k]! + (npc.stance[k]! - shown[k]!) * w
      shown[0] = 0
      shown[2] = 0
    }
    // the shin raised to check a kick, or the foot lifted off a sweep: the whole body, its pelvis over the other foot (over the stance)
    if (npc.check > 0.001 && npc.checkPose) for (let k = 0; k < shown.length; k++) shown[k] = shown[k]! + (npc.checkPose[k]! - shown[k]!) * npc.check
    const run = npc.turn ?? npc.back ?? npc.advance
    let stance = npc.stance ? npc.stanceWeight : 0
    if (run) {
      pure.samplePose(run.clip.compiled, Math.min(run.t, run.clip.plan.duration - 1e-6), npc.scratch)
      const u = run.into ? Math.min(1, run.t / RUN_INTO) : 1
      const w = u * u * (3 - 2 * u)
      if (run.pivot) stance = Math.max(stance, w)
      for (let k = 0; k < shown.length; k++) if (npc.legs[k]) shown[k] = shown[k]! + (npc.scratch[k]! - shown[k]!) * w
      shown[0] = 0
      shown[2] = 0
    }
    npc.hop.lay(shown)
    // a shove taken: the arms open for balance and the trunk goes back over the steps' legs, or the trunk sways against a push it stands firm to (`mannequin-shove.ts`)
    if (npc.shoved) {
      if (npc.shoved.recovery) npc.shoveLayer.lay(shown, npc.shoved.recovery, npc.shoved.t)
      else if (npc.shoved.twist) npc.shoveLayer.jolt(shown, npc.shoved.twist, npc.shoved.t)
      else npc.shoveLayer.sway(shown, npc.shoved.t)
    }
    // a blow to the body folds it over the stomach or bends it over the ribs hit, the feet where they stand (over the steps' legs too)
    if (npc.hurt?.body) npc.bodyBlow.lay(shown, npc.hurt.body, hurtWeight)
    // a kick taken: folded over the trunk, bent over the ribs, the leg giving, the swept leg kicked out (`pure.createKickReactionLayer`)
    if (npc.kicked?.leg) npc.legLayer.lay(shown, npc.kicked.leg, npc.kicked.t)
    else if (npc.kicked?.trunk) npc.trunkLayer.lay(shown, npc.kicked.trunk, npc.kicked.t, 1 - guard)
    else if (npc.kicked) npc.kickLayer.lay(shown, npc.kicked.place, kickReactionWeightOf(npc.kicked.t, pure.KICK_REACTION_SECONDS[pure.kickTargetOfPlace(npc.kicked.place)]))
    // toward the player from wherever the guard, a staged track or a step left the head (a guard turns the trunk to the side; added on top, the look went past the player)
    // (while a blow shows, the look keeps the turn it had before it and does not undo what the reaction does to the head; `npc.head` is where the body looks, the same)
    const thrown = npc.kicked?.trunk ? Math.max(other.blows.showing, trunkKickShownAt(npc.kicked.t)) : other.blows.showing
    npc.unlooked.set(shown)
    npc.head = pure.applyGazeToward(skeleton, shown, lookWanted(npc.range, npc.gaze.yaw, npc.gaze.pitch))
    for (let k = 0; k < shown.length; k++) {
      const turn = shown[k]! - npc.unlooked[k]!
      if (thrown === 0) npc.lookTurn[k] = turn
      else shown[k] = shown[k]! + (npc.lookTurn[k]! - turn) * thrown
    }
    // the blow that touched it, over all of it and over the look (which would hold the head on the player); its own fist and the hand on the place hurt are aimed after
    other.blows.lay(shown, stance)
    if (npc.attack) aimOwn(other, npc, npc.attack, dt)
    else if (npc.fight) npc.arms.settle(shown, npc.fight.weight, dt)
    if (npc.kick) aimOwnKick(other, npc, npc.kick)
    if (npc.hurt && !npc.hurt.behind && hurtWeight > 0.001) npc.handError = npc.hand.reach(shown, other.posed, other.rest, npc.hurt.place, hurtWeight, guardPoseOf(other, npc), dt)
    else npc.handError = null
    // the pose it had as a blow came goes into this one before the arms are held out of the player: the clearance keeps its own memory and ceiling of speed, and an arm it lets go in part
    // on the frame of the contact, measured by the carry, jumped the rest of the way on the next one
    other.carry.lay(shown, dt)
    // its arms (the guard, a blow, the hand on the place hurt) stop on the player that stands against it
    const me = avatar
    if (me && !playerDown && (npc.armed > 0.01 || hurtWeight > 0.001 || other.blows.playing > 0 || (npc.fight?.weight ?? 0) > 0) && distanceOf(other) < ARMS_NEAR) {
      playerSolid(me)
      npc.clearance.clear(shown, true, other.place, PLAYER_SOLID, 1, npc.attack?.hand ?? 'L', dt)
    } else npc.clearance.reset()
  }
  const startRun = (other: Other, npc: Npc, id: StepPlanId, as: 'turn' | 'back' | 'advance'): boolean => {
    if (npc.hop.active) return false
    npc.clips.want(id)
    const clip = npc.clips.clip(id)
    if (!clip) return false
    const player = playerPlace()
    const pivot = id.startsWith('pivot:')
    // a pivot begins on the fighter's stance: its legs come in unless the body already stands on it; any other clip begins on the rest's legs, and the stance is let go once they are in (`RUN_INTO`: let go at once, a knee went 49 degrees in a frame)
    // (the legs its own fighting layer has it on, the guard's after a blow, are let go the same way; the first slot is a leg one)
    const { fight } = npc
    const onGuard = fight !== null && fight.weight * fight.mask[0]! > 0.001
    const into = pivot ? npc.stanceWeight < 0.999 : npc.stanceWeight > 0.001 || onGuard
    npc[as] = { clip, start: other.place, t: 0, pivot, into, shoulder: yawDelta(other.place.yaw, bearingTo(other.place, player)) > 0 ? -1 : 1 }
    return true
  }
  /**
   * Whether the body has its guard up for the player: the player near it in guard (striking, or holding the guard after a blow) and the body seeing the player. Only walking up to it and
   * facing it is no blow coming: the hands stay down until the player fights.
   */
  const expectsBlow = (other: Other, npc: Npc, near: number, bearing: number): boolean => {
    const distance = GUARD_DISTANCE[npc.casting.temperament]
    if (distance <= 0 || near > distance || !sees(other.place.yaw + npc.head.yaw * DEG, bearing)) return false
    return avatar !== null && avatar.fight.state !== 'off'
  }

  // ---- the blows of the bodies about at the player: the player's own fighting layer and arm, aimed at its face (or its guard) ----------------------------------------------
  const SHOULDER = new Float64Array(3)
  const LOCAL = new Float64Array(3)
  const KNUCKLE_AT = new Float64Array(3)
  const FACE_AT = new Float64Array(3)
  const fightOf = (other: Other, npc: Npc): Fight => {
    npc.fight ??= createFight({
      skeleton: other.skeleton,
      animationOf: (id) => options.animationOf(other.skeleton, id),
      lead: () => npc.casting.lead ?? 'L',
      onContact: () => {
        if (npc.attack) npc.attack.contact = true
        if (npc.kick) npc.kick.contact = true
        if (npc.shoving) npc.shoving.contact = true
      },
    })
    return npc.fight
  }
  /** The player's body as a target: its skeleton, as drawn, where it stands. */
  const playerTarget = (me: MannequinAvatar): Target => ({ skeleton: me.skeleton, posed: me.drawn, frame: { x: me.root.position.x, y: me.root.position.y, z: me.root.position.z, yaw: me.root.rotation.y } })
  /**
   * The player on the floor as the rules of a body struck there read it (`isLow`, `isRising`, `fellAgainOf`): by its fall, or by its own keys (`ProneDriver`: lying, or getting up from it). Its place is the
   * body's as it is drawn, not the view's.
   */
  const playerBodyOf = (me: MannequinAvatar) => {
    const { x, z } = me.root.position
    const keyed = prone?.stance.active ? { phase: prone.stance.state === 'rising' ? 'rise' : 'lie' } : null
    return { skeleton: me.skeleton, posed: me.drawn, shown: me.pose, place: { x, z, yaw: me.root.rotation.y }, npc: { down: playerDown ?? keyed } }
  }
  const playerFloored = (): boolean => playerDown !== null || prone?.stance.active === true
  const playerRising = (): boolean => (playerDown ? playerDown.phase === 'rise' : prone?.stance.state === 'rising')
  /** The player's guard as a body reads it: its level (high, or dropped to the trunk while the player looks down: `MannequinAvatar.guardLevel`) while it is held (the right button) and nothing else plays, else null. */
  const playerGuard = (): pure.GuardLevel | null => {
    const me = avatar
    // (on the floor and getting up its arms hold it, no guard is drawn)
    return me && !playerFloored() && me.fight.guarding && me.fight.state === 'guard' ? me.guardLevel : null
  }
  /**
   * The player's guard stops a blow of `other` to `target`: the guard held (the right button) and nothing else played, at the level that covers the blow (`guardCoversBlow`: the high guard the head,
   * the low guard the body), the body striking within `GUARD_COVER` of the player's front.
   */
  const playerBlocks = (other: Other, target: OwnTarget): boolean => {
    const me = avatar
    const level = playerGuard()
    if (!me || level === null || !pure.guardCoversBlow(level, target === 'head' ? 'head' : 'body')) return false
    return Math.abs(yawDelta(me.root.rotation.y, bearingTo({ x: me.root.position.x, z: me.root.position.z }, other.place))) <= GUARD_COVER
  }
  /** Where the knuckles of `other`'s blow go on the player now (world, into `out`): its face or its stomach or ribs, or its guard when it holds it up at the blow's level (`landingOn`). */
  const ownLandingOf = (other: Other, attack: OwnStrike, block: boolean, out: Float64Array): boolean => {
    const me = avatar
    const kind = pure.interaction.strikeKindOf(attack.id)
    if (!me || !kind) return false
    const j = other.skeleton.index.get(`shoulder${attack.hand}`)! * 3
    toWorld(frameOf(other), other.posed.position.subarray(j, j + 3), SHOULDER)
    landingOn(other.skeleton, other.place.yaw, attack.hand, SHOULDER, block ? { ...playerTarget(me), posed: me.guardDrawn } : playerTarget(me), kind, block, out, attack.target === 'head' ? null : attack.target)
    return true
  }
  /**
   * How far past its arm's reach the player's face is for the fist of `id` thrown by `other` from where it stands (metres; negative inside it): the arm's reach from the shoulder as its clip has
   * it at the contact (`FistOf`), against the face where the duel's staging lands the fist. Infinity before its clip is compiled.
   */
  const ownExcessOf = (other: Other, npc: Npc, id: string): number => {
    const fist = npc.fight?.fistOf(id)
    const kind = pure.interaction.strikeKindOf(id)
    const me = avatar
    if (!fist || !kind || !me) return Infinity
    const frame = frameOf(other)
    toWorld(frame, fist.shoulder, SHOULDER)
    landingOn(other.skeleton, other.place.yaw, fist.hand, SHOULDER, playerTarget(me), kind, false, FACE_AT)
    return Math.hypot(FACE_AT[0]! - SHOULDER[0]!, FACE_AT[1]! - SHOULDER[1]!, FACE_AT[2]! - SHOULDER[2]!) - fist.arm
  }
  /** How far short of the player's face the fist of `id` stops thrown by `other` from where it stands (metres, 0 when it gets there; `ownExcessOf`). */
  const ownShortOf = (other: Other, npc: Npc, id: string): number => Math.max(0, ownExcessOf(other, npc, id))
  /** The place-to-place distance of `other` from the player, metres. */
  const distanceOf = (other: Other): number => {
    const player = playerPlace()
    return Math.hypot(player.x - other.place.x, player.z - other.place.z)
  }
  /**
   * `other`'s punching range from the player (metres): the distance of their places at which its jab lands at full extension (`CROWDED`). The face moves along the line between the two as
   * they come nearer or go apart, so it is the distance now less how far past the arm the face is. NaN before the jab's clip is compiled.
   */
  const punchingOf = (other: Other, npc: Npc): number => {
    const excess = ownExcessOf(other, npc, 'jab')
    return Number.isFinite(excess) ? distanceOf(other) - excess : NaN
  }
  /**
   * Throws `other`'s own blow `id` at the player (`kind`: a counter, or first) at `target` (the head, or the body's stomach or ribs). False when it cannot now (a blow of its own playing, its clip
   * missing); `chain` throws it after the contact of the one playing (a combination's second blow: the fighting layer starts it at once from there).
   */
  const throwOwn = (other: Other, npc: Npc, id: string, kind: OwnKind, target: OwnTarget = 'head', chain = false): boolean => {
    const fight = fightOf(other, npc)
    const able = blowByArms(npc.hands, id, (blow) => handOfBlow({ fight }, blow))
    // no arm for it: a leg
    if (able === null) return !chain && kickInstead(other, npc)
    id = able
    if (!avatar || npc.hop.active || playerSpared() || playerVitals.state.knockedOut || (fight.state === 'strike' && !chain) || fight.press(id) === null) return false
    npc.vitals.spend('punch')
    const fist = fight.fistOf(id)
    if (!fist) return false
    blows.thrown(id, chestOf(other.place), toContactOf(fight))
    npc.attack = { id, hand: fist.hand, kind, target, started: fight.started, aim: new Float64Array(3), frozen: false, contact: false, shortBy: 0 }
    if (target !== 'head') {
      bodyAttacks++
      npc.faceBlocked = 0
      npc.lastBody = target
    }
    npc.arms.begin(fist)
    npc.armedUntil = clock + 3
    npc.lead = 0
    npc.stepped = false
    npc.cornered = 0
    npc.leadWait = leadWaitOf(other.body.id, ++npc.leads)
    if (kind === 'counter') counters++
    else attacks++
    counterAt = clock
    counterBy = nameOf(other.body)
    counterKind = kind
    return true
  }
  /**
   * The arm of `other`'s blow taken from its clip to the player (`createStrikeArm`, the player's own aiming): to the player's face or guard as it is now until `AIM_COMMIT` before the contact,
   * then to where it was. At the contact: the blow lands if the knuckles are within `FIST_TOLERANCE` of the face (or of the guard held up: blocked), else it missed.
   */
  const aimOwn = (other: Other, npc: Npc, attack: OwnStrike, dt: number): void => {
    const fight = npc.fight
    const timeline = fight?.timeline
    const fist = fight?.fistOf(attack.id)
    if (!fight || !timeline || !fist || fight.started !== attack.started) {
      npc.attack = null
      return
    }
    const times = timeline.times
    const toContact = times.contact - times.start - timeline.time
    if (playerBlocks(other, attack.target)) avatar?.brace(toContact)
    if (!attack.frozen) {
      if (!ownLandingOf(other, attack, playerBlocks(other, attack.target), attack.aim)) return
      // (a body getting up does not slip a blow: the arm goes with it to the contact)
      if (toContact <= AIM_COMMIT && !playerRising()) attack.frozen = true
    }
    const weight = fight.weight * aimWeightOf(timeline.time, times.contact - times.start, times.end - times.start)
    toFrame(frameOf(other), attack.aim, LOCAL)
    attack.shortBy = npc.arms.aim(other.shown, true, LOCAL, weight, fight.weight, dt)
    if (!attack.contact) return
    attack.contact = false
    landOwn(other, npc, attack)
  }
  /** `other`'s blow at its contact: on the player's guard (blocked), on its face (the room is told: `struck`), or nowhere (missed). */
  const landOwn = (other: Other, npc: Npc, attack: OwnStrike): void => {
    const me = avatar
    const kind = pure.interaction.strikeKindOf(attack.id)
    if (!me || !kind) return
    toWorld(frameOf(other), npc.arms.knuckle, KNUCKLE_AT)
    const offOf = (block: boolean): number => (ownLandingOf(other, attack, block, FACE_AT) ? Math.hypot(KNUCKLE_AT[0]! - FACE_AT[0]!, KNUCKLE_AT[1]! - FACE_AT[1]!, KNUCKLE_AT[2]! - FACE_AT[2]!) : Infinity)
    const onGuard = playerBlocks(other, attack.target) ? offOf(true) : Infinity
    const onFace = offOf(false)
    const outcome = !npc.hands.works(attack.hand) ? 'missed' : onGuard <= FIST_TOLERANCE ? 'blocked' : onFace <= FIST_TOLERANCE ? 'landed' : 'missed'
    npc.lastBlow = { id: attack.id, kind: attack.kind, target: attack.target, off: outcome === 'blocked' ? onGuard : onFace, outcome, distance: distanceOf(other), range: punchingOf(other, npc) }
    if (attack.kind === 'counter' && outcome !== 'missed') counterHits++
    // what it learns of the player's guard: its face blows stopped in a row (a blow that gets through starts the count again)
    if (attack.target === 'head') npc.faceBlocked = outcome === 'blocked' ? npc.faceBlocked + 1 : outcome === 'landed' ? 0 : npc.faceBlocked
    // a combination's face blow follows its body blow's contact, whatever came of it
    if (npc.combo && npc.combo.after === attack.started) {
      npc.combo.ready = true
      npc.combo.at = clock + COMBO_DELAY
      npc.combo.until = npc.combo.at + COMBO_WITHIN
    }
    if (outcome === 'missed') {
      missed++
      return
    }
    const zone: FightZone = attack.target === 'head' ? 'head' : attack.target
    blows.landed(attack.id, attack.target === 'head' ? 'head' : 'body', KNUCKLE_AT, forceOf(attack.id, npc.arms.room), { to: 'player', blocked: outcome === 'blocked' })
    if (outcome === 'blocked') {
      guarded++
      playerTakes(other, zone, attack.id, true, attack.hand, npc.arms.room)
      return
    }
    taken++
    standPlayer()
    // the way the fist went: from its shoulder to the knuckles
    const j = other.skeleton.index.get(`shoulder${attack.hand}`)! * 3
    toWorld(frameOf(other), other.posed.position.subarray(j, j + 3), SHOULDER)
    const dx = KNUCKLE_AT[0]! - SHOULDER[0]!
    const dy = KNUCKLE_AT[1]! - SHOULDER[1]!
    const dz = KNUCKLE_AT[2]! - SHOULDER[2]!
    const length = Math.hypot(dx, dy, dz) || 1
    // a blow to the body lands on the stomach or on the ribs of the player's side that faces the fist; one to the stomach folds the body (the first-person view jolts down)
    const place = attack.target === 'head' ? kind.target : pure.bodyBlowPlaceOf(attack.target, facingSideOf(other.place.yaw, attack.hand, me.root.rotation.y))
    const hit: AvatarHit = { direction: [dx / length, dy / length, dz / length], strength: (BLOW_STRENGTH[attack.id] ?? 0.6) * pure.shortForceOf(npc.arms.room), place, fold: attack.target === 'stomach' }
    if (options.slot.struck) options.slot.struck(hit)
    else me.hitBy(hit)
    playerTakes(other, zone, attack.id, false, attack.hand, npc.arms.room)
  }
  /** What `npc` reads of the player's guard now (`GuardRead`) and where its next blow goes. */
  const readOf = (npc: Npc): { readonly guard: pure.GuardLevel | null; readonly faceBlocked: number; readonly next: pure.BlowHeight } => {
    const read = { guard: playerGuard(), faceBlocked: npc.faceBlocked }
    return { ...read, next: pure.blowHeightFor(read) }
  }
  /**
   * A blow `other` throws first (owner, 2026-12-19: "o NPC lê a guarda do jogador"): at the head, or at the body when it reads a high guard or its face blows stopped twice in a row (`blowHeightFor`):
   * the jab to the stomach, the cross to the ribs on the open side (`bodyTargetOf`); a fighter follows a body blow with the other hand to the face (`bodyComboOf`).
   */
  const leadBlow = (other: Other, npc: Npc, id: string): boolean => {
    const combo = readOf(npc).next === 'body' ? pure.bodyComboOf(id) : null
    if (!combo) return throwOwn(other, npc, id, 'lead')
    if (!throwOwn(other, npc, id, 'lead', combo.target)) return false
    // (with one arm hurt it throws the first alone: the second is the other hand's)
    if (npc.casting.temperament === 'fighter' && npc.hands.both) npc.combo = { id: combo.then, after: npc.attack!.started, at: Infinity, until: Infinity, ready: false }
    return true
  }
  // ---- kicks (owner, 2026-12-19: "chutes, com as duas pernas"; "rasteira") -----------------------------------------------------------------------------------------------------
  const KICK_AIM = new Float64Array(6)
  const FOOT_AT = new Float64Array(3)
  const HIP_AT = new Float64Array(3)
  /** Asks the keys of kick clip `id` of a body off the frame (`kickKeysKind`), once per skeleton (a new body of the player asks its own); `then` runs when they are there. */
  const kickAsked = new WeakMap<pure.Skeleton, Set<string>>()
  const askKick = (skeleton: pure.Skeleton, id: string, then: () => void = () => undefined): void => {
    if (pure.kickKeysReady(skeleton, id)) {
      then()
      return
    }
    let asked = kickAsked.get(skeleton)
    if (!asked) kickAsked.set(skeleton, (asked = new Set()))
    if (asked.has(id)) return
    const pending = asked
    pending.add(id)
    options.solve(
      pure.kickKeysKind,
      { measures: skeleton.measures, clip: id },
      () => ({ clip: id, keys: pure.solveKickKeys(skeleton, id) }),
      () => active,
      (out) => {
        pure.seedKickKeys(skeleton, out.clip, out.keys)
        then()
      },
      () => pending.delete(id),
    )
  }
  /** Asks the ground clips a swept body falls and gets up with (`groundKeysKind`), and reads its fall's rate once they are there. */
  const askFall = (other: Other, npc: Npc): void => {
    if (npc.fallAsked) return
    npc.fallAsked = true
    npc.fallAskedAt = clock
    // asked again only once nothing of this asking is on its way (`failed` is told of each clip as it is over): one that failed is then asked once more
    let left = 0
    const done = (): void => {
      // the firm clips are enough to fall (its one-leg rises may come by the rise: `riseAtLastOf`); ready is when a sweep fells it, not before
      if (felledReadinessOf(other, npc, 'sweep') !== null && npc.fallRate === 0) npc.fallRate = pure.fallRateOf(other.skeleton)
    }
    left += askFallClips(other.skeleton, done, () => {
      if (--left === 0) npc.fallAsked = false
    }, fallRiseClipIdsOf(['sweep', 'knockout', 'shove'], pure.handednessOfLead(npc.casting.lead ?? 'L')))
    done()
  }
  /** Whether the ground clips are solved in workers: a rise (seconds of solving) then waits for the fall it is of (`askRises`). Without them it is solved here, ahead, while nothing plays. */
  const pooled = (): boolean => (options.host()?.workers?.stats?.().workers ?? 0) > 0
  /**
   * `fallReadinessOf` of a body for a blow it has another answer to (it trips, staggers, recoils): with no workers it only goes down once the rise is there too. Solved here, between frames, a rise takes the page
   * seconds: the body would lie on for it in the middle of the fight. (A knockout has no other answer: it never waits.)
   */
  const felledReadinessOf = (other: Other, npc: Npc, cause: pure.FallCause, side?: pure.ShoveSide): 'handed' | 'firm' | null =>
    pooled() || pure.fallReady(other.skeleton, cause, side) ? fallReadinessOf(other.skeleton, cause, side, npcHandOf(npc)) : null
  /** Asks off the frame the ground clips of every fall a body may take (the sweep's and the knockout's, each side's) that are not there yet; its rises only with `rises`. */
  const askFallClips = (skeleton: pure.Skeleton, done: () => void, failed: () => void, extra: readonly string[] = [], first: readonly string[] = [], rises = !pooled()): number => {
    const falls = [...pure.fallClipIdsOf('sweep'), ...pure.fallClipIdsOf('knockout'), ...pure.fallClipIdsOf('shove'), ...extra]
    // each clip once (`extra` names the firm ones again with the one-leg rises): asked twice it would be solved twice, and `ready()` waits for both
    return askGroundClips(skeleton, new Set([...first, ...(rises ? falls : falls.filter(isFallDown))]), done, failed)
  }
  /** The ground clips on their way, by body: who waits for each (one asked again meanwhile is not solved twice). */
  const groundFlights = new WeakMap<pure.Skeleton, Map<string, { readonly done: () => void; readonly failed: () => void }[]>>()
  /** The ground clips whose solve failed, by body: not tried here, on the frame (`knockoutReadinessOf`). */
  let groundFailed = new WeakMap<pure.Skeleton, Set<string>>()
  /**
   * Asks for the `clips` not there yet, the ones a body goes down with first (`isFallDown`): how many. `failed` is told of each once it is over, solved or not. `ahead`: asked before it is
   * needed, only of a worker (never solved on the main thread).
   */
  const askGroundClips = (skeleton: pure.Skeleton, clips: Iterable<string>, done: () => void, failed: () => void, kind = pure.groundKeysKind, ahead = false): number => {
    let flights = groundFlights.get(skeleton)
    if (!flights) groundFlights.set(skeleton, (flights = new Map()))
    const pending = flights
    const missing = [...new Set(clips)].filter((clip) => !pure.ground.groundKeysReady(skeleton, clip))
    for (const clip of [...missing.filter(isFallDown), ...missing.filter((clip) => !isFallDown(clip))]) {
      const flying = pending.get(clip)
      if (flying) {
        flying.push({ done, failed })
        continue
      }
      const waiting = [{ done, failed }]
      pending.set(clip, waiting)
      // (one asked ahead and then needed is as wanted as any)
      const wanted = (): boolean => (!ahead || waiting.length > 1) && active
      ;(ahead ? options.solveAhead : options.solve)(
        isFallDown(clip) ? FALL_DOWN_KIND : kind,
        { measures: skeleton.measures, clip },
        () => ({ clip, keys: (options.animationOf(skeleton, clip) as pure.ground.GroundAnimation).keys }),
        wanted,
        (out) => {
          giveGroundKeys(skeleton, out)
          for (const waiter of waiting) waiter.done()
        },
        () => {
          pending.delete(clip)
          // (one nobody wanted any more was not tried)
          if (wanted() && !pure.ground.groundKeysReady(skeleton, clip)) groundFailed.set(skeleton, (groundFailed.get(skeleton) ?? new Set()).add(clip))
          for (const waiter of waiting) waiter.failed()
        },
      )
    }
    return missing.length
  }
  /** The frame (the mode's clock) the last solve on the main thread was made in, and the falls whose rate is known. */
  let solvedHere = -1
  const rated = new WeakMap<pure.Skeleton, Set<string>>()
  /**
   * Whether a body knocked out `way` (its frame) at `since` can go down now (`fallReadinessOf`); the clip it needs, stuck in line, is solved here (`STUCK_FOR`), and the rate of its fall read in a
   * frame after that: one of the two a frame, of one body of the whole room.
   */
  const knockoutReadinessOf = (skeleton: pure.Skeleton, way: readonly [number, number], handedness: pure.Handedness, since: number): 'handed' | 'firm' | null => {
    const clip = downOf('knockout', way)
    const free = solvedHere !== clock
    if (!pure.ground.groundKeysReady(skeleton, clip)) {
      if (!free || clock - since < STUCK_FOR || groundFailed.get(skeleton)?.has(clip)) return null
      solvedHere = clock
      pure.ground.seedGroundKeys(skeleton, clip, (options.animationOf(skeleton, clip) as pure.ground.GroundAnimation).keys)
      return null
    }
    let known = rated.get(skeleton)
    if (!known) rated.set(skeleton, (known = new Set()))
    if (!known.has(clip)) {
      if (!free) return null
      solvedHere = clock
      pure.fallRateOf(skeleton, clip)
      known.add(clip)
    }
    return fallReadinessOf(skeleton, 'knockout', undefined, handedness, way)
  }
  /** Whether the player may kick `other` in the groin (`MannequinPlayOptions.groinKick`). */
  const mayKickGroin = (other: Other): boolean => avatar !== null && pure.mayGroinKick(avatar.skeleton.measures, other.skeleton.measures, options.groinKick)
  /** The clips of that fall, once the player who may squares up to it. */
  const askGroinFall = (other: Other, npc: Npc): void => {
    if (npc.groinAsked || !mayKickGroin(other)) return
    npc.groinAsked = true
    askGroundClips(other.skeleton, pure.fallClipIdsOf('groin'), () => undefined, () => {
      npc.groinAsked = false
    })
  }
  /** The clips a body about needs for kicks: its check (its lead leg's front kick), its own kicks (a fighter's rear-leg front kick and roundhouse) and the steps it meets a kick with (its fall's: `askFall`, once the player squares up to it). */
  const prepareKicks = (other: Other, npc: Npc): void => {
    const lead = npc.casting.lead ?? 'L'
    const rear = lead === 'L' ? 'R' : 'L'
    if (npc.casting.temperament === 'untrained') return
    askKick(other.skeleton, pure.kickClipId('front', lead, lead), () => {
      if (npc.checkPose) return
      npc.checkPose = pure.kickCheckPoseOf(other.skeleton, lead, lead, pure.createPose(other.skeleton))
    })
    // the step back is the one clip a kick's defence waits for (nothing is read as a sideways step): asked as one that waits and then wanted, which puts it at the front of the queue
    npc.clips.later(`step:${-KICK_BACK_STEP}`)
    npc.clips.want(`step:${-KICK_BACK_STEP}`)
    if (npc.casting.temperament === 'fighter') for (const kind of ['front', 'round'] as const) askKick(other.skeleton, pure.kickClipId(kind, rear, lead))
  }
  /** The player's kick clips (its guard is orthodox: `playerLead`), asked as its body is made; `then` as each one's keys are there. */
  const preparePlayerKicks = (me: MannequinAvatar, then: (id: string) => void): void => {
    for (const kind of pure.ALL_KICK_KINDS)
      for (const leg of ['L', 'R'] as const) {
        const id = pure.kickClipId(kind, leg, playerLead)
        askKick(me.skeleton, id, () => then(id))
      }
  }
  /** How far the striking point of kick `id` goes from the body's feet at its contact (metres, along the floor), 1 before its clip is compiled. */
  const kickReachOf = (fight: Fight, id: string): number => {
    const foot = fight.footOf(id)
    return foot ? Math.hypot(foot.point[0]!, foot.point[2]!) : 1
  }
  /** The step the player may take with a blow (`strikeStep`), metres: none without the room's walk. */
  const strideMax = (): number => (options.slot.view?.moveBy ? Math.max(0, options.strikeStep ?? pure.STRIKE_STEP.max) : 0)
  /** How far past the end of a blow a body's place still is in reach, metres: `extra`, or with a step in the step and the trunk's own depth. */
  const reachExtra = (extra: number): number => (strideMax() > 0 ? Math.max(extra, strideMax() + TRUNK_FRONT) : extra)
  /** How far the skin of `other`'s chest is in front of its place, metres. */
  const chestDepthOf = (other: Other): number => other.skeleton.measures.sections.torso.chest.front
  /** The body the player's shove goes to: the nearest standing one its palms get to, a step in included. */
  const shoveTarget = (): Other | null => {
    const palms = avatar?.fight.fistOf(SHOVE_STRIKE)?.knuckle[2] ?? 0
    return reachBodyOf(others.filter((other) => other.npc && !isLow(other)), Math.max(SHOVE_REACH, palms + reachExtra(0)), (SHOVE_CONE * Math.PI) / 180)
  }
  /** The body of `bodies` a blow of the player goes to (`reachIndexOf`): the nearest in front, else the one in reach nearest to the way it looks. */
  const reachBodyOf = <T extends Other>(bodies: readonly T[], reach: number, angle: number, round = options.aimRound): T | null =>
    bodies[reachIndexOf(playerPlace(), bodies.map((other) => (isRising(other) ? drawnPlaceOf(other) : other.place)), reach, angle, round)] ?? null
  /** The nearest body kick `id` of the player reaches now (`reachBodyOf`, the kick's reach plus `KICK_REACH_EXTRA`), of those `counts` lets in; the pair's bodies count. */
  const kickReachedBy = (id: string, counts: (other: Other) => boolean = () => true): Other | null => {
    if (!avatar) return null
    const bodies = [...others, ...(pair?.bodies ?? [])]
    const reach = Math.max(KICK_REACH_LEAST, kickReachOf(avatar.fight, id)) + reachExtra(KICK_REACH_EXTRA)
    const ahead = (HIT_ANGLE * 180) / Math.PI
    // with the mark on a body on the floor, or none (a level look goes over it) and one lying ahead, somebody off to a side does not take the kick from it
    const isDown = (other: Other): boolean => isLow(other) && !isRising(other)
    const overDown = kickMark ? isDown(kickMark.body) : reachIndexOf(playerPlace(), bodies.filter(isDown).map((other) => drawnPlaceOf(other)), reach, HIT_ANGLE, ahead) >= 0
    return reachBodyOf(bodies.filter(counts), reach, HIT_ANGLE, overDown ? ahead : options.aimRound)
  }
  /** The body on its feet or getting up kick `id` reaches (`kickReachedBy`). */
  const standingReachedBy = (id: string): Other | null => kickReachedBy(id, (other) => !isLow(other) || isRising(other))
  /** Whether a walker of the street is in the way of kick `id`, as its contact will find it (`strikeStreet`), with nobody of the room standing there. */
  const onlyWalkerReached = (id: string): boolean =>
    !!avatar && standingReachedBy(id) === null && !!options.streetReaches?.({ player: playerPlace(), reach: kickReachOf(avatar.fight, id) + KICK_REACH_EXTRA, angle: HIT_ANGLE })
  /**
   * The body a kick of the player goes to (`kickReachedBy`): one on its feet or getting up before one lying nearer, which it would pass over (that one is kicked by `groundKickOf`); with none, the one getting up that
   * the aim is on, whose legs are in reach though its hips are not. A walker of the street is taken before a body on the floor the aim is not on (null: `strikeStreet` finds it).
   */
  const kickTargetFor = (id: string): Other | null =>
    standingReachedBy(id) ?? (kickMark && isRising(kickMark.body) && isLow(kickMark.body) ? kickMark.body : !kickMark?.direct && onlyWalkerReached(id) ? null : kickReachedBy(id))
  /** Where a kick at `target` goes on the body `on` (posed `posed`, standing at `frame`), on its side `side`: world, into `out`. */
  const kickPointOn = (skeleton: pure.Skeleton, posed: pure.PosedSkeleton, frame: Frame, target: pure.KickTarget, side: number, out: Float64Array): void => {
    pure.kickTargetPointOf(shellOf(skeleton), posed, target, side, KICK_AIM)
    toWorld(frame, KICK_AIM, out)
  }
  /** Whether a leg of the player is too hurt to hold it for a kick, which the status then says. */
  const kickRefused = (): boolean => {
    if (!playerWounds || playerWounds.canKick) return false
    tell(locale === 'en' ? 'Leg badly hurt: it does not hold you for a kick' : 'Perna muito ferida: não aguenta um chute')
    return true
  }
  /** The player's kick: the clip of `kind` with its rear leg or its lead leg; a second K soon after a front kick, before its contact, turns it into the side kick. */
  const kick = (asked: pure.KickKind, lead = false): boolean => {
    const me = avatar
    if (!active || !me || playerVitals.state.knockedOut || kickRefused()) return false
    if (clinched.press('knee')) return true
    // nobody on the floor is swept: the key is the kick at who lies there
    const leg = pure.kickLegOf(lead ? 'lead' : 'rear', playerLead)
    if (asked === 'sweep') kickMark = markNow()?.mark ?? null
    const down = asked === 'sweep' && lyingInReach(leg)
    const kind = down ? 'front' : asked
    const playing = me.fight.state === 'strike' && me.fight.strike ? pure.kickOfClip(me.fight.strike) : null
    if (kind === 'front' && playing?.kind === 'front' && clock - lastKickKey < KICK_DOUBLE) {
      const side = pure.kickClipId('side', playing.side, playerLead)
      if (pure.kickKeysReady(me.skeleton, side) && me.fight.morph(side)) {
        lastKickKey = -10
        const timeline = me.fight.timeline
        if (timeline) struck(side, timeline.times.contact - timeline.times.start - timeline.time)
        // the kick it was has begun already: this one is in flight as it is pressed
        if (pressedKick?.id === side && playerKickStarted === me.fight.started) kickBegins(side)
        return true
      }
    }
    lastKickKey = kind === 'front' ? clock : -10
    const id = kickClipOf(me, kind, leg, down)
    if (id === null) return false
    if (me.strike(id) !== null) return true
    pressedGroundKick = null
    pressedRisingKick = null
    return false
  }
  /** The clip of the kick of `kind` with `leg` as it is thrown now, at whoever it goes to; null before it is there. */
  const kickClipOf = (me: MannequinAvatar, kind: pure.KickKind, leg: pure.Side, down = false): string | null => {
    kickMark = markNow()?.mark ?? null
    // near a body on the floor the kick goes down at it: the stomp or the low kick, at the region under the aim
    const thrown = kind === 'sweep' ? null : groundKickOf(down || onlyLyingAimed(pure.kickClipId(kind, leg, playerLead)), leg)
    if (thrown) {
      pressedGroundKick = thrown
      return thrown.id
    }
    const own = pure.kickClipId(kind, leg, playerLead)
    // on its feet from now on: the leg and the step are chosen from where it is drawn
    const nearly = kickTargetFor(own)
    if (nearly && isNearlyUp(nearly) && pure.kickKeysReady(me.skeleton, own)) standUp(nearly)
    // the leg that sweeps is the one on the side of the leg under the aim
    const beside = kind === 'sweep' ? pure.kickClipId(kind, sweepingLeg(own) ?? leg, playerLead) : own
    const id = pure.kickKeysReady(me.skeleton, beside) ? beside : own
    if (!pure.kickKeysReady(me.skeleton, id)) return null
    // a body still low as it gets up: the kick asked for (the whole body goes with it, so it gets down there), or while it is flat the one down at the floor when its foot gets there and the other's does not
    const at = kickTargetFor(id)
    if (at && isRising(at) && isLow(at)) {
      const down = kind === 'sweep' || !stompedOf(at) ? [] : (['low', 'stomp'] as const).map((low) => pure.kickClipId(low, leg, playerLead)).filter((low) => pure.kickKeysReady(me.skeleton, low))
      const rising = risingKickAt(me, at, [id, ...down])
      // (no clip of its foot yet: thrown by its own, which is made as it is, and `kickStruck` aims it)
      pressedRisingKick = rising
      return rising?.id ?? id
    }
    return id
  }
  /**
   * The kick with `leg` at the body on the floor the player is at, or null: at the region marked, as the punches, and with none marked at the head or the ribs near the look (`groundKickChoiceOf`). Looking level or up
   * it is the ordinary kick, but `down`: there the kick is this one whatever the look (`onlyLyingAimed`, the sweep's key).
   */
  const groundKickOf = (down: boolean, leg: 'L' | 'R'): GroundKickThrow | null => {
    const pitch = options.host()?.player().pitch ?? 0
    if (!avatar || (pitch >= 0 && !down)) return null
    // a region aimed at is gone to with the whole step a blow has; the one only looked down at, with less
    const step = kickMark ? strideMax() : Math.min(GROUND_STEP, strideMax())
    const player = playerPlace()
    let found: Omit<GroundKickThrow, 'id'> | null = null
    const on = kickMark && stompedOf(kickMark.body)
    if (kickMark && on) {
      groundRegionTopOf(on, kickMark.region, GROUND_POINT)
      const distance = Math.hypot(GROUND_POINT[0]! - player.x, GROUND_POINT[2]! - player.z)
      const kind = pure.groundKickKindOf(distance) ?? (distance <= pure.GROUND_KICK.reach + step ? 'low' : null)
      if (kind) found = { other: kickMark.body, region: kickMark.region, kind }
    }
    // the region marked is past the foot: the head or the ribs of that body. With none marked, of any body on the floor; a mark on somebody standing is not passed over for one lying nearer
    if (!found && (on || (!kickMark?.direct && (down || !kickMark)))) {
      const bodies = kickMark && on ? [kickMark.body] : others
      const choice = groundKickChoiceOf({ ...player, eye: playerEyeY, pitch: down ? Math.min(DOWNWARD, pitch) : pitch, step: down || on ? step : 0 }, bodies.map(stompedOf))
      if (choice) found = { other: bodies[choice.index]!, region: choice.region === 'head' ? 'head' : 'chest', kind: choice.kind }
    }
    const id = found && pure.kickClipId(found.kind, leg, playerLead)
    if (!found || !id || !pure.kickKeysReady(avatar.skeleton, id)) return null
    const stand = kickStandOf({ id, ...found })
    return { id, ...found, ...stand }
  }
  /**
   * The place round the body lying from where kick `thrown` has the leg it stands on out of it (`groundStandOf`): null with that leg out of it already at the end of the straight step, or in it all the way round. The
   * player may stand among its legs, or against its hips, and that leg is planted there until the kick is over.
   */
  const kickStandOf = (thrown: GroundKickThrow): Pick<GroundKickThrow, 'stand' | 'near'> | null => {
    const { id, other } = thrown
    const me = avatar
    // (the first kick of its kind is compiled here, not as it is thrown: its pose is asked now)
    me?.fight.phasesOf(id)
    const contactPose = me?.fight.contactPoseOf(id)
    const kick = pure.kickOfClip(id)
    if (!me || !contactPose || !kick || other.npc?.down?.phase !== 'lie') return null
    const inBody = (at: FacedBody, [x, z]: readonly [number, number], spare = 0): boolean =>
      kickAims.stoodIn({ kind: kick.kind, leg: kick.side, skeleton: me.skeleton, contactPose, body: other, stands: { x, y: me.root.position.y, z, yaw: Math.atan2(at.x - x, at.z - z) } }, spare) > STOOD_IN
    const round = roundOf(other)
    const [x, z] = round.from
    const straight = groundFacedOf(thrown)
    if (!straight?.room) return null
    const far = Math.hypot(straight.x - x, straight.z - z) || 1
    const lacks = pure.strikeRoomStepOf(far, straight.room)
    const go = Math.max(-strideMax(), Math.min(stepRoomTo(GROUND_POINT), lacks)) / far
    const end = [x + (straight.x - x) * go, z + (straight.z - z) * go] as const
    // (no farther short than the straight step leaves it, and with room for the leg)
    const short = Math.max(0, lacks - go * far)
    // (the region is where it is from every place: looked for once, and the leg only where the foot gets to it)
    const reaches = (spot: readonly [number, number], spare: number): boolean => {
      const left = pure.strikeRoomStepOf(Math.hypot(straight.x - spot[0], straight.z - spot[1]), straight.room!)
      return left <= short && left > -KICK_STEP_FROM && !inBody(straight, spot, spare)
    }
    const free = (spot: readonly [number, number], before: readonly [number, number]): boolean => !blockedBy(spot[0], spot[1], PLAYER_RADIUS, round.from) && roomLets(before, spot)
    const wayTo = (spot: readonly [number, number]): number => Math.hypot(spot[0] - x, spot[1] - z)
    for (const spare of STOOD_SPARE[thrown.kind]) {
      if (!inBody(straight, end, spare)) return null
      let stand: readonly [number, number] | null = null
      for (let wider = 0; wider < strideMax(); wider += STAND_WIDER) {
        // (no farther than the one found: it would not be taken)
        const spot = groundStandOf({ ...round, max: stand ? wayTo(stand) : strideMax(), wider, reaches: (at) => reaches(at, spare), free })
        if (spot && (!stand || wayTo(spot) < wayTo(stand))) stand = spot
      }
      if (stand) return { stand, near: Math.hypot(x - round.middle[0], z - round.middle[1]) }
    }
    return null
  }
  /**
   * The leg a sweep goes with at the body in reach of `id`: the one across from the leg of it under the aim, as the two stand; the rear one, at the leg across from it, when the lead one does not get there
   * (`LEAD_SWEEP_REACH`). Null with nobody there.
   */
  const sweepingLeg = (id: string): 'L' | 'R' | null => {
    const other = kickTargetFor(id)
    const host = options.host()
    if (!avatar || !other || !host) return null
    const { look, front } = aimAt(avatar, host, other)
    const swept = kickAims.legUnder(other, AIM_WORLD, look) === 'L' ? 1 : -1
    const across = facingSideOf(front, 'R', other.place.yaw) === swept ? 'R' : 'L'
    const near = distanceOf(other) <= LEAD_SWEEP_REACH * avatar.skeleton.measures.stature
    // nowhere to step back to: the lead leg, whose sweep leaves the trunk behind
    const rear = pure.kickClipId('sweep', pure.kickLegOf('rear', playerLead), playerLead)
    if (strideMax() > 0 && !roomBehind(rear, other)) return playerLead
    return across !== playerLead || near ? across : across === 'L' ? 'R' : 'L'
  }
  /** Whether the player can step back as far as kick `id` at `other` asks: tried by the room's own walk (its walls, the other bodies) and taken back. */
  const roomBehind = (id: string, other: Other): boolean => {
    const room = kickRoomAt(id, other)
    const back = room ? -pure.strikeRoomStepOf(distanceOf(other), room) : 0
    // (a step this short is not taken: somebody right behind the player does not change the leg)
    if (back < KICK_STEP_FROM) return true
    const from = playerPlace()
    const away = distanceOf(other) || 1
    options.slot.view?.moveBy?.(((from.x - other.place.x) / away) * back, ((from.z - other.place.z) / away) * back)
    const to = playerPlace()
    options.slot.view?.moveBy?.(from.x - to.x, from.z - to.z)
    return Math.hypot(to.x - from.x, to.z - from.z) > back * ROOM_ENOUGH
  }
  /**
   * Whether the sweep's key is for a body on the floor (or on its way there): the one aimed at, whoever stands farther on (the sweep went for that one, through who lay between), else the one the sweep would go
   * at. `leg`: the one that kicks.
   */
  const lyingInReach = (leg: 'L' | 'R'): boolean => {
    if (kickMark?.direct && stompedOf(kickMark.body) && groundKickOf(true, leg)) return true
    const sweep = pure.kickClipId('sweep', pure.kickLegOf('rear', playerLead), playerLead)
    if (onlyLyingAimed(sweep) && groundKickOf(true, leg)) return true
    if (onlyWalkerReached(sweep)) return false
    const other = kickReachedBy(sweep)
    return other !== null && !isRising(other) && downedOf(other) !== null
  }
  /** Whether kick `id` is for who lies on the floor wherever the player looks (owner, 2026-12-27: any attack key hits who is down): the aim is on that one, or on nobody, and nobody on its feet or getting up is in the kick's reach. */
  const onlyLyingAimed = (id: string): boolean => {
    if (kickMark && (isRising(kickMark.body) || !stompedOf(kickMark.body))) return false
    return kickMark?.direct === true || (standingReachedBy(id) === null && !onlyWalkerReached(id))
  }
  /** The seconds kick `id` waits for the body to step in to who it goes at (`kickStepSecondsOf`), or back from who is too near, read from the two bodies' places: 0 with nobody in reach or with its room. */
  const kickWaitOf = (id: string): number => {
    if (!pure.isKickClip(id) || strideMax() <= 0) return 0
    const ground = [pressedGroundKick, groundKick].find((thrown) => thrown?.id === id)
    const other = ground ? null : kickTargetFor(id)
    // (one still low as it gets up has no room of its own to be kicked from: the foot's way ahead alone)
    if (other && isRising(other)) return kickStepSecondsOf(Math.min(strideMax(), kickShortOf(id, other)))
    const at = ground ? groundFacedOf(ground) : other && facedOf(id, other)
    if (!at?.room) return 0
    const { x, z } = playerPlace()
    const most = ground ? groundStepInOf(ground) : undefined
    if (at.stand) return kickStepSecondsOf(Math.hypot(at.stand[0] - x, at.stand[1] - z), most)
    return kickStepSecondsOf(Math.min(strideMax(), Math.abs(pure.strikeRoomStepOf(Math.hypot(at.x - x, at.z - z), at.room))), most)
  }
  /** The seconds the step in of a kick at a body lying has for its foot to be there before that body gets up: kept behind another blow, it had 0.2 s and the body got up the frame before. */
  const groundStepInOf = ({ id, other }: GroundKickThrow): number | undefined => {
    const down = other.npc?.down
    const impact = avatar?.fight.phasesOf(id)?.impact
    return down?.phase === 'lie' && impact !== undefined ? lyingLeftOf(down) - impact - STEP_IN_SPARE : undefined
  }
  /** `other` as the player's kick `id` faces it, with the room it needs. */
  const facedOf = (id: string, other: Other): FacedBody => ({ x: other.place.x, z: other.place.z, depth: chestDepthOf(other), room: kickRoomAt(id, other) })
  /** The part of the body on the floor the player's kick goes for, and how near and how far it is kicked from: about where the clip's foot goes. */
  const groundFacedOf = ({ id, other, region, kind, stand }: GroundKickThrow): FacedBody | null => {
    const lying = downedOf(other)
    if (!lying || !avatar) return null
    groundRegionTopOf(lying, region, GROUND_POINT)
    const reach = kickReachOf(avatar.fight, id) + (kind === 'low' ? pure.GROUND_KICK.lowSide[groundKickPartOf(region)].back : 0)
    return { x: GROUND_POINT[0]!, z: GROUND_POINT[2]!, depth: 0, room: { least: reach + (kind === 'stomp' ? GROUND_ROOM / 2 : 0), most: reach + GROUND_ROOM }, stand }
  }
  const GROUND_POINT = new Float64Array(3)
  /** Where the player may stand to kick `other` with `id`, from its place: near enough for the leg, far enough for the trunk that goes ahead with it. Null before the clip is there. */
  const kickRoomAt = (id: string, other: Other): pure.StrikeRoom | null => {
    const thrown = pure.kickOfClip(id)
    const contactPose = avatar?.fight.contactPoseOf(id)
    if (!avatar || !thrown || !contactPose) return null
    const { kind, side } = thrown
    const { stature } = avatar.skeleton.measures
    if (kind === 'sweep' && side === playerLead && distanceOf(other) <= LEAD_SWEEP_REACH * stature) return { least: LEAD_SWEEP_FROM * stature, most: LEAD_SWEEP_FROM * stature }
    const least = pure.kickRoomOf(avatar.skeleton, kind, contactPose) + chestDepthOf(other)
    const most = Math.max(KICK_REACH_LEAST, kickReachOf(avatar.fight, id)) + KICK_LEAN
    // nearer than this the weight is a hand's breadth past the standing foot
    const region = [pressedKick, playerKick].find((entry) => entry?.id === id)?.lock?.region
    const from = Math.max(least, region ? (KICK_FROM_LEAST[kind]?.(region) ?? 0) * stature : 0)
    return { least: from, most: Math.max(from, most) }
  }
  /** How far short of the chest of `other`, on its feet, the foot of kick `id` lands from where the player is now, metres: the kick goes as its clip. No end to it with the body out of its front. */
  const kickShortOf = (id: string, other: Other): number => {
    if (!avatar) return Infinity
    const from = playerPlace()
    // (one getting up is drawn a step or more from the place it stood in)
    const at = other.npc?.down ? drawnPlaceOf(other) : other.place
    if (Math.abs(yawDelta(avatar.root.rotation.y, bearingTo(from, at))) > HIT_ANGLE) return Infinity
    const kind = pure.kickOfClip(id)?.kind
    return avatar.limbShortOf(id, at, chestDepthOf(other), kind === 'round' || kind === 'sweep')
  }
  /** The way the player's body faces a blow at `other`: its own, or turned to it when it is to a side. */
  const frontOn = (me: MannequinAvatar, other: Other): number => {
    const to = bearingTo(playerPlace(), other.place)
    return Math.abs(yawDelta(me.root.rotation.y, to)) > HIT_ANGLE ? to : me.root.rotation.y
  }
  const forgetPressedKick = (): void => {
    pressedKick = null
    pressedGroundKick = null
    pressedRisingKick = null
  }
  /** A strike `id` begins: the kick pressed last is the one in flight from here on, at the region of a body getting up that is bare, and near the foot, by its contact. */
  const kickBegins = (id: string): void => {
    if (!pure.isKickClip(id)) return
    if (pressedKick?.id === id) {
      playerKick = pressedKick
      playerKickStarted = avatar?.fight.started ?? -1
    }
    groundKick = pressedGroundKick?.id === id ? pressedGroundKick : null
    risingKick = pressedRisingKick?.id === id ? pressedRisingKick : null
    const timeline = avatar?.fight.timeline
    if (risingKick && !isLow(risingKick.other)) risingKick = { ...risingKick, up: true }
    else if (risingKick && avatar && timeline) {
      const { other } = risingKick
      const ahead = timeline.times.contact - timeline.times.start - timeline.time
      const down = other.npc?.down
      if (down?.phase === 'rise' && isNearlyUp({ ...other, posed: risenAt(other.skeleton, down, ahead, struckOf(other)) })) risingKick = { ...risingKick, up: true }
      else risingKick = risingKickAt(avatar, other, [id], ahead) ?? risingKick
    }
    // (one kept behind this one, pressed before it began, is still to come: forgotten, it went as no kick at the body and the legs went through it)
    if (!avatar?.fight.waiting) forgetPressedKick()
  }
  /** The kick of the player (one of `ids`, the one asked for first) at `other`, still low as it gets up, and the region it goes at (`createRisingAim`), as it is `ahead` seconds from now; null while the clip of none of them is there. */
  const risingKickAt = (me: MannequinAvatar, other: Other, ids: readonly string[], ahead = 0): PlayerRisingKick | null => {
    markNow()
    const { x, z } = playerPlace()
    const feet = ids.flatMap((id) => {
      const foot = me.fight.footOf(id)
      return foot ? [{ id, point: foot.point }] : []
    })
    if (feet.length === 0) return null
    const reach = kickReachOf(me.fight, feet[0]!.id) + strideMax()
    const down = other.npc?.down
    const leg = down && (down.phase === 'rise' || down.again) && ahead > 0 ? { met: { ...other, posed: risenAt(other.skeleton, down, ahead, struckOf(other)) }, metIn: (seconds: number) => ({ ...other, posed: risenAt(other.skeleton, down, ahead + seconds, struckOf(other), 1) }), reachTo: (id: string, at: ArrayLike<number>) => me.kickReachTo(id, at, stepRoomTo(at)) } : undefined
    const plan = risingAim.kickOf(other, { eye: AIM_EYE, look: AIM_LOOK, from: [x, KICK_FROM, z], reach }, feet, strideMax(), pure.kickOfClip(ids[0]!)?.kind === 'sweep', leg)
    // one stepped in for goes where its region is at the contact, the step's wait before its clip counted, as one at a body going back down: chasing it as it rises takes the step elsewhere
    return { ...plan, other, ...(ahead > 0 && (plan.wait > 0 || (down?.again && down.phase !== 'rise')) ? { meets: clock + ahead + plan.wait } : {}) }
  }
  /** The skin of `region` of a body getting up, toward the player at `height`, `off` metres out of it: world, into `out`. */
  const risingPointOf = (other: Other, region: pure.AimRegion, height: number, off: number, out: Float64Array): void => {
    const { x, z } = playerPlace()
    RISING_FROM[0] = x
    RISING_FROM[1] = height
    RISING_FROM[2] = z
    const down = other.npc?.down
    const meets = risingKick?.other === other ? risingKick.meets : undefined
    risingAim.pointOf(other, region, RISING_FROM, off, out, down && meets !== undefined && meets > clock ? risenAt(other.skeleton, down, meets - clock, struckOf(other)) : other.posed)
  }
  const RISING_FROM = new Float64Array(3)
  /**
   * The player's kick `id` was thrown, `toContact` seconds from its contact: it goes for the trunk (the ribs with the roundhouse, the thigh looking down, the loaded foot with the sweep) of the body in
   * reach, which meets it if it sees it in time (`pure.kickDefenceOf`: the shin raised, a step back, the foot lifted; the forearm when the clip it needs is not there yet) or takes it.
   */
  const kickStruck = (id: string, clipContact: number): number => {
    // (asked once the kick is known: how far the body steps back depends on the region it goes at)
    const contactNow = (): number => clipContact + kickWaitOf(id)
    // (the last one pressed is the one kept: whatever kick waited before it does not come any more)
    pressedKick = null
    if (pressedGroundKick?.id === id) {
      pressedRisingKick = null
      groundKickCount.thrown++
      return contactNow()
    }
    pressedGroundKick = null
    const me = avatar
    const thrown = pure.kickOfClip(id)
    if (!me || !thrown) return contactNow()
    const pitch = ((options.host()?.player().pitch ?? 0) * 180) / Math.PI
    const other = kickTargetFor(id)
    if (other && isNearlyUp(other)) standUp(other)
    else if (other && isRising(other)) {
      if (pressedRisingKick?.id !== id) pressedRisingKick = risingKickAt(me, other, [id])
      kickCount.thrown++
      return contactNow()
    }
    pressedRisingKick = null
    const lock = other && lockKick(id, thrown, other)
    // the thigh when the player looks at the body under its hips (`kickLooksLow`)
    const hip = other ? other.skeleton.reference[other.skeleton.index.get('hipL')! * 3 + 1]! : 0
    // the groin is kept as the thigh is: the shin raised across it, or a step back
    const target = lock?.groin ? 'thigh' : lock ? kickTargetOn(thrown.kind, lock.region) : pure.kickTargetOf(thrown.kind, other !== null && pure.kickLooksLow(playerEyeY, pitch, distanceOf(other), hip))
    const side = !other ? 0 : target === 'foot' ? (pure.sweptFootOf(other.skeleton, other.posed, other.npc?.casting.lead ?? 'L') === 'L' ? 1 : -1) : facingSideOf(frontOn(me, other), thrown.side, other.place.yaw)
    const morphed = playerKick !== null && playerKick.other === other && playerKick.id !== id && me.fight.strike === id && me.fight.started === playerKickStarted
    if (!morphed) kickCount.thrown++
    const n = morphed ? playerKick!.n : ++playerStrikes
    pressedKick = { id, kind: thrown.kind, leg: thrown.side, target, n, other, side, lock }
    const toContact = contactNow()
    const npc = other?.npc
    if (!other || !npc) return toContact
    const seen = sees(other.place.yaw + npc.head.yaw * DEG, bearingTo(other.place, playerPlace()))
    if (seen) npc.engagedUntil = clock + ENGAGED_FOR
    const armed = npc.armed > 0.85
    const reaction = pure.interaction.duelReactionOf(skillOf(npc.casting.temperament)) + (armed ? 0 : UNARMED_EXTRA)
    const busy = npc.vitals.state.knockedOut || clock < npc.caughtUntil || npc.attack !== null || npc.kick !== null || npc.down !== null || npc.kicked !== null
    // it reads the kick and answers it by what it is (`pure.kickDefenceOf`); chance is only its failing (its skill's error and reaction time, `pure.DEFENCE_READING`)
    // an untrained body (hands down, no guard to raise: `defenceOf` takes every punch too) takes every kick the same: `DEFENCE_READING.untrained` is the reading of the defensive one (its skill), not a licence for the untrained to read kicks it does not read punches
    let defence: pure.KickDefence = !seen || busy || npc.casting.temperament === 'untrained' ? 'take' : pure.kickDefenceOf(thrown.kind, target, roll(), { ...pure.defenceReadingOf(skillOf(npc.casting.temperament)), reaction }, toContact)
    // a defence it cannot make now (its step's clip, its check's pose not there yet) is the forearm when the kick goes for the trunk, else nothing
    if (defence === 'check' || defence === 'lift') {
      if (!npc.checkPose) defence = target === 'trunk' || target === 'ribs' ? 'forearm' : 'take'
    } else if (defence === 'back') {
      if (npc.turn || npc.back || npc.advance || !startRun(other, npc, `step:${-KICK_BACK_STEP}`, 'advance')) defence = target === 'trunk' || target === 'ribs' ? 'forearm' : 'take'
    }
    npc.kickMet = { n, defence, at: clock + reaction, until: clock + toContact + LOW_HOLD }
    npc.outcome = null
    if (defence === 'forearm') {
      npc.lowAt = clock + reaction
      npc.lowUntil = clock + toContact + LOW_HOLD
      npc.lowFor = -1
    }
    if (defence !== 'take') npc.armedUntil = clock + 3
    return toContact
  }
  /** What the player's kick landed on: the region it went to, which may not be the one it was thrown at (`KickLock.region`). */
  const landedAt = (thrown: PlayerKick): pure.KickTarget => (thrown.lock ? kickTargetOn(thrown.kind, thrown.lock.region) : thrown.target)
  /** What a kick at `region` is read and answered as, and the side of the body it is on (+1 its left, 0 the middle). */
  const kickTargetOn = (kind: pure.KickKind, region: pure.AimRegion): pure.KickTarget => pure.kickTargetOfPlace(pure.kickPlaceOnRegion(kind, region))
  const kickSideOf = (region: pure.AimRegion): number => (region.endsWith('L') ? 1 : region.endsWith('R') ? -1 : 0)
  /** The line of the view's aim at `other` (its start in `AIM_WORLD`), brought to it when the body has to turn there, and the way the body faces once turned: for a blow of the whole body (a kick, the shove). */
  const aimAt = (me: MannequinAvatar, host: NonNullable<ReturnType<typeof options.host>>, other: Other): { readonly look: Float64Array; readonly front: number } => {
    const { yaw, pitch, cameraMode } = host.player()
    const { x, y, z } = (host.camera as THREE_NS.Camera).position
    const ahead = yaw + Math.PI
    const beside = yawDelta(ahead, bearingTo(playerPlace(), other.place))
    const turn = standingTurnOf(beside)
    const look = new Float64Array(3)
    AIM_WORLD.set([x, y, z])
    aimLookOf(AIM_WORLD, [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], cameraMode === 'third' ? (host.aimTarget?.() ?? null) : null, look)
    // to a side: the body turns there, the line of the aim with it, at the height it has
    if (turn !== 0) turnAim(AIM_WORLD, look, me.root.position, beside)
    return { look, front: ahead + turn }
  }
  const bodyAt = ({ skeleton, posed, place }: Other): pure.AimBody => ({ skeleton, posed, frame: { x: place.x, y: 0, z: place.z, yaw: place.yaw } })
  /** The region the aim gives the kick `id` on `other` as it is pressed (`KickAim.lock`), along the line of the view's crosshair as a punch (`lockPunch`); null before its clip is there. */
  const lockKick = (id: string, thrown: NonNullable<ReturnType<typeof pure.kickOfClip>>, other: Other): KickLock<Other> | null => {
    const me = avatar
    const host = options.host()
    const contactPose = me?.fight.contactPoseOf(id)
    if (!me || !host || !contactPose || other === running?.other) return null
    const { look, front } = aimAt(me, host, other)
    const { position } = me.root
    const from = playerKick?.lock && me.fight.strike === id && playerKick.id !== id && me.fight.started === playerKickStarted && playerKick.other === other ? playerKick.lock : null
    const groin = mayKickGroin(other) && pure.aimsAtGroin(thrown.kind, bodyAt(other), AIM_WORLD, look, [position.x, position.z])
    return kickAims.lock({ kind: thrown.kind, leg: thrown.side, skeleton: me.skeleton, contactPose, body: other, eye: AIM_WORLD, look, stands: { x: position.x, y: position.y, z: position.z, yaw: front }, from, groin, answering: (dt, into) => answersKick(other, dt, into) })
  }
  /** The joints of `other` as its reaction to a kick will have them once it is posed this frame, into `into`: the way it still gives over the pose it was drawn in. False while it gives no more. */
  const answersKick = ({ skeleton, shown, npc }: Other, dt: number, into: pure.PosedSkeleton): boolean => {
    if (!npc?.kicked) return false
    const { place, leg, trunk, t } = npc.kicked
    if (leg || trunk) {
      npc.scratch.set(shown)
      if (leg) npc.legLayer.lay(npc.scratch, leg, t + dt, t)
      else if (trunk) npc.trunkLayer.lay(npc.scratch, trunk, t + dt, 0, t)
      pure.poseSkeleton(skeleton, npc.scratch, into)
      return true
    }
    const seconds = pure.KICK_REACTION_SECONDS[pure.kickTargetOfPlace(place)]
    const more = kickReactionWeightOf(t + dt, seconds) - kickReactionWeightOf(t, seconds)
    if (more <= 0) return false
    npc.scratch.set(shown)
    npc.kickLayer.lay(npc.scratch, place, more)
    pure.poseSkeleton(skeleton, npc.scratch, into)
    return true
  }
  /** The kick at a body on the floor, taken with the whole body as the others (`lockKick`) to the skin of the part it goes for. */
  const lockGroundKick = (thrown: GroundKickThrow): KickLock<Other> | null => {
    const { id, other, region, kind, stand } = thrown
    const faced = stand && groundFacedOf(thrown)
    return lockLowKick(id, other, region, (point, from) => {
      const lying = downedOf(other)
      const at = playerPlace()
      if (lying) groundKickWayOf(kind, region, lying, at.x, at.z, point, from)
    }, faced ? Math.atan2(faced.x - stand[0], faced.z - stand[1]) : undefined)
  }
  /** The kick at a body still low as it gets up, the same: come at from the player, level, or down on it by the stomp. */
  const lockRisingKick = ({ id, other, region }: PlayerRisingKick): KickLock<Other> | null =>
    lockLowKick(id, other, region, (point, from) => {
      if (!other.npc?.down) return
      risingPointOf(other, region, KICK_FROM, 0, point)
      const at = playerPlace()
      const stomps = pure.kickOfClip(id)?.kind === 'stomp'
      const flat = stomps ? Infinity : Math.hypot(at.x - point[0]!, at.z - point[2]!) || 1
      from[0] = (at.x - point[0]!) / flat
      from[1] = stomps ? 1 : 0
      from[2] = (at.z - point[2]!) / flat
    }, undefined, true)
  const lockLowKick = (id: string, other: Other, region: pure.AimRegion, read: (point: Float64Array, from: Float64Array) => void, facing = avatar?.root.rotation.y ?? 0, rising = false): KickLock<Other> | null => {
    const me = avatar
    const contactPose = me?.fight.contactPoseOf(id)
    const thrown = pure.kickOfClip(id)
    if (!me || !contactPose || !thrown) return null
    const { x, y, z } = me.root.position
    return kickAims.lock({ kind: thrown.kind, leg: thrown.side, skeleton: me.skeleton, contactPose, body: other, eye: AIM_WORLD, look: [0, -1, 0], stands: { x, y, z, yaw: facing }, from: null, lying: { region, read, rising } })
  }
  /** The aim of the player's kick `id` as it begins: the whole body taken to the region (`KickLock.lay`), and its contact answered once the leg is there. */
  const kickAimOf = (id: string): StrikeAim | null => {
    const ground = groundKick?.id === id ? lockGroundKick(groundKick) : risingKick && !risingKick.up ? lockRisingKick(risingKick) : null
    if (ground) groundLock = { started: avatar?.fight.started ?? -1, lock: ground }
    const lock = ground ?? (playerKick?.id === id ? playerKick.lock : null)
    laidKick = lock ? id : null
    if (!lock) return null
    const lay: StrikeAim['lay'] = (...args) => {
      const short = lock.lay(...args)
      if (landingKick === id) {
        landingKick = null
        kickLanded(id)
      }
      return short
    }
    // the blow over, the one it felled may still be coming down, on the legs that felled it: they give it room until it lies clear of them, or the player walks
    let giving = true
    let clearFor = 0
    let stood: { readonly x: number; readonly z: number } | null = null
    let aside: WayAside | null = null
    const clear: StrikeAim['clear'] = (pose, stand, stands, over) => {
      const falling = lock.body.npc?.down
      if (!ground && falling) {
        aside ??= wayAsideOf(lock.body, falling)
        felling = lock
      }
      if (over === null) return lock.clear(pose, stand, stands)
      if (stood && Math.hypot(stands.x - stood.x - roomGiven.x, stands.z - stood.z - roomGiven.z) > WALKED) giving = false
      stood = { x: stands.x, z: stands.z }
      roomGiven.x = roomGiven.z = 0
      // (walked off, its legs are not there any more: the body lying is not turned aside by where they were, it slid 18 cm over the floor)
      if (!giving && felling === lock) felling = null
      const down = giving ? lock.body.npc?.down : null
      const phase = down?.phase
      if (!down || (phase !== 'fall' && phase !== 'lie')) return false
      const before = [pose[0]!, pose[2]!] as const
      const cleared = lock.clear(pose, stand, stands, over, phase === 'lie' ? aside : null)
      fallenOn = { aside }
      // the legs that step off it go over it, not through it (still coming down, it is the body that goes aside of them: `fallAside`)
      if (phase === 'lie') felled = lock.fallen
      // (the legs still go back to their stance for a while: clear of it now they may come down on it yet)
      const still = phase === 'lie' && pose[0] === before[0] && pose[2] === before[1] && roomGivenLeft() < 1e-3
      clearFor = still ? clearFor + over : 0
      if (clearFor > CLEAR_FOR) giving = false
      return cleared
    }
    return Object.assign(() => false, { lay, clear, wait: lock.wait, stepIn: ground && groundKick?.id === id ? groundStepInOf(groundKick) : undefined, ...((ground || lock.kind === 'side') && { free: lock.free }) })
  }
  /** The player's kick at its contact, as the leg gets there: at once for one the body is not taken to a region by. */
  const kickHit = (id: string): void => {
    // (down on the floor before it got there, no leg is laid and it reaches nobody: kept, the next blow would answer it)
    if (laidKick === id) landingKick = playerFloored() ? null : id
    else kickLanded(id)
  }
  /** The player's kick at its contact: met (blocked or dodged, the body answers as after a punch: a fighter counters), stopped short, or taken (`within` metres of the skin). */
  const kickLanded = (id: string, within = KICK_CONTACT): void => {
    if (groundKick?.id === id) {
      groundKickHit(groundKick)
      groundKick = null
      return
    }
    if (risingKick?.id === id) {
      risingKickHit(risingKick)
      risingKick = null
      return
    }
    const me = avatar
    const thrown = playerKick
    if (!me || !thrown || thrown.id !== id) return
    const other = thrown.other
    // a walker of the street nearer than the body about takes the kick (or the only one in reach)
    if (strikeStreet(id, kickReachOf(me.fight, id) + KICK_REACH_EXTRA, HIT_ANGLE, kickBlowOf(thrown.kind, thrown.target), other ? distanceOf(other) : Infinity, () => kickCount.landed++)) return
    if (!other || other === running?.other) return
    const npc = other.npc
    const met = npc?.kickMet?.n === thrown.n ? npc.kickMet.defence : 'take'
    if (npc && (met === 'forearm' || met === 'check')) {
      kickCount.blocked++
      blocked++
      reactToBlow(other, id, 'body', true, thrown.leg)
      npcTakes(other, zoneOfKick(thrown.target), id, true)
      answeredBlow(npc, 'block')
      return
    }
    if (npc && (met === 'back' || met === 'lift')) {
      kickCount.dodged++
      dodged++
      answeredBlow(npc, 'dodge')
      return
    }
    // the foot stopped short of the skin (past the leg's reach): the kick does not arrive
    if (thrown.lock ? thrown.lock.gap > within : kickShortOf(id, other) > KICK_TOLERANCE) {
      kickCount.missed++
      return
    }
    hits++
    lastHit = nameOf(other.body)
    // the kick's damage first: a knockout lays the body down (its fall), else the kick's own reaction (a sweep may still trip or fell it)
    npcTakes(other, zoneOfKick(landedAt(thrown)), id, false, thrown.leg, thrown.lock?.region)
    if (npc && (npc.down || npc.knockedWay)) {
      kickCount.landed++
      landed++
      return
    }
    kickTaken(other, thrown)
  }
  /** The player's kick at a body on the floor at its contact (`groundKickResultOf`): stopped short, or taken: the damage, the reaction and the push; a knockout lays the body out (it wakes when it gets up). */
  const groundKickHit = (kick: GroundKickThrow): void => {
    const me = avatar
    const npc = kick.other.npc
    const short = me?.aimed?.id === kick.id ? me.aimed.shortBy : 0
    const player = playerPlace()
    const region = groundReactionOf(kick.region)
    const result = !me || !npc ? null : groundKickResultOf({ vitals: npc.vitals, region, zone: punchZoneOf(kick.region), force: forceOf(kick.id), lying: downedOf(kick.other), short, tolerance: KICK_TOLERANCE, x: player.x, z: player.z })
    if (!npc || result?.outcome !== 'taken') {
      groundKickCount.missed++
      return
    }
    fightAt = clock
    hits++
    lastHit = nameOf(kick.other.body)
    blows.landed(kick.id, region === 'head' ? 'head' : 'body', strikingPointOf(kick.id, kick.other), forceOf(kick.id), { from: 'player' })
    npc.limp.wounds.blow(kick.region, forceOf(kick.id))
    downAgain(kick.other, npc, result.knockout || result.unconscious ? 'knockout' : 'shove', result.kicked)
    if (result.unconscious) groundKickCount.unconscious++
    else groundKickCount.landed++
    if (result.knockout && npc.down) {
      knockouts++
      // the sweep's fall becomes a knockout's: the lids shut, and `vitals.wake()` at the end of its rise
      npc.down = { ...npc.down, plan: { ...npc.down.plan, request: { ...npc.down.plan.request, cause: 'knockout' } } }
    }
    lastGroundKick = { kind: kick.kind, region, aimed: kick.region, short, damage: result.damage, body: kick.other.body.id }
  }
  /** The player's kick at a body getting up at its contact: still low it takes it as a punch there (`groundPunched`) and goes back down, a sweep taking its legs; nearly up by then, as on its feet. */
  const risingKickHit = ({ id, other, region, up }: PlayerRisingKick): void => {
    const me = avatar
    const thrown = pure.kickOfClip(id)
    if (!me || !thrown || !other.npc) return
    const laid = groundLock?.started === me.fight.started ? groundLock.lock : null
    if (up || !other.npc.down ? kickShortOf(id, other) > KICK_TOLERANCE : laid ? laid.gap > KICK_TOLERANCE : (me.aimed?.id === id ? me.aimed.shortBy : Infinity) > KICK_TOLERANCE) {
      kickCount.missed++
      return
    }
    hits++
    lastHit = nameOf(other.body)
    if (isLow(other)) {
      kickCount.landed++
      landed++
      groundPunched(other, id, region, punchZoneOf(region), thrown.kind === 'sweep' ? 'sweep' : 'shove')
      return
    }
    if (isRising(other)) standUp(other)
    const target = pure.kickTargetOf(thrown.kind, false)
    npcTakes(other, zoneOfKick(target), id, false, thrown.side)
    if (other.npc.down || other.npc.knockedWay) {
      kickCount.landed++
      landed++
      return
    }
    kickTaken(other, { id, kind: thrown.kind, leg: thrown.side, target, n: ++playerStrikes, other, lock: null, side: facingSideOf(frontOn(me, other), thrown.side, other.place.yaw) })
  }
  /** A kick landed on `other`: pushed back and folded, bent over the ribs, the leg giving; a sweep trips it, or it falls to the floor and gets up (`pure.sweepOutcomeOf`). */
  const kickTaken = (other: Other, kicked: PlayerKick): void => {
    const thrown = { ...kicked, target: landedAt(kicked), side: kicked.lock ? kickSideOf(kicked.lock.region) : kicked.side }
    kickCount.landed++
    landed++
    const npc = other.npc
    if (!npc) return
    npc.engagedUntil = clock + ENGAGED_FOR
    npc.outcome = 'receive'
    npc.after = null
    npc.combo = null
    const player = playerPlace()
    const dx = other.place.x - player.x
    const dz = other.place.z - player.z
    const length = Math.hypot(dx, dz) || 1
    const place = pure.kickPlaceOf(thrown.target, thrown.side)
    // a sweep takes the shin; the thigh's and the shin's kicks are told by `legHurt`, the trunk's by `npcTakes`
    if (thrown.target === 'foot') npc.limp.wounds.blow(thrown.side >= 0 ? 'shinL' : 'shinR', forceOf(thrown.id))
    const fell = (down: NonNullable<Npc['down']>): void => {
      kickCount.falls++
      // caught as it got up, it is so to the end of this fall (`fallAside`)
      if (clock < npc.caughtUntil) npc.caughtUntil = clock + CAUGHT_FOR
      npc.down = down
      npc.check = 0
      npc.stanceWeight = 0
      npc.hurt = null
      npc.kicked = null
      npc.turn = null
      npc.back = null
      npc.advance = null
      npc.attack = null
      npc.kick = null
      reactions.delete(other)
    }
    if (kicked.lock?.groin) {
      kickCount.groins++
      if (pure.groinKickOutcomeOf(bodyAt(other), kicked.lock.gap, [player.x, player.z]) === 'falls' && felledReadinessOf(other, npc, 'groin')) {
        // down on the side of the leg that kicked him
        const request: pure.FallRequest = { direction: [thrown.leg === 'R' ? 1 : -1, -1], cause: 'groin', energy: 1 }
        const seed = seedOf(other.body.id, request)
        const plan = pure.fallOf(other.skeleton, request, seed)
        if (plan) return fell({ phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed })
      }
    }
    if (thrown.kind === 'sweep') {
      const foot = thrown.side > 0 ? 'L' : 'R'
      const outcome = pure.sweepOutcomeOf(pure.weightOnFootOf(other.skeleton, other.posed, foot), roll())
      // the way the body is thrown, in its own frame (the generic fall's `direction`)
      const c = Math.cos(other.place.yaw)
      const sn = Math.sin(other.place.yaw)
      const request: pure.FallRequest = { direction: [(dx * c - dz * sn) / length, (dx * sn + dz * c) / length], cause: 'sweep', energy: 1 }
      const ready = outcome === 'fall' && npc.fallRate > 0 ? felledReadinessOf(other, npc, 'sweep') : null
      const seed = ready ? seedOf(other.body.id, request) : 0
      const plan = ready ? pure.fallOf(other.skeleton, fallRequestFor(npcFallOf(npc, request), ready), seed) : null
      if (plan) {
        fell({ phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed, ...pendingOf(npcFallOf(npc, request), ready) })
        return
      }
      kickCount.trips++
    }
    const temperament = npc.casting.temperament
    // something played already: the pose it left goes into the reaction (from a still rest the recoil shows on the frame of the contact)
    const moved = npc.kicked !== null || npc.hurt !== null || npc.attack !== null || npc.turn !== null || npc.back !== null || npc.advance !== null || npc.stanceWeight > 0.001
    npc.kicked = { place, t: thrown.target === 'trunk' || thrown.target === 'ribs' ? RECOIL_SHOWN : 0, way: [dx / length, dz / length], push: pure.KICK_PUSH[thrown.target], done: 0, fresh: true }
    if (thrown.target === 'trunk' || thrown.target === 'ribs') {
      const hand: pure.BodyBlowPlace = thrown.target === 'trunk' ? 'stomach' : place === 'ribsL' ? 'ribsL' : 'ribsR'
      npc.hurt = { t: 0, place: kicked.lock?.groin ? pure.groinHurtPlaceOf(other.skeleton) : pure.bodyHurtPlaceOf(other.skeleton, hand), count: temperament === 'untrained' ? 2 : 1, backed: temperament === 'fighter', body: null }
      npc.hand.reset()
    }
    if (thrown.target === 'thigh') legHurt(other, npc, place, kicked.lock?.region.startsWith('shin') ? 'shin' : 'thigh', false)
    const region = kicked.lock?.region ?? (thrown.target === 'trunk' ? 'stomach' : place === 'ribsL' ? 'ribsL' : 'ribsR')
    const away = wayInFrame([dx / length, dz / length], other.place.yaw)
    const trunk = pure.trunkKickOf({ kind: thrown.kind, leg: thrown.leg, region, away, trained: temperament === 'fighter' })
    if (trunk && npc.hurt) {
      // caught in a turn or in a fighter's stance, it steps from where its feet are (from the rest's, a foot jumped 35 cm in a frame)
      const stepping = npc.turn || npc.back || npc.advance || npc.stanceWeight > 0.001
      const step = kickStepOf(trunk, stepping ? pure.standingFeetOf(other.skeleton, other.shown) : null)
      if (step.found) npc.clips.forget(step.id)
      npc.clips.want(step.id, step.plan, true)
      if (moved) other.carry.begin()
      npc.kicked = { ...npc.kicked, trunk, step }
      npc.hurt = { ...npc.hurt, own: true, behind: away[1] > 0, ...(region === 'chest' ? { place: hurtPlaceOf(other.skeleton, 'chest') } : {}) }
    }
    if (temperament === 'fighter') npc.armedUntil = clock + 3
  }
  /** The leg of `other` hit at `part` gives, by a foot or a fist (`pure.createLegBlowLayer`); one that does not fight takes a hand to its thigh and then a step back. */
  const legHurt = (other: Other, npc: Npc, place: pure.KickPlace, part: pure.LegBlowPart, fist: boolean): void => {
    const trained = npc.casting.temperament === 'fighter'
    const way = wayOf(playerPlace(), other.place)
    const side = place.endsWith('L') ? 'L' : 'R'
    npc.limp.wounds.blow(`${part}${side}`, fist ? LEG_PUNCH_PUSH : 1)
    const leg: pure.LegBlow = { part, side, share: pure.legBlowShareOf({ fist, trained }), away: wayInFrame(way, other.place.yaw) }
    // the pose it has goes into it: a leg still giving from the last one has no jump
    other.carry.begin()
    npc.kicked = { place, leg, t: 0, way, push: pure.KICK_PUSH.thigh * (fist ? LEG_PUNCH_PUSH : 1), done: 0, fresh: !fist }
    npc.hurt = trained || part === 'shin' ? null : { t: 0, place: pure.legHurtPlaceOf(other.skeleton, side), count: 1, backed: false, body: null, own: true }
    npc.hand.reset()
  }
  /** One frame of the kick layers of a body about: the push of a kick taken, the check or the lifted foot coming up and down. */
  const stepKicks = (other: Other, npc: Npc, dt: number): void => {
    const kicked = npc.kicked
    if (kicked?.fresh) kicked.fresh = false
    else if (kicked) {
      kicked.t += dt
      // it steps with the kick: a few samples a frame until its clip is there, or it is pushed along without
      if (kicked.step) {
        for (let k = 0; k < SHOVE_CLIP_SAMPLES && npc.clips.clip(kicked.step.id) === null && npc.clips.work(); k++);
        const ready = npc.clips.clip(kicked.step.id) !== null
        // the legs hold as the kick found them until the step that begins there
        if (kicked.step.found && (ready || kicked.t >= KICK_STEP_WAIT)) {
          npc.stanceWeight = 0
          other.carry.begin()
        }
        if (!kicked.step.found || ready || kicked.t >= KICK_STEP_WAIT) npc.turn = npc.back = npc.advance = null
        if (ready && startRun(other, npc, kicked.step.id, 'advance')) {
          // caught nearly up, its knees still coming straight, it goes on from that pose: the step's bend on top of theirs dropped the hips 14 cm in a frame
          if (clock < npc.caughtUntil) other.carry.begin()
          if (npc.hurt) npc.hurt.backed = true
          kicked.step = null
          kicked.done = 1
        } else if (kicked.t >= KICK_STEP_WAIT) kicked.step = null
      }
      const u = Math.min(1, kicked.t / PUSH_SECONDS)
      const done = u * u * (3 - 2 * u)
      const by = kicked.step?.found ? 0 : (done - kicked.done) * kicked.push
      kicked.done = done
      other.place = { ...other.place, x: other.place.x + kicked.way[0] * by, z: other.place.z + kicked.way[1] * by }
      if (kicked.t >= (kicked.leg ? pure.legBlowSecondsOf(kicked.leg.part) : kicked.trunk ? pure.TRUNK_KICK_SECONDS : pure.KICK_REACTION_SECONDS[pure.kickTargetOfPlace(kicked.place)])) npc.kicked = null
    }
    const met = npc.kickMet
    const raised = met !== null && (met.defence === 'check' || met.defence === 'lift') && clock >= met.at && clock < met.until
    const wanted = raised ? (met.defence === 'lift' ? pure.KICK_LIFT_SHARE : 1) : 0
    npc.check += (wanted - npc.check) * (1 - Math.exp((-dt * 3) / pure.interaction.duelMoveOf('block')))
    if (met && clock > met.until + 1) npc.kickMet = null
  }
  /** The ground clips of the bodies' falls, compiled once each (their keys are there: `askFall`). */
  const downClips = new Map<pure.Skeleton, Map<string, { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }>>()
  const downClipOf = (skeleton: pure.Skeleton, id: string): { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence } => {
    let clips = downClips.get(skeleton)
    if (!clips) downClips.set(skeleton, (clips = new Map()))
    let clip = clips.get(id)
    if (!clip) {
      const animation = options.animationOf(skeleton, id) as pure.ground.GroundAnimation
      clips.set(id, (clip = { animation, compiled: pure.compileSequence(skeleton, animation) }))
    }
    return clip
  }
  type Down = DownState
  /** Falls that got up firm because their one-leg rises had not come by the rise (`riseAtLastOf`): shown in the debug. */
  let firmRises = 0
  /** What a fall made at `ready` leaves for its rise: the handed `request` to choose the rise's form from (`riseAtLastOf`) when it was made firm. */
  const pendingOf = (request: pure.FallRequest, ready: 'handed' | 'firm' | null): { pending?: pure.FallRequest } => (ready === 'firm' ? { pending: request } : {})
  const wantsRise = (request: { readonly tiredness?: number; readonly wobble?: boolean; readonly rise?: pure.RiseForm }): boolean => request.rise === 'one-leg' || request.wobble === true || request.tiredness !== undefined
  /** A fall asked by the hooks (`fallPlayer`) that wants a one-leg, wobbling or tired rise to be seen waits for those clips; any other falls on the firm ones. */
  const hookReadinessOf = (ready: 'handed' | 'firm' | null, request: { readonly tiredness?: number; readonly wobble?: boolean; readonly rise?: pure.RiseForm }): 'handed' | 'firm' | null =>
    ready === 'firm' && wantsRise(request) ? null : ready
  // each fall's seed, with who fell and the count (`mannequin-fall-rise.ts`), and the pose of a body down as the SDK moves it
  const seedOf = createFallSeeds()
  const sampleDown = sampleDownOf(downClipOf)
  const risenAt = createRisenAt(sampleDown)
  /** The blow a body down has just taken there, still drawing it in. */
  const struckOf = (other: Other): GroundKicked | null => other.npc?.groundKicked ?? null
  /** The clips of its rise, solved while it is on its way down and on the floor; those that failed are asked again. */
  const askRises = (skeleton: pure.Skeleton, down: Down, planOf: (request: pure.FallRequest, seed: number) => pure.FallPlan | null): void => {
    const rises = (down.rises ??= { clips: risesOf(down, planOf), flying: 0, fails: 0, at: -Infinity })
    if (rises.flying > 0 || clock < rises.at + CRIPPLED_EVERY) return
    rises.at = clock
    rises.flying += askGroundClips(skeleton, rises.clips, () => undefined, () => {
      rises.flying--
      if (active && !hasRise(skeleton, down)) rises.fails++
    }, RISE_NOW_KIND)
  }
  /** Whether a clip a body down may get up by is there. */
  const hasRise = (skeleton: pure.Skeleton, down: Down): boolean => pure.ground.groundKeysReady(skeleton, down.plan.up) || (down.rises?.clips.some((clip) => pure.ground.groundKeysReady(skeleton, clip)) ?? false)
  /** A body whose own rises never came gets up by any there is from where it lies (`risesLikeOf`); with none, its own is solved here: late, but nobody stays on the floor. */
  const anyRiseOf = (skeleton: pure.Skeleton, down: Down): void => {
    const { rise: _rise, wobble: _wobble, ...plan } = down.plan
    const up = risesLikeOf(plan.up).find((clip) => pure.ground.groundKeysReady(skeleton, clip)) ?? plan.up
    if (!pure.ground.groundKeysReady(skeleton, up)) {
      solvedHere = clock
      pure.ground.seedGroundKeys(skeleton, up, (options.animationOf(skeleton, up) as pure.ground.GroundAnimation).keys)
    }
    delete down.pending
    down.plan = { ...plan, up }
  }
  /** Advances a body down `dt`: it falls (at the plan's `rate`), lies the plan's `lie` s (on, while no clip of its rise is there), gets up. True once it is up. */
  const advanceDown = (skeleton: pure.Skeleton, down: Down, dt: number, planOf: (request: pure.FallRequest, seed: number) => pure.FallPlan | null = (request, seed) => pure.fallOf(skeleton, request, seed)): boolean => {
    down.t += dt
    if (down.phase !== 'rise') askRises(skeleton, down, planOf)
    if (down.phase === 'fall' && down.t * down.plan.rate >= downClipOf(skeleton, down.plan.down).animation.duration) {
      down.phase = 'lie'
      down.t = 0
    } else if (down.phase === 'lie' && down.t >= down.plan.lie) {
      if (!hasRise(skeleton, down)) {
        const from = (down.waits ??= clock)
        if ((down.rises?.fails ?? 0) < RISE_TRIES && clock - from < RISE_WAIT) return false
        // (solved here one a frame, as the clip a fall needs: `knockoutReadinessOf`)
        if (solvedHere === clock) return false
        anyRiseOf(skeleton, down)
      }
      if (down.waits !== undefined) {
        // from here on it lies as any body about to get up does (`lyingFor`)
        delete down.waits
        down.plan = { ...down.plan, lie: down.t + LIES_ON }
        return false
      }
      // a fall made firm for want of its one-leg rises takes its rise's form now, or gets up firm (counted: `firmRises`)
      const rise = riseAtLastOf(skeleton, down, planOf)
      if (rise === 'firm') firmRises++
      // the clip that came is not the one it would take now (it changed hands on the floor): it gets up by that one, none is solved in the frame
      else if (rise === 'waits' && !pure.ground.groundKeysReady(skeleton, down.plan.up)) anyRiseOf(skeleton, down)
      down.phase = 'rise'
      down.t = 0
    } else if (down.phase === 'rise' && down.t >= downClipOf(skeleton, down.plan.up).animation.duration) return true
    return false
  }
  /** The eyelids of a body down: closed while a knockout lays it out, half open as it gets up. */
  const downLids = (down: Down): number => (down.plan.request.cause !== 'knockout' ? 0 : down.phase === 'rise' ? Math.max(0, 0.6 - down.t * 0.3) : down.phase === 'lie' ? 1 : Math.min(1, down.t * 4))
  /** Draws a body down: its ground clip placed on the floor (`placeGroundFrame`); the first instants blend from the pose it had, standing. */
  const poseDown = (other: Other, npc: Npc, down: NonNullable<Npc['down']>, dt: number): void => {
    const at = sampleDown(other.skeleton, down, other.shown, down.phase === 'fall' ? down.from : null)
    npc.hop.blend(other.shown)
    const { volume } = pure.ground.groundOf(other.skeleton)
    const lay = (): void => {
      pure.poseSkeleton(other.skeleton, other.shown, other.posed, false)
      pure.ground.placeGroundFrame(volume, at.animation, at.t, other.posed)
      if (down.again && down.phase !== 'rise') down.again.keep(down.phase === 'fall' ? down.t : down.again.motion.duration + down.t, other.posed)
    }
    const blending = down.phase === 'fall' && down.t < DOWN_BLEND
    const pelvis = other.skeleton.index.get('pelvis')! * 3
    const { position } = other.posed
    // a blow taken on the floor is laid over the lying pose, the pelvis where it lay: the clip may hold the body by its hands or its feet, and a limb drawn in would drag the rest after it
    const kicked = npc.groundKicked
    if (kicked && !blending) lay()
    const [x, z] = [position[pelvis]!, position[pelvis + 2]!]
    if (blending) {
      if (kicked) layGroundKicked(other.skeleton, other.shown, kicked)
      pure.poseSkeleton(other.skeleton, other.shown, other.posed)
    } else if (kicked) {
      npc.scratch.set(other.shown)
      const me = playerPlace()
      const lies = drawnPlaceOf(other)
      const near = Math.hypot(lies.x - me.x, lies.z - me.z) < BESIDE_NEAR ? avatar : null
      leaveLegsOut(kicked, dt, () => {
        other.shown.set(npc.scratch)
        layGroundKicked(other.skeleton, other.shown, kicked)
        lay()
        pure.ground.shiftBody(volume, other.posed, x - position[pelvis]!, z - position[pelvis + 2]!)
        // (an arm struck there shows it all the same, and palms on the body are on it as it gives)
        if (!near || down.phase !== 'lie' || /^arm/.test(kicked.region) || near.fight.strike === SHOVE_STRIKE) return 0
        curledSkin.read({ skeleton: other.skeleton, posed: other.posed, frame: { x: other.place.x, y: 0, z: other.place.z, yaw: other.place.yaw } })
        return near.legsIn(curledSkin)
      })
    } else lay()
    npc.hop.settle(other.posed, other.shown)
    // lying it is left where it lies, but for the first moments of the legs under it: the player gets off it
    if (down.phase === 'fall' || (down.phase === 'lie' && down.t < FALL_SETTLES)) fallAside(other, dt)
    other.mannequin.root.position.set(other.place.x, 0, other.place.z)
    other.mannequin.root.rotation.y = other.place.yaw
    other.mannequin.apply(other.posed, inhaleAt(clock + other.breath), 0, 0, dt)
  }
  /** Where the body is drawn on the floor: its pelvis over the ground. A body down keeps the place it stood in until it is up, a step or more from where it falls, lies and gets up. */
  const drawnPlaceOf = (other: Pick<Other, 'skeleton' | 'posed' | 'place'>, posed = other.posed, out: { x: number; z: number } = { x: 0, z: 0 }): { x: number; z: number } => {
    const pelvis = other.skeleton.index.get('pelvis')! * 3
    return spotOf(other.place, posed.position[pelvis]! - other.skeleton.reference[pelvis]!, posed.position[pelvis + 2]! - other.skeleton.reference[pelvis + 2]!, out)
  }
  /** The hips of the body looked at this frame, before and after it moved (`giveRoomToRise`), and of the ones in the player's way (`blockedBy`). */
  const HIPS_BEFORE = { x: 0, z: 0 }
  const HIPS_NOW = { x: 0, z: 0 }
  const HIPS_BY = { x: 0, z: 0 }
  /** A body struck low as it gets up goes back down from the pose it has, by the fall of `cause` thrown away from the player (`fellAgainOf`); `kicked`: the reaction laid over it. `bent`: one just felled with its legs still bent. Any other body on the floor only takes the reaction. */
  const downAgain = (other: Other, npc: Npc, cause: pure.FallCause, kicked: GroundKicked | null, bent = false): void => {
    const again = (bent || isRising(other)) && npc.down
      ? fellAgainOf(other, {
          down: npc.down,
          cause,
          away: wayOf(playerPlace(), drawnPlaceOf(other)),
          handedness: npcHandOf(npc),
          least: DOWN_BLEND,
          requestOf: (request) => npcFallOf(npc, request),
          seedOf: (request) => seedOf(other.body.id, request),
          clipOf: downClipOf,
        })
      : null
    if (!again) {
      if (kicked) npc.groundKicked = groundKickedOver(npc.groundKicked, kicked)
      if (kicked && npc.down && avatar?.fight.strike !== SHOVE_STRIKE) npc.down.struck = true
      return
    }
    other.place = again.place
    const { plan } = again.down
    // (on its front it went down by the shove's fall: knocked out it lies as long as by its own)
    npc.down = cause === 'knockout' ? { ...again.down, plan: { ...plan, lie: pure.KNOCKOUT_LIE, request: { ...plan.request, cause } } } : again.down
    // what was left of the last reaction is in the pose it goes down from
    npc.groundKicked = null
    poseDown(other, npc, npc.down, 0)
    const { x, z } = playerPlace()
    // whatever struck it, it curls up over the way down; only begun in the frame of the contact, the skin still on the fist (a leg, which moves little of the body, a frame of it)
    const leg = kicked?.region.startsWith('leg')
    npc.groundKicked = { ...groundKickedOf(kicked?.region ?? 'ribs', { ...other, ...other.place }, x, z, kicked?.push ?? 0), t: leg ? RECOIL_SHOWN_LEG : RECOIL_SHOWN, held: true, ...(leg ? { pace: RECOIL_PACE_LEG } : {}) }
  }
  /** A body nearly up is on its feet from now on, where it is drawn: struck, it answers as any body standing, but does not read this blow. */
  const standUp = (other: Other): void => {
    const npc = other.npc
    if (!npc?.down) return
    const { place, pose } = stoodOf(other)
    if (npc.down.plan.request.cause === 'knockout' || npc.vitals.state.knockedOut) npc.vitals.wake()
    npc.down = null
    npc.groundKicked = null
    npc.wary = WARY_FOR
    npc.caughtUntil = clock + CAUGHT_FOR
    other.place = place
    other.shown.set(pose)
    // the pose it has goes into the one of its feet
    other.carry.lay(pose, 1)
    other.carry.begin()
    pure.poseSkeleton(other.skeleton, other.shown, other.posed)
    // its arms go on from here at the speed a hand has
    npc.clearance.reset(other.shown, other.posed)
    // (whoever it got up against, it goes out of little by little: `RISEN_APART`)
  }
  /** A blow of the player's that goes to `other` on the floor, or getting up, has begun and has not landed yet: the player stays for it. (Not for a sweep thrown at a body getting up without a step: it gets to
   * nothing from nearer than a leg's length, and the room given is the one it needs.) */
  const blowOnItsWayTo = (other: Other): boolean => {
    const fight = avatar?.fight
    const timeline = fight?.timeline
    if (!fight || !timeline || timeline.time >= timeline.times.contact - timeline.times.start) return false
    if (risingKick?.id === fight.strike) return risingKick.other === other && ((risingKick.wait ?? 0) > 0 || risingKick.meets !== undefined || pure.kickOfClip(risingKick.id)?.kind !== 'sweep')
    if (groundKick?.id === fight.strike) return groundKick.other === other
    return playerStrike?.id === fight.strike && playerStrike.lock?.body === other
  }
  /**
   * The player by a body that gets up steps back as its hips, drawn at `from` the frame before, come to it (`roomToRiseOf`; a wall stops it), and from over one that goes back down by the part of it nearest: nobody
   * gets up or falls through anybody. Once the body is posed; not while a blow of the player's goes to it (the step in would be undone, and the blow stop short).
   */
  const giveRoomToRise = (other: Other, down: NonNullable<Npc['down']>, from: { readonly x: number; readonly z: number }, dt: number): void => {
    if (!avatar || playerDown || blowOnItsWayTo(other)) return
    const rises = down.phase === 'rise'
    if (!rises && !down.again) return
    const player = playerPlace()
    const at = rises ? drawnPlaceOf(other, other.posed, HIPS_NOW) : nearestPartOf(other, player)
    const d = Math.hypot(player.x - at.x, player.z - at.z)
    const ux = d > 1e-6 ? (player.x - at.x) / d : Math.sin(player.yaw)
    const uz = d > 1e-6 ? (player.z - at.z) / d : Math.cos(player.yaw)
    const step = rises ? roomToRiseOf({ distance: d, separation: SEPARATION, closing: (at.x - from.x) * ux + (at.z - from.z) * uz, dt }) : Math.min(ROOM_TO_FALL - d, OUT_OF_FALL * dt)
    if (step > 0) options.slot.view?.moveBy?.(ux * step, uz * step)
  }
  /** The body the player felled may be on its legs still, the blow over: asked as the player is drawn (`StrikeAim.clear`), answered once by `giveRoomToFallen`. */
  let fallenOn: { readonly aside: WayAside | null } | null = null
  /** The way the player's place went for it since it was drawn last (world, metres). */
  const roomGiven = { x: 0, z: 0 }
  /** The way the player steps aside of `other`, going down: read once on how it will lie, over either of its sides or past its head or its feet, the nearest. One way all along: legs either side of a body are not pushed to and fro. */
  const wayAsideOf = (other: Other, down: NonNullable<Npc['down']>): WayAside => {
    const { skeleton, place } = other
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const at = sampleDown(skeleton, { ...down, phase: 'lie', t: 0 }, pose, null)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, at.animation, at.t, posed)
    const c = Math.cos(place.yaw), s = Math.sin(place.yaw)
    const over = (id: string): readonly [number, number] => {
      const k = skeleton.index.get(id)! * 3
      const x = posed.position[k]!, z = posed.position[k + 2]!
      return [place.x + x * c + z * s, place.z - x * s + z * c]
    }
    const [head, left, right] = [over('head'), over('ankleL'), over('ankleR')]
    const feet = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2] as const
    const long = Math.hypot(head[0] - feet[0], head[1] - feet[1]) || 1
    const [ux, uz] = [(head[0] - feet[0]) / long, (head[1] - feet[1]) / long]
    const player = playerPlace()
    const ways = ([[-uz, ux, feet], [uz, -ux, feet], [ux, uz, head], [-ux, -uz, feet]] as const).map(([x, z, from]) => ({ x, z, clearAt: from[0] * x + from[1] * z + FALL_ROOM }))
    const leftOn = (way: WayAside): number => way.clearAt - player.x * way.x - player.z * way.z
    return ways.reduce((best, way) => (leftOn(way) < leftOn(best) ? way : best))
  }
  /** Moves the player's place by (`x`, `z`) as far as the room lets it, told apart from its own steps (`roomGiven`). */
  const giveRoom = (x: number, z: number): void => {
    const from = playerPlace()
    options.slot.view?.moveBy?.(x, z)
    const to = playerPlace()
    roomGiven.x += to.x - from.x
    roomGiven.z += to.z - from.z
  }
  /** The kick whose body may be coming down on the player's legs as they are drawn this frame. */
  let felling: KickLock<Other> | null = null
  const FALLEN_OFF = new Float64Array(2)
  /** `other`, posed on its way down, turned aside by the legs of who felled it where the player did not get out of its way in time: it lies there from then on. */
  const fallAside = (other: Other, dt: number): void => {
    if (felling?.body !== other) return
    const lock = felling
    felling = null
    const spare = other.npc?.down?.phase === 'fall' && !avatar?.fight.timeline ? FALL_SPARE : 0
    if (!lock.fallenOff(FALLEN_OFF, spare)) return
    const [x, z] = [FALLEN_OFF[0]!, FALLEN_OFF[1]!]
    // (the room to spare is asked for all at once as the blow ends: a body swept as it got up, not on the legs yet, goes into it little by little, or its hips went 12 cm in a frame)
    const speed = spare > 0 && clock < (other.npc?.caughtUntil ?? 0) && !lock.fallenOff(FALLEN_OFF) ? SPARE_ASIDE : FALL_ASIDE
    const share = Math.min(1, (speed * dt) / Math.hypot(x, z))
    other.place = { ...other.place, x: other.place.x + x * share, z: other.place.z + z * share }
  }
  /** How far the player is drawn off its place to be out of who it felled, metres. */
  const roomGivenLeft = (): number => (avatar ? Math.hypot(avatar.pushed.x, avatar.pushed.z) : 0)
  /**
   * The player's place goes, at `OUT_OF_FALL`, aside of where the body it swept comes down, and, at `ROOM_FROM_FALLEN`, to where the player is drawn out of that body (`KickLock.clear`): it stands there, and does
   * not slide back into it.
   */
  const giveRoomToFallen = (dt: number): void => {
    const asked = fallenOn
    fallenOn = null
    if (!avatar || !asked || playerDown) return
    if (asked.aside) {
      const { x, z, clearAt } = asked.aside
      const player = playerPlace()
      const step = Math.min(clearAt - player.x * x - player.z * z, OUT_OF_FALL * dt)
      if (step > 0) giveRoom(x * step, z * step)
    }
    const left = roomGivenLeft()
    if (left < 1e-4) return
    const { x, z } = avatar.pushed
    const yaw = avatar.root.rotation.y
    const share = Math.min(1, (ROOM_FROM_FALLEN * dt) / left)
    giveRoom((x * Math.cos(yaw) + z * Math.sin(yaw)) * share, (z * Math.cos(yaw) - x * Math.sin(yaw)) * share)
  }
  const LAY = { x: 0, z: 0 }
  /** The player's blow in flight goes at `other` on the floor and was not there before this frame of `dt`: over, cut or gone at another, or with the player down, it is not. */
  const blowComesAt = (other: Other, dt: number): boolean => {
    const fight = avatar?.fight
    const timeline = fight?.timeline
    if (!fight || !timeline || playerFloored()) return false
    // the one kept behind it goes at whoever it was pressed at, whoever the one in flight goes at
    const { waiting } = fight
    if (waiting !== null && ((pressedGroundKick?.id === waiting && pressedGroundKick.other === other) || (pressedStrike?.id === waiting && !!pressedStrike.lock?.lying && pressedStrike.lock.body === other))) return true
    if (timeline.time - dt >= timeline.times.contact - timeline.times.start) return false
    if (groundLock?.started === fight.started) return groundLock.lock.body === other
    // (pressed, its aim begins in the avatar's next frame)
    const thrown = groundKick ?? pressedGroundKick
    if (thrown?.id === fight.strike) return thrown.other === other
    const blow = roundFor === fight.started ? playerStrike : pressedStrike
    return blow?.id === fight.strike && !!blow.lock?.lying && blow.lock.body === other
  }
  /** One frame of a body down: it falls (fast: the plan's `rate`), lies the plan's `lie` s, gets up; on its feet it stands where the getting up left it, wary. */
  const stepDown = (other: Other, npc: Npc, down: NonNullable<Npc['down']>, dt: number): void => {
    // (nobody is against it there: it gets up with neither count, and the clocks of its last hop and grab go on)
    npc.close = pure.closeStateAfter({ state: npc.close, distance: Infinity, dt })
    npc.battered = 0
    const lay = down.phase === 'lie' && (down.again || down.struck) ? drawnPlaceOf(other, other.posed, LAY) : null
    // with no leg to stand on it does not get up
    const stays = npc.limp.wounds.isCrawling && down.phase === 'lie' && down.t + dt >= down.plan.lie
    if (advanceDown(other.skeleton, down, stays ? 0 : blowComesAt(other, dt) ? lyingFor(down, dt) : dt)) {
      const up = downClipOf(other.skeleton, down.plan.up)
      // where the getting up left the pelvis (the body's frame): the body stands there now, at rest
      pure.samplePose(up.compiled, up.animation.duration - 1e-6, npc.scratch)
      pure.poseSkeleton(other.skeleton, npc.scratch, other.posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(other.skeleton).volume, up.animation, up.animation.duration - 1e-6, other.posed)
      const stood = drawnPlaceOf(other)
      // (facing where the turn over on the floor left it: it turns to the player by steps after, as any body turned away)
      other.place = { ...stood, yaw: other.place.yaw + pure.ground.endHeadingOf(up.animation) }
      if (down.plan.request.cause === 'knockout' || npc.vitals.state.knockedOut) npc.vitals.wake()
      npc.down = null
      npc.groundKicked = null
      npc.wary = WARY_FOR
      npc.armedUntil = clock + 3
      keepApart(other)
    } else if (lay && down.phase === 'rise') {
      // gone back down as it got up, or struck as it lay: it rises from where it lies, wherever the clip of the rise begins (onto the foot that had kicked it)
      poseDown(other, npc, down, 0)
      const now = drawnPlaceOf(other)
      other.place = { ...other.place, x: other.place.x + lay.x - now.x, z: other.place.z + lay.z - now.z }
    }
  }
  /** The kick a fighter throws first: its rear leg's front kick or roundhouse (turn about), when its clip is there and the player's trunk is in its reach (`KICK_FAR`, `KICK_NEAR`). */
  const ownKickOf = (other: Other, npc: Npc): string | null => {
    const fight = npc.fight
    if (!fight || !avatar || !npc.limp.wounds.canKick) return null
    const lead = npc.casting.lead ?? 'L'
    const rear = lead === 'L' ? 'R' : 'L'
    // (short of an arm to fall back on it throws the one that goes straight at the player: the roundhouse comes down well beside its trunk)
    const kinds: readonly pure.KickKind[] = !npc.hands.both ? ['front'] : npc.kicksThrown % 2 === 0 ? ['front', 'round'] : ['round', 'front']
    for (const kind of kinds) {
      const id = pure.kickClipId(kind, rear, lead), past = pastKick(other, fight, id)
      if (past <= KICK_FAR && past >= -KICK_NEAR) return id
    }
    return null
  }
  /** How far past the striking point of its kick `id` at the contact the player's trunk is, from where `other` stands (metres; negative nearer); Infinity before the clip is compiled. */
  const pastKick = (other: Other, fight: Fight, id: string): number => {
    const foot = fight.footOf(id)
    return foot && avatar ? distanceOf(other) - avatar.skeleton.measures.sections.torso.waist.depth / 2 - foot.point[2]! : Infinity
  }
  const isArmless = (npc: Npc): boolean => !npc.hands.works('L') && !npc.hands.works('R')
  /** What it does with no arm for a blow: its own kick, when one gets there. */
  const kickInstead = (other: Other, npc: Npc): boolean => {
    // (its clip is read with its range)
    offKickRange(other, npc)
    const id = ownKickOf(other, npc)
    return id !== null && throwOwnKick(other, npc, id)
  }
  /** How far a body with no arm for a blow is from where its front kick gets to the player, metres: more than 0 too far, less too near, 0 there; Infinity with no leg for one either. */
  const offKickRange = (other: Other, npc: Npc): number => {
    if (!npc.limp.wounds.canKick) return Infinity
    const fight = fightOf(other, npc), lead = npc.casting.lead ?? 'L', id = pure.kickClipId('front', lead === 'L' ? 'R' : 'L', lead)
    // (its clip may not have been read yet)
    fight.phasesOf(id)
    const past = pastKick(other, fight, id)
    return past <= KICK_FAR && past >= -KICK_NEAR ? 0 : past
  }
  /** Throws `other`'s own kick `id` at the player (a fighter's lead), at its trunk (the roundhouse: its ribs). False when it cannot now. */
  const throwOwnKick = (other: Other, npc: Npc, id: string): boolean => {
    const fight = fightOf(other, npc)
    if (!avatar || npc.hop.active || playerSpared() || playerVitals.state.knockedOut || fight.state === 'strike' || fight.press(id) === null) return false
    npc.vitals.spend('kick')
    const foot = fight.footOf(id)
    if (!foot) return false
    blows.thrown(id, chestOf(other.place), toContactOf(fight))
    npc.kick = { id, leg: foot.leg, kind: foot.kind, target: foot.kind === 'round' ? 'ribs' : 'trunk', started: fight.started, aim: new Float64Array(3), frozen: false, contact: false, shortBy: 0 }
    npc.kicksThrown++
    npc.armedUntil = clock + 3
    npc.lead = 0
    npc.stepped = false
    npc.cornered = 0
    npc.leadWait = leadWaitOf(other.body.id, ++npc.leads)
    attacks++
    kickCount.atPlayer++
    counterAt = clock
    counterBy = nameOf(other.body)
    counterKind = 'lead'
    return true
  }
  /** Where `other`'s kick goes on the player now (world, into `out`): its trunk or its ribs on the side facing the kicking leg. */
  const ownKickLandingOf = (other: Other, own: OwnKick, out: Float64Array): boolean => {
    const me = avatar
    if (!me) return false
    const target = playerTarget(me)
    kickPointOn(me.skeleton, me.drawn, target.frame, own.target, facingSideOf(other.place.yaw, own.leg, me.root.rotation.y), out)
    return true
  }
  /** The leg of `other`'s kick taken from its clip to the player (`pure.createKickLeg`), as `aimOwn` takes an arm; at the contact it lands, is blocked on the player's low guard, or missed. */
  const aimOwnKick = (other: Other, npc: Npc, own: OwnKick): void => {
    const fight = npc.fight
    const timeline = fight?.timeline
    const foot = fight?.footOf(own.id)
    if (!fight || !timeline || !foot || fight.started !== own.started) {
      npc.kick = null
      return
    }
    const times = timeline.times
    const toContact = times.contact - times.start - timeline.time
    if (playerBlocks(other, 'stomach')) avatar?.brace(toContact)
    if (!own.frozen) {
      if (!ownKickLandingOf(other, own, own.aim)) return
      if (toContact <= AIM_COMMIT && !playerRising()) own.frozen = true
    }
    const weight = fight.weight * aimWeightOf(timeline.time, times.contact - times.start, times.end - times.start)
    let leg = npc.kickLegs.get(`${own.leg}${own.kind}`)
    if (!leg) npc.kickLegs.set(`${own.leg}${own.kind}`, (leg = pure.createKickLeg(other.skeleton, own.leg, own.kind)))
    if (weight >= 1e-3) {
      toFrame(frameOf(other), own.aim, LOCAL)
      own.shortBy = leg.aim(other.shown, LOCAL, weight, foot.point)
    } else leg.pointOf(other.shown)
    if (!own.contact) return
    own.contact = false
    landOwnKick(other, npc, own, leg)
  }
  /** `other`'s kick at its contact: on the player's low guard (blocked), on its trunk or ribs (the room is told: `struck`; a kick to the trunk folds the view down), or nowhere (missed). */
  const landOwnKick = (other: Other, npc: Npc, own: OwnKick, leg: pure.KickLeg): void => {
    const me = avatar
    if (!me || !ownKickLandingOf(other, own, FACE_AT)) return
    toWorld(frameOf(other), leg.point, FOOT_AT)
    const off = Math.hypot(FOOT_AT[0]! - FACE_AT[0]!, FOOT_AT[1]! - FACE_AT[1]!, FOOT_AT[2]! - FACE_AT[2]!)
    const outcome = off > KICK_TOLERANCE ? 'missed' : playerBlocks(other, 'stomach') ? 'blocked' : 'landed'
    npc.lastKick = { id: own.id, target: own.target, off, outcome }
    if (outcome === 'missed') {
      missed++
      return
    }
    blows.landed(own.id, 'body', FOOT_AT, forceOf(own.id), { to: 'player', blocked: outcome === 'blocked' })
    if (outcome === 'blocked') {
      guarded++
      kickCount.playerGuarded++
      playerTakes(other, zoneOfKick(own.target), own.id, true)
      return
    }
    taken++
    kickCount.playerTaken++
    standPlayer()
    // the way the foot went: from the kicking hip to the foot
    const j = other.skeleton.index.get(`hip${own.leg}`)! * 3
    toWorld(frameOf(other), other.posed.position.subarray(j, j + 3), HIP_AT)
    const dx = FOOT_AT[0]! - HIP_AT[0]!
    const dy = FOOT_AT[1]! - HIP_AT[1]!
    const dz = FOOT_AT[2]! - HIP_AT[2]!
    const length = Math.hypot(dx, dy, dz) || 1
    const place = pure.kickPlaceOf(own.target, facingSideOf(other.place.yaw, own.leg, me.root.rotation.y))
    const hit: AvatarHit = { direction: [dx / length, dy / length, dz / length], strength: 1, place, fold: own.target === 'trunk' }
    if (options.slot.struck) options.slot.struck(hit)
    else me.hitBy(hit)
    playerTakes(other, zoneOfKick(own.target), own.id, false, own.leg)
  }
  /** The counter of a fighter that answered a blow: its own strike at the player, aimed as the player's are. True when it is over (thrown or given up), false while its clip is not there. */
  const counter = (other: Other, npc: Npc, attack: string): boolean => {
    const answered = reactions.get(other)
    const player = playerPlace()
    const err = Math.abs(yawDelta(other.place.yaw, bearingTo(other.place, player))) / DEG
    if (!answered?.defence || !avatar || err > COUNTER_ANGLE) return true
    if (npc.fight?.state === 'strike') return false
    throwOwn(other, npc, attack, 'counter')
    return true
  }
  /** The step back `id` (`stepBackBy`), cut to the floor free behind `other`; null with none for the shortest of them. */
  const stepWithin = (other: Other, id: StepPlanId): StepPlanId | null => {
    const free = hopRoomOf(other)
    return free < RANGE_STEPS[0]! / 100 ? null : stepBackBy(Math.min(-Number(id.slice('step:'.length)), Math.floor(free * 10) * 10) / 100)
  }
  /**
   * The blows a body throws first (owner, 2026-12-19: "eu não vi o NPC me dando murro também"): only at a player fighting (in guard or striking: walking up to a body stays peaceful), that it
   * faces, and never chasing it. A fighter strikes once the player has been within its strike's reach and a step (`STEP_IN`) for its wait (`leadWaitOf`, 1.5 to 3 s): the jab when it reaches,
   * else the cross, else one step in and then whichever reaches (none: it gives up until its next wait). A defensive body strikes (a jab) only cornered: blocking with the player within its
   * arm's reach for `CORNERED_FOR`. An untrained body never strikes.
   */
  const lead = (other: Other, npc: Npc, dt: number, err: number): void => {
    const temperament = npc.casting.temperament
    if (npc.advance) return
    const fighting = avatar !== null && avatar.fight.state !== 'off'
    const free = !npc.hurt && !npc.turn && !npc.back && !npc.after && !npc.attack && !npc.kick && !npc.kicked && !npc.down && !npc.combo && !npc.hop.active && !reactions.has(other) && !playerSpared() && Math.abs(err) <= COUNTER_ANGLE
    if (temperament === 'untrained' || !fighting || !free) {
      npc.lead = 0
      npc.cornered = 0
      npc.stepped = false
      return
    }
    fightOf(other, npc)
    // with no arm for a blow it fights with its legs, from where they get to the player
    const offKick = isArmless(npc) ? offKickRange(other, npc) : null
    // a fighter keeps its range: a player that crowds it inside `CROWDED` of its punching range is stepped back from (one step, then it looks again)
    if (temperament === 'fighter') {
      npc.punching = punchingOf(other, npc)
      const wanted = offKick !== null && offKick < 0 ? stepBackBy(-offKick) : rangeStepOf(distanceOf(other), npc.punching)
      // (on its legs alone it has nothing to strike with from there: it goes back no farther than the floor behind it, and with none it stays and goes on to its kick)
      const back = offKick !== null && wanted ? stepWithin(other, wanted) : wanted
      if (back) {
        // right against the player it has a moment to hop out or grab it first (`weighHop`), then steps back; with the player still on it after that it waits for the answer: a step back after the other would never leave it the moment
        const hopFirst = answersClose(other, npc) && (npc.close.seconds <= pure.CLOSE_QUARTERS.dwell * 2 || isPressed(npc))
        // crowded, it strikes nothing from there: it hops or steps back first (or waits for the step's clip, solved off the frame)
        if (!hopFirst && startRun(other, npc, back, 'advance')) {
          // (with no arm its wait goes on: a player that keeps pressing on it does not put off its kick for good)
          if (offKick === null) npc.lead = 0
          npc.stepped = false
        }
        return
      }
    }
    if (temperament === 'defensive') {
      npc.cornered = npc.armed > 0.85 && ownShortOf(other, npc, 'jab') <= FIST_TOLERANCE ? npc.cornered + dt : 0
      if (npc.cornered <= CORNERED_FOR) return
      // too near for the leg that is all it has: it gets out by a step
      const back = offKick !== null && offKick < 0 ? stepWithin(other, stepBackBy(-offKick)) : null
      if (back) startRun(other, npc, back, 'advance')
      else leadBlow(other, npc, 'jab')
      return
    }
    const strikes = npc.hands.both ? LEAD_STRIKES : LEAD_STRIKES.filter((id) => armArrives(npc.hands, { fight: fightOf(other, npc) }, id))
    const shorts = strikes.map((id) => ownShortOf(other, npc, id))
    const nearest = offKick ?? Math.min(...shorts)
    const stepsIn = offKick === null ? STEP_IN : KICK_STEPS_IN
    // a fighter kicks too (owner, 2026-12-19: "os lutadores também chutam o jogador"), by the same rule: the player near it in guard for its wait
    const kickId = ownKickOf(other, npc)
    if (nearest > stepsIn && !npc.stepped && !kickId) {
      npc.lead = 0
      return
    }
    npc.lead += dt
    if (npc.lead < npc.leadWait && !npc.stepped) return
    const reaching = strikes.filter((_, i) => shorts[i]! <= FIST_TOLERANCE)
    // its every `KICK_EVERY`th blow is a kick; out of its punches' reach, the step in (even leads) and the kick (odd leads) take turns, and only the kick when a step would not do
    const kickNow = offKick !== null || npc.leads % KICK_EVERY === KICK_EVERY - 1 || (reaching.length === 0 && (npc.leads % 2 === 1 || nearest > STEP_IN))
    if (kickId && kickNow && throwOwnKick(other, npc, kickId)) return
    // going to the body, it takes turns between the stomach and the ribs (`bodyLeadOf`); at the face, the first that reaches
    const pick = readOf(npc).next === 'body' ? pure.bodyLeadOf(reaching, npc.lastBody) : (reaching[0] ?? null)
    if (pick) {
      leadBlow(other, npc, pick)
      return
    }
    // on its legs alone, where its kick gets to and it did not throw it (the player is out), or too near with no floor behind: it holds its ground
    if (offKick !== null && offKick <= 0) return
    if (npc.stepped) {
      // one step in was all it takes: it does not chase
      npc.stepped = false
      npc.lead = 0
      npc.leadWait = leadWaitOf(other.body.id, ++npc.leads)
      return
    }
    if (startRun(other, npc, nearest <= (offKick === null ? STEP_IN / 2 : STEP_IN / 2 + KICK_FAR) ? `step:${Math.round(STEP_IN * 50)}` : `step:${Math.round(STEP_IN * 100)}`, 'advance')) npc.stepped = true
  }
  /**
   * Holds a body about off the player and off every other body (`SEPARATION` between their places): its own steps (a turn, a step in, backing away) never carry its trunk into another one. Only
   * the body about moves: the player stops on its own at the same distance (`blockedBy`).
   */
  const keepApart = (other: Other, dt = Infinity): void => {
    const player = playerPlace()
    const away = (x: number, z: number, step = Infinity): void => {
      const dx = other.place.x - x
      const dz = other.place.z - z
      const d = Math.hypot(dx, dz)
      if (d >= SEPARATION) return
      const ux = d > 1e-6 ? dx / d : -Math.sin(other.place.yaw)
      const uz = d > 1e-6 ? dz / d : -Math.cos(other.place.yaw)
      const to = Math.min(SEPARATION, d + step)
      other.place = { ...other.place, x: x + ux * to, z: z + uz * to }
    }
    const isCaught = (body: Other): boolean => clock < (body.npc?.caughtUntil ?? 0)
    if (avatar) away(player.x, player.z)
    for (const body of [...others, ...(pair?.bodies ?? [])]) if (body !== other) away(body.place.x, body.place.z, isCaught(other) || isCaught(body) ? RISEN_APART * dt : Infinity)
  }
  /**
   * Whether the body is in a fight and knows where the player is, so it faces the player by pivots: a blow of the player landed on it a moment ago, or the player struck at it while it saw the
   * player (the head within `VIEW_CONE` of it), or threw one within `HEAR_DISTANCE` of it, out of its sight, `HEAR_REACTION` ago (it heard it), or it is hurt or fighting (its own blow thrown,
   * its fighting layer on) and sees the player. One that only has its guard up because the player fights near it is not in the fight (it turns as it did, the head first).
   */
  const engagedOf = (other: Other, npc: Npc, bearing: number): boolean => {
    if (clock >= npc.engagedFrom && clock < npc.engagedUntil) return true
    const fighting = npc.hurt !== null || npc.attack !== null || (npc.fight !== null && npc.fight.state !== 'off')
    return fighting && sees(other.place.yaw + npc.head.yaw * DEG, bearing)
  }
  /** Puts the body in the fight `delay` seconds from now, for `ENGAGED_FOR` from then: one already in it stays, one waiting for its reaction starts at the sooner. */
  const engage = (npc: Npc, delay: number): void => {
    const from = clock + delay
    if (clock < npc.engagedFrom) npc.engagedFrom = Math.min(npc.engagedFrom, from)
    else if (clock >= npc.engagedUntil) npc.engagedFrom = from
    npc.engagedUntil = Math.max(npc.engagedUntil, from + ENGAGED_FOR)
  }
  /** One frame of a body standing about: where it looks, whether its body has to turn, its guard, its hurt, its own blows, what it does next. */
  const npcStep = (other: Other, npc: Npc, dt: number, player: { x: number; z: number; yaw: number }): void => {
    npc.vitals.step(dt, npc.armed > 0.5 || npc.down !== null)
    // with the player in its arms it does nothing else
    if (clinched.other === other && !npc.down && !npc.knockedWay && !npc.shoved) {
      other.place = clinched.place()
      npc.armedUntil = clock + 3
      engage(npc, 0)
      return
    }
    // hopping back, its place is the hop's; a fall or a stumble takes the body out of it, with what it still had of its way back
    if (npc.down || npc.knockedWay || npc.shoved) npc.hop.drop()
    else if (npc.hop.active) other.place = npc.hop.step(dt)
    const drift = npc.hop.drift(dt)
    if (drift) {
      other.place = { ...other.place, x: other.place.x + drift.x, z: other.place.z + drift.z }
      // the steps of its stumble begin from the place it is at
      if (npc.back) npc.back = { ...npc.back, start: { ...npc.back.start, x: npc.back.start.x + drift.x, z: npc.back.start.z + drift.z } }
    }
    // knocked out, its fall waiting for its clips (asked at its first blow taken): it stands, out, until they come; it strikes, walks and defends no more, and the tone goes at once
    if (npc.knockedWay && !fellNpc(other, npc)) {
      dropWork(other, npc)
      // a clip of its fall that failed is asked again, every so often, until it falls
      if (!npc.fallAsked && clock >= npc.fallAskedAt + CRIPPLED_EVERY) askFall(other, npc)
      loseTone(npc, dt)
      npc.fight?.step(dt, false)
      return
    }
    // down on the floor after a sweep, a shove or a knockout: nothing else until it is up again
    if (npc.down) {
      if (npc.groundKicked) {
        const place = { x: other.place.x, z: other.place.z }
        const going = stepGroundKicked(npc.groundKicked, place, dt)
        if (!going) npc.groundKicked = null
        // the place is where it stood, not where it lies: nobody is held off it until the body is up (`stepDown`), or the end of the reaction threw the body aside
        other.place = { ...other.place, x: place.x, z: place.z }
      }
      stepDown(other, npc, npc.down, dt)
      npc.fight?.step(dt, false)
      return
    }
    // a shove taken: its steps, its arms and trunk (`layerNpc`) until they are over
    if (npc.shoved) stepShoved(other, npc, npc.shoved, dt)
    stepKicks(other, npc, dt)
    const near = Math.hypot(player.x - other.place.x, player.z - other.place.z)
    // its fall's ground clips (seconds of solving, off the frame) are asked once the player squares up to it: in guard or kicking within `FALL_ASK_NEAR`
    if (near < FALL_ASK_NEAR && avatar && (avatar.fight.guarding || pure.isKickClip(avatar.fight.strike ?? ''))) {
      askGroinFall(other, npc)
      if (!npc.fallAsked) {
        askFall(other, npc)
        for (const { id, plan } of KICK_STEPS_AHEAD) npc.clips.want(id, plan)
      }
    }
    const bearing = bearingTo(other.place, player)
    const err = yawDelta(other.place.yaw, bearing) / DEG
    const noticing = near < NOTICE_DISTANCE
    // the head leads: to the player's eyes by the yaw and the pitch (the player's eyes against its own), as far as the neck, the head and a little of the trunk go
    const pitch = Math.atan2(-(playerEyeY - other.skeleton.measures.eyeHeight), Math.max(near, 0.05)) / DEG
    // stepping back, the look goes over the shoulder in each step (`glancingAt`) and returns to the player between them
    const glance = npc.back && !npc.shoved && glancingAt(npc.back.clip.plan, npc.back.t) ? npc.back.shoulder * GLANCE_YAW : null
    stepGaze(npc.gaze, glance !== null ? lookWanted(npc.range, glance, 0) : noticing ? lookWanted(npc.range, err, pitch) : { yaw: 0, pitch: 0 }, dt)
    // the body turns, by steps, only when the look is past what the head and the trunk reach, and stops when the head is back within its leftover of the front
    // in a fight it is the body that faces the player, at once (`pivotFor`: past 15 degrees, a pivot of a fighter about the middle of its base, one after the other past 100), whatever the head can reach
    // a slow turn that was on its way is let go at the yaw it has reached: the pivot goes on from there
    // (about to step with a kick it took, it neither starts a turn nor goes on with one)
    const stepping = !!npc.kicked?.step
    if (!stepping && npc.turn && !npc.turn.pivot && engagedOf(other, npc, bearing)) npc.turn = null
    // (a blow taken plays its track over the trunk and the arms for a second or more: the legs are the pivot's, so a body that took it turns while it plays; one that answers it does not)
    // (caught by a kick as it finished getting up, it does not turn either: the leg swept went off with the pivot, and snapped back out of it)
    const turns = noticing && !stepping && !(clock < npc.caughtUntil && pure.isKickClip(avatar?.fight.strike ?? ''))
    if (turns && !npc.turn && !npc.back && !npc.advance && !npc.attack && !reactions.get(other)?.defence && engagedOf(other, npc, bearing)) {
      const side = npc.casting.lead ?? 'L'
      const angle = pivotFor(err)
      if (angle !== 0) startRun(other, npc, `pivot:${angle}:${side}`, 'turn')
      npc.catching = false
    } else if (turns && !npc.turn && !npc.back && !npc.advance && !npc.hurt && !npc.attack && !reactions.has(other)) {
      const angle = turnFor(npc.range, err, npc.catching)
      npc.catching = angle !== 0
      if (angle !== 0) startRun(other, npc, `turn:${angle}`, 'turn')
    }
    if (!noticing) npc.catching = false
    for (const as of ['turn', 'back', 'advance'] as const) {
      const run = npc[as]
      if (!run || stepping) continue
      // (with a hurt leg the same steps take longer)
      run.t += dt * npc.limp.speed
      const plan = run.clip.plan
      const frame = pure.steppingFrameAt(plan, Math.min(run.t, plan.duration))
      const c = Math.cos(run.start.yaw)
      const s = Math.sin(run.start.yaw)
      other.place = { x: run.start.x + frame.x * c + frame.z * s, z: run.start.z - frame.x * s + frame.z * c, yaw: run.start.yaw + frame.yaw }
      if (!run.pivot && run.t >= Math.min(RUN_INTO, plan.duration)) npc.stanceWeight = 0
      if (run.t >= plan.duration) {
        npc[as] = null
        npc.steps += as === 'turn' ? 2 : plan.moves.length
        // a pivot ends on the fighter's stance: the body stands on it from here (the next pivot begins on it)
        if (run.pivot) {
          npc.stance ??= pure.createPose(other.skeleton)
          pure.samplePose(run.clip.compiled, plan.duration - 1e-6, npc.stance)
          npc.stanceWeight = 1
        }
      }
    }
    // out of the fight, the stance goes back to the rest's legs
    if (npc.stanceWeight > 0 && !npc.turn && !engagedOf(other, npc, bearing)) npc.stanceWeight = Math.max(0, npc.stanceWeight - dt / STANCE_BACK)
    if (!npc.hop.active) keepApart(other, dt)
    // the guard comes up when the body expects a blow, stays a while, goes down; half up while wary
    if (expectsBlow(other, npc, near, bearing)) npc.armedUntil = Math.max(npc.armedUntil, clock + 1.5)
    const level = clock < npc.armedUntil ? 1 : npc.wary > 0 ? WARY_LEVEL : 0
    npc.armed += (level - npc.armed) * (1 - Math.exp((-dt * 4.74) / GUARD_UP))
    if (npc.wary > 0 && !npc.hurt) npc.wary = Math.max(0, npc.wary - dt)
    if (npc.hurt) {
      npc.hurt.t += dt
      if (!npc.hurt.backed && npc.hurt.t >= BACK_AT && !npc.turn && !npc.back && !(isPressed(npc) && answersClose(other, npc)) && startRun(other, npc, `back:${npc.hurt.count}`, 'back')) npc.hurt.backed = true
      if (npc.hurt.t >= HAND_HELD + HAND_DOWN) {
        npc.hurt = null
        npc.hand.reset()
        npc.wary = WARY_FOR
      }
    }
    if (npc.after && clock >= npc.after.at) {
      const after = npc.after
      if (after.kind === 'counter' ? counter(other, npc, after.attack) : !npc.turn && !npc.back && !npc.advance && !(isPressed(npc) && answersClose(other, npc)) && startRun(other, npc, `back:${after.count}`, 'back')) npc.after = null
    }
    // the combination: the face blow a beat after the body blow's contact (`COMBO_DELAY`; the fighting layer chains it), let go if it cannot be thrown in time (hurt, turned away)
    if (npc.combo) {
      if (npc.hurt || clock > npc.combo.until) npc.combo = null
      else if (npc.combo.ready && clock >= npc.combo.at && Math.abs(err) <= COUNTER_ANGLE && throwOwn(other, npc, npc.combo.id, 'lead', 'head', true)) {
        combos++
        npc.combo = null
      }
    }
    // the low guard against the player's body blow it read: down after its reaction, held a little past the contact
    const lowWanted = clock >= npc.lowAt && clock < npc.lowUntil ? 1 : 0
    npc.low += (lowWanted - npc.low) * (1 - Math.exp((-dt * 3) / pure.interaction.duelMoveOf('block')))
    lead(other, npc, dt, err)
    // pressed against the player in a fight it may push it away (`pure.npcWantsShove`), and its palms arriving shoves it
    stepShoving(other, npc, near)
    weighShove(other, npc, near, err)
    weighHop(other, npc, near, err, dt)
    npc.fight?.step(dt, npc.turn !== null || npc.back !== null || npc.advance !== null)
  }

  /** Where on the floor the player and every body but `but` are: of one down or getting up, its hips, head and feet as drawn (its place is where it stood). */
  const floorSpotsBut = (but: readonly Other[]): FloorPlace[] => {
    const spots: FloorPlace[] = [playerPlace()]
    for (const body of [...others, ...(pair?.bodies ?? [])]) {
      if (but.includes(body)) continue
      if (!body.npc?.down) {
        spots.push(body.place)
        continue
      }
      const { yaw } = body.place
      spots.push({ ...drawnPlaceOf(body), yaw })
      const { index, reference } = body.skeleton
      const pelvis = index.get('pelvis')! * 3
      for (const id of LYING_ENDS) {
        const j = index.get(id)! * 3
        spots.push({ ...spotOf(body.place, body.posed.position[j]! - reference[pelvis]!, body.posed.position[j + 2]! - reference[pelvis + 2]!, { x: 0, z: 0 }), yaw })
      }
    }
    return spots
  }
  /** Free floor behind a body about, metres. */
  const hopRoomOf = (other: Other): number => freeBehindOf({ place: other.place, bodies: floorSpotsBut([other]), lets: roomLets })

  // ---- the grab: a body about has the player in its arms (`mannequin-player-clinch.ts`) --------------------------------------------------------------------------------------
  const clinched: PlayerClinch<Other> = createPlayerClinch<Other>({
    view: () => options.slot.view ?? null,
    around: () => floorSpotsBut(clinched.other ? [clinched.other] : []).slice(1),
    lets: (from, to) => roomLets(from, to),
  })
  /** The clock of the last pull of the player walking back. */
  let pulledAt = -Infinity
  const pairOf = (other: Other, me: MannequinAvatar): [ClinchBody, ClinchBody] => {
    const { x, z } = playerPlace()
    return [other, { skeleton: me.skeleton, place: { x, z, yaw: me.root.rotation.y } }]
  }
  /** Whether nothing else has the player's body: on its feet, and its own. */
  const isItsOwn = (me: MannequinAvatar): boolean =>
    !playerDown && !playerKnockedWay && !playerShoveFall && !playerStumble && !me.stumbling && !me.down && prone?.stance.active !== true && !running && !playerVitals.state.knockedOut
      && (options.host()?.seating?.current ?? null) === null && options.host()?.playerHeld?.() !== true
  /** And standing on both feet (in no kick), its hands free and whole: with a gun drawn or a hand gone it holds nobody. */
  const canBeHeld = (me: MannequinAvatar): boolean => isItsOwn(me) && !(me.fight.state === 'strike' && pure.isKickClip(me.fight.strike ?? '')) && me.kneeling === null && !me.crouched && me.air === null && options.slot.view?.armed !== true && (!playerWounds || hasHands(playerWounds.capabilities))
  /** The two, when `other` may take the player in its arms where they are; or null. */
  const grabbedBy = (other: Other, npc: Npc): [ClinchBody, ClinchBody] | null => {
    const me = avatar
    if (options.clinch === false || !me || clinched.other || !canBeHeld(me) || !options.slot.view?.moveBy || !hasHands(npc.limp.wounds.capabilities) || Math.abs(yawDelta(me.root.rotation.y, bearingTo(playerPlace(), other.place))) > HELD_FRONT) return null
    return pairOf(other, me)
  }
  const canGrabPlayer = (other: Other, npc: Npc): boolean => {
    const pair = grabbedBy(other, npc)
    return pair !== null && clinched.ready(...pair)
  }
  /** The clock of the last part of a posture solved: one a frame, whoever is near the player. */
  let solvedAt = -Infinity
  const solveGrab = (other: Other, npc: Npc): void => {
    const pair = solvedAt === clock ? null : grabbedBy(other, npc)
    if (!pair || clinched.ready(...pair)) return
    solvedAt = clock
    clinched.solve(...pair)
  }
  const grabPlayer = (other: Other, npc: Npc, me: MannequinAvatar): void => {
    pulledAt = clock
    // (a blow under way or waiting would come out inside the grab: the kick ends it before the arms are round, and still lands)
    me.fight.drop()
    forgetPressedKick()
    clinched.begin({ other, bodies: pairOf(other, me), shown: [other.shown, me.pose], tiredness: [npc.vitals.tiredness(), playerVitals.tiredness()], rolls: [roll(), roll(), roll(), roll()] })
    me.setClinch(clinched.source)
  }
  /** One frame of it, the player's body drawn: what takes one of the two out of it, its knee, its end. */
  const stepClinched = (dt: number): void => {
    const me = avatar
    const { other } = clinched
    const npc = other?.npc
    if (other && npc && me) {
      const isGone = npc.down !== null || npc.knockedWay !== null || npc.shoved !== null || running?.other === other || boutBodies.includes(other)
      if (isGone) clinched.lose('other')
      if (!isItsOwn(me)) clinched.lose('player')
      if (npc.hurt || npc.kicked || !canBeHeld(me) || !hasHands(npc.limp.wounds.capabilities)) clinched.letGo()
      if ((held.has('KeyS') || held.has('ArrowDown')) && clock - pulledAt > PULL_EVERY) pullFree()
    }
    const { knees, over } = clinched.settle(dt)
    if (other && npc) {
      for (const byPlayer of knees) {
        if (byPlayer) npcTakes(other, 'stomach', pure.BOUT_KNEE.clip, false)
        else {
          blows.landed(pure.BOUT_KNEE.clip, 'body', chestOf(playerPlace()), pure.BOUT_KNEE.force, { to: 'player' })
          playerTakes(other, 'stomach', pure.BOUT_KNEE.clip, false)
        }
      }
      if (over) npc.close = pure.closeStateActed(npc.close)
    }
    me?.setClinch(clinched.source)
  }
  const pullFree = (): void => {
    if (clinched.pull(playerVitals.tiredness())) pulledAt = clock
  }

  const isPressed = (npc: Npc): boolean => npc.close.close && npc.close.seconds >= PRESSED
  /** Whether a body right against the player is to hop out or grab it, now or in a moment (`weighHop`): it begins no step of its own before it. Able to do neither, it steps back. */
  const answersClose = (other: Other, npc: Npc): boolean => {
    const { close, vitals } = npc
    const distance = distanceOf(other)
    if (playerFloored() || distance > pure.CLOSE_QUARTERS.near || close.since < pure.CLOSE_QUARTERS.cooldown / 2) return false
    return canGrabPlayer(other, npc) || (pure.closeHopReady({ ...close, sinceHop: (close.sinceHop ?? Infinity) + pure.CLOSE_QUARTERS.cooldown / 2 }, vitals.tiredness()) && pure.closeHopOf({ distance, room: hopRoomOf(other), longest: pure.backHopLongestOf(other.skeleton.measures) }) > 0)
  }
  /** Whether the player's blow in flight goes at `other`. */
  const isStruckAt = (other: Other): boolean => {
    const fight = avatar?.fight
    const id = fight?.strike
    if (!fight || !id || toContactOf(fight) <= 0) return false
    // (pressed, its aim begins in the avatar's next frame)
    if (pure.isKickClip(id)) return (playerKickStarted === fight.started ? playerKick : pressedKick)?.other === other
    if (id === SHOVE_STRIKE) return (playerShove ?? pressedShove)?.other === other
    return targetOf(id, roundFor === fight.started ? playerStrike : pressedStrike) === other
  }
  /** Whether the body is taking a blow, its feet where they stand: one of the player is on its way, or it still answers the last one; battered, only the worst of the last one. Counts how long that has gone on. */
  const isTakingBlow = (other: Other, npc: Npc, dt: number): boolean => {
    const isUnderBlows = isStruckAt(other) || other.blows.playing > 0
    npc.spared = isUnderBlows ? 0 : npc.spared + dt
    if (isUnderBlows) npc.battered += dt
    else if (npc.spared >= SPARED) npc.battered = 0
    return clock - npc.struckAt < RECOIL || (isUnderBlows && npc.battered < BATTERED)
  }
  /** A body in the fight with the player right against it hops back out to its range, or takes it in its arms (`closeActionOf`). */
  const weighHop = (other: Other, npc: Npc, near: number, err: number, dt: number): void => {
    npc.close = pure.closeStateAfter({ state: npc.close, distance: near, dt })
    const isTaking = isTakingBlow(other, npc, dt)
    // (standing by a player that does not fight, or that is on the floor, is no pressing: counted from there, its first blow was answered three frames after it began)
    const isFighting = avatar !== null && avatar.fight.state !== 'off' && !playerFloored()
    if (!isFighting && npc.close.seconds > 0) npc.close = { ...npc.close, seconds: 0 }
    // (blow after blow keeps its guard from coming up, and it is in the fight all the same)
    const isInFight = isFighting && (npc.armed > 0.5 || npc.battered >= BATTERED)
    if (!npc.close.close || !avatar || !isInFight || Math.abs(err) > COUNTER_ANGLE) return
    // (every frame they are against each other, busy or not: a posture not solved yet is no grab)
    solveGrab(other, npc)
    const canGrab = canGrabPlayer(other, npc)
    const pressed = isPressed(npc)
    // a blow of its own on its way, a step, its wits gone or a blow of the player to take: it stays; in a defence or hurt too, unless it is pressed
    const answering = reactions.has(other) || npc.hurt !== null || npc.after !== null || npc.combo !== null || npc.low > 0.05 || other.blows.showing > 0 || avatar.fight.state === 'strike'
    const busy = npc.attack !== null || npc.kick !== null || npc.kicked !== null || npc.down !== null || npc.shoved !== null || npc.shoving !== null || npc.turn !== null || npc.hop.active || npc.back !== null || npc.advance !== null || npc.knockedWay !== null
      || npc.slip !== null || npc.check > 0.05 || npc.fight?.state === 'strike' || npc.vitals.state.stun > 0.5 || isTaking || (answering && !pressed)
    const action = closeMoveOf({ state: npc.close, distance: near, tiredness: npc.vitals.tiredness(), temperament: npc.casting.temperament, busy, skeleton: other.skeleton, room: () => hopRoomOf(other), canGrab: () => canGrab, roll })
    if (action.kind === 'none') return
    npc.close = pure.closeStateActed(npc.close, action.kind)
    if (answering) {
      npc.after = npc.combo = null
      other.carry.begin()
    }
    if (action.kind === 'hop') {
      // (`battered` goes on: hit all through the hop, it grabs as soon as the player is against it again, and not 2.25 s later)
      npc.hop.begin(other.shown, other.place, action.distance)
      // the hop is its way back from the blow that hurt it: no steps back after it, which the next blow would catch on their way
      if (npc.hurt) npc.hurt.backed = true
    } else {
      npc.hurt = null
      npc.battered = 0
      npc.hand.reset()
      reactions.delete(other)
      grabPlayer(other, npc, avatar)
    }
    engage(npc, 0)
  }

  /** A body stepping to `target`: the walk at the rate of its step, in place on its way. */
  const stepOther = (other: Other, target: FloorPlace, dt: number): boolean => {
    const limp = other.npc?.limp
    const { place, arrived, moved } = stepToward(other.place, target, dt * (limp?.speed ?? 1))
    other.place = place
    if (moved > 0 && dt > 0) {
      const walk = walkOf(other)
      const { duration } = walk.compiled.sequence
      other.walkTime += moved / (walk.speed * (limp?.strideOf(walk.compiled) ?? 1))
      if (!limp?.walk(walk.compiled, walk.speed * duration, other.walkTime / duration, other.pose)) pure.samplePose(walk.compiled, other.walkTime, other.pose)
    } else {
      other.pose.set(other.rest)
      limp?.stand(other.pose)
    }
    limp?.lay(other.pose, other.rest, 1)
    poseOther(other, 0, false, dt)
    return arrived
  }

  // ---- vitals in a fight (owner, 2026-12-19: "o mesmo comportamento com o jogador"): health, stamina, stun and the knockout, the player's and each body's ----------------------------
  let playerVitals = createFightVitals()
  let playerDown: (Down & { readonly from: Float64Array; begun: boolean; readonly handoff: { readonly from: 'all_fours' | null } | null; /** Going over from the seat: the pose it had there is in `from`. */ rolls?: boolean; /** Seconds it has lain waiting for the clips of its crawl. */ waited?: number; /** What the room was told of it before its rise was there (`tellPlayerDown`): until when it keeps the view down, the way and the body's yaw then. */ told?: { readonly until: number; readonly away: readonly [number, number]; readonly yaw: number; readonly blackout: boolean } }) | null = null
  /** The player's falls, rises and crawl being solved: how many are left. */
  let playerFallAsked = { left: 0 }
  /** From its own eyes the view turns with the body that rolls over to get up. */
  const riseView = createRiseView(() => options.slot.view ?? null)
  const riseCarry = createRiseCarry(() => options.slot.view ?? null)
  const playerFloor = createPlayerFloor({ skeleton: () => avatar?.skeleton ?? null, moveBy: (dx, dz) => options.slot.view?.moveBy?.(dx, dz) })
  // its falls carry its handedness and tiredness (`mannequin-fall-rise.ts`)
  const playerHandOf = (): pure.Handedness => pure.handednessOfLead(playerLead)
  const playerProneRise = (): string => pure.ground.firmRiseIdOf(PRONE_CLIPS.rise, playerHandOf() === 'left' ? 'l' : 'r')
  const playerRise = createPlayerFallRise({ handedness: playerHandOf, tiredness: () => playerVitals.tiredness() })
  /** The player's body on the floor under its keys, the movement keys held (its crawl goes while one is) and whether the key press of C that began a stance is still down (its release is kept from the room too). */
  let prone: ProneDriver | null = null
  const held = new Set<string>()
  let keptC = false
  /** The crouch the room had when C was last pressed with the player on its feet and not in the middle of a double press, and when that press was. */
  let crouchBefore = false
  let lastCAt = -Infinity
  /** The way the knockout blow threw the player (its body's frame: `pushOf`), while its fall waits for its clips. */
  let playerKnockedWay: readonly [number, number] | null = null
  let playerKnockedAt = 0
  /** The clock of the last blow thrown or taken by the player: the vitals show on the screen for `VITALS_SHOWN` after it. */
  let fightAt = -Infinity
  let knockouts = 0
  let playerKnockouts = 0
  const blows = createBlowSounds(() => options.host()?.bodySounds)
  const chestOf = (place: { readonly x: number; readonly z: number }): Vec3 => [place.x, CHEST_HEIGHT, place.z]
  const headOf = (other: Other): Vec3 => [other.place.x, other.skeleton.measures.stature * HEAD_SHARE, other.place.z]
  const toContactOf = (fight: Fight): number => (fight.timeline ? fight.timeline.times.contact - fight.timeline.times.start - fight.timeline.time : 0)
  /** Where the player's blow `id` is at its contact (world): its fist or its foot as drawn; the shove, and a body not drawn, at the chest of `other` (else of the player). */
  const strikingPointOf = (id: string, other: Other | null): Vec3 => {
    const me = avatar
    const hand = me?.fight.fistOf(id)?.hand
    const leg = me?.fight.footOf(id)?.leg
    const joint = me && (hand ? me.skeleton.index.get(`wrist${hand}`) : leg ? me.skeleton.index.get(`toes${leg}`) : undefined)
    if (!me || typeof joint !== 'number') return chestOf(other?.place ?? playerPlace())
    const out = new Float64Array(3)
    toWorld(playerTarget(me).frame, me.drawn.position.subarray(joint * 3, joint * 3 + 3), out)
    return [out[0]!, out[1]!, out[2]!]
  }
  /** The force of blow `id` (0 to 1): the bout's (`pure.BOUT_MOVES`, by its clip), a kick's by its kind; a blow thrown short, with less than its `room`, lands with less (`pure.shortForceOf`). */
  const forceOf = (id: string, room = 1): number => {
    const kick = pure.kickOfClip(id)
    if (kick) return KICK_FORCE[kick.kind]
    return (pure.BOUT_MOVES.find((move) => move.clip === id)?.force ?? 0.6) * pure.shortForceOf(room)
  }
  const zoneOfKick = (target: pure.KickTarget): FightZone => (target === 'trunk' ? 'stomach' : target === 'ribs' ? 'ribs' : 'thigh')
  /** The way from `from` to `to` on the floor, unit (world). */
  const wayOf = (from: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }): readonly [number, number] => {
    const dx = to.x - from.x
    const dz = to.z - from.z
    const length = Math.hypot(dx, dz) || 1
    return [dx / length, dz / length]
  }
  /** A world way in the frame of a body facing `yaw` (x its left, z its front: the generic fall's `direction`). */
  const bodyWayOf = (way: readonly [number, number], yaw: number): readonly [number, number] => {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    return [way[0] * c - way[1] * s, way[0] * s + way[1] * c]
  }
  /**
   * The way blow `id` thrown with `hand` (or leg) throws the body it fells, in that body's frame, as the bout has it (`pure.boutPushOf`: a cross or a jab backwards, a hook to the side); a blow the
   * bout does not know, or no hand, throws it along `away` (world) from the one who threw it.
   */
  const pushOf = (id: string, hand: 'L' | 'R' | undefined, away: readonly [number, number], yaw: number): readonly [number, number] => {
    const move = pure.BOUT_MOVES.find((entry) => entry.clip === id || id.startsWith(`${entry.clip}_`))
    return move && hand ? pure.boutPushOf(move, hand) : bodyWayOf(away, yaw)
  }
  /** Where a blow of `zone` thrown with `hand` at no region of the aim lands: the ribs on the side of the body that faces it, also from behind. */
  const placeOfZone = (other: Other, zone: FightZone, hand: 'L' | 'R' = 'R'): string =>
    zone === 'ribs' ? pure.bodyBlowPlaceOf('ribs', avatar ? facingSideOf(frontOn(avatar, other), hand, other.place.yaw) : 1) : zone
  /** A blow of the player on `other` landed (`blocked`: on its guard), at `region` when it was thrown at one: its vitals take it by the zone, its wounds by the region; a knockout throws it the way the blow pushes (`pushOf`). */
  const npcTakes = (other: Other, zone: FightZone, id: string, blocked: boolean, hand?: 'L' | 'R', region?: pure.AimRegion): void => {
    const npc = other.npc
    fightAt = clock
    blows.landed(id, zone === 'head' ? 'head' : 'body', strikingPointOf(id, other), forceOf(id, avatar?.strikeRoom), { from: 'player', blocked })
    if (!npc || npc.down || npc.vitals.state.knockedOut) return
    // (a leg's is told by `legHurt`, which knows the leg and where on it)
    const isLeg = region ? pure.punchAnswerOf(region) === 'leg' : zone === 'thigh'
    if (!blocked && !isLeg) npc.limp.wounds.blow(region ?? placeOfZone(other, zone, hand), forceOf(id, avatar?.strikeRoom))
    if (!npc.fallAsked) askFall(other, npc)
    if (!npc.vitals.take({ zone, force: forceOf(id, avatar?.strikeRoom), blocked }).knockout) return
    knockouts++
    npc.knockedWay = pushOf(id, hand, wayOf(playerPlace(), other.place), other.place.yaw)
    npc.knockedAt = clock
    fellNpc(other, npc)
  }
  /** Blow `id` of the player thrown with `hand` touched `other` on `region`, `stopped` by its guard or not: the body gives from this frame on, whatever it is doing (`pure.blowReactionOf`). */
  const reactToBlow = (other: Other, id: string, region: pure.BlowReactionRegion, stopped: boolean, hand = avatar?.fight.fistOf(id)?.hand ?? 'R'): void => {
    const away = bodyWayOf(wayOf(playerPlace(), other.place), other.place.yaw)
    // the bodies face each other: the guard's arm that meets the fist is the other one (`landingOn`)
    const guard = stopped ? (hand === 'R' ? 'L' : 'R') : null
    other.carry.begin()
    if (other.npc) other.npc.struckAt = clock
    other.blows.add(pure.blowReactionOf({ region, force: forceOf(id, avatar?.strikeRoom), away, push: pure.strikePushOf(id, hand), guard, mass: other.skeleton.measures.mass }))
  }
  // a body knocked out loses its tone (`mannequin-fall-rise.ts`)
  const loseTone = (npc: Npc, dt?: number): void => loseToneOf(npc, dt)
  /** A fall of a body of the room as it takes it: its handedness (its guard's lead) and its tiredness (`mannequin-fall-rise.ts`). */
  const npcHandOf = (npc: Npc): pure.Handedness => pure.handednessOfLead(npc.casting.lead ?? 'L')
  const npcFallOf = (npc: Npc, request: pure.FallRequest): pure.FallRequest => handedFallOf(request, npcHandOf(npc), npc.vitals.tiredness())
  /** A body knocked out falls (the knockout's clips to the side the blow threw it), once the fall's own clips are there (its one-leg rise may come by the rise); true when it went down. */
  const fellNpc = (other: Other, npc: Npc): boolean => {
    const way = npc.knockedWay
    const ready = way && knockoutReadinessOf(other.skeleton, way, npcHandOf(npc), npc.knockedAt)
    if (!way || !ready) return false
    const request: pure.FallRequest = { direction: way, cause: 'knockout', energy: 1 }
    const seed = seedOf(other.body.id, request)
    const handed = npcFallOf(npc, request)
    const plan = pure.fallOf(other.skeleton, fallRequestFor(handed, ready), seed)
    if (!plan) return false
    npc.knockedWay = null
    npc.down = { phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed, ...pendingOf(handed, ready) }
    loseTone(npc)
    dropWork(other, npc)
    return true
  }
  // ---- the shove (owner, 2026-12-20: "uma tecla nova de empurrar e a queda por empurrão"): `mannequin-shove.ts` reads the numbers, these are the bodies' answers ----------------------------------
  const shoveCount = { thrown: 0, landed: 0, staggered: 0, resisted: 0, felled: 0, atPlayer: 0, playerStaggered: 0, playerResisted: 0, playerFelled: 0, byNpc: 0 }
  /** The player walking or running into a body about: both answer as a walker of the street does (`mannequin-room-bump.ts`). */
  const roomBumper = createRoomBumper(SEPARATION)
  const roomBumps: { readonly id: string; readonly player: pure.BumpKind | null; readonly body: pure.BumpKind; readonly closing: number }[] = []
  let roomShrugs = 0
  type PlayerShove = { readonly impulse: number; readonly other: Other | null; readonly lock: ShoveLock<Other> | null }
  /** The player's shove thrown last (its impulse) while its palms are on their way, and an impulse a script gives the next one. */
  let playerShove: PlayerShove | null = null
  /** The shove pressed last (thrown at once, or kept until the blow playing lands): it is `playerShove` once it begins. */
  let pressedShove: PlayerShove | null = null
  /** Where the shove thrown last goes, kept after its palms arrived (they stay there as the arms come back), and that they arrived this frame: answered once the arms are laid (`shoveAimOf`). */
  let shoveLock: ShoveLock<Other> | null = null
  let shoveLanding = false
  /** Who the shove thrown last went to: the palms stay out of it as it falls away from them. */
  let shovedLast: Other | null = null
  const shoveAims = createShoveAim<Other>()
  /** The place the aim gives the shove as it is pressed (`ShoveLock`), along the line of the view's crosshair as a kick (`lockKick`); null with nobody there or before its clip is. */
  const lockShove = (risen: boolean): ShoveLock<Other> | null => {
    const me = avatar
    const host = options.host()
    const body = shoveTarget()
    const contactPose = me?.fight.contactPoseOf(SHOVE_STRIKE)
    if (!me || !host || !body || !contactPose) return null
    const { look, front } = aimAt(me, host, body)
    return shoveAims[risen ? 'risen' : 'lock']({ skeleton: me.skeleton, contactPose, body, eye: AIM_WORLD, look, front, next: (dt) => nextPosed(body, dt) })
  }
  /** The aim of the shove as it begins: both palms taken to the place, and their arrival answered once they are there. */
  const shoveAimOf = (): StrikeAim | null => {
    const lock = (shoveLock = playerShove?.lock ?? null)
    shoveLanding = false
    if (!lock) return null
    // (the body it goes to: the head keeps out of it as the player leans in)
    const point = (out: Float64Array): boolean => {
      out[0] = lock.body.place.x
      out[2] = lock.body.place.z
      return true
    }
    return Object.assign(point, { lay: shoveLayOf(lock) })
  }
  /** The shove down at the region of `lock`, `point` its aim: both palms taken there with the body gone down for it. */
  const shoveDownOf = (me: MannequinAvatar, lock: PunchLock<Other>, point: StrikeAim): Pick<StrikeAim, 'lay'> => {
    const contactPose = me.fight.contactPoseOf(SHOVE_STRIKE)
    if (!contactPose) return {}
    shoveLock = shoveAims.down({ skeleton: me.skeleton, contactPose, body: lock.body, place: pure.pushPlaceOf(lock.region), point, posed: () => metPosed(lock), next: (dt) => nextPosed(lock.body, dt) })
    return { lay: shoveLayOf(shoveLock) }
  }
  /** `body` as this frame draws it, `dt` seconds on: on its way up or down it moves after the player does. */
  const nextPosed = (body: Other, dt: number): pure.PosedSkeleton => {
    const down = body.npc?.down
    const kicked = body.npc?.groundKicked ?? null
    return down && (down.phase === 'rise' || down.again || kicked) ? risenAt(body.skeleton, down, dt, kicked, 1) : body.posed
  }
  /** `ShoveLock.lay` of `lock`, the palms' arrival answered once they are there. */
  const shoveLayOf =
    (lock: ShoveLock<Other>): NonNullable<StrikeAim['lay']> =>
    (pose, stand, stands, weight, toContact, dt) => {
      const unlaid = shoveLanding && lock.onSkin ? pose.slice() : null
      const short = lock.lay(pose, stand, stands, weight, toContact, dt)
      if (shoveLanding) {
        shoveLanding = false
        shoveLanded()
        // the body answers in this very frame: the palms are laid again on it as it is drawn, not in it
        if (unlaid) {
          const laid = pose.slice()
          pose.set(unlaid)
          // (gone from under them faster than the arms follow, they stay where they landed)
          if (lock.lay(pose, stand, stands, weight, Math.min(toContact, -dt), dt) > short + PALM_PLANNED) pose.set(laid)
        }
      }
      return short
    }
  let shoveOverride: number | null = null
  /** The impulse a script gives the next shove of a body at the player (`shoveFrom`), else its own (`pure.SHOVE_NPC.impulse`). */
  let ownImpulse: number | null = null
  /** What a body was doing when it is shoved goes: it answers the push. */
  const dropWork = (other: Other, npc: Npc): void => {
    npc.hurt = null
    npc.kicked = null
    npc.turn = null
    npc.back = null
    npc.advance = null
    npc.attack = null
    npc.kick = null
    npc.after = null
    npc.combo = null
    npc.shoving = null
    npc.shoved = null
    reactions.delete(other)
  }
  /** A body of the area takes a shove of `impulse` (N s) thrown along `away` (world, unit): it stands firm, stumbles in steps or goes down, by how it stands (guard, on one leg, turned away, tired). */
  const shoveNpc = (other: Other, npc: Npc, away: readonly [number, number], impulse: number): void => {
    if (npc.down || npc.knockedWay || npc.vitals.state.knockedOut) return
    if (!npc.fallAsked) askFall(other, npc)
    const direction = wayInFrame(away, other.place.yaw)
    const energy = pure.shoveEnergyOf(impulse, other.skeleton.measures.mass)
    const balance = shoveBalanceOf({ guarding: npc.armed > 0.5, onOneLeg: npc.kick !== null || npc.check > 0.3, turnedAway: direction[1] > 0.5, tiredness: npc.vitals.tiredness() })
    let outcome = pure.shoveOutcomeOf(energy, direction, balance)
    dropWork(other, npc)
    engage(npc, 0)
    npc.armedUntil = clock + 3
    if (outcome.kind === 'fall') {
      const request: pure.FallRequest = { direction, cause: 'shove', energy, balance }
      const ready = felledReadinessOf(other, npc, 'shove', outcome.side)
      const seed = ready ? seedOf(other.body.id, request) : 0
      const plan = ready ? pure.fallOf(other.skeleton, fallRequestFor(npcFallOf(npc, request), ready), seed) : null
      if (plan) {
        shoveCount.felled++
        npc.down = { phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed, ...pendingOf(npcFallOf(npc, request), ready) }
        npc.check = 0
        npc.stanceWeight = 0
        // stood up by this very shove with its legs still bent, it goes down from where its hips are: the fall of a body standing drew it up to its whole height first, 20 cm in three frames, against the palms
        if (stillBent(other)) downAgain(other, npc, 'shove', null, true)
        return
      }
      // its fall's clips are not there yet: it stumbles as far as a body goes
      outcome = { ...outcome, kind: 'stagger', steps: pure.SHOVE_RULES.maxSteps }
    }
    if (outcome.kind === 'resist') {
      shoveCount.resisted++
      npc.shoved = { t: 0, recovery: null, outcome, clip: null, started: true }
      return
    }
    const recovery = pure.shoveRecoveryOf(direction, outcome)
    if (!recovery) return
    const sector = pure.shoveSectorOf(direction)
    const id = shovePlanIdOf(sector, outcome.steps)
    const plan = shovePlanOf(sector, outcome.steps)
    npc.clips.want(id, plan)
    shoveCount.staggered++
    npc.shoved = { t: 0, recovery, outcome, clip: { id, plan }, started: false }
  }
  /** One frame of a body that took a shove: its steps start once their clip is solved (given up after `SHOVE_CLIP_WAIT` s), it ends when the layer and the steps are over. */
  const stepShoved = (other: Other, npc: Npc, shoved: Shoved, dt: number): void => {
    shoved.t += dt
    if (!shoved.started && shoved.clip) {
      // a body waiting for the steps of its stumble gets its clip solved faster than the frame's share (one push, a few milliseconds)
      for (let k = 0; k < SHOVE_CLIP_SAMPLES && npc.clips.clip(shoved.clip.id) === null && npc.clips.work(); k++);
      if (startRun(other, npc, shoved.clip.id, 'back')) shoved.started = true
      else if (shoved.t >= SHOVE_CLIP_WAIT) shoved.started = true
    }
    const end = shoved.recovery ? shoved.recovery.end : shoved.twist ? shoved.twist.seconds : pure.SHOVE_RULES.resistSeconds
    if (shoved.t >= end && !npc.back) {
      npc.shoved = null
      // a jolt of a bump is walked through: no guard raised for it
      if (shoved.twist) return
      npc.wary = WARY_FOR
      npc.armedUntil = clock + 2
    }
  }
  /**
   * A body of the area bumped by the player (`mannequin-room-bump.ts`): what the SDK made of it (`reaction` of `pure.bumpOf`) as a walker of the street plays it: a jolt of the trunk, the shove's
   * steps with the bump's chest and arms (`pure.staggerOf`), or the bump's fall. Only a stumble or a fall drops what it was doing; the jolt is laid over it. False when it cannot take a bump now
   * (down, knocked out, stumbling): the bump is then nobody's.
   */
  const bumpNpc = (other: Other, npc: Npc, reaction: pure.BumpReaction): boolean => {
    const { outcome, request } = reaction
    if (npc.down || npc.knockedWay || npc.shoved || npc.vitals.state.knockedOut) return false
    // a body bumped gets its fall's clips asked (as a shoved one does), even for a bump it shrugs off: the next may fell it
    if (!npc.fallAsked) askFall(other, npc)
    if (outcome.kind === 'none') return true
    if (outcome.kind !== 'twist') dropWork(other, npc)
    else npc.turn = null
    const shoveOutcome: pure.ShoveOutcome = { kind: outcome.kind === 'twist' ? 'resist' : outcome.kind, ratio: outcome.ratio, margin: outcome.margin, steps: outcome.steps, hard: outcome.hard, side: outcome.side }
    // the fall as every fall of a body of the room: its handedness and tiredness, seeded by who fell (`npcFallOf`, `seedOf`)
    // (a bump has its stumble to give meanwhile: it fells once the rise is there too, asked for here)
    if (outcome.kind === 'fall') askGroundClips(other.skeleton, pure.fallClipIdsOf('bump', outcome.side), () => undefined, () => undefined)
    const ready = outcome.kind === 'fall' && pure.fallReady(other.skeleton, 'bump', outcome.side) ? fallReadinessOf(other.skeleton, 'bump', outcome.side, npcHandOf(npc)) : null
    if (ready) {
      const seed = seedOf(other.body.id, request)
      const plan = pure.fallOf(other.skeleton, fallRequestFor(npcFallOf(npc, request), ready), seed)
      if (plan) {
        npc.down = { phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed, ...pendingOf(npcFallOf(npc, request), ready) }
        return true
      }
    }
    const stagger = outcome.kind === 'fall' ? null : pure.staggerOf(request)
    if (stagger?.twist) {
      npc.shoved = { t: 0, recovery: null, outcome: shoveOutcome, clip: null, started: true, twist: stagger.twist }
      return true
    }
    // its fall's clips are not there yet: it stumbles as far as a body goes, the bump's chest and arms over the shove's steps (as a walker of the street does)
    const steps = outcome.kind === 'fall' ? pure.shoveRecoveryOf(request.direction, { ...shoveOutcome, kind: 'stagger', steps: pure.SHOVE_RULES.maxSteps }) : null
    const recovery = steps ? pure.bumpRecoveryOf(steps, request.direction, outcome) : stagger?.recovery
    if (!recovery) return true
    const sector = pure.shoveSectorOf(request.direction)
    const id = shovePlanIdOf(sector, recovery.count)
    const plan = shovePlanOf(sector, recovery.count)
    npc.clips.want(id, plan)
    npc.shoved = { t: 0, recovery, outcome: { ...shoveOutcome, kind: 'stagger', steps: recovery.count }, clip: { id, plan }, started: false }
    return true
  }
  /** The palms arrived on `region` of a body on the floor: pressed down and slid along a little, it answers with the part shoved; a push takes no health. */
  const shoveLying = (other: Other, region: pure.AimRegion): void => {
    if (!other.npc) return
    shoveCount.landed++
    lastHit = nameOf(other.body)
    blows.landed(SHOVE_STRIKE, 'body', strikingPointOf(SHOVE_STRIKE, other), forceOf(SHOVE_STRIKE), { from: 'player' })
    const { x, z } = playerPlace()
    const { skeleton, posed, place } = other
    downAgain(other, other.npc, 'shove', groundKickedOf(groundReactionOf(region), { skeleton, posed, ...place }, x, z, SHOVE_SLIDE))
  }
  /** The player's palms arrived: the body they went to takes the shove when they are on it (`KICK_CONTACT`). */
  const shoveLanded = (): void => {
    const shove = playerShove
    playerShove = null
    if (!shove || !avatar) return
    // down on a body on the floor or getting up it is a shove with a palm on its skin, wherever that body went since the press
    const lock = !shove.lock && playerStrike?.id === SHOVE_STRIKE ? playerStrike.lock : null
    if ((lock || shoveLock?.onSkin) && (shoveLock?.gap ?? Infinity) > PALMS_ON) return
    if (lock && isLow(lock.body) && !isRising(lock.body)) return shoveLying(lock.body, lock.region)
    const bodies = others.filter((other) => other.npc && !isLow(other))
    const found = shove.lock ? shove.lock.body : (lock?.body ?? reachBodyOf(bodies, SHOVE_REACH, (SHOVE_CONE * Math.PI) / 180))
    if (strikeStreet(SHOVE_STRIKE, SHOVE_REACH, (SHOVE_CONE * Math.PI) / 180, shoveBlowOf(shove.impulse), found ? distanceOf(found) : Infinity, () => shoveCount.landed++)) return
    if (!found?.npc || (found.npc.down && !isRising(found)) || (shove.lock && shove.lock.gap > KICK_CONTACT)) return
    shoveCount.landed++
    lastHit = nameOf(found.body)
    blows.landed(SHOVE_STRIKE, 'body', strikingPointOf(SHOVE_STRIKE, found), forceOf(SHOVE_STRIKE), { from: 'player' })
    if (isNearlyUp(found)) standUp(found)
    if (isRising(found)) {
      shoveCount.felled++
      downAgain(found, found.npc, 'shove', null)
      return
    }
    shoveNpc(found, found.npc, wayOf(playerPlace(), found.place), shove.impulse)
  }
  const shove = (shoveOptions: { readonly impulse?: number } = {}): boolean => {
    const me = avatar
    if (!active || !me || playerVitals.state.knockedOut || playerDown || playerShoveFall || prone?.stance.active || !playerVitals.canAfford('punch')) return false
    if (clinched.press('shove')) return true
    shoveOverride = shoveOptions.impulse ?? null
    const thrown = me.strike(SHOVE_STRIKE) !== null
    shoveOverride = null
    return thrown
  }
  /** A body of the fight shoves the player (its two palms arrived): it stumbles, stands firm or goes down (`playerShoved`). */
  const shoveOwn = (other: Other, npc: Npc): boolean => {
    const fight = fightOf(other, npc)
    // both palms push: with an arm that cannot, it kicks, or does not
    if (!npc.hands.both) return kickInstead(other, npc)
    if (!avatar || playerSpared() || playerVitals.state.knockedOut || (playerFloored() && !playerRising()) || (fight.state === 'strike') || fight.press(SHOVE_STRIKE) === null) return false
    npc.vitals.spend('punch')
    npc.shoving = { contact: false, at: clock }
    npc.lastShove = clock
    npc.armedUntil = clock + 3
    shoveCount.byNpc++
    return true
  }
  /** Busy for a bump: a body doing something of its own now (a blow, a kick, one taken, down, stumbling, shoving, reacting). One turning on its feet still takes a bump, which ends the turn (`bumpNpc`): it turns as it notices a player running up from behind. */
  const npcBumpBusy = (other: Other, npc: Npc): boolean =>
    npc.attack !== null || npc.kick !== null || npc.hurt !== null || npc.kicked !== null || npc.down !== null || npc.shoved !== null || npc.shoving !== null || reactions.has(other)
  /** Busy for all else: as `npcBumpBusy`, or turning on its feet; it does not start a shove. */
  const npcBusy = (other: Other, npc: Npc): boolean => npcBumpBusy(other, npc) || npc.turn !== null || npc.hop.active
  /** A body in the fight weighs a shove at the player pressed against it, once every `SHOVE_EVERY` s (`pure.npcWantsShove`). */
  const weighShove = (other: Other, npc: Npc, near: number, err: number): void => {
    if (clock < npc.shoveNext) return
    npc.shoveNext = clock + SHOVE_EVERY
    const temperament = npc.casting.temperament
    const inFight = clock < npc.engagedUntil || npc.armed > 0.5
    if (!inFight || !avatar) return
    const busy = npcBusy(other, npc)
    if (pure.npcWantsShove({ distance: near, bearing: err, busy, since: clock - npc.lastShove, canAfford: npc.vitals.canAfford('punch'), roll: roll(), temperament: temperament === 'untrained' ? 'untrained' : temperament === 'fighter' ? 'fighter' : 'other' })) shoveOwn(other, npc)
  }
  /** The palms of a body's own shove arrived: the player is shoved if it is still within reach; a shove that never arrives (the clip over) is let go. */
  const stepShoving = (other: Other, npc: Npc, near: number): void => {
    const shoving = npc.shoving
    if (!shoving) return
    if (shoving.contact) {
      npc.shoving = null
      if (!npc.hands.both) return
      const impulse = ownImpulse ?? shoveImpulseOf(npc.casting.temperament === 'untrained' ? 'untrained' : 'fighter', 1 - npc.vitals.tiredness())
      ownImpulse = null
      // (one getting up is where it is drawn, off its place)
      const drawn = avatar && playerRising() ? drawnPlaceOf(playerBodyOf(avatar)) : null
      if ((drawn ? Math.hypot(drawn.x - other.place.x, drawn.z - other.place.z) : near) <= SHOVE_REACH) playerShoved(other, impulse)
    } else if (clock - shoving.at > 2) npc.shoving = null
  }
  const askFallsOfPlayer = (skeleton: pure.Skeleton, rises?: boolean): void => {
    const asked = (playerFallAsked = { left: 0 })
    // (under its own keys on the floor, it crawls and gets up at once: those are there before)
    const own = [...PRONE_PRESS_CLIPS, playerProneRise(), PRONE_CLIPS.crawl, ROLL_FROM_SEAT.up]
    const count = askFallClips(skeleton, () => undefined, () => void asked.left--, playerRise.clipIds(), own, rises)
    // (one may be over already)
    asked.left += count
  }
  /** The player's falls, its rises and its crawl: those not solved yet, asked for again after a failure (not while any is still on its way). */
  const askPlayerFall = (rises?: boolean): void => {
    const me = avatar
    if (me && playerFallAsked.left === 0) askFallsOfPlayer(me.skeleton, rises)
  }
  /** A blow of `from` reached the player (`blocked`: on its guard): its vitals take it; a knockout lays it down. */
  const playerTakes = (from: Other, zone: FightZone, id: string, blocked: boolean, hand?: 'L' | 'R', room = 1): void => {
    fightAt = clock
    if (from !== clinched.other) clinched.letGo()
    const out = playerVitals.state.knockedOut
    const low = playerFloored()
    if (out && !low) return
    askPlayerFall()
    if (blocked) playerVitals.spend('block')
    // (out cold it takes no more, as a body on the floor: `groundKickResultOf`)
    const knockout = !out && playerVitals.take({ zone, force: forceOf(id, room), blocked }).knockout !== null
    if (knockout) playerKnockouts++
    // lying by its own keys, a knockout lays it out as one standing
    if (low && !(knockout && !playerDown && !playerRising())) {
      if (knockout) avatar?.fight.guard(false)
      playerDownAgain(from.place, knockout || out ? 'knockout' : 'shove', zone === 'head' ? 'head' : 'ribs', pure.isKickClip(id) ? pure.GROUND_KICK.push[zone === 'head' ? 'head' : 'ribs'] : 0)
      return
    }
    if (!knockout) return
    playerKnockedWay = pushOf(id, hand, wayOf(from.place, playerPlace()), avatar?.root.rotation.y ?? 0)
    playerKnockedAt = clock
    // the tone goes: the guard drops (its fall's motion lets the arms fall from where they were)
    avatar?.fight.guard(false)
    if (!fellPlayer()) holdPlayer()
  }
  /** The player out, its fall waiting for its clips: it walks, strikes and guards no more, and what it was throwing is dropped (`fellPlayer` lets it all go). */
  const holdPlayer = (): void => {
    const me = avatar
    if (!me || me.limp) return
    me.setLimp(true)
    endAction()
    pending = null
    playerShove = pressedShove = shoveLock = null
    shoveLanding = false
    // the room walks a body by `prone()` at its speed: none, with the eye where it is
    const now = me.prone()
    me.setProne(now ? { ...now, speed: 0 } : { speed: 0, eye: me.skeleton.measures.eyeHeight, depth: 0, crouched: me.locomotion.id.startsWith('crouch') })
  }
  /** Gone back down once, the player is let get up: the bodies about begin no blow at it until it is on its feet, and then wait as before any first blow (`leadWaitOf`). */
  const playerSpared = (): boolean => playerDown?.again !== undefined
  /** The room's view of the player down in `down`, from where its fall is: it stays down while the body gets up, and rises (`ROOM_RISE`) with its last part. With its rise not there yet it is told again (`keepPlayerDown`). */
  const tellPlayerDown = (me: MannequinAvatar, down: NonNullable<typeof playerDown>, away: readonly [number, number], blackout: boolean, longer = false): void => {
    const { plan, phase, t } = down
    const known = phase === 'rise' || (!down.pending && pure.ground.groundKeysReady(me.skeleton, plan.up))
    const lies = phase === 'fall' ? Math.max(0, downClipOf(me.skeleton, plan.down).animation.duration / plan.rate - t) + plan.lie : phase === 'lie' ? Math.max(0, plan.lie - t) : 0
    const lieSeconds = lies + (known ? Math.max(0, downClipOf(me.skeleton, plan.up).animation.duration - ROOM_RISE) : VIEW_LIES_ON)
    if (known) delete down.told
    else down.told = { until: clock + lieSeconds, away, yaw: me.root.rotation.y, blackout }
    options.slot.knocked?.({ away: [away[0], 0, away[1]], lieSeconds, blackout, ...(longer ? { longer } : {}) })
  }
  /** The room's view kept down while the player lies waiting for its rise, and told how long that takes as it begins. */
  const keepPlayerDown = (me: MannequinAvatar, down: NonNullable<typeof playerDown>): void => {
    const { told } = down
    if (!told || (down.phase !== 'rise' && clock < told.until - VIEW_LIES_ON / 2)) return
    // the way it fell as the body has it now: turned meanwhile, the view does not roll over to its other side
    const turned = me.root.rotation.y - told.yaw
    const [x, z] = told.away
    tellPlayerDown(me, down, [x * Math.cos(turned) + z * Math.sin(turned), z * Math.cos(turned) - x * Math.sin(turned)], told.blackout, true)
  }
  /** The player struck low by who stands at `from`, as `downAgain` has a body about: getting up it goes back down from the pose it has, else it only takes the reaction on `region`. */
  const playerDownAgain = (from: { readonly x: number; readonly z: number }, cause: pure.FallCause, region: pure.GroundBlowRegion, push: number): void => {
    const me = avatar
    if (!me) return
    const body = playerBodyOf(me)
    const { x, z, yaw } = body.place
    const kicked = groundKickedOf(region, { ...body, x, z, yaw }, from.x, from.z, push)
    const away = wayOf(from, body.place)
    const again = isRising(body) && !playerSpared()
      ? fellAgainOf(body, {
          down: playerDown ?? { plan: { request: { cause: 'shove' } } },
          cause,
          away,
          handedness: playerHandOf(),
          least: DOWN_BLEND,
          requestOf: (request) => handedFallOf(request, playerHandOf(), playerVitals.tiredness()),
          seedOf: (request) => seedOf('player', request),
          clipOf: downClipOf,
        })
      : null
    if (again) {
      const { plan } = again.down
      riseView.fall(again.place.yaw - yaw)
      riseCarry.fall(again.place.x - x, again.place.z - z)
      prone?.reset()
      playerFloor.reset()
      playerDown = { ...again.down, ...(cause === 'knockout' ? { plan: { ...plan, lie: pure.KNOCKOUT_LIE, request: { ...plan.request, cause } } } : {}), begun: true, handoff: null }
      me.setStumble(null)
      me.setDown(playerFloor.over(playerDownSource))
      tellPlayerDown(me, playerDown, away, cause === 'knockout')
      playerFloor.strike({ ...kicked, t: RECOIL_SHOWN, held: true })
      return
    }
    playerFloor.strike(kicked)
    if (cause !== 'knockout' || !playerDown || playerDown.plan.request.cause === 'knockout') return
    // (lying on for its rise, its lie is over: it is out from now on)
    const lies = playerDown.waits !== undefined ? playerDown.t + pure.KNOCKOUT_LIE : Math.max(playerDown.plan.lie, pure.KNOCKOUT_LIE)
    delete playerDown.waits
    playerDown.plan = { ...playerDown.plan, lie: lies, request: { ...playerDown.plan.request, cause } }
    tellPlayerDown(me, playerDown, away, true)
  }
  /** The player nearly up is on its feet from the blow that lands on it now, where it is drawn (`standUp`): it answers as standing. */
  const standPlayer = (): void => {
    const me = avatar
    if (!me || !playerRising() || !isNearlyUp(playerBodyOf(me))) return
    const turned = pure.turnedInClipOf(me.skeleton, me.pose, me.drawn)
    const keyed = playerDown === null
    playerDown = null
    prone?.reset()
    playerFloor.reset()
    riseCarry.reset()
    if (playerVitals.state.knockedOut) playerVitals.wake()
    const left = keyed ? 0 : riseView.stand(turned)
    if (Math.abs(left) > 1e-6 && thirdFree?.turned(left)) me.root.rotation.y += left
    if (keyed) me.pose[0] = me.pose[2] = 0
    me.setDown(prone ? playerFloor.over(prone.source) : null)
    me.riseInto(INTO_FEET)
    options.slot.stood?.()
  }
  /** A fall's way in the frame the body falls in: taken out of a clinch it still turns back to the room's way as it goes down, and falls along `away` (world) all the same. */
  const fallWayOf = (way: readonly [number, number], away: readonly [number, number], yaw: number): readonly [number, number] => (clinched.turned === 0 ? way : wayInFrame(away, yaw - clinched.turned))
  /** The player knocked out falls (once its clips are there): its body plays the knockout's clips (`setDown`), the room lays the first-person view on the floor and darkens the screen. */
  const fellPlayer = (): boolean => {
    const me = avatar
    const way = playerKnockedWay
    const ready = me && way && knockoutReadinessOf(me.skeleton, way, playerHandOf(), playerKnockedAt)
    if (!me || !way || !ready) return false
    // the way in the world (the room's view falls along it): the body's frame turned by its yaw
    const yaw = me.root.rotation.y
    const away = [way[0] * Math.cos(yaw) + way[1] * Math.sin(yaw), -way[0] * Math.sin(yaw) + way[1] * Math.cos(yaw)] as const
    const request: pure.FallRequest = { direction: fallWayOf(way, away, yaw), cause: 'knockout', energy: 1 }
    const seed = seedOf('player', request)
    const plan = playerRise.planOf(me.skeleton, request, seed, ready === 'firm')
    if (!plan) return false
    playerKnockedWay = null
    playerShoveFall = null
    if (me.limp) {
      me.setLimp(false)
      me.setProne(null)
    }
    prone?.reset()
    playerDown = { phase: 'fall', t: 0, plan, from: pure.createPose(me.skeleton), seed, begun: false, handoff: null, ...pendingOf(request, ready) }
    me.setDown(playerFloor.over(playerDownSource))
    tellPlayerDown(me, playerDown, away, true)
    return true
  }
  /** The camera is on its way behind the player that rolled over and crawls: until it is there the body keeps what it faces. */
  let crawlTurns = false
  /** The player getting up with no leg to stand on, on its belly (or its hands and knees: `from`) now: it is under its own keys from there, and crawls. */
  const crawlOn = (me: MannequinAvatar, driver: ProneDriver, from: 'all_fours' | null): void => {
    const turned = pure.turnedInClipOf(me.skeleton, me.pose, me.drawn)
    playerDown = null
    // it goes on facing where it rolled over to, and the view with it: seen from outside the camera comes behind it, and only then does the crawl follow the view (`crawlTurns`)
    const left = riseView.stand(turned)
    if (Math.abs(left) > 1e-6 && thirdFree?.turned(left)) {
      me.root.rotation.y += left
      crawlTurns = true
    }
    riseView.reset()
    riseCarry.reset()
    if (playerVitals.state.knockedOut) playerVitals.wake()
    options.slot.stood?.()
    me.setDown(playerFloor.over(driver.source))
    driver.takeOver(from)
  }
  /** The player's body down (`MannequinAvatar.setDown`): the knockout's clips; the first instants blend from the pose it had standing. Up again, its vitals wake. */
  const playerDownSource: AvatarDownSource = (pose, dt) => {
    const me = avatar
    const down = playerDown
    if (!me || !down) return null
    if (!down.begun) {
      down.from.set(pose)
      down.begun = true
    }
    const crippled = playerWounds?.isCrawling === true ? prone : null
    // (it lies until its crawl is there to go on to)
    const canRoll = pure.ground.groundKeysReady(me.skeleton, ROLL_FROM_SEAT.up)
    const waited = down.waited ?? 0
    const waits = crippled !== null && down.phase === 'lie' && down.t + dt >= down.plan.lie && !(crippled.ready() && canRoll) && waited < CRIPPLED_WAIT
    if (waits) {
      down.waited = waited + dt
      askCrippled()
    }
    const { phase } = down
    const lay = phase === 'lie' && !down.again ? drawnPlaceOf({ skeleton: me.skeleton, posed: me.drawn, place: { x: 0, z: 0, yaw: me.root.rotation.y } }, me.drawn, LAY) : null
    if (advanceDown(me.skeleton, down, waits ? 0 : dt, (request, seed) => playerRise.planOf(me.skeleton, request, seed)) && !riseView.turning(downClipOf(me.skeleton, down.plan.up).animation)) {
      playerDown = null
      // seen from outside the body stands facing where the turn over on the floor left it, and turns back to the view as the free walk does (its first frame is drawn before the room reads it)
      const turned = riseView.end(downClipOf(me.skeleton, down.plan.up).animation)
      if (Math.abs(turned) > 1e-6 && thirdFree?.turned(turned)) me.root.rotation.y += turned
      if (playerVitals.state.knockedOut) playerVitals.wake()
      me.setDown(prone ? playerFloor.over(prone.source) : null)
      return null
    }
    keepPlayerDown(me, down)
    // the fall is over and ends lying (its rebound settled): the player's body from here (it crawls, or gets up on C)
    if (down.handoff && down.phase !== 'fall' && prone && (down.phase === 'rise' || !down.motion || down.motion.duration + down.t >= down.motion.settle)) {
      playerDown = null
      me.setDown(playerFloor.over(prone.source))
      prone.takeOver(down.handoff.from)
      return prone.source(pose, dt)
    }
    if (crippled?.ready() && canRoll && phase === 'lie' && down.phase === 'rise' && !crawlFromOf(downClipOf(me.skeleton, down.plan.up).animation)) {
      down.plan = { ...down.plan, up: ROLL_FROM_SEAT.up }
      down.from.set(pose)
      down.rolls = true
    }
    const crawl = crippled && down.phase === 'rise' ? crawlFromOf(downClipOf(me.skeleton, down.plan.up).animation) : null
    if (crippled?.ready() && crawl && down.t >= crawl.t && down.t <= crawl.until) {
      crawlOn(me, crippled, crawl.from)
      return crippled.source(pose, dt)
    }
    const at = sampleDown(me.skeleton, down, pose, down.phase === 'fall' ? down.from : null)
    const rising = down.phase === 'rise'
    if (rising && down.rolls && down.t < ROLL_FROM_SEAT.into) {
      const u = down.t / ROLL_FROM_SEAT.into
      const w = u * u * (3 - 2 * u)
      for (let k = 3; k < pose.length; k++) pose[k] = down.from[k]! + (pose[k]! - down.from[k]!) * w
    }
    if (rising) {
      if (lay) riseCarry.liesAt(lay.x, lay.z)
      me.root.rotation.y -= riseView.step(at.animation, at.t, dt)
      riseCarry.at(at.animation, at.t, crawl?.t)
    } else if (down.again) me.root.rotation.y -= riseView.held
    else {
      riseView.reset()
      riseCarry.reset()
    }
    const again = rising ? undefined : down.again
    const placed = again && ((posed: pure.PosedSkeleton): void => again.keep(down.phase === 'fall' ? down.t : again.motion.duration + down.t, posed))
    return { animation: at.animation, t: at.t, lids: downLids(down), carry: rising || again ? riseCarry : null, ...(placed ? { placed } : {}) }
  }
  /** The player's shove-fall waiting for its clips (the way in its frame, the push's energy and balance, the way in the world, when) and its stumble. */
  let playerShoveFall: { readonly way: readonly [number, number]; readonly energy: number; readonly balance: pure.ShoveBalance; readonly away: readonly [number, number]; readonly at: number; readonly want?: pure.FallOutcome } | null = null
  let playerStumble: { readonly steps: number; t: number; readonly end: number } | null = null
  /** The step clips of the player's own body (its stumbles') and the layer of its arms. */
  let playerSteps: StepClips | null = null
  let playerShoveLayer: ShoveLayer | null = null
  /** The jolt of a bump the player's body plays (seconds into it, of its length). */
  let playerJolt: { t: number; readonly of: number } | null = null
  /** A body of the area shoved the player (`impulse` N s): it stumbles in steps (its body plays them, the view snaps back and sways), stands firm, or goes down. */
  const playerShoved = (from: Other, impulse: number): void => {
    const me = avatar
    if (!me) return
    fightAt = clock
    blows.landed(SHOVE_STRIKE, 'body', chestOf(playerPlace()), forceOf(SHOVE_STRIKE), { to: 'player' })
    playerPushed({ away: wayOf(from.place, playerPlace()), energy: pure.shoveEnergyOf(impulse, me.skeleton.measures.mass), cause: 'shove' })
  }
  /** The player pushed along `away` (world) with `energy`: a shove's outcome (or a bump's, whose light end is a jolt the view sways with), as `playerShoved`. */
  const playerPushed = (push: PlayerPush): pure.BumpKind | null => {
    const { away, energy, cause } = push
    const spin = push.spin ?? 0
    const me = avatar
    if (cause === 'shove') standPlayer()
    if (me && cause === 'shove' && playerFloored()) {
      shoveCount.atPlayer++
      const { x, z } = me.root.position
      playerDownAgain({ x: x - away[0], z: z - away[1] }, playerVitals.state.knockedOut ? 'knockout' : 'shove', 'ribs', SHOVE_SLIDE)
      if (!playerSpared()) return null
      shoveCount.playerFelled++
      return 'fall'
    }
    if (!me || playerDown || playerShoveFall || prone?.stance.active || playerVitals.state.knockedOut) return null
    if (cause === 'shove') shoveCount.atPlayer++
    const direction = wayInFrame(away, me.root.rotation.y)
    const kicking = me.fight.state === 'strike' && me.fight.strike !== null && pure.isKickClip(me.fight.strike)
    const own = shoveBalanceOf({ guarding: me.fight.guarding, onOneLeg: kicking, turnedAway: direction[1] > 0.5, tiredness: playerVitals.tiredness() })
    // a bump: the base the flow read off the body as it met the other (running it is on one leg), unless its own stance says more (a guard up, a kick on one leg)
    const balance: pure.ShoveBalance = cause === 'bump' && push.balance && !me.fight.guarding && !kicking ? { base: push.balance.base, tiredness: own.tiredness } : own
    const shoved = pure.shoveOutcomeOf(energy, direction, balance)
    const request: pure.FallRequest = { direction, cause: 'bump', energy, balance, spin, give: push.give ?? 1 }
    const bumped = cause === 'bump' ? pure.bumpOutcomeOf(energy, direction, balance, spin, pure.BUMP_RULES, undefined, request.give) : null
    askPlayerFall()
    if (bumped && (bumped.kind === 'twist' || bumped.kind === 'none')) {
      if (bumped.kind === 'none') {
        // shrugged off: the trunk does not turn, the head still looks at the other, late
        if (energy >= pure.BUMP_RULES.feltFrom && playerShoveLayer && !me.stumbling) me.setStumble(Object.assign(twistSourceOf(pure.bumpShrugOf(direction, spin), playerShoveLayer), { steadyView: true }))
        return 'none'
      }
      // a bump's jolt: the body's trunk turns, the shoulder of the contact going back (the walkers' own: `staggerOf`), and the player walks on; the view sways with it in the first person only (the room)
      const twist = pure.staggerOf(request)?.twist ?? null
      if (twist && playerShoveLayer && !me.stumbling) {
        me.setStumble(Object.assign(twistSourceOf(twist, playerShoveLayer), { steadyView: true }))
        playerJolt = { t: 0, of: twist.seconds }
      }
      options.slot.shoved?.({ away: [away[0], 0, away[1]], distance: 0.02, seconds: twist?.seconds ?? pure.BUMP_RULES.twistSeconds, strength: Math.min(0.4, bumped.ratio), view: 'none' })
      return 'twist'
    }
    const outcome: pure.ShoveOutcome = bumped && bumped.kind === 'stagger' ? { ...shoved, kind: 'stagger', steps: bumped.steps } : shoved
    if (outcome.kind === 'fall') {
      if (cause === 'shove') shoveCount.playerFelled++
      playerShoveFall = { way: direction, energy, balance, away, at: clock }
      fellPlayerByShove()
      return 'fall'
    }
    if (outcome.kind === 'resist') {
      shoveCount.playerResisted++
      options.slot.shoved?.({ away: [away[0], 0, away[1]], distance: 0.03, seconds: 0.4, strength: 0.3, ...(cause === 'bump' ? { view: 'none' } : {}) })
      return 'twist'
    }
    // a bump's stumble is the shove's steps with the bump's chest and arms (by the body: `staggerOf`), a shove's opens the arms
    const recovery = bumped ? (pure.staggerOf(request)?.recovery ?? null) : pure.shoveRecoveryOf(direction, outcome)
    if (!recovery) return null
    playerJolt = null
    if (cause === 'shove') shoveCount.playerStaggered++
    const sector = pure.shoveSectorOf(direction)
    const id = shovePlanIdOf(sector, outcome.steps)
    const plan = shovePlanOf(sector, outcome.steps)
    playerSteps?.want(id, plan)
    const clip = playerSteps?.clip(id) ?? null
    if (clip && playerShoveLayer) me.setStumble(Object.assign(stumbleSourceOf(me.skeleton, clip, recovery, playerShoveLayer), { steadyView: cause === 'bump' }))
    playerStumble = { steps: outcome.steps, t: 0, end: recovery.end }
    push.took?.(plan.duration)
    options.slot.shoved?.({ away: [away[0], 0, away[1]], distance: Math.hypot(plan.pelvis.shift[0], plan.pelvis.shift[1]), seconds: plan.duration, strength: Math.min(1, outcome.ratio), ...(cause === 'bump' ? { view: 'none' } : {}) })
    return 'stagger'
  }
  /** The player shoved down falls (once its clips are there): its body plays the shove's ground clips (`setDown`), the room lays the first-person view on the floor, the screen stays lit. */
  const fellPlayerByShove = (): boolean => {
    const me = avatar
    const shoved = playerShoveFall
    if (!me || !shoved) return false
    const yaw = me.root.rotation.y
    const away = [shoved.way[0] * Math.cos(yaw) + shoved.way[1] * Math.sin(yaw), -shoved.way[0] * Math.sin(yaw) + shoved.way[1] * Math.cos(yaw)] as const
    const way = fallWayOf(shoved.way, away, yaw)
    const ready = fallReadinessOf(me.skeleton, 'shove', pure.shoveSideOf(way), playerHandOf())
    if (!ready) {
      // its clips never came (failed): it stumbles instead of standing as if nothing had happened
      if (clock - shoved.at > 2) playerShoveFall = null
      return false
    }
    const request: pure.FallRequest = { direction: way, cause: 'shove', energy: shoved.energy, balance: shoved.balance }
    const seed = seedOf('player', request, shoved.want)
    const plan = playerRise.planOf(me.skeleton, request, seed, ready === 'firm')
    playerShoveFall = null
    if (!plan) return false
    // a fall that ends face down (or on the hands and knees) is the player's from there: it crawls or gets up under its keys (`ProneDriver`), the view goes down by the body's own eye
    const ends = prone?.ready() ? pure.fallEndsProne(plan) : null
    playerDown = { phase: 'fall', t: 0, plan, from: pure.createPose(me.skeleton), seed, begun: false, handoff: ends, ...pendingOf(request, ready) }
    me.setStumble(null)
    playerStumble = null
    me.setDown(playerFloor.over(playerDownSource))
    if (ends) {
      me.setProne({ speed: 0, eye: PRONE_EYE * (me.skeleton.measures.stature / PRONE_EYE_STATURE), depth: 1, crouched: false })
      return true
    }
    tellPlayerDown(me, playerDown, away, false)
    return true
  }
  const vitalsOf = (vitals: FightVitals): MannequinVitals => ({
    health: vitals.state.health,
    maxHealth: vitals.maxHealth,
    stamina: vitals.state.stamina,
    maxStamina: vitals.maxStamina,
    stun: vitals.state.stun,
    knockedOut: vitals.state.knockedOut,
  })
  /** The body goes to something else that places it (a bout, a staged action): a hop it was in is over (or it would take the body back to it later) and hands it over from where it is. */
  const endHop = (npc: Npc): void => {
    npc.hop.drop()
    npc.close = pure.CLOSE_STATE_START
    npc.battered = 0
  }
  const cardOf = (name: string, vitals: FightVitals, note: string): VitalsCard => ({ name, health: vitals.state.health / vitals.maxHealth, stamina: vitals.state.stamina / vitals.maxStamina, stun: vitals.state.stun / vitals.rules.knockoutStun, note })

  // ---- the bout: two bodies about fight until one is knocked out (`createMannequinBout`) ------------------------------------------------------------------------------------
  let bout: MannequinBout | null = null
  let boutWanted = false
  let thirdFree: ThirdFree | null = null
  let boutBodies: Other[] = []
  let bouts = 0
  let hud: VitalsHud | null = null
  const startBout = (): void => {
    const fighters = BOUT_IDS.map((id) => others.find((other) => other.body.id === id && other.npc && !other.npc.down)).filter((other): other is Other => other !== undefined).slice(0, 2)
    if (fighters.length < 2) return
    // the arena: ahead of the player or to a side, where the bodies looking on stand farthest (none between the two and a camera on them)
    const player = playerPlace()
    const onlookers = [...others.filter((other) => !fighters.includes(other)), ...(pair?.bodies ?? [])].map((other) => other.place).concat([player])
    let centre = { x: player.x - Math.sin(player.yaw) * BOUT_AHEAD, z: player.z - Math.cos(player.yaw) * BOUT_AHEAD }
    let clearest = -Infinity
    for (const [ahead, across] of BOUT_SPOTS) {
      const spot = { x: player.x - Math.sin(player.yaw) * ahead + Math.cos(player.yaw) * across, z: player.z - Math.cos(player.yaw) * ahead - Math.sin(player.yaw) * across }
      const clear = Math.min(...onlookers.map((place) => Math.hypot(place.x - spot.x, place.z - spot.z)))
      if (clear > clearest + 0.25) {
        clearest = clear
        centre = spot
      }
    }
    const made = createMannequinBout({ animationOf: options.animationOf, solve: options.solve, wanted: () => active && bout === made, seed: ++bouts, casting: (id) => others.find((other) => other.body.id === id)?.npc?.casting ?? castingOf(id), blows, hands: (id) => hasHands(others.find((other) => other.body.id === id)?.npc?.limp.wounds.capabilities ?? null), room: (place) => freeBehindOf({ place, bodies: floorSpotsBut(fighters), lets: roomLets }), around: { bodies: () => floorSpotsBut(fighters), lets: roomLets }, clinch: options.clinch })
    for (const other of fighters) {
      reactions.delete(other)
      if (other.npc) endHop(other.npc)
    }
    made.start([fighters[0]!, fighters[1]!].map((other) => ({ body: other.body, skeleton: other.skeleton, mannequin: other.mannequin, place: other.place, rest: other.rest, settle: (pose: Float64Array, dt: number) => void other.npc?.headRoom.lay(pose, other.place, null, false, dt), hop: other.npc?.hop })) as [BoutBody, BoutBody], centre)
    bout = made
    boutBodies = fighters
  }
  const stopBout = (): void => {
    const places = bout?.stop() ?? null
    boutBodies.forEach((other, i) => {
      if (places) other.place = places[i]!
      const npc = other.npc
      if (!npc) return
      npc.vitals.reset()
      endHop(npc)
      npc.down = null
      npc.knockedWay = null
      npc.attack = null
      npc.kick = null
      npc.hurt = null
      npc.turn = null
      npc.back = null
      npc.advance = null
      keepApart(other)
    })
    bout = null
    boutBodies = []
  }
  const toggleBout = (): boolean => {
    if (!active) return false
    if (bout || boutWanted) {
      boutWanted = false
      stopBout()
      return true
    }
    boutWanted = true
    return true
  }
  /** One frame of the vitals on the screen: the bout's two fighters, or the player and the body it faces while it fights. */
  const showVitals = (): void => {
    const view = bout?.view ?? null
    if (view) {
      const title = view.stage === 'preparing' ? `${text.bout} — ${text.preparing}` : view.winner !== null ? `${text.bout} — ${text.knockout}: ${nameOf(boutBodies[view.loser ?? 0]!.body)}` : text.bout
      const cards = view.fighters.map((fighter, i): VitalsCard => ({ name: nameOf(boutBodies[i]!.body), health: fighter.health / fighter.maxHealth, stamina: fighter.stamina / fighter.maxStamina, stun: fighter.stun, note: fighter.down ? `${text.down} (${fighter.down})` : (fighter.move ?? fighter.phase) }))
      hud?.show(title, cards)
      return
    }
    if (clock - fightAt > VITALS_SHOWN && !playerDown) {
      hud?.show(null, [])
      return
    }
    const cards = [cardOf(text.you, playerVitals, playerDown ? `${text.down} (${playerDown.phase})` : '')]
    const near = facing?.npc
    if (facing && near) cards.push(cardOf(nameOf(facing.body), near.vitals, near.down ? `${text.down} (${near.down.phase})` : ''))
    hud?.show(text.fight, cards)
  }

  /** The last places looked for, each still good while the player, its front, the region and the bodies about are where they were (metres, radians). */
  type BesideSearch = { /** How far up the player looks, radians (null in the third person: the camera sees it from anywhere). */ readonly pitch: number | null; readonly id: string; readonly other: Other; readonly region: pure.AimRegion; readonly from: readonly [number, number]; readonly front: number; readonly at: Float64Array; readonly around: readonly number[]; readonly steps: Generator<undefined, GroundBeside | null>; found?: GroundBeside | null }
  const besides: BesideSearch[] = []

  // ---- the player's body -----------------------------------------------------------------------------------------------------------------------------------------------
  /** What the last blows were thrown at: nothing of it goes on with another body, or to the next time the mode opens. */
  const forgetBlows = (): void => {
    clinched.cancel()
    avatar?.setClinch(null)
    foe = null
    playerStrike = null
    pressedStrike = null
    playerKick = null
    groundLock = null
    kickMark = null
    groundKick = null
    risingKick = null
    landingKick = laidKick = null
    atFeet = null
    felled = null
    felling = null
    fallenOn = null
    playerShove = pressedShove = null
    shoveLock = null
    shovedLast = null
    shoveLanding = false
    forgetPressedKick()
    // (a search holds the body it was for, and the player's own as it was)
    besides.length = 0
  }
  const buildAvatar = (): void => {
    forgetBlows()
    const body = gridBody(bodyId) ?? gridBody(DEFAULT_BODY) ?? options.grid[0]!
    const skeleton = options.skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: defaultHairOf(body) })
    mannequin.root.name = `player-${body.id}`
    const askedProne = { value: false }
    const made = createMannequinAvatar({
      THREE,
      skeleton,
      mannequin,
      sex: body.sex,
      lead: () => playerLead,
      onLeadChange: () => askPlayerClips?.(),
      animationOf: (id) => {
        const animation = options.animationOf(skeleton, id)
        // the prone breath of a body that is down: its keys are solved off the frame the first time it is asked for
        if (id === PRONE_CLIP && animation && pure.ground.isGroundAnimation(animation) && !pure.ground.groundKeysReady(skeleton, id) && !askedProne.value) {
          askedProne.value = true
          options.solve(
            pure.groundKeysKind,
            { measures: skeleton.measures, clip: id },
            () => ({ clip: id, keys: (options.animationOf(skeleton, id) as pure.ground.GroundAnimation).keys }),
            () => active,
            (out) => giveGroundKeys(skeleton, out),
            () => undefined,
          )
        }
        return animation
      },
    })
    const previous = avatar
    avatar = made
    prone = createProneDriver({
      skeleton,
      animationOf: (id) => {
        const animation = options.animationOf(skeleton, id)
        return animation && pure.ground.isGroundAnimation(animation) ? animation : undefined
      },
      speed: () => options.host()?.player().speed ?? 0,
      moves: () => [...held].some((code) => WALK_KEYS.has(code)),
      // (a body held, `holdPlayer`, keeps its hold: the driver tells null every frame it is on its feet)
      tell: (view) => void ((view || !made.limp) && made.setProne(view && made.limp ? { ...view, speed: 0 } : view)),
      riseClip: playerProneRise,
    })
    made.setDown(playerFloor.over(prone.source))
    held.clear()
    keptC = false
    // the clips of lying down, the crawl and getting up, solved off the frame (the crawl's cycle takes a while): the keys of C take no press before. With them the rises of its own hand
    // (`fallClipIdsOf`: its firm and tired ones, the get-up off the belly among them; the other hand's when it changes hands): asked only at the push, a fall waited for them and gave
    // up after 2 s. A failure asks again (`askPlayerFall`)
    askFallsOfPlayer(skeleton)
    const wounds = (playerWounds = createBodyWounds(skeleton))
    playerVitals = vitalsWithWounds(createFightVitals(), wounds)
    playerDown = null
    playerFloor.reset()
    playerKnockedWay = null
    playerShoveFall = null
    playerStumble = null
    playerJolt = null
    playerSteps = createStepClips(skeleton)
    playerShoveLayer = createShoveLayer(skeleton)
    // the steps of a stumble, asked for ahead for the ways a shove from the front takes the body: back and to each side
    for (const sector of SHOVE_SECTORS_AHEAD) for (const count of SHOVE_COUNTS) playerSteps.want(shovePlanIdOf(sector, count), shovePlanOf(sector, count))
    options.slot.set(made)
    previous?.dispose()
    made.setWounds(wounds.capabilities)
    made.onHit(({ place, strength }) => wounds.blow(place, strength))
    made.onStrikeContact((id) => hit(id))
    made.onStrikeDrawn((id) => touchHit(id))
    // every strike goes at the body in reach: its face (or its guard, when it blocks)
    made.aimStrikes((id, hand) => strikeAimOf(id, hand))
    made.keepLegsOut(lyingAtFeet)
    // from too near, its arms stop on the bodies about
    made.keepArmsOut(armsAround)
    playerHands = handsUseOf(wounds.capabilities)
    made.chooseStrike(strikeByArms)
    // (asked every frame of a blow: the same object)
    const FACED = { x: 0, z: 0, depth: 0 }
    made.faceStrikes((id) => {
      if (groundKick?.id === id) return groundFacedOf(groundKick)
      const rising = risingKick?.id === id ? risingKick : null
      if (rising?.up) {
        drawnPlaceOf(rising.other, rising.other.posed, FACED)
        FACED.depth = chestDepthOf(rising.other)
        return FACED
      }
      if (rising) {
        risingPointOf(rising.other, rising.region, KICK_FROM, 0, AIM_WORLD)
        FACED.x = AIM_WORLD[0]!
        FACED.z = AIM_WORLD[2]!
        FACED.depth = 0
        return FACED
      }
      const other = id === SHOVE_STRIKE ? playerShove?.other : null
      if (!other) return playerKick?.id === id && playerKick.other ? facedOf(id, playerKick.other) : null
      FACED.x = other.place.x
      FACED.z = other.place.z
      FACED.depth = chestDepthOf(other)
      return FACED
    })
    made.strideStrikes({
      get max() {
        // nobody is stepped to on its way to the floor, but one whose place there is known (`PunchLock.meets`)
        const lock = playerStrike?.id === avatar?.fight.strike ? playerStrike?.lock : null
        if (lock?.meets !== undefined) return strideMax()
        if (lock?.body.npc?.down?.phase === 'fall') return 0
        return lock?.stand ? strideMax() * BESIDE_STRIDE : strideMax()
      },
      get clears() {
        // (nor does the way round the hips end where it goes off the straight one)
        const lock = playerStrike?.id === avatar?.fight.strike ? playerStrike?.lock : null
        return lock?.meets !== undefined || lock?.stand !== undefined
      },
      walk: () => options.slot.view?.walkIntent ?? [0, 0],
      move: (dx, dz) => {
        const from = playerPlace()
        const stand = standOf()
        // (round a body lying; from one on its way the player only steps aside)
        if (stand && (groundKick?.stand === stand.at || playerStrike?.lock?.meets === undefined)) {
          const { from: at, middle } = roundOf(stand.other)
          const [x, z] = stepRoundOf({ from: at, middle, apart: Math.hypot(stand.at[0] - middle[0], stand.at[1] - middle[1]) }, dx, dz)
          // the room takes one axis at a time: the one that goes off the body first, or the other alone is held out of it
          const acrossFirst = (from.x - middle[0]) * (x - from.x) >= 0
          options.slot.view?.moveBy?.(acrossFirst ? x - from.x : 0, acrossFirst ? 0 : z - from.z)
          options.slot.view?.moveBy?.(acrossFirst ? 0 : x - from.x, acrossFirst ? z - from.z : 0)
        } else options.slot.view?.moveBy?.(dx, dz)
        const to = playerPlace()
        return [to.x - from.x, to.z - from.z]
      },
    })
    // every blow thrown, the key's or the room's own (its punch and its kick): the bodies in reach answer it
    made.onStrike((id, toContact) => struck(id, toContact))
    // the clips the body first walks with, one per frame, before the bodies about are drawn: the first walk never waits for its clip; the rest of its clips (the crouch, the
    // jumps, the side steps, its blows) one per frame once the mode is built (cold, the 20 of them held the bodies about seconds back: a clip asked for sooner is compiled then)
    const prepareFirst = (): void => {
      if (avatar === made && made.prepare(FIRST_PLAYER_CLIPS)) queue.unshift(prepareFirst)
    }
    const prepare = (): void => {
      if (avatar === made && made.prepare()) later.unshift(prepare)
    }
    // its clips and its kicks: the clips of both legs, solved off the frame; each one compiled in the frame its keys come (not through the queue, which `ready()` waits on). Keys already there (the
    // body made again) leave the clip to be compiled when it is first thrown. Asked again when the body changes hands (`setHandedness`): the southpaw's kicks are other clips
    askPlayerClips = (): void => {
      queue.unshift(prepareFirst)
      later.unshift(prepare)
      let asking = true
      preparePlayerKicks(made, (id) => {
        if (!asking && avatar === made) made.strikePhases(id)
      })
      asking = false
    }
    askPlayerClips()
  }
  /** Changes the hand the player fights with (`playerLead`): its guard, punches and kicks are asked for again for the side that leads now. */
  const setHandedness = (handedness: pure.Handedness): void => {
    const lead = pure.leadOfHandedness(handedness)
    if (lead === playerLead) return
    playerLead = lead
    lastKickKey = -10
    // (the other arm gets to other places)
    besides.length = 0
    askPlayerClips?.()
    // the rises of the other strong side are other clips (`fallClipIdsOf`, the get-up of C among them): asked again
    if (avatar) askFallsOfPlayer(avatar.skeleton)
  }

  // ---- the mode --------------------------------------------------------------------------------------------------------------------------------------------------------
  const lay = (): void => {
    const player = playerPlace()
    const ahead = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) }
    const side = { x: Math.cos(player.yaw), z: -Math.sin(player.yaw) }
    const at = (forward: number, across: number): { x: number; z: number } => ({ x: player.x + ahead.x * forward + side.x * across, z: player.z + ahead.z * forward + side.z * across })
    const facingPlayer = (spot: { x: number; z: number }): number => Math.atan2(player.x - spot.x, player.z - spot.z)
    const standing = STANDING_IDS.map(gridBody).filter((body): body is MannequinBody => body !== undefined && body.id !== bodyId).slice(0, STANDING_COUNT)
    standing.forEach((body, i) => {
      queue.push(() => {
        const spot = at(STANDING_AHEAD, (i - (standing.length - 1) / 2) * STANDING_APART)
        const other = makeOther(body, { ...spot, yaw: facingPlayer(spot) }, i * 0.7, true)
        others.push(other)
        queue.push(() => void walkOf(other))
        // the step clips it will turn and back away with, solved a few samples a frame behind the mode's own building
        for (const id of ['turn:45', 'turn:-45', 'back:1', 'back:2'] as const) other.npc!.clips.want(id)
        // and the steps it stumbles back in when the player shoves it (straight back, the way a shove from the front throws it)
        for (const count of SHOVE_COUNTS) other.npc!.clips.want(shovePlanIdOf(SHOVE_SECTORS_AHEAD[0]!, count), shovePlanOf(SHOVE_SECTORS_AHEAD[0]!, count))
        // and the pivots it faces the player with once it is in a fight: after every clip the mode needs to start (`later`; a pivot wanted before it is done jumps the queue)
        for (const degrees of PIVOT_ANGLES) for (const sign of [1, -1]) other.npc!.clips.later(`pivot:${sign * degrees}:${other.npc!.casting.lead ?? 'L'}`)
      })
    })
    const pairBodies = PAIR_IDS.map(gridBody).filter((body): body is MannequinBody => body !== undefined)
    queue.push(prewarm)
    if (pairBodies.length === 2) {
      queue.push(() => {
        const centre = at(PAIR_AHEAD, 0)
        // the pair faces across the player's view, so the player sees both from the side
        const axis = Math.atan2(side.x, side.z)
        const bodies = pairBodies.map((body, i) => {
          const sign = i === 0 ? -1 : 1
          const spot = { x: centre.x + side.x * sign * 0.5, z: centre.z + side.z * sign * 0.5 }
          return makeOther(body, { ...spot, yaw: axis + (i === 0 ? 0 : Math.PI) }, 0.3 + i)
        }) as [Other, Other]
        const walkers = bodies.map((other): PairWalker => ({ clips: createStepClips(other.skeleton), legs: legSlotsOf(other.skeleton), scratch: pure.createPose(other.skeleton), base: new Float64Array(other.rest), queue: [], run: null, stance: null })) as [PairWalker, PairWalker]
        pair = { bodies, walkers, index: 0, staged: null, timeline: newTimeline(), at: { phase: 'done', weight: 0, local: 0 }, from: bodies.map((body) => body.place), to: bodies.map((body) => body.place), home: { x: centre.x, z: centre.z }, steps: 0 }
      })
    }
  }
  /** The strike (`Fight.started`) that `playerStrike` is of: another one beginning is still being aimed. */
  let roundFor = -1
  /** Whom the player goes round, the place it goes to, and how near its hips it already was as it began (a kick may go farther out than that). */
  type PlayerStand = { readonly other: Other; readonly at: readonly [number, number]; readonly near: number }
  /** Where the punch or the kick playing goes to strike from, round a body on the floor (`PunchLock.stand`, `GroundKickThrow.stand`), or null. */
  const standOf = (): PlayerStand | null => {
    if (groundKick?.stand && avatar?.fight.state === 'strike' && avatar.fight.strike === groundKick.id) {
      STAND.other = groundKick.other
      STAND.at = groundKick.stand
      STAND.near = groundKick.near ?? Infinity
      return STAND as PlayerStand
    }
    const lock = playerStrike?.lock
    if (!lock?.stand || avatar?.fight.state !== 'strike' || avatar.fight.started !== roundFor) return null
    STAND.other = lock.body
    STAND.at = lock.stand
    STAND.near = Infinity
    return STAND as PlayerStand
  }
  const STAND: { other: Other | null; at: readonly [number, number]; near: number } = { other: null, at: [0, 0], near: Infinity }
  /** The body getting up a punch is being planned at, with its hips as they are at the contact: that is what the way there finds. */
  const PLANNED: { other: Other | null; x: number; z: number } = { other: null, x: 0, z: 0 }
  /** The room is being asked for its walls alone (`roomLets`). */
  let wallsOnly = false
  /**
   * Whether the player's disc of `radius` cannot stand at (x, z): nearer to a body than the separation. One already nearer than that (a body that fell or got up against it, or touching it to the
   * last digit) is only held from going deeper: were it blocked where it stands (`from`), the room would take it as caught inside something and let every step go, and it would walk through the body.
   */
  const blockedBy = (x: number, z: number, radius: number, from?: readonly [number, number]): boolean => {
    if (wallsOnly) return false
    const apart = Math.max(radius + BODY_RADIUS, SEPARATION)
    const stand = standOf()
    const inTheWay = (other: Other): boolean => {
      const place = PLANNED.other === other ? PLANNED : other.npc?.down ? drawnPlaceOf(other, other.posed, HIPS_BY) : other.place
      const d = Math.hypot(place.x - x, place.z - z)
      if (d >= apart) return false
      // the body on the floor the punch goes round: as near all the way as where it goes to strike from
      if (stand && stand.other === other) return d < Math.min(stand.near, Math.hypot(place.x - stand.at[0], place.z - stand.at[1])) - TOUCH_SLACK
      return !from || d < Math.hypot(place.x - from[0], place.z - from[1]) - TOUCH_SLACK
    }
    for (const other of others) if (inTheWay(other)) return true
    if (pair) for (const other of pair.bodies) if (inTheWay(other)) return true
    return false
  }
  /** Whether the room (its walls, its furniture) lets the player go from `from` to `to`, bodies aside: a view that cannot tell lets it. */
  const roomLets = (from: readonly [number, number], to: readonly [number, number]): boolean => {
    const view = options.slot.view
    if (!view?.wayOf) return true
    wallsOnly = true
    try {
      const [x, z] = view.wayOf(from, to[0] - from[0], to[1] - from[1])
      return Math.hypot(x - to[0], z - to[1]) < TOUCH_SLACK
    } finally {
      wallsOnly = false
    }
  }
  let playerWounds: BodyWounds | null = null
  let playerHands: HandsUse | null = null
  let notice = { text: '', until: -Infinity }
  const tell = (text: string): void => {
    notice = { text, until: clock + NOTICE_FOR }
    status = text
  }
  let stroll: Stroll<Other> | null = null
  /** The clock of the last try to take the player down for its legs: the clips of the fall may still be on their way. */
  let crippledAt = -Infinity
  /** The clips of the fall and of the crawl again, if their solve failed. */
  const askCrippled = (): void => {
    if (clock < crippledAt + CRIPPLED_EVERY) return
    crippledAt = clock
    askPlayerFall()
  }
  /** The player's wounds a frame on; with no leg to stand on it goes down on its front, and crawls. */
  const stepPlayerWounds = (dt: number): void => {
    const me = avatar
    if (!me || !playerWounds) return
    playerWounds.step(dt, me.falling() ? me.drawn : null)
    // the blow kept behind the one playing is of an arm hurt since
    if (me.fight.waiting !== null && !armArrives(playerHands, me, me.fight.waiting)) me.fight.unwait()
    // (an action with a body goes on to its end: felled in the middle, the two would come apart)
    if (!playerWounds.isCrawling || running || playerFloored() || playerShoveFall || clock < crippledAt + CRIPPLED_EVERY) return
    if (!prone?.ready()) return askCrippled()
    crippledAt = clock
    mode.fallPlayer(CRIPPLED_FALL)
  }
  const fellCrippled = (other: Other): void => {
    if (!fallReadinessOf(other.skeleton, 'sweep', undefined, npcHandOf(other.npc!))) return void (other.npc!.fallAsked || askFall(other, other.npc!))
    mode.fallNpc(other.body.id, { cause: 'sweep', direction: [0, 1] })
  }
  const isStrolling = (other: Other): boolean => stroll?.body === other && other.npc !== null && !npcBusy(other, other.npc)
  /** How a body about stands over its wounds, bent the less the more it is on guard. */
  const standHurt = (other: Other, npc: Npc): void => {
    npc.limp.stand(other.pose)
    npc.limp.lay(other.pose, other.rest, 1 - npc.armed)
  }
  const nearestOther = (): Other | null => {
    const at = playerPlace()
    return others.filter(({ npc }) => npc).sort((a, b) => Math.hypot(a.place.x - at.x, a.place.z - at.z) - Math.hypot(b.place.x - at.x, b.place.z - at.z))[0] ?? null
  }
  /** Sets the wounds of the player or of the body nearest to it (`woundControls`). */
  const setWound = (who: string, preset: string): void => {
    if (who === WOUND_PLAYER) playerWounds?.set(preset)
    else if (who === WOUND_OTHER) (stroll?.body ?? nearestOther())?.npc?.limp.wounds.set(preset)
  }
  /** The nearest body walks to and fro across the player's view, or stops. */
  const toggleStroll = (): void => {
    const other = stroll?.body ?? nearestOther()
    if (!other) return
    other.carry.begin()
    const at = playerPlace()
    stroll = stroll ? null : createStroll(other, other.place, Math.atan2(other.place.x - at.x, other.place.z - at.z) + Math.PI / 2)
  }
  /** A press of C at `now` (seconds): the stance takes it (C twice lies the body down, a run into it dives, lying C gets up) or leaves it to the room's crouch. */
  const pressC = (now: number): boolean => {
    if (!active || !prone || playerDown || playerShoveFall || playerStumble || playerVitals.state.knockedOut) return false
    if (playerWounds?.isCrawling && prone.stance.active) {
      tell(locale === 'en' ? 'Both legs badly hurt: you can only crawl (WASD)' : 'As duas pernas muito feridas: só dá para rastejar (WASD)')
      return true
    }
    if (!prone.ready()) {
      // told on the second press of a double press, not on every C
      if (now - lastCAt <= pure.PRONE_RULES.doubleTap) status = locale === 'en' ? 'Lying down: the movements are being prepared' : 'Deitar: preparando os movimentos'
      lastCAt = now
      return false
    }
    if (status.startsWith('Deitar: preparando') || status.startsWith('Lying down: the movements')) status = ''
    const player = options.host()?.player()
    // the crouch the player had before the first press of the pair (the room latches or unlatches it on that press's release): the body lies down and gets up in that one
    if (prone.stance.state === 'up' && now - lastCAt > pure.PRONE_RULES.doubleTap) crouchBefore = player?.crouching === true
    lastCAt = now
    const swallow = prone.press(now, { running: player !== undefined && player.running && player.speed > DIVE_SPEED, crouched: crouchBefore }).swallow
    if (swallow) status = locale === 'en' ? 'On the floor: WASD crawls, C gets up' : 'No chão: WASD rasteja, C levanta'
    return swallow
  }
  const keyOf = (event: KeyboardEvent): void => {
    if (!active || event.ctrlKey || event.metaKey) return
    const target = event.target as { tagName?: string; isContentEditable?: boolean } | null
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? ''))) return
    if (WALK_KEYS.has(event.code)) held.add(event.code)
    // in somebody's arms, walking back or jumping pulls free (it neither jumps nor crouches)
    if (clinched.holds) {
      if (!event.repeat && (event.code === 'KeyS' || event.code === 'ArrowDown' || event.code === 'Space')) pullFree()
      if (event.code === 'Space' || event.code === 'KeyC') {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
    }
    // C: once is the room's crouch; twice within the double-tap time lies the body face down (a dive from a run); lying, C gets up (the room never sees these presses)
    if (event.code === 'KeyC' && !event.altKey) {
      if (!keptC && (event.repeat || !pressC(event.timeStamp / 1000))) return
      keptC = true
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    // on the floor the blows and the actions give way: the digits, K and J do nothing (the body is not in a guard to throw them)
    if (prone?.stance.active && (/^(?:Digit|Numpad)[0-9]$/.test(event.code) || event.code === 'KeyK' || event.code === 'KeyJ')) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    // the kicks (in play they are the body's: the room's own K and J give way): K the front kick, K K the side kick, Shift+K the roundhouse, J the sweep; Alt the lead leg
    if (event.code === 'KeyK' || event.code === 'KeyJ') {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) kick(event.code === 'KeyJ' ? 'sweep' : event.shiftKey ? 'round' : 'front', event.altKey)
      return
    }
    // Shift+H: the hand the player fights with (right-handed, orthodox; left-handed, southpaw)
    if (event.code === 'KeyH' && event.shiftKey) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) setHandedness(playerLead === 'L' ? 'left' : 'right')
      return
    }
    // Shift+L: a bout of two bodies about (the room's own L, the seat, keeps the plain key)
    if (event.code === 'KeyL' && event.shiftKey) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) toggleBout()
      return
    }
    if (event.altKey) return
    const digit = (options.keys === 'numpad' ? /^Numpad([1-9])$/ : /^(?:Digit|Numpad)([1-9])$/).exec(event.code)
    if (!digit) return
    const n = Number(digit[1])
    // on the digit row the room's own digits pick the tool in hand: in play they are the actions (on the numpad they are not)
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat) return
    if (n === 9) toggleTheyAct()
    else if (ASSISTED_ACTIONS[n - 1]) act(ASSISTED_ACTIONS[n - 1]!.id)
  }
  const keyUpOf = (event: KeyboardEvent): void => {
    held.delete(event.code)
    if (event.code === 'KeyC' && keptC) {
      keptC = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
  const mouseOf = (event: MouseEvent): void => {
    if (!active || event.button !== 0 || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as { tagName?: string } | null
    if (target && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName ?? '')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    shove()
  }
  const enter = (id?: string, enterOptions: MannequinEnterOptions = {}): void => {
    const host = options.host()
    if (active || !host) return
    THREE = host.THREE as Three
    if (id && gridBody(id)) bodyId = id
    active = true
    clock = 0
    solvedHere = -1
    // (what failed is tried anew)
    groundFailed = new WeakMap()
    // the marks of the last time open are on its clock
    crippledAt = fightAt = -Infinity
    counterAt = -10
    hud = createVitalsHud(locale)
    if (options.aimReadout) cleanups.push(options.aimReadout.hide)
    buildAvatar()
    if (enterOptions.crowd !== false) lay()
    const stopBlocker = host.addBlocker?.(blockedBy)
    if (stopBlocker) cleanups.push(stopBlocker)
    const target = globalThis as { addEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void; removeEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void }
    if (target.addEventListener && target.removeEventListener) {
      target.addEventListener('keydown', keyOf, true)
      cleanups.push(() => target.removeEventListener!('keydown', keyOf, true))
      target.addEventListener('keyup', keyUpOf, true)
      cleanups.push(() => target.removeEventListener!('keyup', keyUpOf, true))
      // a key let go while the window is not looking never says so: nothing stays held
      const blurred = (): void => {
        held.clear()
        keptC = false
      }
      target.addEventListener('blur', blurred as never, true)
      cleanups.push(() => target.removeEventListener!('blur', blurred as never, true))
    }
    // Shift + left click: the shove, both palms at the body in front (the room's own click, the punch, gives way; the keys K, K K, Shift+K, J, Shift+L, Alt and the right button are not touched)
    const mouse = globalThis as { addEventListener?: (type: string, listener: (event: MouseEvent) => void, capture: boolean) => void; removeEventListener?: (type: string, listener: (event: MouseEvent) => void, capture: boolean) => void }
    if (mouse.addEventListener && mouse.removeEventListener) {
      mouse.addEventListener('mousedown', mouseOf, true)
      cleanups.push(() => mouse.removeEventListener!('mousedown', mouseOf, true))
    }
    if (options.slot.view) {
      thirdFree = createThirdFree({ view: () => options.slot.view ?? null })
      cleanups.push(thirdFree.attach())
    }
    buildMarker()
  }
  const exit = (): void => {
    if (!active) return
    active = false
    boutWanted = false
    stopBout()
    prone?.reset()
    prone = null
    held.clear()
    keptC = false
    hud?.dispose()
    hud = null
    endAction()
    pending = null
    queue = []
    later = []
    prewarmKeys.clear()
    for (const stop of cleanups.splice(0)) stop()
    thirdFree = null
    for (const other of [...others, ...(pair?.bodies ?? [])]) disposeOther(other)
    others = []
    pair = null
    facing = null
    stroll = null
    playerWounds = null
    playerHands = null
    notice = { text: '', until: -Infinity }
    reactions.clear()
    forgetBlows()
    playerShoveFall = null
    playerStumble = null
    roomBumper.reset()
    playerJolt = null
    clearMarker()
    options.slot.clear()
    avatar?.dispose()
    avatar = null
    status = ''
    settle()
  }

  // ---- the marker on the body faced: a ring at its feet and its name over its head ----------------------------------------------------------------------------------
  const buildMarker = (): void => {
    const scene = sceneOf()
    if (!scene) return
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, depthWrite: false }))
    ring.name = 'play-facing-ring'
    ring.rotation.x = -Math.PI / 2
    ring.renderOrder = 20
    ring.visible = false
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
    label.name = 'play-facing-name'
    label.scale.set(1.2, 0.3, 1)
    label.renderOrder = 31
    label.visible = false
    scene.add(ring, label)
    marker = { ring, label, shownFor: null }
  }
  const clearMarker = (): void => {
    if (!marker) return
    for (const part of [marker.ring, marker.label]) {
      part.parent?.remove(part)
      if (part === marker.label) (part.material as THREE_NS.SpriteMaterial).map?.dispose()
      discardObject3D(part)
    }
    marker = null
  }
  const drawName = (words: string): void => {
    if (!marker || typeof document === 'undefined') return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = 'rgba(20,20,20,0.75)'
    context.fillRect(0, 0, 512, 128)
    context.fillStyle = '#ffd34d'
    context.font = 'bold 44px sans-serif'
    context.textAlign = 'center'
    context.fillText(words, 256, 62)
    context.fillStyle = '#ffffff'
    context.font = '30px sans-serif'
    context.fillText(`${keyName}1-${FIGHT_STRIKES.length} ${text.air} · ${FIGHT_STRIKES.length + 1}-8 · 9: ${theyAct ? text.theyAct : text.iAct}`, 256, 108)
    const material = marker.label.material as THREE_NS.SpriteMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(canvas)
    material.needsUpdate = true
  }
  const showMarker = (): void => {
    if (!marker) return
    // a player knocked out (down, or its fall waiting) sees no marker: the view is on the floor and darkening
    const shown = running || playerVitals.state.knockedOut ? null : facing
    marker.ring.visible = shown !== null
    marker.label.visible = shown !== null
    if (!shown) {
      marker.shownFor = null
      return
    }
    marker.ring.position.set(shown.place.x, 0.012, shown.place.z)
    marker.label.position.set(shown.place.x, shown.skeleton.measures.stature + 0.35, shown.place.z)
    if (marker.shownFor !== shown) {
      marker.shownFor = shown
      drawName(nameOf(shown.body))
    }
  }

  // ---- the actions -----------------------------------------------------------------------------------------------------------------------------------------------------
  /** The keys, as the status and the marker say them. */
  const keyName = options.keys === 'numpad' ? 'Num ' : ''
  const hintOf = (): string => `${keyName}1-${FIGHT_STRIKES.length} ${text.air} · ${keyName}${FIGHT_STRIKES.length + 1}-8 ${text.ahead} · ${keyName}9 ${theyAct ? text.theyAct : text.iAct} · ${text.low} · ${text.kicks}`
  const playerBody = (): [MannequinBody, pure.Skeleton] | null => (avatar ? [gridBody(bodyId) ?? options.grid[0]!, avatar.skeleton] : null)
  const begin = (action: AssistedAction, other: Other, onMe: boolean, staged: Staged): void => {
    // (one asked before a knockout may come after it)
    if (!avatar || playerVitals.state.knockedOut) return
    const playerRole = onMe ? 1 : 0
    const otherRole = 1 - playerRole
    const feet = { x: avatar.root.position.x, z: avatar.root.position.z }
    const yaw = playerPlace().yaw + Math.PI
    const target = otherPlaceOf({ ...feet, yaw }, staged.participants[playerRole]!.placement, staged.participants[otherRole]!.placement)
    const now: Running = { action, other, theyAct: onMe, staged, playerRole, otherRole, start: { x: playerPlace().x, z: playerPlace().z }, target, yaw, timeline: newTimeline(), at: { phase: 'approach', weight: 0, local: 0 } }
    running = now
    if (other.npc) {
      endHop(other.npc)
      other.npc.turn = null
      other.npc.back = null
      other.npc.advance = null
      other.npc.attack = null
      other.npc.stanceWeight = 0
    }
    avatar.holdYaw(yaw)
    avatar.setAction((pose) => {
      const lids = pure.samplePose(now.staged.compiled[now.playerRole]!, now.at.local, pose)
      return { weight: now.at.weight, lids }
    })
  }
  const endAction = (): void => {
    if (!running) return
    running = null
    avatar?.setAction(null)
    avatar?.holdYaw(null)
  }
  /** The body strike `id` goes to: the one a punch was locked on when it was pressed (`punches`); for the shove, the nearest within its reach plus `HIT_REACH_EXTRA` and `HIT_ANGLE` of the view. The pair's bodies count. */
  const targetOf = (id: string, blow = playerStrike): Other | null => {
    if (!avatar) return null
    if (blow?.id === id) return blow.lock?.body ?? null
    const bodies = [...others, ...(pair?.bodies ?? [])]
    const reach = (avatar.fight.reachOf(id) || 1) + HIT_REACH_EXTRA
    return reachBodyOf(bodies, reach, HIT_ANGLE)
  }
  const shells = new Map<pure.Skeleton, pure.interaction.BodyShell>()
  const shellOf = (skeleton: pure.Skeleton): pure.interaction.BodyShell => {
    let shell = shells.get(skeleton)
    if (!shell) shells.set(skeleton, (shell = pure.interaction.bodyShellOf(skeleton)))
    return shell
  }
  const AIM = new Float64Array(6)
  const AIM_WORLD = new Float64Array(3)
  let shoulderVector: THREE_NS.Vector3 | null = null
  /** A point of `frame` carried to the world, into `out`; and back. */
  const frameOf = (other: Other): Frame => ({ x: other.place.x, y: 0, z: other.place.z, yaw: other.place.yaw })
  const LANDING_SHOULDER = new Float64Array(3)
  /** Which side of a body turned to `targetYaw` (+1 its left, -1 its right) faces the fist of `hand` of a body turned to `yaw`: the hand's own side (its x, outward: the right hand is at -x) seen from it. */
  const facingSideOf = (yaw: number, hand: 'L' | 'R', targetYaw: number): number => {
    const outward = hand === 'R' ? -1 : 1
    const wx = outward * Math.cos(yaw)
    const wz = -outward * Math.sin(yaw)
    return Math.sign(wx * Math.cos(targetYaw) - wz * Math.sin(targetYaw)) || 1
  }
  /**
   * Where the knuckles of a strike of `kind` thrown with `hand` by a body of `skeleton` turned to `yaw` go on `target` (world, into `out`), whoever throws it at whom (the player at a body about,
   * a body about at the player): on the target's guard across from the fist when `block` (the defender's hand on the fist's side as it faces it, the part the duel blocks it with: the glove or the
   * forearm, from the fist's `shoulder`, world: `strikeGuardPointOf`), else where the duel's staging lands it (`strikeLandingOf`: the face's point of the strike, the jaw's side facing the fist for a
   * hook, the trunk when the face is out of reach).
   */
  const landingOn = (
    skeleton: pure.Skeleton,
    yaw: number,
    hand: 'L' | 'R',
    shoulder: ArrayLike<number>,
    target: Target,
    kind: NonNullable<ReturnType<typeof pure.interaction.strikeKindOf>>,
    block: boolean,
    out: Float64Array,
    body: pure.BodyBlowTarget | null = null,
  ): void => {
    const skin = pure.interaction.strikeSkinOf(skeleton)
    if (body) {
      // a blow to the body: the stomach or the ribs facing the fist, or the forearm of the low guard covering them at that height (`lowBlockPointOf`)
      pure.bodyBlowPointOf(shellOf(target.skeleton), target.posed, body, facingSideOf(yaw, hand, target.frame.yaw), skin, AIM)
      if (block) {
        toFrame(target.frame, shoulder, LANDING_SHOULDER)
        pure.lowBlockPointOf(target.skeleton, target.posed, hand === 'R' ? 'L' : 'R', AIM[1]!, LANDING_SHOULDER[0]!, LANDING_SHOULDER[1]!, LANDING_SHOULDER[2]!, skin, AIM)
      }
    } else if (block) {
      toFrame(target.frame, shoulder, LANDING_SHOULDER)
      pure.interaction.strikeGuardPointOf(target.skeleton, target.posed, { hand: hand === 'R' ? 'left' : 'right', part: kind.block }, LANDING_SHOULDER[0]!, LANDING_SHOULDER[1]!, LANDING_SHOULDER[2]!, skin, AIM)
    } else pure.interaction.strikeLandingOf(skeleton, shellOf(target.skeleton), target.posed, kind.target, facingSideOf(yaw, hand, target.frame.yaw), skin, AIM)
    toWorld(target.frame, AIM, out)
  }
  /**
   * Whether `other`'s raised guard covers the line of a strike to its head (owner, 2026-12-19: "a guarda levantada bloqueia de verdade"): the player within `GUARD_COVER` of its front, its guard
   * up (`armed`, as `answerBlow` reads it), not
   * throwing a blow or a shove of its own (its arms are out until they are back: `fight`), not hurt, and no staged answer playing (a block or a dodge of its own has its arms). The fist then goes to the glove or the forearm that covers the
   * line (`landingOn` with `block`: the duel's block point on the body as it is drawn), never through it to the face.
   */
  const guardCovers = (other: Other, id: string): boolean => {
    const npc = other.npc
    const target = pure.interaction.strikeKindOf(id)?.target
    if (npc === null || target === undefined || target === 'chest' || npc.armed <= 0.85 || npc.attack || npc.shoving || npc.fight?.state === 'strike' || npc.hurt || clock < npc.caughtUntil || reactions.has(other)) return false
    // a body that did not see the blow thrown answers it with nothing (`defenceOf`): the guard it raises turning to the sound of it comes too late for it
    if (playerStrike?.id === id && playerStrike.blind.has(npc)) return false
    // a guard covers what comes from in front of the body (as the player's: `GUARD_COVER`), not a blow from behind it
    return Math.abs(yawDelta(other.place.yaw, bearingTo(other.place, playerPlace()))) <= GUARD_COVER
  }
  /** Whether `npc` holds its low guard against the player's body blow `n` (it read it in time: `answerLow`). */
  const lowBlocks = (npc: Npc, n: number): boolean => npc.lowFor === n && clock < npc.lowUntil
  /**
   * The shoulder of the player's blow of `fist` at its contact (world, into `out`), the body turned to `front`: the clip's, or crouched the joint's own height now (the clip's is the standing
   * pose's).
   */
  const fistShoulderOf = (me: MannequinAvatar, fist: NonNullable<ReturnType<Fight['fistOf']>>, out: Float64Array, front = me.root.rotation.y): void => {
    const joint = me.locomotion.id.startsWith('crouch') ? me.mannequin.nodes.get(`shoulder${fist.hand}`) : undefined
    const { x, y, z } = me.root.position
    toWorld({ x, y, z, yaw: front }, fist.shoulder, out)
    if (joint) out[1] = joint.getWorldPosition((eyeVector ??= new THREE.Vector3())).y
  }
  /** Whether the next punch may still go after `other` (`foe`): it is there, on its feet, and not on its way down or out. */
  const canBeChased = (other: Other): boolean => {
    const { npc } = other
    return (others.includes(other) || (pair?.bodies.includes(other) ?? false)) && !(npc && (npc.down || npc.knockedWay || npc.vitals.state.knockedOut))
  }
  const FIST_SHOULDER = new Float64Array(3)
  const AIM_EYE = new Float64Array(3)
  const AIM_LOOK = new Float64Array(3)
  const AIM_ORIGIN = new Float64Array(3)
  /**
   * What the aim is on now, and the way the body faces to strike there: the one choice of the mark on the screen and of every punch (owner, 2026-12-23: the mark and the blow never disagree). Along the view's crosshair;
   * with nobody in front, whoever is in reach to a side, the body turned there. Leaves the line in `AIM_EYE` and `AIM_LOOK`.
   */
  const markNow = (): { readonly mark: AimMark<Other>; readonly front: number; readonly extra: number } | null => {
    const me = avatar
    const host = options.host()
    const lead = me?.fight.fistOf('jab')
    const rear = me?.fight.fistOf(REAR_STRAIGHT)
    if (!me || !host || !lead || !rear) return null
    const { yaw, pitch, cameraMode } = host.player()
    const { x, y, z } = (host.camera as THREE_NS.Camera).position
    const look = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
    const bodies = [...others, ...(pair?.bodies ?? [])]
    const near = strideMax() > 0 ? 0 : HIT_REACH_EXTRA
    const markAt = (among: readonly Other[], front: number, extra = near): AimMark<Other> | null => {
      fistShoulderOf(me, lead, AIM_ORIGIN, front)
      fistShoulderOf(me, rear, FIST_SHOULDER, front)
      for (let c = 0; c < 3; c++) AIM_ORIGIN[c] = (AIM_ORIGIN[c]! + FIST_SHOULDER[c]!) / 2
      return punches.mark({ bodies: among, eye: AIM_EYE, look: AIM_LOOK, origin: AIM_ORIGIN, yaw: front, arm: Math.min(lead.arm, rear.arm) + strideMax(), step: strideMax(), extra })
    }
    AIM_EYE.set([x, y, z])
    aimLookOf(AIM_EYE, look, cameraMode === 'third' ? (host.aimTarget?.() ?? null) : null, AIM_LOOK)
    // the body turns to the view as it strikes (running free in the third person it may face elsewhere at the press)
    const ahead = yaw + Math.PI
    const mark = markAt(bodies, ahead)
    if (mark) return { mark, front: ahead, extra: near }
    const other = reachBodyOf(bodies, (me.fight.reachOf('jab') || 1) + reachExtra(HIT_REACH_EXTRA), HIT_ANGLE)
    if (other) {
      const front = bearingTo(playerPlace(), other.place)
      turnAim(AIM_EYE, AIM_LOOK, me.root.position, front - ahead)
      const beside = markAt([other], front)
      if (beside) return { mark: beside, front, extra: near }
      turnAim(AIM_EYE, AIM_LOOK, me.root.position, ahead - front)
    }
    // whoever the last punch went to, backing out of reach in front: this one goes after it, the whole step
    if (foe && !canBeChased(foe.other)) foe = null
    if (!foe || clock > foe.until || strideMax() <= 0) return null
    const chased = markAt([foe.other], ahead, strideMax())
    return chased && { mark: chased, front: ahead, extra: strideMax() }
  }
  /** The mark on the screen: what a punch pressed now goes to; while one plays, what it was pressed at, as the body moves (the view goes down with the player's own body and would leave it). */
  const shownMark = (me: MannequinAvatar): ShownMark | null => {
    if (kickMark && me.fight.state === 'strike' && pure.isKickClip(me.fight.strike ?? '')) return punches.markOn(kickMark, AIM_ORIGIN)
    const lock = me.fight.state === 'strike' && me.fight.strike === playerStrike?.id ? playerStrike.lock : null
    const fist = lock && me.fight.strike ? me.fight.fistOf(me.fight.strike) : null
    if (!lock || !fist) return markNow()?.mark ?? null
    fistShoulderOf(me, fist, AIM_ORIGIN, lock.front)
    punches.follow({ ...lock, region: lock.marked }, AIM_ORIGIN, 0, AIM_LOOK)
    return { region: lock.marked, direct: lock.direct, point: [AIM_LOOK[0]!, AIM_LOOK[1]!, AIM_LOOK[2]!] }
  }
  /** The player and the hips of a body on the floor, as `blockedBy` keeps them apart. */
  const roundOf = (other: Other): RoundStep => {
    const { x, z } = playerPlace()
    const middle = drawnPlaceOf(other)
    return { from: [x, z], middle: [middle.x, middle.z], apart: Math.max(PLAYER_RADIUS + BODY_RADIUS, SEPARATION) }
  }
  /** Whether punch `id` of `fist` gets to the region of `lock` (its body as `posed`, the point at `at` from where the player stands) with the player at `spot`. `spare`: with that much of its reach left, metres. */
  const reachesFrom = (me: MannequinAvatar, id: string, fist: NonNullable<ReturnType<Fight['fistOf']>>, lock: PunchLock<Other>, at: ArrayLike<number>, [sx, sz]: readonly [number, number], posed = lock.body.posed, spare = STOOP_SPARE * 2): boolean => {
    const { x, z } = playerPlace()
    // the side of the region the fist meets from there
    fistShoulderOf(me, fist, FROM_THERE, Math.atan2(at[0]! - sx, at[2]! - sz))
    FROM_THERE[0] = FROM_THERE[0]! + sx - x
    FROM_THERE[2] = FROM_THERE[2]! + sz - z
    REACHED.set(FROM_THERE)
    punches.follow(lock, FROM_THERE, pure.interaction.strikeSkinOf(me.skeleton), FROM_THERE, undefined, posed)
    FROM_THERE[0] = FROM_THERE[0]! - (sx - x)
    FROM_THERE[2] = FROM_THERE[2]! - (sz - z)
    // turned from where it faces as it is thrown, which leaves the point a little to a side, and with the reach left not a place too near for the arm to fold
    const gets = (left: number): boolean => me.stoopShortOf(id, FROM_THERE, lock.front, 0, left || WHOLE_REACH) === 0
    // (whether it is bare from there costs the most to know: last)
    return (spare === 0 || gets(spare)) && gets(0) && punches.bare(lock, REACHED, posed)
  }
  /** Too little left of its reach to move anything: with it `stoopShortOf` only says whether the fist gets there, not how far from there it stops. */
  const WHOLE_REACH = Number.MIN_VALUE
  const FROM_THERE = new Float64Array(3)
  const REACHED = new Float64Array(3)
  /** The place round the body on the floor of `lock` from where punch `id` of `fist` gets to its region, `short` metres of `at` (world) from where the player stands (`groundStandOf`); null with none within a blow's step. */
  const standRoundOf = (me: MannequinAvatar, id: string, fist: NonNullable<ReturnType<Fight['fistOf']>>, lock: PunchLock<Other>, at: ArrayLike<number>, short: number): readonly [number, number] | null => {
    const round = roundOf(lock.body)
    const [x, z] = round.from
    const flat = Math.hypot(at[0]! - x, at[2]! - z)
    const standWith = (spare: number): readonly [number, number] | null => groundStandOf({
      ...round,
      max: strideMax() * ROUND_STRIDE,
      free: (spot, before) => !blockedBy(spot[0], spot[1], PLAYER_RADIUS, round.from) && roomLets(before, spot),
      // the body is planned only where it is as much nearer as the fist lacks; at the end of the step the fist lands up to 3 cm short of the plan: with that much of its reach left, or the next region takes it
      reaches: (spot) => (short === Infinity || flat - Math.hypot(at[0]! - spot[0], at[2]! - spot[1]) >= short) && reachesFrom(me, id, fist, lock, at, spot, undefined, spare),
    })
    if (lock.answer === 'leg') return standWith(FIST_TOLERANCE)
    // the straight of the rear hand goes where the shorter punches do not get (`lowStrikeOf`): with all of its reach before the next region is taken
    return id === REAR_STRAIGHT ? (standWith(FIST_TOLERANCE) ?? standWith(0)) : standWith(STOOP_SPARE)
  }
  /** The seconds the player goes with its body up on its way to where it strikes `lock` from beside the body lying (`PunchLock.stand`). */
  const besideSecondsOf = (lock: PunchLock<Other> | null): number => {
    if (!lock?.stand || lock.beside === undefined) return 0
    const { x, z } = playerPlace()
    return Math.min(BESIDE_UP, Math.hypot(lock.stand[0] - x, lock.stand[1] - z) / BESIDE_SPEED)
  }
  let groundBeside: { readonly of: pure.Skeleton; readonly aim: GroundBesideAim } | null = null
  const groundBesideOf = ({ skeleton }: MannequinAvatar): GroundBesideAim => (groundBeside?.of === skeleton ? groundBeside : (groundBeside = { of: skeleton, aim: createGroundBeside(skeleton) })).aim
  /** The searches are being got ready with nothing pressed: one piece of one of them, and `besidePending` while there is more. */
  let besideAhead = false
  let besidePending = false
  /** The place from where punch `id` gets to the region of `lock` with the player's own legs out of the body lying (`createGroundBeside`), the region at `at` as it is from here; null with none. */
  const besideStandOf = (me: MannequinAvatar, id: string, fist: NonNullable<ReturnType<Fight['fistOf']>>, lock: PunchLock<Other>, at: ArrayLike<number>): GroundBeside | null => {
    const contactPose = me.fight.contactPoseOf(id)
    if (!contactPose || strideMax() <= 0) return null
    const { x, z } = playerPlace()
    const { body, region, front } = lock
    const free = (spot: readonly [number, number], from: readonly [number, number]): boolean => !blockedBy(spot[0], spot[1], PLAYER_RADIUS, from) && roomLets(from, spot)
    const { cameraMode, pitch: looksUp } = options.host()!.player()
    const pitch = cameraMode === 'first' ? looksUp : null
    const isSame = (known: BesideSearch): boolean => known.id === id && known.other === body && known.region === region
    const isStill = (known: BesideSearch): boolean => isSame(known) && (pitch === null ? known.pitch === null : known.pitch !== null && Math.abs(known.pitch - pitch) < BESIDE_TURNED) && Math.hypot(known.from[0] - x, known.from[1] - z) < BESIDE_STILL
      && Math.cos(known.front - front) > Math.cos(BESIDE_TURNED) && Math.hypot(known.at[0]! - at[0]!, known.at[1]! - at[1]!, known.at[2]! - at[2]!) < BESIDE_KEPT
      && known.around.length === others.length * 2 && others.every(({ place }, i) => Math.hypot(known.around[i * 2]! - place.x, known.around[i * 2 + 1]! - place.z) < BESIDE_STILL)
      && (!known.found || free(known.found.spot, known.from))
    let search = besides.find(isStill)
    if (!search) {
      // what was looked for before of the same is not asked again
      const stale = besides.findIndex(isSame)
      if (stale >= 0) besides.splice(stale, 1)
      const from = [x, z] as const
      const point = Float64Array.from(at)
      const { middle, apart } = roundOf(body)
      search = {
        pitch, id, other: body, region, from, front, at: point, around: others.flatMap(({ place }) => [place.x, place.z]),
        steps: groundBesideOf(me).search({
          from,
          at: point,
          yaw: front,
          faced: FACED * DEG,
          floor: me.root.position.y,
          max: strideMax() * BESIDE_STRIDE,
          lying: lyingSkin,
          strike: id,
          contactPose,
          middle,
          apart,
          downAt: me.groundPoseOf,
          free: (spot) => free(spot, from),
          sees: pitch === null ? undefined : ([ex, ey, ez]) => {
            const ahead = (point[0]! - ex) * Math.sin(front) + (point[2]! - ez) * Math.cos(front)
            return pitch - Math.atan2(point[1]! - ey, ahead) < BESIDE_SEEN * DEG
          },
          reaches: (spot) => reachesFrom(me, id, fist, lock, point, spot, undefined, FIST_TOLERANCE),
        }),
      }
      besides.unshift(search)
      besides.length = Math.min(besides.length, BESIDES)
    }
    if (search.found !== undefined) return search.found
    readLying(body)
    do {
      const { done, value } = search.steps.next()
      if (done) return (search.found = value)
    } while (!besideAhead)
    besidePending = true
    return null
  }
  /** The punches whose way down is planned (`LOW_PUNCHES`): the same list for as long as the body and the hand that leads are. */
  let lowPlans: { readonly of: MannequinAvatar; readonly lead: pure.Side; readonly strikes: Parameters<GroundBesideAim['warm']>[0] } | null = null
  const lowPlansOf = (me: MannequinAvatar): Parameters<GroundBesideAim['warm']>[0] => {
    if (lowPlans?.of === me && lowPlans.lead === playerLead) return lowPlans.strikes
    const strikes = LOW_PUNCHES.flatMap((strike) => {
      const contactPose = me.fight.contactPoseOf(strike)
      return contactPose ? [{ strike, contactPose, faced: FACED * DEG, downAt: me.groundPoseOf }] : []
    })
    // (kept once every clip is there)
    if (strikes.length === LOW_PUNCHES.length) lowPlans = { of: me, lead: playerLead, strikes }
    return strikes
  }
  /** With somebody lying at hand and nothing thrown, the places a click would punch it from are looked for before it, a piece a frame. */
  const prepareBeside = (): void => {
    if (!others.some((other) => other.npc?.down?.phase === 'lie' && distanceOf(other) < BESIDE_NEAR)) return
    // (a body getting up or going back down under the aim has no place beside it to look for, and asking its punch plans it whole)
    const aimed = markNow()?.mark.body
    if (aimed?.npc?.down?.phase !== 'lie' || isMoving(aimed)) return
    besideAhead = lockQuick = true
    besidePending = false
    try {
      for (const id of LOW_PUNCHES) if (!besidePending) lockPunch(id)
    } finally {
      besideAhead = lockQuick = false
    }
  }
  /** A punch is only being chosen (`lowStrikeOf`): with no place for the legs beside a body lying there is no more to know of it yet. */
  let lockQuick = false
  /** An arm lying is too thin for a fist from a body moved off its plan by even a centimetre: a punch at one is thrown as it was, its legs not kept out yet. */
  const ARM_REGION = /^(upperArm|foreArm|forearm|hand)/
  /** Who the player punches on the floor, for its legs to keep out of (`MannequinAvatar.keepLegsOut`): from the punch on, until it walks off, throws something else or that body is up. */
  let atFeet: Other | null = null
  /** The body the player's kick felled as it will be drawn this frame, lying there (`KickLock.fallen`), for as long as the player gives it room: asked once. */
  let felled: pure.BodySkin | null = null
  const lyingAtFeet = (): pure.BodySkin | null => {
    const fallen = felled
    felled = null
    if (fallen) return fallen
    const strike = avatar?.fight.state === 'strike' ? avatar.fight.strike : null
    if (strike && avatar?.fight.timeline && strike === groundKick?.id && groundKick.other.npc?.down) {
      // (the kick over, nobody is at the feet: the body punched before it is let go of)
      atFeet = null
      readLying(groundKick.other)
      return lyingSkin
    }
    if (strike && (strike === SHOVE_STRIKE || pure.isKickClip(strike))) atFeet = null
    else if (strike && playerStrike?.id === strike) atFeet = playerStrike.lock?.lying && !ARM_REGION.test(playerStrike.lock.region) ? playerStrike.lock.body : null
    const [kx, kz] = options.slot.view?.walkIntent ?? [0, 0]
    // (struck, it may rise on the next frame, through the legs as they stand back up: they keep out of it until it is on its feet)
    if (atFeet && (!atFeet.npc?.down || kx !== 0 || kz !== 0)) atFeet = null
    if (!atFeet) return null
    readLying(atFeet)
    return lyingSkin
  }
  /** How far the player may step toward `at` (world) before a body (`blockedBy`) or the room is in its way, up to the longest step of a blow, metres. */
  const stepRoomTo = (at: ArrayLike<number>): number => {
    const { x, z } = playerPlace()
    const dx = at[0]! - x, dz = at[2]! - z
    const flat = Math.hypot(dx, dz) || 1
    const from = [x, z] as const
    let last: readonly [number, number] = from
    let go = 0
    while (go < strideMax()) {
      const next = [x + (dx / flat) * (go + STEP_LOOK), z + (dz / flat) * (go + STEP_LOOK)] as const
      if (blockedBy(next[0], next[1], PLAYER_RADIUS, from) || !roomLets(last, next)) break
      last = next
      go += STEP_LOOK
    }
    return go
  }
  /** The body of `lock` as it is when the punch gets to it (`PunchLock.meets`), or as it is now: once there, or not on its way (`isMoving`; one that went back down goes on to the floor after its fall ends). */
  const metPosed = ({ body, meets }: PunchLock<Other>): pure.PosedSkeleton => {
    const down = body.npc?.down
    return meets !== undefined && meets > clock && down && (down.phase === 'rise' || down.again) ? risenAt(body.skeleton, down, meets - clock, struckOf(body)) : body.posed
  }
  /** The punch `id` at the body of `lock`, getting up or going back down, as it is by the contact (`risingPunchOf`), its own clip there in `least` seconds; the point stays in `AIM_WORLD`. Null when the fist gets to nothing of it. */
  const risingLockOf = (me: MannequinAvatar, id: string, fist: NonNullable<ReturnType<Fight['fistOf']>>, lock: PunchLock<Other>, least: number, regions = pure.GROUND_PUNCH_REGIONS): PunchLock<Other> | null => {
    const { body } = lock
    const down = body.npc!.down!
    const skin = pure.interaction.strikeSkinOf(me.skeleton)
    const posedIn = (ahead: number): pure.PosedSkeleton => {
      const posed = risenAt(body.skeleton, down, ahead, struckOf(body))
      PLANNED.other = body
      drawnPlaceOf(body, posed, PLANNED)
      return posed
    }
    const { x, z } = playerPlace()
    const from = [x, z] as const
    const plan = risingPunchOf({
      marked: lock.marked,
      all: regions,
      least,
      secondsTo: (height) => stoopedContactOf(me.skeleton, fist, height - me.root.position.y, least),
      bareIn: (ahead) => punches.bareOf(lock, { eye: AIM_EYE, look: AIM_LOOK, shoulder: FIST_SHOULDER, reach: fist.arm + strideMax() }, posedIn(ahead)).filter((region) => regions.includes(region)),
      pointIn: (region, ahead, out) => punches.follow({ ...lock, region, meets: clock + ahead }, FIST_SHOULDER, skin, out, undefined, posedIn(ahead)),
      spare: STOOP_SPARE,
      reaches: (at, spare) => me.stoopShortOf(id, at, lock.front, stepRoomTo(at), spare) <= FIST_TOLERANCE,
      standFor: (region, ahead, at) => {
        const posed = posedIn(ahead)
        return besideOf({ from, middle: [PLANNED.x, PLANNED.z], max: strideMax(), takes: (spot) => !blockedBy(spot[0], spot[1], PLAYER_RADIUS, from) && roomLets(from, spot) && reachesFrom(me, id, fist, { ...lock, region, meets: clock + ahead }, at, spot, posed) })
      },
    }, AIM_WORLD)
    PLANNED.other = null
    return plan && { ...stoopedLockOf(lock, plan.region), meets: clock + plan.contactIn, ...(plan.stand ? { stand: plan.stand } : {}) }
  }
  /**
   * The shove of a body on the floor or getting up: at the part of its trunk nearest to the aim that both palms get to (`pure.PUSH_REGIONS`, as on one standing), with some of the reach left when there is the way for
   * it; only with none of the trunk in reach, at what else is.
   */
  const shoveDownAt = (me: MannequinAvatar, fist: NonNullable<ReturnType<Fight['fistOf']>>, lock: PunchLock<Other>, least: number): PunchLock<Other> => {
    const lying = lock.lying ?? []
    for (const regions of [pure.PUSH_REGIONS, pure.GROUND_PUNCH_REGIONS]) {
      if (isMoving(lock.body)) {
        const met = risingLockOf(me, SHOVE_STRIKE, fist, { ...lock, marked: lying.find((region) => regions.includes(region)) ?? lock.marked }, least, regions)
        if (met) return met
        continue
      }
      for (const spare of [STOOP_SPARE, STOOP_SPARE / 2, 0]) for (const region of lying) {
        if (!regions.includes(region)) continue
        const low = stoopedLockOf(lock, region)
        punches.follow(low, FIST_SHOULDER, pure.interaction.strikeSkinOf(me.skeleton), AIM_WORLD)
        const short = me.stoopShortOf(SHOVE_STRIKE, AIM_WORLD, lock.front, stepRoomTo(AIM_WORLD), spare)
        if (short <= PALM_PLANNED) return low
        // (sooner round the body than with the arms at their end)
        const stand = spare === STOOP_SPARE && region === lying.find((other) => regions.includes(other)) && lock.body.npc?.down?.phase === 'lie' ? standRoundOf(me, SHOVE_STRIKE, fist, low, AIM_WORLD, short) : null
        if (stand) return { ...low, stand }
      }
    }
    return lock
  }
  /** The region punch `id` is thrown at as it is pressed: on the body marked (`markNow`, `PunchAim.lock`), the reach counted from the fist's shoulder; on one getting up or going back down, as it is by the contact, `least` seconds away by the punch's own clip. */
  const lockPunch = (id: string, least = avatar?.fight.phasesOf(id)?.impact ?? 0): PunchLock<Other> | null => {
    const me = avatar
    const fist = me?.fight.fistOf(id)
    const at = markNow()
    if (!me || !fist || !at) return null
    const { mark, front, extra } = at
    fistShoulderOf(me, fist, FIST_SHOULDER, front)
    const lock = punches.lock({
      strike: id,
      mark,
      eye: AIM_EYE,
      look: AIM_LOOK,
      shoulder: FIST_SHOULDER,
      yaw: front,
      // the arm and the step in: what is farther is out of reach
      arm: fist.arm + strideMax(),
      extra,
      sideOf: (theirs) => facingSideOf(front, fist.hand, theirs),
      headInReach: (other) => pure.interaction.strikeTrunkHeightOf(me.skeleton, shellOf(other.skeleton)) === null,
      regions: id === SHOVE_STRIKE ? SHOVE_REGIONS : undefined,
    })
    // at the hips or a leg: the body goes down for it when that gets the fist there, else the nearest region it takes standing
    if (!lock || me.locomotion.id.startsWith('crouch')) {
      // (one on its way is met where it is by the contact, as by a punch thrown standing: the fist went to where it had been)
      const met = lock?.lying && id !== SHOVE_STRIKE && isMoving(lock.body) ? risingLockOf(me, id, fist, lock, least) : null
      if (met) return met
      // (the point of a body on the floor, for the time the crouched punch takes to it: `struck`)
      if (lock?.lying) punches.follow(lock, FIST_SHOULDER, pure.interaction.strikeSkinOf(me.skeleton), AIM_WORLD)
      return lock
    }
    if (id === SHOVE_STRIKE && lock.lying) return shoveDownAt(me, fist, lock, least)
    if (lock.lying && isMoving(lock.body)) return risingLockOf(me, id, fist, lock, least) ?? lock
    // a body on the floor: the bare region nearest to the aim that the fist gets to
    // (an arm lying over the body is nearer to the aim than what is under it, and thin: with the aim on something else it comes last)
    const lying = lock.lying && !ARM_REGION.test(lock.region) ? [...lock.lying.filter((region) => !ARM_REGION.test(region)), ...lock.lying.filter((region) => ARM_REGION.test(region))] : lock.lying
    for (const region of lying ?? (lock.stoopFor ? [lock.stoopFor] : [])) {
      const low = stoopedLockOf(lock, region)
      punches.follow(low, FIST_SHOULDER, pure.interaction.strikeSkinOf(me.skeleton), AIM_WORLD)
      const beside = lock.body.npc?.down?.phase === 'lie' && !ARM_REGION.test(region) ? besideStandOf(me, id, fist, low, AIM_WORLD) : null
      if (besideAhead && besidePending) return null
      if (beside && ((beside.clear && beside.seen) || !lockQuick)) return { ...low, stand: beside.spot, beside: beside.clear }
      if (lockQuick && lock.body.npc?.down?.phase === 'lie') return { ...low, beside: false }
      const short = me.stoopShortOf(id, AIM_WORLD, front, lock.lying ? stepRoomTo(AIM_WORLD) : undefined)
      if (short === 0) return low
      // past the hips of the body lying, or where the arm would stop just short of it, the player goes round to it (not to one still falling from its feet, whose place changes under the way)
      const stand = lock.body.npc?.down?.phase === 'lie' ? standRoundOf(me, id, fist, low, AIM_WORLD, short) : null
      if (stand) return { ...low, stand }
      if (short <= FIST_TOLERANCE) return low
    }
    // an uppercut comes from under: to the trunk of somebody small, lower than its arm gets with no room left to step in, the body goes down too
    if (id !== UPPERCUT || lock.lying || lock.answer === 'head') return lock
    punches.follow(lock, FIST_SHOULDER, pure.interaction.strikeSkinOf(me.skeleton), AIM_WORLD)
    if (FIST_SHOULDER[1]! - AIM_WORLD[1]! < UPPERCUT_LOW * fist.arm || pure.strikeStepOf(FIST_SHOULDER, fist.arm, AIM_WORLD) <= stepRoomTo(AIM_WORLD) + FIST_TOLERANCE) return lock
    return me.stoopShortOf(id, AIM_WORLD, front) <= FIST_TOLERANCE ? { ...stoopedLockOf(lock, lock.region), stoopFor: lock.region } : lock
  }
  const onAim = (lock: PunchLock<Other> | null): boolean => !!lock && lock.inReach && lock.region === lock.stoopFor
  const stoops = (lock: PunchLock<Other> | null): boolean => !!lock && (lock.lying !== null || lock.region === lock.stoopFor)
  /** Whether the fist gets to a body on its way only from beside where the player stands (or not at all). */
  const goesRound = (lock: PunchLock<Other>): boolean => lock.lying !== null && isMoving(lock.body) && (lock.meets === undefined || lock.stand !== undefined)
  /** The blow thrown when `id` is asked: a punch or a push whose arm cannot is the other arm's, else a kick; null with nothing to throw. */
  const strikeByArms = (id: string): string | null => {
    const asked = lowStrikeOf(id), me = avatar
    if (!me || !playerHands) return asked
    const able = blowByArms(playerHands, asked, (blow) => handOfBlow(me, blow))
    if (able !== null) return able
    if (playerWounds && !playerWounds.canKick) {
      tell(locale === 'en' ? 'Arms and leg badly hurt: no blow' : 'Braços e perna muito feridos: não dá para golpear')
      return null
    }
    const kick = kickClipOf(me, 'front', pure.kickLegOf('rear', playerLead))
    // (what cannot be thrown waits for nothing: the fight presses no clip it has not)
    if (kick !== null && me.fight.phasesOf(kick) !== null) return kick
    pressedGroundKick = null
    pressedRisingKick = null
    return null
  }
  /** The punch thrown when `id` is asked: at a leg the fist of `id` does not get to with the body down (the lead one at a shin), or to a body getting up from where the player stands, the straight of the rear hand if it does. */
  const lowStrikeOf = (id: string): string => {
    // (a shove is both palms, never a fist instead; one nearly up is stood up as it is thrown: `struck`)
    if (id === SHOVE_STRIKE) return id
    if (id !== REAR_STRAIGHT) {
      // over a body lying with no place for the player's legs beside it that this punch gets there from, in its own view, the straight that has one
      lockQuick = true
      const quick = lockPunch(id)
      const rear = quick?.beside === false && !ARM_REGION.test(quick.region) ? lockPunch(REAR_STRAIGHT) : null
      lockQuick = false
      if (rear?.beside && rear.region === quick?.region) return REAR_STRAIGHT
    }
    let lock = lockPunch(id)
    // (out of its reach, the body goes on getting up: it is on its feet once the fist is there, `hit`)
    if (lock?.inReach && isNearlyUp(lock.body)) {
      standUp(lock.body)
      lock = lockPunch(id)
    }
    if (!lock?.stoopFor || (onAim(lock) && !goesRound(lock))) return id
    const rear = lockPunch(REAR_STRAIGHT)
    return onAim(rear) || (goesRound(lock) && rear?.meets !== undefined && !rear.stand) ? REAR_STRAIGHT : id
  }
  /**
   * Where the knuckles of strike `id`, thrown with `hand`, go on the body in reach (`targetOf`), every frame until its end: the region of it the aim picked (`PunchAim.follow`; the face where the duel's staging
   * lands it: `landingOn`); on a block, the guard it stops on; on a dodge, where the face was when the strike started, which the head has left. Null with nobody in reach: the strike goes in the air.
   */
  const blowAimOf = (id: string, hand: 'L' | 'R', undefended: boolean, blow: PlayerStrike | null): StrikeAim | null => {
    const rising = risingKick?.id === id ? risingKick : null
    if (rising?.up) return null
    if (rising) {
      return (out) => {
        if (!active || !rising.other.npc?.down) return false
        risingPointOf(rising.other, rising.region, KICK_FROM, 0, out)
        return true
      }
    }
    const other = targetOf(id, blow)
    const kind = pure.interaction.strikeKindOf(id)
    const me = avatar
    if (!other || !kind || !me || other === running?.other) return null
    const shoulder = me.mannequin.nodes.get(`shoulder${hand}`)
    const at = new Float64Array(3)
    let dodged: Float64Array | null = null
    const lock = blow?.id === id ? blow.lock : null
    const skin = pure.interaction.strikeSkinOf(me.skeleton)
    const n = blow?.n ?? -1
    /** What it was last on: its low guard, what answers it, and whether the face shows to the fist. Asked again in the same frame (`StrikeAim.again`) these and the shoulder (`at`) stay. */
    let onLow = false
    let defence: Reaction['defence'] = null
    let faced = false
    const fromShoulder = (joint: THREE_NS.Object3D): void => {
      const world = joint.getWorldPosition((shoulderVector ??= new THREE.Vector3()))
      at[0] = world.x
      at[1] = world.y
      at[2] = world.z
    }
    const aimed = (out: Float64Array, again: boolean): boolean => {
      if (!active || avatar !== me) return false
      // at the trunk or a shoulder: the region as the body stands now, or the forearm of its low guard when it read the blow (`lowBlocks`)
      if (lock && (lock.lying || lock.answer !== 'head')) {
        const fist = me.fight.fistOf(id)
        if (!fist) return false
        if (!again) onLow = !undefended && !lock.lying && other.npc !== null && lowBlocks(other.npc, n)
        if (onLow && shoulder) {
          if (!again) fromShoulder(shoulder)
          punches.onLowGuard(lock, hand, at, skin, out)
          return true
        }
        if (!again) fistShoulderOf(me, fist, at, undefended ? lock.front : me.root.rotation.y)
        // (lying, it curls up round the fist as this frame draws it, not as the last one did)
        punches.follow(lock, at, skin, out, hand, lock.meets === undefined && struckOf(lock.body) ? nextPosed(lock.body, frameSeconds) : metPosed(lock))
        return true
      }
      if (!again) defence = undefended ? null : (reactions.get(other)?.defence ?? (guardCovers(other, id) ? 'block' : null))
      const target: Target = { skeleton: other.skeleton, posed: other.posed, frame: frameOf(other) }
      if (defence === 'block' && shoulder) {
        // the fist's shoulder, where the guard is met from
        if (!again) fromShoulder(shoulder)
        landingOn(me.skeleton, me.root.rotation.y, hand, at, target, kind, true, out)
        return true
      }
      if (defence === 'dodge' && dodged) {
        out.set(dodged)
        return true
      }
      const fist = lock ? me.fight.fistOf(id) : null
      if (fist && !again) fistShoulderOf(me, fist, at, undefended && lock ? lock.front : me.root.rotation.y)
      if (lock && fist && !again) faced = punches.onFace(lock, at)
      if (lock && fist && !faced) punches.follow(lock, at, skin, out)
      else landingOn(me.skeleton, me.root.rotation.y, hand, at, target, kind, false, out)
      if (defence === 'dodge') dodged = Float64Array.from(out)
      return true
    }
    return Object.assign((out: Float64Array) => aimed(out, false), { again: (out: Float64Array) => aimed(out, true) })
  }
  /** `stepRoomTo` the point in `AIM_WORLD`, the body of `lock` where it is by the contact. */
  const roomToMeet = (lock: PunchLock<Other>): number => {
    PLANNED.other = lock.body
    drawnPlaceOf(lock.body, metPosed(lock), PLANNED)
    const room = stepRoomTo(AIM_WORLD)
    PLANNED.other = null
    return room
  }
  /** A punch kept until the one playing opened, at a body on the floor: what that one did to it changed where its regions are, so its own is picked again as it begins. */
  const relockLow = (id: string): void => {
    const { lock, started } = playerStrike ?? {}
    const timeline = avatar?.fight.timeline
    if (!playerStrike || playerStrike.id !== id || !lock || !timeline || started === roundFor || !isLow(lock.body)) return
    const now = lockPunch(id, timeline.times.contact - timeline.times.start - timeline.time)
    if (now?.body === lock.body && now.inReach) playerStrike = { ...playerStrike, lock: now, target: now.zone }
  }
  /** The aim of strike `id` as it begins (`MannequinAvatar.aimStrikes`): the body and the region picked when it was pressed are its own from here on. */
  const strikeAimOf = (id: string, hand: 'L' | 'R'): StrikeAim | null => {
    // the kick before it landed with its leg not laid (a body off its feet): answered from where it was last
    if (landingKick) kickLanded(landingKick, KICK_TOLERANCE)
    landingKick = laidKick = null
    kickBegins(id)
    const kicking = pure.isKickClip(id) ? kickAimOf(id) : null
    if (kicking || (pure.isKickClip(id) && !risingKick)) return kicking
    if (id === SHOVE_STRIKE) {
      playerShove = pressedShove
      shovedLast = playerShove?.other ?? null
    }
    // (a shove down, or from half a metre, has no lock of its own: its aim is the punches')
    const shoving = id === SHOVE_STRIKE ? shoveAimOf() : null
    if (shoving) return shoving
    playerStrike = pressedStrike
    roundFor = avatar?.fight.started ?? -1
    relockLow(id)
    const point = blowAimOf(id, hand, false, playerStrike)
    const shoved = id === SHOVE_STRIKE ? (playerShove?.other ?? null) : null
    if (point && shoved && avatar) {
      const { drawn, root, skeleton } = avatar
      const them = { skeleton: shoved.skeleton, shell: shellOf(shoved.skeleton), posed: shoved.posed, frame: () => frameOf(shoved) }
      const me = { skeleton, drawn, root }
      Object.assign(point, playerStrike?.lock?.lying ? shoveDownOf(avatar, playerStrike.lock, point) : { beside: palmBesideOf(me, them, point) })
    }
    const lock = playerStrike?.lock ?? null
    return point && lock ? Object.assign(point, { stoops: stoops(lock), floor: lock.lying && point(AIM_WORLD) ? roomToMeet(lock) : undefined, stand: lock.stand, least: besideSecondsOf(lock), moves: lock.meets !== undefined || (lock.lying !== null && (id === SHOVE_STRIKE || lock.region === 'head')) }) : point
  }
  /**
   * How far short of the point strike `id` aims at the player's knuckles stop (metres, 0 when they reach it; no end to it with the point out of the player's front): the arm's reach from the shoulder as the
   * clip has it at the contact (`FistOf`), against the aim. `pressed` is a punch just pressed: it aims at the body as it stands undefended (the body has not answered yet).
   */
  const shortOf = (id: string, pressed: boolean): number => {
    const me = avatar
    const fist = me?.fight.fistOf(id)
    const point = me && fist ? blowAimOf(id, fist.hand, pressed, pressed ? pressedStrike : playerStrike) : null
    if (!me || !fist || !point || !point(AIM_WORLD)) return 0
    // with the body down it is the arm's own shortfall (before the contact: it was measured as the punch was locked)
    if (stoops((pressed ? pressedStrike : playerStrike)?.lock ?? null)) return pressed ? 0 : me.aimed?.id === id ? me.aimed.shortBy : Infinity
    const yaw = pressed ? (pressedStrike?.lock?.front ?? playerPlace().yaw + Math.PI) : me.root.rotation.y
    fistShoulderOf(me, fist, FIST_SHOULDER, yaw)
    const dx = AIM_WORLD[0]! - FIST_SHOULDER[0]!
    const dz = AIM_WORLD[2]! - FIST_SHOULDER[2]!
    const flat = Math.hypot(dx, dz)
    if (flat > fist.arm / 3 && dx * Math.sin(yaw) + dz * Math.cos(yaw) < flat * Math.cos((PUNCH_OPENING + PUNCH_DRIFT) * DEG)) return Infinity
    if (pressed && strideMax() > 0) return Math.max(0, pure.strikeStepOf(FIST_SHOULDER, fist.arm, AIM_WORLD) - strideMax())
    return Math.max(0, Math.hypot(flat, AIM_WORLD[1]! - FIST_SHOULDER[1]!) - fist.arm)
  }
  /** The staging of the strike `id` on `other`, from the cache; asked for off the frame when it is not there. */
  const stagingOfStrike = (id: string, other: Other): Staged | null => {
    const player = playerBody()
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === id)
    if (!player || !action) return null
    const staging = stagingOf(action, [player, [other.body, other.skeleton]])
    if (!staging.staged) staging.ask(() => undefined)
    return staging.staged
  }
  /** The blow `id` taken by `other` standing about: a fighter shakes it off with its guard up; the others hold the place hurt, back away, and stay wary. */
  const takenBlow = (other: Other, npc: Npc, id: string): void => {
    engage(npc, 0)
    npc.outcome = 'receive'
    landed++
    const temperament = npc.casting.temperament
    if (temperament === 'fighter') {
      npc.armedUntil = clock + 3
      return
    }
    // where it landed on this body: the blow goes to the trunk when the face is out of the player's reach (a child, a tall adult), as the staging has it
    const aimed = pure.interaction.strikeKindOf(id)?.target ?? 'face'
    const target = aimed !== 'chest' && avatar && pure.interaction.strikeTrunkHeightOf(avatar.skeleton, pure.interaction.bodyShellOf(other.skeleton), aimed) !== null ? 'chest' : aimed
    npc.hurt = { t: 0, place: hurtPlaceOf(other.skeleton, target), count: temperament === 'untrained' ? 2 : 1, backed: false, body: null }
    npc.hand.reset()
    npc.after = null
  }
  /**
   * A blow of the player to `other`'s body landed (owner, 2026-12-19: "golpes por baixo"): every body folds over the stomach or bends over the ribs hit (`createBodyBlowLayer`), a hand going to the
   * place (a blow to the chest or a shoulder: the flinch, `layFlinch`); the untrained back away two steps, the defensive one, a fighter keeps its ground with its guard up.
   */
  const takenBody = (other: Other, npc: Npc, place: pure.BodyBlowPlace | 'chest'): void => {
    engage(npc, 0)
    npc.outcome = 'receive'
    landed++
    bodyLanded++
    const temperament = npc.casting.temperament
    npc.hurt = { t: 0, place: place === 'chest' ? hurtPlaceOf(other.skeleton, place) : pure.bodyHurtPlaceOf(other.skeleton, place), count: temperament === 'untrained' ? 2 : 1, backed: temperament === 'fighter', body: place === 'chest' ? null : place }
    npc.hand.reset()
    npc.after = null
    npc.combo = null
    if (temperament === 'fighter') npc.armedUntil = clock + 3
  }
  /**
   * A body blow of the player thrown at `other`, `toContact` seconds from its contact: the body reads it and drops its elbows over the trunk (its low guard) by the same rule it blocks a blow to
   * the head with (`defenceOf`: seen, in reach, its reaction and the block's move in time; a defensive body and a fighter block, an untrained one takes it). No staging: the low guard is its
   * own layer.
   */
  const answerLow = (other: Other, npc: Npc, id: string, toContact: number, reached: boolean, n: number): void => {
    const news: BlowNews = { attack: id, toContact, armed: npc.armed > 0.85, sees: sees(other.place.yaw + npc.head.yaw * DEG, bearingTo(other.place, playerPlace())), inReach: reached }
    const defence = npc.vitals.state.knockedOut || npc.attack || clock < npc.caughtUntil ? 'receive' : defenceOf({ ...npc.casting, style: 'block' }, news)
    npc.outcome = null
    if (defence === 'receive') return
    npc.lowAt = clock + pure.interaction.duelReactionOf(skillOf(npc.casting.temperament)) + (news.armed ? 0 : UNARMED_EXTRA)
    npc.lowUntil = clock + toContact + LOW_HOLD
    npc.lowFor = n
  }
  /** A punch of the player to a thigh or a shin: the leg gives as under a kick there, less (`legHurt`), the body hardly pushed. */
  const legPunched = (other: Other, npc: Npc, region: pure.AimRegion): void => {
    engage(npc, 0)
    npc.outcome = 'receive'
    landed++
    bodyLanded++
    npc.after = null
    npc.combo = null
    legHurt(other, npc, region.endsWith('L') ? 'thighL' : 'thighR', region.startsWith('shin') ? 'shin' : 'thigh', true)
    if (npc.casting.temperament === 'fighter') npc.armedUntil = clock + 3
  }
  /** What a body does once it dodged or blocked: a fighter counters, the others step back. */
  const answeredBlow = (npc: Npc, defence: Defence): void => {
    npc.vitals.spend(defence === 'block' ? 'block' : 'dodge')
    npc.outcome = defence
    npc.armedUntil = clock + 3
    npc.after = npc.casting.temperament === 'fighter' ? { kind: 'counter', at: clock + COUNTER_AFTER, attack: counterOf(defence), count: 0 } : { kind: 'back', at: clock + BACK_AFTER, attack: '', count: 1 }
  }
  /**
   * A blow thrown at `other`, `toContact` seconds from its contact, seen from the body's side: it answers only a blow it sees (its head within the view cone of the player), that
   * reaches it, and with the time left for the defence (`defenceOf`). The defence is the body's track of the duel's staging, started so that it is in place at the contact; when the
   * staging is not there yet (asked for now) the body answers nothing and takes the blow.
   */
  const answerBlow = (other: Other, npc: Npc, id: string, toContact: number, reached: boolean): void => {
    const player = playerPlace()
    const news: BlowNews = { attack: id, toContact, armed: npc.armed > 0.85, sees: sees(other.place.yaw + npc.head.yaw * DEG, bearingTo(other.place, player)), inReach: reached }
    // a body throwing its own blow is committed to it: it takes the player's
    const read = npc.vitals.state.knockedOut || npc.attack || clock < npc.caughtUntil ? 'receive' : defenceOf(npc.casting, news)
    // (nor is a guard there with its arms still on their way back from its own blow or shove as the fist comes: `guardCovers`)
    const own = npc.fight?.state === 'strike' ? npc.fight.timeline : null
    const defence = read === 'block' && own && own.times.end - own.times.start - own.time > toContact ? 'receive' : read
    npc.outcome = null
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === id)
    const me = playerBody()
    if (defence === 'receive' || !action || !me) return
    const skill = skillOf(npc.casting.temperament)
    const staging = stagingOf(action, [me, [other.body, other.skeleton]], defence, skill)
    if (!staging.staged) {
      staging.ask(() => undefined)
      return
    }
    const staged = staging.staged
    const origin = new Float64Array(other.skeleton.poseSize)
    pure.samplePose(staged.compiled[1]!, 0, origin)
    const armed = news.armed
    // the dodge's slip begins now, with the blow's set-up, at the reading of the body's skill (the head is off the line by the contact)
    if (defence === 'dodge') {
      const hand = avatar?.fight.fistOf(id)?.hand
      if (hand) npc.slip = { side: slipSideOf(hand), since: clock, toContact, reading: pure.defenceReadingOf(skill) }
    }
    reactions.set(other, {
      staged,
      role: 1,
      from: new Float64Array(other.pose),
      defence,
      legs: 'delta',
      guardFrom: guardFromOf(other),
      origin,
      end: staged.interaction.duration,
      blendIn: armed ? FIGHT_BLEND_IN : GUARD_UP,
      // the track's own clock puts the contact of the blow where it comes
      local: pure.interaction.strikePhasesOf(id, skill).contact - toContact,
      blend: 0,
    })
  }
  /** A blow on the walkers of the street (`options.strikeStreet`), the same reach and cone, those nearer than `nearerThan` (the body about it would land on): true when one was reached. */
  const strikeStreet = (id: string, reach: number, angle: number, force: Omit<StreetBlow, 'player' | 'reach' | 'angle'>, nearerThan: number, landedOn: () => void): boolean => {
    const struck = options.strikeStreet?.({ ...force, player: playerPlace(), reach: Math.min(reach, nearerThan - 1e-3), angle })
    if (!struck) return false
    hits++
    lastHit = `street ${struck.id}`
    blows.landed(id, force.zone === 'head' ? 'head' : 'body', strikingPointOf(id, null), forceOf(id), { from: 'player' })
    // a blow it shrugged off reached it, but did not land
    if (struck.kind && struck.kind !== 'none') landedOn()
    return true
  }
  /** How much of `other`'s guard layer shows now: what a track beginning now takes over from. */
  const guardFromOf = (other: Other): number => {
    const playing = reactions.get(other)
    return playing ? guardLeftOf(playing) : 1
  }
  /** The player's punch taken by a body on the floor on `region` (`groundPunchResultOf`): the damage, and the reaction laid over its lying pose; a knockout lays it out, as a kick's. */
  const groundPunched = (other: Other, id: string, region: pure.AimRegion, zone: FightZone, cause: pure.FallCause = 'shove'): void => {
    const { npc, skeleton, posed, place } = other
    fightAt = clock
    blows.landed(id, zone === 'head' ? 'head' : 'body', strikingPointOf(id, other), forceOf(id, avatar?.strikeRoom), { from: 'player' })
    if (!npc) return
    const { x, z } = playerPlace()
    const { damage, knockout, kicked } = groundPunchResultOf({ vitals: npc.vitals, region, zone, force: forceOf(id, avatar?.strikeRoom), lying: { skeleton, posed, x: place.x, z: place.z, yaw: place.yaw }, x, z })
    npc.limp.wounds.blow(region, forceOf(id, avatar?.strikeRoom))
    downAgain(other, npc, npc.vitals.state.knockedOut ? 'knockout' : cause, kicked)
    if (knockout && npc.down) {
      knockouts++
      npc.down = { ...npc.down, plan: { ...npc.down.plan, request: { ...npc.down.plan.request, cause: 'knockout' } } }
    }
    lastGroundPunch = { body: other.body.id, region, zone, damage, reaction: kicked.region }
  }
  /**
   * The player's body drawn at the contact of punch `id`: one that stopped short of its point (the head went back) lands all the same with the closed fist on the skin of any part of the body it was thrown at,
   * its arms too. It counts on the region it was thrown at, or on the one touched when that is another of the trunk or a leg.
   */
  const touchHit = (id: string): void => {
    const me = avatar
    const blow = playerStrike
    const fist = me?.fight.fistOf(id)
    if (shortPunch !== id || !me || !fist || blow?.id !== id || !blow.lock) return
    const { body, region } = blow.lock
    const { joints, thick } = pure.fistPointsOf(me.skeleton, fist.hand)
    const { x, y, z } = me.root.position
    const points = joints.map((j) => {
      const at = new Float64Array(3)
      toWorld({ x, y, z, yaw: me.root.rotation.y }, me.drawn.position.subarray(j * 3, j * 3 + 3), at)
      return at
    })
    const found = touchOf({ skeleton: body.skeleton, posed: body.posed, frame: frameOf(body) }, points, FIST_TOLERANCE + thick)
    if (!found) return
    const counted = found.region === 'head' || found.region.startsWith('forearm') || found.region.startsWith('hand') || found.region.startsWith('upperArm') ? region : found.region
    if (counted !== region) playerStrike = { ...blow, target: punchZoneOf(counted), lock: { ...blow.lock, region: counted, answer: pure.punchAnswerOf(counted), zone: punchZoneOf(counted) } }
    hit(id, true)
  }
  /** A strike reached its contact: the body in reach reacts where it stands (answered at the blow's set-up, or from the cached staging; not cached yet: asked for, no reaction this time). */
  const hit = (id: string, touched = false): void => {
    shortPunch = null
    if (playerVitals.state.knockedOut) return
    if (pure.isKickClip(id)) {
      kickHit(id)
      return
    }
    if (avatar && !armArrives(playerHands, avatar, id)) return
    // the shove's palms arrived: the body in front stumbles, stands firm or goes down (`shoveLanded`), not the duel's staged reaction
    if (id === SHOVE_STRIKE) {
      if (shoveLock && playerShove) shoveLanding = true
      else shoveLanded()
      return
    }
    // the room's own kick has no duel staging: nobody takes or answers it (`struck`)
    if (!FIGHT_STRIKES.includes(id)) return
    const other = targetOf(id)
    // a walker of the street nearer than the body about (or the only one in reach) takes it, in the same reach and cone
    const zone = playerStrike?.id === id && playerStrike.target !== 'head' ? 'body' : 'head'
    if (strikeStreet(id, (avatar?.fight.reachOf(id) || 1) + HIT_REACH_EXTRA, HIT_ANGLE, punchBlowOf(id, zone), other ? distanceOf(other) : Infinity, () => landed++)) return
    if (!other || other === running?.other) return
    // the fist stopped short of the point it aims at: the blow does not arrive
    if (!touched && shortOf(id, false) > FIST_TOLERANCE) {
      shortPunch = id
      return
    }
    hits++
    lastHit = nameOf(other.body)
    // a body on the floor takes it as it lies: no guard, no staged answer
    if (playerStrike?.lock?.lying) {
      if (isLow(other)) {
        landed++
        groundPunched(other, id, playerStrike.lock.region, playerStrike.target)
        return
      }
      playerStrike = { ...playerStrike, lock: { ...playerStrike.lock, lying: null } }
    }
    // it got up meanwhile: it takes it as a body on its feet
    if (isNearlyUp(other)) standUp(other)
    // (one that counts by its touch stopped farther from its point than a fist that goes on with the skin may be: `followStruck` would leave it where it is)
    landedStanding = !touched
    // a blow to the body: stopped on the low guard (the body answers as after a block), or taken on the stomach or the ribs facing the fist
    const low = playerStrike?.id === id && playerStrike.target !== 'head' ? playerStrike.target : null
    if (low) {
      const npc = other.npc
      const me = avatar
      const answer = playerStrike!.lock?.answer
      const stopped = npc !== null && lowBlocks(npc, playerStrike!.n)
      reactToBlow(other, id, answer === 'head' || answer === 'chest' ? 'chest' : 'body', stopped)
      // a body of the pair takes no damage, but the fist met it (`hits` counted it)
      if (!npc || !me) return blows.landed(id, 'body', strikingPointOf(id, other), forceOf(id, avatar?.strikeRoom), { from: 'player' })
      if (stopped) {
        blocked++
        lowStops++
        npcTakes(other, low, id, true)
        answeredBlow(npc, 'block')
        return
      }
      if (answer === 'leg') {
        npcTakes(other, low, id, false, me.fight.fistOf(id)?.hand, playerStrike!.lock!.region)
        if (!npc.down && !npc.knockedWay) legPunched(other, npc, playerStrike!.lock!.region)
        return
      }
      takenBody(other, npc, answer === undefined || answer === 'head' ? 'chest' : answer)
      npcTakes(other, low, id, false, me.fight.fistOf(id)?.hand, playerStrike!.lock?.region)
      return
    }
    // the raised guard covered the line: the fist stopped on it (`blowAimOf` aimed there), the body answers as after a block
    if (other.npc && guardCovers(other, id)) {
      blocked++
      guardStops++
      reactToBlow(other, id, 'head', true)
      npcTakes(other, 'head', id, true)
      answeredBlow(other.npc, 'block')
      return
    }
    const answered = reactions.get(other)
    if (answered?.defence && other.npc) {
      if (answered.defence === 'block') {
        blocked++
        reactToBlow(other, id, 'head', true)
        npcTakes(other, 'head', id, true)
      } else dodged++
      answeredBlow(other.npc, answered.defence)
      return
    }
    reactToBlow(other, id, 'head', false)
    const staged = stagingOfStrike(id, other)
    // the receiver's own clock puts the contact of the blow at now: it starts at the contact of the duel's strike; a body already reacting blends from the pose it has
    // (not solved yet: the blow is taken all the same, with its push alone)
    const npc = other.npc
    if (staged) reactions.set(other, {
      staged,
      role: 1,
      from: new Float64Array(other.pose),
      defence: null,
      // a body that steps away on its own legs takes the blow on the spot: its feet are its steps'
      legs: npc && npc.casting.temperament !== 'fighter' ? 'rest' : 'clip',
      guardFrom: guardFromOf(other),
      origin: null,
      end: staged.interaction.duration,
      blendIn: TAKEN_BLEND_IN,
      local: pure.interaction.strikePhasesOf(id, options.skill()).contact,
      // the pose it has goes into the track: the blow's own push (`reactToBlow`) is what shows on the frame of the contact
      blend: 0,
    })
    if (npc) takenBlow(other, npc, id)
    npcTakes(other, 'head', id, false, avatar?.fight.fistOf(id)?.hand)
  }
  // ---- the stagings the first blow needs, asked for while the mode is laid ---------------------------------------------------------------------------------------------
  const prewarmKeys = new Set<string>()
  /**
   * Asks, off the frame, every staging the player's strikes 1 to 5 can need on `other` in its temperament's responses, with the player's body as the attacker: the blow taken (at the
   * bench's skill: `hit`) and the defences it can answer with (a defensive body blocks; a fighter dodges and blocks, its style first) at its own skill. Its own blows (the counters, the
   * blows it throws first) need no staging: they are its fighting layer, aimed.
   * Without them the first strike on each body would find no staging in the cache (`answerBlow`, `hit`) and be answered by nothing.
   */
  const prewarmOf = (other: Other): void => {
    const me = playerBody()
    const npc = other.npc
    if (!active || !me || !npc) return
    const them: [MannequinBody, pure.Skeleton] = [other.body, other.skeleton]
    const { temperament, style } = npc.casting
    const skill = skillOf(temperament)
    const defences: pure.interaction.DuelDefenceChoice[] = temperament === 'untrained' ? [] : temperament === 'defensive' ? ['block'] : style === 'dodge' ? ['dodge', 'block'] : ['block', 'dodge']
    const ask = (staging: ReturnType<typeof stagingOf>): void => {
      prewarmKeys.add(staging.key)
      staging.ask(() => undefined)
    }
    for (const attack of FIGHT_STRIKES) {
      const action = ASSISTED_ACTIONS.find((entry) => entry.id === attack)
      if (!action) continue
      ask(stagingOf(action, [me, them]))
      for (const defence of defences) ask(stagingOf(action, [me, them], defence, skill))
    }
    if (temperament !== 'untrained') prepareOwn(other, npc)
    prepareKicks(other, npc)
  }
  /**
   * The clips of a body's own blows (its fighting layer: compiled one a frame once the mode is laid, `step`) and the steps it steps in with: a body that strikes never waits for them at its first
   * blow. They are not the mode's building (`ready` does not wait on them): a blow thrown before its clip is compiled compiles it then.
   */
  const prepareOwn = (other: Other, npc: Npc): void => {
    for (const id of [`step:${Math.round(STEP_IN * 50)}`, `step:${Math.round(STEP_IN * 100)}`] as const) npc.clips.want(id)
    // and the steps back it keeps its range with (`rangeStepOf`)
    if (npc.casting.temperament === 'fighter') for (const cm of RANGE_STEPS) npc.clips.want(`step:${-cm}`)
    fightOf(other, npc)
  }
  /** One body of the others a frame: the mode is laid first, its stagings follow, and `ready()` waits for them. */
  const prewarm = (): void => {
    for (const other of others) if (other.npc) queue.push(() => prewarmOf(other))
  }

  /** A blow `id` was thrown, `toContact` seconds from its contact: the staged action that plays (if any) settles back, and the body in reach answers it if it can. A kick has no duel staging: nobody answers it. */
  const struck = (id: string, clipContact: number): void => {
    pending = null
    // the body and the region under the aim, now and until its end (null for what is not a punch)
    const lock = lockPunch(id, clipContact)
    if (lock) foe = { other: lock.body, until: clock + CHASE_FOR }
    const thrownFist = avatar?.fight.fistOf(id)
    // the body goes down at its own pace: the contact comes when it is there (`lockPunch` left the point in `AIM_WORLD`)
    const punchContact = stoops(lock) && avatar && thrownFist ? besideSecondsOf(lock) + stoopedContactOf(avatar.skeleton, thrownFist, AIM_WORLD[1]! - avatar.root.position.y, clipContact) : clipContact
    playerVitals.spend(pure.isKickClip(id) ? 'kick' : 'punch')
    fightAt = clock
    if (running && running.at.phase !== 'done') cancelTimeline(running.timeline, clock, running.staged.interaction.duration)
    const toContact = pure.isKickClip(id) ? kickStruck(id, clipContact) : punchContact
    blows.thrown(id, chestOf(playerPlace()), toContact, { from: 'player' })
    if (pure.isKickClip(id)) return
    forgetPressedKick()
    if (!FIGHT_STRIKES.includes(id)) return
    // the shove: its push is decided at the palms' arrival (`shoveLanded`); the bodies that see it coming square up, the others once it touched them
    if (id === SHOVE_STRIKE) {
      // (one lying is pushed down where the aim is; one getting up where that will be by the contact: `risingLockOf`)
      const lying = lock?.lying && lock.body.npc ? lock : null
      pressedStrike = lying && { id, target: lying.zone, lock: lying, n: ++playerStrikes, blind: new Set(), started: avatar?.fight.started ?? -1 }
      const at = lying?.body ?? shoveTarget()
      const risen = !!at && isNearlyUp(at)
      if (risen) standUp(at)
      pressedShove = { impulse: shoveOverride ?? shoveImpulseOf('player', 1 - playerVitals.tiredness()), other: at, lock: lying || (at && !risen && distanceOf(at) < SHOVE_FOLDED) ? null : lockShove(risen) }
      shoveCount.thrown++
      for (const near of others) if (near.npc && !near.npc.down && Math.hypot(near.place.x - playerPlace().x, near.place.z - playerPlace().z) <= SHOVE_REACH + 0.5) {
        engage(near.npc, sees(near.place.yaw + near.npc.head.yaw * DEG, bearingTo(near.place, playerPlace())) ? 0 : toContact)
        if (!near.npc.fallAsked) askFall(near, near.npc)
      }
      return
    }
    // with nobody of the mode in reach (a walker of the street may be), the look says whether it goes high or low
    const pitch = ((options.host()?.player().pitch ?? 0) * 180) / Math.PI
    const target: FightZone = lock ? lock.zone : pure.blowHeightOf(pitch) === 'body' ? 'stomach' : 'head'
    const body = target !== 'head'
    const me = playerPlace()
    const blind = new Set<Npc>()
    for (const near of others) if (near.npc && !sees(near.place.yaw + near.npc.head.yaw * DEG, bearingTo(near.place, me))) blind.add(near.npc)
    pressedStrike = { id, target, lock, n: ++playerStrikes, blind, started: avatar?.fight.started ?? -1 }
    // a body near enough to hear the blow thrown that does not see it turns to it after its reaction (the one that sees it is in the fight at once: below); it does not block it
    for (const near of others) if (near.npc && blind.has(near.npc) && Math.hypot(near.place.x - me.x, near.place.z - me.z) <= HEAR_DISTANCE) engage(near.npc, HEAR_REACTION)
    // the staging of the body in reach is asked for now, so it is there by the contact; the body answers the blow if it can (a blow to the body with its low guard)
    const other = targetOf(id, pressedStrike)
    if (other) {
      if (other.npc && sees(other.place.yaw + other.npc.head.yaw * DEG, bearingTo(other.place, playerPlace()))) engage(other.npc, 0)
      if (!body && !lock?.lying) stagingOfStrike(id, other)
      const reached = shortOf(id, true) <= FIST_TOLERANCE
      // its low guard covers the trunk, not the legs; a body on the floor has none
      if (lock?.answer === 'leg' || lock?.lying) {
        if (other.npc) other.npc.outcome = null
      } else if (other.npc && body) answerLow(other, other.npc, id, toContact, reached, playerStrikes)
      else if (other.npc) answerBlow(other, other.npc, id, toContact, reached)
    }
  }
  /** Strikes 1 to 5: thrown at once in the air, whatever is in front (`struck` runs through the avatar's own listener). */
  const strike = (id: string): boolean => {
    if (!active || !avatar || playerVitals.state.knockedOut) return false
    return avatar.strike(id) !== null
  }
  const act = (id: string, actOptions: { readonly theyAct?: boolean } = {}): boolean => {
    if (FIGHT_STRIKES.includes(id)) return strike(id)
    // a kick clip of the player's body by id (`kick_front_R`...): thrown as its key throws it
    if (pure.isKickClip(id)) return !!avatar && !kickRefused() && pure.kickKeysReady(avatar.skeleton, id) && avatar.strike(id) !== null
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === id)
    const player = playerBody()
    if (clinched.other) return false
    if (!active || !action || !player || !facing) {
      status = active && !facing ? hintOf() : status
      return false
    }
    if (playerVitals.state.knockedOut) return false
    // one action at a time: a press while one plays is let go
    if (running && running.at.phase !== 'done') return false
    const onMe = actOptions.theyAct ?? theyAct
    const other = facing
    const roles: [MannequinBody, pure.Skeleton][] = onMe ? [[other.body, other.skeleton], player] : [player, [other.body, other.skeleton]]
    const staging = stagingOf(action, roles)
    if (staging.staged) {
      pending = null
      begin(action, other, onMe, staging.staged)
      return true
    }
    const at = playerPlace()
    pending = { action, other, theyAct: onMe, key: staging.key, at: { x: at.x, z: at.z } }
    staging.ask(() => {
      const waiting = pending
      if (!waiting || waiting.key !== staging.key || !active) return
      pending = null
      const now = playerPlace()
      if (Math.hypot(now.x - waiting.at.x, now.z - waiting.at.z) > CANCEL_DISTANCE) return
      const staged = stagedCache.get(staging.key)
      if (staged) begin(waiting.action, waiting.other, waiting.theyAct, staged)
    })
    return true
  }
  const toggleTheyAct = (): void => {
    theyAct = !theyAct
    if (marker?.shownFor) drawName(nameOf(marker.shownFor.body))
  }
  /** The action on its clock: the other body steps to its place, then both play; the player moving cuts it short. */
  const stepAction = (now: Running, dt: number): void => {
    const duration = now.staged.interaction.duration
    const player = playerPlace()
    if (Math.hypot(player.x - now.start.x, player.z - now.start.z) > CANCEL_DISTANCE) cancelTimeline(now.timeline, clock, duration)
    now.at = playPhaseOf(now.timeline, clock, duration)
    // a hop its beginning cut short hands the body over on the action's clock (its place is the action's)
    now.other.npc?.hop.drift(dt)
    if (now.at.phase === 'approach') {
      if (stepOther(now.other, now.target, dt)) now.timeline.arrivedAt = clock
      return
    }
    if (now.at.phase === 'done') {
      endAction()
      return
    }
    const sampled = pure.samplePose(now.staged.compiled[now.otherRole]!, now.at.local, now.other.pose)
    const w = now.at.weight
    for (let k = 0; k < now.other.pose.length; k++) now.other.pose[k] = now.other.rest[k]! + (now.other.pose[k]! - now.other.rest[k]!) * w
    poseOther(now.other, sampled * w, false, dt)
  }

  // ---- the pair that plays on its own ------------------------------------------------------------------------------------------------------------------------------------
  /** Poses a body of the pair, unless it is taking a blow of the player: `stepReactions` poses it then, so it runs once a frame. */
  const posePair = (other: Other, lids: number, dt: number): void => {
    if (!reactions.has(other)) poseOther(other, lids, false, dt)
  }
  /** One frame of a pair body walking to its place: the step clip it takes (the legs, its place over the floor by the clip's frame), else standing breathing. True while it has steps to take. */
  const walkPair = (play: PairPlay, i: number, dt: number): boolean => {
    const other = play.bodies[i]!
    const walker = play.walkers[i]!
    if (!walker.run && walker.queue.length > 0) {
      const next = walker.queue[0]!
      const clip = walker.clips.clip(next.id)
      // the clip still being solved: the body waits where it stands
      if (clip) {
        walker.queue.shift()
        // played back, the clip begins where it ended: the place it began from is where the body stands less the pelvis's way
        const end = pure.steppingFrameAt(clip.plan, clip.plan.duration)
        const place = other.place
        const yaw = place.yaw - (next.backward ? end.yaw : 0)
        const start = next.backward ? { x: place.x - end.x * Math.cos(yaw) - end.z * Math.sin(yaw), z: place.z + end.x * Math.sin(yaw) - end.z * Math.cos(yaw), yaw } : place
        walker.run = { id: next.id, clip, start, backward: next.backward, t: 0 }
        if (next.backward) {
          walker.stance = null
          walker.base.set(other.rest)
        }
      }
    }
    const run = walker.run
    other.pose.set(walker.base)
    if (run) {
      run.t += dt
      const plan = run.clip.plan
      const t = Math.min(run.t, plan.duration)
      const at = run.backward ? plan.duration - t : t
      const frame = pure.steppingFrameAt(plan, at)
      const c = Math.cos(run.start.yaw)
      const sn = Math.sin(run.start.yaw)
      other.place = { x: run.start.x + frame.x * c + frame.z * sn, z: run.start.z - frame.x * sn + frame.z * c, yaw: run.start.yaw + frame.yaw }
      pure.samplePose(run.clip.compiled, Math.min(Math.max(at, 0), plan.duration - 1e-6), walker.scratch)
      for (let k = 0; k < other.pose.length; k++) if (walker.legs[k]) other.pose[k] = walker.scratch[k]!
      other.pose[0] = 0
      other.pose[2] = 0
      if (run.t >= plan.duration) {
        walker.run = null
        play.steps += plan.moves.filter((move) => move.lift > 0).length
        // into a stance, the body stands in it until it steps back out (its legs as the clip ends)
        if (!run.backward && run.id.startsWith('stance:')) {
          walker.stance = run.id
          for (let k = 0; k < other.pose.length; k++) if (walker.legs[k]) walker.base[k] = other.pose[k]!
        }
      }
    }
    posePair(other, 0, dt)
    return walker.run !== null || walker.queue.length > 0
  }
  const stepPair = (play: PairPlay, dt: number): void => {
    if (play.at.phase === 'done') {
      // the next entry of the script, once its staging is here (asked for until then; the bodies wait facing each other)
      const scriptIndex = play.index % PAIR_SCRIPT.length
      const entry = PAIR_SCRIPT[scriptIndex]!
      const action = ASSISTED_ACTIONS.find((candidate) => candidate.id === entry.action)!
      const staging = stagingOf(action, entry.order.map((index) => [play.bodies[index]!.body, play.bodies[index]!.skeleton] as const))
      if (!staging.staged) {
        staging.ask(() => undefined)
        play.bodies.forEach((other, i) => {
          other.pose.set(play.walkers[i]!.base)
          posePair(other, 0, dt)
        })
        return
      }
      const staged = staging.staged
      play.staged = staged
      // where the bodies stand once out of the stance the last staging left them in
      const standing = play.bodies.map((other, i) => {
        const walker = play.walkers[i]!
        const clip = walker.stance ? walker.clips.clip(walker.stance) : null
        if (!clip) return other.place
        const end = pure.steppingFrameAt(clip.plan, clip.plan.duration)
        const yaw = other.place.yaw - end.yaw
        return { x: other.place.x - end.x * Math.cos(yaw) - end.z * Math.sin(yaw), z: other.place.z + end.x * Math.sin(yaw) - end.z * Math.cos(yaw), yaw }
      })
      play.to = pairPlacesOf(standing, staged, entry.order, play.home)
      // out of the stance, the steps to the places and into this staging's stance, their clips asked for now (solved a few samples a frame); the staging plays once the bodies are there
      entry.order.forEach((index, role) => {
        const walker = play.walkers[index]!
        const other = play.bodies[index]!
        walker.queue = walker.stance ? [{ id: walker.stance, backward: true }] : []
        for (const id of pairStepsOf(standing[index]!, play.to[index]!)) {
          walker.clips.want(id)
          walker.queue.push({ id, backward: false })
        }
        const stance = stanceStepsOf(other.skeleton, other.rest, staged.compiled[role]!)
        if (stance) {
          const id: StepPlanId = `stance:${scriptIndex}`
          walker.clips.want(id, stance)
          walker.queue.push({ id, backward: false })
        }
      })
      play.timeline = newTimeline()
      play.index++
    }
    const staged = play.staged!
    const entry = PAIR_SCRIPT[(play.index - 1) % PAIR_SCRIPT.length]!
    play.at = playPhaseOf(play.timeline, clock, staged.interaction.duration)
    if (play.at.phase === 'approach') {
      const walking = play.bodies.map((_, i) => walkPair(play, i, dt)).some(Boolean)
      if (walking) return
      play.timeline.arrivedAt = clock
      play.from = play.bodies.map((other) => other.place)
      play.at = playPhaseOf(play.timeline, clock, staged.interaction.duration)
    }
    if (play.at.phase === 'done') return
    if (FIGHT_STRIKES.includes(entry.action)) blows.staged(play.timeline, { strike: entry.action, local: play.at.local, skill: options.skill(), attacker: play.bodies[entry.order[0]]!, target: play.bodies[entry.order[1]]!, placeOf: headOf }, forceOf(entry.action))
    /*
     * The track comes in over the pose the body stands in (its stance), and the place with it: the pelvis the track moves is where the stance's steps took it, so the place goes to the
     * staging's as the track's pelvis comes in (the two add up to where it stands), and back as it goes out; what is left of the way to the places goes with them (under 2 cm a body).
     */
    entry.order.forEach((index, role) => {
      const other = play.bodies[index]!
      const base = play.walkers[index]!.base
      const to = play.to[index]!
      const from = play.from[index]!
      const w = play.at.weight
      other.place = { x: from.x + (to.x - from.x) * w, z: from.z + (to.z - from.z) * w, yaw: from.yaw + yawDelta(from.yaw, to.yaw) * w }
      const lids = pure.samplePose(staged.compiled[role]!, play.at.local, other.pose)
      for (let k = 0; k < other.pose.length; k++) other.pose[k] = base[k]! + (other.pose[k]! - base[k]!) * w
      posePair(other, lids * w, dt)
    })
  }

  /**
   * The bodies taking or answering a blow, or countering: the track of the staging on the spot (the body stays where it stands), eased in from the pose it had and out after the track
   * ends. `delta` and `rest` keep the legs the body's own (a guard stance's feet are not where this body's feet are; its steps are its legs).
   */
  const stepReactions = (dt: number): void => {
    for (const [other, reaction] of reactions) {
      reaction.local += dt
      const over = reaction.local - reaction.end
      if (over >= ASSISTED_BLEND_OUT) {
        reactions.delete(other)
        // (`posePair` left it to this frame)
        if (!other.npc) poseOther(other, 0, false, dt)
        continue
      }
      reaction.blend = Math.min(1, reaction.blend + dt / reaction.blendIn)
      const into = reaction.blend * reaction.blend * (3 - 2 * reaction.blend)
      const out = trackLeftOf(reaction)
      const duration = reaction.staged.interaction.duration
      const lids = pure.samplePose(reaction.staged.compiled[reaction.role]!, Math.min(Math.max(reaction.local, 0), duration - 1e-6), other.pose)
      const legs = other.npc?.legs
      for (let k = 0; k < other.pose.length; k++) {
        let value = other.pose[k]!
        if (legs && legs[k] && reaction.legs === 'rest') value = other.rest[k]!
        else if (legs && legs[k] && reaction.legs === 'delta') value = other.rest[k]! + (value - reaction.origin![k]!)
        const track = other.rest[k]! + (value - other.rest[k]!) * out
        other.pose[k] = reaction.from[k]! + (track - reaction.from[k]!) * into
      }
      other.lids = lids * out
      if (!other.npc) poseOther(other, other.lids, false, dt)
    }
  }

  // ---- every frame -------------------------------------------------------------------------------------------------------------------------------------------------------
  /** The name of the move the player's fighting layer plays: a strike or action of the list, or a kick clip. */
  const moveNameOf = (id: string | null): string => {
    const kickOf = id ? pure.kickOfClip(id) : null
    if (kickOf && avatar && pure.kickKeysReady(avatar.skeleton, id!)) return pure.kickAnimationOf(avatar.skeleton, id!).name[locale]
    return ASSISTED_ACTIONS.find((action) => action.id === id)?.name[locale] ?? ''
  }
  const settle = (): void => {
    if (queue.length > 0 || later.length > 0 || !active) {
      if (!active) for (const resolve of waiters.splice(0)) resolve()
      return
    }
    const done = waiters.splice(0)
    if (done.length > 0) void options.ready().then(() => done.forEach((resolve) => resolve()))
  }
  /** Metres to the nearest opponent on its feet (the bodies about and the pair's), Infinity when none. */
  const nearestOpponent = (x: number, z: number): number => {
    let nearest = Infinity
    for (const other of others) if (!other.npc?.down) nearest = Math.min(nearest, Math.hypot(other.place.x - x, other.place.z - z))
    for (const other of pair?.bodies ?? []) if (!other.npc?.down) nearest = Math.min(nearest, Math.hypot(other.place.x - x, other.place.z - z))
    return nearest
  }
  /**
   * The player's bumps of the frame against the bodies about that can take one (standing, not busy with a blow, a kick, a stumble or a reaction, not in an action or the bout) and the pair's (its
   * script goes on under a jolt of the trunk): the player and the body each take theirs, or neither. None while the player throws a blow, is down or on the floor, or is held (a seat, a vehicle).
   */
  const stepRoomBumps = (dt: number, player: { readonly x: number; readonly z: number }): void => {
    for (const other of [...others, ...(pair?.bodies ?? [])]) if (other.jolt && (other.jolt.t += dt) >= other.jolt.twist.seconds) other.jolt = null
    const me = avatar
    const host = options.host()
    const held = host?.playerHeld?.() === true || (host?.seating?.current ?? null) !== null
    const playing = me && !held && !playerDown && !playerShoveFall && prone?.stance.active !== true
    const striking = me?.fight.state === 'strike'
    // the bodies about standing (one down, knocked out, in an action or the bout is left out: its contact is forgotten) and the pair's; a busy one, or any while the player strikes, takes none
    const bodies = [...others.filter((other) => other.npc && !other.npc.down && !other.npc.knockedWay && !other.npc.vitals.state.knockedOut && other !== running?.other && !boutBodies.includes(other)), ...(pair?.bodies ?? [])]
    // the pair's bodies are keyed apart: a body of the pair may be of the same grid body as one standing about
    const keyOf = (other: Other): string => (other.npc ? other.body.id : `pair:${other.body.id}`)
    const read = bodies.map((other) => ({ id: keyOf(other), x: other.place.x, z: other.place.z, yaw: other.place.yaw, mass: other.skeleton.measures.mass, attentive: other.npc ? other.npc.shoved === null : false, bumpable: !striking && !(other.npc && npcBumpBusy(other, other.npc)) }))
    const made = roomBumper.step(dt, playing ? { x: player.x, z: player.z, yaw: me.root.rotation.y, mass: me.skeleton.measures.mass, attentive: playerStumble === null && playerJolt === null } : null, read)
    for (const { id, bump } of made) {
      const other = bodies.find((entry) => keyOf(entry) === id)
      if (!other) continue
      if (bump.a.outcome.kind === 'none' && bump.b.outcome.kind === 'none') {
        // nothing for either to play (a brush both shrug off, a player put against it): counted apart, as the street counts its `none`; a body that was met at some speed asks its fall's clips
        roomShrugs++
        if (other.npc && !other.npc.fallAsked && bump.closing > 0.05) askFall(other, other.npc)
        continue
      }
      if (other.npc) {
        if (!bumpNpc(other, other.npc, bump.b)) continue
      } else if (bump.b.outcome.kind !== 'none') {
        other.jolt = { twist: pure.bumpTwistOf(bump.b.request.direction, bump.b.outcome), t: 0, layer: createShoveLayer(other.skeleton) }
      }
      const kick = bump.a.kick
      const length = Math.hypot(kick[0], kick[1])
      const taken = length > 1e-9 ? playerPushed({ away: [kick[0] / length, kick[1] / length], energy: bump.a.request.energy, cause: 'bump', spin: bump.a.request.spin, balance: bump.a.request.balance, give: bump.a.request.give }) : null
      roomBumps.push({ id, player: taken, body: bump.b.outcome.kind, closing: bump.closing })
      if (roomBumps.length > 50) roomBumps.shift()
    }
  }
  const step = (dt: number): void => {
    if (!active) return
    clock += dt
    frameSeconds = dt
    // a ground kick whose strike ended or was cut (another blow, a stumble) is over
    if (groundKick && avatar?.fight.strike !== groundKick.id) groundKick = null
    if (risingKick && avatar?.fight.strike !== risingKick.id) risingKick = null
    if (queue.length > 0) queue.shift()!()
    else later.shift()?.()
    const player = playerPlace()
    playerEyeY = avatar ? avatar.eye((eyeVector ??= new THREE.Vector3())).y : 1.6
    // the step clips of the bodies about, a few samples a frame
    let budget = CLIP_SAMPLES_A_FRAME
    // the bodies in a fight first: their pivot is needed now, another body's slow turn can wait
    for (const other of others) while (budget > 0 && other.npc && clock < other.npc.engagedUntil && other.npc.clips.work()) budget--
    for (const other of others) while (budget > 0 && other.npc?.clips.work()) budget--
    for (const walker of pair?.walkers ?? []) while (budget > 0 && walker.clips.work()) budget--
    while (budget > 0 && playerSteps?.work()) budget--
    // and what is left on the clips asked for later (the pivots), once every clip the mode needs is solved
    for (const other of others) while (budget > 0 && other.npc?.clips.work(true)) budget--
    // the clips of the bodies' own blows, one a frame once the mode is laid and the player's clips are in (one compile a frame, not two)
    // the player's punches at a body on the floor are planned before they are thrown, a piece a frame: at rest, on guard and on the way back from a blow (its contact past)
    const blow = avatar?.fight.state === 'strike' ? avatar.fight.timeline : null
    if (queue.length === 0 && later.length === 0 && avatar && (avatar.fight.state !== 'strike' || (blow && blow.time >= blow.times.contact - blow.times.start)) && strideMax() > 0) {
      if (!groundBesideOf(avatar).warm(lowPlansOf(avatar))) prepareBeside()
    }
    if (queue.length === 0 && later.length === 0) others.some((other) => other.npc?.fight?.prepare() === true)
    playerVitals.step(dt, avatar !== null && avatar.fight.state !== 'off')
    if (playerKnockedWay && !fellPlayer()) {
      holdPlayer()
      askCrippled()
    }
    if (playerShoveFall && !playerKnockedWay) fellPlayerByShove()
    if (playerStumble && (playerStumble.t += dt) >= playerStumble.end) playerStumble = null
    if (playerJolt && (playerJolt.t += dt) >= playerJolt.of) playerJolt = null
    if (!playerFloored()) riseView.settle(dt)
    if (crawlTurns && thirdFree && !thirdFree.recentering) {
      const { yaw } = options.slot.view ?? { yaw: 0 }
      // (a hand on the mouse ends it on its way: it goes on from there)
      crawlTurns = prone?.stance.active === true && Math.cos(yaw - thirdFree.state.facing) < BEHIND && thirdFree.recenter()
    }
    if (thirdFree) thirdFree.step(dt, nearestOpponent(player.x, player.z), avatar !== null && avatar.fight.state !== 'off', playerStumble !== null || avatar?.down === true, prone?.stance.active === true && !crawlTurns)
    if (boutWanted && queue.length === 0) {
      boutWanted = false
      startBout()
    }
    if (bout) {
      bout.step(dt)
      const view = bout.view
      if (view) boutBodies.forEach((other, i) => (other.place = view.fighters[i]!.place))
    }
    if (running) stepAction(running, dt)
    /** The one about to walk to and fro: its walk has its wounds in it. */
    let strolls: Other | null = null
    // every body not in an action starts the frame at rest, then the track it plays (a blow taken or answered) over it, then its own layers
    for (const other of others) {
      if (other === running?.other || boutBodies.includes(other)) continue
      other.pose.set(other.rest)
      other.lids = 0
      const { npc } = other
      if (!npc) continue
      npc.limp.step(dt, npc.down ? other.posed : null)
      // (one knocked out and waiting to fall takes no second fall)
      if (npc.limp.wounds.isCrawling && !npc.down && !npc.knockedWay) fellCrippled(other)
      if (isStrolling(other)) strolls = other
      else standHurt(other, npc)
    }
    stepPlayerWounds(dt)
    if (pair) stepPair(pair, dt)
    stepReactions(dt)
    stepRoomBumps(dt, player)
    stepClinched(dt)
    giveRoomToFallen(dt)
    for (const other of others) {
      if (other === running?.other || boutBodies.includes(other)) continue
      const from = other.npc?.down ? drawnPlaceOf(other, other.posed, HIPS_BEFORE) : other.place
      if (stroll && isStrolling(other)) {
        stepOther(other, stroll.next(other.place), dt)
        continue
      }
      // (bumped in this very frame, it stands after all)
      if (other === strolls && other.npc) standHurt(other, other.npc)
      if (other.npc) npcStep(other, other.npc, dt, player)
      poseOther(other, other.lids, true, dt)
      if (other.npc?.down) giveRoomToRise(other, other.npc.down, from, dt)
    }
    if (landedStanding) avatar?.followStruck()
    landedStanding = false
    facing = running ? running.other : (others[facingIndexOf(player, others.map((other) => other.place))] ?? null)
    showMarker()
    showVitals()
    if (options.aimReadout && avatar) options.aimReadout.show(shownMark(avatar))
    status =
      queue.length > 0
        ? text.building
        : pending
          ? `${text.preparing}: ${pending.action.name[locale]}`
          : avatar && avatar.fight.state !== 'off'
            ? `${moveNameOf(avatar.fight.strike)}${lastHit && reactions.size > 0 ? ` — ${text.hit}: ${lastHit}` : ''}${clock - counterAt < 2 ? ` — ${counterBy}: ${counterKind === 'counter' ? text.counter : text.lead}` : ''} · ${hintOf()}`
            : facing && !running
              ? `${nameOf(facing.body)} — ${ASSISTED_ACTIONS.slice(FIGHT_STRIKES.length, 8).map((action, i) => `${FIGHT_STRIKES.length + 1 + i} ${action.name[locale]}`).join(' · ')} · ${hintOf()}`
              : running
                ? `${running.action.name[locale]} (${running.theyAct ? text.theyAct : text.iAct})`
                : hintOf()
    if (queue.length === 0 && clock < notice.until) status = notice.text
    // the blows the player took (they will be its damage), and the ones its guard stopped
    if (queue.length === 0 && (taken > 0 || guarded > 0)) status += ` · ${text.taken}: ${taken}${guarded > 0 ? ` (${text.blocked}: ${guarded})` : ''}`
    settle()
  }

  const mode: MannequinPlay = {
    get active() {
      return active
    },
    enter,
    exit,
    setBody(id) {
      if (!gridBody(id)) return
      bodyId = id
      if (!active) return
      endAction()
      buildAvatar()
      // the stagings are of the player's body: asked again for the new one
      prewarm()
    },
    get bodyId() {
      return bodyId
    },
    act,
    toggleTheyAct,
    get theyAct() {
      return theyAct
    },
    nearest() {
      if (!facing) return null
      const player = playerPlace()
      return { id: facing.body.id, name: nameOf(facing.body), distance: Math.hypot(facing.place.x - player.x, facing.place.z - player.z) }
    },
    get others() {
      return [...others.map((other) => ({ id: other.body.id, ...other.place, pair: false })), ...(pair?.bodies ?? []).map((other) => ({ id: other.body.id, ...other.place, pair: true }))]
    },
    get fight() {
      const fight = avatar?.fight
      const shownKick = groundLock && groundLock.started === fight?.started ? groundLock.lock : playerKick?.lock
      return { state: fight?.state ?? 'off', strike: fight?.strike ?? null, started: fight?.started ?? 0, contacts: fight?.contacts ?? 0, punch: playerStrike?.lock ? { body: playerStrike.lock.body.body.id, region: playerStrike.lock.region, inReach: playerStrike.lock.inReach, stoopFor: playerStrike.lock.stoopFor } : null, kick: shownKick ? { body: shownKick.body.body.id, region: shownKick.region, settled: shownKick.settled, gap: shownKick.gap } : null, shove: shoveLock ? { body: shoveLock.body.body.id, place: shoveLock.place, gap: shoveLock.gap } : null, hits, reacting: [...reactions.keys()].map((other) => other.body.id), landed, blocked, guardStops, dodged, counters, counterHits, attacks, taken, guarded, missed, bodyAttacks, combos, bodyLanded, lowStops, kicks: { ...kickCount }, groundKicks: { ...groundKickCount, last: lastGroundKick }, groundPunch: lastGroundPunch, knockouts, playerKnockouts }
    },
    get action() {
      return running ? { id: running.action.id, other: running.other.body.id, theyAct: running.theyAct, phase: running.at.phase, local: running.at.local } : null
    },
    get avatar() {
      return avatar
    },
    strikeReach: (id) => avatar?.fight.reachOf(id) ?? 0,
    poseOf: (id) => [...others, ...(pair?.bodies ?? [])].find((other) => other.body.id === id)?.pose ?? null,
    shownPoseOf: (id) => others.find((other) => other.body.id === id)?.shown ?? null,
    npcOf(id) {
      const other = others.find((entry) => entry.body.id === id)
      const npc = other?.npc
      if (!other || !npc) return null
      const state = npc.hurt || npc.kicked || npc.down ? 'hurt' : npc.attack || npc.kick ? 'striking' : npc.advance ? 'stepping' : npc.back ? 'backing' : npc.turn ? 'turning' : reactions.has(other) ? 'reacting' : npc.armed > 0.85 ? 'guard' : npc.wary > 0 ? 'wary' : 'idle'
      return {
        temperament: npc.casting.temperament,
        style: npc.casting.style,
        leadSide: npc.casting.lead ?? 'L',
        state,
        head: { ...npc.head },
        headYaw: other.place.yaw + npc.head.yaw * DEG,
        bodyYaw: other.place.yaw,
        turning: npc.turn !== null,
        pivoting: npc.turn?.pivot === true,
        backing: npc.back !== null,
        clinching: clinched.other === other,
        clinch: clinched.other === other ? readClinch(clinched.move) : null,
        hopping: npc.hop.active,
        pressed: { close: npc.close.seconds, battered: npc.battered },
        steps: npc.steps,
        armed: npc.armed,
        outcome: npc.outcome,
        handError: npc.handError,
        hurt: npc.hurt?.place ?? null,
        hurtWeight: npc.hurt ? hurtWeightOf(npc.hurt.t) : 0,
        hurtBody: npc.hurt?.body ?? null,
        skeleton: other.skeleton,
        striking: npc.attack ? { id: npc.attack.id, kind: npc.attack.kind, hand: npc.attack.hand, shortBy: npc.attack.shortBy, target: npc.attack.target } : null,
        lastBlow: npc.lastBlow,
        lead: npc.lead,
        leadWait: npc.leadWait,
        range: npc.fight?.fistOf('jab') && avatar ? { distance: distanceOf(other), punching: punchingOf(other, npc) } : null,
        read: readOf(npc),
        combo: npc.combo?.id ?? null,
        low: npc.low,
        vitals: vitalsOf(npc.vitals),
        kick: { met: npc.kickMet?.defence ?? null, check: npc.check, kicked: npc.kicked?.place ?? null, groundKicked: npc.groundKicked?.region ?? null, down: npc.down?.phase ?? null, kicking: npc.kick?.id ?? null, shortBy: npc.kick?.shortBy ?? 0, last: npc.lastKick, fallReady: npc.fallRate > 0, fallReadiness: fallReadinessOf(other.skeleton, 'sweep', undefined, npcHandOf(npc)), backReady: npc.clips.clip(`step:${-KICK_BACK_STEP}`) !== null },
      }
    },
    kick,
    shove,
    shoveFrom(id, impulse) {
      const other = others.find((entry) => entry.body.id === id && entry.npc)
      if (!other?.npc) return false
      ownImpulse = impulse ?? null
      return shoveOwn(other, other.npc)
    },
    blowFrom(id, strike) {
      const other = others.find((entry) => entry.body.id === id && entry.npc)
      if (!other?.npc) return false
      fightOf(other, other.npc)
      return pure.isKickClip(strike) ? throwOwnKick(other, other.npc, strike) : throwOwn(other, other.npc, strike, 'lead')
    },
    pushPlayer: (push) => playerPushed(push),
    fallPlayer(request) {
      const me = avatar
      if (!me || playerDown || playerShoveFall || prone?.stance.active) return false
      playerRise.set(request.tiredness ?? null, request.wobble === true, request.rise)
      askPlayerFall(wantsRise(request) || undefined)
      const yaw = me.root.rotation.y
      const [x, z] = request.direction
      const away = [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)] as const
      if (request.cause === 'knockout') {
        if (!hookReadinessOf(fallReadinessOf(me.skeleton, 'knockout', undefined, playerHandOf()), request)) return false
        playerKnockedWay = request.direction
        playerKnockedAt = clock
        me.fight.guard(false)
        return fellPlayer()
      }
      if (request.cause === 'sweep') {
        const ready = hookReadinessOf(fallReadinessOf(me.skeleton, 'sweep', undefined, playerHandOf()), request)
        if (!ready) return false
        const sweep: pure.FallRequest = { direction: fallWayOf(request.direction, away, yaw), cause: 'sweep', energy: request.energy ?? 1 }
        const seed = seedOf('player', sweep, request.outcome)
        const plan = playerRise.planOf(me.skeleton, sweep, seed, ready === 'firm')
        if (!plan) return false
        const ends = prone?.ready() ? pure.fallEndsProne(plan) : null
        prone?.reset()
        playerDown = { phase: 'fall', t: 0, plan, from: pure.createPose(me.skeleton), seed, begun: false, handoff: ends, ...pendingOf(sweep, ready) }
        me.setStumble(null)
        playerStumble = null
        me.setDown(playerFloor.over(playerDownSource))
        if (ends) me.setProne({ speed: 0, eye: PRONE_EYE * (me.skeleton.measures.stature / PRONE_EYE_STATURE), depth: 1, crouched: false })
        else tellPlayerDown(me, playerDown, away, false)
        return true
      }
      const energy = request.energy ?? 1
      const balance: pure.ShoveBalance = { base: 'standing', tiredness: 0 }
      if (pure.shoveOutcomeOf(energy, request.direction, balance).kind !== 'fall' || !hookReadinessOf(fallReadinessOf(me.skeleton, 'shove', pure.shoveSideOf(request.direction), playerHandOf()), request)) return false
      playerShoveFall = { way: request.direction, energy, balance, away, at: clock, ...(request.outcome ? { want: request.outcome } : {}) }
      return fellPlayerByShove()
    },
    fallNpc(id, request) {
      const other = others.find((entry) => entry.body.id === id)
      const npc = other?.npc
      if (!other || !npc || npc.down) return null
      const rise = createPlayerFallRise({ handedness: () => npcHandOf(npc), tiredness: () => npc.vitals.tiredness() })
      rise.set(null, request.wobble === true, request.rise)
      const asked: pure.FallRequest = { direction: request.direction, cause: request.cause, energy: request.energy ?? 1 }
      const seed = seedOf(id, asked, request.outcome)
      const plan = rise.planOf(other.skeleton, asked, seed)
      if (!plan) return null
      dropWork(other, npc)
      npc.down = { phase: 'fall', t: 0, plan, from: Float64Array.from(other.shown), seed }
      return plan.up
    },
    get shoves() {
      return { ...shoveCount }
    },
    get firmRises() {
      return firmRises
    },
    layersOf(id) {
      const npc = others.find((entry) => entry.body.id === id)?.npc
      return npc ? { guard: npc.armed, low: npc.low, check: npc.check, stance: npc.stanceWeight, hurt: npc.hurt ? hurtWeightOf(npc.hurt.t) : 0, knockedOut: npc.vitals.state.knockedOut, down: npc.down?.phase ?? null } : null
    },
    get roomBumps() {
      return [...roomBumps]
    },
    get roomShrugs() {
      return roomShrugs
    },
    shovedOf(id) {
      const shoved = others.find((entry) => entry.body.id === id)?.npc?.shoved
      return shoved ? { kind: shoved.twist ? 'twist' : shoved.outcome.kind, steps: shoved.outcome.steps, ratio: shoved.outcome.ratio, seconds: shoved.t, stepping: shoved.started && shoved.clip !== null } : null
    },
    get playerStumble() {
      return playerStumble ? { steps: playerStumble.steps, seconds: playerStumble.t } : null
    },
    get playerJolt() {
      return playerJolt ? { seconds: playerJolt.t, of: playerJolt.of } : null
    },
    setKickRoll(next) {
      roll = next ?? seeded
    },
    get handedness() {
      return pure.handednessOfLead(playerLead)
    },
    setHandedness,
    cast(id, temperament, style, handedness) {
      const npc = others.find((other) => other.body.id === id)?.npc
      if (!npc) return false
      npc.casting = { ...npc.casting, temperament, style: style ?? npc.casting.style, ...(handedness ? { lead: pure.leadOfHandedness(handedness) } : {}) }
      npc.guard = null
      npc.lowPose = null
      if (handedness) for (const degrees of PIVOT_ANGLES) for (const sign of [1, -1]) npc.clips.later(`pivot:${sign * degrees}:${npc.casting.lead ?? 'L'}`)
      queue.push(() => prewarmOf(others.find((other) => other.npc === npc)!))
      return true
    },
    get pair() {
      if (!pair) return null
      return {
        entry: pair.index,
        action: pair.index > 0 ? PAIR_SCRIPT[(pair.index - 1) % PAIR_SCRIPT.length]!.action : null,
        phase: pair.at.phase,
        steps: pair.steps,
        bodies: pair.bodies.map((other) => ({ id: other.body.id, place: other.place, pose: other.pose, skeleton: other.skeleton })),
      }
    },
    toggleBout,
    get bout() {
      return bout?.view ?? null
    },
    fightVitals(id) {
      if (id === 'player') return playerVitals
      return others.find((other) => other.body.id === id)?.npc?.vitals ?? null
    },
    get playerDown() {
      return playerDown?.phase ?? null
    },
    get playerStruck() {
      return { region: playerFloor.kicked?.region ?? null, again: playerSpared() }
    },
    get prone() {
      if (!prone) return null
      const playing = prone.playing
      return { state: prone.stance.state, diving: prone.stance.diving, crawling: prone.stance.crawling, ready: prone.ready(), clip: playing?.clip ?? null, t: playing?.t ?? 0 }
    },
    pressC,
    setWound,
    toggleStroll,
    woundsOf: (id) => (id === 'player' ? playerWounds : (others.find((other) => other.body.id === id)?.npc?.limp.wounds ?? null)),
    get prewarmed() {
      return { asked: prewarmKeys.size, cached: [...prewarmKeys].filter((key) => stagedCache.has(key)).length }
    },
    get status() {
      return status
    },
    controls: (toggle, body) => [
      { kind: 'action', id: toggle, name: locale === 'en' ? 'Play (walk as a mannequin) / exit' : 'Jogar (andar como boneco) / sair' },
      { kind: 'action', id: PLAY_BOUT, name: locale === 'en' ? 'Bout: two bodies fight until a knockout / stop · Shift+L' : 'Luta: dois bonecos lutam até o nocaute / parar · Shift+L' },
      { kind: 'choice', id: body, name: locale === 'en' ? 'Your body (play)' : 'Seu corpo (jogar)', options: options.grid.map((entry) => ({ id: entry.id, name: entry.id })), default: bodyId },
      ...woundControls(locale, true),
    ],
    metric: { id: 'play_status', name: locale === 'en' ? 'Play' : 'Jogar', read: () => status },
    ready: () => (!active || (queue.length === 0 && later.length === 0) ? options.ready() : new Promise<void>((resolve) => waiters.push(resolve))),
    step,
  }
  return mode
}
