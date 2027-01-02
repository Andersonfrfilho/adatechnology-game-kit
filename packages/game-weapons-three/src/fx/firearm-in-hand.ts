import { LAIN_LEVELLED, lainWork } from './lain-work'
import { SELECTOR_LEAN, createMagazineSelector } from './magazine-gun-selector'
import { NO_BUTTON, goesRoundTo, longGunFingers } from './long-gun-fingers'
import { longGunGrip, posePivot } from './long-gun-grip'
import { onFittedGrip, roundPost, underHandguard } from './support-on-gun'
import type { HeldUnder } from './support-on-gun'
import { createLongGunGuard } from './long-gun-guard'
import { createLongGunSling } from './long-gun-sling'
import type * as THREE_NS from 'three'
import type { HandTargets, HoldFrame, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { AttachmentDef, FittedAttachment, MountKind, PistolWhip } from '@adatechnology/game-weapons'
import { ONE_HAND_KICK, WEAPONS, automaticGunOf, handgunOf, handlingOf, hasHandleNotch, longGunOf, magazineGunOf, whipOf } from '@adatechnology/game-weapons'

import { PUMP_TRAVEL } from '../animation/context'
import { buildWeaponModelById } from '../models'
import type { WeaponFinish, WeaponModel } from '../models'
import type { StockStyle } from '../models/types'
import { fitAttachmentModels } from '../models/attachments/fit'
import type { AttachmentRig, FitAttachmentOptions } from '../models/attachments/fit'
import handgunRegrips from '../data/handgun-regrips.json'
import { drawnSolidsOf } from '../models/drawn-solids'
import { createModelRays } from '../models/model-rays'
import type { ModelRays } from '../models/model-rays'
import { modelKit } from '../models/kit'
import { sightLineOf } from '../models/sight-line'
import { PLACE_OF, PRESS, accessoryHoldsOf } from './sidearm-accessories'
import type { HandDigit } from './hand-digit'
import { BODY_HOLD, limitSupportSpan, placeOnBody } from './body-hold'
import { HAND_HOLD, createTargetsScratch, fistRound, handedHold, mirrorAnchor, receiverHold, holdOfModel, targetsInto } from './hand-hold'
import type { HandAnchor, Hold } from './hand-hold'
import { HANDLE_REACHING, HANDLE_WITHIN, UNDER_OPENS, UNDER_RECEIVER, UNDER_ROUND, createHandleTurn, createSupportHandover } from './forend-handle'
import type { MeleeHaft } from './melee-in-hand'
import { cockedOf, createSidearmFire } from './sidearm-fire'
import { CHECK_OPEN } from './sidearm-slide'
import { cartridgeDrawnOf, createCylinderChange } from './sidearm-cylinder'
import { hammerHoldsOf, thumbedAlone } from './sidearm-hammer'
import { LEVER_OF, createSidearmLevers, isLever, leverPointsOf } from './sidearm-levers'
import type { LeverName } from './sidearm-levers'
import { boundsIn } from './carry-gear'
import type { Fitted } from './carry-gear'
import type { LooseWorld } from './falling'
import { WHIP_AT_NOBODY, whipLanding } from './sidearm-whip'
import { createLongGunActions } from './long-gun-actions'
import { createMagazineGunActions, worksByMagazine } from './magazine-gun-actions'
import { createLongGunPress } from './long-gun-press'
import { LUNGE, LUNGE_HEIGHTS, LUNGE_REACH, createPlateEdge } from './long-gun-lunge'
import type { LungeFootwork } from './long-gun-lunge'
import { VIEW_BLOW } from './long-gun-view-blow'
import { LONG_GUN_TIMES, createLongGunHandling, fedHandled } from './long-gun-handling'
import type { LongGunGesture } from './long-gun-handling'
import { createLongGunStanding, CHECK_CLEARS, CHECK_TURNS, FED_GUN_CHECK, FED_GUN_LOADING, LONG_GUN_KICK, LONG_GUN_LOADING, LONG_GUN_OVER_VEST, LONG_GUN_STANCE } from './long-gun-stance'
import type { ShellCarrier } from './shell-carrier'
import { MAGAZINE_SWAPPED, ROUND_PLACES, createSidearmActions } from './sidearm-actions'
import type { Thrown } from './sidearm-slide'
import type { OnSidearmSound } from './sidearm-sound'
import type { AccessoryWork, FlankRoute, SidearmAction, SidearmActions, SidearmCarry, SupportHold } from './sidearm-actions'
import { VIEW_HOLD, heldOnBody, placeInView, viewKindOf } from './view-hold'

type Three = typeof THREE_NS

export type { HandDigit } from './hand-digit'

export type SupportGrip = 'wrap' | 'under'

export interface FirearmInHandOptions {
  readonly THREE: Three
  /** The weapon's id in the arsenal (`ak_12`, `glock_17`...): its model of the SDK (`buildWeaponModelById`). */
  readonly weapon: string
  /** The hand on the grip: 'L' is a left-handed body's (the mirror image of the right-handed hold, from the left shoulder). Default 'R'. */
  readonly side?: ToolHand
  /** How many hands hold it: 1 leaves the other arm to the body (a handgun fired one-handed, a pistol in each hand). Only a handgun is held in one. Default 2. */
  readonly hands?: 1 | 2
  /** Where the support hand goes on a handgun: round the working hand from its side (`wrap`, the default), or under the grip, palm up, the gun resting in it (`under`): easier on the arms, and the muzzle climbs more. */
  readonly supportGrip?: SupportGrip
  /** It is taken up empty: a pistol's slide stands open. */
  readonly empty?: boolean
  /** The rounds in a revolver as it is taken up; absent: full (none with `empty`). */
  readonly rounds?: number
  /** Where a handgun and its magazines are carried on the body: it can then be reloaded from there, holstered and drawn (`act`). */
  readonly carry?: SidearmCarry
  /** The loops of shells on the belt a long gun is loaded from (`buildShellCarrier`), on the body's `socket`. */
  readonly carrier?: { readonly socket: string; readonly homes: ShellCarrier['homes']; readonly shells: ShellCarrier['shells']; readonly order: ShellCarrier['order']; readonly bandolier: string }
  /** How long a magazine change takes, seconds (the weapon's `timings.reload`). */
  readonly reloadSeconds?: number
  /** The finish the model is drawn in, where it has more than one (`finishesOf`). */
  readonly finish?: WeaponFinish
  /** The stock it is taken up with, on a gun that comes with more than one: the hand holds each by its own grip. */
  readonly stock?: StockStyle
  /** The accessory it is taken up with in the place of its own forend: the support hand holds each by its own grip. */
  readonly forend?: FittedAttachment
  /** Fibre-optic sights instead of its own. */
  readonly sights?: 'fiber'
  /** Called at every sound the hands make with it (`SidearmSound`); the host plays it. */
  readonly sound?: OnSidearmSound
  /** The physics world the magazines, the cases and the rounds let go of fall in. Absent, or none lent: they are drawn falling to the ground under the body. */
  readonly loose?: LooseWorld['world']
  /** The accessories it takes (`defs`: those that fit it, for the hands to know how to hold them) and what drawing them needs, asked when the first goes on. */
  readonly accessories?: { readonly defs: readonly AttachmentDef[]; readonly drawing: () => FitAttachmentOptions | null }
}

/**
 * A firearm held on a body in third person, the way the player's gun is held on its body (`placeOnBody` through `heldOnBody`, the same placement the viewmodel gives a gun on the body):
 * a long gun with its stock in the shoulder pocket and its bore down the aim, a handgun before the chest in both hands (or out from the shoulder in one, `hands: 1`). The grips are the model's own (`holdOfModel`: the pistol grip,
 * the forend). It fits the mannequin's `HeldTool` of `game-characters-three` without importing it, as a tool placed on the body (`placed`): the gun stands where the placement puts it
 * and both arms reach for its grips by their own IK (`createHeldRig`), so the arm's limits move a hand on the grip, never the gun off the aim. It makes no object after it is made: `place` writes the stand-in's pose and the hands' targets in place, so a body may call it every frame.
 */
export interface FirearmInHand {
  readonly id: string
  readonly side: ToolHand
  readonly hands: 1 | 2
  /** The gun as drawn, in its model's frame (the barrel along +x): the body hangs it on the wrist of its working hand. */
  readonly model: THREE_NS.Group
  /** Its moving and named parts. */
  readonly parts: WeaponModel['parts']
  /** Where the working hand and the support hand close, in the model's frame. */
  readonly working: HandAnchor
  readonly workingNow: HandAnchor
  readonly support: HandAnchor | null
  /** Where the support hand had the gun in the last frame, in its frame; null where the hands do not leave one tool of a gun for another (`takesOver`). */
  readonly supportNow: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion } | null
  /** The support hand comes from where another tool of the same gun had it (`supportNow`) to its grip on this one. */
  takesOver(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
  /** The digits laid on a point of the gun: the index on the trigger, the thumbs along the frame (a handgun). */
  readonly solids?: readonly ToolSolid[]
  readonly roundsGrip: boolean
  /** The grip fitted under the handguard, which the support hand goes to (`HeldTool.supported`); null: it holds the gun's own. */
  readonly supported?: { readonly anchor: HandAnchor; readonly haft: HeldUnder['haft']; readonly solids: readonly ToolSolid[] } | null
  readonly digits?: { readonly working: readonly HandDigit[]; readonly support: readonly HandDigit[] }
  /** How far the index has pulled the trigger, 0..1. */
  readonly press: number
  /** How far the index is off the trigger, along the frame, 0..1 (the gun carried muzzle up). */
  readonly clear: number
  readonly hafts: { readonly working: MeleeHaft; readonly support: MeleeHaft | null }
  /** The body's sockets this gun is carried in, by name: whoever poses the body writes where each is, in the frames' space, before `place`. */
  readonly sockets: Readonly<Record<string, HandAnchor>>
  /** The support hand's other holds (a magazine, the slide), each over its own solids in the frame of what it holds. */
  readonly holds?: Readonly<Partial<Record<SupportHold, { readonly anchor: HandAnchor; readonly solids: readonly ToolSolid[]; readonly digits?: readonly HandDigit[]; readonly aside?: boolean; readonly flat?: boolean }>>>
  /** The support hand's fingers on their way between two holds; undefined while it simply holds the gun. */
  readonly fingers: SidearmActions['fingers'] | undefined
  /** How far each hand has let go of the gun and belongs to the body again, 0..1. */
  readonly released: { readonly working: number; readonly support: number; readonly folded?: boolean; /** How far the fingers of each hand have opened, where that is apart from the arm. */ readonly opened?: { readonly working: number; readonly support: number } }
  /** `HeldTool.sighted`: the first person's aim down a shouldered gun. */
  sighted(moved: readonly [number, number, number]): readonly [number, number, number] | null
  /** The working shoulder's rise toward the holster, 0..1. */
  readonly shrug: number
  /** `HeldTool.reaching`. */
  readonly reaching: number
  /** How far the trunk that aims it is kept square to the way the body faces, 0..1: a blow with the butt turns it. */
  readonly squared: number
  /** Held by its working hand alone, the other one busy elsewhere (a gun in each hand). */
  alone: boolean
  /** How much farther out from its shoulder it is held alone, metres (past the edge of a shield). */
  outward: number
  /** How far the body is down on its elbows with it, 0..1. */
  lying: number
  /** How far the trunk is already bent over its belly by what the legs do (a crouched walk), radians: a shouldered gun turns that lean its own way. */
  leaning: number
  /** How many times slower than its own a reload goes as the body is now: the hands keep the rule's time. */
  pace: number
  /** Seconds of the last `update`. */
  readonly elapsed: number
  /** The lever a digit of the working hand is on, how near it is and how far the lever has turned, 0..1. */
  readonly lever: { readonly name: LeverName | null; readonly reach: number; readonly turned: number }
  /** What the hand has gone round its grip to, alone on the gun (`HandDigit.regrips`), how far it is on the way and how far the thing has been worked, 0..1; null: nothing. */
  readonly regrip: { readonly name: string; readonly share: number; readonly along: number } | null
  /** Puts the safety and the selector at once where the rule has them. */
  lay(state: { readonly safe: boolean; readonly burst: boolean }): void
  readonly safe: boolean
  readonly burst: boolean
  /** What is on it, as the rule has it (`HostTool.attachments`): drawn at once, unless the hands are at it, and then when they are done. */
  fitted(parts: readonly FittedAttachment[]): void
  /** The hands put an accessory on (`fit`), take it off (`remove`) or turn it on or off (`press`, with `on` what it becomes), in `seconds`; false: they cannot now, and `fitted` alone shows it. */
  accessory(work: { readonly action: 'fit' | 'remove' | 'press'; readonly id: string; readonly mount: string; readonly on?: boolean; readonly seconds?: number }): boolean
  /** How far the other hand has left it, 0..1. */
  readonly single: number
  /** What the hands are doing with it, and whether it is in its holster. */
  readonly action: SidearmAction | null
  readonly holstered: boolean
  /** Puts it in its holster at once, with no hand to do it: a gun carried there from the start. */
  putAway(): boolean
  /** Someone else pulls it from where the hands have it: metres of the shoulders' frames' space, and a turn about the grip; both hands go along as far as the arms do. Null: nobody does. */
  strain: { readonly by: THREE_NS.Vector3; readonly turn: THREE_NS.Quaternion } | null
  /** The hands let it go: from now on it is not drawn, nor in its holster. `atOnce`: they had. */
  lose(atOnce?: boolean): void
  readonly lost: boolean
  /** It lies at `from` (the shoulders' frames' space, read every frame until the hand has it) and the hand takes it up from there, in `seconds`; false: it cannot now. */
  regain(from: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }, seconds: number): boolean
  /** The magazines (or loaders) left in its pouch, and the pouch filled again. */
  readonly spares: number
  restock(): void
  /** Its rounds go in all at once: it takes a speed loader and there is one left in the pouch. Without one they go in one at a time. */
  readonly loadsWhole: boolean
  /** Its hammer is back. */
  readonly cocked: boolean
  /** The rounds the weapon has in it, told by whoever keeps its ammunition: a revolver's cylinder shows them. */
  loadedRounds(rounds: number): void
  /** How far it is from the aim in a guard (`HandgunGuard`), 0..1. */
  readonly guarded: number
  /** It hangs from a sling of its own (`LONG_GUNS.carry`) with the sling on it: the body wears it. */
  readonly slung: boolean
  /** How much of its strap goes down between the arm of its side and the flank, 0..1: none with the gun on the back. */
  readonly strapAside: number
  /** Whether this gun has anything for that key of the hands (`rack`, `whip`, `holster`...): pressed without it, whoever plays is told. */
  offers(key: string): boolean
  /** How far to the left of the chest the high guard of a body that turns points, radians: the arms go ahead of the trunk, with the eyes. Null: it does not turn. */
  lead: number | null
  /** Why its own safety does not let it be done: it goes on only over a cocked hammer, or it is on and holds the slide and the hammer. */
  refuses(action: SidearmAction): 'hammer_down' | 'on_safe' | null
  /** Its blow with the butt (`whipOf`); null: no handgun. */
  readonly whip: PistolWhip | null
  /** Where the butt lands in the `whip` going on, the body's space, read every frame until it does; null: at nobody, ahead. */
  whipAt: THREE_NS.Vector3 | null
  /** The `update` the butt landed in. */
  readonly landed: boolean
  /** The `update` the action was worked by hand in (the rule throws out what was chambered, or chambers a round). */
  readonly racked: boolean
  /** In the last `update` the hands left the bolt behind in the notch of its handle (true) or let it go home from there (false); null: neither. */
  readonly held: boolean | null
  /** The legs' part in a blow of the whole body (`LungeFootwork`), null in any other; `footed`: they are free to step. */
  readonly footwork: LungeFootwork | null
  footed: boolean
  /** How far a blow of the whole body goes from the shoulder and the room it asks for, metres; null when it would be the arms' alone. */
  readonly lunges: { readonly reach: number; readonly step: number; readonly room: number } | null
  /** The trunk's part in it, radians: bent forward, turned with the working shoulder ahead, and bent to the body's left. */
  readonly trunk: { readonly lean: number; readonly turn: number; readonly aside?: number }
  /** Where the working eye goes for the cheek to lie on the comb (the frames' space) and how far the head goes there, 0..1; `loose`: how far it is off the comb and only looks along `way`; null: the head is left. */
  readonly cheek: { readonly point: readonly [number, number, number]; readonly way: readonly [number, number, number]; slides: number; share: number; readonly loose: number } | null
  /** The rule put a round in (`round`: the hands go for the next) or ended the reload (`done`). */
  loaded(step: 'round' | 'work' | 'done'): void
  /** It takes the other hand too: a gun held alone cannot be done it. */
  takesBothHands(action: SidearmAction): boolean
  /** Starts a magazine change, a holstering or a draw; false when it cannot be done now (busy, no magazine left, nothing to draw). */
  act(action: SidearmAction, thrown?: Thrown, seconds?: number, /** A revolver reloads this many one at a time; absent: all at once, from a speed loader. */ rounds?: number): boolean
  /** The rule stopped a reload round by round: the hands close the cylinder with what is in. */
  cut(): void
  /** Where the last `place` put the model, in the shoulders' frames' space: the gun stands there (on the body), and both hands reach for its grips. */
  readonly placed: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  /** Where its arm does not get to, the gun goes with the hand and is not left in the air (a handgun: nothing else holds it). */
  readonly goesWithHand: boolean
  /** The muzzle, a point of the model's frame (the front end of the barrel). */
  readonly muzzle: { readonly x: number; readonly y: number; readonly z: number }
  /** Where a round leaves now and the way it goes (world, unit): the mouth of the bore as drawn, at the end of whatever barrel or device is on it. Null: nothing is fired from it. */
  mouth(): { readonly position: Vec3; readonly direction: Vec3 } | null
  /** After the body settled its turn of the frame (`HandTargetSource.settled` of game-characters-three). */
  settled(): void
  /** The turn about the vertical the gun is placed with, radians (a long gun's bladed stance, 0 for a handgun): a body turns its yaw by minus this to put the bore on its aim. */
  readonly blade: number
  /**
   * Aimed from an eye (the first person: the body seen from its own eye): the gun is put on the line of `camera`'s eye down its sights (`placeInView`, the viewmodel's aim) and both hands
   * reach it there; `root` is the body's root, whose space `place` answers in. Null: the gun at the shoulder, aimed down the body's own line (the third person).
   */
  setView(view: FirearmView | null): void
  /** How far over the level the body aims, radians (up positive): the gun at the shoulder and the arms with it turn by it about the working eye. */
  setPitch(pitch: number): void
  /** The gun's own motion in the hands, a step of `dt` s: `fired` rounds kick it back and up into the shoulder (the arms follow), `reloading` takes the support hand to the magazine with the gun turned and lowered, `guard` carries a handgun out of the aim, the finger off the trigger (standing, walking, running): `high` muzzle up before the chest, `low` arms down, muzzle at the ground ahead. */
  update(dt: number, motion: { readonly fired: number; readonly reloading: boolean; readonly guard?: HandgunGuard | null; /** The round fired was the gun's last: a pistol's slide stays open. */ readonly last?: boolean; /** How far the rule's double-action pull has gone (`WeaponState.pulling`); absent: none on its way. */ readonly pulling?: number | undefined }): void
  /** A gun has no blow: always undefined. */
  motionOf(name: string): undefined
  /** Places the gun from the shoulders' frames (`body`: the working shoulder's pocket, -z the aim) and returns what the hands are asked for, in the same space. */
  place(body: HoldFrame, other: HoldFrame | null, motion: object | null, share: number): HandTargets
  /** After the arms are solved: what takes the support hand from where it was asked for to where its arm left it (the body's frame); what it holds goes with it. */
  follow(left: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): void
  dispose(): void
}

export type FirearmView = {
  readonly camera: THREE_NS.Camera
  readonly root: THREE_NS.Object3D
  /** How far down the sights the gun is: 0 low at the ready, 1 the sights on the eye's line. With it the hands work the gun in this view too (`act`), brought in before the chest as from outside; left out, the gun is held at `VIEW_AIM`. */
  readonly aim?: number
}

/** The share of the arm's stretched reach a support hand is held within (a straight arm locks the elbow), and the least span between the two hands, metres. */
const REACH_SHARE = 0.96
const SUPPORT_MIN_SPAN = 0.16
/** Taken up, a long gun stays where it is given for this share of the way, the hand closing on it. */
const RAISE_HELD = 0.3
/** A forend is one place: the hand leaves it only near the end of the arm (nearer and it slides while pumping, farther and a walking body's hand ends short). */
const FOREND_REACH = 0.985
/** The most of the legs' lean a shouldered gun turns its own way, radians: past it the body is going down, not leaning. */
const LEANS_MOST = 0.49
/** The support arm, as a share of its length, with a shell at the port: bent, for the hand to turn up under the receiver. */
const PORT_REACH = 0.9
/** The same for the handle of the bolt, a pull and not a push: the arm is nearly out, and drawn in farther than that the stock of a left-handed woman went 2 cm into her chest. */
const HANDLE_PULL_REACH = 0.95
/** Half the thickness of a pistol grip and of a handguard, metres, for the fists that close on them. */
const SUPPORT_HALF = 0.02
/**
 * The bladed stance of a long gun, radians: the shooter stands turned 20 to 45 degrees from the aim, the support shoulder ahead, so the support arm reaches the forend (a square
 * stance leaves a rifle's forend past a short arm). The gun is placed from the shoulders turned this much toward the support side; the body turns back by `blade` to aim.
 */
const BLADE_TURN = 0.4
/**
 * A handgun at the aim in both hands (the isosceles stance), in the working shoulder's frame: the grip before the middle of the chest, raised to bring the sights to the eye's line, the
 * arms reached out with the elbows a little bent. Held low and close (`BODY_HOLD.handgunGrip`, the ready of the viewmodel's body) the wrists ran out of range before the palms met the grip. `out`, the
 * arms' last reach at the aim itself, not at work, lying or looking at the feet: without it the working wrist of a broad-shouldered body was asked for 5 to 9 degrees more than it turns, the hand stood askew on the grip and its fingers
 * went up to 16 mm into it for as long as it aimed.
 */
const HANDGUN_AIM = { across: 0.19, up: 0.05, ahead: 0.53, out: 0.05 } as const
/** How far up or down the look goes with any of the arms' last reach left, radians. */
const HANDGUN_OUT_TO = 0.9
/** One of a pair, a handgun in each hand: each arm out ahead of its own shoulder and a little in, both guns level with one another under the eyes; `lower` how far under the line of the eye. */
const HANDGUN_PAIRED = { across: 0.05, lower: 0.05, ahead: 0.54 } as const
/** The share of its whole length an arm holds a handgun at the most: never locked straight. */
const ARM_STRAIGHT = 0.965
/** The same held out in both hands (`most`), and the last of it, a share of the arm too, that is given ever more slowly (`gives`): stopped dead at its end, the elbow of an arm coming off it folded 3 to 5 cm in one frame. */
const ARM_OUT = { most: 0.975, gives: 0.04 } as const
/** Lying on the elbows the gun is held this much nearer than standing, metres: the forearms rise from the floor to it. `view` and `sights` the same before the eyes, un-aimed and aimed; `across` and `up` un-aimed: nearer the middle, where the other hand reaches. */
const HANDGUN_PRONE = { back: 0.1, view: 0.2, sights: 0.2, across: 0.06, up: 0.02 } as const
/** Seconds for the other hand to leave a gun, or to come to it. */
const ALONE_SECONDS = 0.4
/** Seconds for the gun to go back from the middle of the view as work on it begins. */
const BUSY_SECONDS = 0.12
/** The same for a hand that has work on it: its magazine is waiting. */
const ALONE_AT_WORK_SECONDS = 0.22
/** A handgun at the aim in one hand: the arm reached out from its own shoulder, the gun drawn in toward the eye's line. */
const HANDGUN_AIM_ONE = { across: 0.1, up: 0.05, ahead: 0.56 } as const
/**
 * A handgun carried muzzle up (`raised`): the grip at the height of the shoulders with the elbows bent (lower, the wrists run out of their range), out of the eyes' way: `across` from the working shoulder toward the middle, the muzzle `pitch` radians over the aim and leaning `lean` out to the working side, how long the gun takes there and back, seconds. The
 * index leaves the trigger in the first half of the way up and comes back to it in the last half of the way down.
 */
const HANDGUN_UP = { across: 0.01, up: 0, ahead: 0.35, pitch: 0.95, lean: 0.35, yaw: 0, seconds: 0.35 } as const
/** The same with the support hand under the grip: farther out and turned in (`yaw`), or that hand comes to its end 8 to 18 degrees short and its thumb goes into the frame. */
const HANDGUN_UP_UNDER = { across: 0.09, up: 0.08, ahead: 0.45, pitch: 0.82, lean: 0.52, yaw: 0.42 } as const
/**
 * What the gun goes by half way between the high guard and the aim or the low one, off the straight way, metres (`across` nearer the middle, `back` nearer the chest): straight across, the hand `under` the grip of a broad body was
 * asked for 7 to 13 degrees more than it turns, and the working one of a strong one, hands wrapped (`round`), for 4. Found by a search over the broadest bodies. On the body only: before its own eye the gun is farther out all along, and the straight way does.
 */
const HANDGUN_UP_BY = { round: { across: -0.02, up: 0, back: 0 }, under: { across: 0.03, up: 0.06, back: 0.03 } } as const
/** The gun in the change of a magazine: brought in before the chest, its muzzle up and its well turned to the support hand. */
const HANDGUN_WORK = { across: 0.03, up: -0.02, ahead: 0.41, pitch: 0.74, lean: 0.14 } as const
/** How far to its place of work a handgun goes when the hand that has it works it alone, 0..1. */
const WORKED_ALONE = 0.25
/** Seen from the body's own eyes a magazine is changed higher, its well in sight, and so is what the thumb works, metres under `HANDGUN_WORK`; the slide is worked where the wrists reach it (9 cm lower, they fell up to 9 degrees short and the fingers went into the frame). */
const WORK_IN_VIEW = { slide: 0, magazine: -0.04 } as const
/**
 * With the support hand under the grip, the sine of the look down at which the gun starts to go from its place in the view to the body's own, further from the chest, and the one at which it
 * is there: low in the view and looking at the floor the gun is against the belly, and the arm under it ran out of room (65 mm off the grip).
 */
const VIEW_DOWN = { from: 0.2, full: 0.55 } as const
/** The way to the holster goes by the working side of the trunk, the muzzle already falling. */
const HANDGUN_BY = { across: -0.05, up: -0.3, ahead: 0.28, pitch: -0.05 } as const
const HANDGUN_BY_CHEST = { across: -0.02, up: -0.12, ahead: 0.3, pitch: -0.05 } as const
/** On its way to the ankle of the other leg: before the bowed trunk, not out by its side. */
const HANDGUN_BY_ANKLE = { across: 0.1, up: -0.3, ahead: 0.14, pitch: -0.05 } as const
/**
 * Lying on the belly the way to the holster goes round the outside of the shoulder, the elbow raised over the back all along: the seven angles of the arm at each place of it (`HoldFrame.handAt`),
 * degrees; the gun goes where that hand is. Found by a search over the arm's joints for the least they turn with the hand, the muzzle and the elbow clear of the floor and the ribs: with the gun
 * taken there by the shortest way the upper arm turned out to its end and had to turn all the way back in at the hip.
 */
const ARM_ROUND = { ahead: [112, -31, 36, 74, 28, -40, -23], lifted: [96, 69, -15, 61, 14, -41, -22], raised: [40, 83, -24, 51, 3, -50, -19], out: [-9, 74, -6, 52, -8, -57, -17], behind: [-42, 47, 30, 68, -15, -63, -12], there: [-60, 16, 68, 97, -16, -68, -6] } as const satisfies Record<(typeof ROUND_PLACES)[number] | 'ahead' | 'there', readonly number[]>
/**
 * The same for the other arm on its way between the belt (0) and the gun (1) for a magazine or an accessory, by how far along it is: a shorter way round the ribs with no holster to clear, the hand
 * a hand's breadth over the floor. Without it the elbow had to change from behind the ribs to ahead of the shoulder wherever the solver found that out, and the hand fell 30 cm behind.
 */
const BELT_WAY = [[0, [-56, 31, 34, 107, 29, -33, -25]], [0.32, [-58, 58, -54, 122, 20, -34, -24]], [0.58, [41, 78, -56, 114, 11, -36, -25]], [0.73, [121, 37, -23, 88, 2, -37, -24]], [1, [114, -30, 52, 70, -7, -38, -24]]] as const
/** How high over the floor the middle plane of a gun stays on the way to a holster lying, metres. */
const GUN_OVER = 0.04
/** What takes the other hand too: a gun held alone cannot be done it. */
const NEEDS_BOTH: ReadonlySet<SidearmAction> = new Set(['fit', 'remove', 'press', 'reload', 'reload_empty', 'rack', 'clear', 'check', 'hold_open', 'let_go'])
/** The hands a gun was taken out of open and go back to the body in this long, seconds. */
const OPENS_IN = 0.4
const STILL_TRUNK = { lean: 0, turn: 0 } as const
const NOT_RELEASED = { working: 0, support: 0 } as const
const eased = (share: number): number => {
  const k = Math.min(1, Math.max(0, share))
  return k * k * (3 - 2 * k)
}
export type HandgunGuard = 'high' | 'low'
/**
 * A gun carried low by one who runs hangs from an arm that gives: it goes up and down with the trunk by what is left of `gives` (0..1) of it, never more than `most` metres off, and follows a trunk that stays lower or
 * higher (crouched, up again) in `seconds`; `up` metres of it are kept bent in the elbow, or the arm runs out of length at the top of a stride. Bolted to the trunk it shook in the view by the whole bounce of the run. The shares are a design choice.
 */
const HANDGUN_RIDES = { gives: 0.6, up: 0.022, seconds: 0.35, most: 0.05 } as const
/**
 * The low guard, from the working shoulder as `HANDGUN_UP` (`yaw`, radians: the muzzle in toward the other side): both arms let down nearly straight (one alone stays bent by its side), the muzzle at the ground a few paces ahead. The gun points down with the
 * forearms: with bent elbows and the same muzzle the working wrist was asked for 25 to 36 degrees past its range, the hand stood askew on the grip and its fingers went 15 to 22 mm into it. On the body (`body`) and before its own
 * eye (`view`: higher and farther out, or it is under the view and the player takes the gun for gone), in both hands (the support one round the grip or `under` it) and in one; found by a search over all eight bodies, half a degree off at most.
 */
const HANDGUN_DOWN = {
  body: { two: { across: 0.14, up: -0.385, ahead: 0.42, pitch: -0.64, lean: 0.15, yaw: 0.15 }, under: { across: 0.13, up: -0.31, ahead: 0.51, pitch: -0.62, lean: 0.55, yaw: -0.15 }, one: { across: -0.05, up: -0.34, ahead: 0.28, pitch: -0.5, lean: 0.1, yaw: 0.15 } },
  view: { two: { across: 0.12, up: -0.18, ahead: 0.57, pitch: -0.5, lean: -0.15, yaw: 0.17 }, under: { across: 0.12, up: -0.16, ahead: 0.58, pitch: -0.5, lean: 0.35, yaw: 0 }, one: { across: -0.03, up: -0.17, ahead: 0.59, pitch: -0.5, lean: 0.1, yaw: 0.05 } },
} as const
/** Takes a grip (x, y up, z back, from the shoulder) by `share` of the way to `up` and `ahead` round the shoulder, as an arm swings: straight across, the hand came in to the chest half way and the elbow had to fold and open again. */
const swingTo = (grip: [number, number, number], up: number, ahead: number, share: number): void => {
  if (share <= 0) return
  const from = Math.atan2(grip[1], -grip[2]), reach = Math.hypot(grip[1], grip[2])
  const angle = from + (Math.atan2(up, ahead) - from) * share, out = reach + (Math.hypot(up, ahead) - reach) * share
  grip[1] = out * Math.sin(angle)
  grip[2] = -out * Math.cos(angle)
}
/** The high guard of a body that turns, seen from its own eye: `ahead` of the shoulder, and that much higher and nearer the middle, the muzzle lower and more upright for the wrist of an arm that far out, or the shoulder left behind takes it out of the view; `follows`, metres a radian: up with eyes that look up; `beside`: past the edge of a shield it goes out instead, or the plate hides it. */
const HANDGUN_UP_IN_VIEW = { across: 0.09, beside: 0.1, ahead: 0.41, up: 0.02, follows: 0.28, pitch: -0.35, lean: -0.5 } as const
const HANDGUN_UP_ONE = { across: -0.02, up: 0, ahead: 0.3, pitch: 1.05, lean: 0.35, yaw: 0 } as const
/** The same seen from the body's own eye, farther out: who runs leans into it, and the eye came to 11 cm from the gun, two fifths of it past the edge of the view. */
const HANDGUN_UP_ONE_IN_VIEW = { across: 0, up: 0, ahead: 0.4, pitch: 0.85, lean: 0.2, yaw: 0 } as const
/** One of those two, `seen` 0..1 from the first to the second. */
const upOne = (key: keyof typeof HANDGUN_UP_ONE, seen: number): number => HANDGUN_UP_ONE[key] + (HANDGUN_UP_ONE_IN_VIEW[key] - HANDGUN_UP_ONE[key]) * seen
/**
 * How the hands close on a handgun's grip. The hand is set by the trigger, not by the grip: the middle of its palm `under` metres below it and its fingers level with the barrel, whatever the grip's length and rake (`LEVEL_RAKE` is the rake `cant` brings level), so the index comes to the trigger on every pistol. Turned about the grip so the palm comes from behind it (`turn`, radians: the web on the backstrap, the forearm behind the gun), the grip's
 * middle `along` the hand from the palm's, its half depth (front to back), and for the support hand how far down the grip and how much lower its fingers point (`cant`). The support hand turns the other way (a negative `turn`): its heel closes
 * behind the grip against the working one's, the wrists 66 mm apart across the gun, and its thumb lies forward under the slide instead of behind it.
 */
const HANDGUN_GRIP = { working: { turn: -0.59, along: 0.046, half: 0.02, down: 0.028, under: 0.047, cant: 0.645, over: 0 }, support: { turn: -0.11, along: 0.051, half: 0.034, down: 0.044, under: 0.073, cant: 0.5, over: 0.011 }, halfDepth: 0.024 } as const
/**
 * The support hand under a handgun's grip (`SupportGrip`), from where it is round the side: `lower` down the grip, the palm rolled under the butt by `roll` radians about its own fingers, which stay closed
 * over the working hand's; `thumbUp` over the butt its thumb lies up the support side; how much more the muzzle climbs than with the hands wrapped.
 */
const UNDER_GRIP = { turn: -0.1, lower: 0.016, roll: 0.8, cant: 0.4, thumbUp: 0.048, thumbOver: 0.01, climb: 1.35 } as const
/** The rake of the grip the hands' `cant` was measured on, radians. */
const LEVEL_RAKE = -0.36
/** Where the digits lie on a handgun, metres from its trigger: the index's pad before the trigger and a little past it, both thumbs forward along the frame under the slide on the support side, the support one a thumb's breadth under the working one (asked for at one height, it went over it as often as under), the working one round the backstrap (over the slide, its stroke would strike them). */
const DIGIT = { triggerAhead: 0.01, triggerPast: 0.006, thumbUp: 0.004, supportThumbUp: -0.019, thumbOff: 0.028, thumbOver: 0.011, thumbAhead: -0.026, supportThumbAhead: 0.021, thumbAloneAhead: -0.028, thumbAloneUp: -0.012, clearAhead: 0.03, clearUp: 0.022, clearOff: 0.0085, byAhead: 0.012, byUp: 0.006, byOff: 0.022 } as const
/** Where across a finger's pad the flank it lies along is read, metres. */
const AT_THE_PAD = [0] as const
/** And down the last two bones of a thumb from its end, metres. */
const DOWN_THE_THUMB = [0, -0.01, -0.02, -0.03, -0.04] as const
const PAD_ROWS = [-0.006, -0.003, 0, 0.003, 0.006] as const
/** A part of the gun as a block in the model's frame: its middle, half sizes and axes. */
type Triple = readonly [number, number, number]
type ToolSolid = { readonly center: Triple; readonly half: Triple; readonly axes: readonly [Triple, Triple, Triple]; /** It gives way to a digit that presses it (the trigger). */ readonly gives?: boolean; /** The hand on the grip closes behind it (`HeldSolid.passed`): the magazine. */ readonly passed?: boolean }
/** The pull of a trigger: its turn about its pin (`pin` over its middle, inside the frame), the tip going back, how far back that takes the finger's pad, metres, how long it is held through a shot and how fast it is taken up and let go, seconds. */
const PULL = { turn: 0.3, pin: 0.013, travel: 0.005, hold: 0.06, up: 0.02, back: 0.12 } as const

/** Every drawn part of a gun as blocks in the frame of its root: what the fingers go round. */
export const solidsOf = (THREE: Three, root: THREE_NS.Object3D, trigger: THREE_NS.Object3D | null, magazine: THREE_NS.Object3D | null = null): ToolSolid[] => {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const out: ToolSolid[] = []
  const place = new THREE.Matrix4()
  let gives = false, passed = false
  const add = (matrix: THREE_NS.Matrix4, center: THREE_NS.Vector3, size: THREE_NS.Vector3): void => {
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3()
    matrix.extractBasis(x, y, z)
    const half: Triple = [(size.x * x.length()) / 2, (size.y * y.length()) / 2, (size.z * z.length()) / 2]
    out.push({ center: center.applyMatrix4(matrix).toArray() as unknown as Triple, half, axes: [x.normalize().toArray(), y.normalize().toArray(), z.normalize().toArray()] as unknown as [Triple, Triple, Triple], ...(gives ? { gives } : {}), ...(passed ? { passed } : {}) })
  }
  root.traverseVisible((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    gives = trigger !== null && (mesh === trigger || mesh.parent === trigger)
    passed = false
    if (magazine) mesh.traverseAncestors((above) => void (passed ||= above === magazine))
    place.multiplyMatrices(toRoot, mesh.matrixWorld)
    for (const { center, half, rotation } of drawnSolidsOf(THREE, mesh)) {
      const at = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...rotation)).setPosition(...center)
      add(at.premultiply(place), new THREE.Vector3(), new THREE.Vector3(...half).multiplyScalar(2))
    }
  })
  return out
}

/** The drawn parts under `part` as blocks in its own frame (a magazine out of its well). */
const solidsIn = (THREE: Three, root: THREE_NS.Object3D, part: THREE_NS.Object3D): ToolSolid[] => {
  root.updateMatrixWorld(true)
  const apart = part.clone()
  apart.position.set(0, 0, 0)
  apart.quaternion.identity()
  apart.visible = true
  return solidsOf(THREE, new THREE.Group().add(apart), null)
}

/** A round bar of a grip in the model's frame: the segment `a`-`b` and its radius, metres. */
type GripBar = { readonly a: readonly [number, number, number]; readonly b: readonly [number, number, number]; readonly radius: number }
type HandgunHand = { readonly turn: number; readonly along: number; readonly half: number; readonly down: number; readonly under: number; readonly cant: number; /** How far off the grip the palm lies: the thickness of the other hand's fingers between them, metres. */ readonly over: number }
/** The support hand of a gun fed by magazines is this far behind the middle of its handguard, metres: on the slant, its fingers reach ahead of its palm. */
const FED_HAND_BACK = 0.03
/** From the butt to the trigger of a gun in the shoulder, metres: the MP5A3's with its stock out, 0.337. */
const PULL_LENGTH = 0.33
/** A long gun's kick is still one for all. */
const AS_MEASURED = { kick: 1, slower: 1 } as const
/**
 * The kick of a round into the shoulder: metres back and radians up per round, how much of it is left after a second, and the most it adds up to (a burst rides up, then holds). A 5.45 mm
 * rifle's free recoil is about 3.5 J; the shoulder takes it as a push of 2 to 4 cm and a muzzle rise of 2 to 4 degrees that the shooter brings back within 0.15 to 0.2 s. A handgun's is this for a service 9 mm, and more or less with its own recoil (`handlingOf`).
 */
const KICK = { back: 0.025, up: 0.05, decay: 1e-6, most: 3 }
/**
 * How far down the sights the gun is brought in the first person (0 the hip, 1 the eye on the sights, `placeInView`): short of the eye, so the gun shows in the view under the line of the
 * eye, its bore on that line's direction (an optic at the eye fills the view with its tube; the room's viewmodel draws that through a lens of its own).
 */
const VIEW_AIM = 0.7
/** The stroke of a pump's forend, metres. */
const PUMP_STROKE = -PUMP_TRAVEL
/** A long gun struck out of a guard or into one goes this much farther ahead half way, metres. */
const GUARDED_BY = 0.08
/** The middle of a butt plate under the line of the bore, and the most the arms take it on toward what it strikes, metres. */
const BUTT_UNDER = -0.06
const BUTT_REACH = 0.3
/** From the skin of who is struck to the middle of the trunk, metres. */
const STRUCK_DEEP = 0.12
const VIEW_LIFT = { up: 0.08, ahead: 0.03 } as const
const LONG_KEYS: ReadonlySet<string> = new Set(['rack', 'check', 'inspect', 'whip', 'holster', 'guard'])
const LONG_GESTURES: ReadonlySet<string> = new Set(['inspect', 'check', 'rack', 'safety_on', 'safety_off', 'whip'])
const isLongGesture = (action: string): action is LongGunGesture => LONG_GESTURES.has(action)
/** Held out past the edge of a shield, the gun is this many times as far out before the eyes as on the body: so near them the edge hides more. */
const PAST_EDGE = 1.45
/** How much farther ahead a handgun is in the view than `VIEW_HOLD` has it, metres: where both arms of a small and of a middle body hold it with their wrists in range (nearer, they were asked for up to 18 degrees more than they turn, and the hands stood askew on the grip). */
const HANDGUN_VIEW_AHEAD = { rest: 0.08, sights: 0.065, /** Looking up the arms have less to spare: none of it is left with the view risen this much (sine of its pitch). */ gone: 0.6 } as const
/**
 * In both hands the gun is nearer the middle of the view than `VIEW_HOLD` has it by `across`, un-aimed (5 cm off it instead of 13, or it seems to point across the view), and as much farther ahead as the working wrist needs to come in so
 * far: `ahead` un-aimed, `sights` down the sights, metres. Found by a search over all eight bodies: 2 degrees past a wrist's range at the most, un-aimed.
 */
const HANDGUN_VIEW_BOTH = { across: 0.08, ahead: 0.08, sights: 0.04 } as const
/**
 * Looking down with the gun off the sights it is held farther out (`ahead`, and `reach` of what the arm is longer than a grown one), a little higher and nearer the middle, metres, all of it with the view
 * down by `full` (sine of its pitch): kept as it is held level, it came against the chest, the wrist 17 to 29 degrees past its range and the elbow jumping 4 cm between two postures.
 */
const HANDGUN_VIEW_LOW = { ahead: 0.145, reach: 0.958, up: 0.02, across: 0.065, full: 0.539 } as const
/** Before the eyes of a trunk that leans the gun is nearer the middle by `across` and nearer the eyes by `back`, metres: out where it is held upright, the shoulder of the support hand comes to its end short of it. The lean is how far ahead of the shoulder the eye is, metres on a grown arm, less what a nod alone takes it there (`nod`, for the sine of the view's way down). */
const HANDGUN_VIEW_LEANT = { across: 0.09, back: 0.03, nod: 0.085, from: 0.09, full: 0.135 } as const
/** The face is off the comb, and no more led by the gun, by this share of its way out of the shoulder (one over it). */
const COMB_LEFT = 8
/** And by a longer one the more the aim has gone up or down since, a radian: the trunk leans otherwise there, and the comb it comes back to is not quite the one it left. */
const COMB_MOVED = 1.5
/** How free the eye is of where the trunk has it in a guard, 0..1: held there, the neck had no turn left to face the way of the shot; let go altogether, the head swung over in the last frames. */
const EYE_FREE = 0.9
/** A magazine change: the gun turned about its length and lowered toward the chest, the support hand at the magazine well; how fast it eases in and out (per second). */
const RELOAD = { roll: 0.45, down: 0.12, pull: 0.12, pitch: -0.25, ease: 4 }

/** An anchor of the model moved onto `part`, its offset in the model root's frame (the anchors of moving parts are on those parts). */
const anchorOn = (THREE: Three, model: WeaponModel, anchor: HandAnchor | null | undefined, part: THREE_NS.Object3D): HandAnchor | null => {
  if (!anchor) return null
  const offset = model.root.worldToLocal(anchor.part.localToWorld(anchor.offset.clone()))
  return { part, offset: new THREE.Vector3().copy(offset), quaternion: anchor.quaternion.clone() }
}

/** Where the support hand of a gun fed by magazines takes it: round its own front grip, or under the middle of its handguard. */
const supportOf = (THREE: Three, model: WeaponModel, { slideLeft }: Hold, part: THREE_NS.Object3D): HeldUnder | null => {
  const on = { THREE, root: model.root, part }, { foreGrip, frames, mag, belt, boltHandle } = model.parts
  if (foreGrip) return roundPost(on, foreGrip)
  if (!slideLeft || !frames) return null
  return underHandguard(on, frames.handguardHold ?? (slideLeft.from.x + slideLeft.to.x) / 2 - FED_HAND_BACK, frames.barrelY, [mag, belt, boltHandle].filter((piece) => piece != null))
}

/** How far under the trigger the grip is measured, metres (under the guard, over the magazine's floor plate of the shortest). */
const GRIP_LEVELS = [0.025, 0.055] as const
/** Half the thickness of the palm the mannequin draws, metres. */
const PALM_HALF = 0.013

/**
 * A handgun's grip as two round bars along it, the front strap's and the backstrap's, measured on the model (in its root's frame) by rays at two heights under the trigger: what the palm
 * lies on and the fingers close over. Null where the rays find no grip.
 */
const gripBarsOf = (THREE: Three, cast: ModelRays, trigger: THREE_NS.Vector3): GripBar[] | null => {
  const met = (from: readonly [number, number, number], along: readonly [number, number, number]): THREE_NS.Vector3 | null => cast(new THREE.Vector3(...from), new THREE.Vector3(...along))?.point ?? null
  const FAR = 0.4
  const cuts = GRIP_LEVELS.map((down) => {
    const y = trigger.y - down
    const back = met([trigger.x - FAR, y, 0], [1, 0, 0])
    if (!back) return null
    // from inside the grip's middle outwards would miss its faces: from each side, a thumb's breadth before the backstrap
    const flank = met([back.x + 0.018, y, FAR], [0, 0, -1])
    const front = met([trigger.x - 0.012, y, 0], [-1, 0, 0])
    if (!flank || !front || front.x <= back.x) return null
    // panels wider than the grip is deep (a 1911's): the bars are as thick as it is deep
    return { y, back: back.x, front: front.x, radius: Math.min(flank.z, (front.x - back.x) / 2) }
  })
  const [high, low] = cuts
  if (!high || !low) return null
  const radius = Math.max(high.radius, low.radius)
  return [
    { a: [high.front - radius, high.y, 0], b: [low.front - radius, low.y, 0], radius },
    { a: [high.back + radius, high.y, 0], b: [low.back + radius, low.y, 0], radius },
  ]
}

/** The anchor of a hand that comes round a handgun's grip from behind (`HANDGUN_GRIP`), from the one that lies flat on its side; `outward` the side of the gun it is on (+1 the right). */
const roundGrip = (THREE: Three, flat: HandAnchor, outward: 1 | -1, hand: HandgunHand, bars: readonly GripBar[] | null, trigger: THREE_NS.Vector3 | null): { readonly anchor: HandAnchor; readonly depth: number } => {
  const up = new THREE.Vector3(0, 0, -outward).applyQuaternion(flat.quaternion)
  if (up.y < 0) up.negate()
  const side = new THREE.Vector3(0, 1, 0).applyQuaternion(flat.quaternion)
  const level = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), trigger ? LEVEL_RAKE - Math.atan2(-up.x, up.y) : 0)
  const quaternion = level.multiply(new THREE.Quaternion().setFromAxisAngle(up, outward * hand.turn)).multiply(flat.quaternion)
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), outward * hand.cant))
  const back = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion)
  const fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion)
  const halfWidth = Math.abs(flat.offset.z) - HAND_HOLD.palm
  const flatDepth = halfWidth * Math.cos(hand.turn) + HANDGUN_GRIP.halfDepth * Math.sin(hand.turn) + HAND_HOLD.palm + hand.over
  const middle = flat.offset.clone().addScaledVector(side, -Math.abs(flat.offset.z)).addScaledVector(up, -hand.down)
  // the palm lies on the grip as measured: out along the back of the hand as far as the bar that stands out most at the palm's height
  const onBar = new THREE.Vector3()
  const depthAt = (): number => bars
    ? Math.max(...bars.map(({ a, b, radius }) => new THREE.Line3(new THREE.Vector3(...a), new THREE.Vector3(...b)).closestPointToPoint(middle, false, onBar).sub(middle).dot(back) + radius)) + PALM_HALF + hand.over
    : flatDepth
  if (trigger) {
    // along the grip's own line until the palm is at its height under the trigger
    const height = middle.y + back.y * depthAt() - fingers.y * hand.along
    middle.addScaledVector(up, (trigger.y - hand.under - height) / up.y)
  }
  const depth = depthAt()
  return { anchor: { part: flat.part, offset: middle.addScaledVector(back, depth).addScaledVector(fingers, -hand.along), quaternion }, depth }
}

/** The middle of the underside of a handgun's grip (the magazine's floor plate), in the frame of its root. */
const buttOf = (THREE: Three, root: THREE_NS.Object3D): THREE_NS.Vector3 => {
  const BUTT_DEPTH = 0.004
  const toRoot = root.matrixWorld.clone().invert()
  const points: THREE_NS.Vector3[] = []
  root.traverseVisible((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    const at = mesh.geometry.getAttribute('position')
    for (let i = 0; i < at.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(toRoot))
  })
  const low = points.reduce((least, { y }) => Math.min(least, y), Infinity)
  const under = new THREE.Box3().setFromPoints(points.filter(({ y }) => y < low + BUTT_DEPTH))
  return new THREE.Vector3((under.min.x + under.max.x) / 2, low, 0)
}

/** The anchor of the support hand under the grip (`UNDER_GRIP`), from the round hold of its side. */
const underGrip = (THREE: Three, round: { readonly anchor: HandAnchor; readonly depth: number }): { readonly anchor: HandAnchor; readonly depth: number } => {
  const { anchor, depth } = round
  const fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(anchor.quaternion)
  const back = new THREE.Vector3(0, 1, 0).applyQuaternion(anchor.quaternion)
  const middle = anchor.offset.clone().addScaledVector(back, -depth)
  const down = new THREE.Vector3(0, -1, 0).cross(back).dot(fingers) > 0 ? -1 : 1
  const rolled = new THREE.Quaternion().setFromAxisAngle(fingers, down * UNDER_GRIP.roll)
  back.applyQuaternion(rolled)
  return { anchor: { part: anchor.part, offset: middle.addScaledVector(back, depth), quaternion: rolled.multiply(anchor.quaternion) }, depth }
}

/** Metres under the level of the shoulder from which a blow in the air goes all of the way a blow at somebody does. */
const SWINGS = 0.05

export function createFirearmInHand(options: FirearmInHandOptions): FirearmInHand {
  const { THREE, weapon } = options
  const side = options.side ?? 'R'
  const built = buildWeaponModelById(THREE, weapon, { worn: 'separate', ...(options.finish ? { finish: options.finish } : {}), ...(options.stock ? { stock: options.stock } : {}), ...(options.sights ? { sights: options.sights } : {}) })
  if (!built) throw new Error(`createFirearmInHand: the SDK has no model of "${weapon}"`)
  built.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(built.root)
  const rear = box.min.x
  const lengthMetres = box.max.x - box.min.x
  /** The hands have the gun: until then nothing on it shines. */
  let isHeld = false
  const rigged = (): AttachmentRig | null => {
    const drawing = options.accessories?.drawing()
    return drawing ? fitAttachmentModels(built, [], modelKit(THREE), { ...drawing, areBeamsOn: () => isHeld && gone === null && !(actions?.holstered ?? false) && (slingGun?.away ?? 0) === 0 && (drawing.areBeamsOn?.() ?? true) }) : null
  }
  // what is on it: drawn when the first piece goes on, the forend before the hands are laid
  let rig: AttachmentRig | null = options.forend ? rigged() : null
  if (options.forend) rig?.sync([options.forend])
  const base = holdOfModel(THREE, built, 1)
  const handle = base.leftHaft ?? null
  const model = new THREE.Group()
  model.name = `firearm-in-hand:${weapon}`
  model.add(built.root)

  // the placement runs on a stand-in of the model (`proxy`): the model itself hangs on the body's wrist
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  const proxy = new THREE.Group()
  hand.add(holder)
  holder.add(proxy)
  const handgun = built.parts.family === 'pistol' || built.parts.family === 'revolver'
  /** A long gun the hands operate (`LONG_GUNS`): shouldered in its own stance, its forend and rounds worked by `long-gun-actions.ts`. */
  const long = longGunOf(options.weapon) && built.parts.pump ? longGunOf(options.weapon) : null
  /** One fed by magazines, with its magazine and its handle drawn as parts (`magazine-gun-actions.ts`): shouldered the same way. */
  const fed = options.hands !== 1 && !handgun && !long && options.carry?.pouch && worksByMagazine(built) ? magazineGunOf(options.weapon) : null
  const shouldered = long !== null || fed !== null
  // a gun fed by magazines that ends right behind its trigger (no stock, or a folded one) is not drawn back to the shoulder: it is held out where a stocked one is, the hands a length of pull ahead of it
  const buttAt = fed && built.parts.trigger ? Math.min(rear, built.root.worldToLocal(built.parts.trigger.getWorldPosition(new THREE.Vector3())).x - PULL_LENGTH) : rear
  const sideRight = anchorOn(THREE, built, base.right, proxy)
  const flatRight = shouldered && sideRight ? longGunGrip(THREE, sideRight, built.parts.frames?.stockHold?.grip ?? 'pistol') : sideRight
  const flatLeft = anchorOn(THREE, built, base.left, proxy)
  const G = HANDGUN_GRIP
  // `supportDown` of the flat hold is taken back: the turned hand says its own
  if (handgun && flatRight && flatLeft) flatLeft.offset.set(flatRight.offset.x, flatRight.offset.y, flatLeft.offset.z)
  // the support hand at the back of the forend, the elbow bent under the gun: at its middle the arm ran out straight
  if (long && !handle && flatLeft && built.parts.pump) flatLeft.offset.x = built.root.worldToLocal(new THREE.Box3().setFromObject(built.parts.pump).min.clone()).x + LONG_GUN_STANCE.handOnForend
  // the forend lies across the palm on the slant, the fingers leading forward: straight across it, the wrist is 40 degrees short of the turn
  if (long && !handle && flatLeft) flatLeft.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), LONG_GUN_STANCE.handSlant))
  const trigger = handgun && built.parts.trigger ? built.root.worldToLocal(built.parts.trigger.getWorldPosition(new THREE.Vector3())) : null
  const cast = createModelRays(THREE, built.root)
  const bars = trigger ? gripBarsOf(THREE, cast, trigger) : null
  const roundRight = handgun && flatRight ? roundGrip(THREE, flatRight, 1, G.working, bars, trigger) : null
  const under = handgun && options.supportGrip === 'under' && options.hands !== 1
  const butt = under ? buttOf(THREE, built.root) : null
  const roundLeft = handgun && flatLeft ? (under ? underGrip(THREE, roundGrip(THREE, flatLeft, -1, { ...G.support, turn: UNDER_GRIP.turn, under: G.support.under + UNDER_GRIP.lower, cant: UNDER_GRIP.cant }, bars, trigger)) : roundGrip(THREE, flatLeft, -1, G.support, bars, trigger)) : null
  // a gun fed by a belt is held the same way, its hands not worked by `fed`
  const fedLeft = fed || (!handgun && !long && options.hands !== 1 && automaticGunOf(options.weapon)) ? supportOf(THREE, built, base, proxy) : null
  /** The support hand is closed round a grip that hangs: there is nothing to slide along. */
  const onPost = fed !== null && built.parts.foreGrip !== undefined
  /** The grip fitted under the handguard, the support hand on it: the hold with that one in the place of its own. */
  let front: { readonly id: string; readonly hangs: boolean; readonly hold: Hold; readonly taken: NonNullable<FirearmInHand['supported']> } | null = null
  const heldNow = (): 'under' | 'post' | 'fitted' => (front ? (front.hangs ? 'fitted' : 'under') : onPost ? 'post' : 'under')
  const onProxy: Hold = { ...base, right: roundRight?.anchor ?? flatRight, rightRest: null, left: roundLeft?.anchor ?? fedLeft?.anchor ?? flatLeft, leftMagazine: null, slideLeft: null, place: null }
  const hold = side === 'L' ? handedHold(onProxy, 'L') : onProxy
  const working = (side === 'L' ? hold.left : hold.right) as HandAnchor
  if (!working) throw new Error(`createFirearmInHand: the model of "${weapon}" has no grip`)
  const beneath = handle ? receiverHold(THREE, built, LONG_GUN_STANCE.handSlant, proxy) : null
  const atReceiver = beneath && (side === 'L' ? mirrorAnchor(beneath) : beneath)
  const support = handgun && options.hands === 1 ? null : (side === 'L' ? hold.right : hold.left) ?? null
  const gripFist = roundRight ? { along: G.working.along, depth: roundRight.depth } : fistRound(HAND_HOLD.gripHalfWidth)
  const gripHalf = roundRight ? G.working.half : HAND_HOLD.gripHalfWidth
  const supportHalf = roundLeft ? G.support.half : fedLeft?.haft.half ?? SUPPORT_HALF
  const supportFist = roundLeft ? { along: G.support.along, depth: roundLeft.depth } : fedLeft?.haft ?? fistRound(SUPPORT_HALF)
  const hafts = { working: { ...gripFist, half: gripHalf }, support: support ? handle ?? { ...supportFist, half: supportHalf } : null }
  /** A point of the model in the frame of the hand on `anchor`, from the middle of its palm. */
  const inHand = (anchor: HandAnchor, x: number, y: number, z: number): [number, number, number] => new THREE.Vector3(x, y, z).sub(anchor.offset).applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
  /** The way of the barrel in the frame of the hand on `anchor`. */
  const alongGun = (anchor: HandAnchor): [number, number, number] => new THREE.Vector3(1, 0, 0).applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
  /** The side the working hand is on: +1 the right. */
  const out: 1 | -1 = side === 'L' ? -1 : 1
  const levers = createSidearmLevers(built.parts, handgun ? handgunOf(options.weapon) : null)
  const leverPoints = handgun && support && handgunOf(options.weapon) ? leverPointsOf(THREE, built.root, levers, handgunOf(options.weapon)!, side) : []
  const leversOwn: NonNullable<HandDigit['levers']> = Object.fromEntries(leverPoints.filter(({ own }) => own).map(({ name, ready, worked }) => [name, { from: inHand(working, ready.x, ready.y, ready.z), to: inHand(working, worked.x, worked.y, worked.z) }]))
  const hammerHolds = support && trigger ? hammerHoldsOf(THREE, built.root, built.parts, side) : null
  /** What the digit on that side of the gun works while its hand has it alone: the levers there, and the hammer for the thumb. */
  const places: Readonly<Record<string, readonly number[] | undefined>> = (handgunRegrips as Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>>>)[options.weapon]?.[side] ?? {}
  const alonesOf = (digit: 'index' | 'thumb'): NonNullable<HandDigit['regrips']> => {
    type Part = NonNullable<NonNullable<HandDigit['regrips']>[string]>
    const partOf = (name: string, from: THREE_NS.Vector3, to: THREE_NS.Vector3, keeps = false): [string, Part] => {
      const place = places[name] as Part['place']
      return [name, { from: inHand(working, from.x, from.y, from.z), to: inHand(working, to.x, to.y, to.z), ...(keeps ? { keeps } : {}), ...(place ? { place } : {}) }]
    }
    const parts = leverPoints.filter(({ own, ready }) => !own && (ready.z * -out > 0) === (digit === 'thumb')).map(({ name, ready, worked }) => partOf(name, ready, worked))
    if (digit === 'thumb' && hammerHolds) parts.push(partOf('cock', hammerHolds.cock.thumb, hammerHolds.cocked.thumb), partOf('decock', hammerHolds.cocked.thumb, hammerHolds.cock.thumb, true))
    return Object.fromEntries(parts)
  }
  /** How far out the gun goes on one side (`+1` the right) at a point of it, as it is drawn within a finger's breadth of there, over the places `along` it. */
  const flankAt = (x: number, y: number, outward: 1 | -1, along: readonly number[]): number => {
    const inward = new THREE.Vector3(0, 0, -outward)
    return Math.max(0, ...along.flatMap((back) => PAD_ROWS.map((row) => {
      const met = cast(new THREE.Vector3(x + back, y + row, outward), inward)
      return met ? outward * met.point.z : 0
    })))
  }
  /** Beside the gun on the working hand's side, `ahead` and `up` from the trigger: a pad `off` its flank, in the frame of that hand. */
  const beside = (ahead: number, up: number, off: number): [number, number, number] => {
    const x = trigger!.x + ahead, y = trigger!.y + up
    return inHand(working, x, y, out * (flankAt(x, y, out, AT_THE_PAD) + off))
  }
  /** The support thumb up the side of the grip it holds from under, on it: a thin grip and a stout one put it elsewhere. */
  const underThumb = (hand: HandAnchor, at: THREE_NS.Vector3): [number, number, number] => {
    const x = at.x, y = at.y + UNDER_GRIP.thumbUp
    return inHand(hand, x, y, -out * (flankAt(x, y, out === 1 ? -1 : 1, AT_THE_PAD) + UNDER_GRIP.thumbOver))
  }
  /** The thumb on the far side of the gun from its hand, over what stands out of it there (a safety, a slide stop). */
  const thumbOver = (ahead: number, up: number): [number, number, number] => {
    const x = trigger!.x + ahead, y = trigger!.y + up
    return inHand(working, x, y, -out * Math.max(DIGIT.thumbOff, flankAt(x, y, out === 1 ? -1 : 1, DOWN_THE_THUMB) + DIGIT.thumbOver))
  }
  const digits = trigger ? {
    working: [
      { digit: 'index' as const, at: inHand(working, trigger.x + DIGIT.triggerAhead, trigger.y, out * -DIGIT.triggerPast), pressed: inHand(working, trigger.x + DIGIT.triggerAhead - PULL.travel, trigger.y, out * -DIGIT.triggerPast), clear: beside(DIGIT.clearAhead, DIGIT.clearUp, DIGIT.clearOff), clearBy: beside(DIGIT.byAhead, DIGIT.byUp, DIGIT.byOff), levers: leversOwn, regrips: alonesOf('index') },
      // alone, the thumb closes the fist on the far side of the grip, under the tang; with the support hand there it lies forward, out of that hand's way
      { digit: 'thumb' as const, at: support ? thumbOver(DIGIT.thumbAhead, DIGIT.thumbUp) : thumbOver(DIGIT.thumbAloneAhead, DIGIT.thumbAloneUp), along: alongGun(working), ...(support ? { alone: thumbOver(DIGIT.thumbAloneAhead, DIGIT.thumbAloneUp) } : {}), regrips: alonesOf('thumb') },
    ],
    support: support && butt ? [{ digit: 'thumb' as const, at: underThumb(support, butt) }] : support ? [{ digit: 'thumb' as const, at: inHand(support, trigger.x + DIGIT.supportThumbAhead, trigger.y + DIGIT.supportThumbUp, -out * DIGIT.thumbOff), along: alongGun(support) }] : [],
  } : null
  /** A long gun's index on its trigger and the fingers on its buttons; the rest of both hands closes over the drawn parts. */
  const longDigits = long || fed ? longGunFingers({ THREE, model: built, def: long, side, inHand: (x, y, z) => inHand(working, x, y, z), flankAt: (x, y) => flankAt(x, y, out, AT_THE_PAD), pad: { ...DIGIT, travel: PULL.travel } }) : null
  const selector = fed ? createMagazineSelector({ THREE, model: built, side, inHand: (x, y, z) => inHand(working, x, y, z), flankAt: (x, y, on) => flankAt(x, y, on, AT_THE_PAD), ...(options.sound ? { sound: options.sound } : {}) }) : null
  const laidDigits = digits ?? (longDigits && selector ? { ...longDigits, working: selector.digits(longDigits.working) } : longDigits)
  const goesRound = long !== null && goesRoundTo(built)
  const scratch = createTargetsScratch(THREE)
  let loads: Readonly<Record<'down' | 'ahead' | 'across' | 'yaw' | 'pitch' | 'tube', number>> = fed ? FED_GUN_LOADING : LONG_GUN_LOADING
  const looksOf = fed ? { post: fedHandled(side, 'post'), under: fedHandled(side, 'under', support ? Math.abs(support.offset.x - working.offset.x) : 0, built.parts.grip ? -built.parts.grip.rotation.z : undefined), fitted: fedHandled(side, 'fitted') } : null
  const gestures = long || looksOf ? createLongGunHandling(long ? { ...long, upright: (built.parts.frames?.stockHold?.grip ?? 'pistol') === 'pistol', side } : { ...looksOf!.under, get looks() {
    return looksOf![heldNow()].looks!
  } }, options.sound) : null
  const supportSide = side === 'L' ? 'R' : 'L'
  /**
   * The support hand out of its arm's reach (a forend ahead of a short arm): it slides back along the barrel toward the grip until the arm reaches it, no nearer the grip than
   * `SUPPORT_MIN_SPAN`, as a shooter's hand closes on the handguard where the arm gets to.
   */
  const slideIntoReach = (targets: HandTargets, other: HoldFrame | null, share = REACH_SHARE): void => {
    const held = targets[supportSide]
    const grip = targets[side]
    if (!held || !grip || !other) return
    const joint = other.joint ?? other.position
    const reach = (other.reach ?? BODY_HOLD.reach) * share
    const at = held.position
    const bx = at[0] - grip.position[0], by = at[1] - grip.position[1], bz = at[2] - grip.position[2]
    const span = Math.hypot(bx, by, bz)
    if (span < 1e-6) return
    const ux = bx / span, uy = by / span, uz = bz / span
    // p(s) = at - u s; |p(s) - joint| = reach: s² - 2 s (u·f) + |f|² - reach² = 0 with f = at - joint
    const fx = at[0] - joint[0], fy = at[1] - joint[1], fz = at[2] - joint[2]
    const c = fx * fx + fy * fy + fz * fz - reach * reach
    if (c <= 0) return
    const b = ux * fx + uy * fy + uz * fz
    const disc = b * b - c
    const slide = Math.min(Math.max(0, span - SUPPORT_MIN_SPAN), disc >= 0 ? b - Math.sqrt(disc) : b)
    if (slide <= 0) return
    at[0] -= ux * slide
    at[1] -= uy * slide
    at[2] -= uz * slide
  }
  const rootQuaternion = new THREE.Quaternion()
  const stance = support ? HANDGUN_AIM : HANDGUN_AIM_ONE
  const aimGrip: [number, number, number] = [-stance.across, stance.up, -stance.ahead]
  const placed = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const gripAt = new THREE.Vector3(), shoulderAt = new THREE.Vector3()
  const barrelWay = new THREE.Vector3()
  /** No farther from the shoulder than the arm goes: from the eye of a body that lies down or gets up, the gun would hang in the air ahead of the hand. It comes back along its own barrel, which leaves the sights on the line of the eye, and toward the shoulder only for what that does not give. */
  const intoReach = (body: HoldFrame, /** How far both hands hold it out, at no work, 0..1. */ out: number): void => {
    if (!body.joint || body.reach === undefined) return
    working.part.localToWorld(gripAt.copy(working.offset)).sub(shoulderAt.fromArray(body.joint))
    const asked = gripAt.length(), gives = body.reach * ARM_OUT.gives * out, from = body.reach * (ARM_STRAIGHT + (ARM_OUT.most - ARM_STRAIGHT) * out) - gives
    if (asked <= from) return
    const most = from + (gives > 0 ? gives * (1 - Math.exp((from - asked) / gives)) : 0)
    barrelWay.set(1, 0, 0).applyQuaternion(proxy.getWorldQuaternion(rootQuaternion))
    const along = gripAt.dot(barrelWay)
    const back = Math.max(0, along - Math.sqrt(Math.max(0, along * along - gripAt.lengthSq() + most * most)))
    gripAt.addScaledVector(barrelWay, -back)
    hand.position.addScaledVector(barrelWay, -back)
    const far = gripAt.length()
    if (far > most) hand.position.addScaledVector(gripAt, most / far - 1)
    hand.updateMatrixWorld(true)
  }
  const standing = createLongGunStanding()
  const { stood } = standing
  let blade = support && !handgun ? (side === 'L' ? -1 : 1) * (shouldered ? stood.blade : BLADE_TURN) : 0
  const bladeTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), blade)
  const bladed = new THREE.Quaternion()
  const frame: { position: HoldFrame['position']; quaternion: HoldFrame['quaternion']; reach?: number } = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  // the first person: the gun on the eye's line, down its sights
  const kind = viewKindOf(built.parts, false)
  let sightLine = sightLineOf(THREE, built, VIEW_HOLD[kind].eye)
  // where the hand's hold is in the space of the sight line, the gun level
  const gripInModel = new THREE.Vector3()
  const toTheEye = new THREE.Vector3()
  const levelInverse = new THREE.Quaternion()
  /** Lays the line of the sights on the eye of the working side (`aimGrip`, in the arm's proportion as `placeOnBody` takes it); a body that does not say where its eye is keeps the stance's own. */
  const toEye = (body: HoldFrame): void => {
    aimGrip[0] = -stance.across
    aimGrip[1] = stance.up
    if (!body.eye) return
    const scale = (body.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach
    // read again every time: the body that takes the gun seats the hold to its own palm
    gripInModel.copy(working.offset)
    levelInverse.set(bladed.x, bladed.y, bladed.z, bladed.w).invert()
    toTheEye.set(body.eye[0] - body.position[0], body.eye[1] - body.position[1], body.eye[2] - body.position[2]).applyQuaternion(levelInverse)
    // where the eye is along the gun, and how high the line of the sights has risen there
    const eyeAlong = gripInModel.x - stance.ahead * scale - toTheEye.z
    const lineAtEye = sightLine.front.y + sightLine.slope * (sightLine.front.x - eyeAlong)
    // the palm is beside the plane of the sights
    const across = toTheEye.x + gripInModel.z - sightLine.front.z
    aimGrip[0] = (side === 'L' ? -across : across) / scale
    aimGrip[1] = (toTheEye.y - (lineAtEye - gripInModel.y)) / scale
  }
  const restBox = box.clone()
  const noOffset = new THREE.Vector3()
  /** The gun in the view as far out as the hold on the body has it (`outward`, gone at the sights) and as far ahead as the arms hold it. */
  const viewOut = new THREE.Vector3()
  const rootInverse = new THREE.Matrix4()
  let view: FirearmView | null = null
  /** The look's rise, radians; `pitch`: what of it the gun and the trunk take. A blow of the whole body takes none: its poses are of a gun held level and how high it lands is the point's (`lungeLanding`); turned with an aim down, the muzzle over the shoulder went into the head of who strikes. */
  let aimed = 0, pitch = 0
  let lying = 0
  let leaning = 0
  const pitchTurn = new THREE.Quaternion()
  const bodyAt = new THREE.Vector3(), bodyHolder = new THREE.Vector3()
  const bodyTurn = new THREE.Quaternion()
  /** The gun on the body brought to the eye of the view by `share`. */
  const toView = (asked: number, body: HoldFrame): void => {
    if (view?.aim === undefined || asked <= 0) return
    const down = under ? Math.min(1, Math.max(0, (view.camera.matrixWorld.elements[9]! - VIEW_DOWN.from) / (VIEW_DOWN.full - VIEW_DOWN.from))) : 0
    const share = asked * (1 - down * down * (3 - 2 * down))
    bodyAt.copy(hand.position)
    bodyTurn.copy(hand.quaternion)
    bodyHolder.copy(holder.position)
    viewOut.x = (side === 'L' ? -1 : 1) * Math.max(0, outward - HANDGUN_PAIRED.across) * PAST_EDGE * (1 - view.aim)
    if (handgun) {
      const risen = Math.min(1, Math.max(0, -view.camera.matrixWorld.elements[9]! / HANDGUN_VIEW_AHEAD.gone))
      viewOut.z = -(HANDGUN_VIEW_AHEAD.rest + (HANDGUN_VIEW_AHEAD.sights - HANDGUN_VIEW_AHEAD.rest) * view.aim) * (1 - risen * risen * (3 - 2 * risen)) + (HANDGUN_PRONE.view + (HANDGUN_PRONE.sights - HANDGUN_PRONE.view) * view.aim) * lying
      const low = Math.min(1, Math.max(0, view.camera.matrixWorld.elements[9]! / HANDGUN_VIEW_LOW.full)) * (1 - view.aim)
      viewOut.z -= (HANDGUN_VIEW_LOW.ahead + HANDGUN_VIEW_LOW.reach * ((frame.reach ?? BODY_HOLD.reach) - BODY_HOLD.reach)) * low
      viewOut.y = HANDGUN_VIEW_LOW.up * low
      viewOut.x += (side === 'L' ? 1 : -1) * HANDGUN_VIEW_LOW.across * low
      const leans = body.eye && support ? ((body.eye[2] - body.position[2]) / ((body.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach) - HANDGUN_VIEW_LEANT.nod * view.camera.matrixWorld.elements[9]! - HANDGUN_VIEW_LEANT.from) / (HANDGUN_VIEW_LEANT.full - HANDGUN_VIEW_LEANT.from) : 0
      const leant = eased(Math.min(1, Math.max(0, leans))) * (1 - eased(single)) * (1 - view.aim) * (1 - low) * (1 - lying)
      viewOut.x += (side === 'L' ? 1 : -1) * HANDGUN_VIEW_LEANT.across * leant
      viewOut.z += HANDGUN_VIEW_LEANT.back * leant
      const resting = lying * (1 - view.aim) * (1 - low)
      viewOut.x += (side === 'L' ? 1 : -1) * HANDGUN_PRONE.across * resting
      viewOut.y += HANDGUN_PRONE.up * resting
      const both = support ? (1 - eased(busy)) * (1 - eased(single)) * (1 - leant) * (1 - low) * (1 - lying) : 0
      viewOut.x += (side === 'L' ? 1 : -1) * HANDGUN_VIEW_BOTH.across * both * (1 - view.aim)
      viewOut.z -= (HANDGUN_VIEW_BOTH.ahead + (HANDGUN_VIEW_BOTH.sights - HANDGUN_VIEW_BOTH.ahead) * view.aim) * both
    }
    placeInView({ THREE, hand, holder, camera: view.camera, right: working, box: restBox, kind, aim: view.aim, offset: viewOut, sightLine, ...(side === 'L' ? { mirror: true } : {}) })
    view.root.updateMatrixWorld(true)
    rootInverse.copy(view.root.matrixWorld).invert()
    hand.matrix.premultiply(rootInverse).decompose(hand.position, hand.quaternion, hand.scale)
    hand.position.lerpVectors(bodyAt, hand.position, share)
    hand.quaternion.slerpQuaternions(bodyTurn, turn.copy(hand.quaternion), share)
    holder.position.lerpVectors(bodyHolder, holder.position, share)
    hand.updateMatrixWorld(true)
  }
  // the kick (rounds' worth, decaying) and the magazine change (0..1, eased)
  let kick = 0
  const def = handgun || shouldered ? WEAPONS.find(({ id }) => id === options.weapon) : undefined
  const handling = def ? handlingOf(def) : AS_MEASURED
  const whip = def ? whipOf(def) : null
  const reloadSeconds = def?.action.kind === 'firearm' ? def.action.timings?.reload ?? 2.5 : 2.5
  const perRound = def?.action.kind === 'firearm' ? def.action.timings?.perRound : undefined
  // the trigger: how far it is pulled (0..1) and the seconds it is still held back
  let pull = 0
  let held = 0
  const triggerPart = handgun ? built.parts.trigger ?? null : null
  const triggerRest = { turn: triggerPart?.rotation.z ?? 0, x: triggerPart?.position.x ?? 0, y: triggerPart?.position.y ?? 0 }
  let reload = 0
  // carried muzzle up: the share of the way there (0..1)
  const refuses = (action: SidearmAction): 'hammer_down' | 'on_safe' | null => {
    if (action === 'safety_on') return contract?.safesOnlyCocked && !mechanism?.cocked ? 'hammer_down' : null
    if (!levers.safe) return null
    if (action === 'rack' || action === 'check') return contract?.locksSlide ? 'on_safe' : null
    return action === 'decock' && contract?.safesOnlyCocked ? 'on_safe' : null
  }
  let raised = 0
  let lowered = 0
  /** The height the trunk goes up and down about, metres, and the time not yet given to it. */
  let ridesAt: number | null = null
  let ridesFor = 0
  let alone = false
  let outward = 0
  let single = 0
  /** How far both hands, with no work on it, have taken it out to the arms' last reach (`HANDGUN_AIM.out`), 0..1: from none, so an arm that is to hold it alone takes up the posture of that. */
  let heldOut = 0
  /** How far the hands are at work on it, 0..1: the gun goes back from the middle of the view before they get there. */
  let busy = 0
  let elapsed = 0
  const releasedNow = { working: 0, support: 0 }
  let strain: FirearmInHand['strain'] = null
  /** A long gun taken up from where it lay: that frame (body space, moved by whoever gives it while it comes), and how far into the taking up. */
  const raise = { from: null as { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion } | null, time: 0, seconds: 0 }
  const raisedBy = (): number => eased(Math.min(1, Math.max(0, (raise.time / raise.seconds - RAISE_HELD) / (1 - RAISE_HELD))))
  /** How much of its stance the body keeps: none for a gun taken from it, all once it is back at the shoulder. */
  const kept = (): number => (gone !== null ? 1 - eased(gone) : raise.from ? raisedBy() : 1)
  /** The hand comes to it where it lies, then brings it up to the shoulder. */
  const raiseLong = (): void => {
    const lay = raise.from
    if (!lay) return
    const k = raisedBy()
    gunFrame.position.setFromMatrixPosition(proxy.matrixWorld)
    proxy.getWorldQuaternion(gunFrame.quaternion)
    gunBefore.copy(gunFrame.quaternion).invert()
    const from = gripNow.copy(gunFrame.position)
    gunFrame.position.lerpVectors(lay.position, from, k)
    gunFrame.quaternion.copy(handTurn.copy(lay.quaternion).slerp(gunFrame.quaternion, k))
    gunBefore.premultiply(gunFrame.quaternion)
    hand.position.sub(from).applyQuaternion(gunBefore).add(gunFrame.position)
    hand.quaternion.premultiply(gunBefore)
    hand.updateMatrixWorld(true)
  }
  /** How far the hands have let go of a gun that is lost, 0..1; null: it is not. */
  let gone: number | null = null
  const carried = !support ? HANDGUN_UP_ONE : under ? HANDGUN_UP_UNDER : HANDGUN_UP
  const gripNow = new THREE.Vector3()
  const gripTurned = new THREE.Vector3()
  const magazine = anchorOn(THREE, built, (side === 'L' ? handedHold(base, 'L') : base).leftMagazine, proxy)
  const reloadHold: Hold | null = magazine ? (side === 'L' ? { ...hold, right: magazine } : { ...hold, left: magazine }) : null
  const reloadScratch = createTargetsScratch(THREE)
  const turn = new THREE.Quaternion()
  const xAxis = new THREE.Vector3(1, 0, 0)
  const yAxis = new THREE.Vector3(0, 1, 0)
  const zAxis = new THREE.Vector3(0, 0, 1)
  /** The kick and the magazine change laid on the placed gun, in the hand's frame (-z the aim, x right, y up). */
  const moveInHand = (): void => {
    if (kick > 1e-4 && !longActions) {
      hand.translateZ(KICK.back * handling.kick * kick)
      hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, KICK.up * handling.kick * (under ? UNDER_GRIP.climb : 1) * (1 + (ONE_HAND_KICK - 1) * single) * kick))
    }
    if (reload > 1e-4) {
      const k = reload * reload * (3 - 2 * reload)
      hand.translateY(-RELOAD.down * k)
      hand.translateZ(RELOAD.pull * k)
      hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, RELOAD.pitch * k))
      hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, (side === 'L' ? -1 : 1) * RELOAD.roll * k))
    }
    hand.updateMatrixWorld(true)
  }
  // what the hands do with a handgun carried on the body
  const WORK = HANDGUN_WORK
  const pieceHolds = support && options.carry?.pouch ? accessoryHoldsOf(THREE, built, options.accessories?.defs ?? [], side) : []
  const cartridge = cartridgeDrawnOf(options.weapon)
  const loose = options.loose ? { loose: { world: options.loose, space: () => model.parent } } : {}
  const cylinder = support && options.carry?.pouch && cartridge ? createCylinderChange({ THREE, model: built, side, cartridge, ...(options.sound ? { sound: options.sound } : {}), ...loose }) : null
  const actions = handgun && options.carry ? createSidearmActions({ THREE, model: built, side, carry: options.carry, tilt: WORK, slower: handling.slower, whip, ...(cartridge ? { cartridge } : {}), ...(options.reloadSeconds ? { seconds: options.reloadSeconds } : {}), ...(options.sound ? { sound: options.sound } : {}), ...loose, hammer: hammerHolds, levers: leverPoints, accessories: pieceHolds, cylinder }) : null
  const magazineActions = fed && options.carry?.pouch ? createMagazineGunActions({ THREE, model: built, side, contract: fed, pouch: options.carry.pouch, seconds: options.reloadSeconds ?? reloadSeconds, ...(cartridge ? { cartridge } : {}), ...(options.sound ? { sound: options.sound } : {}), ...loose }) : null
  const tubeActions = long && cartridge && perRound ? createLongGunActions({ THREE, model: built, side, cartridge, perRound, ...(options.carrier ? { carrier: options.carrier } : {}), ...(options.sound ? { sound: options.sound } : {}), ...loose }) : null
  const longActions = tubeActions ?? magazineActions
  /** What the hands close on: the gun as it is made, before its sling is hung on it. */
  const firm = laidDigits ? solidsOf(THREE, built.root, built.parts.trigger ?? null, fed ? built.parts.mag ?? null : null) : null
  const slingGun = tubeActions && longGunOf(options.weapon)?.carry.sling ? createLongGunSling(THREE, built, side) : null
  const switching = tubeActions && support ? createLongGunPress(THREE, built, side, options.accessories?.defs ?? [], gestures!) : null
  /** A sidearm comes to the hand next: the long gun is left hanging where its contract says. */
  let forSidearm = false
  const sockets: Record<string, HandAnchor> = {}
  const socketFrames: Record<string, { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }> = {}
  for (const name of [options.carry?.holster?.socket, options.carry?.pouch?.socket, options.carry?.kit?.socket, options.carrier?.socket, options.carrier?.bandolier]) if (name) {
    const anchor: HandAnchor = { part: proxy, offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
    sockets[name] = anchor
    socketFrames[name] = { position: anchor.offset, quaternion: anchor.quaternion }
  }
  const contract = handgunOf(options.weapon)
  const mechanism = handgun ? createSidearmFire(built.parts, contract, options.empty, options.rounds) : null
  const magazineSolids = actions && built.parts.mag ? solidsIn(THREE, built.root, built.parts.mag) : []
  const gunSolids = actions ? solidsOf(THREE, built.root, null) : []
  const hammerPart = built.parts.hammer
  if (hammerPart) hammerPart.rotation.z += cockedOf(built.parts)
  const cockedSolids = actions && hammerHolds ? solidsOf(THREE, built.root, null) : []
  if (hammerPart) hammerPart.rotation.z -= cockedOf(built.parts)
  const crane = built.parts.crane
  if (crane) crane.rotation.x -= built.parts.craneOpen ?? 0
  const openSolids = cylinder ? solidsOf(THREE, built.root, null) : []
  const { ejector } = built.parts
  if (ejector) ejector.position.x -= built.parts.ejectorStroke ?? 0
  const pushedSolids = cylinder ? solidsOf(THREE, built.root, null) : []
  if (ejector) ejector.position.x += built.parts.ejectorStroke ?? 0
  if (crane) crane.rotation.x += built.parts.craneOpen ?? 0
  const loaderSolids = cylinder ? solidsIn(THREE, built.root, cylinder.loader.group) : []
  const roundSolids = cylinder ? solidsIn(THREE, built.root, cylinder.single) : []
  // as the hand on the slide finds the gun with the chamber opened: the frame that far ahead of it
  const { slide } = built.parts
  if (slide) slide.position.x -= CHECK_OPEN
  const checkedSolids = slide && actions ? solidsOf(THREE, built.root, null).map((solid) => ({ ...solid, center: [solid.center[0] + CHECK_OPEN, solid.center[1], solid.center[2]] as const })) : []
  if (slide) slide.position.x += CHECK_OPEN
  const fedSolids = magazineActions && built.parts.mag ? solidsIn(THREE, built.root, built.parts.mag) : []
  const handleSolids = magazineActions && built.parts.boltHandle ? solidsIn(THREE, built.root, built.parts.boltHandle) : []
  const holds = actions ? (Object.fromEntries(Object.entries(actions.holds).map(([name, { anchor, over, digit, aside, flat }]) => {
    const placed = { part: proxy, ...anchor }
    return [name, { anchor: placed, solids: over === 'magazine' ? magazineSolids : over === 'gun_open' ? openSolids : over === 'gun_pushed' ? pushedSolids : over === 'loader' ? loaderSolids : over === 'round' ? roundSolids : over === 'piece' ? pieceHolds.find(({ place }) => name === `piece_${place}`)!.solids : name === 'cocked' ? cockedSolids : name === 'check' ? checkedSolids : gunSolids, onTool: over !== 'magazine' && over !== 'piece' && over !== 'loader' && over !== 'round', ...(aside ? { aside } : {}), ...(flat ? { flat } : {}), ...(digit ? { digits: [{ digit: digit.digit, at: inHand(placed, digit.at.x, digit.at.y, digit.at.z) }] } : {}) }]
  })) as unknown as NonNullable<FirearmInHand['holds']>) : magazineActions ? (Object.fromEntries(Object.entries(magazineActions.holds).map(([name, anchor]) => [name, { anchor: { part: proxy, ...anchor }, solids: name === 'magazine' || name === 'spare' ? fedSolids : name === 'handle' ? handleSolids : [], onTool: false }])) as unknown as NonNullable<FirearmInHand['holds']>) : tubeActions ? ({ shell: { anchor: { part: proxy, ...tubeActions.holds.shell.anchor }, solids: tubeActions.holds.shell.solids, onTool: false }, ...(atReceiver ? { [UNDER_RECEIVER]: { anchor: atReceiver, solids: firm ?? [], onTool: true } } : {}) } as unknown as NonNullable<FirearmInHand['holds']>) : null
  /** Where the cheek puts the working eye: over the line of the sights, where the eye is along it (body space). */
  const cheekAt: [number, number, number] = [0, 0, 0]
  const cheekWay: [number, number, number] = [0, 0, 0]
  let cheek: FirearmInHand['cheek'] = null
  const lineFrom = new THREE.Vector3(), lineWay = new THREE.Vector3(), aimWay = new THREE.Vector3(), eyeFrom = new THREE.Vector3(), lineAt = new THREE.Vector3()
  /** The line of the sights as the gun lies now (body space). */
  const readLine = (): void => {
    proxy.localToWorld(lineFrom.set(0, sightLine.front.y, 0))
    lineWay.set(1, 0, 0).applyQuaternion(proxy.getWorldQuaternion(rootQuaternion))
  }
  /** 0..1: the hands have the body to hold up (going down to the belly, getting up, crawling): the head comes off the comb, and still looks where the gun points. */
  let propped = 0
  /** How much of a guard there is: a blow with the butt goes out of it and comes back into it, one taking over from the other. */
  const inGuard = (share: number): number => eased(share) * (gestures?.active === 'whip' ? gestures.resting : 1)
  /** Where the comb had the eye, from the working shoulder, and the way of the sights there, as the gun last lay in it: the body goes down and up with it. Never in it yet (`hasLain`), where it is now. */
  const combAt = new THREE.Vector3(), combWay = new THREE.Vector3(0, 0, -1), faceWay = new THREE.Vector3(), combNow = new THREE.Vector3(), combAxis = new THREE.Vector3(), combTurn = new THREE.Quaternion()
  let combPitch = 0, hasLain = false
  const layCheek = (body: HoldFrame): void => {
    cheek = null
    if (!longActions || !body.eye) return
    // in a guard, or on its way to the back, the gun leaves the cheek and the face goes on looking where the shot goes: left to the trunk, which stands side on, it looked 50 degrees past it, and got there in one frame
    const away = slingGun?.away ?? 0, slung = eased(away), off = Math.max(slung, inGuard(Math.min(1, raised + lowered))), leaves = eased(Math.min(1, Math.max(away, off, gestures?.active === 'whip' ? gestures.clear : 0) * COMB_LEFT / (1 + COMB_MOVED * Math.abs(pitch - combPitch))))
    if ((view ? off : slung) >= 1 && (gestures?.clear ?? 0) <= 0) return
    // seen from its own eyes the head comes down to the sights as they are aimed, and the kick moves the gun before the eye, not the eye with it
    if (!view) readLine()
    eyeFrom.fromArray(body.eye).sub(lineFrom)
    gazeAt.copy(lineFrom).addScaledVector(lineWay, eyeFrom.dot(lineWay))
    gazeAt.y += LONG_GUN_STANCE.eyeAbove * (1 - lying)
    gazeAt.addScaledVector(eyeFrom.crossVectors(yAxis, lineWay).normalize(), (side === 'L' ? -1 : 1) * LONG_GUN_STANCE.eyeAside * (1 - lying))
    // it goes from where the comb had it, not from where the gun is by now: pulled along by a gun on its way up, down or back, the face went to the floor and came up again
    if (leaves === 0 || !hasLain) {
      combAt.copy(gazeAt).sub(combAxis.fromArray(body.position))
      combWay.copy(lineWay)
      combPitch = pitch
      hasLain ||= leaves === 0
    }
    // the aim raised or lowered since takes the comb round the shoulder with it
    combTurn.setFromAxisAngle(combAxis.set(1, 0, 0).applyQuaternion(turn.set(...body.quaternion).premultiply(bladeTurn)), pitch - combPitch)
    combNow.copy(combAt).applyQuaternion(combTurn).add(combAxis.fromArray(body.position))
    gazeAt.lerp(combNow, leaves).lerp(eyeFrom.fromArray(body.eye), off).toArray(cheekAt)
    faceWay.copy(lineWay).lerp(combNow.copy(combWay).applyQuaternion(combTurn), leaves)
    // loading, the head comes off the comb and goes on looking where the shot goes: the hand finds the port by itself, and the gun is turned aside under the look
    const loads = eased(longActions.loading)
    aimWay.set(0, Math.sin(pitch), -Math.cos(pitch)).applyQuaternion(turn.set(...body.quaternion).premultiply(bladeTurn)).lerp(faceWay, (1 - loads) * (1 - off)).normalize().toArray(cheekWay)
    cheek = { point: cheekAt, way: cheekWay, slides: 1 - off, share: view ? (view.aim ?? 0) * (1 - 0.7 * loads) * (1 - off) : 1 - slung, loose: 1 - (1 - propped) * (1 - loads) * (1 - EYE_FREE * off) }
    lookAt(body, cheek)
  }
  const sightShift: [number, number, number] = [0, 0, 0]
  const buttBefore = new THREE.Vector3(), buttAfter = new THREE.Vector3()
  /** The kick and the loading of a long gun, about its butt, so that it stays in the shoulder. */
  const moveLong = (other: HoldFrame | null): void => {
    if (!longActions) return
    // lying, it is loaded in the shoulder, up on the elbows
    const kicked = longActions.kick, k = eased(longActions.loading) * (1 - lying)
    if (kicked < 1e-4 && k < 1e-4) return
    if (magazineActions?.active) loads = magazineActions.active === 'check' ? FED_GUN_CHECK[view ? 'view' : 'outside'][side] : FED_GUN_LOADING
    // turned as far as a chamber looked into asks, the stock goes clear of the chest first and turns out there
    const isTurnedFar = magazineActions !== null && !view && loads !== FED_GUN_LOADING, goes = isTurnedFar ? eased(k * CHECK_CLEARS) : k, turns = isTurnedFar ? eased((k - CHECK_TURNS) / (1 - CHECK_TURNS)) : k
    proxy.localToWorld(buttBefore.set(rear, 0, 0))
    const way = side === 'L' ? -1 : 1
    hand.quaternion.multiply(turn.setFromAxisAngle(yAxis, way * turns * loads.yaw))
    hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, LONG_GUN_KICK.rise * kicked + loads.pitch * turns))
    hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, way * turns * loads.tube))
    hand.updateMatrixWorld(true)
    proxy.localToWorld(buttAfter.set(rear, 0, 0))
    hand.position.add(buttBefore).sub(buttAfter)
    hand.translateZ(LONG_GUN_KICK.back * kicked - loads.ahead * goes)
    hand.translateY(-loads.down * goes)
    hand.translateX(-way * loads.across * goes)
    hand.updateMatrixWorld(true)
    if (!other?.joint || other.reach === undefined) return
    // no farther than the arm that loads it goes: a shorter body, bent over in its walk, draws the port in to its hand
    proxy.getWorldPosition(gunFrame.position)
    proxy.getWorldQuaternion(gunFrame.quaternion)
    const short = longActions.atPort(gunFrame).sub(shoulderAt.fromArray(other.joint))
    const far = short.length(), most = other.reach * (magazineActions?.active && magazineActions.active !== 'reload' && magazineActions.active !== 'reload_empty' ? HANDLE_PULL_REACH : PORT_REACH)
    if (far <= most) return
    hand.position.addScaledVector(short, (most / far - 1) * k)
    hand.updateMatrixWorld(true)
  }
  const plateWay = new THREE.Vector3(), plateLed = new THREE.Vector3(), plateEdge = createPlateEdge(THREE)
  const longTrunk = { lean: 0, turn: 0, aside: 0 }
  let footed = true, knelt = false
  const pivot = posePivot(THREE, working.part, buttAt, side)
  const moveLongGuard = createLongGunGuard({ THREE, hand, proxy, pivot, rear: buttAt, side })
  const gripOn = new THREE.Vector3(), gripOff = new THREE.Vector3(), buttNow = new THREE.Vector3(), toStruck = new THREE.Vector3()
  const landsInView = new THREE.Vector3(), gazeFrom = new THREE.Vector3(), gazeAt = new THREE.Vector3()
  const markOn = (mark: THREE_NS.Object3D | undefined): THREE_NS.Vector3 => (mark ? built.root.worldToLocal(mark.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3())
  const ejectMark = markOn(built.parts.eject), loadMark = markOn((fed && built.parts.selector) || built.parts.loadPort)
  /** The gun turned a little about the hand on the grip while its thumb is on the selector: held square, the wrist has no turn left to go round the grip with. */
  const leanForSelector = ({ quaternion: [x, y, z, w] }: HoldFrame): void => {
    const { across, up, ahead, yaw, pitch: rise, roll } = SELECTOR_LEAN[onPost ? 'post' : 'under'], share = (selector?.crosses ? selector.regrip?.share ?? 0 : 0) * (1 - lying), mirror = side === 'L' ? -1 : 1
    pivot.part.localToWorld(gripOn.copy(pivot.offset))
    hand.quaternion.multiply(turn.setFromAxisAngle(yAxis, mirror * yaw * share)).multiply(turn.setFromAxisAngle(xAxis, rise * share)).multiply(turn.setFromAxisAngle(zAxis, mirror * roll * share))
    hand.updateMatrixWorld(true)
    pivot.part.localToWorld(gripOff.copy(pivot.offset))
    hand.position.add(gripOn).sub(gripOff).add(toStruck.set(-mirror * across, up, -ahead).multiplyScalar(share).applyQuaternion(turn.set(x, y, z, w)))
    hand.updateMatrixWorld(true)
  }
  /** The gun off the shoulder for what is done with it (`LongGunPose`), about the hand on the grip; with a blow, the butt on to the point struck, as far as the arms go. */
  const moveGesture = (body: HoldFrame): void => {
    if (selector?.active) leanForSelector(body)
    if (!gestures?.active) return
    const { strike, footwork, pose } = gestures, seenBlow = view && gestures.active === 'whip' ? view : null
    // from its own eyes, with nobody there, it lands on the line they look along
    if (seenBlow) landsInView.set(0, 0, -VIEW_BLOW.ahead).applyMatrix4(seenBlow.camera.matrixWorld)
    const landsUp = whipAt || seenBlow ? (whipAt ?? landsInView).y - body.position[1] : WHIP_AT_NOBODY.up + WHIP_AT_NOBODY.look * Math.sin(aimed)
    // the next frame's pose is for where the point struck is now
    if (footwork) gestures.landsAt(landsUp, whipAt && { ahead: whipAt.x * Math.sin(blade) + whipAt.z * Math.cos(blade), aside: (side === 'L' ? 1 : -1) * (whipAt.x * Math.cos(blade) - whipAt.z * Math.sin(blade)), behind: knelt ? -(body.position[0] * Math.sin(blade) + body.position[2] * Math.cos(blade)) : 0 }, knelt, body.bulk, aimed > 0)
    else if (seenBlow) gestures.landsAt(landsUp, null, false)
    const mirror = side === 'L' ? -1 : 1
    // the ejection port is on the gun's right for either hand
    const over = LONG_GUN_OVER_VEST[side][gestures.active], bulk = over ? (body.bulk ?? 0) * gestures.there : 0
    const roll = (gestures.active === 'inspect' || gestures.active === 'check' || gestures.active === 'rack' ? pose.roll : mirror * pose.roll) + mirror * (over?.roll ?? 0) * bulk
    pivot.part.localToWorld(gripOn.copy(pivot.offset))
    // on the elbows the gun is worked where it is: there is no floor to turn it into
    const up = gestures.active === 'whip' ? 1 : 1 - lying
    hand.quaternion.multiply(turn.setFromAxisAngle(yAxis, mirror * pose.yaw * up))
    hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, (pose.pitch + (over?.pitch ?? 0) * bulk) * up))
    hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, roll * up))
    hand.updateMatrixWorld(true)
    pivot.part.localToWorld(gripOff.copy(pivot.offset))
    const [x, y, z, w] = body.quaternion
    // seen from its own eyes the work is brought up into the view; a blow has its own poses there
    const share = view && !seenBlow ? gestures.away : 0
    hand.position.add(gripOn).sub(gripOff).add(toStruck.set(-mirror * (pose.across + (over?.across ?? 0) * bulk), pose.up + VIEW_LIFT.up * share, -pose.ahead - VIEW_LIFT.ahead * share - (over?.ahead ?? 0) * bulk).multiplyScalar(up).applyQuaternion(turn.set(x, y, z, w)))
    hand.updateMatrixWorld(true)
    // with nobody there the whole body's own swing says where it goes; from the knee it has no step to swing with. Under the level of the shoulder that swing took the muzzle through the head of who
    // strikes: there it goes as to somebody at arm's length, as high as the look goes (all of the way from `SWINGS` under it, so an aim that moves does not make it leap)
    const toAir = footwork && !whipAt && !knelt ? Math.min(1, Math.max(0, (LUNGE_HEIGHTS.level - landsUp) / SWINGS)) : 1
    if (strike <= 0 || toAir <= 0) return
    proxy.localToWorld(buttNow.set(rear, BUTT_UNDER, 0))
    if (whipAt || seenBlow) toStruck.copy(whipAt ?? landsInView)
    else if (footwork && !knelt) toStruck.set(Math.sin(blade) * LUNGE_REACH.full, body.position[1] + landsUp, Math.cos(blade) * LUNGE_REACH.full)
    else toStruck.set(mirror * -WHIP_AT_NOBODY.across, WHIP_AT_NOBODY.up + WHIP_AT_NOBODY.look * Math.sin(aimed), -WHIP_AT_NOBODY.ahead).applyQuaternion(turn.set(x, y, z, w)).add(gripOn.fromArray(body.position))
    // a plate that comes in at a slant touches with its edge: that is what goes to the point
    if (footwork) toStruck.sub(plateEdge(proxy.getWorldQuaternion(rootQuaternion), plateWay.set(Math.sin(blade), 0, Math.cos(blade)), plateLed))
    toStruck.sub(buttNow).clampLength(0, BUTT_REACH)
    hand.position.addScaledVector(toStruck, strike * toAir)
    hand.updateMatrixWorld(true)
    // the butt goes as far as the grip hand's own arm does: a shorter body steps in
    intoReach(body, 0)
  }
  const turnIn = createHandleTurn()
  /** How far past the support arm the handle was when the gun was last placed, metres; under zero, within it. */
  let shortOfHandle = -1
  /** A handle is one place: off the shoulder, a gun held farther out than the support arm goes comes in to it. */
  const toHandle = (other: HoldFrame): void => {
    // as soon as the body is out of the shoulder's stance (`createLongGunStanding`), whose turn and shoulder brought the arm to it
    const away = Math.min(1, Math.max(gestures?.away ?? 0, eased(raised), eased(lowered)) / LONG_GUN_LOADING.stands)
    if (!handle || !support || !other.joint || other.reach === undefined) return
    proxy.localToWorld(gripNow.copy(support.offset)).sub(gripOn.fromArray(other.joint))
    const far = gripNow.length(), most = other.reach * HANDLE_WITHIN
    shortOfHandle = far - other.reach
    if (far <= most || away <= 0 || gestures?.active === 'whip') return
    hand.position.addScaledVector(gripNow, (most / far - 1) * away)
    hand.updateMatrixWorld(true)
  }
  /** The head off the comb and down the gun to what is being looked at in it, as the gun goes off the shoulder: the chamber, or the side turned up. */
  const lookAt = (body: HoldFrame, comb: { slides: number; share: number }): void => {
    if (selector?.regrip) comb.share *= 1 - selector.regrip.share
    // into the chamber, through the port, while the hand holds the bolt a little open
    if (magazineActions?.active === 'check' && body.eye && !view) {
      const away = eased(magazineActions.loading)
      gazeFrom.fromArray(body.eye)
      proxy.localToWorld(gazeAt.copy(ejectMark)).sub(gazeFrom).normalize()
      gazeFrom.toArray(cheekAt)
      eyeFrom.fromArray(cheekWay).lerp(gazeAt, away).normalize().toArray(cheekWay)
      comb.slides = 1 - away
      comb.share += (1 - comb.share) * away
      return
    }
    if (!gestures || gestures.clear <= 0 || !body.eye) return
    const away = gestures.clear
    if ((gestures.active === 'whip' && !gestures.footwork) || view) {
      comb.share *= 1 - away
      return
    }
    // the frames' space is the stand-in's: the model itself hangs on the wrist, in the world's
    const under = gestures.active === 'inspect' && gestures.time > LONG_GUN_TIMES.inspect.hold
    gazeFrom.fromArray(body.eye)
    // a blow of the whole body: on who is struck, or ahead along the aim
    if (gestures.footwork) {
      // the step takes the eyes so near the point that it is the body behind it they are on; from the knee they stay where they were
      if (whipAt) gazeAt.copy(whipAt).addScaledVector(plateWay.set(Math.sin(blade), 0, Math.cos(blade)), knelt ? 0 : STRUCK_DEEP)
      else gazeAt.set(0, Math.sin(pitch), -Math.cos(pitch)).applyQuaternion(turn.set(...body.quaternion)).applyAxisAngle(yAxis, blade).add(gazeFrom)
    } else proxy.localToWorld(gazeAt.copy(under ? loadMark : ejectMark))
    gazeAt.sub(gazeFrom).normalize()
    for (let axis = 0; axis < 3; axis++) {
      cheekAt[axis] = cheekAt[axis]! + (gazeFrom.getComponent(axis) - cheekAt[axis]!) * away
      cheekWay[axis] = cheekWay[axis]! + (gazeAt.getComponent(axis) - cheekWay[axis]!) * away
    }
    gazeAt.fromArray(cheekWay).normalize().toArray(cheekWay)
    comb.slides = 1 - away
    comb.share += (1 - comb.share) * away
  }
  const handover = createSupportHandover(THREE)
  const supportWas = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const handsAt = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const strokeWay = new THREE.Vector3()
  const inShoulder = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, guardAt = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  /** The support hand off the handle and under the receiver, by its share of the way: a blow with the butt turns the handle farther than its wrist goes. */
  const underAt = new THREE.Vector3(), underTurn = new THREE.Quaternion(), underFingers = { from: 'grip', to: 'free', share: 0 }
  const toReceiver = (held: { position: number[]; quaternion: number[] }, share: number): void => {
    proxy.localToWorld(underAt.copy(atReceiver!.offset)).addScaledVector(gripOn.set(0, 0, side === 'L' ? 1 : -1).applyQuaternion(rootQuaternion), UNDER_ROUND * Math.sin(Math.PI * share))
    gripOff.fromArray(held.position).lerp(underAt, share).toArray(held.position)
    underTurn.fromArray(held.quaternion).slerp(handTurn.copy(rootQuaternion).multiply(atReceiver!.quaternion), share).toArray(held.quaternion)
    // open on the way from one to the other, and at the blow, where the wrist ends short of the turn, for what is left of it
    const isLeaving = share < 0.5
    underFingers.from = isLeaving ? 'grip' : 'free'
    underFingers.to = isLeaving ? 'free' : UNDER_RECEIVER
    underFingers.share = isLeaving ? share * 2 : share * 2 - 1 - UNDER_OPENS * (share === 1 ? gestures?.strike ?? 0 : 0)
  }
  const forendMiddle = long && built.parts.pump ? built.root.worldToLocal(new THREE.Box3().setFromObject(built.parts.pump).getCenter(new THREE.Vector3())) : null
  /** The support hand rolled about the length of the forend, the fingers round it all the way: the muzzle that goes back over the shoulder turns it farther than the forearm does. */
  const rollRound = (held: { position: number[]; quaternion: number[] }, middle: THREE_NS.Vector3, angle: number): void => {
    proxy.localToWorld(underAt.copy(middle))
    underTurn.setFromAxisAngle(strokeWay, angle)
    gripOff.fromArray(held.position).sub(underAt).applyQuaternion(underTurn).add(underAt).toArray(held.position)
    underTurn.multiply(handTurn.fromArray(held.quaternion)).toArray(held.quaternion)
  }
  /** The support hand with the forend, or wherever the loading has it. */
  const workLong = (targets: HandTargets, other: HoldFrame | null): void => {
    const held = targets[supportSide]
    if (!longActions || !held) return
    strokeWay.set(1, 0, 0).applyQuaternion(proxy.getWorldQuaternion(rootQuaternion))
    const isHung = handle !== null || onPost || front !== null
    for (let axis = 0; axis < 3; axis++) held.position[axis] = held.position[axis]! - strokeWay.getComponent(axis) * (longActions.travel - (isHung ? 0 : stood.handOnForend - LONG_GUN_STANCE.handOnForend + (gestures?.footwork ? LUNGE.slides * gestures.away : 0)))
    if (forendMiddle && !isHung && gestures?.active === 'whip') rollRound(held, forendMiddle, (side === 'L' ? -1 : 1) * (gestures.footwork ? LUNGE : VIEW_BLOW).rolls * gestures.away)
    // a forend past a shorter body's arm: the hand holds it nearer the receiver; a grip that hangs is held where it is
    const struck = atReceiver && gestures?.active === 'whip' ? gestures.away : 0
    if (struck > 0) toReceiver(held, struck)
    if (!isHung || struck > 0) slideIntoReach(targets, other, FOREND_REACH)
    handsAt.position.fromArray(held.position)
    handsAt.quaternion.fromArray(held.quaternion)
    proxy.getWorldPosition(gunFrame.position)
    proxy.getWorldQuaternion(gunFrame.quaternion)
    handover.lay(gunFrame, handsAt)
    handsAt.position.toArray(held.position)
    handsAt.quaternion.toArray(held.quaternion)
    otherBody = other
    const goes = longActions.support(gunFrame, socketFrames, handsAt, other?.handAt ? aroundFlank : undefined) ?? switching?.support(gunFrame, handsAt)
    if (!goes) return
    goes.position.toArray(held.position)
    goes.quaternion.toArray(held.quaternion)
  }
  let wanted: readonly FittedAttachment[] = []
  /** The list waits for the hands: until the action is over, or the seconds into it that it changes at. */
  let waits: { readonly until: number; readonly on: SidearmAction } | null = null
  /** What was on it when its line of sight was last read. */
  let sighted = ''
  const drawn = (parts: readonly FittedAttachment[]): void => {
    if (!rig && parts.length > 0) rig = rigged()
    rig?.sync(parts)
  }
  /** The support hand of a gun fed by magazines goes to the grip fitted under its handguard, and back to the handguard with it off: the piece is known by what its data says it is, and held by its shape. */
  const takeFront = (parts: readonly FittedAttachment[]): void => {
    const id = fed ? parts.find((part) => options.accessories?.defs.find((def) => def.id === part.id)?.kind === 'grip')?.id : undefined
    const object = id === undefined ? undefined : rig?.piece(id)?.model.object
    if (id === undefined || !object) front = null
    else if (front?.id !== id) {
      const { anchor, haft, hangs } = onFittedGrip({ THREE, root: built.root, part: proxy }, object)
      const taken = handedHold({ ...onProxy, left: anchor }, side)
      front = { id, hangs, hold: taken, taken: { anchor: (side === 'L' ? taken.right : taken.left)!, haft, solids: solidsOf(THREE, built.root, built.parts.trigger ?? null) } }
    }
  }
  const show = (asked: readonly FittedAttachment[]): void => {
    // the gun's own sling is laid round the body by the hands: the one bolted on the model is not drawn
    const parts = slingGun ? asked.filter(({ mount }) => mount !== 'sling') : asked
    drawn(parts)
    slingGun?.fit(asked.some(({ mount }) => mount === 'sling'))
    const now = rig?.drawn.join() ?? ''
    if (now === sighted) return
    sighted = now
    takeFront(parts)
    options.carry?.holster?.suit?.(parts.flatMap(({ id, mount }): Fitted[] => {
      const object = rig?.piece(id)?.model.object
      return object && mount !== 'magazine' ? [{ mount, room: boundsIn(THREE, built.root, object) }] : []
    }))
    // the sights changed, or what stands before them; the strap laid round the body is no part of the gun
    // eslint-disable-next-line kit/no-bare-remove -- it is put back right below, once the sight line has been read
    slingGun?.root.removeFromParent()
    sightLine = sightLineOf(THREE, built, VIEW_HOLD[kind].eye)
    if (slingGun) built.root.add(slingGun.root)
    if (built.parts.mag) for (const spare of options.carry?.pouch?.magazines ?? []) {
      spare.clear()
      for (const piece of built.parts.mag.children) spare.add(piece.clone())
    }
  }
  const settle = (): void => {
    const busy = actions ?? switching
    if (!waits || (busy?.active === waits.on && busy.time < waits.until)) return
    waits = null
    show(wanted)
  }
  const newFrame = (): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const armNow = { angles: new Float64Array(ARM_ROUND.ahead.length), share: 0 }
  const flankArm = { angles: new Float64Array(ARM_ROUND.ahead.length), share: 0 }
  let isLed = false
  const roundHand = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
  const handFrame = newFrame(), wayFrame = newFrame(), handAt = new THREE.Vector3(), handTurn = new THREE.Quaternion()
  const gunFrame = newFrame(), chestFrame = newFrame(), gripFrame = newFrame(), followFrame = newFrame()
  const gunBefore = new THREE.Quaternion(), snout = new THREE.Vector3()
  /** Where the gun goes by the trunk on its way to the holster, from the working shoulder's frame. */
  const BY = ({ chest: HANDGUN_BY_CHEST, ankle: HANDGUN_BY_ANKLE } as const)[options.carry?.holster?.place as 'chest' | 'ankle'] ?? HANDGUN_BY
  const byChest = (body: HoldFrame): void => {
    const scale = (body.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach
    chestFrame.quaternion.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3])
    chestFrame.position.set((side === 'L' ? 1 : -1) * BY.across, BY.up, -BY.ahead).multiplyScalar(scale).applyQuaternion(chestFrame.quaternion)
    chestFrame.position.x += body.position[0]
    chestFrame.position.y += body.position[1]
    chestFrame.position.z += body.position[2]
    chestFrame.quaternion.multiply(turn.setFromAxisAngle(xAxis, BY.pitch)).multiply(holder.quaternion)
  }
  /** The arm on its way round the body: its angles, its hand and the gun in that hand, for this frame. */
  const goRound = (body: HoldFrame): void => {
    const round = actions?.around ?? null
    isLed = round !== null && body.handAt !== undefined
    if (!round || !isLed) return
    for (let k = 0; k < armNow.angles.length; k++) {
      let angle: number = ARM_ROUND.ahead[k]!
      for (const name of ROUND_PLACES) angle += (ARM_ROUND[name][k]! - angle) * round[name]
      armNow.angles[k] = angle + (ARM_ROUND.there[k]! - angle) * round.there
    }
    // over the holster the arm goes on from where it is: another body's, or a longer gun's, is not quite there
    armNow.share = round.lifted * (1 - round.there)
    body.handAt!(armNow.angles, roundHand.position, roundHand.quaternion)
    handFrame.position.fromArray(roundHand.position)
    handFrame.quaternion.fromArray(roundHand.quaternion)
    // the gun as that hand has it: the grip as it is held now
    working.part.localToWorld(handAt.copy(working.offset))
    working.part.getWorldQuaternion(handTurn).multiply(working.quaternion).invert()
    wayFrame.position.copy(gunFrame.position).sub(handAt).applyQuaternion(handTurn).applyQuaternion(handFrame.quaternion).add(handFrame.position)
    wayFrame.quaternion.copy(handFrame.quaternion).multiply(handTurn).multiply(gunFrame.quaternion)
    // a gun on its way beside the body is carried over the floor
    let low = 0
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) low = Math.min(low, snout.set(x, y, 0).applyQuaternion(wayFrame.quaternion).y)
    wayFrame.position.y += Math.max(0, GUN_OVER - wayFrame.position.y - low) * round.lifted
  }
  /** The other arm's body, for `aroundFlank`. */
  let otherBody: HoldFrame | null = null
  const flankHand = newFrame()
  const lainNow = { up: 0, across: 0, near: 0, lean: 0, tip: 0, yaw: 0 }
  const aroundFlank: FlankRoute = (along, belt) => {
    let next = 1
    while (next < BELT_WAY.length - 1 && along > BELT_WAY[next]![0]) next++
    const [start, way] = BELT_WAY[next - 1]!, [stop, to] = BELT_WAY[next]!, from = next === 1 && belt ? belt : way
    const share = (along - start) / (stop - start)
    for (let k = 0; k < flankArm.angles.length; k++) flankArm.angles[k] = from[k]! + (to[k]! - from[k]!) * share
    otherBody!.handAt!(flankArm.angles, roundHand.position, roundHand.quaternion)
    flankHand.position.fromArray(roundHand.position)
    flankHand.quaternion.fromArray(roundHand.quaternion)
    return flankHand
  }
  /** The bottom of the grip from where the hand has it, metres under it and behind it: what a blow with the butt lands. Read at the first one. */
  let whipHead: { readonly under: number; readonly behind: number } | null = null
  let whipAt: THREE_NS.Vector3 | null = null
  let lead: number | null = null
  /** How far the guard is the one of a turn, 0..1. */
  let leads = 0
  const leadTurn = new THREE.Quaternion()
  const whipPoint = new THREE.Vector3(), whipBack = new THREE.Quaternion(), whipFrom = { across: 0, up: 0, ahead: 0 }, whipButt = { under: 0, behind: 0 }
  /** Where the grip is for the butt to land on `whipAt`, or ahead with nobody there. */
  const landWhip = (body: HoldFrame): void => {
    if (!whipHead) {
      const lowest = butt ?? buttOf(THREE, built.root)
      whipHead = { under: working.offset.y - lowest.y, behind: working.offset.x - lowest.x }
    }
    const scale = (body.reach ?? BODY_HOLD.reach) / BODY_HOLD.reach
    if (whipAt) {
      whipPoint.copy(whipAt).sub(gripNow.fromArray(body.position)).applyQuaternion(whipBack.fromArray(body.quaternion).invert()).divideScalar(scale)
      whipFrom.across = side === 'L' ? whipPoint.x : -whipPoint.x
      whipFrom.up = whipPoint.y
      whipFrom.ahead = -whipPoint.z
    } else {
      whipFrom.across = WHIP_AT_NOBODY.across
      whipFrom.up = WHIP_AT_NOBODY.up + WHIP_AT_NOBODY.look * Math.sin(pitch)
      whipFrom.ahead = WHIP_AT_NOBODY.ahead
    }
    whipButt.under = whipHead.under / scale
    whipButt.behind = whipHead.behind / scale
    whipLanding(whipFrom, whipButt, actions!.landing, actions!.raised)
    actions!.isMet = whipAt !== null
  }
  /** The gun turned muzzle up about its grip, by the share of the way there. */
  const turnUp = (share: number, pitch: number, lean: number, yaw = 0): void => {
    if (share <= 0) return
    working.part.localToWorld(gripNow.copy(working.offset))
    if (yaw) hand.quaternion.multiply(turn.setFromAxisAngle(yAxis, (side === 'L' ? -1 : 1) * yaw * share))
    hand.quaternion.multiply(turn.setFromAxisAngle(zAxis, (side === 'L' ? 1 : -1) * lean * share))
    hand.quaternion.multiply(turn.setFromAxisAngle(xAxis, pitch * share))
    hand.updateMatrixWorld(true)
    // measured before the hand moves: `localToWorld` reads the hand's place
    working.part.localToWorld(gripTurned.copy(working.offset))
    hand.position.add(gripNow).sub(gripTurned)
    hand.updateMatrixWorld(true)
  }
  /** The support hand on its way to the magazine, by the change's share: its target moved toward the magazine's (in place). */
  const toMagazine = (targets: HandTargets): void => {
    if (!reloadHold || reload <= 1e-4) return
    const at = targetsInto(reloadHold, rootQuaternion, reloadScratch)[supportSide]
    const held = targets[supportSide]
    if (!at || !held) return
    const k = reload * reload * (3 - 2 * reload)
    for (let axis = 0; axis < 3; axis++) held.position[axis] = held.position[axis]! + (at.position[axis]! - held.position[axis]!) * k
    const dot = held.quaternion[0] * at.quaternion[0] + held.quaternion[1] * at.quaternion[1] + held.quaternion[2] * at.quaternion[2] + held.quaternion[3] * at.quaternion[3]
    const sign = dot < 0 ? -1 : 1
    let length = 0
    for (let axis = 0; axis < 4; axis++) {
      held.quaternion[axis] = held.quaternion[axis]! + (sign * at.quaternion[axis]! - held.quaternion[axis]!) * k
      length += held.quaternion[axis]! * held.quaternion[axis]!
    }
    length = Math.sqrt(length) || 1
    for (let axis = 0; axis < 4; axis++) held.quaternion[axis] = held.quaternion[axis]! / length
  }

  // after the solids the hands go by are read: they are those of the gun at rest
  mechanism?.draw()
  if (mechanism) cylinder?.spent(mechanism.spent)
  isHeld = true
  return {
    id: weapon,
    side,
    hands: support ? 2 : 1,
    model,
    parts: built.parts,
    working,
    workingNow: working,
    support,
    get supportNow() {
      if (!longActions) return null
      supportWas.quaternion.copy(gunFrame.quaternion).invert()
      supportWas.position.copy(handsAt.position).sub(gunFrame.position).applyQuaternion(supportWas.quaternion)
      supportWas.quaternion.multiply(handsAt.quaternion)
      return supportWas
    },
    takesOver(from) {
      if (support) handover.start(from, { position: support.offset, quaternion: support.quaternion }, handle ? [0, 0, side === 'L' ? 1 : -1] : [0, -1, 0])
    },
    hafts,
    get supported() {
      return front?.taken ?? null
    },
    roundsGrip: (handgun || shouldered) && support !== null && !under,
    ...(laidDigits && firm ? { digits: laidDigits, solids: firm } : {}),
    get press() {
      return Math.max(pull, actions?.squeeze ?? 0)
    },
    get clear() {
      return Math.max(Math.min(1, Math.max(raised, lowered) * 2), actions?.clear ?? 0, gestures?.clear ?? 0, magazineActions?.loading ?? 0)
    },
    placed,
    goesWithHand: handgun,
    sockets,
    ...(holds ? { holds } : {}),
    get cheek() {
      return cheek
    },
    loaded(step) {
      if (step === 'round') longActions?.feed()
      else if (step === 'work') longActions?.work()
      else longActions?.end()
    },
    get offGrip() {
      return switching?.off || (gestures?.off ?? 0)
    },
    get fingers() {
      if (longActions) return (longActions.fingers ?? handover.fingers ?? (atReceiver && gestures?.active === 'whip' && gestures.away > 0 ? underFingers : undefined)) as FirearmInHand['fingers']
      return actions?.active && actions.active !== 'holster' && actions.active !== 'draw' && actions.active !== 'inspect' && actions.active !== 'whip' ? actions.fingers : undefined
    },
    get released() {
      if (raise.from) {
        releasedNow.working = 0
        releasedNow.support = 1 - raisedBy()
        return releasedNow
      }
      if (slingGun && slingGun.away > 0 && gone === null) return slingGun.released
      if (single <= 0 && gone === null) return actions?.released ?? NOT_RELEASED
      const out = eased(gone ?? 0)
      releasedNow.working = Math.max(actions?.released.working ?? 0, out)
      releasedNow.support = Math.max(actions?.released.support ?? 0, eased(single), out)
      return releasedNow
    },
    get alone() {
      return alone
    },
    get outward() {
      return outward
    },
    set outward(metres) {
      outward = metres
    },
    get led() {
      return isLed ? armNow : gestures?.led ?? null
    },
    get ledSupport() {
      const flank = (actions ?? longActions)?.flank ?? 0
      if (flank <= 0) return null
      flankArm.share = flank
      return flankArm
    },
    get leaning() {
      return leaning
    },
    set leaning(bent) {
      leaning = bent
    },
    get lying() {
      return lying
    },
    set lying(share) {
      lying = share
      if (actions) actions.lain = share
      if (longActions) longActions.lain = share
    },
    get pace() {
      return longActions?.pace ?? 1
    },
    set pace(times) {
      if (longActions) longActions.pace = times
    },
    set alone(on) {
      alone = on && support !== null
    },
    get lever() {
      if (gestures) return goesRound ? NO_BUTTON : gestures.button
      return levers.digit(actions && isLever(actions.active) ? actions.active : null, actions?.time ?? 0)
    },
    get regrip() {
      if (slingGun && slingGun.away > 0) return slingGun.grip
      if (selector) return selector.regrip
      if (gestures && goesRound) return gestures.button.name && gestures.button.reach > 0 ? { name: gestures.button.name, share: gestures.button.reach, along: gestures.button.turned } : null
      const active = actions?.active
      if (!active) return null
      const lever = isLever(active) ? leverPoints.find(({ name }) => name === LEVER_OF[active]) : undefined
      if (single <= 0 && !lever?.thumbed) return null
      if (isLever(active) && !lever?.own) {
        const { name, reach, turned } = levers.digit(active, actions.time)
        return name ? { name, share: reach, along: turned } : null
      }
      return active === 'cock' || active === 'decock' ? { name: active, ...thumbedAlone(active, actions.time) } : null
    },
    lay(state) {
      levers.lay(state)
      selector?.lay(state)
      gestures?.lay(state.safe)
    },
    offers: (key) => (handgun ? true : long !== null ? LONG_KEYS.has(key) : fed !== null && (key === 'inspect' || (key === 'hold_open' ? hasHandleNotch(weapon) : (key === 'rack' || key === 'check') && fed.bolt !== 'open'))),
    fitted(parts) {
      wanted = parts
      if (!waits) show(parts)
    },
    accessory({ action, id, mount, on, seconds }) {
      if (alone || waits) return false
      // a long gun: the support hand only switches what is already on it
      if (switching) {
        if (action !== 'press' || gone !== null || longActions!.active || (slingGun?.away ?? 0) > 0 || !switching.start(mount, id)) return false
        waits = { on: 'press', until: LONG_GUN_TIMES.press.click }
        return true
      }
      if (!actions) return false
      if (mount === 'magazine') {
        // another magazine in: the hands change it, and it is the other one from when it leaves the pouch
        if (action === 'press' || !actions.start('reload', undefined, seconds)) return false
        waits = { on: 'reload', until: MAGAZINE_SWAPPED }
        // the host's list only changes when its own change is over: the hands carry the new one before that
        wanted = [...wanted.filter((part) => part.mount !== 'magazine'), ...(action === 'fit' ? [{ id, mount: mount as MountKind }] : [])]
        return true
      }
      const place = PLACE_OF[mount as MountKind]
      if (!place) return false
      if (action === 'fit') drawn([...wanted, { id, mount: mount as MountKind, ...(on === undefined ? {} : { on }) }])
      const piece = rig?.piece(id)
      const work: AccessoryWork | null = piece ? { place, object: piece.model.object, at: piece.at } : null
      if (!work || !actions.start(action, undefined, seconds, work)) {
        if (action === 'fit') drawn(wanted)
        return false
      }
      waits = { on: action, until: action === 'press' ? PRESS.clicks : Infinity }
      return true
    },
    get safe() {
      return selector?.safe ?? gestures?.safe ?? levers.safe
    },
    get burst() {
      return selector?.burst ?? levers.burst
    },
    get elapsed() {
      return elapsed
    },
    get single() {
      return Math.max(eased(single), actions?.aside ?? 0)
    },
    get reaching() {
      return longActions ? (handle ? HANDLE_REACHING : stood.reaching) * (1 - (slingGun?.away ?? 0)) : 0
    },
    get shrug() {
      return longActions ? stood.shrug * (1 - (slingGun?.away ?? 0)) : actions?.shrug ?? 0
    },
    get action() {
      if (raise.from) return 'draw'
      return slingGun?.moving ?? gestures?.active ?? selector?.active ?? longActions?.active ?? actions?.active ?? null
    },
    get loadsWhole() {
      return cylinder !== null && (actions?.spares ?? 0) > 0
    },
    get holstered() {
      return gone !== null || (actions?.holstered ?? false) || (slingGun !== null && slingGun.away === 1 && !slingGun.moving)
    },
    get strain() {
      return strain
    },
    set strain(to) {
      strain = to
    },
    get lost() {
      return gone !== null
    },
    lose(atOnce = false) {
      gone = atOnce ? 1 : (gone ?? 0)
      model.visible = false
      // what the hands were doing with it goes with it
      raise.from = null
      longActions?.end()
      gestures?.stop()
      if (atOnce) actions?.putAway()
    },
    regain(from, seconds) {
      if (longActions) {
        // a gun off the back or out of its sling is not taken up from somewhere else
        if (slingGun && slingGun.away > 0) return false
        Object.assign(raise, { from, time: 0, seconds })
      } else if (!actions?.takeFrom(from, seconds)) return false
      gone = null
      strain = null
      model.visible = true
      return true
    },
    putAway: () => {
      if (!slingGun) return actions?.putAway() ?? false
      return slingGun.put(longGunOf(weapon)!.carry.stowed)
    },
    ...(slingGun ? { wornOn: (body: THREE_NS.Object3D) => slingGun.wornOn(body), carryFor: (next: 'sidearm' | null) => void (forSidearm = next === 'sidearm') } : {}),
    get slung() {
      return slingGun?.fitted === true
    },
    get strapAside() {
      return slingGun?.atFlank ?? 1
    },
    get spares() {
      return actions?.spares ?? 0
    },
    restock: () => actions?.restock(),
    get cocked() {
      return mechanism?.cocked ?? false
    },
    loadedRounds(rounds) {
      mechanism?.loaded(rounds)
      if (mechanism) cylinder?.spent(mechanism.spent)
    },
    // a hammer already back is not cocked, one that is down is not let down
    follow(left) {
      followFrame.position.copy(left.offset)
      followFrame.quaternion.copy(left.quaternion)
      actions?.follow(followFrame)
      longActions?.follow(followFrame)
    },
    get guarded() {
      return inGuard(Math.max(raised, lowered))
    },
    get lead() {
      return lead
    },
    set lead(radians) {
      lead = radians
    },
    refuses,
    get whipAt() {
      return whipAt
    },
    set whipAt(point) {
      whipAt = point
    },
    get racked() {
      return (gestures?.worked ?? false) || magazineActions?.worked === 'racked'
    },
    get held() {
      const worked = magazineActions?.worked
      return worked === 'held' ? true : worked === 'freed' ? false : null
    },
    get landed() {
      return gestures?.landed ?? actions?.landed ?? false
    },
    get trunk() {
      if (!longActions) return actions?.trunk ?? STILL_TRUNK
      // the stance leans into the gun; the kick pushes the shoulder back and the trunk up
      const inHands = (1 - (slingGun?.away ?? 0)) * kept()
      // a gun in a guard does not follow the aim's pitch, and the trunk under it does not either
      const bent = -pitch * stood.leanPitch * (1 - inGuard(Math.max(raised, lowered)))
      const own = Math.min(LEANS_MOST, Math.max(0, leaning)) * stood.leanAlong
      const along = Math.max(stood.lean * stood.leanAlong, own)
      longTrunk.aside = ((along + bent) * Math.sin(blade) + Math.sign(blade) * stood.aside) * inHands
      longTrunk.lean = (stood.lean * (1 - stood.leanAlong) - own + (along + bent) * Math.cos(blade) - LONG_GUN_KICK.give * longActions.kick + (gestures?.trunk.lean ?? 0)) * inHands
      longTrunk.turn = LONG_GUN_KICK.turn * longActions.kick + (gestures?.trunk.turn ?? 0)
      return longTrunk
    },
    get footwork() {
      return gestures?.footwork ?? null
    },
    get lunges() {
      return gestures && !view && footed ? LUNGE_REACH : null
    },
    get footed() {
      return footed
    },
    set footed(free) {
      footed = free
    },
    whip,
    takesBothHands: (action) => NEEDS_BOTH.has(action),
    cut: () => actions?.cut(),
    act(action, thrown, seconds, rounds) {
      // one with a lever for it is lowered by the lever, not by the thumb and the trigger
      if (gone !== null) return false
      if (slingGun) {
        const carry = longGunOf(weapon)!.carry
        if (action === 'holster' || action === 'draw') {
          if (action === 'holster' && (longActions!.active || longActions!.travel > 0 || gestures!.active)) return false
          const goes = action === 'draw' ? slingGun.draw(seconds) : slingGun.stow(forSidearm ? carry.ready : carry.stowed, seconds)
          // the strap over the clothes and the gun against the body
          if (goes) options.sound?.('weapon_holster', { lead: 0 })
          return goes
        }
        if (slingGun.away > 0) return false
      }
      if (tubeActions && longActions && gestures) {
        if (action === 'reload' || action === 'reload_empty') {
          gestures.stop()
          return longActions.start(action)
        }
        if (longActions.active || longActions.travel > 0 || !isLongGesture(action)) return false
        if (!gestures.active) knelt = !footed
        const starts = gestures.start(action, thrown === 'nothing', !view)
        if (starts && action === 'whip' && (raised > 0 || lowered > 0)) gestures.guards('out')
        return starts
      }
      if (magazineActions) {
        const isReload = action === 'reload' || action === 'reload_empty'
        // the change of magazine the rule began does not wait for a bolt being worked
        if (isReload && magazineActions.active && magazineActions.active !== 'reload' && magazineActions.active !== 'reload_empty') magazineActions.end()
        if (magazineActions.active || selector?.active) return false
        const does = action === 'rack' && magazineActions.notched ? 'let_go' : action
        if (magazineActions.can(does)) {
          if (alone || gestures?.active) return false
          return magazineActions.start(does, does === 'clear' ? 'casing' : thrown)
        }
        if (selector?.can(action)) return !gestures?.active && selector.start(action)
        if (isReload) {
          gestures?.stop()
          return magazineActions.start(action)
        }
        if (action !== 'inspect' || !gestures) return false
        if (!gestures.active) knelt = !footed
        return gestures.start(action, false, !view)
      }
      if (refuses(action)) return false
      const does = action === 'decock' && contract?.decocker ? 'lower' : action
      if (alone && NEEDS_BOTH.has(does)) return false
      if (does === 'whip' && strain) return false
      if (isLever(does) && !levers.can(does)) return false
      if ((does === 'cock' && mechanism?.cocked) || ((does === 'decock' || does === 'lower') && !mechanism?.cocked)) return false
      return actions?.start(does, thrown, seconds, undefined, rounds) ?? false
    },
    sighted(moved) {
      if (!view || !cheek || !longActions) return null
      const share = cheek.share * (1 - longActions.loading)
      if (share <= 0) return null
      eyeFrom.copy(view.camera.position)
      for (let axis = 0; axis < 3; axis++) eyeFrom.setComponent(axis, eyeFrom.getComponent(axis) + moved[axis]!)
      // the point of the line the eye is at goes to the eye as the kick has it: the head rides on the comb, which never comes up into the eye
      const along = eyeFrom.sub(lineFrom).dot(lineWay)
      eyeFrom.add(lineFrom).sub(proxy.localToWorld(lineAt.set(along, sightLine.front.y, 0)))
      eyeFrom.addScaledVector(lineWay, -eyeFrom.dot(lineWay)).multiplyScalar(share)
      hand.position.add(eyeFrom)
      hand.updateMatrixWorld(true)
      placed.offset.add(eyeFrom)
      eyeFrom.toArray(sightShift)
      return sightShift
    },
    settled: () => {
      longActions?.settled()
      slingGun?.lay(proxy)
    },
    get blade() { return blade * (1 - (slingGun?.away ?? 0)) * kept() },
    get squared() {
      if (gestures?.active === 'whip') return 1 - gestures.away
      return actions?.active === 'whip' ? 1 - actions.workspace : 1
    },
    mouth() {
      const mark = built.parts.muzzle
      if (!mark) return null
      const at = mark.getWorldPosition(new THREE.Vector3()), way = new THREE.Vector3(1, 0, 0).transformDirection(built.root.matrixWorld)
      return { position: [at.x, at.y, at.z], direction: [way.x, way.y, way.z] }
    },
    muzzle: { x: box.max.x, y: (box.min.y + box.max.y) / 2, z: 0 },
    motionOf: () => undefined,
    setView(next) {
      view = next
    },
    setPitch(next) {
      aimed = next
      pitch = next * (1 - (gestures?.footwork?.level ?? 0))
    },
    update(dt, motion) {
      elapsed = dt
      if (gone !== null && gone < 1) {
        gone = Math.min(1, gone + dt / OPENS_IN)
        // from here on its place is that of a gun put away: no hand is on it
        if (gone === 1) {
          actions?.putAway()
          strain = null
        }
      }
      held = motion.fired > 0 || motion.pulling !== undefined ? PULL.hold : Math.max(0, held - dt)
      pull = held > 0 ? Math.min(1, pull + dt / PULL.up) : Math.max(0, pull - dt / PULL.back)
      // the squeeze of a double action is the rule's own pull
      if (motion.pulling !== undefined) pull = motion.pulling
      if (triggerPart) {
        const angle = -PULL.turn * Math.max(pull, actions?.squeeze ?? 0)
        triggerPart.rotation.z = triggerRest.turn + angle
        triggerPart.position.x = triggerRest.x + PULL.pin * Math.sin(angle)
        triggerPart.position.y = triggerRest.y + PULL.pin * (1 - Math.cos(angle))
      }
      kick = Math.min(KICK.most, kick * Math.pow(KICK.decay, dt) + motion.fired)
      reload = Math.max(0, Math.min(1, reload + (motion.reloading && !longActions ? 1 : -1) * RELOAD.ease * dt))
      longActions?.fired(motion.fired)
      if (motion.fired > 0) gestures?.stop()
      handover.update(dt)
      gestures?.update(dt)
      pitch = aimed * (1 - (gestures?.footwork?.level ?? 0))
      selector?.update(dt)
      longActions?.hand((gestures?.stroke ?? 0) * PUMP_STROKE, (gestures?.seen ?? 0) * PUMP_STROKE, gestures?.safety, gestures?.button.name === 'lower' ? gestures.button.turned * gestures.button.reach : 0)
      if (gestures?.throws) longActions?.eject()
      longActions?.update(dt)
      actions?.update(dt)
      settle()
      rig?.update()
      const pushed = actions && isLever(actions.active) ? actions.active : null
      levers.update(pushed, actions?.time ?? 0)
      const letDown = mechanism?.cocked ? levers.lowered(pushed, actions?.time ?? 0) : 0
      mechanism?.update(dt, { fired: motion.fired, last: motion.last ?? false, handled: actions?.onSlide ?? false, thumbed: letDown > 0 ? 1 - letDown : actions?.thumbed, pulling: motion.pulling, reloading: cylinder !== null && (actions?.active?.startsWith('reload') ?? false) })
      if (mechanism) cylinder?.spent(mechanism.spent)
      if (handgun) single = Math.max(0, Math.min(1, single + ((alone ? 1 : -1) * dt) / (actions?.active ? ALONE_AT_WORK_SECONDS : ALONE_SECONDS)))
      if (support) {
        // the hold comes back over the last of the work, to be there as it ends: begun after it, the gun stopped and set off again
        const left = actions?.homeIn ?? 0
        const isEnding = left > 0 && left < ALONE_SECONDS
        busy = isEnding ? busy * (1 - Math.min(1, dt / left)) : Math.max(0, Math.min(1, busy + (actions?.active ? dt / BUSY_SECONDS : -dt / ALONE_SECONDS)))
        heldOut = isEnding && !alone ? heldOut + (1 - heldOut) * Math.min(1, dt / left) : Math.max(0, Math.min(1, heldOut + ((alone || actions?.active ? -1 : 1) * dt) / (actions?.active ? ALONE_AT_WORK_SECONDS : ALONE_SECONDS)))
      }
      slingGun?.update(dt)
      if (raise.from && (raise.time += dt) >= raise.seconds) raise.from = null
      propped = Math.max(0, Math.min(1, propped + ((alone ? 1 : -1) * dt) / ALONE_SECONDS))
      if (handgun || longActions) {
        const isWorking = longActions ? Boolean(longActions.active || (gestures?.active && gestures.active !== 'whip') || longActions.travel > 0 || (slingGun?.away ?? 0) > 0) : Boolean(actions?.active && actions.active !== 'whip')
        const guard = !motion.reloading && held <= 0 && !isWorking ? (motion.guard ?? null) : null
        // a long gun's blow starts from where the gun is, and the guard it ends in comes once the butt has left what it met
        if (guard && gestures?.comesBack && gestures.resting === 0) gestures.guards('back')
        const guards = gestures?.active === 'whip' && !gestures.comesBack ? 0 : dt / HANDGUN_UP.seconds
        raised = Math.max(0, Math.min(1, raised + (guard === 'high' ? guards : -guards)))
        leads = Math.max(0, Math.min(1, leads + ((lead !== null ? 1 : -1) * dt) / HANDGUN_UP.seconds))
        ridesFor += dt
        lowered = Math.max(0, Math.min(1, lowered + (guard === 'low' ? guards : -guards)))
        if (longActions) {
          // the feet of a blow with the butt stay under it: the body comes round over them with the hips
          const guarding = Math.max(eased(raised), eased(lowered)), off = Math.max(guarding, gestures?.away ?? 0, eased(longActions.loading) * LONG_GUN_LOADING.stands, eased(slingGun?.away ?? 0))
          const turned = standing.leave(off, lying, eased(propped), gestures?.active === 'whip' && !knelt ? guarding : off)
          if (gestures?.footwork) gestures.footwork.turn += turned
          if (handle) stood.blade += turnIn.update(dt, stood.reaching > 0 ? shortOfHandle : -1)
          blade = (side === 'L' ? -1 : 1) * stood.blade
          bladeTurn.setFromAxisAngle(yAxis, blade)
        }
      }
    },
    place(body, other) {
      if (view && view.aim === undefined) {
        // aimed from the eye: the viewmodel's aim down the sights, then taken into the body's root space (where the hands are asked for)
        placeInView({ THREE, hand, holder, camera: view.camera, right: working, box: restBox, kind, aim: VIEW_AIM, offset: noOffset, sightLine, ...(side === 'L' ? { mirror: true } : {}) })
        view.root.updateMatrixWorld(true)
        rootInverse.copy(view.root.matrixWorld).invert()
        hand.matrix.premultiply(rootInverse).decompose(hand.position, hand.quaternion, hand.scale)
        hand.updateMatrixWorld(true)
        moveLong(other)
        moveGesture(body)
        moveInHand()
        proxy.getWorldQuaternion(rootQuaternion)
        proxy.getWorldPosition(placed.offset)
        placed.quaternion.copy(rootQuaternion)
        const aimed = targetsInto(front?.hold ?? hold, rootQuaternion, scratch)
        if (longActions) workLong(aimed, other)
        else {
          slideIntoReach(aimed, other)
          toMagazine(aimed)
        }
        return aimed
      }
      // the bladed stance: the gun is placed from the working shoulder turned toward the support side, so the support arm reaches the forend; the body stands turned the other way (`blade`)
      bladed.set(body.quaternion[0], body.quaternion[1], body.quaternion[2], body.quaternion[3]).premultiply(bladeTurn)
      // held alone it is worked near where it is, the other hand's gun beside it: only drawn in a little, which the wrist needs to go round the grip
      const isWhip = actions?.active === 'whip'
      const work = (actions?.workspace ?? 0) * (isWhip ? 1 : 1 - eased(single) * (1 - WORKED_ALONE))
      // a blow with the butt comes back into the guard, one taking over from the other
      const rest = isWhip ? 1 - work : 1
      const up = eased(raised) * rest, down = eased(lowered) * rest
      const guarded = (1 - up) * (1 - down)
      const high = !actions?.onCylinder && (actions?.active === 'check' || actions?.active === 'fit' || actions?.active === 'remove' || actions?.active === 'reload' || actions?.active === 'reload_empty' || (actions?.aside ?? 0) > 0)
      if (pitch) bladed.multiply(pitchTurn.setFromAxisAngle(xAxis, pitch * (1 - work) * guarded * (1 - (gestures?.away ?? 0))))
      // past the edge of a shield it is not turned: the shield goes with it, into the arm that carries it
      const isBesideShield = outward > HANDGUN_PAIRED.across
      if (handgun && lead && !isBesideShield) bladed.premultiply(leadTurn.setFromAxisAngle(yAxis, (lead ?? 0) * up))
      frame.position = body.position
      frame.quaternion = [bladed.x, bladed.y, bladed.z, bladed.w]
      const lain = lainWork(actions, side, cylinder !== null, lainNow)
      // the arm's own length: without it every body holds the gun as far out as the longest arm
      if (body.reach !== undefined) frame.reach = body.reach
      if (handgun) toEye(body)
      if (isWhip) landWhip(body)
      const inView = view ? eased(leads) : 0
      // a body that turns has its own place in the view for it, from the pose on the body (`HANDGUN_UP_IN_VIEW`)
      const seenOne = view ? 1 - inView : 0
      const hangs = view ? HANDGUN_DOWN.view : HANDGUN_DOWN.body
      const hungOne = hangs.one
      const hung = !support ? hungOne : under ? hangs.under : hangs.two
      const letGo = eased(single)
      // the arms draw the gun in as it turns up: one ahead of the other, a wrist runs out of its range or the support hand loses the gun
      if (handgun) {
        const one = eased(single)
        aimGrip[0] += (outward - HANDGUN_PAIRED.across - aimGrip[0]) * one
        aimGrip[1] -= HANDGUN_PAIRED.lower * one
        const out = -stance.ahead + (stance.ahead - HANDGUN_PAIRED.ahead) * one + HANDGUN_PRONE.back * lying - (support ? HANDGUN_AIM.out * eased(heldOut) * (1 - work) * (1 - lying) * (1 - eased(Math.abs(pitch) / HANDGUN_OUT_TO)) : 0)
        const upAcross = carried.across + (upOne('across', seenOne) - carried.across) * one
        const upAhead = carried.ahead + (upOne('ahead', seenOne) - carried.ahead) * one
        const across = aimGrip[0], level = aimGrip[1]
        aimGrip[0] = across + (-upAcross - (isBesideShield ? -HANDGUN_UP_IN_VIEW.beside : HANDGUN_UP_IN_VIEW.across) * inView - across) * up
        aimGrip[1] = level + (carried.up + (upOne('up', seenOne) - carried.up) * one + (HANDGUN_UP_IN_VIEW.up + HANDGUN_UP_IN_VIEW.follows * Math.max(0, pitch)) * inView - level) * up
        aimGrip[2] = out + (-(upAhead + (HANDGUN_UP_IN_VIEW.ahead - upAhead) * inView) - out) * up
        aimGrip[0] += (-(hung.across + (hungOne.across - hung.across) * one) - aimGrip[0]) * down
        swingTo(aimGrip, hung.up + (hungOne.up - hung.up) * one, hung.ahead + (hungOne.ahead - hung.ahead) * one, down)
        if (support) {
          const by = HANDGUN_UP_BY[under ? 'under' : 'round'], half = view ? 0 : 4 * up * (1 - up) * (1 - one)
          aimGrip[0] -= by.across * half
          aimGrip[1] += by.up * half
          aimGrip[2] += by.back * half
        }
        const at = actions?.desk() ?? WORK
        aimGrip[0] += (-at.across - lain.across * lying - aimGrip[0]) * work
        aimGrip[1] += (at.up - (view ? (high ? WORK_IN_VIEW.magazine : WORK_IN_VIEW.slide) : 0) + lain.up * lying - aimGrip[1]) * work
        aimGrip[2] += (-at.ahead + lain.near * lying - aimGrip[2]) * work
      }
      placeOnBody({ ...(shouldered ? { pocket: stood } : {}), ...heldOnBody({ THREE, hand, holder, frame, rear: buttAt, lengthMetres: fed ? Math.max(lengthMetres, BODY_HOLD.shoulderedFrom) : lengthMetres, parts: built.parts, hold, oneHand: false, mirror: side === 'L' }), ...(handgun ? { grip: aimGrip } : {}) })
      hand.updateMatrixWorld(true)
      if (handgun) {
        turnUp(up, carried.pitch + (upOne('pitch', seenOne) - carried.pitch) * letGo + HANDGUN_UP_IN_VIEW.pitch * inView, carried.lean + (upOne('lean', seenOne) - carried.lean) * letGo + HANDGUN_UP_IN_VIEW.lean * inView, carried.yaw + (upOne('yaw', seenOne) - carried.yaw) * letGo)
        const height = body.position[1]
        ridesAt = ridesAt === null || down === 0 ? height : ridesAt + (height - ridesAt) * (1 - Math.exp(-ridesFor / HANDGUN_RIDES.seconds))
        ridesFor = 0
        hand.position.y += (HANDGUN_RIDES.up + HANDGUN_RIDES.most * Math.tanh(((ridesAt - height) * HANDGUN_RIDES.gives) / HANDGUN_RIDES.most)) * down
        hand.updateMatrixWorld(true)
        turnUp(down, hung.pitch + (hungOne.pitch - hung.pitch) * letGo, hung.lean + (hungOne.lean - hung.lean) * letGo, hung.yaw + (hungOne.yaw - hung.yaw) * letGo)
      }
      if (actions) {
        const at = actions.desk()
        turnUp(work, lying > 0 && at && at.pitch < 0 ? at.pitch * (1 - lying * LAIN_LEVELLED) : (at?.pitch ?? actions.tilt.pitch) - lain.tip * lying, (at?.lean ?? actions.tilt.lean) + lain.lean * lying, (at?.yaw ?? 0) + lain.yaw * lying)
      }
      if (actions && actions.back > 0 && work > 0) {
        hand.position.addScaledVector(gripNow.set(1, 0, 0).applyQuaternion(proxy.getWorldQuaternion(rootQuaternion)), -actions.back * work)
        hand.updateMatrixWorld(true)
      }
      if (longActions) readLine()
      else toView(guarded * (1 - work) * (1 - (gestures?.away ?? 0)) * (1 - (slingGun?.away ?? 0)), body)
      moveLong(other)
      // a blow goes out of the guard and back into it without stopping at the shoulder
      const isStruckFromGuard = gestures?.active === 'whip' && (raised > 0 || lowered > 0)
      if (isStruckFromGuard) {
        inShoulder.position.copy(hand.position)
        inShoulder.quaternion.copy(hand.quaternion)
      }
      if (longActions) moveLongGuard(body, { high: eased(raised), low: eased(lowered) })
      if (isStruckFromGuard) {
        guardAt.position.copy(hand.position)
        guardAt.quaternion.copy(hand.quaternion)
        hand.position.copy(inShoulder.position)
        hand.quaternion.copy(inShoulder.quaternion)
        hand.updateMatrixWorld(true)
      }
      // a shorter body carries it nearer: the guards are metres of a grown one
      if (longActions && !isStruckFromGuard && (raised > 0 || lowered > 0)) intoReach(body, 0)
      moveGesture(body)
      if (isStruckFromGuard) {
        hand.position.lerp(guardAt.position, gestures!.resting)
        hand.quaternion.slerp(guardAt.quaternion, gestures!.resting)
        // half way it is before the chest: farther out by what the breast stands off
        hand.position.addScaledVector(toStruck.set(0, 0, -1).applyQuaternion(turn.set(...body.quaternion)), GUARDED_BY * 4 * gestures!.resting * (1 - gestures!.resting))
        hand.updateMatrixWorld(true)
        intoReach(body, 0)
      }
      if (other) toHandle(other)
      slingGun?.carry(hand, proxy)
      raiseLong()
      moveInHand()
      if (actions) {
        gunFrame.position.setFromMatrixPosition(proxy.matrixWorld)
        proxy.getWorldQuaternion(gunFrame.quaternion)
        gunBefore.copy(gunFrame.quaternion).invert()
        const from = gripNow.copy(gunFrame.position)
        byChest(body)
        goRound(body)
        actions.carry(gunFrame, socketFrames, chestFrame, isLed ? wayFrame : undefined)
        // the same move given to what carries the stand-in: every anchor of the gun goes with it
        gunBefore.premultiply(gunFrame.quaternion)
        hand.position.sub(from).applyQuaternion(gunBefore).add(gunFrame.position)
        hand.quaternion.premultiply(gunBefore)
        hand.updateMatrixWorld(true)
      }
      if (strain) {
        const grip = working.part.localToWorld(gripNow.copy(working.offset))
        hand.position.sub(grip).applyQuaternion(strain.turn).add(grip).add(strain.by)
        hand.quaternion.premultiply(strain.turn)
        hand.updateMatrixWorld(true)
      }
      if (handgun && !actions?.isLying) intoReach(body, support ? (1 - letGo) * (1 - work) : 0)
      proxy.getWorldQuaternion(rootQuaternion)
      proxy.getWorldPosition(placed.offset)
      placed.quaternion.copy(rootQuaternion)
      layCheek(body)
      const targets = targetsInto(front?.hold ?? hold, rootQuaternion, scratch)
      if (longActions) {
        workLong(targets, other)
        return targets
      }
      const emptied = targets[side]
      if (emptied && isLed && actions?.around?.isEmpty) {
        // the gun stays in its holster, the hand goes back the way it came
        const share = actions.around.there ** 3
        handFrame.position.lerp(gripNow.fromArray(emptied.position), share).toArray(emptied.position)
        handFrame.quaternion.slerp(handTurn.fromArray(emptied.quaternion), share).toArray(emptied.quaternion)
      }
      const gripTarget = targets[supportSide]
      if (actions && gripTarget) {
        gripFrame.position.fromArray(gripTarget.position)
        gripFrame.quaternion.fromArray(gripTarget.quaternion)
        otherBody = other
        const goesTo = actions.support(gunFrame, socketFrames, gripFrame, other?.handAt ? aroundFlank : undefined)
        if (goesTo) {
          goesTo.position.toArray(gripTarget.position)
          goesTo.quaternion.toArray(gripTarget.quaternion)
          return targets
        }
      }
      slideIntoReach(targets, other)
      toMagazine(targets)
      // a long gun's forend past the span of the hands: the support hand slides back along it (the viewmodel's own rule)
      return limitSupportSpan(targets, side)
    },
    dispose() {
      rig?.dispose()
      actions?.dispose()
      longActions?.dispose()
      slingGun?.dispose()
      model.removeFromParent()
      discardObject3D(model)
    },
  }
}
