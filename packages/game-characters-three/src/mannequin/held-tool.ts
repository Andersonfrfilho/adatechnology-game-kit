import type { HandTargets, HoldFrame, ToolHand } from '@adatechnology/game-contracts'
import type { THREE_NS } from '../three'

/**
 * What the mannequin asks of a tool in its hand (PR 4 of the animation plan), written so the package that draws the tool (`game-weapons-three`: `createMannequinTools`) fits it
 * without this package importing it: the model, where each hand closes on it, how it is placed from the shoulders through a blow, and the motion of the blow.
 */
export type HeldHaft = { readonly along: number; readonly depth: number; readonly half: number }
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
  readonly hafts: { readonly working: HeldHaft; readonly support: HeldHaft | null }
  /**
   * A tool placed on the body rather than hung on the hand (a gun at the aim, its stock in the shoulder): where the last `place` put the model, in the frames' space (the body's). The rig
   * puts the model there and both hands reach for its grips, so the arm's own limits move the hand, never the tool. Absent, the model hangs on the working wrist (a blade follows the hand).
   */
  readonly placed?: HeldAnchor
  /** The turn about the vertical a placed tool stands with, radians (a long gun's bladed stance): the body turns by minus it to put the tool on its aim (`MannequinAvatar`). */
  readonly blade?: number
  /** The tool's own motion in the hands for a step of `dt` s (a gun: the kick of `fired` rounds, the magazine change while `reloading`); the arms follow it by their IK. */
  update?(dt: number, motion: { readonly fired: number; readonly reloading: boolean }): void
  /** The motion of a blow by name, for the hand that works the tool; opaque to the body, which hands it back to `place`. */
  motionOf(name: string): object | undefined
  /**
   * The tool placed for the share (0..1) of a blow from the frames of the shoulders (the working one first: x to its right, y up, -z the way it looks, `reach` the arm's length): what
   * the hands are asked for, in the frames' space. The same objects every call.
   */
  place(body: HoldFrame, other: HoldFrame | null, motion: object | null, share: number): HandTargets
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
