import { skeleton as pure } from '@adatechnology/game-characters'
import type { EffectSink, ModuleHost, MuzzlePose, Vec3 } from '@adatechnology/game-contracts'

import { createCarrySockets, gearBlock, gearStretches, offChest } from '../mannequin/carry-slots'
import type { CarrySlot } from '../mannequin/carry-slots'
import { createLeanInto } from '../mannequin/lean-into'
import { createArmsOffWorn, easedOutward } from '../mannequin/arms-off-worn'
import type { WornOn } from '../mannequin/arms-off-worn'
import { createGearGivesWay } from '../mannequin/gear-gives-way'
import { createCarryWear } from '../mannequin/carry-wear'
import type { WornRide } from '../mannequin/carry-wear'
import type { HeldTool } from '../mannequin/held-tool'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { CrowdSolve } from '../mannequin-gpu'
import { PRONE_CLIPS } from '../avatar/mannequin-prone'
import { createPlayerMannequin } from '../runtime/player-mannequin'
import type { PlayerLook } from '../runtime/player-mannequin'
import type { THREE_NS, Three } from '../three'
import { isProneMove } from '../avatar/aim-kneel-moves'
import type { AimKneel } from '../avatar/aim-kneel-moves'
import type { GunRequest } from './guns-ahead'
import { createAboutFaceTurn } from './mannequin-about-face'
import { createArmEase } from './arm-ease'
import { createAimShake } from './mannequin-hands'
import type { AimShake, HandsUse } from './mannequin-hands'
import type { MannequinAvatar } from '../avatar/mannequin-avatar'
import { PITCH_FOLLOW } from '../avatar/mannequin-avatar'
import { CARRIED, carryPlan } from './carry-plan'
import { standByShield } from './stand-by-shield'
import type { StandingSpot } from './stand-by-shield'
import type { CarriedSlot, CarryPlan, HolsterChoice, PouchChoice } from './carry-plan'

export type GunGuard = 'high' | 'low'
/** The ground speed a pistol leaves the aim from, metres a second: over a brisk walk. */
const RUN_FROM = 2.2
/** Seconds a gun stays at the aim after a shot before it goes back to its guard, and the share of the aim down the sights from which it leaves it. */
const BACK_TO_GUARD = 1.2, AIMING = 0.05
/** The share of a guard left from which a gun is at the aim. */
export const AT_AIM = 0.05
/** What a body on its knee may be at as it turns about: it gets up from there. */
const STEADY_KNEELS: ReadonlySet<string> = new Set(['held'])
/** Nearer than this to the shoulder, metres, a body is in the way of the gun at the aim: the arms and the barrel. */
const CROWDED = 0.85
/** It is out of the way again this much farther, metres, and in it only within this angle of straight ahead, radians. */
const UNCROWDED = 0.1, CROWDS_WITHIN = Math.PI / 3
/** Who comes at it brings the gun up this long before, seconds: what the guard takes. */
const CROWDED_IN = 0.4
export type GunnerAction = 'reload' | 'reload_empty' | 'holster' | 'draw' | 'rack' | 'clear' | 'check' | 'hold_open' | 'inspect' | 'cock' | 'decock' | 'safety_on' | 'safety_off' | 'burst' | 'single_shots' | 'whip'
/** The support hand round the working one, or under the grip. */
export type { HolsterChoice, PouchChoice } from './carry-plan'
export type SupportGripChoice = 'wrap' | 'under'

/** A gun of the weapons package in the hands of the body (`BodyGun` of game-weapons-three, which this package does not import). */
export type GunnerGun = {
  readonly tool: HeldTool & {
    readonly action: string | null
    readonly holstered: boolean
    /** Puts it in its holster at once, with no hand to do it. */
    putAway(): boolean
    /** The magazines left in its pouch, and the pouch filled again. */
    readonly spares: number
    restock(): void
    readonly cocked: boolean
    /** The rounds the rule has in it (`FirearmInHand.loadedRounds`). */
    loadedRounds?(rounds: number): void
    readonly safe: boolean
    readonly burst: boolean
    /** What is on it, as the rule has it, and the hands putting a piece on, taking it off or turning it on. */
    fitted(parts: readonly GunPart[]): void
    accessory(work: AccessoryWork): boolean
    /** Where its support hand has it, in its frame, and that hand coming from there to the grip of the same gun made again. Absent: it is there at once. */
    readonly supportNow?: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion } | null
    takesOver?(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
    /** Puts its levers at once where the rule has them. */
    lay(state: { readonly safe: boolean; readonly burst: boolean }): void
    /** How far it is from the aim in a guard, 0..1. */
    readonly guarded: number
    /** Why its own safety does not let it be done (`FirearmInHand.refuses` of game-weapons-three). */
    refuses(action: GunnerAction): 'hammer_down' | 'on_safe' | null
    /** Its blow with the butt, where it lands (the body's space), the `update` it landed in and the trunk's part (`FirearmInHand` of game-weapons-three). Absent: it has none. */
    readonly whip?: { readonly energy: number; readonly lands: number } | null
    whipAt?: THREE_NS.Vector3 | null
    /** How far to the left of the chest its high guard points while the body turns about, radians. */
    lead?: number | null
    readonly landed?: boolean
    /** The `update` a round was racked out by hand in. */
    readonly racked?: boolean
    /** In that `update` the hands left its bolt behind in the notch of the handle (true) or let it go home from there (false); null: neither. */
    readonly held?: boolean | null
    readonly trunk?: { readonly lean: number; readonly turn: number; /** Bent to the body's left, radians. */ readonly aside?: number }
    /** The legs' part in a blow of the whole body, null in any other; `footed`: they are free to step (told every frame). */
    readonly footwork?: pure.LungeShares | null
    footed?: boolean
    readonly lunges?: { readonly reach: number; readonly step: number; readonly room: number } | null
    readonly blade?: number
    /** How far the legs' clip already bends the trunk over the belly, radians. */
    leaning?: number
    settled?(): void
    /** A long gun that hangs from its own sling (`LONG_GUNS.carry`): the body wears it, and is told what comes to the hands next. */
    readonly slung?: boolean
    wornOn?(body: THREE_NS.Object3D): void
    carryFor?(next: 'sidearm' | null): void
    loaded?(step: 'round' | 'work' | 'done'): void
    /** Whether it has anything for that key of the hands. Absent: it does. */
    offers?(key: string): boolean
    /** It takes the other hand too: a gun held alone cannot be done it. */
    takesBothHands(action: string): boolean
    act(action: GunnerAction, /** The chamber looked into or racked is empty. */ thrown?: 'nothing', seconds?: number, /** A revolver reloads this many one at a time; absent: all at once. */ rounds?: number): boolean
    /** The rule stopped a reload round by round. */
    cut?(): void
    setView(view: { readonly camera: THREE_NS.Camera; readonly root: THREE_NS.Object3D; readonly aim: number } | null): void
    setPitch(pitch: number): void
    /** Held by its own hand only, the other one with a gun of its own. */
    alone: boolean
    /** How much farther out from the shoulder it is held alone. */
    outward: number
    /** How far the body is down on its elbows with it, 0..1. */
    lying: number
    /** How many times slower than its own a reload goes as the body is now. */
    pace?: number
    /** How far the other hand has left it, 0..1. */
    readonly single: number
    /** The front end of its barrel, in its model's frame. */
    readonly muzzle: { readonly x: number; readonly y: number }
    /** Where a round leaves as the gun is drawn now, and the way it goes (world, unit); null: none does. */
    mouth?(): Pick<MuzzlePose, 'position' | 'direction'> | null
    /** Where someone else pulls it from where the hands have it: metres of the body's space, and a turn about the grip. Null: nobody does. */
    strain: Strain | null
    /** The hands let it go: it is not drawn any more, nor in its holster. `atOnce`: they had. */
    lose(atOnce?: boolean): void
    readonly lost: boolean
    /** It is where `from` says (the body's space), and the hand takes it from there. */
    regain(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }, seconds: number): boolean
  }
  readonly works: boolean
  /** It takes both hands (the rule of the gun): no hurt hand or arm uses it, and it is never held or fired with one by choice. */
  readonly bothHands?: boolean
  /** `tube`: its rounds go in one at a time, each fetched from the belt. */
  readonly feed?: 'tube' | null
  readonly holster: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  readonly pouch: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  /** The bandoliers on the chest of who carries a long gun. */
  readonly bandolier?: { readonly socket: string; readonly root: THREE_NS.Object3D }
  /** Where its accessories are kept. */
  readonly kit?: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  dispose(): void
}
export type Strain = { readonly by: THREE_NS.Vector3; readonly turn: THREE_NS.Quaternion }
/** An accessory on a gun (`HostTool.attachments`). */
export type GunPart = { readonly id: string; readonly mount: string; readonly on?: boolean; readonly integral?: boolean }
export type AccessoryWork = { readonly action: 'fit' | 'remove' | 'press'; readonly id: string; readonly mount: string; readonly on?: boolean; readonly seconds?: number }
export type GunnerGuns<TGun extends GunnerGun = GunnerGun> = {
  create(request: { readonly THREE: Three; readonly weapon: string; readonly side: 'R' | 'L'; readonly hands: 1 | 2; readonly holster: HolsterChoice; readonly pouch: PouchChoice; readonly supportGrip?: SupportGripChoice; readonly finish?: string; /** The stock on a gun made with more than one, by its accessory's id. */ readonly stock?: string; /** What is in the place of its own forend. */ readonly forend?: GunPart; readonly sights?: 'fiber'; readonly empty?: boolean; readonly rounds?: number; readonly counted?: boolean; /** The thigh's holster hangs lower, under one on the hip. */ readonly low?: boolean }): TGun | null
  /** What is heard and seen of a gun that someone else fires, from this far. Absent: nothing. */
  report?(weapon: string, distance: number, seen?: { readonly origin: Vec3; readonly direction: Vec3; readonly effects: EffectSink | undefined }): void
  /** What the bodies round a gun sound like. Absent: nothing is heard. */
  hear?(what: 'blow' | 'seized' | 'let_go' | 'shield_bash' | 'shield_clash' | 'pistol_whip' | 'gun_lands'): void
  show(gun: TGun | null, /** The other hand's, one of a pair. */ off?: boolean): void
  /** A hand weapon (a knife, an axe, a pipe) for the working hand, shown on the body until it is disposed; null: it is none of these. Absent: the body holds only guns. */
  wield?(request: { readonly THREE: Three; readonly weapon: string; readonly side: 'R' | 'L' }): { readonly tool: HeldTool; dispose(): void } | null
  finishesOf(weapon: string): readonly string[]
  /** The hand holds the gun another way with this stock than with the one before it (absent: its own): it has to be made again. Absent: it never does. */
  regrips?(weapon: string, stock: string, before: string | undefined): boolean
  /** The gun takes both hands (the rule of the gun), asked before one is made. Absent: none does. */
  bothHands?(weapon: string): boolean
  /** The part among those on a gun that is in the place of its own forend: the support hand holds it another way, and the gun has to be made again. Absent: none ever is. */
  forendOf?(parts: readonly GunPart[]): GunPart | undefined
  /** What a menu calls a weapon (any one that can be carried, not only the handguns), and whether it is fed round by round, with no magazine to spare. Absent: its id. */
  called?(weapon: string): { readonly name: string; readonly loose: boolean }
  /** The handguns that can be carried too, by name. */
  handguns?(): readonly { readonly id: string; readonly name: string; /** It goes on the ankle too. */ readonly ankle?: boolean }[]
  aim(): number
}

/** A shield of the weapons package in the hand that works no gun (`ShieldInHand` of game-weapons-three). */
export type GunnerShield = {
  readonly tool: HeldTool & {
    readonly contract: { readonly gunOut: number }
    readonly action: string | null
    readonly hung: boolean
    readonly keepsHand: boolean
    /** How far the trunk leans into its blow, radians. */
    readonly lean: number
    act(action: 'hang' | 'take' | 'bash'): boolean
    /** Metres from its front to who is before it, asked for every frame; null: nobody. */
    against(gap: number | null): void
    /** On its sling from now on. */
    hangs(): void
    /** From where it lies (the body's space), the hand going to it there. */
    lift(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
    beside(gun: { readonly offset: THREE_NS.Vector3 } | null): void
    /** Points of the body's legs, in its space. */
    before(legs: readonly THREE_NS.Vector3[]): void
    /** Where its sling leaves the body on each side, in its space. */
    slung(ends: Readonly<Record<'R' | 'L', { readonly at: THREE_NS.Vector3; readonly across: THREE_NS.Vector3 }>> & { readonly ahead: THREE_NS.Vector3; readonly inside: (point: THREE_NS.Vector3) => number } | null): void
  }
  /** The shield of the world, which follows the hand: a round that meets it leaves its hole there. */
  readonly body: { readonly root: unknown; /** The middle of its bar, and half its height and its breadth, in its own space (x ahead, y up). */ readonly grasp?: { readonly at: readonly [number, number, number]; readonly half: readonly [number, number] }; letGo?(): void; takeUp?(): void; remove(): void }
}
export type GunnerShields = {
  create(request: { readonly THREE: Three; readonly id: string; readonly side: 'R' | 'L'; /** On another body than the player's: it stops the player's rounds. */ readonly isOthers?: boolean; /** One let go of before, to take up again. */ readonly from?: GunnerShield['body']; /** Lands a blow with it: joules, and newton-seconds. */ readonly onBlow: (energy: number, impulse: number) => void }): GunnerShield | null
  /** Whether it can be carried with this weapon in the other hand. */
  goesWith(id: string, weapon: string): boolean
}

/** The shield of the world goes where the body has the one it carries: placed before it, on the wrist of an arm that is not the shield's now, or on the trunk it hangs from (`HeldRig.slack`). */
export const settleShieldBody = ({ tool, body }: GunnerShield): void => {
  const root = body.root as THREE_NS.Object3D
  tool.model.updateWorldMatrix(true, false)
  tool.model.matrixWorld.decompose(root.position, root.quaternion, root.scale)
  root.updateMatrixWorld(true)
}

export type SightsChoice = 'dots' | 'fiber'
export type GunnerSettings = { sex: 'male' | 'female'; holster: HolsterChoice; pouch: PouchChoice; vest: boolean; /** The holsters of a second gun (the other hand's) and of a third. */ secondHolster?: HolsterChoice; thirdHolster?: HolsterChoice; /** The pouches do not fill again by themselves. */ counted?: boolean; /** The shield in the other hand; empty: none. */ shield?: string; /** It fires with one hand; the other comes only for what takes both, and goes away again. */ oneHanded?: boolean; supportGrip: SupportGripChoice; /** Its own iron sights, or fibre-optic ones. */ sights?: SightsChoice; /** The finish chosen for each gun by its id; a gun not listed keeps its own look. */ readonly finishes: Record<string, string> }

/** The arm on the side of a slung long gun hangs this far outside it, degrees: its strap goes down between the arm and the flank. */
const ASIDE = 11
/** Where the straps of a limb's holster and pouch go round the thigh, metres under the hip. */
const HOLSTER_STRAPS = [0.14, 0.24] as const
/** How much lower the thigh's holster hangs under one on the hip (`thighLow` of the sockets), metres. */
const LOWER = 0.05
const ANKLE_STRAPS = [0.265, 0.325] as const
/** A body that cannot get to its ankle in this long gives it up, seconds. */
const STOOP_WITHIN = 4
/** From the back of a shield to its front, metres; and how long the body stays bent over one on the floor, seconds: the hand is on its bar. */
const SHIELD_FRONT = 0.03
const SHIELD_RISES = 0.5
/** Where a shield is kept off the leg from the knee down, shares of the way to the ankle. */
const SHIN = [0, 0.2, 0.4, 0.6, 0.8] as const
/** A holstering at the ankle, or a draw from it, whole; and how long into the draw the body starts back up, the gun already by the chest: laid on the view of a bowed head it is out of the arms' reach. `AT_FLANK`: lying on the belly, the arm round the outside of the body and back. */
const AT_ANKLE = 1.25, AT_FLANK = 2.2, RISES_AT = 0.8
/** Taking a gun up from the ground, once the body is down at it, seconds. */
const FROM_GROUND = 1.1
/** Where the shoulder of the firing side is over the floor in the stoop, from the body's axis (metres, to its side and ahead), and how far from under it that hand gets to a thing on the floor. */
const STOOPED = { aside: 0.19, ahead: 0.4, reach: 0.17 } as const
/** Taking a shield up: how far from under the shoulder its hand gets to the bar, metres, which stands up from the floor; how near the place for it the steps have to end; the longest way there; the ways the body tries to face, in the third person; and how far to the side of that hand, and to the other, its top may point, radians (measured: past that the fist misses the bar). */
const BY_SHIELD = { reach: 0.22, missed: 0.12, step: 1.1, ways: 8, outward: 0.55, inward: 1.65 } as const
/** How fast the body turns to it as it goes down, a second. */
const STOOP_TURN = 7
/** The step up to a thing on the floor before the stoop: the longest, metres, and how fast, m/s. */
const STEP = { most: 0.75, speed: 0.9, least: 0.03 } as const
/** Seconds into the taking up between which the hand turns the gun round under it, how high it has it then (its fingers go under the grip), and the least and the most the muzzle points across the body, radians (the wrist turns no other way down there). */
const SCOOP = { from: 0.1, to: 0.3, up: 0.035, inward: 0.5, aside: 0.9 } as const
/** Getting up, the hand goes back to the gun with this much of it left, seconds: while the arm is out to the side, or it comes up through the front thigh. */
const BACK_TO_GUN = 0.6
/** Lying on the belly a reload or an accessory takes this many times as long: the hand goes to the belt round the outside of the ribs. */
const BELT_LYING = 1.5
/** And a gun fed one round at a time this many: every round is that way there and back, and in less the elbow goes over 60 mm in a frame. */
const TUBE_LYING = 2
/** What the neck and the arms still reach of the view from the elbows, radians; and how fast the gun is drawn in to them, 1/s. */
const PRONE_PITCH = { down: 0.16, up: 0.24 } as const
const PRONE_RATE = 5
/** The trunk's angle from the upright where a long gun starts to take the lying hold, and where it has it, radians. */
const TIPPED_FROM = 0.35, TIPPED_TO = 1.15
const POUCH_STRAPS = [0.16, 0.23] as const
/** Farther than this from the eyes the camera is not theirs yet (it comes from the view from outside), metres. */
const CAMERA_OFF = 0.35
/** The camera of the third person looks past the shoulder: the body turns onto the point under its crosshair at this rate (1/s), and onto none nearer than this, metres (it would turn aside). */
const TURN_RATE = 18
const NEAREST_TARGET = 1.5
/** No hand takes a gun to its holster, or out of it, faster than this, seconds. */
const QUICKEST_STOW = 0.45
/** The frames over which a shot turns the view, and how fast the other hand then follows it (1/s). */
const KICK_FRAMES = 12, KICK_FORGOTTEN = 3
/** What is left of it when the body follows the view as always again, radians. */
const KICK_LEFT = 0.004
/** How far a hand has left the other's gun when it goes for its own, 0..1. */
const LET_GO = 0.95
/** What is cut off or slung across leaves the corners of its box empty: the box the upper arms go round is this share of its breadth and height, of a vest's plates and of a row of shells on a bandolier. */
export const CORNERS_CUT = { vest: 0.69, shells: 0.9 } as const
export const withoutCorners = ({ joint, center, half }: ReturnType<typeof gearBlock>, share: number): ReturnType<typeof gearBlock> & { readonly upperOnly: true } => ({ joint, center, half: [half[0] * share, half[1] * share, half[2]], upperOnly: true })
/** With both hands free of work for this long, the shield is taken up again, seconds. */
const TAKES_UP_AFTER = 0.12

/** A gun on the body: in the hand it is of, or in its holster. */
export type CarriedGun = { readonly weapon: string; /** There is nothing left in it: a pistol is taken with its slide open. */ readonly empty?: boolean; /** The rounds the rule has in it; absent: not known. */ readonly rounds?: number | undefined; readonly inHand: boolean }
export type Loadout = { /** Absent: it carries no gun of its own, and has the hand weapon of `wield` only. */ readonly main?: CarriedGun; readonly second?: CarriedGun; readonly third?: CarriedGun }
export type CarriedState = { readonly slot: CarriedSlot; readonly weapon: string; readonly holster: HolsterChoice; readonly inHand: boolean; readonly spares: number }

export type MannequinGunner = {
  readonly avatar: MannequinAvatar
  readonly gun: GunnerGun | null
  /** The other hand's. */
  readonly offGun: GunnerGun | null
  readonly weapon: string
  /** The other hand's gun, in it or in its holster; empty: none. */
  readonly offWeapon: string
  /** How far each hand is from where the gun asks for it (`HeldRig.reach`); null with empty hands. */
  readonly reach: HeldRig['reach'] | null
  /** The way the body faces in the third person, onto the point under the crosshair (the view's convention: 0 looks down -z, positive to the left); null: where the view looks. */
  readonly heading: { readonly yaw: number; readonly free: boolean } | null
  /** Puts a weapon in the hands (null where the guns have none for it: the body's hands are empty). */
  /** The stock on the gun in the hand, where it is one of several. */
  readonly stock: string | undefined
  hold(weapon: string, /** There is nothing left in it: a pistol is taken with its slide open. */ empty?: boolean): boolean
  /** Puts a gun in the other hand too (null: takes it away); each hand then holds its own. */
  pair(weapon: string | null, empty?: boolean): boolean
  /** Puts up to three guns on the body, each with its holster and its magazines: the first and the third are of the firing hand, one of them at most in it, the second of the other. */
  carry(loadout: Loadout): boolean
  /** The hand weapon the next `carry` puts in the working hand, its guns left where they are carried; '' for none. False: the hands cannot hold it. */
  wield(weapon: string): boolean
  /** The hand weapon it has now, '' with none. */
  readonly wielded: string
  /** The motion the hand weapon goes through with the strike the body plays (`MeleeInHand.motionOf`). */
  swing(motion: string): void
  /** The guns `carry` would have made for this loadout. */
  asksFor(loadout: Loadout): readonly GunRequest[]
  /** Makes the shield ahead of the `carry` that takes it up, out of sight until then: not in the frame the body is dressed in. */
  readyShield(id: string): void
  /** Every gun on the body, the first first. */
  readonly carried: readonly CarriedState[]
  /** Holsters a gun, or draws it (the one its hand has goes to its own holster before); false: the hand is busy, or there is no such gun. */
  toggle(slot: CarriedSlot): boolean
  /** Why `toggle` does nothing for that gun with the body lying: its holster is out of reach, or the other hand has a gun out already. Null: it does. */
  refusesLying(slot: CarriedSlot): 'ankle' | 'chest' | 'pair' | null
  /** Fills every pouch again. */
  restock(): void
  /** Someone has hold of the gun of the firing hand and pulls at it: the body stays where it is. */
  strain: Strain | null
  /** How that gun is held now, for whoever comes for it. */
  readonly grip: { readonly hands: 1 | 2; readonly braced: boolean; readonly strength: number }
  /** What its hands may do with its wounds; null: all. */
  hands: HandsUse | null
  /** That gun is out of its hands (`atOnce`: it was when the body was made); `off`: the other hand's. */
  lose(atOnce?: boolean, off?: boolean): void
  /** It bows for a gun it lost, lying at `from` (its model, in the world), and takes it up; false: it has lost none, or is busy. */
  pickUp(from: THREE_NS.Object3D): boolean
  /** A hand that has hold of someone else's gun, laid on the body after its own guns; the body stands meanwhile. */
  grasp: Pick<HeldRig, 'apply'> | null
  /** No gun is in its hands, and they are at nothing. */
  readonly isFree: boolean
  /** The gun it had lost comes from the hand that wrested it back (`from`, followed as it moves; the space of the body) into the one on its grip. */
  wrested(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }, seconds: number): boolean
  act(action: GunnerAction, seconds?: number, /** The other hand's gun. */ off?: boolean, /** A revolver reloads this many one at a time; absent: all at once. */ rounds?: number): boolean
  /** The rule stopped a reload of a hand's gun before the hands were done. */
  cutReload(off?: boolean): void
  /** The rule put a round in the gun, or ended its reload. */
  loaded(step: 'round' | 'work' | 'done', off?: boolean): void
  fired(rounds: number, last: boolean, off?: boolean): void
  /** The rounds the rule has in a hand's gun. */
  loadedRounds(rounds: number, off?: boolean): void
  /** How far the rule's double-action pull has gone (`HostTool.pulling`), every frame; absent: none on its way. */
  pulling(share: number | undefined, off?: boolean): void
  /** The gun of a hand goes to its holster and stays there for the other's magazine change (`on`), or comes back, in `seconds`. */
  stow(on: boolean, seconds: number, off?: boolean): void
  /** What the rule has on a hand's gun; one turned on or off is turned by the thumb, unless it is a gun just taken (`laid`). */
  fitted(parts: readonly GunPart[], off?: boolean, laid?: boolean): void
  /** The hands put an accessory on, take it off or turn it on or off; false: they cannot, and `fitted` alone shows it. */
  accessory(work: AccessoryWork, off?: boolean): boolean
  /** Where the rule has the levers of a hand's gun: the hand puts them there as soon as it is free, or they are there at once (`laid`, a gun just taken; no hand to do it). */
  levers(state: { readonly safe: boolean; readonly burst: boolean }, off?: boolean, laid?: boolean): void
  /** The gun carried out of the aim, whether the body stands, walks or runs: `high` muzzle up before the chest, `low` arms down; null: at the aim. */
  guard: GunGuard | null
  /** The guns come to the aim from their guard, or stay there, for a moment (a shot asked for). */
  toAim(): void
  /** How far the guns are from the aim in a guard, 0..1. */
  readonly guarded: number
  /** Back is pressed, at `now` seconds: twice in a row with the guns at the aim, it turns about with them in their guard. True: it starts. */
  pressBack(now: number): boolean
  /** It is turning about: no shot, and the hands do nothing else. */
  readonly turningAbout: boolean
  /** Crouched, it sits on its heel. */
  low: boolean
  /** Face down on its elbows; false gets it up to its knee. */
  lying: boolean
  /** How many times slower than the gun's own a reload goes as the body is now. */
  readonly beltPace: number
  /** The same of an accessory put on or taken off. */
  readonly fitPace: number
  /** Why it cannot lie down with what it carries now, or null. */
  readonly upright: 'pair' | 'shield' | null
  /** The body is down at its ankle for a gun, or on its way there: it does not walk. */
  readonly rooted: boolean
  /** The shield it carries, or null. */
  readonly shield: GunnerShield['tool'] | null
  /** Hangs the shield from its sling, for what takes both hands; true once the hand is free (always, without one). It is taken up again when they are done. */
  freeHand(): boolean
  /** The middle of the shield's front and the way it faces; null without one. */
  readonly shieldFront: { readonly from: THREE_NS.Vector3; readonly direction: THREE_NS.Vector3 } | null
  /** Lowers the shield and lets go of it (`onShieldDropped`); false when it cannot now. */
  dropShield(): boolean
  /** The next `carry` with a shield has it hanging, and it is raised from there. */
  hangShield(): void
  /** Goes to a shield on the floor and takes it up: `onShieldTaken` as the hand gets there, for the body to be dressed with it (`carry`). */
  takeShield(body: GunnerShield['body']): 'goes' | 'far' | 'side' | 'busy' | 'two_hands'
  /** No shield goes with what is in the hands: its gun, or the one of the firing hand's first place, takes both. */
  readonly refusesShield: boolean
  /** A gun of two hands dragged in one by a body on the move on the floor: it is not fired, cocked or loaded until the body lies still. */
  readonly carriesOnly: boolean
  /** A blow with the shield. */
  bash(): boolean
  /** A blow with the butt of a hand's gun; `at`: where it lands (world), asked every frame until it does, absent: ahead, at nobody. False: the hand is busy, or lying on the elbows. */
  whip(at: ((point: THREE_NS.Vector3) => void) | null, off?: boolean): boolean
  /** The working shoulder of a hand (world), into `into`. */
  shoulder(into: THREE_NS.Vector3, off?: boolean): THREE_NS.Vector3
  update(dt: number, reloading: boolean): void
  dispose(): void
}

/** A step of the body's own: the way over the floor (world, unit), metres and seconds. `planted`: the player does not walk while it lasts. */
export type GunnerStep = { readonly away: readonly [number, number, number]; readonly distance: number; readonly seconds: number; readonly planted?: boolean }

/** The player's body as a mannequin with a gun of the weapons package in its hands, the holster and the pouch on it, seen from its own eyes and from outside. */
export type ShieldBlow = { /** The middle of the shield's front. */ readonly from: THREE_NS.Vector3; readonly direction: THREE_NS.Vector3; readonly energy: number; /** What it pushes with, newton-seconds: the shield's. */ readonly impulse?: number }

/** The actions of a gun of two hands that wait for a body lying still. */
export const NOT_CRAWLING: ReadonlySet<string> = new Set(['reload', 'reload_empty', 'rack', 'clear', 'check', 'cock', 'decock'])
export const createMannequinGunner = (options: { readonly THREE: Three; /** Solves the body's ground clips off the frame. */ readonly solve?: CrowdSolve; readonly shields?: GunnerShields; readonly onBlow?: (blow: ShieldBlow) => void; /** The shield was let go of and falls, or the hand has got to the one on the floor. */ readonly onShieldDropped?: (body: GunnerShield['body']) => void; readonly onShieldTaken?: () => void; /** The butt of a gun has landed: where, and the way it went. */ readonly onWhip?: (blow: ShieldBlow) => void; /** Where the nearest body standing about is, over the floor (written into `out`); false: there is none, or it is there for the gun. */ readonly nearest?: (out: THREE_NS.Vector3) => boolean; /** The action of the gun was worked by hand; answers whether it is empty now. */ readonly onRacked?: () => boolean; /** The bolt of the gun was left behind in its notch by hand (true) or let go from it; answers whether the gun is empty now. */ readonly onHeld?: (on: boolean) => boolean; /** Whether that hand's gun has a round in its chamber, by the rule; undefined: it has no say. */ readonly chambered?: (off: boolean) => boolean | undefined; /** The colours of its skin and the clothes painted on it. Absent: the plain mannequin. */ readonly look?: PlayerLook; readonly guns: GunnerGuns; readonly player: ModuleHost['player']; /** A hand has its gun ready to fire, or has started to put it away (null). */ readonly onHand?: (off: boolean, weapon: string | null) => void; /** The camera of the view: off the body's eyes while a wall, or a view a script asked for, keeps it there. */ readonly camera: THREE_NS.Object3D; /** The point under the crosshair in the world (`ModuleHost.aimTarget`). Absent: the gun stays parallel to the view. */ readonly target?: () => readonly [number, number, number] | null; /** Carries the player over the floor (world), eased, for a step of the body's own. Absent: it takes up only what is already in reach. */ readonly step?: (step: GunnerStep) => void; /** Turns the view by this much, radians, on top of the hand's. Absent: the body does not turn about. */ readonly turnView?: (yaw: number) => void; readonly side: 'R' | 'L'; readonly settings: GunnerSettings }): MannequinGunner => {
  const { THREE, guns, settings, side, camera } = options
  const other = side === 'R' ? 'L' : 'R'
  const avatar = createPlayerMannequin({ THREE, body: { sex: settings.sex }, kneels: [side], ...options.look, ...(options.solve ? { solve: options.solve } : {}) })
  avatar.root.updateMatrixWorld(true)
  const { mannequin, skeleton } = avatar
  const sockets = createCarrySockets(THREE, mannequin)
  const leanInto = createLeanInto(skeleton)
  const lunge = pure.createStrikeLunge(skeleton)
  const lungeFrame = { x: 0, z: 0, yaw: 0 }, lungeWay: [number, number] = [0, 1]
  /** The legs and the hips behind a blow of the whole body with what is in the main hand. */
  const lungeWith = (pose: Float64Array, posed: pure.PosedSkeleton): void => {
    const tool = main.gun?.tool, feet = tool?.footwork
    if (!tool || !feet) return lunge.end()
    const { position, rotation } = avatar.root, blade = tool.blade ?? 0
    lungeFrame.x = position.x
    lungeFrame.z = position.z
    // the body is turned by minus the blade once it is posed (`MannequinAvatar`), and strikes along the aim
    lungeFrame.yaw = rotation.y - blade
    lungeWay[0] = Math.sin(blade)
    lungeWay[1] = Math.cos(blade)
    const isLeft = main.side === 'L'
    lunge.lay(pose, posed, lungeFrame, lungeWay, isLeft ? 'L' : 'R', isLeft ? { ...feet, turn: -feet.turn } : feet)
  }
  const wear = createCarryWear(THREE, mannequin, options.look?.carry)
  const worn = [wear.belt()]
  /** The vest a plan asks for. */
  let vest: ReturnType<typeof wear.vest> | null = null
  const rideOf = (piece: { readonly root: THREE_NS.Object3D } | null): WornRide | null => (piece?.root.userData.ride as WornRide | undefined) ?? null
  const giveWay = createGearGivesWay(THREE, skeleton, sockets, { belt: () => rideOf(worn[0]!), vest: () => rideOf(vest) })
  const offWorn = createArmsOffWorn(THREE, skeleton)
  // its rays are read here, while the body is being made, and not at the first shield put on in the middle of the game
  if (options.shields) for (const vest of [false, true]) wear.sling(vest).dispose()
  let sling: ReturnType<typeof wear.sling> | null = null
  /** The loop round the trunk stays on once a shield was on it: let go of, the shield comes off its hooks. */
  let keepsSling = false
  const slingTurn = new THREE.Quaternion(), slingAt = new THREE.Vector3(), slingBack = new THREE.Quaternion(), slingPoint = new THREE.Vector3()
  const slingEnds = {
    R: { at: new THREE.Vector3(), across: new THREE.Vector3() },
    L: { at: new THREE.Vector3(), across: new THREE.Vector3() },
    ahead: new THREE.Vector3(),
    inside: (point: THREE_NS.Vector3): number => {
      const { x, y, z } = slingPoint.copy(point).sub(slingAt).applyQuaternion(slingBack)
      return sling!.frontAt(x, y) - z
    },
  }
  /** Where the sling leaves the body as it is posed now, and the chest before it. */
  const slingOf = (posed: pure.PosedSkeleton): typeof slingEnds | null => {
    if (!sling) return null
    const joint = skeleton.index.get(sling.joint)!
    slingAt.fromArray(posed.position, joint * 3)
    slingBack.copy(slingTurn.fromArray(posed.orientation, joint * 4)).invert()
    slingEnds.ahead.set(0, 0, 1).applyQuaternion(slingTurn)
    for (const end of ['R', 'L'] as const) {
      slingEnds[end].across.copy(sling.ends[end].across).applyQuaternion(slingTurn)
      slingEnds[end].at.copy(sling.ends[end].at).applyQuaternion(slingTurn).add(slingAt)
    }
    return slingEnds
  }
  /** The vest and the limbs' straps a plan asks for, put on over the bare body. */
  let clothes: ReturnType<typeof wear.belt>[] = []
  const atRest = pure.createPosedSkeleton(skeleton)
  const clothe = ({ places, vest: isPlated }: CarryPlan, isShielded: boolean): void => {
    for (const piece of clothes) piece.dispose()
    // what is worn is cut on the body as it was built, whatever it is doing now
    pure.poseSkeleton(skeleton, pure.createPose(skeleton), atRest, true)
    giveWay(atRest)
    mannequin.apply(atRest)
    mannequin.root.updateMatrixWorld(true)
    vest = isPlated ? wear.vest() : null
    clothes = vest ? [vest] : []
    sling = isShielded ? wear.sling(isPlated) : null
    if (sling) clothes.push(sling)
    for (const { side: on, holster, low, pouch } of Object.values(places)) {
      const at = on === 'firing' ? side : other, across = at === side ? other : side
      if (holster === 'thigh') for (const below of HOLSTER_STRAPS) clothes.push(wear.strap(`hip${at}`, low ? below + LOWER : below))
      if (holster === 'ankle') for (const below of ANKLE_STRAPS) clothes.push(wear.strap(`knee${across}`, below))
      if (pouch === 'thigh') for (const below of POUCH_STRAPS) clothes.push(wear.strap(`hip${across}`, below))
    }
  }
  // the eye the view of the body's own eyes is taken from, in the body's space: the gun is laid on it in the very frame the body is posed
  const eye = new THREE.PerspectiveCamera()
  const bodySpace = new THREE.Object3D()
  const eyeR = skeleton.index.get('eyeR')! * 3, eyeL = skeleton.index.get('eyeL')! * 3
  const ahead = new THREE.Quaternion(0, 1, 0, 0)
  const bladed = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0)
  const xAxis = new THREE.Vector3(1, 0, 0)
  const view = { camera: eye as THREE_NS.Camera, root: bodySpace as THREE_NS.Object3D, aim: 0 }
  const off = new THREE.Vector3(), eyesAt = new THREE.Vector3()
  const gunAt = new THREE.Vector3()
  const toGun = new THREE.Vector3()
  const bodyInverse = new THREE.Quaternion()
  /** Each knee and the upper shin under it, which leans out ahead of it when the body sits on its heel. */
  const chest = skeleton.index.get('thoracic')! * 4
  const bentOver = ({ orientation: o }: pure.PosedSkeleton): number => {
    const x = o[chest]!, y = o[chest + 1]!, z = o[chest + 2]!, w = o[chest + 3]!
    return Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z))
  }
  const legJoints = (['R', 'L'] as const).flatMap((leg) => SHIN.map((down) => ({ knee: skeleton.index.get(`knee${leg}`)! * 3, ankle: skeleton.index.get(`ankle${leg}`)! * 3, down })))
  const legsAt = legJoints.map(() => new THREE.Vector3())
  const ankleAt = new THREE.Vector3()
  /** A hand's gun: the main one's, and with one in each hand the other's. */
  type Hand = { readonly side: 'R' | 'L'; readonly off: boolean; gun: GunnerGun | null; rig: HeldRig | null; weapon: string; shots: number; emptied: boolean; rounds: number | undefined; pulling?: number | undefined; parts: readonly GunPart[]; stowed: { on: boolean; seconds: number } | null; /** The hand has it to fire; false from when it starts for the holster until it is drawn. */ armed: boolean; /** It is being drawn, to be fired once it is out. */ drawing: boolean; /** It lets go of the other hand's gun before it goes for its own. */ reaching: boolean; /** Where it points, and what it keeps of where it pointed when the other gun kicked the view. */ readonly level: { pitch: number; kept: number; frames: number }; readonly shake: AimShake }
  const handOf = (at: 'R' | 'L', off: boolean): Hand => ({ side: at, off, gun: null, rig: null, weapon: '', shots: 0, emptied: false, rounds: undefined, parts: [], stowed: null, armed: false, drawing: false, reaching: false, level: { pitch: 0, kept: 0, frames: 0 }, shake: createAimShake(THREE) })
  const slots: Readonly<Record<CarriedSlot, Hand>> = { main: handOf(side, false), second: handOf(other, true), third: handOf(side, false) }
  const { second } = slots
  let hands: HandsUse | null = null
  const helps = (hand: Hand): boolean => !hands || !hand.gun?.works || hands.works(hand.side === 'R' ? 'L' : 'R')
  const keeps = (hand: Hand): boolean => !hands || !hand.gun?.works || hands.keeps(hand.side, hand.gun.bothHands)
  /** The arm that let the shield fall, on its way back. */
  const shieldArm = createArmEase(skeleton)
  /** A gun put away for the other one's magazine does not come back to a hand that cannot have it. */
  const staysPut = (hand: Hand): void => {
    hand.stowed = null
    hand.armed = false
    options.onHand?.(hand.off, null)
  }
  /** Who has hold of the gun of the firing hand. */
  let pulled: Strain | null = null
  const all = [slots.main, second, slots.third] as const
  /** The gun of the firing hand: the first or the third. */
  let main = slots.main
  /** The one it draws once the other is in its holster. */
  let wanted: Hand | null = null
  let plan = carryPlan(settings)
  clothe(plan, false)
  let guard: GunGuard | null = null
  /** Seconds left at the aim before the guns go back to their guard. */
  let aimsFor = 0
  /** The knee of the firing side goes down, the other foot ahead under the arms. */
  let low = false
  let lying = false
  /** How far it is down on its elbows. */
  let prone = 0
  const kneels = { knee: { side, on: 'knee' }, heel: { side, on: 'heel' }, ankle: { side, on: 'ankle', standing: true }, floor: { side, on: 'floor', standing: true }, belly: { side, on: 'belly', standing: true } } as const satisfies Record<string, AimKneel>
  /** A gun going to the ankle or coming from it: the body goes down to it first, and stays until the hand is done. */
  const lies = new THREE.Matrix4(), toBody = new THREE.Matrix4(), liesAt = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  let stoop: { readonly hand: Hand; readonly does: 'holster' | 'draw'; /** What it takes up from the ground. */ readonly from?: THREE_NS.Object3D; /** That is a shield, and where it stands to take it. */ readonly shield?: GunnerShield['body']; readonly spot?: StandingSpot; /** Seconds left of the step up to it. */ steps?: number; since: number; /** The hand has started. */ isAt: boolean } | null = null
  const isWorn = (hand: Hand, holster: HolsterChoice): boolean => CARRIED.some((slot) => slots[slot] === hand && plan.places[slot]?.holster === holster)
  const isAtAnkle = (hand: Hand): boolean => isWorn(hand, 'ankle')
  /** On its elbows it has one gun at a time, does not reach its ankle, and lies on its chest. */
  const refusesLying = (hand: Hand): 'ankle' | 'chest' | 'pair' | null => (!lying ? null : isAtAnkle(hand) ? 'ankle' : isWorn(hand, 'chest') ? 'chest' : !isOut(hand) && isOut(hand.off ? main : second) ? 'pair' : null)
  let shield: { readonly made: GunnerShield; readonly rig: HeldRig } | null = null
  /** What waits for the shield to be on its sling, and how long the hands have been idle with it there. */
  let waits: { readonly action: GunnerAction; readonly seconds: number | undefined; readonly rounds: number | undefined } | null = null
  let idle = 0
  const shieldAt = new THREE.Vector3(), blowAt = new THREE.Vector3()
  /** The hand is to let go of it for good once it hangs; it is made hanging; and one that lies on the floor, taken up as the hand gets there. */
  let parting = false, startsHung = false, startsUp = false
  let taking: GunnerShield['body'] | null = null
  let spareShield: { readonly id: string; readonly made: GunnerShield } | null = null
  const discardShield = ({ tool, body }: GunnerShield): void => {
    tool.dispose()
    body.remove()
  }
  const madeShield = (id: string): GunnerShield | null => {
    if (taking) {
      const from = taking, root = from.root as THREE_NS.Object3D
      taking = null
      root.updateWorldMatrix(true, false)
      lies.multiplyMatrices(toBody.copy(mannequin.root.matrixWorld).invert(), root.matrixWorld).decompose(liesAt.position, liesAt.quaternion, slingPoint)
      const made = options.shields?.create({ THREE, id, side: other, from, onBlow }) ?? null
      made?.tool.lift(liesAt)
      return made
    }
    const ready = spareShield?.id === id ? spareShield.made : null
    if (!ready) return options.shields?.create({ THREE, id, side: other, onBlow }) ?? null
    spareShield = null
    ;(ready.body.root as THREE_NS.Object3D).visible = true
    return ready
  }
  const dropSpare = (): void => {
    if (spareShield) discardShield(spareShield.made)
    spareShield = null
  }
  const dropShield = (): void => {
    shield?.rig.dispose()
    if (shield) discardShield(shield.made)
    shield = null
    waits = null
    parting = false
  }
  /** The shield of the world where the hand has it. */
  const settleShield = (): void => {
    if (shield) settleShieldBody(shield.made)
  }
  /** The middle of its front, and the way it faces. */
  const shieldFront = (): { readonly from: THREE_NS.Vector3; readonly direction: THREE_NS.Vector3 } | null => {
    if (!shield) return null
    const root = shield.made.body.root as THREE_NS.Object3D
    shieldAt.set(1, 0, 0).applyQuaternion(root.quaternion)
    return { from: blowAt.copy(root.position).addScaledVector(shieldAt, SHIELD_FRONT), direction: shieldAt }
  }
  /** Let go of where it hangs: it falls from there. */
  const letShieldGo = (): void => {
    if (!shield) return
    settleShield()
    const { rig, made: { tool, body } } = shield
    shield = null
    waits = null
    parting = false
    rig.dispose()
    tool.dispose()
    body.letGo?.()
    options.onShieldDropped?.(body)
  }
  const onBlow = (energy: number, impulse: number): void => {
    const front = shieldFront()
    if (front) options.onBlow?.({ ...front, energy, impulse })
  }
  const heading = { yaw: 0, pitch: 0, free: false }
  /** The body is turned to what it took up from the floor, or on its way back from there. */
  let isAside = false
  /** The way from the body to under its firing shoulder in the stoop, from its front, radians. */
  const sideways = (): number => Math.atan2(main.side === 'R' ? -STOOPED.aside : STOOPED.aside, STOOPED.ahead)
  /** How far, over the floor, the body is from where its firing hand gets to a thing on it (metres); the way there is left in `toGun`. */
  const shortOf = (from: THREE_NS.Object3D): number => {
    const { yaw, cameraMode } = options.player()
    from.getWorldPosition(gunAt).sub(avatar.root.position)
    const far = Math.hypot(gunAt.x, gunAt.z), shoulder = Math.hypot(STOOPED.aside, STOOPED.ahead)
    // over the shoulder the body turns to it; in the first person it faces where the eyes look
    const way = cameraMode === 'third' ? Math.atan2(gunAt.x, gunAt.z) : yaw + Math.PI + sideways()
    toGun.set(gunAt.x - Math.sin(way) * shoulder, 0, gunAt.z - Math.cos(way) * shoulder)
    return far > 0 ? Math.hypot(toGun.x, toGun.z) : 0
  }
  /** Where it stands to take a shield up by its bar. */
  const spotBy = ({ root, grasp }: GunnerShield['body'], most?: number): StandingSpot | null => {
    const lying = root as THREE_NS.Object3D
    if (!grasp) return null
    lying.updateWorldMatrix(true, false)
    const flat = (x: number, y: number, z: number, isWay = false): readonly [number, number] => {
      gunAt.set(x, y, z)
      if (isWay) gunAt.applyQuaternion(lying.quaternion)
      else lying.localToWorld(gunAt)
      return [gunAt.x, gunAt.z]
    }
    const { yaw, cameraMode } = options.player(), { position } = avatar.root
    return standByShield({
      from: [position.x, position.z],
      shield: { centre: flat(0, 0, 0), along: flat(0, grasp.half[0], 0, true), across: flat(0, 0, grasp.half[1], true), bar: flat(...grasp.at) },
      // in the first person it faces where the eyes look
      ways: Array.from({ length: cameraMode === 'third' ? BY_SHIELD.ways : 1 }, (_, k) => yaw + Math.PI + (k * 2 * Math.PI) / BY_SHIELD.ways),
      shoulder: [other === 'L' ? STOOPED.aside : -STOOPED.aside, STOOPED.ahead],
      reach: BY_SHIELD.reach,
      ...(most === undefined ? {} : { most }),
      turned: other === 'L' ? [BY_SHIELD.inward, BY_SHIELD.outward] : [BY_SHIELD.outward, BY_SHIELD.inward],
    })
  }
  /** The kick of one gun of a pair turns the view, not the hand that holds the other. */
  const steadied = ({ level }: Hand, asked: number): number => {
    if (level.frames > 0) level.kept += level.pitch - asked
    level.pitch = asked
    return asked + level.kept
  }
  let turned = false
  // to the side of the hand that steadies the gun: the muzzle goes round on the inside
  const aboutFace = options.turnView ? createAboutFaceTurn({ avatar, side: side === 'R' ? 1 : -1, turnView: options.turnView }) : null
  /** On its feet with its guns at the aim, and the hands at nothing else. */
  const canTurnAbout = (): boolean => {
    if (stoop || grasp || lying || (avatar.kneeling !== null && !STEADY_KNEELS.has(avatar.kneeling)) || avatar.down || avatar.air || avatar.stumbling || !(isOut(main) || isOut(second))) return false
    return all.every((hand) => !hand.gun || (!hand.stowed && !hand.reaching && hand.gun.tool.action === null && (!isOut(hand) || (hand.gun.works && hand.gun.tool.guarded <= AT_AIM && !(hand === main && pulled)))))
  }
  let grasp: MannequinGunner['grasp'] = null
  const put = (hand: Hand): void => {
    hand.rig?.dispose()
    hand.gun?.dispose()
    hand.rig = null
    hand.gun = null
    hand.parts = []
    hand.stowed = null
    hand.armed = false
    hand.drawing = false
    hand.reaching = false
    hand.weapon = ''
  }
  type Gear = NonNullable<NonNullable<Parameters<typeof createHeldRig>[3]>['gear']>
  const isOut = ({ gun }: Hand): boolean => gun !== null && !gun.tool.holstered
  const isMoving = ({ gun }: Hand): boolean => gun?.tool.action === 'holster' || gun?.tool.action === 'draw'
  /** Where the guns of a loadout go, and whether the shield goes with them. */
  const layOut = (loadout: Loadout): { readonly plan: CarryPlan; readonly shielded: string } => {
    const shielded = loadout.main && !loadout.second && settings.shield && options.shields?.goesWith(settings.shield, loadout.main.weapon) ? settings.shield : ''
    const small = new Set(guns.handguns?.().filter(({ ankle }) => ankle).map(({ id }) => id))
    /** With a gun in the other hand too the one of this hand is put away for its reload, and there is no time to kneel for it. */
    const goes = (asked: HolsterChoice, weapon: string, instead: HolsterChoice): HolsterChoice => (asked === 'ankle' && (loadout.second || !small.has(weapon)) ? instead : asked)
    const holster = goes(settings.holster, loadout.main?.weapon ?? '', 'waist')
    const worn = carryPlan({
      holster,
      pouch: settings.pouch,
      vest: settings.vest,
      ...(loadout.second ? { second: goes(settings.secondHolster ?? holster, '', 'waist') } : {}),
      ...(loadout.third ? { third: goes(settings.thirdHolster ?? 'thigh', loadout.third.weapon, 'thigh') } : {}),
    })
    return { plan: worn, shielded }
  }
  /** The stock last seen on each gun that has more than one. */
  const stocks = new Map<string, string>()
  /** What was last seen in the place of the forend of each gun. */
  const forends = new Map<string, GunPart>()
  const requestOf = (slot: CarriedSlot, of: NonNullable<Loadout[CarriedSlot]>, place: NonNullable<CarryPlan['places'][CarriedSlot]>): GunRequest => ({ THREE, weapon: of.weapon, side: slots[slot].side, hands: 2, holster: place.holster, ...(place.low ? { low: true } : {}), pouch: place.pouch, supportGrip: settings.supportGrip, ...(settings.sights === 'fiber' ? { sights: 'fiber' as const } : {}), ...(settings.finishes[of.weapon] ? { finish: settings.finishes[of.weapon]! } : {}), ...(stocks.has(of.weapon) ? { stock: stocks.get(of.weapon)! } : {}), ...(forends.has(of.weapon) ? { forend: forends.get(of.weapon)! } : {}), ...(settings.counted ? { counted: true } : {}), empty: of.empty ?? false, ...(of.rounds === undefined ? {} : { rounds: of.rounds }) })
  /** The hand weapon in the working hand: held by the same rig as a tool of the catalogue, moved by the strike the body plays. */
  let blade: { readonly weapon: string; readonly tool: HeldTool; readonly rig: HeldRig; motion: string; dispose(): void } | null = null
  const sheathe = (): void => {
    blade?.rig.dispose()
    blade?.dispose()
    blade = null
  }
  /** What the working hand has: the body turns by its stance, and the eyes back. */
  const toolInHand = (): (HeldTool & { readonly footwork?: pure.LungeShares | null }) | null => blade?.tool ?? main.gun?.tool ?? null
  /** How far the strike playing is, 0..1 of its clip; null: none plays. */
  const strikeShare = (): number | null => {
    const timeline = avatar.fight.state === 'strike' ? avatar.fight.timeline : null
    return timeline ? Math.min(1, (timeline.times.start + timeline.time) / timeline.times.end) : null
  }
  /** Makes every gun again, each with its gear, and lays them on the body. */
  const dress = (loadout: Loadout): boolean => {
    avatar.setHeld(null)
    guns.show(null, false)
    guns.show(null, true)
    /** A hand that has the same gun out before and after keeps its arm where it is. */
    const held = new Map(all.map((hand) => [hand, isOut(hand) && !isMoving(hand) && !hand.reaching ? { weapon: hand.weapon, hold: hand.rig?.hold ?? null, support: hand.gun?.tool.supportNow ?? null, supportHold: hand.rig?.supportHold ?? null } : null]))
    const wasHung = startsHung || shield?.made.tool.hung === true
    startsHung = false
    for (const hand of all) put(hand)
    dropShield()
    whipping = crowding = null
    main = slots.main
    wanted = null
    const laidOut = layOut(loadout), { shielded } = laidOut
    plan = laidOut.plan
    // bent to a shield on the floor, it stays there until that is on its way up
    if (!taking) giveUp()
    const isTaken = taking !== null
    keepsSling = shielded !== '' || (keepsSling && !loadout.second)
    clothe(plan, keepsSling)
    const gear: Gear[number][] = []
    /** How far what is on the chest stands off it, with a vest. */
    let bulk = vest ? offChest(THREE, null, null) : 0
    const hung: WornOn[] = [{ joint: 'pelvis', root: worn[0]!.root }, ...(vest ? [{ joint: 'thoracic', root: vest.root }] : [])]
    for (const slot of CARRIED) {
      const hand = slots[slot], of = loadout[slot], place = plan.places[slot]
      if (!of || !place) continue
      hand.weapon = of.weapon
      hand.emptied = of.empty ?? false
      hand.rounds = of.rounds
      const made = guns.create(requestOf(slot, of, place))
      if (!made) continue
      hand.gun = made
      made.tool.wornOn?.(avatar.root)
      hand.armed = of.inHand || !made.tool.putAway()
      for (const piece of [made.holster, made.pouch, made.bandolier ?? null, loadout.second || shielded ? null : made.kit]) if (piece) {
        if (piece === made.kit && slot !== 'main') continue
        const socket = sockets[piece.socket as CarrySlot]
        socket.add(piece.root)
        // what is worn round the body takes its shape (a belt of shells)
        ;(piece.root.userData.fit as ((body: THREE_NS.Object3D) => void) | undefined)?.(avatar.root)
        if (/^(waist|thigh|pouch|kit|chest)/.test(piece.socket)) hung.push({ joint: socket.parent!.name, root: piece.root })
        // the bands of the bandoliers lie flat on the chest: the upper arms go round their shells only
        for (const load of (piece.root.userData.loads as (readonly THREE_NS.Object3D[])[] | undefined) ?? []) gear.push(withoutCorners(gearBlock(THREE, socket, load), CORNERS_CUT.shells))
        if (piece === made.bandolier || !/^(chest|pouchChest|pouchSide)/.test(piece.socket)) continue
        if (vest) bulk = Math.max(bulk, offChest(THREE, socket, piece.root))
        // the hand is let to what it takes things from
        if (piece === made.pouch) gear.push(...gearStretches(THREE, socket, piece.root).map((block) => ({ ...block, upperOnly: true })))
        else gear.push(gearBlock(THREE, socket, piece.root))
      }
    }
    if (vest) {
      gear.push(withoutCorners(gearBlock(THREE, vest.root, vest.root), CORNERS_CUT.vest))
    }
    if (!slots.main.gun && !blade) return false
    offWorn.wear(hung)
    if (slots.third.armed && !slots.main.armed) main = slots.third
    // shells give under an arm only while the hands are at rest: one on its way keeps clear of what is worn and slung
    const isIdle = (): boolean => all.every((each) => !each.gun || each.gun.tool.action === null)
    for (const slot of CARRIED) {
      const hand = slots[slot]
      if (!hand.gun) continue
      const before = hand.armed ? held.get(hand) : null, { tool } = hand.gun
      const outward = easedOutward(offWorn.outward, () => tool.elapsed)
      hand.rig = createHeldRig(skeleton, mannequin, hand.gun.tool, { sockets, gear, outward: (side, posed, isHanging) => outward(side, posed, isHanging && isIdle()), isResting: () => isIdle() && !lying, isPlated: vest !== null, bulk, hold: before?.weapon === hand.weapon ? before.hold : null, supportHold: before?.weapon === hand.weapon && before.support ? before.supportHold : null, aside: slot === 'main' && hand.gun.tool.slung ? { [hand.side]: ASIDE } : {} })
      if (before?.weapon === hand.weapon && before.support) tool.takesOver?.(before.support)
    }
    guns.show(main.gun, false)
    guns.show(second.gun, true)
    const holding = all.filter((hand) => hand.gun)
    for (const hand of holding) hand.gun!.tool.alone = isBusyElsewhere(hand)
    // the arms are laid from what has let go to what is on its way: each blends from where the ones before it left them
    const layer = (hand: Hand): number => (isMoving(hand) ? 2 : isOut(hand) ? 1 : 0)
    if (shielded) {
      const made = madeShield(shielded)
      if (made) {
        if (wasHung && !isTaken) made.tool.hangs()
        shield = { made, rig: createHeldRig(skeleton, mannequin, made.tool) }
        for (const hand of holding) {
          hand.gun!.tool.outward = made.tool.contract.gunOut
          hand.gun!.tool.alone = true
        }
      }
    }
    dropSpare()
    avatar.setHeld({
      get tool() {
        return toolInHand()
      },
      apply(pose, posed, motion, share) {
        let lean = shield?.made.tool.lean ?? 0, turn = 0, aside = 0
        for (const { gun, side: at } of holding) {
          gun!.tool.leaning = bentOver(posed)
          const trunk = gun!.tool.trunk
          if (!trunk) continue
          if (Math.abs(trunk.lean) > Math.abs(lean)) lean = trunk.lean
          aside += trunk.aside ?? 0
          // the left shoulder ahead is the way the spine turns by its own sign
          turn += at === 'L' ? -trunk.turn : trunk.turn
        }
        leanInto(pose, posed, lean, turn, aside)
        lungeWith(pose, posed)
        giveWay(posed)
        const { pitch, cameraMode } = options.player()
        if (cameraMode === 'first') {
          const at = posed.position
          eye.position.set((at[eyeR]! + at[eyeL]!) / 2, (at[eyeR + 1]! + at[eyeL + 1]!) / 2, (at[eyeR + 2]! + at[eyeL + 2]!) / 2)
          avatar.steadiedEye(eye.position)
          if (off.length() < CAMERA_OFF) eye.position.add(off)
          // the body stands turned by minus the gun's blade (`MannequinAvatar`): the eye, given in its space, is turned back to look where the player does
          eye.quaternion.setFromAxisAngle(xAxis, pitch).premultiply(ahead).premultiply(bladed.setFromAxisAngle(yAxis, lying ? 0 : toolInHand()?.blade ?? 0))
          eye.updateMatrixWorld(true)
          // no eye goes down two pairs of sights
          view.aim = isOut(second) ? 0 : guns.aim()
        }
        for (const hand of holding) {
          hand.gun!.tool.setPitch(steadied(hand, turned && cameraMode === 'third' ? heading.pitch : pitch))
          hand.gun!.tool.setView(cameraMode === 'first' ? view : null)
        }
        for (let at = 0; at <= 2; at++) for (const hand of holding) if (layer(hand) === at) hand.rig!.apply(pose, posed, motion, share)
        if (blade) {
          const at = strikeShare()
          blade.rig.apply(pose, posed, at === null ? null : (blade.tool.motionOf(blade.motion) ?? null), at ?? 0)
        }
        if (shield) {
          shield.made.tool.beside(main.gun && !main.gun.tool.holstered ? main.gun.tool.placed ?? null : null)
          for (let i = 0; i < legJoints.length; i++) {
            const { knee, ankle, down } = legJoints[i]!
            legsAt[i]!.fromArray(posed.position, knee).lerp(ankleAt.fromArray(posed.position, ankle), down)
          }
          shield.made.tool.before(legsAt)
          shield.made.tool.slung(slingOf(posed))
          shield.rig.apply(pose, posed, motion, share)
          shieldArm.keep(other, pose)
        } else shieldArm.lay(pose, posed)
        grasp?.apply(pose, posed, motion, share)
      },
      slack(pose) {
        for (const hand of holding) hand.rig!.slack(pose)
        blade?.rig.slack(pose)
        shield?.rig.slack(pose)
      },
      get fullHand() {
        const isFull = (at: 'R' | 'L'): boolean => blade?.tool.side === at || (at === other && shield !== null && !shield.made.tool.hung) || holding.some((hand) => hand.side === at && isOut(hand))
        return isFull(side) ? (isFull(other) ? 'both' : side) : isFull(other) ? other : null
      },
      get steadyView() { return holding.some(({ gun }) => gun!.tool.action === 'whip') || shield?.made.tool.action === 'bash' },
      settled: () => {
        settleShield()
        for (const hand of holding) hand.gun?.tool.settled?.()
      },
    })
    return true
  }
  /** Its other hand is hurt (what both are at is done first), or has a gun of its own: one put away for this one's magazine change gives the hand back. */
  const isBusyElsewhere = (hand: Hand): boolean => (!helps(hand) && !(hand.gun?.tool.action && hand.gun.tool.takesBothHands(hand.gun.tool.action))) || (isOut(hand.off ? main : second) || (hand.off ? main : second).reaching) && !hand.gun?.tool.action?.startsWith('reload')
  /** A run alone swings the support hand: it comes back for what takes both, unless something else has it. */
  const comesBack = (hand: Hand, action: string): void => {
    if (hand.gun && !shield && !settings.oneHanded && hand.gun.tool.takesBothHands(action) && !isBusyElsewhere(hand) && !isPropped()) hand.gun.tool.alone = false
  }
  /** The blow with the butt going on, and where it lands: the point is held from the landing on. */
  let whipping: { readonly gun: GunnerGun; at: ((point: THREE_NS.Vector3) => void) | null } | null = null
  /** Who took a blow with the butt is still right there: the gun does not go back to the end of the arms, through that body, but to the high guard. */
  let crowding: { readonly at: (point: THREE_NS.Vector3) => void; readonly off: boolean } | null = null
  const crowdAt = new THREE.Vector3()
  /** A body stands where the arms and the gun would go through it. */
  let isCrowded = false
  const isInTheWay = (speed: number): boolean => {
    if (shield || lying || !options.nearest?.(crowdAt)) return false
    mannequin.root.worldToLocal(crowdAt)
    const p = skeleton.index.get(`shoulder${main.side}`)! * 3
    const { position } = avatar.drawn
    return Math.abs(Math.atan2(crowdAt.x, crowdAt.z)) < CROWDS_WITHIN && Math.hypot(crowdAt.x - position[p]!, crowdAt.z - position[p + 2]!) < CROWDED + speed * CROWDED_IN + (isCrowded ? UNCROWDED : 0)
  }
  const whipTo = new THREE.Vector3(), whipFrom = new THREE.Vector3(), whipWay = new THREE.Vector3()
  const aimWhip = (): void => {
    if (!whipping?.at) return
    whipping.at(whipTo)
    whipping.gun.tool.whipAt = mannequin.root.worldToLocal(whipTo)
  }
  /** The one whose gun the free hand has come to. */
  let helped: Hand | null = null
  /** Fired with one hand, the other comes for this and goes away again: does what a hand alone could not. */
  const withFreeHand = (hand: Hand, act: () => boolean): boolean => {
    const tool = hand.gun?.tool
    if (!tool || !settings.oneHanded || shield || !tool.alone || tool.action || isBusyElsewhere(hand) || isPropped()) return false
    tool.alone = false
    const isDone = act()
    if (isDone) helped = hand
    else tool.alone = true
    return isDone
  }
  const inHandFrom = (weapon: string, empty: boolean, rounds?: number): CarriedGun => ({ weapon, empty, rounds, inHand: true })
  /** Sends a hand's gun to its holster, or out of it. */
  const move = (hand: Hand, does: 'holster' | 'draw'): boolean => {
    const partner = hand.off ? main : second
    if (does === 'draw' && !keeps(hand)) return false
    if (does === 'draw' && isOut(partner) && !shield && partner.gun!.tool.single < LET_GO) {
      if (partner.gun!.tool.action) return false
      hand.reaching = true
      return true
    }
    if (isAtAnkle(hand) && !stoop?.isAt) {
      stoop ??= { hand, does, since: 0, isAt: false }
      return true
    }
    if (!hand.gun?.tool.act(does, undefined, stoop?.isAt ? AT_ANKLE : prone > 0.5 ? AT_FLANK : undefined)) return false
    hand.drawing = does === 'draw'
    if (does === 'draw') return true
    hand.armed = false
    options.onHand?.(hand.off, null)
    return true
  }
  /** The hand takes a gun up from where it lies. */
  const turning = new THREE.Quaternion()
  const scoop = { at: new THREE.Vector3(), turned: new THREE.Quaternion(), to: new THREE.Quaternion() }
  const along = new THREE.Vector3(), basis = new THREE.Matrix4(), upward = new THREE.Vector3(), aside = new THREE.Vector3()
  /** From how it lies to how a hand from above holds it: on its other flank under the palm, the muzzle away from the body. */
  /** The hand closes on the grip as it will hold it; the gun on the floor (`from`) comes up and round into it, and is then the one in the hand. */
  const scooped = (hand: Hand, from: THREE_NS.Object3D, since: number): void => {
    const share = Math.min(1, Math.max(0, (since - SCOOP.from) / (SCOOP.to - SCOOP.from)))
    const k = share * share * (3 - 2 * share)
    liesAt.position.copy(scoop.at).y += SCOOP.up * k
    hand.gun!.tool.model.visible = share === 1
    if (share === 1 || !from.parent) return
    lies.compose(liesAt.position, turning.slerpQuaternions(scoop.turned, scoop.to, k), from.scale)
    lies.premultiply(mannequin.root.matrixWorld).premultiply(toBody.copy(from.parent.matrixWorld).invert()).decompose(from.position, from.quaternion, slingPoint)
  }
  const takeUp = (hand: Hand, from: THREE_NS.Object3D): boolean => {
    from.updateWorldMatrix(true, false)
    lies.multiplyMatrices(toBody.copy(mannequin.root.matrixWorld).invert(), from.matrixWorld).decompose(liesAt.position, liesAt.quaternion, slingPoint)
    scoop.at.copy(liesAt.position)
    scoop.turned.copy(liesAt.quaternion)
    along.set(1, 0, 0).applyQuaternion(liesAt.quaternion)
    const inward = hand.side === 'R' ? 1 : -1
    const muzzle = inward * Math.max(SCOOP.inward, Math.min(SCOOP.aside, inward * Math.atan2(along.x, along.z)))
    // the gun's right (+z) up for the right hand, whose palm lies on it, and its left for the left one
    along.set(Math.sin(muzzle), 0, Math.cos(muzzle))
    aside.set(0, hand.side === 'R' ? -1 : 1, 0)
    scoop.to.setFromRotationMatrix(basis.makeBasis(along, upward.crossVectors(aside, along), aside))
    liesAt.quaternion.copy(scoop.to)
    if (!hand.gun!.tool.regain(liesAt, FROM_GROUND)) return false
    scooped(hand, from, 0)
    hand.drawing = true
    return true
  }
  /** It does not get to what it bent to: a shield is the floor's again. */
  const giveUp = (): void => {
    if (stoop?.shield && !stoop.isAt) stoop.shield.letGo?.()
    stoop = null
  }
  /** The hand that works no gun is on the floor, or crawls. */
  const isPropped = (): boolean => {
    const { kneeling } = avatar
    return kneeling !== null && kneeling !== 'lain' && isProneMove(kneeling) && !(kneeling === 'rise' && avatar.kneelLeft < BACK_TO_GUN)
  }
  /** What takes both hands on a gun of two (owner: never with one), and what a crawling body therefore does not do. */
  const isCarriedOnly = (): boolean => Boolean(main.gun?.bothHands) && isOut(main) && isPropped()
  const fitPace = (): number => (prone > 0.5 ? BELT_LYING : 1)
  // by what has its arm go round the flank: a trunk going over has the long way to the belt before it is down
  const beltPace = (gun: GunnerGun | null): number => (gun?.feed === 'tube' && gun.tool.lying > 0.5 ? TUBE_LYING : fitPace())
  /** 0 with the trunk upright, 1 on the elbows: by how far over it is drawn. */
  const tippedOver = (): number => {
    const at = avatar.drawn.position, neck = skeleton.index.get('neck')! * 3, pelvis = skeleton.index.get('pelvis')! * 3
    const up = at[neck + 1]! - at[pelvis + 1]!, over = Math.hypot(at[neck]! - at[pelvis]!, at[neck + 2]! - at[pelvis + 2]!)
    const share = Math.min(1, Math.max(0, (Math.atan2(over, up) - TIPPED_FROM) / (TIPPED_TO - TIPPED_FROM)))
    return share * share * (3 - 2 * share)
  }
  const goDown = (dt: number): void => {
    const { kneeling } = avatar
    // the hand that was to take it up no longer holds
    if (stoop && !stoop.shield && stoop.does === 'draw' && !keeps(stoop.hand)) giveUp()
    if (stoop) {
      const { hand, does } = stoop
      stoop.since += dt
      if (stoop.steps && stoop.since > stoop.steps) {
        // something in the way stopped the step: it stays standing
        if (stoop.spot ? Math.hypot(stoop.spot.x - avatar.root.position.x, stoop.spot.z - avatar.root.position.z) > BY_SHIELD.missed : shortOf(stoop.from!) > STOOPED.reach) giveUp()
        else Object.assign(stoop, { steps: 0, since: 0 })
      } else if (!stoop.isAt && (kneeling === (stoop.from ? 'stooped' : 'bowed') || (does === 'holster' && kneeling === 'bow'))) {
        Object.assign(stoop, { isAt: true, since: 0 })
        if (stoop.shield) {
          taking = stoop.shield
          options.onShieldTaken?.()
          // whoever dresses the body did not
          if (taking) {
            taking.letGo?.()
            taking = stoop = null
          }
        } else if (!(stoop.from ? takeUp(hand, stoop.from) : move(hand, does))) stoop = null
      } else if (stoop.isAt && stoop.shield) {
        if (stoop.since > SHIELD_RISES) stoop = null
      } else if (stoop.isAt && stoop.from && stoop.since < SCOOP.to * 1.5) scooped(hand, stoop.from, stoop.since)
      else if (stoop.isAt ? !hand.gun?.tool.action || (does === 'draw' && stoop.since > RISES_AT) : stoop.since > STOOP_WITHIN) giveUp()
    }
    const isArmed = shield !== null || all.some((hand) => isOut(hand) || isMoving(hand))
    const isProne = kneeling !== null && isProneMove(kneeling)
    const isDown = kneeling === 'lain' || kneeling === 'crawl'
    prone += ((isDown ? 1 : 0) - prone) * (1 - Math.exp(-PRONE_RATE * dt))
    // shouldered at a body tipping forward, a long gun goes through the head: it takes the lying hold as the trunk goes over, not once it is down
    const tipped = isProne ? tippedOver() : 0
    for (const { gun } of all) if (gun) {
      gun.tool.lying = gun.tool.slung ? Math.max(prone, tipped) : prone
      gun.tool.pace = beltPace(gun)
    }
    const canCrawl = isDown && lying && pure.ground.groundKeysReady(skeleton, PRONE_CLIPS.crawl)
    avatar.setProne(isProne ? { speed: canCrawl ? pure.PRONE_RULES.crawlSpeed : 0, eye: avatar.eye(eyesAt).y - avatar.root.position.y, depth: 1, crouched: true, pitch: PRONE_PITCH } : null)
    avatar.setKneel(aboutFace?.active ? null : lying ? kneels.belly : stoop?.steps ? null : stoop ? (stoop.from ? kneels.floor : kneels.ankle) : isArmed ? (low ? kneels.heel : kneels.knee) : null)
  }
  /** The step up to what it bends to, `short` metres away. */
  const stepTo = (short: number): void => {
    if (!stoop || !options.step || short <= STEP.least) return
    stoop.steps = Math.max(0.35, short / STEP.speed)
    options.step({ away: [toGun.x / short, 0, toGun.z / short], distance: short, seconds: stoop.steps })
  }
  const drawWanted = (): void => {
    if (!wanted || isOut(main) || main.gun?.tool.action) return
    main = wanted
    wanted = null
    guns.show(main.gun, false)
    move(main, 'draw')
  }
  return {
    avatar,
    get gun() {
      return main.gun
    },
    get offGun() {
      return second.gun
    },
    get weapon() {
      return main.weapon
    },
    get offWeapon() {
      return second.weapon
    },
    get reach() {
      return main.rig?.reach ?? null
    },
    get heading() {
      return turned ? heading : null
    },
    get low() {
      return low
    },
    set low(on) {
      low = on
    },
    get beltPace() {
      return beltPace(main.gun)
    },
    get fitPace() {
      return fitPace()
    },
    get lying() {
      return lying
    },
    set lying(on) {
      lying = on
    },
    get upright() {
      return shield ? 'shield' : isOut(second) && isOut(main) ? 'pair' : null
    },
    get rooted() {
      const { kneeling } = avatar
      const isDown = kneeling === 'lain' || kneeling === 'crawl'
      const action = main.gun?.bothHands ? main.gun.tool.action : null
      // (down with both hands at work on it: it does not crawl off with one until they are done)
      return (isDown && action !== null && NOT_CRAWLING.has(action)) || Boolean(aboutFace?.active) || (stoop !== null && !stoop.steps) || pulled !== null || grasp !== null || (lying && !isDown) || (!lying && kneeling !== null && isProneMove(kneeling))
    },
    get guard() {
      return guard
    },
    set guard(next) {
      guard = next
      aimsFor = 0
    },
    pressBack(now) {
      if (!aboutFace) return false
      const { yaw } = options.player()
      if (!aboutFace.press(now, canTurnAbout(), turned ? heading.yaw : yaw, yaw, shield !== null)) return false
      aimsFor = 0
      return true
    },
    get turningAbout() {
      return aboutFace?.active ?? false
    },
    toAim() {
      aimsFor = BACK_TO_GUARD
    },
    get guarded() {
      return Math.max(isOut(main) ? main.gun!.tool.guarded : 0, isOut(second) ? second.gun!.tool.guarded : 0)
    },
    get shield() {
      return shield?.made.tool ?? null
    },
    freeHand() {
      if (!shield || shield.made.tool.hung) return true
      idle = 0
      shield.made.tool.act('hang')
      return false
    },
    get shieldFront() {
      return shieldFront()
    },
    dropShield() {
      if (!shield || stoop || parting) return false
      if (!shield.made.tool.hung && shield.made.tool.action !== 'hang' && !shield.made.tool.act('hang')) return false
      waits = null
      parting = true
      return true
    },
    hangShield() {
      startsHung = startsUp = true
    },
    get refusesShield() {
      return Boolean(slots.main.gun?.bothHands) || Boolean(main.gun?.bothHands && isOut(main))
    },
    get carriesOnly() {
      return isCarriedOnly()
    },
    takeShield(body) {
      if (this.refusesShield) return 'two_hands'
      if (hands && !hands.works(other)) return 'busy'
      if (shield || stoop || lying || isMoving(main) || isOut(second) || isMoving(second)) return 'busy'
      const from = body.root as THREE_NS.Object3D
      const spot = spotBy(body, options.step ? BY_SHIELD.step : BY_SHIELD.missed)
      if (!spot) return spotBy(body) ? 'far' : 'side'
      stoop = { hand: main, does: 'draw', from, shield: body, spot, since: 0, isAt: false }
      // the hand's from here on: the feet go past a corner of it, as over a plate on the floor
      body.takeUp?.()
      toGun.set(spot.x - avatar.root.position.x, 0, spot.z - avatar.root.position.z)
      stepTo(spot.far)
      return 'goes'
    },
    bash: () => shield?.made.tool.act('bash') ?? false,
    whip(at, isOff = false) {
      const { gun } = isOff ? second : main
      if (!gun?.tool.whip || gun.tool.holstered || prone > 0 || lying || stoop || (hands && gun.works && !(gun.bothHands ? hands.both : hands.works(gun.tool.side)))) return false
      // (nobody has hold of it: what is left of the shake of a hurt arm goes on into the blow)
      if (!pulled) gun.tool.strain = null
      if (!gun.tool.act('whip')) return false
      whipping = { gun, at }
      // from the start: by the time the butt leaves the body the guard has taken over from the aim
      crowding = at && { at, off: isOff }
      aimWhip()
      return true
    },
    shoulder: (into, isOff = false) => mannequin.root.localToWorld(into.fromArray(avatar.drawn.position, skeleton.index.get(`shoulder${(isOff ? second : main).side}`)! * 3)),
    carry: dress,
    wield(weapon) {
      if (blade?.weapon === weapon) return true
      sheathe()
      const made = weapon ? (guns.wield?.({ THREE, weapon, side }) ?? null) : null
      if (made) blade = { weapon, tool: made.tool, rig: createHeldRig(skeleton, mannequin, made.tool), motion: '', dispose: made.dispose }
      return made !== null
    },
    get wielded() {
      return blade?.weapon ?? ''
    },
    swing(motion) {
      if (blade) blade.motion = motion
    },
    readyShield(id) {
      if (shield || spareShield?.id === id) return
      dropSpare()
      const made = options.shields?.create({ THREE, id, side: other, onBlow })
      spareShield = made ? { id, made } : null
      if (made) (made.body.root as THREE_NS.Object3D).visible = false
    },
    asksFor(loadout) {
      const { places } = layOut(loadout).plan
      return CARRIED.flatMap((slot) => {
        const of = loadout[slot], place = places[slot]
        return of && place ? [requestOf(slot, of, place)] : []
      })
    },
    get carried() {
      return CARRIED.flatMap((slot) => (slots[slot].gun ? [{ slot, weapon: slots[slot].weapon, holster: plan.places[slot]!.holster, inHand: slots[slot].armed, spares: slots[slot].gun!.tool.spares }] : []))
    },
    toggle(slot) {
      const hand = slots[slot]
      if (!hand.gun?.works || !(hand.gun.holster || hand.gun.tool.slung) || hand.stowed || hand.reaching || wanted || stoop) return false
      if (hand.gun.tool.lost || refusesLying(hand)) return false
      if (isOut(hand)) {
        hand.gun.tool.carryFor?.(null)
        return hand.armed && move(hand, 'holster')
      }
      // put away for the other's magazine change
      if (hand.armed || !keeps(hand) || (shield && hand.gun.bothHands)) return false
      if (hand.off || hand === main) return move(hand, 'draw')
      if (isOut(main)) {
        // a sling gun hangs before the chest for a sidearm, and goes to the back for another long gun
        main.gun!.tool.carryFor?.(hand.gun.tool.slung ? null : 'sidearm')
        if (!main.armed || main.stowed || !move(main, 'holster')) return false
      }
      wanted = hand
      drawWanted()
      return true
    },
    refusesLying: (slot) => (slots[slot].gun ? refusesLying(slots[slot]) : null),
    restock() {
      for (const { gun } of all) gun?.tool.restock()
    },
    get strain() {
      return pulled
    },
    set strain(to) {
      pulled = main.gun ? to : null
      if (main.gun) main.gun.tool.strain = to
    },
    get grip() {
      const count: 1 | 2 = main.gun && main.gun.tool.single < 0.5 ? 2 : 1
      return { hands: count, braced: avatar.kneeling !== null, strength: hands?.strength(main.side, count) ?? 1 }
    },
    get hands() {
      return hands
    },
    set hands(next) {
      hands = next
    },
    lose(atOnce = false, off = false) {
      const hand = off ? second : main
      if (!hand.gun || hand.gun.tool.lost) return
      if (stoop?.hand === hand) giveUp()
      if (!off) pulled = null
      hand.gun.tool.lose(atOnce)
      hand.armed = false
      hand.drawing = false
      hand.stowed = null
      if (!atOnce) options.onHand?.(off, null)
    },
    get grasp() {
      return grasp
    },
    set grasp(on) {
      grasp = on
    },
    get isFree() {
      return !shield && !stoop && !lying && avatar.kneeling === null && !isOut(second) && !isMoving(second) && (!main.gun || main.gun.tool.lost || (main.gun.tool.holstered && !isMoving(main)))
    },
    wrested(from, seconds) {
      if (!main.gun?.tool.lost || !keeps(main) || !main.gun.tool.regain(from, seconds)) return false
      main.drawing = true
      return true
    },
    pickUp(from) {
      if (!main.gun?.tool.lost || !keeps(main) || stoop || lying || isMoving(second)) return false
      const short = shortOf(from)
      if (short > (options.step ? STEP.most : STOOPED.reach)) return false
      stoop = { hand: main, does: 'draw', from, since: 0, isAt: false }
      stepTo(short)
      return true
    },
    get stock() {
      return stocks.get(main.weapon)
    },
    hold: (next, empty = false) => dress({ main: inHandFrom(next, empty) }),
    pair: (next, empty = false) => (main.weapon ? dress({ main: inHandFrom(main.weapon, main.emptied, main.rounds), ...(next ? { second: inHandFrom(next, empty) } : {}) }) : false),
    cutReload(off = false) {
      ;(off ? second : main).gun?.tool.cut?.()
    },
    act(action, seconds, off = false, rounds) {
      const hand = off ? second : main
      if (hand.gun?.bothHands && (!keeps(hand) || (isPropped() && NOT_CRAWLING.has(action)))) return false
      // the other gun is in its holster: its hand is free for this one's magazine
      if (hand.gun && !shield && !settings.oneHanded && helps(hand) && action.startsWith('reload')) hand.gun.tool.alone = false
      comesBack(hand, action)
      // what is in the chamber is the rule's to say: the last shot seen says nothing after a reload
      const thrown = (action === 'check' || action === 'rack' || action === 'hold_open') && !(options.chambered?.(off) ?? !hand.emptied) ? 'nothing' : undefined
      if (hand.gun?.tool.act(action, thrown, seconds, rounds) || withFreeHand(hand, () => hand.gun!.tool.act(action, thrown, seconds, rounds))) return true
      // it takes the hand that holds the shield: once that is on its sling
      if (!hand.gun || !shield || shield.made.tool.hung || hand.gun.tool.action || hand.gun.tool.holstered) return false
      waits = { action, seconds, rounds }
      idle = 0
      return shield.made.tool.act('hang') || shield.made.tool.action === 'hang'
    },
    loaded(step, off = false) {
      (off ? second : main).gun?.tool.loaded?.(step)
    },
    fired(rounds, last, off = false) {
      const hand = off ? second : main
      hand.shots += rounds
      aimsFor = BACK_TO_GUARD
      hand.emptied = last
      ;(off ? main : second).level.frames = KICK_FRAMES
    },
    pulling(share, off = false) {
      ;(off ? second : main).pulling = share
    },
    loadedRounds(rounds, off = false) {
      const hand = off ? second : main
      hand.rounds = rounds
      hand.gun?.tool.loadedRounds?.(rounds)
    },
    stow(on, seconds, off = false) {
      const hand = off ? second : main
      if (!hand.gun) return
      hand.stowed = { on, seconds }
    },
    fitted(parts, off = false, laid = false) {
      const hand = off ? second : main
      const before = hand.parts
      if (before === parts || !hand.gun) return
      hand.parts = parts
      const stock = parts.find(({ mount }) => mount === 'stock')?.id
      const forend = guns.forendOf?.(parts)
      const hasStock = stock !== undefined && stock !== stocks.get(hand.weapon), hasForend = forend?.id !== forends.get(hand.weapon)?.id
      if (hasStock || hasForend) {
        const isHeldAnew = hasForend || (hasStock && (guns.regrips?.(hand.weapon, stock, stocks.get(hand.weapon)) ?? false))
        if (hasStock) stocks.set(hand.weapon, stock)
        if (forend) forends.set(hand.weapon, forend)
        else forends.delete(hand.weapon)
        if (isHeldAnew) {
          const carried = Object.fromEntries(CARRIED.flatMap((slot) => (slots[slot].gun ? [[slot, { weapon: slots[slot].weapon, empty: slots[slot].emptied, inHand: slots[slot].armed }]] : [])))
          dress(carried as Loadout)
          hand.parts = parts
          return hand.gun.tool.fitted(parts)
        }
      }
      const turned = laid ? undefined : parts.find(({ id, on }) => before.some((part) => part.id === id && (part.on ?? false) !== (on ?? false)))
      if (turned) hand.gun.tool.accessory({ action: 'press', id: turned.id, mount: turned.mount })
      hand.gun.tool.fitted(parts)
    },
    accessory(work, off = false) {
      const hand = off ? second : main
      if (hand.gun?.bothHands && !keeps(hand)) return false
      comesBack(hand, work.action)
      return hand.gun !== null && (hand.gun.tool.accessory(work) || withFreeHand(hand, () => hand.gun!.tool.accessory(work)))
    },
    levers({ safe, burst }, off = false, laid = false) {
      const tool = (off ? second : main).gun?.tool
      if (!tool || tool.action || tool.holstered) return
      const asked = { safe, burst }
      if (!laid && tool.safe === safe && tool.burst === burst) return
      const moved = !laid && (tool.safe !== safe ? tool.act(safe ? 'safety_on' : 'safety_off') : tool.act(burst ? 'burst' : 'single_shots'))
      if (!moved) tool.lay(asked)
    },
    update(dt, reloading) {
      aboutFace?.step(dt)
      // read between frames, with the body and the camera both where the last one left them: inside the body's update its feet are not on the floor yet
      off.copy(camera.position).sub(avatar.viewEye(eyesAt)).applyQuaternion(bodyInverse.copy(avatar.root.quaternion).invert())
      const { yaw, pitch, cameraMode, position, speed } = options.player()
      const near = isOut(main) ? main.gun : isOut(second) ? second.gun : null
      const at = cameraMode === 'third' && near ? options.target?.() : null
      if (aboutFace?.active) {
        heading.yaw = aboutFace.faces(yaw)
        heading.pitch += (pitch - heading.pitch) * (1 - Math.exp(-TURN_RATE * dt))
      } else if (at) {
        // from where the gun is, not the body's axis: it is held off it, and lower than the eyes
        near!.tool.model.getWorldPosition(gunAt)
        if (near !== second.gun && isOut(second)) gunAt.lerp(second.gun!.tool.model.getWorldPosition(eyesAt), 0.5)
        const across = at[0] - gunAt.x, forth = at[2] - gunAt.z
        const far = Math.hypot(across, forth)
        const onto = Math.hypot(at[0] - position[0], at[2] - position[2]) > NEAREST_TARGET
        const wantYaw = onto ? Math.atan2(-across, -forth) : yaw
        const wantPitch = onto ? Math.atan2(at[1] - gunAt.y, far) : pitch
        const share = turned ? 1 - Math.exp(-TURN_RATE * dt) : 1
        const way = wantYaw - heading.yaw
        heading.yaw += Math.atan2(Math.sin(way), Math.cos(way)) * share
        heading.pitch += (wantPitch - heading.pitch) * share
      }
      if (stoop?.from && cameraMode === 'third') {
        // round to the thing on the floor, so that it lies under the shoulder
        if (!turned) heading.yaw = yaw
        stoop.from.getWorldPosition(gunAt).sub(avatar.root.position)
        const way = (stoop.spot?.way ?? Math.atan2(gunAt.x, gunAt.z) - sideways()) - Math.PI - heading.yaw
        if (!stoop.isAt) heading.yaw += Math.atan2(Math.sin(way), Math.cos(way)) * (1 - Math.exp(-STOOP_TURN * dt))
        heading.pitch = 0
        isAside = true
      } else if (isAside && !at) {
        // up again, back to where the view looks
        const way = yaw - heading.yaw, left = Math.atan2(Math.sin(way), Math.cos(way))
        heading.yaw += left * (1 - Math.exp(-STOOP_TURN * dt))
        isAside = cameraMode === 'third' && Math.abs(left) > 0.01
      } else isAside = false
      turned = Boolean(at) || isAside
      const isKicked = isOut(second) && isOut(main) && cameraMode === 'third' && all.some(({ level }) => level.frames > 0 || Math.abs(level.kept) > KICK_LEFT)
      aimWhip()
      goDown(dt)
      aimsFor = Math.max(0, aimsFor - dt)
      // who runs does not aim: the gun goes to a guard by itself, and the hand that only steadies it swings with the run
      const isRunning = speed > RUN_FROM && aimsFor <= 0 && guns.aim() <= AIMING && !avatar.kneeling && !lying
      if (crowding) {
        crowding.at(crowdAt)
        if (aimsFor > 0 || (!whipping && crowdAt.distanceTo(this.shoulder(whipFrom, crowding.off)) > CROWDED)) crowding = null
      }
      isCrowded = isInTheWay(speed)
      // (the low guard goes under a body's arms; from the aim or at a run the gun comes up before it, in both hands: the free one swung into its chest)
      const held = aboutFace?.guarding ? 'high' : aimsFor > 0 || guns.aim() > AIMING ? null : (guard ?? (crowding || isCrowded ? 'high' : isRunning ? 'low' : null))
      avatar.pitchFollow = isKicked ? KICK_FORGOTTEN : PITCH_FOLLOW
      for (const hand of all) {
        const { gun, stowed, level } = hand
        level.frames = Math.max(0, level.frames - 1)
        level.kept *= Math.exp(-KICK_FORGOTTEN * dt)
        if (!gun) continue
        // a gun told to go or to come back while its hand is still busy goes as soon as it is free
        if (stowed && gun.tool.action === null) {
          if (gun.tool.holstered === stowed.on) hand.stowed = null
          else if (!stowed.on && !keeps(hand)) staysPut(hand)
          else gun.tool.act(stowed.on ? 'holster' : 'draw', undefined, Math.max(QUICKEST_STOW, stowed.seconds))
        }
        const isSwinging = isRunning && !isCrowded && !(gun.tool.action && gun.tool.takesBothHands(gun.tool.action))
        if (!shield) gun.tool.alone = isBusyElsewhere(hand) || isPropped() || isSwinging || (Boolean(settings.oneHanded) && !hand.gun!.bothHands && hand !== helped)
        if (hand === helped && gun.tool.action === null) helped = null
        gun.tool.footed = avatar.kneeling === null
        gun.tool.lead = aboutFace?.lead ?? null
        hand.shake.step(dt, hands && gun.works && isOut(hand) && gun.tool.action === null ? hands.shake(hand.side) * (1 - gun.tool.guarded) : 0)
        gun.tool.strain = hand === main && pulled ? pulled : hand.shake.now
        gun.tool.update?.(dt, { fired: hand.shots, last: hand.emptied, reloading: reloading && !gun.works, guard: held, ...(hand.pulling === undefined ? {} : { pulling: hand.pulling }) })
        hand.shots = 0
        if (gun.tool.racked) hand.emptied = options.onRacked?.() ?? hand.emptied
        if (typeof gun.tool.held === 'boolean') hand.emptied = options.onHeld?.(gun.tool.held) ?? hand.emptied
        if (whipping?.gun === gun) {
          if (gun.tool.landed) {
            gun.tool.model.getWorldPosition(whipFrom)
            whipWay.set(0, 0, 1).applyQuaternion(avatar.root.quaternion)
            options.onWhip?.({ from: whipFrom, direction: whipWay, energy: gun.tool.whip!.energy })
            whipping.at = null
          }
          if (gun.tool.action !== 'whip') {
            gun.tool.whipAt = null
            whipping = null
          }
        }
        if (hand.reaching && (hand.off ? main : second).gun!.tool.single >= LET_GO) {
          hand.reaching = false
          move(hand, 'draw')
        } else if (hand.drawing && !gun.tool.action) {
          hand.drawing = false
          hand.armed = true
          options.onHand?.(hand.off, hand.weapon)
        }
      }
      drawWanted()
      shieldArm.step(dt)
      // an arm that gave way opens: the shield falls from it, not by the sling
      if (shield && hands && !hands.works(other)) {
        if (!shield.made.tool.hung) shieldArm.parts(other)
        letShieldGo()
      }
      if (shield && main.gun) {
        const { tool } = shield.made, gun = main.gun.tool
        tool.update?.(dt, { fired: 0, reloading: false })
        gun.alone = tool.keepsHand
        const isBusy = gun.action !== null || reloading || waits !== null
        idle = isBusy || !tool.hung ? 0 : idle + dt
        if (tool.hung && waits && !gun.action) {
          const { action, seconds, rounds } = waits
          waits = null
          gun.act(action, undefined, seconds, rounds)
        } else if (parting) {
          if (tool.hung) letShieldGo()
        } else if (idle > TAKES_UP_AFTER || (startsUp && tool.hung)) startsUp = !tool.act('take')
      }
    },
    dispose() {
      avatar.setHeld(null)
      guns.show(null, false)
      guns.show(null, true)
      sheathe()
      for (const hand of all) put(hand)
      dropShield()
      dropSpare()
      for (const piece of [...worn, ...clothes]) piece.dispose()
      avatar.dispose()
    },
  }
}
