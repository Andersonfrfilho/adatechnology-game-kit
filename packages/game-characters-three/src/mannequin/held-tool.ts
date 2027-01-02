import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import type { THREE_NS } from '../three'

/**
 * What the mannequin asks of a tool in its hand (PR 4 of the animation plan), written so the package that draws the tool (`game-weapons-three`: `createMannequinTools`) fits it
 * without this package importing it: the model, where each hand closes on it, how it is placed from the shoulders through a blow, and the motion of the blow.
 */
export type HeldHaft = { readonly along: number; readonly depth: number; readonly half: number }
export type HeldDigit = { readonly digit: 'index' | 'thumb'; readonly at: readonly [number, number, number]; /** The digit lies along this line (unit, the hand's frame), which ends at `at`: it reaches as far up it as it is long. */ readonly along?: readonly [number, number, number]; /** Where the point goes when the digit presses it all the way (a trigger pulled). */ readonly pressed?: readonly [number, number, number]; /** Where it lies while the tool is not to be worked (the index along the frame, off the trigger). */ readonly clear?: readonly [number, number, number]; /** Where it goes by on its way to `clear` and back (out past a trigger guard). */ readonly clearBy?: readonly [number, number, number]; /** Where it lies while its hand holds the tool alone (the thumb where the other hand was). */ readonly alone?: readonly [number, number, number]; /** Where it lies on each lever of the tool it works: as it stands, and turned. */ readonly levers?: Readonly<Partial<Record<string, { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number] }>>>; /** What it works alone, by the hand going round the grip to it (a thumb on a safety or on a hammer): as it stands, and worked. */ readonly regrips?: Readonly<Partial<Record<string, { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number]; /** The other digits stay where they work the tool (the index on the trigger that lets a hammer go). */ readonly keeps?: boolean; /** The hand slides there closed on the tool, the thumb not lifted off it: to where it carries it by. */ readonly slides?: boolean; /** The fingers round the grip stay as closed on the way there and back: only the thumb is lifted. */ readonly firm?: boolean; /** Where the hand goes round its grip for it (`RegripPlace`), when it is known; else it is searched for, which is slow. */ readonly place?: readonly [turn: number, roll: number, ahead: number, up: number, out: number] }>>> }
export type HeldSolid = { readonly center: readonly [number, number, number]; readonly half: readonly [number, number, number]; readonly axes: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]; /** It gives way to the digit that presses it (a trigger). */ readonly gives?: boolean; /** The fingers of the working hand go round the grip behind it (the magazine before a pistol grip): it does not stop them on their way. */ readonly passed?: boolean }
export type HeldAnchor = { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

export interface HeldTool {
  readonly id: string
  /** The hand that works the tool. */
  readonly side: ToolHand
  readonly hands: 1 | 2
  /** The model as drawn, a group of its own: the body hangs it on the wrist of its working hand. */
  readonly model: THREE_NS.Group
  /** Where the working hand and the support hand close, in the model's frame (a `HandPose`'s: x along the fingers, y the back of the hand). */
  readonly working: HeldAnchor
  /** The working hand's grip as the last `place` left it: `working`, or turned back about the handle while a tool on a side handle spins (the fist does not follow the spin). */
  readonly workingNow: HeldAnchor
  readonly support: HeldAnchor | null
  /**
   * What the tool is made of where the hands are (a handgun: every part), as blocks in the model's frame: the fingers of both hands close until they touch it, the digits laid on a point
   * go round it, and the support hand's lie over the working hand's. Absent, the hands close round their hafts.
   */
  readonly solids?: readonly HeldSolid[]
  /** The support hand may turn about what it holds when its wrist is at the end of its range (a fist round a handgun's grip); not one that lies one way only (a palm under it). */
  readonly roundsGrip?: boolean
  /** What the support hand closes round instead of `support` (a grip fitted under a handguard), read every frame: `place` answers for it then, and `grip` in `fingers` is this one. Each thing is one object: its fist is closed, and its anchor seated, the first time. */
  readonly supported?: { readonly anchor: HeldAnchor; readonly haft: HeldTool['hafts']['working']; readonly solids: readonly HeldSolid[] } | null
  /** The digits laid on a point of the tool instead of closed round its haft (the index on the trigger, the thumbs along the frame), in the frame of their hand from the palm's middle. */
  readonly digits?: { readonly working: readonly HeldDigit[]; readonly support: readonly HeldDigit[] }
  /** How far the pressing digits have gone from `at` to `pressed`, 0..1, read every frame. */
  readonly press?: number
  /** How far those digits are from `at` to `clear`, 0..1, read every frame. */
  readonly clear?: number
  /** How far the other hand has left the tool to this one alone, 0..1: how far those digits are from `at` to `alone`, read every frame. */
  readonly single?: number
  /** Sockets of the body the tool is carried in, by name: the rig writes where each is (the body's frame) before `place`. */
  readonly sockets?: Readonly<Record<string, HeldAnchor>>
  /** Other holds of the support hand (a magazine, the slide), each in the frame of what it holds; their anchors are seated in place when the rig is made. */
  readonly holds?: Readonly<Record<string, { readonly anchor: HeldAnchor; readonly solids: readonly HeldSolid[]; /** The digits laid on a point in this hold (a thumb on a hammer). */ readonly digits?: readonly HeldDigit[]; /** It holds the tool itself, by the working hand: its fingers close over that hand too. */ readonly onTool?: boolean; /** The working hand's digits lie as when it holds the tool alone meanwhile (`HeldDigit.alone`): its thumb is out of this hand's way. */ readonly aside?: boolean; /** The palm alone works it: the fingers stay straight (a slap under a magazine). */ readonly flat?: boolean }>>
  /** The support hand's fingers between two holds (`grip` the tool's own, `free` the body's), read every frame; undefined: the hand holds the tool. */
  readonly fingers?: { readonly from: string; readonly to: string; readonly share: number } | undefined
  /** How far the support hand is off its grip with its fingers still as they were on it (at a switch on the side of a gun), 0..1, read every frame: what of its turn is taken up round the grip there is given back on the way. */
  readonly offGrip?: number
  /** The lever a digit is on (`HeldDigit.levers`), how near it is and how far the lever has turned, 0..1, read every frame. */
  readonly lever?: { readonly name: string | null; readonly reach: number; readonly turned: number }
  /** What the working hand has gone round its grip to (`HeldDigit.regrips`), how far it is on the way and how far the thing has been worked, 0..1, read every frame. */
  readonly regrip?: { readonly name: string; readonly share: number; readonly along: number } | null
  /** The seconds since the tool was last placed, read every frame: how far an arm on its way to it goes in this one. */
  readonly elapsed?: number
  /**
   * How far each hand has let go of the tool and is the body's own again, 0..1, read every frame. `folded`: with somebody close ahead the arm goes down and comes back bent, the upper arm first and
   * the elbow opening last: both together, it is held straight out on its way. `opened`: how far the fingers of each have opened, where the tool says it apart from the arm: closed on it as long as
   * they hold it, and then at rest; absent, they go with the arm.
   */
  readonly released?: { readonly working: number; readonly support: number; readonly folded?: boolean; readonly opened?: { readonly working: number; readonly support: number } }
  /** Aimed from the trunk (a firearm): the shoulders stay square to where the body faces while the hips turn with the step. */
  readonly squared?: boolean | number
  /** How far the body is down on its elbows with it, 0..1: they rest on the floor while the hands hold it. */
  readonly lying?: number
  /** Where the working elbow is led to (the frames' space), metres: a tool worn on the forearm; its hand's turn about the grip is then asked for too. Null or absent: the arm's own. */
  readonly elbow?: readonly [number, number, number] | null
  /** The angles the working arm is led by on a way that only one of its postures goes to the end of (`ArmIk.led`). */
  readonly led?: { readonly angles: ArrayLike<number>; readonly share: number } | null
  /** The same as `led` for the support arm. */
  readonly ledSupport?: { readonly angles: ArrayLike<number>; readonly share: number } | null
  /** A shouldered gun: where the working eye goes for the cheek to lie on its comb (the frames' space) and how far the neck takes it there, 0..1; read after `place`. */
  readonly cheek?: { readonly point: readonly [number, number, number]; /** The way of the barrel (unit): where the face looks. */ readonly way: readonly [number, number, number]; /** How free the eye is to go along that way, the comb being as long as it is: 0 it stays at `point`, 1 free. */ readonly slides: number; readonly share: number; /** 0..1: how far the head is off the comb, `point` no longer asked of it: it only looks along `way` (the hands hold the body up, crawling). Default 0. */ readonly loose?: number } | null
  /**
   * Seen from the body's own eyes: once the head lies on the comb (`cheek`), the middle of the eyes having moved by `moved`, the tool goes the little that is left to put its sights on the line of the view.
   * Answers how far it went (the frames' space), for the hands to go along; null when it stays.
   */
  sighted?(moved: readonly [number, number, number]): readonly [number, number, number] | null
  /** How far the working shoulder rises for the hand to reach the body's side, 0..1. */
  readonly shrug?: number
  /** How far the shoulder of the support hand goes forward with its reach, 0..1 of the most. */
  readonly reaching?: number
  /** How much of the strap of a slung gun goes down between the arm of its side and the flank, 0..1 (`createHeldRig`'s `aside`); left out, all of it. On the back it goes down under the other arm. */
  readonly strapAside?: number
  readonly hafts: { readonly working: HeldHaft; readonly support: HeldHaft | null }
  /**
   * A tool placed on the body rather than hung on the hand (a gun at the aim, its stock in the shoulder): where the last `place` put the model, in the frames' space (the body's). The rig
   * puts the model there and both hands reach for its grips, so the arm's own limits move the hand, never the tool. Absent, the model hangs on the working wrist (a blade follows the hand).
   */
  readonly placed?: HeldAnchor
  /** The turn about the vertical a placed tool stands with, radians (a long gun's bladed stance): the body turns by minus it to put the tool on its aim (`MannequinAvatar`). */
  readonly blade?: number
  /** The tool's own motion in the hands for a step of `dt` s (a gun: the kick of `fired` rounds, the magazine change while `reloading`); the arms follow it by their IK. */
  update?(dt: number, motion: { readonly fired: number; readonly reloading: boolean; readonly guard?: 'high' | 'low' | null; readonly last?: boolean }): void
  /** The motion of a blow by name, for the hand that works the tool; opaque to the body, which hands it back to `place`. */
  motionOf(name: string): object | undefined
  /**
   * The tool placed for the share (0..1) of a blow from the frames of the shoulders (the working one first: x to its right, y up, -z the way it looks, `reach` the arm's length): what
   * the hands are asked for, in the frames' space. The same objects every call.
   */
  place(body: HoldFrame, other: HoldFrame | null, motion: object | null, share: number): HandTargets
  /** Where the working arm falls short of its grip the tool goes with the hand; else it stays where it was placed and the hand is off it (a stock at the shoulder). */
  readonly goesWithHand?: boolean
  /** Put away in its holster or on its sling, out of the hands (a gun): a body that falls keeps it there (`HeldRig.slack`). */
  readonly holstered?: boolean
  /** It hangs from its sling before the chest, out of the hand (a shield): a body that falls or goes over a wall has it on its trunk (`HeldRig.slack`). */
  readonly hung?: boolean
  /**
   * After the arms are solved: what takes the support hand from where it was asked for to where its arm left it (the body's frame). What the tool keeps in that hand (a magazine on its
   * way) goes with it instead of floating where the hand should have been.
   */
  follow?(left: HeldAnchor): void
  dispose(): void
}

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/** A tool a body can hold for an animation: how it is held and the blows it makes in that animation. */
export type ToolChoice = {
  readonly id: string
  readonly name: Names
  /** The hands it may be held in, the way it is held first (a tool made for two may be swung in one). */
  readonly hands: readonly (1 | 2)[]
  /** The blows of this tool in this animation (usually one; a shovel's dig and its fill). */
  readonly blows: readonly { readonly id: string; readonly name: Names }[]
}

export interface MannequinTools {
  /** The tools that play this animation of the catalogue (empty for an unarmed one). */
  toolsFor(animationId: string): readonly ToolChoice[]
  /** The tool in a hand, made with the host's three (the package that owns the tools does not import it). */
  create(THREE: unknown, toolId: string, side: ToolHand, hands: 1 | 2): HeldTool
}
