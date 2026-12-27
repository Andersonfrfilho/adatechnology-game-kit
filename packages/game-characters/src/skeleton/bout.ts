import { DEFENCE_READING, guardRaisedOf } from './defence-read'
import { stepAsideOf, stepBackOf, steppingFrameAt, fightPivotOf } from './stepping'
import type { Stepping } from './stepping'

/**
 * A bout between two bodies (owner, 2026-12-19: "dois npcs lutando sério até um cair desmaiado"): who walks to whom, which blow each one throws and when, how the other meets it (a block, a slip,
 * a step back) and what comes of it, until one is knocked out. Pure and seeded, no drawing and no clips: it decides, and a host plays it (the mannequin area plays each blow's clip, aims its fist
 * at the other body and lays its reactions; a test runs the whole bout in a loop). The body's health, stamina and stun are a port (`BoutVitals`, `createFightVitals` of game-player answers it).
 *
 * The blows are the fighting layer's (`jab`, `punch_right`, `hook`, `uppercut`, each to the head or, the jab and the cross, to the body; the rear leg's front kick and roundhouse); their times are
 * the clips' own (from the guard's set-up to the contact and to the guard again, measured on the 1.76 m man: `BOUT_MOVES`), a host passes the times of its bodies' clips (`moves`). The steps are
 * the ones the area plays (`stepBackOf`, `stepAsideOf`, `fightPivotOf`), so the body goes where its clip takes it. What a fighter picks and how often it defends is chosen (`BOUT_RULES`), not
 * measured: a trained fighter defends more and reads the height of a blow better than an untrained one, and both defend less as they tire or are rocked.
 */

/** Where a blow lands (the vitals' zones). */
export type BoutZone = 'head' | 'stomach' | 'ribs' | 'thigh'

/**
 * A blow of the bout: the fighting layer's clip (`clip`: a strike, or a kick named by the leg: `rear`), the zone it goes to, the hand or leg (`lead` or `rear` of the guard), its force (0 to 1,
 * a share of the strongest: the vitals' `force`), how far apart the two bodies stand when it lands at full extension (`reach`, metres place to place), its times from its start (`contact`, `end`,
 * seconds), and the way it throws the body it fells (`push`, in that body's frame: x its left, z its front, for a blow of the right hand or leg; mirrored for the left).
 */
export type BoutMove = {
  readonly id: string
  readonly clip: string
  readonly kind: 'punch' | 'kick'
  readonly zone: BoutZone
  readonly limb: 'lead' | 'rear'
  readonly force: number
  readonly reach: number
  readonly contact: number
  readonly end: number
  readonly push: readonly [number, number]
  /** The front kick to the groin (`BoutOptions.groin`): landed, it brings the body down for a while and the bout goes on. */
  readonly groin?: boolean
}

/**
 * The bout's blows. Times from the clips (setup to contact, setup to the guard again: jab 0.54 / 0.89 s, cross 0.50 / 0.86, hook 0.47 / 0.87, uppercut 0.48 / 0.85; front kick 0.30 / 0.62, roundhouse
 * 0.38 / 0.78). Force: the punches by Walilko et al. 2005 (hook 4405 N = 1, cross 3427 N = 0.78, uppercut 2445 N = 0.56; the jab is not measured there: 0.5, chosen), the kicks chosen (the front kick 0.9,
 * the roundhouse 1). Reach chosen on the 1.76 m man in the guard (the area passes its bodies' own). A lead hook swings across and throws the body to its left (to the right of the one who throws it).
 */
export const BOUT_MOVES: readonly BoutMove[] = [
  { id: 'jab', clip: 'jab', kind: 'punch', zone: 'head', limb: 'lead', force: 0.5, reach: 0.8, contact: 0.54, end: 0.89, push: [0, -1] },
  { id: 'cross', clip: 'punch_right', kind: 'punch', zone: 'head', limb: 'rear', force: 0.78, reach: 0.82, contact: 0.5, end: 0.86, push: [0.15, -1] },
  { id: 'hook', clip: 'hook', kind: 'punch', zone: 'head', limb: 'lead', force: 1, reach: 0.66, contact: 0.47, end: 0.87, push: [-1, -0.35] },
  { id: 'uppercut', clip: 'uppercut', kind: 'punch', zone: 'head', limb: 'rear', force: 0.56, reach: 0.58, contact: 0.48, end: 0.85, push: [0, -1] },
  { id: 'body_jab', clip: 'jab', kind: 'punch', zone: 'stomach', limb: 'lead', force: 0.5, reach: 0.74, contact: 0.54, end: 0.89, push: [0, -1] },
  { id: 'body_cross', clip: 'punch_right', kind: 'punch', zone: 'ribs', limb: 'rear', force: 0.78, reach: 0.76, contact: 0.5, end: 0.86, push: [0.3, -1] },
  { id: 'front_kick', clip: 'kick_front', kind: 'kick', zone: 'stomach', limb: 'rear', force: 0.9, reach: 1.05, contact: 0.3, end: 0.62, push: [0, -1] },
  { id: 'round_kick', clip: 'kick_round', kind: 'kick', zone: 'ribs', limb: 'rear', force: 1, reach: 0.98, contact: 0.38, end: 0.78, push: [-1, -0.25] },
]

/** The chosen numbers of the bout (see the file's comment). */
export const BOUT_RULES = Object.freeze({
  /** Where the two meet: each stops this far from the middle (metres), facing the other, in guard. */
  meet: 0.6,
  /** The walk to the middle (metres a second, the area's step speed). */
  walkSpeed: 0.9,
  /** A step in, a step back and a slip aside (metres). */
  stepIn: 0.2,
  stepBack: 0.25,
  slip: 0.25,
  /** A body faces its opponent by a pivot past this many degrees off its front (the area's `FIGHT_TURN_OVER`), the pivots of `PIVOT_ANGLES`. */
  faceOver: 15,
  pivots: [30, 60, 90] as readonly number[],
  /** Seconds between two choices of a fresh fighter (a range, drawn), trained and untrained. */
  think: { trained: [0.25, 0.7], untrained: [0.5, 1.2] } as Readonly<Record<'trained' | 'untrained', readonly [number, number]>>,
  /** Seconds to see a blow coming and start meeting it (a trained fighter's simple reaction, an untrained one's choice reaction). */
  react: { trained: 0.2, untrained: 0.32 } as Readonly<Record<'trained' | 'untrained', number>>,
  /** The chance a fresh, clear-headed fighter defends a blow it sees in time (how often it reads its height right is `DEFENCE_READING`'s error: high guard for the head, low for the body). */
  defend: { trained: 0.62, untrained: 0.3 } as Readonly<Record<'trained' | 'untrained', number>>,
  /** A fighter of style `dodge` slips this share of what it defends (the rest it blocks); one of style `block` the other way round. */
  slipShare: { dodge: 0.6, block: 0.25 } as Readonly<Record<'dodge' | 'block', number>>,
  /** How much the stun takes off the defence (at a stun of 1). */
  stunDefence: 0.7,
  /** The chance a fighter throws back at once after it blocked or slipped a blow. */
  counter: { trained: 0.6, untrained: 0.2 } as Readonly<Record<'trained' | 'untrained', number>>,
  /** A blow lands within this of its reach (metres: the arm reaches a little further, the target leans in). */
  reachSlack: 0.12,
  /** Seconds a landed blow staggers the body (the head, the body), times one plus its stun. */
  hurt: { head: 0.45, body: 0.65 } as Readonly<Record<'head' | 'body', number>>,
  /** Seconds the winner keeps its guard up over the fallen body before it lets it down. */
  winnerGuard: 1.2,
  /** Bodies never stand closer than this (metres, place to place). */
  apart: 0.42,
  /** A fight that has gone this long with nobody down (seconds) makes both fighters throw more: no bout lasts for ever. */
  urgeAfter: 60,
})

/** The vitals a fighter carries (`createFightVitals` of game-player answers it). */
export type BoutVitals = {
  readonly state: { readonly health: number; readonly stamina: number; readonly stun: number; readonly knockedOut: boolean; readonly cause: 'stun' | 'health' | null }
  readonly maxHealth: number
  readonly maxStamina: number
  spend(effort: 'punch' | 'kick' | 'block' | 'dodge'): boolean
  canAfford(effort: 'punch' | 'kick' | 'block' | 'dodge'): boolean
  take(blow: { readonly zone: BoutZone; readonly force: number; readonly blocked: boolean }): { readonly damage: number; readonly stun: number; readonly knockout: 'stun' | 'health' | null }
  step(dt: number, fighting: boolean): void
  speed(): number
  guard(): number
  wake(): void
}

/** Who a fighter is: its skill, how it defends first (`dodge` or `block`), its lead side, and half the width of its stance (`hip`, metres: the pivots' base). */
export type BoutFighterSpec = { readonly id: string; readonly skill: 'trained' | 'untrained'; readonly style: 'dodge' | 'block'; readonly lead?: 'L' | 'R'; readonly hip?: number }

export type BoutPlace = { readonly x: number; readonly z: number; readonly yaw: number }

/** What a fighter is doing. */
export type BoutPhase = 'walk' | 'guard' | 'strike' | 'step' | 'block' | 'slip' | 'hop' | 'hurt' | 'fall' | 'out' | 'rise' | 'won' | 'done'

/** A step playing: its name (the area's `StepPlanId`: `step:20`, `step:-25`, `aside:25`, `pivot:30:L`), its plan, where it began and its clock. */
export type BoutStep = { readonly id: string; readonly plan: Stepping; readonly start: BoutPlace; t: number }

export type BoutFighter = {
  readonly spec: BoutFighterSpec
  readonly vitals: BoutVitals
  place: BoutPlace
  phase: BoutPhase
  /** Seconds in the phase. */
  t: number
  /** The blow playing (its clock runs at the vitals' `speed()`), and whether its contact was reached. */
  move: BoutMove | null
  moveT: number
  contacted: boolean
  step: BoutStep | null
  /** The hop back playing (`Bout.hop`): where it began and the way back over the floor at its clock (the phase's `t`). */
  hop: BoutHop & { readonly start: BoutPlace } | null
  /** The guard it holds to meet a blow (`high` the head, `low` the body) and until when (the bout's clock), or null. */
  block: 'high' | 'low' | null
  blockUntil: number
  /** Seconds until its next choice. */
  think: number
  /** The blow it is meeting (the opponent's, when it decided), so it decides once per blow. */
  met: number
  /** The way the knockout (or the kick in the groin) threw it (its own frame) and its cause, once down. */
  down: { readonly direction: readonly [number, number]; readonly cause: 'stun' | 'health' | 'groin' } | null
  /** Blows thrown, landed, blocked by the other, slipped by the other, missed. */
  readonly count: { thrown: number; landed: number; blocked: number; slipped: number; missed: number }
}

/** What happened in a step of the bout. */
export type BoutEvent =
  | { readonly type: 'strike'; readonly by: number; readonly move: BoutMove }
  | { readonly type: 'defend'; readonly by: number; readonly how: 'block' | 'slip'; readonly level: 'high' | 'low' }
  | { readonly type: 'contact'; readonly by: number; readonly move: BoutMove; readonly outcome: 'landed' | 'blocked' | 'slipped' | 'missed'; readonly damage: number; readonly stun: number }
  | { readonly type: 'knockout'; readonly who: number; readonly direction: readonly [number, number]; readonly cause: 'stun' | 'health'; readonly move: BoutMove }
  | { readonly type: 'felled'; readonly who: number; readonly direction: readonly [number, number]; readonly move: BoutMove }
  | { readonly type: 'step'; readonly by: number; readonly id: string }
  | { readonly type: 'rise'; readonly who: number }
  | { readonly type: 'end'; readonly winner: number; readonly seconds: number }

/** How long a fall, the lie and the rise of a knocked-out body take (seconds): the host's ground clips (`fallOf` with the cause `knockout`), or of one kicked in the groin. */
export type BoutFallTimes = { readonly fall: number; readonly lie: number; readonly rise: number }

/** A hop back the host plays (`createBackHop`): how far back of where it began the body is `t` seconds in, and the seconds it lasts. */
export type BoutHop = { readonly seconds: number; readonly backAt: (t: number) => number }

export type BoutOptions = {
  readonly seed: number
  readonly fighters: readonly [BoutFighterSpec, BoutFighterSpec]
  readonly vitals: readonly [BoutVitals, BoutVitals]
  /** Where each starts; default 2 m either side of the middle on x, facing it. */
  readonly places?: readonly [BoutPlace, BoutPlace]
  /** The middle they meet at; default (0, 0). */
  readonly centre?: { readonly x: number; readonly z: number }
  /** The blows, default `BOUT_MOVES` (a host passes its clips' times and its bodies' reach). */
  readonly moves?: readonly BoutMove[]
  /** The fall times of fighter `who` thrown `direction` (default 0.9 s, the knockout's lie and 3.8 s). */
  readonly fallTimes?: (who: number, direction: readonly [number, number], cause: 'knockout' | 'groin') => BoutFallTimes
  /** Whether fighter `by` may kick the other in the groin now (`mayGroinKick`, and the clips of that fall are there): then every second front kick it throws goes there. Left out, none does. */
  readonly groin?: (by: number) => boolean
  /** A step may be taken (its clip is there); default every step. A step not allowed is skipped. */
  readonly canStep?: (who: number, id: string) => boolean
}

export type Bout = {
  readonly fighters: readonly [BoutFighter, BoutFighter]
  /** Seconds since the bout began. */
  readonly clock: number
  /** The fighter knocked out (null while both stand), when it fell, and whether the bout is over (the fallen body back up and the winner out of its guard). */
  readonly loser: number | null
  readonly knockoutAt: number | null
  readonly over: boolean
  /** Advances the bout `dt` seconds: the events of the step (the array is reused). */
  step(dt: number): readonly BoutEvent[]
  /** Where blow `move` thrown by fighter `by` would land now on the other: its distance against the move's reach (metres, negative inside). */
  reachExcess(by: number, move: BoutMove): number
  /** Fighter `who`, standing in its guard, hops back: it chooses nothing until it is over, and a blow that lands takes its toll without stopping it (the body is in the air). False out of the guard. */
  hop(who: number, hop: BoutHop): boolean
}

const DEG = Math.PI / 180
const DEFAULT_FALL: BoutFallTimes = { fall: 0.9, lie: 4, rise: 3.8 }

/** mulberry32: the bout's seeded stream (a number in [0, 1) each call). */
const streamOf = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const yawDelta = (from: number, to: number): number => {
  let d = (to - from) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return d
}
const bearingTo = (from: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }): number => Math.atan2(to.x - from.x, to.z - from.z)

/** The clip of blow `move` for a fighter leading with `lead` (a kick names its rear leg: `kick_front_R`, the southpaw's `kick_front_L_southpaw`). */
export const boutClipOf = (move: BoutMove, lead: 'L' | 'R' = 'L'): string => {
  if (move.kind !== 'kick') return move.clip
  const rear = lead === 'L' ? 'R' : 'L'
  return `${move.clip}_${rear}${lead === 'L' ? '' : '_southpaw'}`
}

/** The hand or leg blow `move` goes with for a fighter leading with `lead`. */
export const boutSideOf = (move: BoutMove, lead: 'L' | 'R' = 'L'): 'L' | 'R' => (move.limb === 'lead' ? lead : lead === 'L' ? 'R' : 'L')

/** The way blow `move` thrown with side `side` throws the body it fells, in that body's frame (`BoutMove.push` is for the right; the left mirrors x). */
export const boutPushOf = (move: BoutMove, side: 'L' | 'R'): readonly [number, number] => (side === 'R' ? move.push : [-move.push[0], move.push[1]])

/** The plan of step `id` (`step:<cm>` ahead or back, `aside:<cm>` to the left or right, `pivot:<deg>:<lead>`) for a stance `hip` wide: the area's own plans. */
export const boutStepPlanOf = (id: string, hip: number): Stepping => {
  const [kind, value, side] = id.split(':') as [string, string, string | undefined]
  const n = Number(value)
  if (kind === 'aside') return stepAsideOf(n >= 0 ? 1 : -1, Math.abs(n) / 100)
  if (kind === 'pivot') return fightPivotOf(n * DEG, hip, side === 'R' ? 'R' : 'L')
  return stepBackOf(1, -n / 100)
}

export function createBout(options: BoutOptions): Bout {
  const random = streamOf(options.seed)
  const moves = options.moves ?? BOUT_MOVES
  const centre = options.centre ?? { x: 0, z: 0 }
  const fallTimes = options.fallTimes ?? (() => DEFAULT_FALL)
  const canStep = options.canStep ?? (() => true)
  const R = BOUT_RULES
  const startPlaces: readonly [BoutPlace, BoutPlace] = options.places ?? [
    { x: centre.x - 2, z: centre.z, yaw: Math.PI / 2 },
    { x: centre.x + 2, z: centre.z, yaw: -Math.PI / 2 },
  ]
  // the line they meet on: from where the first starts to where the second does (each stops on its own side of the middle, never crossing the other)
  const axisX = startPlaces[1].x - startPlaces[0].x
  const axisZ = startPlaces[1].z - startPlaces[0].z
  const axisLength = Math.hypot(axisX, axisZ)
  const axis = axisLength > 1e-6 ? { x: axisX / axisLength, z: axisZ / axisLength } : { x: 1, z: 0 }
  const fighterOf = (i: 0 | 1): BoutFighter => ({
    spec: options.fighters[i],
    vitals: options.vitals[i],
    place: startPlaces[i],
    phase: 'walk',
    t: 0,
    move: null,
    moveT: 0,
    contacted: false,
    step: null,
    hop: null,
    block: null,
    blockUntil: 0,
    think: 0.3 + 0.3 * random(),
    met: -1,
    down: null,
    count: { thrown: 0, landed: 0, blocked: 0, slipped: 0, missed: 0 },
  })
  const fighters: [BoutFighter, BoutFighter] = [fighterOf(0), fighterOf(1)]
  const events: BoutEvent[] = []
  let clock = 0
  let loser: number | null = null
  let knockoutAt: number | null = null
  let over = false
  /** A counter of blows thrown (so a defender decides once per blow). */
  let blowSerial = 0
  const serialOf = [0, 0]
  /** The front kicks each has thrown while it might kick the other in the groin: counted, not drawn, so the bout's stream is the same with and without the rule. */
  const frontKicks = [0, 0]

  const distance = (): number => Math.hypot(fighters[0].place.x - fighters[1].place.x, fighters[0].place.z - fighters[1].place.z)
  const reachExcess = (by: number, move: BoutMove): number => distance() - move.reach
  const leadOf = (f: BoutFighter): 'L' | 'R' => f.spec.lead ?? 'L'
  const hipOf = (f: BoutFighter): number => f.spec.hip ?? 0.09
  const drawIn = (range: readonly [number, number]): number => range[0] + (range[1] - range[0]) * random()
  const standing = (f: BoutFighter): boolean => f.phase !== 'fall' && f.phase !== 'out' && f.phase !== 'rise' && f.phase !== 'done'

  const startStep = (i: number, id: string): boolean => {
    const f = fighters[i]!
    if (!canStep(i, id)) return false
    f.step = { id, plan: boutStepPlanOf(id, hipOf(f)), start: f.place, t: 0 }
    f.phase = 'step'
    f.t = 0
    events.push({ type: 'step', by: i, id })
    return true
  }
  const advanceStep = (f: BoutFighter, dt: number): boolean => {
    const step = f.step
    if (!step) return true
    step.t += dt
    const frame = steppingFrameAt(step.plan, Math.min(step.t, step.plan.duration))
    const c = Math.cos(step.start.yaw)
    const s = Math.sin(step.start.yaw)
    f.place = { x: step.start.x + frame.x * c + frame.z * s, z: step.start.z - frame.x * s + frame.z * c, yaw: step.start.yaw + frame.yaw }
    if (step.t < step.plan.duration) return false
    f.step = null
    return true
  }
  /** The pivot that faces fighter `i` to the other, or null when it faces it within `faceOver`. */
  const pivotNeeded = (i: number): string | null => {
    const f = fighters[i]!
    const err = yawDelta(f.place.yaw, bearingTo(f.place, fighters[1 - i]!.place)) / DEG
    if (Math.abs(err) <= R.faceOver) return null
    let angle = R.pivots[0]!
    for (const candidate of R.pivots) if (Math.abs(candidate - Math.abs(err)) < Math.abs(angle - Math.abs(err))) angle = candidate
    return `pivot:${Math.sign(err) * angle}:${leadOf(f)}`
  }
  const throwMove = (i: number, picked: BoutMove): boolean => {
    const f = fighters[i]!
    if (!f.vitals.spend(picked.kind)) return false
    const groin = picked.clip === 'kick_front' && options.groin?.(i) === true && frontKicks[i]!++ % 2 === 0
    const move: BoutMove = groin ? { ...picked, id: 'groin_kick', groin } : picked
    f.move = move
    f.moveT = 0
    f.contacted = false
    f.phase = 'strike'
    f.t = 0
    f.count.thrown++
    serialOf[i] = ++blowSerial
    events.push({ type: 'strike', by: i, move })
    return true
  }
  /**
   * The blow fighter `i` wants now, or null: weighted to the head, the jab most, kicks less, body blows more once the head is well guarded; any it can pay for, near or far (`choose` steps in
   * for one out of its reach, or back for one too cramped to throw).
   */
  const pickMove = (i: number): BoutMove | null => {
    const f = fighters[i]!
    const inReach = moves.filter((m) => f.vitals.canAfford(m.kind))
    if (inReach.length === 0) return null
    const other = fighters[1 - i]!
    const weightOf = (m: BoutMove): number => (m.kind === 'kick' ? 0.6 : m.zone === 'head' ? (other.count.blocked > other.count.landed + 2 ? 0.7 : 1.2) : 0.8) * (m.id === 'jab' ? 1.4 : 1)
    let total = 0
    for (const m of inReach) total += weightOf(m)
    let pick = random() * total
    for (const m of inReach) if ((pick -= weightOf(m)) <= 0) return m
    return inReach[inReach.length - 1]!
  }
  /** Fighter `i`'s choice in its guard: face the other, close the distance, back off, slip round, or throw. */
  const choose = (i: number): void => {
    const f = fighters[i]!
    const pivot = pivotNeeded(i)
    if (pivot && startStep(i, pivot)) return
    const d = distance()
    const longest = Math.max(...moves.filter((m) => f.vitals.canAfford(m.kind)).map((m) => m.reach), 0)
    const urge = clock > R.urgeAfter ? 2 : 1
    // too far for any blow it can pay for: one step in (a tired body waits for its breath first)
    if (longest === 0 || d > longest + R.reachSlack * 0.5) {
      if (longest === 0 || (f.vitals.guard() < 0.6 && random() < 0.5)) {
        f.think = drawIn(R.think[f.spec.skill])
        return
      }
      if (startStep(i, `step:${Math.round(R.stepIn * 100)}`)) return
    }
    if (d < R.apart + 0.1 && random() < 0.5 && startStep(i, `step:${-Math.round(R.stepBack * 100)}`)) return
    // now and then a slip round to the side (the other has to pivot to face it again)
    if (random() < 0.12 / urge && startStep(i, `aside:${random() < 0.5 ? Math.round(R.slip * 100) : -Math.round(R.slip * 100)}`)) return
    const move = random() < 0.85 * urge ? pickMove(i) : null
    if (move) {
      // out of its reach: a step in for it; too close for a kick: a step back; else thrown
      if (d > move.reach + R.reachSlack * 0.5) {
        // in steps of 10, 20 or 30 cm (the clips the host has ready)
        if (startStep(i, `step:${10 * Math.min(3, Math.max(1, Math.round((d - move.reach) * 10)))}`)) return
      } else if (move.kind === 'kick' && d < move.reach - 0.3) {
        if (startStep(i, `step:${-Math.round(R.stepBack * 100)}`)) return
      } else if (throwMove(i, move)) return
    }
    f.think = drawIn(R.think[f.spec.skill]) / Math.max(0.5, f.vitals.speed())
  }
  /** Fighter `i` sees the other's blow coming: blocks it (at the height it reads), slips it, or takes it. */
  const meet = (i: number): void => {
    const f = fighters[i]!
    const attacker = fighters[1 - i]!
    const move = attacker.move
    if (!move || f.met === serialOf[1 - i] || !standing(f) || f.phase === 'strike' || f.phase === 'hurt') return
    const toContact = (move.contact - attacker.moveT) / Math.max(0.3, attacker.vitals.speed())
    const react = R.react[f.spec.skill]
    if (attacker.moveT < react * 0.5) return
    f.met = serialOf[1 - i]!
    if (toContact < react * 0.5) return
    const chance = R.defend[f.spec.skill] * f.vitals.guard() * (1 - R.stunDefence * f.vitals.state.stun)
    if (random() >= chance) return
    const slip = random() < R.slipShare[f.spec.style] && move.kind === 'punch'
    if (slip) {
      if (!f.vitals.spend('dodge')) return
      // out of the line of the blow: away from the hand it comes with
      const side = boutSideOf(move, leadOf(attacker))
      const id = `aside:${side === 'R' ? Math.round(R.slip * 100) : -Math.round(R.slip * 100)}`
      if (f.phase === 'step' || !startStep(i, id)) return
      f.phase = 'slip'
      events.push({ type: 'defend', by: i, how: 'slip', level: move.zone === 'head' ? 'high' : 'low' })
      return
    }
    if (!f.vitals.spend('block')) return
    // it reads the height of the blow and raises the guard for it (the head: up; the body: the elbows down); chance is only its misreading it
    const level = guardRaisedOf(move.zone === 'head' ? 'head' : 'body', random() < DEFENCE_READING[f.spec.skill].error)
    f.block = level
    f.blockUntil = clock + toContact + 0.3
    if (f.phase === 'guard') f.phase = 'block'
    events.push({ type: 'defend', by: i, how: 'block', level })
  }
  /** The contact of fighter `i`'s blow on the other: missed out of reach or on a body down, slipped, blocked at its height, or landed (the vitals take it, and may lay the other out). */
  const contact = (i: number): void => {
    const f = fighters[i]!
    const other = fighters[1 - i]!
    const move = f.move!
    const facing = Math.abs(yawDelta(f.place.yaw, bearingTo(f.place, other.place))) < 40 * DEG
    let outcome: 'landed' | 'blocked' | 'slipped' | 'missed'
    if (!standing(other) || !facing || reachExcess(i, move) > R.reachSlack) outcome = 'missed'
    else if (other.phase === 'slip') outcome = 'slipped'
    else if (other.block && clock <= other.blockUntil && (other.block === 'high') === (move.zone === 'head')) outcome = 'blocked'
    else outcome = 'landed'
    let damage = 0
    let stun = 0
    if (outcome === 'landed' || outcome === 'blocked') {
      const result = other.vitals.take({ zone: move.zone, force: move.force, blocked: outcome === 'blocked' })
      damage = result.damage
      stun = result.stun
      if (result.knockout) {
        const direction = boutPushOf(move, boutSideOf(move, leadOf(f)))
        other.down = { direction, cause: result.knockout }
        other.phase = 'fall'
        other.t = 0
        other.move = null
        other.step = null
        other.hop = null
        other.block = null
        loser = 1 - i
        knockoutAt = clock
        f.phase = f.phase === 'strike' ? 'strike' : 'won'
        events.push({ type: 'contact', by: i, move, outcome, damage, stun })
        events.push({ type: 'knockout', who: 1 - i, direction, cause: result.knockout, move })
        f.count.landed++
        return
      }
    }
    if (outcome === 'landed' && move.groin) {
      // down on the side of the leg that kicked it, and up again: the bout goes on
      const direction = [boutSideOf(move, leadOf(f)) === 'R' ? 1 : -1, -1] as const
      Object.assign(other, { down: { direction, cause: 'groin' }, phase: 'fall', t: 0, move: null, step: null, hop: null, block: null } satisfies Partial<BoutFighter>)
      f.count.landed++
      events.push({ type: 'contact', by: i, move, outcome, damage, stun }, { type: 'felled', who: 1 - i, direction, move })
      return
    }
    f.count[outcome === 'landed' ? 'landed' : outcome === 'blocked' ? 'blocked' : outcome === 'slipped' ? 'slipped' : 'missed']++
    events.push({ type: 'contact', by: i, move, outcome, damage, stun })
    if (outcome === 'landed' && other.phase !== 'strike' && other.phase !== 'hop') {
      other.phase = 'hurt'
      other.t = (move.zone === 'head' ? -R.hurt.head : -R.hurt.body) * (1 + other.vitals.state.stun)
      other.step = null
      other.block = null
    } else if ((outcome === 'blocked' || outcome === 'slipped') && random() < R.counter[other.spec.skill]) other.think = Math.min(other.think, 0.05)
  }

  const stepFighter = (i: number, dt: number): void => {
    const f = fighters[i]!
    const other = fighters[1 - i]!
    f.t += dt
    f.vitals.step(dt, f.phase !== 'done' && f.phase !== 'won')
    switch (f.phase) {
      case 'walk': {
        const away = i === 0 ? -1 : 1
        const to = { x: centre.x + axis.x * away * R.meet, z: centre.z + axis.z * away * R.meet }
        const dx = to.x - f.place.x
        const dz = to.z - f.place.z
        const left = Math.hypot(dx, dz)
        const go = Math.min(left, R.walkSpeed * dt)
        const yaw = left > 0.05 ? Math.atan2(dx, dz) : bearingTo(f.place, other.place)
        f.place = { x: f.place.x + (left > 0 ? (dx / left) * go : 0), z: f.place.z + (left > 0 ? (dz / left) * go : 0), yaw }
        if (left - go < 1e-3) {
          f.place = { ...f.place, yaw: bearingTo(f.place, other.place) }
          f.phase = 'guard'
          f.t = 0
        }
        return
      }
      case 'guard':
      case 'block':
        if (f.block && clock > f.blockUntil) {
          f.block = null
          if (f.phase === 'block') f.phase = 'guard'
        }
        if (loser !== null) {
          if (loser === 1 - i) {
            f.phase = 'won'
            f.t = 0
          }
          return
        }
        meet(i)
        // (one brought down is let up: nobody of the bout strikes a body on the floor)
        if (f.phase !== 'guard' || other.phase === 'walk' || !standing(other)) return
        f.think -= dt
        if (f.think <= 0) choose(i)
        return
      case 'step':
      case 'slip':
        if (advanceStep(f, dt)) {
          f.phase = loser === 1 - i ? 'won' : 'guard'
          f.t = 0
          f.think = Math.min(f.think, 0.15)
        }
        if (loser === null) meet(i)
        return
      case 'hop': {
        const hop = f.hop!
        const back = hop.backAt(Math.min(f.t, hop.seconds))
        f.place = { x: hop.start.x - Math.sin(hop.start.yaw) * back, z: hop.start.z - Math.cos(hop.start.yaw) * back, yaw: hop.start.yaw }
        if (f.t >= hop.seconds) {
          f.hop = null
          f.phase = loser === 1 - i ? 'won' : 'guard'
          f.t = 0
        }
        return
      }
      case 'strike': {
        const move = f.move!
        f.moveT += dt * f.vitals.speed()
        if (!f.contacted && f.moveT >= move.contact) {
          f.contacted = true
          contact(i)
        }
        if (f.moveT >= move.end) {
          f.move = null
          f.phase = loser === 1 - i ? 'won' : 'guard'
          f.t = 0
          f.think = drawIn(R.think[f.spec.skill]) / Math.max(0.5, f.vitals.speed())
        }
        return
      }
      case 'hurt':
        if (f.t >= 0) {
          f.phase = 'guard'
          f.t = 0
          f.think = 0.2
        }
        return
      case 'fall': {
        const times = fallTimes(i, f.down!.direction, f.down!.cause === 'groin' ? 'groin' : 'knockout')
        if (f.t >= times.fall) {
          f.phase = 'out'
          f.t = 0
        }
        return
      }
      case 'out': {
        const times = fallTimes(i, f.down!.direction, f.down!.cause === 'groin' ? 'groin' : 'knockout')
        if (f.t >= times.lie) {
          f.phase = 'rise'
          f.t = 0
          if (f.down!.cause !== 'groin') f.vitals.wake()
          events.push({ type: 'rise', who: i })
        }
        return
      }
      case 'rise': {
        const times = fallTimes(i, f.down!.direction, f.down!.cause === 'groin' ? 'groin' : 'knockout')
        if (f.t >= times.rise && f.down!.cause === 'groin') {
          f.phase = 'guard'
          f.t = 0
          f.think = 0.4
          f.down = null
        } else if (f.t >= times.rise) {
          f.phase = 'done'
          f.t = 0
          if (!over && other.phase === 'done') finish()
        }
        return
      }
      case 'won':
        if (f.t >= R.winnerGuard) {
          f.phase = 'done'
          f.t = 0
          if (!over && other.phase === 'done') finish()
        }
        return
      case 'done':
        return
    }
  }
  const finish = (): void => {
    over = true
    events.push({ type: 'end', winner: 1 - (loser ?? 0), seconds: clock })
  }
  /** Bodies never walk into each other: the one stepping (or both) is put back to `apart`. */
  const keepApart = (): void => {
    const [a, b] = fighters
    if (!standing(a) || !standing(b)) return
    const dx = b.place.x - a.place.x
    const dz = b.place.z - a.place.z
    const d = Math.hypot(dx, dz)
    if (d >= R.apart || d < 1e-6) return
    const push = (R.apart - d) / 2
    a.place = { ...a.place, x: a.place.x - (dx / d) * push, z: a.place.z - (dz / d) * push }
    b.place = { ...b.place, x: b.place.x + (dx / d) * push, z: b.place.z + (dz / d) * push }
  }

  return {
    fighters,
    get clock() {
      return clock
    },
    get loser() {
      return loser
    },
    get knockoutAt() {
      return knockoutAt
    },
    get over() {
      return over
    },
    reachExcess,
    hop(who, hop) {
      const f = fighters[who]!
      if (over || loser !== null || f.phase !== 'guard' || !standing(fighters[1 - who]!)) return false
      f.hop = { ...hop, start: f.place }
      f.phase = 'hop'
      f.t = 0
      f.block = null
      return true
    },
    step(dt) {
      events.length = 0
      if (over || dt <= 0) return events
      clock += dt
      stepFighter(0, dt)
      stepFighter(1, dt)
      keepApart()
      return events
    },
  }
}
