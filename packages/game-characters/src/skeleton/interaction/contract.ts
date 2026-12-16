import type { SequenceKey } from '../demo-sequences'
import type { Skeleton } from '../skeleton'

/**
 * The contract of an interaction between bodies (owner, 2026-12-15: "precisamos da opção de interação entre os personagens"). An interaction is DATA: who takes part (roles),
 * how far apart they stand (a formation and a distance), what each body does on its own (gesture keys, in the skeleton's own key format), and where the bodies meet
 * (contacts, solved by inverse kinematics against the partner's posed body, so the hands meet whatever the two bodies' heights) and where they look (gaze). `stageInteraction`
 * turns it into one ordinary animation per body; `checkInteraction` runs any declared interaction over any set of bodies and both roles and says what broke. A new
 * interaction plugs into both by declaring itself here; nothing else changes.
 *
 * Built for more than two bodies and for physical interactions later (frente-boneco.md, "Mapa de interações"): the roles are a list (the formation is a ring, F-formation,
 * Kendon 1990, of any size), a contact names the two participants by index, and `kind` separates the social interactions of this PR from the physical ones (bump, push, knock
 * down, help up, defence) that will carry the balance states of game-crowd (`BALANCE`: STANDING, STAGGERING, FALLEN, GETTING_UP, THROWN). Every body of a social interaction
 * stays `standing`: its feet planted and its centre of mass over them, which the check verifies.
 */
export type Names = Readonly<Record<'en' | 'pt-BR', string>>
export type HandSide = 'left' | 'right'

/** The balance a participant keeps through the interaction, named as game-crowd's `BALANCE` (lower case): social interactions keep `standing`. */
export type InteractionBalance = 'standing' | 'staggering' | 'fallen' | 'getting_up' | 'thrown'

/**
 * The phases of a contact or an aim, seconds from the start: the hand leaves its gesture at `reach`, is on the target from `hold` to `release`, and is back on the gesture's own path
 * at `end`. Between them the target blends in and out (smoothstep).
 */
export type PhaseWindow = { readonly reach: number; readonly hold: number; readonly release: number; readonly end: number }

/** How far apart the bodies stand (between their own vertical axes). */
export type InteractionDistance =
  /** A proxemic distance, metres (Hall 1966), never closer than the two bodies' front profiles touching. */
  | { readonly kind: 'proxemic'; readonly metres: number }
  /** As far as the hands of the first `meet` contact reach at their gesture's bend: the hands meet half way. */
  | { readonly kind: 'reach' }
  /** The front profiles (torso, neck, head) touch, plus `gap` metres: an embrace. */
  | { readonly kind: 'touching'; readonly gap: number }

/** The hands of two participants meet palm to palm half way between them (a handshake; later a high five or a fist bump), at the mean height of their elbows plus `lift`. */
export type MeetContact = {
  readonly kind: 'meet'
  readonly who: readonly [number, number]
  readonly hands: readonly [HandSide, HandSide]
  readonly window: PhaseWindow
  /** Metres above the mean elbow height of the two bodies at rest. */
  readonly lift: number
  /**
   * Degrees the fingers point below the horizontal. A handshake's hands cross like an X seen from the side, the webs between thumb and index meeting: each hand's fingers go
   * down past the other hand and close under its wrist, never through it (a palm-to-palm clap would be 0).
   */
  readonly tilt: number
  /** The held hands move up and down together (a handshake's pumps): amplitude metres, period seconds. */
  readonly pump?: { readonly amplitude: number; readonly period: number }
}

/**
 * A hand of one participant rests flat on the partner's back (an embrace; later a pat on the shoulder). `level` is where: `upper` the shoulder blades, `middle` the lower ribs,
 * `overUnder` the arms by the two heights (S11 of the catalogue): near in height criss-cross, each right arm over the partner's shoulder onto the upper back and each left arm
 * under the partner's arm onto the lower ribs; far apart in height neck-waist, the taller one's hands over the shoulders on the top of the shoulder blades, the shorter one's
 * around the waist. `across` is the share of the back's half breadth from the spine, on the hand's own side.
 */
export type PlaceContact = {
  readonly kind: 'place'
  readonly who: number
  readonly on: number
  readonly hand: HandSide
  readonly window: PhaseWindow
  readonly level: 'upper' | 'middle' | 'overUnder'
  readonly across: number
}

/**
 * A hand held at a point of the body's own space with no partner surface (a wave: the hand up by the head, the palm to the partner, swaying). The palm centre goes to the
 * hand's shoulder plus `side` (outward), `up` and `forward`, as fractions of the body's own arm (upper arm plus forearm: a child's short arm is never asked for a spot beyond its reach); the fingers point up and the palm faces the partner; `sway` moves it side to side (amplitude as a fraction of the arm,
 * period seconds) and rolls it by `roll` degrees.
 */
export type AimContact = {
  readonly kind: 'aim'
  readonly who: number
  readonly toward: number
  readonly hand: HandSide
  readonly window: PhaseWindow
  readonly side: number
  readonly up: number
  readonly forward: number
  readonly sway?: { readonly amplitude: number; readonly period: number; readonly roll: number }
}

export type InteractionContact = MeetContact | PlaceContact | AimContact

/** A participant looks at the partner's eyes over these spans (seconds, eased in and out over `ease`), the neck and the head sharing the turn. */
export type InteractionGaze = { readonly who: number; readonly at: number; readonly spans: readonly (readonly [number, number])[]; readonly ease: number }

/** What a body of a role does on its own: its keys for the whole duration, made for this body against its partner (a taller body bends to a child). */
export type InteractionRole = {
  readonly id: string
  readonly name: Names
  keys(self: Skeleton, partner: Skeleton): readonly SequenceKey[]
}

/** A phase of the interaction as the check reads it: from `from` to `to` seconds, with its caption. */
export type InteractionPhase = { readonly id: string; readonly from: number; readonly to: number; readonly name: Names }

export type BodyInteraction = {
  readonly id: string
  readonly name: Names
  readonly kind: 'social' | 'physical'
  /** Where the timing, the distance and the contacts come from. */
  readonly sources: readonly string[]
  readonly duration: number
  readonly roles: readonly InteractionRole[]
  readonly distance: InteractionDistance
  readonly contacts: readonly InteractionContact[]
  readonly gaze: readonly InteractionGaze[]
  readonly phases: readonly InteractionPhase[]
  /** The balance every participant keeps (social: `standing`). */
  readonly balance: InteractionBalance
  readonly captions: Readonly<Record<string, Names>>
}
