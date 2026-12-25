import { BODY_ANIMATIONS, DEFAULT_SKILL, composeStrikes } from '../animation-catalogue'
import type { SkillLevel } from '../animation-catalogue'
import duelTiming from '../clips/duel-timing.json'
import { DEFENCE_READING } from '../defence-read'
import { compileSequence, samplePose } from '../demo-sequences'
import type { SequenceKey } from '../demo-sequences'
import { handedAnimationOf, mirrorKeysOf } from '../handedness'
import type { Side } from '../joints'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../skeleton'
import type { Skeleton } from '../skeleton'
import { centreOfMass, outsideHull, solePointsOf } from './check'
import type { BodyInteraction, FootStep, HandSide, InteractionRole, Names, RoleFeet, StrikeContact, StrikeTarget } from './contract'
import { createReachSolver } from './reach'
import type { ReachPoint } from './reach'
import { bodyShellOf, depthIn, frontPoint, headPoint } from './shell'
import { STRIKE_HEAD_TARGETS, handGeometryOf, handTargets, slotNamesOf, strikeTrunkHeightOf } from './stage'

/**
 * A duel between two bodies (owner, 2026-12-15: "não vi iterações de lutas"): body A throws a strike of the catalogue at body B, and B answers with a defence:
 * - `receive`: B takes it. The head (or the trunk) recoils along the strike's line by the strike's energy times A's mass over B's, then B staggers (`BALANCE` STAGGERING of
 *   game-crowd): its rear foot steps back, the front one follows, it comes back to the guard and steps in again to where it stood.
 * - `block`: B covers the line with the hand on the strike's side (the jab's and the cross's glove in front of the face, the hook's forearm against the temple, the
 *   uppercut's glove under the chin), in place by the contact; the fist lands on the glove or the forearm, never the face.
 * - `dodge`: B takes the head off the line, the dodge fitting the strike: a slip to the outside of a jab or a cross, a duck under a hook, a pull back from an uppercut; the fist
 *   goes where the head was and misses it by `DODGE_MARGIN`.
 * - `auto`: the dodge when B can be in place before the contact, else the block when it can, else B takes it (`clips/duel-timing.json`).
 * B starts to answer a reaction time after A's set-up begins (the first thing it can see), as long as its skill gives; the attack plays at its measured phases. The bodies
 * stand at the strike's reach (the attacker's arm at the contact, a little short of straight, to the target on the partner); a face out of the attacker's reach (a child and a
 * tall adult) is struck on the trunk. Both bodies stand in the fighting guard and keep their feet where they stood, or where their declared steps put them: the legs are solved
 * under every sample (`plantFeet`), the centre of mass held over the feet outside the declared off-balance spans. Everything here is data for `stageInteraction` and
 * `checkInteraction`: a duel is checked over the grid of bodies like any interaction.
 */
export type DuelDefence = 'receive' | 'block' | 'dodge'
/**
 * What the defender stands in before the strike: `guard` (the duel's own, two fighters with their hands up) or `relaxed` (someone standing about, taking the hit from the rest pose,
 * hands down: the strike's reaction alone). Only taking the hit is relaxed: a block raises the forearms and a dodge turns the trunk with the arms in the guard's place (from hands down
 * the wrist went 4 cm into the trunk), so both keep the guard.
 */
export type DuelStance = 'guard' | 'relaxed'
/** Which side leads in each fighter's guard (`L` orthodox, the default; `R` southpaw: the guard and the strike in the mirror). */
export type DuelLeads = { readonly attacker?: Side; readonly defender?: Side }
export type DuelDefenceChoice = DuelDefence | 'auto'
/** The strikes a duel throws: the fist strikes of the catalogue that play from the guard. */
export const DUEL_ATTACKS: readonly string[] = ['jab', 'punch_right', 'hook', 'uppercut', 'shove_two_hands']
export const DUEL_DEFENCES: readonly DuelDefenceChoice[] = ['receive', 'block', 'dodge', 'auto']
export const DUEL_DEFENCE_NAMES: Readonly<Record<DuelDefenceChoice, Names>> = {
  receive: { en: 'take the hit', 'pt-BR': 'receber' },
  block: { en: 'block', 'pt-BR': 'bloquear' },
  dodge: { en: 'dodge', 'pt-BR': 'esquivar' },
  auto: { en: 'auto', 'pt-BR': 'auto' },
}
/** The id of the duel in the interactions selector. */
export const DUEL_ID = 'duel'
export const DUEL_NAME: Names = { en: 'Fight', 'pt-BR': 'Luta' }

/** Where each strike lands and how it is dodged (the target on the head: the face for the straights, the jaw's side for the hook, the chin from below for the uppercut). */
/** The block of each target: the glove in front of the face, the forearm against the temple, the glove under the chin. */
const BLOCK_AT: Readonly<Record<StrikeTarget, GloveAt>> = { face: 'high', jaw: 'earmuff', chin: 'catch', chest: 'low' }
const STRIKE_OF: Readonly<Record<string, { readonly target: StrikeTarget; readonly dodge: 'slip' | 'duck' | 'pull'; readonly block: 'glove' | 'forearm' }>> = {
  jab: { target: 'face', dodge: 'slip', block: 'glove' },
  punch_right: { target: 'face', dodge: 'slip', block: 'glove' },
  hook: { target: 'jaw', dodge: 'duck', block: 'forearm' },
  uppercut: { target: 'chin', dodge: 'pull', block: 'glove' },
  // the shove: both palms on the chest; braced against with both forearms up in front of it, or leaned back out of it
  shove_two_hands: { target: 'chest', dodge: 'pull', block: 'forearm' },
}
/** The strikes thrown with both hands at once, palms first (each hand a contact of its own). */
const TWO_HANDED: ReadonlySet<string> = new Set(['shove_two_hands'])

type Timing = { readonly ms: number }
const REACTION = duelTiming.reaction as Readonly<Record<SkillLevel, Timing>>
const MOVE = duelTiming.move as Readonly<Record<'block' | 'dodge', Timing>>
const ENERGY = duelTiming.energy as unknown as Readonly<Record<string, number>>

/** The seconds a defender of `skill` takes to start answering a strike (`clips/duel-timing.json`: the first thing it sees is the set-up). */
export const duelReactionOf = (skill: SkillLevel): number => DEFENCE_READING[skill].reaction
/** The seconds a defence takes to be in place once it starts (`clips/duel-timing.json`). */
export const duelMoveOf = (defence: 'block' | 'dodge'): number => MOVE[defence].ms / 1000
/** Where `attack` lands (`face`, `jaw`, `chin`, `chest`), how it is dodged (`slip`, `duck`, `pull`) and blocked (`glove`, `forearm`), or undefined for a strike the duel does not throw. */
export const strikeKindOf = (attack: string): { readonly target: StrikeTarget; readonly dodge: 'slip' | 'duck' | 'pull'; readonly block: 'glove' | 'forearm' } | undefined => STRIKE_OF[attack]

/** The guard before the set-up, seconds (declared: one breath of the guard idle, so the duel starts on the guard and shows it). */
const LEAD = 0.5
/** A dodged fist's skin keeps this far off the head through the whole strike, metres (declared: a slip that leaves the fist brushing the head is not a dodge). */
export const DODGE_MARGIN = 0.03
/**
 * The recoil: the fist drives the head (or the trunk) through the contact, the fist following it, as far as `RECOIL_DRIVEN` of the whole recoil (the arm reaches on only so far);
 * once the fist leaves (its way back) the head carries on to the whole recoil in `RECOIL_CARRY` seconds, and the neck brings it back, gone `RECOIL_END` seconds after the
 * contact (declared estimates).
 */
const RECOIL_DRIVEN = 0.5
const RECOIL_CARRY = 0.08
const RECOIL_END = 0.6
const recoilAt = (t: number, phases: StrikePhases): number => {
  if (t <= phases.contact || t >= phases.contact + RECOIL_END) return 0
  if (t <= phases.retraction) return RECOIL_DRIVEN * smooth((t - phases.contact) / (phases.retraction - phases.contact))
  const peak = phases.retraction + RECOIL_CARRY
  if (t <= peak) return RECOIL_DRIVEN + (1 - RECOIL_DRIVEN) * smooth((t - phases.retraction) / RECOIL_CARRY)
  return 1 - smooth((t - peak) / (phases.contact + RECOIL_END - peak))
}
/**
 * How the push of a landed strike scales with the bodies: by the attacker's mass over the defender's, between these shares (declared: a strike's effective mass is a share of
 * the attacker's, the head's and trunk's answer goes as the defender's), times the strike's energy (`clips/duel-timing.json`).
 */
const MASS_SHARE = { min: 0.35, max: 1.6 } as const
/** A landed strike makes the body step back when its push is at least this share (declared), by this many metres a unit of push, at most `STAGGER_MAX` metres (declared). */
const STAGGER_FROM = 0.45
const STAGGER_PER_PUSH = 0.16
const STAGGER_MAX = 0.24
/** The stagger: the rear foot steps back from `rear[0]` to `rear[1]` after the contact, the front foot follows; the guard comes back; the body steps in again (seconds, declared). */
const STAGGER = { rear: [0.1, 0.38], front: [0.38, 0.66], settle: 0.95, inFront: [1.0, 1.28], inRear: [1.28, 1.56], end: 1.75 } as const
/** The share of the stagger's step a relaxed defender takes (declared: from straight legs, a shorter shuffle that the legs reach). */
const RELAXED_STEP = 0.45
/** After a block or a dodge the body is back in the guard this long after the attack is (declared). */
const RECOVER = 0.3
/** The duel ends this long after the attacker is back in its guard (declared: a breath of the guard). */
const TAIL = 0.45
/** How high a stepping foot lifts at the middle of its step, metres (declared: a shuffle, the sole clears the floor). */
const STEP_LIFT = 0.04

/** The recoil of a landed strike, degrees per unit of push, by where it lands (declared estimates: the head snaps along the blow, the trunk follows a little). */
const RECOIL: Readonly<Record<StrikeTarget | 'trunk', Readonly<Record<string, number>>>> = {
  // straight to the face: the head and the trunk go back
  face: { 'neck.flexion': -18, 'head.flexion': -8, 'thoracic.flexion': -5, 'lumbar.flexion': -3 },
  // hook to the jaw: the face turns away from the fist and the head tips away (signs: `away`, filled per body)
  jaw: { 'neck.twist': 24, 'head.twist': 10, 'neck.lateralFlexion': 10, 'thoracic.twist': 6 },
  // uppercut under the chin: the head goes up and back
  chin: { 'neck.flexion': -20, 'head.flexion': -12, 'thoracic.flexion': -6 },
  // a shove on the chest (owner, 2026-12-20: "melhorar a animação dele tomando empurrão"): the trunk goes well back and the pelvis tips with it, the head lags forward over it, and the arms fly
  // out and up for balance (the weight of the push, over `scale`, and the feet that stagger: `STAGGER`)
  chest: { 'pelvis.flexion': -4, 'lumbar.flexion': -12, 'thoracic.flexion': -10, 'neck.flexion': 14, 'shoulder.flexion': 22, 'shoulder.abduction': 38, 'elbow.flexion': 22 },
  // to the trunk: the body folds around the blow
  trunk: { 'lumbar.flexion': 10, 'thoracic.flexion': 8, 'neck.flexion': 6 },
}
/** The dodges, degrees (declared estimates from boxing's slip, bob and pull back): `side` angles turn toward the dodge's side (signs filled per body). */
const DODGE: Readonly<Record<'slip' | 'duck' | 'pull', { readonly angles: Readonly<Record<string, number>>; readonly side: readonly string[]; readonly root: readonly [number, number] }>> = {
  // the slip: the trunk bends and turns to the side, the knees give a little, the weight goes over the front leg's side
  slip: {
    angles: { 'lumbar.lateralFlexion': 10, 'thoracic.lateralFlexion': 13, 'neck.lateralFlexion': 8, 'thoracic.twist': 10, 'hipL.flexion': 8, 'hipR.flexion': 8, 'kneeL.flexion': 12, 'kneeR.flexion': 12 },
    side: ['lumbar.lateralFlexion', 'thoracic.lateralFlexion', 'neck.lateralFlexion', 'thoracic.twist'],
    root: [0.05, 0],
  },
  // the duck (bob and weave): the knees bend deep and the hips go back under a trunk that stays nearly upright (it drops under the fist, not into the partner), the eyes on the partner
  // The hips go back 14 cm: with less, the knees' bend is asked of the planted rear ankle's dorsiflexion, which ends first, the pelvis stops high and the head stays in the hook's line
  duck: {
    angles: { 'hipL.flexion': 40, 'hipR.flexion': 40, 'kneeL.flexion': 60, 'kneeR.flexion': 60, 'ankleL.dorsiflexion': 15, 'ankleR.dorsiflexion': 15, 'lumbar.flexion': 6, 'thoracic.flexion': 4, 'neck.flexion': -6 },
    side: [],
    root: [0, -0.14],
  },
  // the pull back: the trunk and the head lean back over the rear leg, which bends
  pull: {
    angles: { 'lumbar.flexion': -12, 'thoracic.flexion': -10, 'neck.flexion': -10, 'head.flexion': -6 },
    side: [],
    root: [0, -0.08],
  },
}

type Angles = Record<string, number>
const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
/** 0 before `from`, eased up to 1 at `full`, 1 until `hold`, eased down to 0 at `back`. */
const envelope = (t: number, from: number, full: number, hold: number, back: number): number =>
  t <= from || t >= back ? 0 : t < full ? smooth((t - from) / (full - from)) : t <= hold ? 1 : 1 - smooth((t - hold) / (back - hold))
const round = (t: number): number => Math.round(t * 1e6) / 1e6

// ---- the attack: the strike at its phases, from a breath of guard to the guard again ---------------------------------------------------------------------------------

const GUARD = BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')!
/** The guard idle's keys tiled from `from` to `to` seconds (the idle's own clock starting at `from`). */
const guardKeys = (from: number, to: number, lead: Side = 'L'): SequenceKey[] => {
  const keys: SequenceKey[] = []
  const guard = handedAnimationOf(GUARD, lead)
  const period = guard.duration
  for (let start = from; start < to + 1e-9; start += period) {
    for (const k of guard.keys) {
      const t = round(start + k.t)
      if (t > to + 1e-9 || (keys.length > 0 && t <= keys[keys.length - 1]!.t + 1e-9)) continue
      keys.push({ ...k, t, label: undefined })
    }
  }
  if (keys[keys.length - 1]!.t < to - 1e-9) keys.push({ ...guard.keys[0]!, t: round(to), label: undefined })
  return keys
}

/** The phases of a strike in the duel's clock, seconds. */
export type StrikePhases = { readonly setup: number; readonly drive: number; readonly throw: number; readonly contact: number; readonly retraction: number; readonly guard: number }
/** The attack's keys (a breath of guard, the strike, the guard to the end) and its phases. */
const attackOf = (attack: string, skill: SkillLevel, duration: number, lead: Side = 'L'): { keys: SequenceKey[]; phases: StrikePhases } => {
  const orthodox = composeStrikes([attack], skill)
  // a southpaw's attack is the orthodox one in the mirror (`handedness.ts`): the other hand throws it, from the other guard
  const composed = lead === 'L' ? orthodox : { ...orthodox, keys: mirrorKeysOf(orthodox.keys) }
  const setup = composed.keys.find((k) => k.label === 'setup')!.t
  const start = setup - LEAD
  let first = 0
  while (first + 1 < composed.keys.length && composed.keys[first + 1]!.t <= start + 1e-9) first++
  const keys: SequenceKey[] = [{ ...composed.keys[first]!, t: 0, label: 'guard' }]
  for (let k = first + 1; k < composed.keys.length; k++) keys.push({ ...composed.keys[k]!, t: round(composed.keys[k]!.t - start) })
  const at = (label: string): number => keys.find((k) => k.label === label)!.t
  const phases = { setup: at('setup'), drive: at('drive'), throw: at('throw'), contact: at('contact'), retraction: at('retraction'), guard: keys[keys.length - 1]!.t }
  const tail = guardKeys(phases.guard, duration, lead)
  keys.push(...tail.slice(1))
  return { keys, phases }
}

/** The phases of `attack` at `skill` in the duel's clock (the duel's own timing reads them). */
export const strikePhasesOf = (attack: string, skill: SkillLevel = DEFAULT_SKILL): StrikePhases => attackOf(attack, skill, 10).phases

/** The hand that strikes: the arm whose angles (clavicle, shoulder, elbow) change most from the throw to the contact in the attack's keys (the clip's, the same in every body). */
const strikingHandOf = (keys: readonly SequenceKey[], phases: StrikePhases): HandSide => {
  const at = (t: number): SequenceKey => keys.find((k) => Math.abs(k.t - t) < 1e-9)!
  const a = at(phases.throw).angles
  const b = at(phases.contact).angles
  const change = (s: 'L' | 'R'): number => {
    let sum = 0
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) if (/^(clavicle|shoulder|elbow)[LR]\./.test(name) && name.includes(`${s}.`)) sum += Math.abs((b[name] ?? 0) - (a[name] ?? 0))
    return sum
  }
  return change('L') > change('R') ? 'left' : 'right'
}

/** The foot behind in the guard: the ankle nearer the back (−z) in the guard's first pose. */
const rearFootOf = (self: Skeleton, lead: Side = 'L'): HandSide => {
  const compiled = compileSequence(self, handedAnimationOf(GUARD, lead))
  const pose = createPose(self)
  const posed = createPosedSkeleton(self)
  samplePose(compiled, 0, pose)
  poseSkeleton(self, pose, posed)
  const l = self.index.get('ankleL')!
  const r = self.index.get('ankleR')!
  return posed.position[l * 3 + 2]! < posed.position[r * 3 + 2]! ? 'left' : 'right'
}

// ---- the feet: the legs solved under every sample, so the feet stay where they stood or where their steps put them ---------------------------------------------------

/** Samples a second the legs are solved at (declared: between two, the keys interpolate; the check reads at 24 a second). */
const PLANT_RATE = 30
const LEG_SLOTS = (s: 'L' | 'R'): string[] => [`hip${s}.flexion`, `hip${s}.abduction`, `hip${s}.internalRotation`, `knee${s}.flexion`, `ankle${s}.dorsiflexion`, `ankle${s}.inversion`]
/** The points that hold a foot: the ankle, the ball of the foot and a point 4 cm to its side, all carried by the ankle. */
const footPoints = (self: Skeleton, s: 'L' | 'R'): ReachPoint[] => {
  const ref = (id: string): [number, number, number] => {
    const j = self.index.get(id)!
    return [self.reference[j * 3]!, self.reference[j * 3 + 1]!, self.reference[j * 3 + 2]!]
  }
  const ankle = ref(`ankle${s}`)
  const ball = ref(`toes${s}`)
  return [
    { joint: `ankle${s}`, at: ankle },
    { joint: `ankle${s}`, at: ball },
    { joint: `ankle${s}`, at: [ankle[0] + (s === 'L' ? 0.04 : -0.04), ankle[1], ankle[2]] },
  ]
}

/**
 * The keys of a body whose pose at `t` is `poseAt`, with the legs solved under every sample (`PLANT_RATE` a second and every time of `times`) so each foot stands where it
 * stood at 0 s, moved by its finished `steps`, and along each step (lifted `STEP_LIFT` at its middle) while it steps; outside `offBalance`, and with both feet down, the
 * pelvis is moved over the feet when the centre of mass would leave them. Labels from `labels` are kept at their times.
 */
const plantFeet = (
  self: Skeleton,
  duration: number,
  poseAt: (t: number, pose: Float64Array) => number,
  labels: readonly SequenceKey[],
  steps: readonly FootStep[],
  offBalance: readonly (readonly [number, number])[],
  at?: { readonly times: readonly number[]; readonly last: Float64Array },
): SequenceKey[] => {
  const points = [...footPoints(self, 'L'), ...footPoints(self, 'R')]
  const solver = createReachSolver(self, [...LEG_SLOTS('L'), ...LEG_SLOTS('R')], points)
  const pose = createPose(self)
  const rest = createPose(self)
  const posed = createPosedSkeleton(self)
  const start = new Float64Array(points.length * 3)
  const targets = new Float64Array(points.length * 3)
  // the ankle and the ball hold the foot; the point to its side, less (the subtalar joint turns the foot only 5 degrees: a pelvis that tilts rolls the foot a little on its edge)
  const weights = Float64Array.from(points.map((_, k) => (k % 3 === 2 ? 0.3 : 1)))
  const com = new Float64Array(3)
  const delta = new Float64Array(self.poseSize)
  const names = slotNamesOf(self)
  // the body as it stands on the floor (a pose's root height is where its lowest sole point rests on it): a knee that bends lowers the pelvis, it does not lift the foot
  const grounded = (target: Float64Array): void => {
    poseSkeleton(self, target, posed)
    target[1] = posed.angles[1]!
  }
  poseAt(0, pose)
  grounded(pose)
  solver.pointsOf(pose, start)
  // the soles on the floor as the body stands at the start: the support the weight is kept over is where the feet are planted (moved by their steps), not where a leg
  // that cannot hold its foot would carry it
  poseSkeleton(self, pose, posed)
  const soles = (['left', 'right'] as const).map((foot) => solePointsOf(self, posed, foot))
  const shift = [new Float64Array(2), new Float64Array(2)]
  const times = new Set<number>()
  const samples = Math.ceil(duration * PLANT_RATE)
  for (let k = 0; k <= samples; k++) times.add(round((k / samples) * duration))
  for (const key of labels) times.add(round(key.t))
  for (const step of steps) for (const t of [step.from, step.to]) times.add(round(t))
  const sorted = at ? at.times : [...times].filter((t) => t >= 0 && t <= duration).sort((a, b) => a - b)
  const keys: SequenceKey[] = []
  for (const t of sorted) {
    const lids = poseAt(t, rest)
    grounded(rest)
    pose.set(rest)
    for (let s = 3; s < pose.length; s++) pose[s] = pose[s]! + delta[s]!
    let lifted = false
    for (let foot = 0; foot < 2; foot++) {
      const side: HandSide = foot === 0 ? 'left' : 'right'
      let dx = 0
      let dz = 0
      let lift = 0
      for (const step of steps) {
        if (step.foot !== side) continue
        const u = t >= step.to ? 1 : t <= step.from ? 0 : (t - step.from) / (step.to - step.from)
        dx += step.by[0] * smooth(u)
        dz += step.by[1] * smooth(u)
        if (u > 0 && u < 1) {
          lift = Math.max(lift, STEP_LIFT * Math.sin(Math.PI * u))
          lifted = true
        }
      }
      shift[foot]![0] = dx
      shift[foot]![1] = dz
      for (let p = foot * 3; p < foot * 3 + 3; p++) {
        targets[p * 3] = start[p * 3]! + dx
        targets[p * 3 + 1] = start[p * 3 + 1]! + lift
        targets[p * 3 + 2] = start[p * 3 + 2]! + dz
      }
    }
    solver.solve(pose, targets, weights, rest, undefined, 40)
    // the weight over the feet: the pelvis moves toward the middle of the support while the centre of mass is outside it
    if (!lifted && !offBalance.some(([from, to]) => t >= from && t <= to)) {
      for (let pass = 0; pass < 4; pass++) {
        poseSkeleton(self, pose, posed)
        centreOfMass(self, posed, com)
        const support = soles.flatMap((points, foot) => points.map(([x, z]): [number, number] => [x + shift[foot]![0]!, z + shift[foot]![1]!]))
        const outside = outsideHull(support, com[0]!, com[2]!)
        if (outside <= 0) break
        let cx = 0
        let cz = 0
        for (const [x, z] of support) {
          cx += x
          cz += z
        }
        cx /= support.length
        cz /= support.length
        const l = Math.hypot(cx - com[0]!, cz - com[2]!)
        const move = Math.min(l, outside + 0.004)
        pose[0] = pose[0]! + ((cx - com[0]!) / l) * move
        pose[2] = pose[2]! + ((cz - com[2]!) / l) * move
        solver.solve(pose, targets, weights, rest, undefined, 20)
      }
    }
    // the angles the joints take (an angle added on top of the guard may pass its range by a little: the key holds what the body plays)
    poseSkeleton(self, pose, posed)
    for (let s = 3; s < pose.length; s++) pose[s] = posed.angles[s]!
    for (let s = 3; s < pose.length; s++) delta[s] = pose[s]! - rest[s]!
    const angles: Angles = {}
    for (let s = 3; s < pose.length; s++) if (Math.abs(pose[s]!) > 1e-6) angles[names[s]!] = Math.round(pose[s]! * 1e4) / 1e4
    const label = labels.find((key) => Math.abs(key.t - t) < 1e-6 && key.label !== undefined)?.label
    keys.push({ t, angles, root: [pose[0]!, pose[1]!, pose[2]!], lids, ...(label !== undefined ? { label } : {}) })
  }
  at?.last.set(pose)
  return keys
}

/** The attack's keys with the feet planted, for a body (made once per body, attack and skill: every pair of a grid strikes with the same body many times). */
const ATTACKS = new WeakMap<Skeleton, Map<string, { keys: SequenceKey[]; phases: StrikePhases; hand: HandSide }>>()
const plantedAttackOf = (self: Skeleton, attack: string, skill: SkillLevel, duration: number, lead: Side = 'L') => {
  let byBody = ATTACKS.get(self)
  if (!byBody) ATTACKS.set(self, (byBody = new Map()))
  const id = `${attack}|${skill}|${duration}|${lead}`
  const known = byBody.get(id)
  if (known) return known
  const { keys, phases } = attackOf(attack, skill, duration, lead)
  const compiled = compileSequence(self, { id: `duel.${attack}`, name: DUEL_NAME, duration, keys })
  const hand = strikingHandOf(keys, phases)
  const planted = { keys: plantFeet(self, duration, (t, pose) => samplePose(compiled, t, pose), keys, [], []), phases, hand }
  byBody.set(id, planted)
  return planted
}

// ---- the defence --------------------------------------------------------------------------------------------------------------------------------------------------------

/** The sign that makes `slot` move the head toward the body's left (+x), or turn the face to it (`turn`), on this skeleton (the angle conventions are the joints'). */
const leftwardSign = (self: Skeleton, name: string, turn: boolean): number => {
  const pose = createPose(self)
  const posed = createPosedSkeleton(self)
  const [joint, axis] = name.split('.') as [string, string]
  const eyeL = self.index.get('eyeL')!
  const eyeR = self.index.get('eyeR')!
  const head = self.index.get('head')!
  const read = (): number => {
    poseSkeleton(self, pose, posed)
    // a turn: where the eyes' middle goes relative to the head joint; a bend: where the head goes
    const p = posed.position
    return turn ? (p[eyeL * 3]! + p[eyeR * 3]!) / 2 - p[head * 3]! : p[head * 3]!
  }
  const before = read()
  pose[poseSlot(self, joint, axis)] = 10
  return read() >= before ? 1 : -1
}

/** The hand's three points (palm, knuckle, a point out of the palm) carried by its wrist, as the staging's. */
const handPointsOf = (self: Skeleton, side: HandSide): ReachPoint[] => {
  const hand = handGeometryOf(self, side)
  const wrist = side === 'left' ? 'wristL' : 'wristR'
  return [
    { joint: wrist, at: hand.palm },
    { joint: wrist, at: hand.knuckle },
    { joint: wrist, at: hand.normal },
  ]
}
const ARM = (s: 'L' | 'R'): string[] => [`clavicle${s}.elevation`, `clavicle${s}.protraction`, `shoulder${s}.flexion`, `shoulder${s}.abduction`, `shoulder${s}.internalRotation`, `elbow${s}.flexion`, `forearm${s}.pronation`, `wrist${s}.flexion`, `wrist${s}.radialDeviation`]

/**
 * Where a glove goes, on the body's own head (or chest), for a block or an open guard: `high` in front of the face on the strike's side (the jab's and the cross's block), `earmuff`
 * against the side of the head (the hook's), `catch` flat under the chin (the uppercut's), `open` beside the cheek on the hand's own side (a guard that lets the strike through),
 * `low` in front of the chest on the hand's own side (a guard dropped under a hook), `body` in front of the trunk at the height a fist that does not reach the face is thrown at
 * (`strikeTrunkHeightOf`: a child's punch at an adult). `side` is the side the strike comes from (+1 the body's left).
 */
type GloveAt = 'high' | 'earmuff' | 'catch' | 'open' | 'low' | 'body'
/** How far the wrist of a hand that holds no tool bends toward the little finger, degrees: the mean active range (`S6:wrist.ulnarDeviation`), short of what the joint turns for a tool's grip. */
export const EMPTY_HAND_ULNAR = 19
/**
 * How far the wrist of a glove that meets a fist bends toward the little finger, degrees: the hand stays in line with the forearm that takes the push, short of what the joint turns for a
 * tool's grip (`joints.json`, 28). The mean active range of NASA's handbook (`S6:wrist.ulnarDeviation`); the `catch` takes the uppercut on the palm from below, on a wrist nearly straight
 * (declared: of 8, 12, 15 and 19 the one with the fewest failures over the grid of bodies). The other places have the joint's own range.
 */
const BLOCKING_ULNAR: Partial<Readonly<Record<GloveAt, number>>> = { high: EMPTY_HAND_ULNAR, earmuff: EMPTY_HAND_ULNAR, catch: 8, body: EMPTY_HAND_ULNAR }
/** The same body with its wrists held to `most` degrees toward the little finger (undefined: the joint's own range). */
export const steadyWrist = (self: Skeleton, most: number | undefined): Skeleton => {
  if (most === undefined) return self
  const min = Float64Array.from(self.min)
  for (const wrist of ['wristL', 'wristR']) {
    const joint = self.index.get(wrist)!
    const at = joint * 3 + self.defs[joint]!.axes.findIndex(({ name }) => name === 'radialDeviation')
    min[at] = Math.max(min[at]!, -most)
  }
  return { ...self, min }
}
/** The arm that puts the glove there, as angles added to `guard`, solved on this body (the palm centre, the knuckles and the palm's facing: declared placements). `trunk`: the height of the `body` place. */
const gloveAnglesOf = (self: Skeleton, guard: Float64Array, hand: HandSide, where: GloveAt, side: number, trunk = self.measures.sections.torso.chest.height): Angles => {
  const posed = createPosedSkeleton(self)
  poseSkeleton(self, guard, posed)
  const shell = bodyShellOf(self)
  const at = new Float64Array(6)
  const palm = new Float64Array(3)
  const fingers = new Float64Array(3)
  const facing = new Float64Array(3)
  const half = self.measures.sections.hand.thickness / 2
  const own = hand === 'left' ? 1 : -1
  const out = (distance: number): void => {
    for (let c = 0; c < 3; c++) palm[c] = at[c]! + at[3 + c]! * distance
  }
  if (where === 'earmuff') {
    // the forearm upright against the side of the head, the glove by the temple, the palm to the head
    headPoint(shell, posed, 0.15, side, at)
    out(half + 0.02)
    fingers.set([0, 1, 0.15])
    facing.set([-at[3]!, -at[4]!, -at[5]!])
  } else if (where === 'catch') {
    // the glove flat in front of and under the chin, the palm down, the fingers forward
    headPoint(shell, posed, -0.85, side * 0.1, at)
    out(half + 0.05)
    fingers.set([0, 0.2, 1])
    facing.set([0, -1, 0])
  } else if (where === 'high') {
    // the glove in front of the face on the strike's side, the palm forward, the fingers up
    headPoint(shell, posed, -0.15, side * 0.3, at)
    out(half + 0.06)
    fingers.set([0, 1, 0.1])
    facing.set([0, 0, 1])
  } else if (where === 'open') {
    // beside the cheek, out of the line to the face: the palm to the cheek, the fingers up
    headPoint(shell, posed, -0.3, own, at)
    out(half + 0.05)
    fingers.set([0, 1, 0.2])
    facing.set([-at[3]!, -at[4]!, -at[5]!])
  } else if (where === 'body') {
    // the glove in front of the trunk on the strike's side, the palm forward, the fingers up and across
    frontPoint(shell, posed, trunk, side * 0.3, at)
    out(half + 0.06)
    fingers.set([-own, 1, 0.1])
    facing.set([0, 0, 1])
  } else {
    // in front of the chest on its own side, the palm in, the fingers up and forward
    frontPoint(shell, posed, self.measures.sections.torso.chest.height, own * 0.6, at)
    out(half + 0.08)
    fingers.set([0, 1, 0.6])
    facing.set([-own, 0, 0])
  }
  const targets = new Float64Array(9)
  handTargets(handGeometryOf(self, hand), hand, palm, fingers, facing, targets, 0)
  const solver = createReachSolver(steadyWrist(self, BLOCKING_ULNAR[where]), ARM(hand === 'left' ? 'L' : 'R'), handPointsOf(self, hand))
  const pose = Float64Array.from(guard)
  solver.solve(pose, targets, Float64Array.of(1, 1, 1), guard, undefined, 60)
  const angles: Angles = {}
  const names = slotNamesOf(self)
  for (const slot of solver.slots) angles[names[slot]!] = pose[slot]! - guard[slot]!
  return angles
}

const addAngles = (self: Skeleton, pose: Float64Array, angles: Readonly<Angles>, w: number): void => {
  if (w === 0) return
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    const slot = poseSlot(self, joint, axis)
    pose[slot] = pose[slot]! + value * w
  }
}

/** The defence `auto` picks: the dodge when it can be in place before the contact, else the block when it can, else none. */
export const autoDefenceOf = (attack: string, skill: SkillLevel = DEFAULT_SKILL): DuelDefence => {
  const phases = strikePhasesOf(attack, skill)
  const start = phases.setup + REACTION[skill].ms / 1000
  if (start + MOVE.dodge.ms / 1000 <= phases.contact) return 'dodge'
  if (start + MOVE.block.ms / 1000 <= phases.contact) return 'block'
  return 'receive'
}

/** The duel's duration for a strike at a skill: the stagger's whole way out and back in after the contact, the guard's tail after it. */
const durationOf = (attack: string, skill: SkillLevel): number => {
  const phases = strikePhasesOf(attack, skill)
  return round(Math.max(phases.contact + STAGGER.end, phases.guard + RECOVER) + TAIL)
}

/** The most a dodge is scaled past its declared angles to clear the fist (declared: past it the joints are at their limits anyway), and the step it is searched by. */
const DODGE_SCALE_MAX = 2.5
const DODGE_SCALE_STEP = 0.1
/** What a dodge keeps between the fist and the head past the check's margin (declared: the fist's joints sit round its middle, not on one sphere). */
const DODGE_SLACK = 0.02
/** Where in the throw (share of the way from the throw to the contact) the dodge is in place: the fist halfway to the head (declared). */
const DODGE_BY = 0.5
/**
 * How far a dodge goes, as a share of its declared angles and root shift: the least (from the declared dodge up) that takes the head off the strike's line, read on the two
 * bodies. The fist, a ball of half the partner's hand breadth and a finger's half thickness whose front is on the target the strike is thrown at (the head as it stands in the guard), keeps the dodge's margin
 * and `DODGE_SLACK` off the head. A body the strike cannot reach the head of (it goes to the trunk) dodges as declared.
 */
const dodgeReachOf = (self: Skeleton, partner: Skeleton, guard: Float64Array, angles: Angles, root: readonly [number, number], side: number, target: StrikeTarget): number => {
  const shell = bodyShellOf(self)
  if (target === 'chest' || strikeTrunkHeightOf(partner, shell, target) !== null) return 1
  const posed = createPosedSkeleton(self)
  poseSkeleton(self, guard, posed)
  const [up, across] = STRIKE_HEAD_TARGETS[target]
  const at = new Float64Array(6)
  headPoint(shell, posed, up, side * across, at)
  // the knuckles' row across, and the fingers' own thickness round each joint of it
  const hand = partner.measures.sections.hand
  const fist = hand.breadth / 2 + hand.fingerBreadth / 2
  const x = at[0]! + at[3]! * fist
  const y = at[1]! + at[4]! * fist
  const z = at[2]! + at[5]! * fist
  const pose = new Float64Array(guard.length)
  // the dodge as the body plays it: from the guard, the feet planted and the weight kept over them (`plantFeet`)
  const planted = { times: [0, 1], last: pose }
  const asked = new Float64Array(guard.length)
  const slots = Object.keys(angles).map((name) => poseSlot(self, ...(name.split('.') as [string, string])))
  for (let k = 1; k < DODGE_SCALE_MAX; k += DODGE_SCALE_STEP) {
    // never past a joint's range: the dodge goes as far as the first joint it moves reaches its limit, and no further
    asked.set(guard)
    addAngles(self, asked, angles, k)
    poseSkeleton(self, asked, posed)
    if (k > 1 && slots.some((slot) => slot >= 0 && posed.clamped[slot])) return k - DODGE_SCALE_STEP
    const poseAt = (t: number, out: Float64Array): number => {
      out.set(guard)
      if (t < 1) return 0
      addAngles(self, out, angles, k)
      out[0] = out[0]! + side * root[0] * k
      out[2] = out[2]! + root[1] * k
      return 0
    }
    plantFeet(self, 1, poseAt, [], [], [], planted)
    poseSkeleton(self, pose, posed)
    if (depthIn(shell, posed, x, y, z, { head: true }, fist + DODGE_MARGIN + DODGE_SLACK) <= 0) return k
  }
  return DODGE_SCALE_MAX
}

/**
 * The duel of `attack` (an id of `DUEL_ATTACKS`) answered by `defence`, at `skill` (both bodies' timing): an interaction of two roles, the attacker and the defender, to stage
 * and check as any other. `auto` is resolved here (`autoDefenceOf`).
 */
export function duelInteraction(attack: string, defenceChoice: DuelDefenceChoice, skill: SkillLevel = DEFAULT_SKILL, stance: DuelStance = 'guard', leads: DuelLeads = {}): BodyInteraction {
  const attackerLead: Side = leads.attacker ?? 'L'
  const defenderLead: Side = leads.defender ?? 'L'
  const strike = STRIKE_OF[attack]
  if (!strike) throw new Error(`duelInteraction: ${attack} is not a duel strike (${DUEL_ATTACKS.join(', ')})`)
  const defence = defenceChoice === 'auto' ? autoDefenceOf(attack, skill) : defenceChoice
  const duration = durationOf(attack, skill)
  const phases = strikePhasesOf(attack, skill)
  const react = phases.setup + REACTION[skill].ms / 1000
  // a chosen defence is in place by the contact, however late the reaction: the move then takes what is left
  const inPlace = (move: number): number => Math.min(react + move / 1000, phases.contact - 0.02)
  const window = { reach: phases.throw, hold: phases.contact, release: phases.retraction, end: phases.guard }
  // the hand: the attack's own (the clip's, the same in every body)
  const hand = strikingHandOf(attackOf(attack, skill, duration, attackerLead).keys, phases)
  // the side of the defender the fist comes from: the attacker's left is the defender's right
  const side = hand === 'left' ? -1 : 1
  // one contact a striking hand: a shove's two palms, each met by the forearm across from it
  const hands: readonly HandSide[] = TWO_HANDED.has(attack) ? ['right', 'left'] : [hand]
  const palm = TWO_HANDED.has(attack) ? ({ with: 'palm' } as const) : {}
  const contacts: StrikeContact[] = hands.map((own) =>
    defence === 'receive'
      ? { kind: 'strike', who: 0, on: 1, hand: own, window, target: strike.target, outcome: 'land', ...palm }
      : defence === 'block'
        ? { kind: 'strike', who: 0, on: 1, hand: own, window, target: strike.target, outcome: 'block', guard: { hand: own === 'left' ? 'right' : 'left', part: strike.block }, ...palm }
        : { kind: 'strike', who: 0, on: 1, hand: own, window, target: strike.target, outcome: 'miss', margin: DODGE_MARGIN, ...palm },
  )

  const attacker: InteractionRole = {
    id: 'attacker',
    name: { en: 'attacks', 'pt-BR': 'ataca' },
    keys: (self) => plantedAttackOf(self, attack, skill, duration, attackerLead).keys,
  }

  // the defender's steps and off-balance spans (a landed strike that pushes hard enough staggers it), from the two bodies
  const staggerOf = (self: Skeleton, partner: Skeleton): { steps: FootStep[]; off: [number, number][]; push: number } => {
    const push = (ENERGY[attack] ?? 1) * Math.max(MASS_SHARE.min, Math.min(MASS_SHARE.max, partner.measures.mass / self.measures.mass))
    if (defence !== 'receive' || push < STAGGER_FROM) return { steps: [], off: [], push }
    // from the rest pose the legs are straight (no knee bent as in the guard), so the steps are shorter: the foot stepping in lands within the centimetre
    const length = Math.min(STAGGER_MAX, STAGGER_PER_PUSH * push) * (stance === 'relaxed' ? RELAXED_STEP : 1)
    // back along the blow; a hook also pushes to the side away from the fist
    const bx = strike.target === 'jaw' ? -side * 0.5 * length : 0
    const bz = -length
    const c = phases.contact
    // from the rest pose (the feet side by side) the foot that goes back first is the left, which the solver plants within the centimetre
    const rearFoot: HandSide = stance === 'relaxed' ? 'left' : rearFootOf(self, defenderLead)
    const frontFoot: HandSide = rearFoot === 'left' ? 'right' : 'left'
    const steps: FootStep[] = [
      { foot: rearFoot, from: round(c + STAGGER.rear[0]), to: round(c + STAGGER.rear[1]), by: [bx, bz] },
      { foot: frontFoot, from: round(c + STAGGER.front[0]), to: round(c + STAGGER.front[1]), by: [bx, bz] },
      { foot: frontFoot, from: round(c + STAGGER.inFront[0]), to: round(c + STAGGER.inFront[1]), by: [-bx, -bz] },
      { foot: rearFoot, from: round(c + STAGGER.inRear[0]), to: round(c + STAGGER.inRear[1]), by: [-bx, -bz] },
    ]
    // off balance from the blow until the stagger's second step lands, and while each step in is in the air
    const off: [number, number][] = [
      [round(c), round(c + STAGGER.front[1])],
      [round(c + STAGGER.inFront[0]), round(c + STAGGER.inFront[1])],
      [round(c + STAGGER.inRear[0]), round(c + STAGGER.inRear[1])],
    ]
    return { steps, off, push }
  }

  const defenderKeys = (self: Skeleton, partner: Skeleton): SequenceKey[] => {
    const relaxed = stance === 'relaxed' && defence === 'receive'
    // relaxed: the rest pose (no fighting stance): the hit's reaction alone moves it
    const base: SequenceKey[] = relaxed ? [{ t: 0, angles: {} }, { t: duration, angles: {} }] : guardKeys(0, duration, defenderLead)
    const compiled = compileSequence(self, { id: 'duel.guard', name: DUEL_NAME, duration, keys: base })
    const guardAtContact = createPose(self)
    samplePose(compiled, phases.contact, guardAtContact)
    const { steps, off, push } = staggerOf(self, partner)
    const labels: SequenceKey[] = [{ t: 0, angles: {}, label: 'guard' }]
    let poseAt: (t: number, pose: Float64Array) => number
    if (defence === 'receive') {
      const trunk = strikeTrunkHeightOf(partner, bodyShellOf(self), strike.target) !== null
      const recoil: Angles = { ...RECOIL[strike.target === 'chest' ? 'chest' : trunk ? 'trunk' : strike.target] }
      if (!trunk && strike.target === 'jaw') {
        // the face turns away from the fist and the head tips away from it
        for (const name of ['neck.twist', 'head.twist', 'thoracic.twist']) recoil[name] = recoil[name]! * -side * leftwardSign(self, name, true)
        recoil['neck.lateralFlexion'] = recoil['neck.lateralFlexion']! * -side * leftwardSign(self, 'neck.lateralFlexion', false)
      }
      const scale = Math.min(1.5, push)
      // the pelvis follows the feet: half the way with the rear foot's step, all of it with the front's; back in again with the steps in
      const rootAt = (t: number): [number, number] => {
        let x = 0
        let z = 0
        for (const step of steps) {
          const u = smooth((t - step.from) / (step.to - step.from))
          x += 0.5 * step.by[0] * u
          z += 0.5 * step.by[1] * u
        }
        return [x, z]
      }
      // the guard that lets it through: the gloves beside the cheeks, out of the line (under a hook, the glove on its side dropped to the chest), from the start
      const open: Angles = {}
      for (const own of relaxed ? [] : (['left', 'right'] as const)) {
        const where: GloveAt = strike.target === 'jaw' && (own === 'left') === side > 0 ? 'low' : 'open'
        Object.assign(open, gloveAnglesOf(self, guardAtContact, own, where, side))
      }
      labels.push({ t: phases.contact, angles: {}, label: 'hit' })
      if (steps.length > 0) labels.push({ t: steps[0]!.from, angles: {}, label: 'stagger' }, { t: steps[2]!.from, angles: {}, label: 'step_in' })
      poseAt = (t, pose) => {
        const lids = samplePose(compiled, t, pose)
        addAngles(self, pose, open, 1)
        const w = recoilAt(t, phases)
        addAngles(self, pose, recoil, w * scale)
        const [x, z] = rootAt(t)
        pose[0] = pose[0]! + x
        pose[2] = pose[2]! + z
        // the eyes close for the blow
        return Math.max(lids, envelope(t, phases.contact - 0.03, phases.contact, phases.contact + 0.08, phases.contact + 0.2))
      }
    } else if (defence === 'block') {
      // the forearm that meets each striking hand
      const angles: Angles = {}
      // a fist that does not reach the face comes at the trunk: the glove goes down to meet it there
      const trunk = strike.target === 'chest' ? null : strikeTrunkHeightOf(partner, bodyShellOf(self), strike.target)
      const where = trunk === null ? BLOCK_AT[strike.target] : 'body'
      for (const own of hands) Object.assign(angles, gloveAnglesOf(self, guardAtContact, own === 'left' ? 'right' : 'left', where, own === 'left' ? -1 : 1, trunk ?? undefined))
      const full = inPlace(MOVE.block.ms)
      const back = phases.guard + RECOVER
      labels.push({ t: react, angles: {}, label: 'block' })
      poseAt = (t, pose) => {
        const lids = samplePose(compiled, t, pose)
        addAngles(self, pose, angles, envelope(t, react, full, phases.retraction, back))
        return lids
      }
    } else {
      const dodge = DODGE[strike.dodge]
      const angles: Angles = { ...dodge.angles }
      for (const name of dodge.side) angles[name] = angles[name]! * side * leftwardSign(self, name, name.endsWith('twist'))
      // the head is off the line by the time the fist is halfway there
      const full = round(phases.throw + DODGE_BY * (phases.contact - phases.throw))
      // only a trained body reads the set-up and goes early (anticipation: mori2002, ripoll1995); an untrained one moves at its reaction, in place by the contact
      const start = skill === 'trained' ? Math.min(react, full - MOVE.dodge.ms / 1000) : react
      const inPlaceBy = skill === 'trained' ? full : inPlace(MOVE.dodge.ms)
      const back = phases.guard + RECOVER
      const reach = dodgeReachOf(self, partner, guardAtContact, angles, dodge.root, side, strike.target)
      labels.push({ t: round(start), angles: {}, label: strike.dodge })
      poseAt = (t, pose) => {
        const lids = samplePose(compiled, t, pose)
        // held until the fist is back in its guard: it comes back along the way it went
        const w = reach * envelope(t, start, inPlaceBy, phases.guard, back)
        addAngles(self, pose, angles, w)
        pose[0] = pose[0]! + side * dodge.root[0] * w
        pose[2] = pose[2]! + dodge.root[1] * w
        return lids
      }
    }
    labels.push({ t: round(Math.min(duration, (defence === 'receive' && steps.length > 0 ? steps[3]!.to : phases.guard + RECOVER))), angles: {}, label: 'guard' })
    return plantFeet(self, duration, poseAt, labels, steps, off)
  }

  const defender: InteractionRole = {
    id: 'defender',
    name: DUEL_DEFENCE_NAMES[defence],
    keys: defenderKeys,
    balance: defence === 'receive' ? 'staggering' : 'standing',
    feet: (self, partner): RoleFeet => {
      const { steps, off } = staggerOf(self, partner)
      return { steps, offBalance: off }
    },
  }

  return {
    id: `${DUEL_ID}.${attack}.${defence}${attackerLead === 'L' && defenderLead === 'L' ? '' : `.${attackerLead}${defenderLead}`}`,
    name: { en: `${DUEL_NAME.en}: ${attack}, ${DUEL_DEFENCE_NAMES[defence].en}`, 'pt-BR': `${DUEL_NAME['pt-BR']}: ${attack}, ${DUEL_DEFENCE_NAMES[defence]['pt-BR']}` },
    kind: 'physical',
    sources: [
      'strike-timing.json (Sensors 2021: the phases of the strikes)',
      'duel-timing.json: reaction (Kosinski 2013, Welford 1980; Mori et al. 2002, Ripoll et al. 1995), push (Smith et al. 2000)',
    ],
    duration,
    roles: [attacker, defender],
    distance: { kind: 'strike', gap: 0.1, ...(TWO_HANDED.has(attack) ? { fitGap: true } : {}) },
    contacts,
    gaze: [
      { who: 0, at: 1, spans: [[0, duration]], ease: 0.2 },
      { who: 1, at: 0, spans: [[0, duration]], ease: 0.2 },
    ],
    phases: [
      { id: 'setup', from: phases.setup, to: phases.throw, name: { en: 'set-up and drive', 'pt-BR': 'preparação e impulso' } },
      { id: 'throw', from: phases.throw, to: phases.contact, name: { en: 'throw', 'pt-BR': 'lançamento' } },
      { id: 'contact', from: phases.contact, to: phases.retraction, name: { en: 'contact', 'pt-BR': 'contato' } },
      { id: 'retraction', from: phases.retraction, to: phases.guard, name: { en: 'retraction', 'pt-BR': 'retorno' } },
    ],
    balance: 'standing',
    captions: {
      guard: { en: 'guard', 'pt-BR': 'guarda' },
      setup: { en: 'set-up', 'pt-BR': 'preparação' },
      drive: { en: 'drive', 'pt-BR': 'impulso' },
      throw: { en: 'throw', 'pt-BR': 'lançamento' },
      contact: { en: 'contact', 'pt-BR': 'contato' },
      retraction: { en: 'retraction', 'pt-BR': 'retorno' },
      hit: { en: 'hit', 'pt-BR': 'golpe recebido' },
      stagger: { en: 'stagger', 'pt-BR': 'desequilíbrio' },
      step_in: { en: 'step in', 'pt-BR': 'volta à distância' },
      block: { en: 'block', 'pt-BR': 'bloqueio' },
      slip: { en: 'slip', 'pt-BR': 'esquiva lateral' },
      duck: { en: 'duck', 'pt-BR': 'esquiva por baixo' },
      pull: { en: 'pull back', 'pt-BR': 'esquiva para trás' },
    },
  }
}

/**
 * The duels the harness checks over the grid of bodies, as every other declared interaction (`BODY_INTERACTIONS`): each attack answered by each defence, at the default skill.
 * `auto` resolves to one of these, so it adds nothing to check.
 */
export const DUEL_INTERACTIONS: readonly BodyInteraction[] = DUEL_ATTACKS.flatMap((attack) => (['receive', 'block', 'dodge'] as const).map((defence) => duelInteraction(attack, defence)))
