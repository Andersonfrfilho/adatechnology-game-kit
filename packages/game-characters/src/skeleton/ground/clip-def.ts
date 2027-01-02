import type { BodyMeasures } from '../measures'
import type { CycleGait } from './cycle-gait'
import type { GroundPostureId } from './posture-id'
import type { GROUND_SOURCES } from './sources'
import type { GroundPart } from './volume'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * The ground clips (owner, 2026-12-15): each a chain of postures of `GROUND_POSTURES` with the time between them, solved for one body. They are building blocks: an interaction
 * (push, stumble, fall, lie, get up, help up) chains them with `groundKeysOf` (its `start` and `at` continue a chain where another ended), and the mannequin area plays each one alone, from standing back to standing.
 *
 * A key names a posture, the seconds since the key before (`after`), how long the body holds it (`hold`, a static phase: the contacts touch and the centre of mass stands over the
 * support), and the parts that stay where they were in the key before (`anchor`: a foot that does not slide, the buttocks that land under where they were). Between keys the angles
 * blend (smoothstep, as every clip of the catalogue); every frame `placeGroundFrame` moves the body over the floor so the anchored parts of the transition stay where they were (a
 * blended root alone drifts them: a loaded foot slid 2.5 to 6 cm in a crouch) and puts it on the floor (`groundBody`).
 *
 * Durations: no source opened gives the time to crouch, kneel or sit down (the floor-rise studies time the whole rise: Schwickert et al. 2016, 3.7 s from lying to standing at 20 to
 * 50 years); the times of a transition here are declared estimates, at real time, and grow with age by the ratio of the older to the younger medians of that study (5.7 / 3.7 at 60
 * and over, linear from 50).
 */
export type GroundClipKey = {
  readonly posture: GroundPostureId
  /** Seconds since the key before, at the reference age (the first key: 0). */
  readonly after: number
  /** Seconds the posture is held after reaching it (a static phase). */
  readonly hold?: number
  /** The parts that stay where they were in the key before, all the way from that key to this one (a loaded foot, the buttocks): the root follows them every frame. */
  readonly anchor?: readonly GroundPart[]
  /** The caption from this key on. */
  readonly label: string
  /**
   * The transition into this key keeps the contacts the two postures share on the floor all along (its in-betweens are solved for them) but not the weight over them: a knee lands, the legs go
   * back, the body is lowered onto its chest. Like `dynamic`, the floor checks that read the weight's place and the parts that stay put do not apply to it.
   */
  readonly carried?: boolean
  /** For a carried step: the angles that move to keep the shared contacts on the floor in its in-betweens, by `joint.axis` (default: those either posture frees). Fewer keep the rest of the body on the blend of the two postures. */
  readonly track?: readonly string[]
  /** The transition into this key is not quasi-static (the weight goes over the support, as in a roll): it has no balanced in-betweens, and the floor checks that read the weight's place and the parts that stay put do not apply to it (the body must rest on the floor in every frame). */
  readonly dynamic?: boolean
  /**
   * The transition into this key rolls the body over the floor about this axis of the pelvis (`flexion`: forward, `lateralFlexion` and `twist`: sideways), dynamic too. A forward roll's keys
   * go over the floor by the height of the centre of mass times the turn; a sideways roll gets an in-between key every `ROLL_STEP` degrees, each placed so the point of the body on the
   * floor does not slide (`rollKeys`).
   */
  readonly roll?: 'flexion' | 'lateralFlexion' | 'twist'
  /** The body goes back to the place the clip started at on the way into this key (a loop of a roll, which travels): at a walking pace, standing, nothing else about it changes. */
  readonly returns?: boolean
  /** The body passes through this key without stopping (the keys of a roll between its first and its last). */
  readonly through?: boolean
  /**
   * A dynamic step into this key turns the body over on the floor, lying at both ends: it rolls over the parts it rests on instead of turning about its root (`turnOver` in `groundKeysOf`).
   * Only the turn over onto the hands and knees (`overToFours`) asks for it: every other clip keeps the placing it had (the log roll's arms going onto the chest went through it before).
   */
  readonly turnsOver?: boolean
}

export type GroundClipDef = {
  readonly id: string
  readonly name: Names
  readonly sources: readonly (keyof typeof GROUND_SOURCES)[]
  /** The keys for a body (the strategy may depend on it). */
  keys(m: BodyMeasures): readonly GroundClipKey[]
  /** The clip plays once instead of looping (a transition: it starts and ends in different postures). Default: it loops. */
  readonly loop?: boolean
  /** The first key starts where the last key of this clip (by id) ends, root and all: a clip that continues another (getting up from where lying down ended). */
  readonly startsWhere?: string
}

/** A cycle of the floor: a gait of four limbs (`crawl.ts`) or a breath, made around one posture and looping. */
export type GroundCycleDef = {
  readonly id: string
  readonly name: Names
  readonly sources: readonly (keyof typeof GROUND_SOURCES)[]
  readonly posture: GroundPostureId
  /** The clip it goes on from: the body breathes where that one left it (default `lie_down`). */
  readonly after?: string
  /** The gait (a crawl); a cycle without one is the breath of its posture. */
  readonly gait?: CycleGait
}
