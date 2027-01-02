import type { ApproachRules } from './approach'
import type { SwarmLeave } from './swarm-tower'

/** What an agent is doing (G 66724 and 67180-67183): the store keeps the number. */
export const STATE = {
  WANDER: 0,
  CHASE: 1,
  GRAB: 2,
  STUNNED: 3,
  CALLING: 4,
  AIRBORNE: 5,
  DORMANT: 6,
  SWELLING: 7,
  SWING: 8,
  EATING: 9,
  PILE_STEP: 10,
  SEEKING_SOUND: 12,
} as const

/** Balance of an agent (physics): a state machine of its own, apart from `STATE`, so the game's behaviour machine stays as it is. */
export const BALANCE = { STANDING: 0, STAGGERING: 1, FALLEN: 2, GETTING_UP: 3, THROWN: 4 } as const

/** Of an agent on a tower of bodies or on another floor: `FOOT`, the others hold it against what runs into it, and it is in their way; `ALOFT`, nobody on the ground touches it either. */
export const HELD_UP = { NONE: 0, FOOT: 1, ALOFT: 2 } as const

/** Why an agent went down (index `cause - 1` in `stats.physics.falls`). */
export const FALL_CAUSE = { NONE: 0, PRESSURE: 1, SHOVE: 2, TRIP: 3, LANDING: 4, COLLAPSE: 5, BLAST: 6, SHOT: 7 } as const

/** Body regions of a hit (G 67012): 0 head, 1 torso, 2 left arm, 3 right arm, 4 left leg, 5 right leg. */
export type Region = 0 | 1 | 2 | 3 | 4 | 5

/**
 * Missing parts as bits (G 67010-67045): 1 skull, 2 left arm off, 4 right arm off, 8 left leg off, 16 right leg off, 32 left arm broken, 64 right arm broken,
 * 128 left leg broken, 256 right leg broken, 512 jaw.
 */
export const MISSING = { SKULL: 1, ARM_L: 2, ARM_R: 4, LEG_L: 8, LEG_R: 16, ARM_L_BROKEN: 32, ARM_R_BROKEN: 64, LEG_L_BROKEN: 128, LEG_R_BROKEN: 256, JAW: 512, OPEN_CHEST: 1024,
  // the lower cuts of a limb, whose whole is its own bit above: with the forearm goes the hand, with the shin the foot (bits 11 to 13 are the drawing's own)
  HAND_L: 1 << 14, HAND_R: 1 << 15, FOOT_L: 1 << 16, FOOT_R: 1 << 17, FOREARM_L: 1 << 18, FOREARM_R: 1 << 19, SHIN_L: 1 << 20, SHIN_R: 1 << 21,
  // a whole side of the chest, which takes its arm along (its arm's bit is set too)
  SIDE_L: 1 << 22, SIDE_R: 1 << 23,
  // its eyes: without one it misses what is on that side, without both it only hears
  EYE_L: 1 << 24, EYE_R: 1 << 25 } as const
/** A piece of a limb: 0 the upper arm or the thigh, 1 the forearm or the shin, 2 the hand or the foot. Of the trunk (region 1): 0 its middle, 1 the left side of the chest, 2 the right one. */
export type LimbSegment = 0 | 1 | 2

/**
 * The type traits: the special moves of a type, read in the game's order. A type without a trait does not have the move. Every number is the game's
 * (`jogo.js` G 67180-67430, the Bestiário table 3.1 and 12.7).
 */
export type CrowdTraits = {
  /** Enables the segment-function rules and prepared reach/grab attack for an ordinary walker (game-specific undead opt-in). */
  readonly limbCombat?: boolean
  /** The most its body turns in a second (radians): a slow body pivots, it does not snap round. Omitted: it eases to its heading as fast as the crowd's rule gives. */
  readonly turnRate?: number
  /** Walks into a wall no higher than this (m) and folds over it until it falls on the other side, instead of piling up at it. */
  readonly foldsOver?: { readonly maxHeight: number; readonly minHeight: number }
  /** Comes at what it hunts in a way of its own (`approachOf`): straight, reeling or round by a flank, at an uneven pace. Omitted: straight. */
  readonly approach?: ApproachRules
  /**
   * Throws itself at what it hunts from `from` to `to` metres off (`skeleton.UNDEAD_LUNGE`): it stops and sinks first, which is the warning, and goes the way it faced then. It thinks of it once a second,
   * with this `chance`, and not again for so many seconds (`every`). Whole and on its feet only. A horde takes turns: at the same prey no other does for `apart` seconds, nor through one in its way.
   */
  readonly lunge?: { readonly from: number; readonly to: number; readonly chance: number; readonly every: readonly [from: number, to: number]; readonly apart: number }
  /**
   * Runs its prey down from `from` to `to` metres off: the shoulder goes down for `warns` seconds, in which it still turns after them, and from then on it goes straight at `speed`, for `lasts` seconds at the most. Whoever is
   * within `square` metres of the middle of its way is hit in full, within `graze` in passing; whoever is not is missed, and it takes two steps to stop (`skeleton.UNDEAD_BRAKE`). It fells the others in its way, and
   * itself on a wall. Of a horde at the same prey one goes every `apart` seconds.
   */
  readonly charge?: { readonly from: number; readonly to: number; readonly chance: number; readonly every: readonly [from: number, to: number]; readonly apart: number; readonly warns: number; readonly speed: number; readonly lasts: number; readonly square: number; readonly graze: number }
  /**
   * Fast and without a thought: of what is between it and its prey it sees only the prey. It goes straight at it (that `share` of the time; the rest it finds the way round), and what it runs into at `speed` m/s or more stops
   * only its legs: over a low wall (`foldsOver`) it goes head first, whoever lies on the other side; a high one throws it back on its back. `heaps`: how high (m) the others lie at a low one, or how many are down there at once, from which on it runs up over them and on, on all fours, and does not fall.
   */
  readonly heedless?: { readonly speed: number; readonly share: number; readonly heaps?: { readonly high: number; readonly bodies: number } }
  /**
   * Gets over a wall too high for it on the backs of its own: pressed against a wall of up to `maxHeight` m it stays there as a step, the next climb onto it at `speed` m/s, and whoever has the top within `reach` m of
   * its feet goes over and falls on the other side. `clings`: of those who run into the wall, the share that is left standing against it (the rest are thrown back, `heedless`).
   */
  readonly scales?: { readonly maxHeight: number; readonly reach: number; readonly speed: number; readonly clings: number }
  /** Makes a tower with the others up a wall too high to scale, where the host opened one (`Crowd.swarms`). */
  readonly swarms?: boolean
  /** Slows down as it gets to what it chases: from `from` metres off down to `speed` m/s at `to`. Omitted: it gets there at its full speed. */
  readonly arrives?: { readonly from: number; readonly to: number; readonly speed: number }
  /** Moans by itself (`voice`) once in so many seconds, each at its own pace between the two; omitted: it is heard only when it notices someone. */
  readonly moans?: readonly [from: number, to: number]
  /** The fastest it goes on a hurt leg (m/s), however fast it was: what a limp can keep up with. Omitted: `numbers.limpSpeed` of its speed. */
  readonly limpMax?: number
  /** Jumps a low obstacle in the way while chasing (car, yard wall) up to `maxHeight` m (runner, leaper). */
  readonly vaultsLow?: { readonly maxHeight: number; readonly minRise: number; readonly clearance: number; readonly speedFactor: number }
  /** Pounce from `min` to `max` m in line of sight: cooldown, flight time, speed cap, the vertical speeds and the knock-down on landing (leaper). */
  readonly pounce?: { readonly min: number; readonly max: number; readonly cooldown: number; readonly time: number; readonly speedCap: number; readonly lift: number; readonly liftHigh: number; readonly highAbove: number; readonly landRange: number; readonly knock: number }
  /** A heavy swing: chance per attack, wind-up, reach and knock-down (brute). */
  readonly heavySwing?: { readonly chance: number; readonly windUp: number; readonly range: number; readonly knock: number }
  /** Multiplies the damage on doors (brute 3). */
  readonly doorDamage?: number
  /** Seconds stunned by a heavy hit (default `numbers.hitStun`; brute 0.25). */
  readonly hitStun?: number
  /** Only hears: goes to the source of a sound and hits whatever it meets on the way, other agents too (blind). */
  readonly soundSeeker?: { readonly arrive: number; readonly loseChase: number; readonly hitRadius2: number }
  /** Calls the crowd: wind-up, radius, cooldown, the boost it gives the target, and running from the fight afterwards (screamer). */
  readonly caller?: { readonly range: number; readonly windUp: number; readonly radius: number; readonly cooldown: number; readonly boost: number; readonly fleeAbove: number; readonly fleeRange: number }
  /** Sets the target on fire on a hit (charred). */
  readonly burns?: { readonly seconds: number }
  /** Loses a share of its health the first time it enters water (charred 0.7). */
  readonly waterWeak?: { readonly keep: number; readonly cloud: number }
  /** Waits under water and pulls the target down (drowned). */
  readonly submerged?: { readonly depth: number; readonly wake: number; readonly swim: number; readonly surface: number }
  /** Plays dead and wakes close or behind the target, then sprints for a while (stalker). */
  readonly ambush?: { readonly chance: number; readonly wake: number; readonly wakeBehind: number; readonly behindCos: number; readonly sprint: number; readonly sprintSeconds: number; readonly slow: number }
  /** Swells and bursts close to the target: blinds and marks it with a scent (bloater). */
  readonly burst?: { readonly range: number; readonly swell: number; readonly radius: number; readonly blind: number; readonly scent: number; readonly noiseNear: number; readonly noise: number; readonly cloudColor: number; readonly bloodColor: number; readonly bloodDry: number }
  /** Eats corpses: search radius, reach, seconds, how many, what it gains (devourer). */
  readonly eatsCorpses?: { readonly max: number; readonly search: number; readonly reach: number; readonly seconds: number; readonly grabRange: number; readonly health: number; readonly grow: number; readonly rest: number; readonly retry: number; readonly defend: number; readonly approach: number }
  /** Follows the target's blood trail and leads agents of the type `leads` along (sniffer). */
  readonly tracker?: { readonly range: number; readonly leads: string; readonly max: number; readonly leadRadius: number }
  /** Never older than this age index (runner: recent at most). */
  readonly maxAge?: number
  /** The groan sound id (runner `runner_groan`; default `groan`). */
  readonly voice?: string
  /** How much it adds to the target's panic (runner 2.5). */
  readonly panicWeight?: number
  /** Pulls the target into water when it grabs there (drowned). */
  readonly drownGrab?: boolean
  /** Body colour and skin override at birth (charred, drowned). */
  readonly color?: number
  readonly skin?: number
}

/** One type of agent (a zombie type, a cow, a civilian). The undead pack (`undeadCrowdTypes`) gives the 13 types of the game. */
export type CrowdType = {
  readonly id: string
  /** Weight in the draw of an agent without a forced type (0: never drawn). */
  readonly weight: number
  readonly health: number
  readonly speed: { readonly wander: number; readonly chase: number }
  readonly damage: number
  /** Chance per attack to grab (and bite). */
  readonly bite: number
  readonly multipliers: { readonly head: number; readonly torso: number; readonly arms: number; readonly legs: number }
  /** Metres. */
  readonly perception: { readonly sight: number; readonly hearing: number; readonly smell: number }
  readonly crawls?: boolean
  /** Height multiplier (brute 1.42). */
  readonly scale?: number
  /** Build multiplier (bloater 1.35; a scaled type without one is 1.3). */
  readonly build?: number
  /** Body variants of the type for the renderer (walker 4, runner 3, crawler and brute 2, others 1). */
  readonly variants?: number
  readonly eye?: number
  readonly traits?: CrowdTraits
  /** How the body takes a push (physics only; a type without it uses the defaults). */
  readonly balance?: CrowdBalanceTraits
  /** How the body takes a round (a type without it: 1 and 1; 0 and 0, it does not react). */
  readonly hitReaction?: { /** Multiplies the jerk of the part hit. */ readonly flinch?: number; /** Multiplies the shock that staggers and fells. */ readonly shock?: number; /** Feels no pain: no stagger, no stun, only the momentum moves it; a hard hit still stops its blow. */ readonly numb?: boolean; /** m/s a 9 mm's hit sets it back, by its strength (default 0; needs `physics`). */ readonly push?: number }
}

export type CrowdBalanceTraits = {
  /** Multiplies the critical pressure (default 1). */
  readonly stability?: number
  /** Chance of tripping when entering a cell with a body (default 0.04). */
  readonly trip?: number
  /** Force of its will against what is in front, in N (default 250). */
  readonly driveForce?: number
  /** False: already on the ground (a crawler). */
  readonly canFall?: boolean
  /** A round that fells it where it stands switches it off: it gives way in one of the ways of `skeleton.UNDEAD_DROPS`, never the same as the ones just before it. Default: it falls the way of the round. */
  readonly drops?: boolean
  /**
   * It rolls on from a hard fall: from how many times what fells it the blow is, and how fast (m/s) it comes down from a flight. `hurled`: from how many times a blow from the front takes it off its feet.
   * `shot`: the same of a round (`from`, `hurled`), whose shock is told on another scale. Default: it lies where it falls.
   */
  readonly rolls?: { readonly from: number; readonly hurled: number; readonly landing: number; readonly shot: { readonly from: number; readonly hurled: number } }
  /** Seconds it lies where it fell before it gets up, at least. Default: the crowd's (`fallenMin`). */
  readonly lies?: number
  /** Its own way off the floor, by the side it lies on (`FALL_SIDE`): where it leaves the body, and for one that has to crawl how long it takes to roll onto its belly and where that is. Default: the crowd's. */
  readonly rise?: Readonly<Record<'back' | 'left' | 'right' | 'front', { readonly exit: BodyPlace; readonly belly: BodyPlace; readonly bellySeconds: number; readonly others?: readonly CrowdRiseWay[] }>>
}
/** Another way off the floor than the first (`store.riseWay`, from 1 on), drawn as the body starts to rise: how often (0 to 1; `rolled`: how often when it came down rolling or was thrown, and then it does not lie there first), how long it takes, where it leaves the body when not where the first does, and what it runs meanwhile (`skeleton.riseGoneAt`), going on at that `speed` (m/s). */
export type CrowdRiseWay = { readonly share: number; readonly seconds: number; readonly exit?: BodyPlace; readonly rolled?: number; readonly runs?: { readonly metres: number; readonly from: number; readonly speed: number } }
/** Metres on the floor from where the body fell, in its own frame (+x its left, +z its front), and the turn there (radians). */
type BodyPlace = { readonly x: number; readonly z: number; readonly turn: number }

/** A blast as the crowd reads it. */
export type CrowdBlast = {
  readonly point: readonly [number, number, number]
  /** J. */
  readonly energy: number
  /** m, how far it hurts. */
  readonly radius: number
  /** m, everything inside dies. */
  readonly lethalRadius?: number
  readonly source?: string
  /** Id of the chain this blast belongs to (game-destruction `chain`), for the counters. */
  readonly chain?: string
  /**
   * The share (0..1) of the blast that gets to a point through the cover in the way (the host's `blastReach`): the shove and the damage of an agent behind a wall
   * are cut by it. Without it the whole blast reaches every agent.
   */
  readonly reach?: (target: readonly [number, number, number]) => number
}

/** The age of a body (G IDADES): its share, and what it does to speed, health, limbs and senses. */
export type CrowdAge = { readonly id: string; readonly p: number; readonly speed: number; readonly health: number; readonly limb: number; readonly sight: number; readonly hearing: number; readonly blood: number; readonly bloodColor: number; readonly dryColor: number }
/** What a body wears (G ROUPAS): its share, the vest against pistol and rifle classes, a helmet, a limb factor and the colour. */
export type CrowdOutfit = { readonly id: string; readonly p: number; readonly vest?: { readonly pistol: number; readonly rifle: number }; readonly helmet?: boolean; readonly limb?: number; readonly color: number | null }

/** Everything the crowd draws a body from. */
export type CrowdPack = {
  readonly types: readonly CrowdType[]
  readonly ages: readonly CrowdAge[]
  readonly outfits: readonly CrowdOutfit[]
  /** Hit points of the segments, only for dismembering (G `SEG`). */
  readonly segments: { readonly head: number; readonly arm: number; readonly leg: number }
  /** Clothes colours of the outfits without one (G `CIVIL_COR`). */
  readonly palette: readonly number[]
}

/** The calibre of a projectile hit: its class (pistol or rifle, for vests and helmets), the skull distance (1: any) and an id. */
export type CrowdCaliber = { readonly id: string; readonly class: 'pistol' | 'rifle'; readonly skull: number }
/** Where a round met the body (the world's), the unit way it goes and its strength (`hitStrengthOf`: 1, a 9 mm's). A hit with one makes the body react (`CrowdOptions.hitReaction`). */
export type CrowdImpact = { readonly point: readonly [number, number, number]; readonly direction: readonly [number, number, number]; readonly strength: number; /** Rounds of the same load that hit with it (default 1): the one that kills falls the body as all of them. */ readonly volley?: number }
/** What a hit does to a limb, in points: to its bone and to its flesh (`limb-damage.ts`). */
export type LimbHit = { readonly breaks: number; readonly tears: number }
export type CrowdHit = {
  readonly region: Region
  readonly amount: number
  readonly distance: number
  readonly cut?: number
  readonly caliber?: CrowdCaliber | null
  readonly impact?: CrowdImpact
  /** For a pack that fights by limbs: how the limb it meets breaks and is torn. Left out, the points of `amount` and `cut` say it. */
  readonly limb?: LimbHit
  /** The piece of the limb it meets, which is the one it wears and takes off (default 0, all of it). */
  readonly segment?: LimbSegment
  /** The eyes in the way of it (1 the left, 2 the right, 3 both): it loses them. With `fatalHit` false it went across the face and did nothing else. */
  readonly eyes?: number
  /** In anatomical combat, true for the cranium, false for the jaw. Unspecified hits use the original calibre rules. */
  readonly fatalHit?: boolean
}
export type CrowdDamageResult = { readonly died: boolean; readonly headshot?: boolean }

/**
 * Who the crowd hunts. `game-player`'s `Player` is one as it is; a game with its own player writes a small object with the same names.
 * Reads: `state`. Writes: the verbs, and `state.burnTimer`, `state.blind`, `state.scentTimer`, `state.screamBoost`.
 */
export interface CrowdTarget {
  readonly state: {
    x: number
    z: number
    y: number
    floor: number
    alive: boolean
    turned: boolean
    crouch: boolean
    bleeding: number
    scentTimer: number
    screamBoost: number
    grabbedBy: number
    blind: number
    burnTimer: number
    /** The body's yaw; the view looks the other way (`yaw - π`). */
    yaw: number
  }
  grab(by: number, noJaw?: boolean, drown?: boolean): void
  hurt(amount: number, by?: number): void
  knock(seconds: number): void
  release(): void
  /** Run into by one that charges: the way it went (unit), its speed (m/s) and whether in full or in passing. What it does to the body is the host's. Omitted: `knock` of one in full. */
  rammed?(ram: { readonly by: number; readonly away: readonly [x: number, z: number]; readonly speed: number; readonly isSquare: boolean }): void
}

export type CrowdSoundId = 'groan' | 'runner_groan' | 'scream_hoarse' | 'step' | 'impact' | 'flesh' | 'wood' | (string & {})
export type CrowdEffectId = 'spark' | 'blood' | 'limb' | 'cloud' | 'dust' | (string & {})
export type CrowdMessageId = 'called' | 'burst_hit' | 'swing_knock' | 'pounce_knock' | 'migration' | 'door_broken' | (string & {})

export type CrowdEventMap = {
  sound: { sound: CrowdSoundId; volume: number; position: [number, number, number]; distance: number }
  effect: { effect: CrowdEffectId; point: [number, number, number]; agent?: number; region?: number; severed?: boolean; radius?: number; color?: number; amount?: number; died?: boolean; age?: number; /** The way the round that made it goes. */ direction?: [number, number, number] }
  message: { id: CrowdMessageId; seconds: number; type?: string }
  spawn: { agent: number; type: string }
  alert: { agent: number }
  kill: { agent: number; type: string; headshot: boolean; x: number; z: number }
  remove: { agent: number; moved: number }
  scream: { agent: number; x: number; z: number }
  fall: { agent: number; cause: number; x: number; z: number; identity: number }
  /** A fallen agent is on its feet again, at the place its rise left it: it did not walk there. */
  stand: { agent: number; x: number; z: number; identity: number }
  /** An agent is off a tower of bodies (`Crowd.swarms`), and why; `top`: it is at the sill, and the host says what becomes of it. */
  swarm: { agent: number; why: SwarmLeave; identity: number; x: number; y: number; z: number }
  blasted: { point: [number, number, number]; radius: number; reached: number; killed: number; thrown: number; fallen: number; chain?: string }
}
export type CrowdEventName = keyof CrowdEventMap

/** A body on the ground (G 67062 `CP`). */
export type Corpse = {
  /** Where the body lies (with its death's slide already in it): the view, the mound and whoever eats it go there. Where it is on the way: `corpsePlaceAt`. */
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly height: number
  readonly build: number
  readonly missing: number
  readonly color: number
  /** Body variant of the renderer, -1 for a body that was not an agent (a civilian). */
  readonly variant: number
  readonly skin: number
  readonly seed: number
  readonly named: number
  /** The body's velocity when it died (its run and the push on it, m/s): the drawing carries it into the fall. Absent for a body that was not moving as an agent (a civilian). */
  readonly vx?: number
  readonly vz?: number
  /** Metres it slid from where it died to `x`, `z`, along its velocity (absent: it lies where it died, or where a blast left it). */
  readonly slid?: number
  /** Whose body it was (`store.identity`). Absent for a body that was not an agent. */
  readonly identity?: number
  /** Its kind, infection age and outfit, as indexes of the pack (absent for a body that was not an agent). */
  readonly type?: number
  readonly infectionAge?: number
  readonly outfit?: number
  readonly helmet?: boolean
  /** The side it lies on (`FALL_SIDE`): the one it had already gone down to, or the one its last motion throws it to. The one source of it, whoever draws the body and whenever. */
  readonly side?: number
  /**
   * How it stood when it died (`BALANCE`) and for how many seconds: on its feet it falls now; `FALLEN`, it had been going down for that long; `GETTING_UP`, it goes limp that far into the
   * rise (from `side`) and ends on whatever side of it that pose is turned to; `THROWN`, it came down from a flight and lies from the landing. Absent: on its feet.
   */
  readonly balance?: number
  readonly balanceSeconds?: number
  /** It died of a blow that throws it, or on its way: the way it goes on by (`rollOf`: `rolling`, and the side it began to), the second of it at its death, and how far (radians) it was still turned from it. `x`, `z`, `yaw` and `side` are where and how that leaves it. */
  readonly roll?: { readonly rolling: number; readonly side: number; readonly from: number; readonly spin: number }
  /** The jerk of the round it died of, and of the ones just before (`skeleton.FLINCH_SIZE` numbers, as they were at its death): laid over its fall. Absent: nothing hit it lately. */
  readonly flinch?: readonly number[]
}
