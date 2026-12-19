import type { DemoSequence, SequenceKey } from './demo-sequences'
import { boxDistance, createProbe, shellPointsOf } from './obstacle-check'
import type { Penetration, PlacedObstacle } from './obstacle-check'
import { mantlePlans, mantleReach } from './obstacle-mantle'
import { plansOf, stepOverReach, vaultReach } from './obstacle-plans'
import type { ObstacleKind } from './obstacle-plans'
import { solvePlan } from './obstacle-solve'
import type { Obstacle, Plan } from './obstacle-solve'
import { clampedNames, createPosedSkeleton, lowestSupport, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * The moves that cross an obstacle (owner, 2026-12-17): "Passar por cima" (`step_over`), "Pular o obstáculo" (`vault`), "Subir no obstáculo" (`mantle`) and "Passar por baixo" (`crouch_under`). Each is made for a body
 * and an obstacle (a box: `Obstacle`) by `obstacleMoveOf`, which solves the plan (`obstacle-plans.ts`) into key poses, reads the result against the box (`obstacle-check.ts`) and says whether the body can do it at all:
 * a body that cannot is `ok: false` with the reason, never given a fake animation. The numbers of the verdict are fixed targets; none is loosened to make a move pass.
 */
export type { Obstacle, ObstacleKind }
export { OBSTACLE_KINDS } from './obstacle-plans'

type Localized = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * What a choice of the room's 'Obstáculo' control is: the box (none for no obstacle), the move that crosses it (none when no move applies) and every move the room offers for it, that one first (a top a body
 * can stand on is also climbed onto: `mantle`).
 */
export type ObstaclePreset = { readonly id: string; readonly name: Localized; readonly obstacle: Obstacle | null; readonly move: ObstacleKind | null; readonly moves: readonly ObstacleKind[] }

export const OBSTACLE_MOVE_NAMES: Readonly<Record<ObstacleKind, Localized>> = {
  step_over: { en: 'Step over', 'pt-BR': 'Passar por cima' },
  vault: { en: 'Vault', 'pt-BR': 'Pular o obstáculo' },
  mantle: { en: 'Climb onto', 'pt-BR': 'Subir no obstáculo' },
  crouch_under: { en: 'Crouch under', 'pt-BR': 'Passar por baixo' },
}

/** The phase captions of the moves (the labels of their plans), in both languages. */
export const OBSTACLE_CAPTIONS: Readonly<Record<string, Localized>> = {
  stand: { en: 'stand', 'pt-BR': 'em pé' },
  'lead foot lifts': { en: 'lead foot lifts', 'pt-BR': 'pé da frente sobe' },
  over: { en: 'over', 'pt-BR': 'por cima' },
  'lead lands': { en: 'lead lands', 'pt-BR': 'pé da frente pousa' },
  'trail foot lifts': { en: 'trail foot lifts', 'pt-BR': 'pé de trás sobe' },
  'trail lands': { en: 'trail lands', 'pt-BR': 'pé de trás pousa' },
  crouched: { en: 'crouched', 'pt-BR': 'agachado' },
  steps: { en: 'steps', 'pt-BR': 'passos' },
  'under the beam': { en: 'under the beam', 'pt-BR': 'sob a viga' },
  'stands up': { en: 'stands up', 'pt-BR': 'levanta' },
  'approach step': { en: 'approach step', 'pt-BR': 'passo de aproximação' },
  'hands planted': { en: 'hands planted', 'pt-BR': 'mãos apoiadas' },
  'take-off': { en: 'take-off', 'pt-BR': 'impulso' },
  'hands let go': { en: 'hands let go', 'pt-BR': 'mãos soltam' },
  lands: { en: 'lands', 'pt-BR': 'pousa' },
  'lead foot up': { en: 'lead foot up', 'pt-BR': 'pé da frente sobe' },
  'lead foot on top': { en: 'lead foot on top', 'pt-BR': 'pé da frente no topo' },
  'trail foot up': { en: 'trail foot up', 'pt-BR': 'pé de trás sobe' },
  'both feet on top': { en: 'both feet on top', 'pt-BR': 'os dois pés no topo' },
  'stands on top': { en: 'stands on top', 'pt-BR': 'em pé no topo' },
  dip: { en: 'dip', 'pt-BR': 'agacha' },
  hop: { en: 'hop', 'pt-BR': 'pulo' },
  'hands on top': { en: 'hands on top', 'pt-BR': 'mãos no topo' },
  press: { en: 'press', 'pt-BR': 'empurra com os braços' },
  'knee up': { en: 'knee up', 'pt-BR': 'joelho sobe' },
}

/** The obstacles of the room: the depth of each is what its move needs (a box to step over is shallow, a ledge to climb is deep enough to stand on). */
export const OBSTACLE_PRESETS: readonly ObstaclePreset[] = [
  { id: 'none', name: { en: 'None', 'pt-BR': 'Nenhum' }, obstacle: null, move: null, moves: [] },
  { id: 'low_box', name: { en: 'Low box 0.4 m', 'pt-BR': 'Caixa baixa 0,4 m' }, obstacle: { height: 0.4, depth: 0.15, width: 1.2 }, move: 'step_over', moves: ['step_over', 'mantle'] },
  { id: 'parapet', name: { en: 'Parapet 0.9 m', 'pt-BR': 'Mureta 0,9 m' }, obstacle: { height: 0.9, depth: 0.3, width: 1.2 }, move: 'vault', moves: ['vault', 'mantle'] },
  { id: 'ledge', name: { en: 'Ledge 1.2 m', 'pt-BR': 'Platô 1,2 m' }, obstacle: { height: 1.2, depth: 0.8, width: 1.2 }, move: 'mantle', moves: ['mantle'] },
  { id: 'wall', name: { en: 'High wall 1.8 m', 'pt-BR': 'Muro alto 1,8 m' }, obstacle: { height: 1.8, depth: 0.3, width: 1.2 }, move: null, moves: [] },
  { id: 'beam', name: { en: 'Low beam at 1.1 m', 'pt-BR': 'Viga baixa a 1,1 m' }, obstacle: { height: 0.2, depth: 0.2, width: 1.4, base: 1.1 }, move: 'crouch_under', moves: ['crouch_under'] },
]

/** What the room says when an obstacle has no move that crosses it. */
export const OBSTACLE_TOO_HIGH: Localized = { en: 'Obstacle too high for any move', 'pt-BR': 'Obstáculo alto demais' }

/** The targets every move is read against, metres. None is relaxed to make a move pass. */
export const OBSTACLE_LIMITS = {
  /** A part of the body inside the box or under the floor, deeper than this, fails the move. */
  penetration: 0.01,
  /** A sole that is planted is on its surface to this. */
  contact: 0.01,
  /** A palm that is on a surface is on it to this. */
  handContact: 0.01,
  /** The head passes under a beam at least this clear of it. */
  headClearance: 0.03,
  /** A foot passing over the box is at least this clear of it (every point of the sole, all through the move). */
  footClearance: 0.03,
  /** The torso (the hips first) passes over the box at least this clear of it, in a move that takes the body over the top. */
  bodyClearance: 0.03,
  /** The pelvis' step from one key to the next changes by at most this from the step before (at 50 Hz, 50 m/s^2, five times gravity): more is a jump in its path, not a move. */
  pelvisKick: 0.02,
} as const

export type MoveReport = {
  /** The worst the body is inside the box, by part, and under the floor, over the whole move. */
  readonly penetration: Penetration
  /** The worst a planted sole is off its surface, and the worst a palm on a surface is off it (NaN when the move has no hands). */
  readonly soleOff: number
  readonly palmOff: number
  readonly clamped: readonly string[]
  /** For a beam: the closest the torso, neck or head comes to it over the move; Infinity for the others. */
  readonly headClearance: number
  /** The closest the torso, neck or head comes to the box over the move, whatever the box. */
  readonly bodyClearance: number
  /** The closest any point of a sole comes to the box over the move (negative: inside). */
  readonly footClearance: number
  /** The longest the pelvis moves between two keys, and the most its step changes from one key to the next. */
  readonly pelvisStep: number
  readonly pelvisKick: number
}

export type MoveVerdict = { readonly ok: true } | { readonly ok: false; readonly reason: Localized }

export type ObstacleMove = {
  readonly kind: ObstacleKind
  readonly obstacle: Obstacle
  /** The z of the box's front face from the body's feet at the start. */
  readonly front: number
  readonly duration: number
  readonly times: Float64Array
  readonly poses: readonly Float64Array[]
  /** The plan the poses were solved from; null for a move that has none yet. */
  readonly plan: Plan | null
  readonly report: MoveReport
  readonly verdict: MoveVerdict
}

/** The key rate of a move, Hz. */
export const OBSTACLE_MOVE_HZ = 50

const reasonOf = (en: string, pt: string): MoveVerdict => ({ ok: false, reason: { en, 'pt-BR': pt } })
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`

/** Reads the solved poses of a plan against its box. */
const measure = (skeleton: Skeleton, plan: Plan, obstacle: Obstacle, times: Float64Array, poses: readonly Float64Array[]): MoveReport => {
  const probe = createProbe(skeleton)
  const placed: PlacedObstacle = { front: plan.front, obstacle }
  const posed = createPosedSkeleton(skeleton)
  const worst: Penetration = { shell: 0, arms: 0, legs: 0, feet: 0, floor: 0 }
  const here: Penetration = { shell: 0, arms: 0, legs: 0, feet: 0, floor: 0 }
  const clamped = new Set<string>()
  let soleOff = 0
  let palmOff = Number.NaN
  let bodyClearance = Infinity
  let footClearance = Infinity
  let pelvisStep = 0
  let pelvisKick = 0
  let lastY = Number.NaN
  let lastZ = Number.NaN
  let stepY = Number.NaN
  let stepZ = Number.NaN
  const pelvis = skeleton.index.get('pelvis')! * 3
  const hasBeam = (obstacle.base ?? 0) > 0
  const thickness = skeleton.measures.sections.hand.thickness
  const wrist = { L: skeleton.index.get('wristL')!, R: skeleton.index.get('wristR')! }
  const knuckle = { L: skeleton.index.get('middleMCPL')!, R: skeleton.index.get('middleMCPR')! }
  times.forEach((t, k) => {
    poseSkeleton(skeleton, poses[k]!, posed, false)
    for (const name of clampedNames(skeleton, posed)) clamped.add(name)
    probe.measure(posed, placed, here)
    footClearance = Math.min(footClearance, probe.soleGap(posed, placed))
    const y = posed.position[pelvis + 1]!
    const z = posed.position[pelvis + 2]!
    if (k > 0) pelvisStep = Math.max(pelvisStep, Math.hypot(y - lastY, z - lastZ))
    if (k > 1) pelvisKick = Math.max(pelvisKick, Math.hypot(y - lastY - stepY, z - lastZ - stepZ))
    stepY = y - lastY
    stepZ = z - lastZ
    lastY = y
    lastZ = z
    worst.shell = Math.max(worst.shell, here.shell)
    worst.arms = Math.max(worst.arms, here.arms)
    worst.legs = Math.max(worst.legs, here.legs)
    worst.feet = Math.max(worst.feet, here.feet)
    worst.floor = Math.max(worst.floor, here.floor)
    shellPointsOf(skeleton, posed, (x, y, z) => { bodyClearance = Math.min(bodyClearance, boxDistance(placed, x, y, z)) })
    for (const support of plan.supports) {
      if (t < support.from || t > support.to) continue
      if (support.kind === 'foot') soleOff = Math.max(soleOff, Math.abs(lowestSupport(skeleton, posed, support.side) - support.y))
      else {
        const w = wrist[support.side] * 3
        const m = knuckle[support.side] * 3
        const palmY = (posed.position[w + 1]! + posed.position[m + 1]!) / 2 - thickness / 2
        palmOff = Math.max(Number.isNaN(palmOff) ? 0 : palmOff, Math.abs(palmY - support.y))
      }
    }
  })
  return { penetration: worst, soleOff, palmOff, clamped: [...clamped], headClearance: hasBeam ? bodyClearance : Infinity, bodyClearance, footClearance, pelvisStep, pelvisKick }
}

const verdictOf = (report: MoveReport, hasBeam: boolean, over: boolean, onto: boolean): MoveVerdict => {
  const { penetration: p } = report
  const limit = OBSTACLE_LIMITS.penetration
  if (report.clamped.length > 0) return reasonOf(`it would need ${report.clamped[0]} beyond its range`, `exigiria ${report.clamped[0]} além do limite da articulação`)
  if (report.soleOff > OBSTACLE_LIMITS.contact) return reasonOf(`its legs cannot keep a foot on its surface (${cm(report.soleOff)} off)`, `as pernas não mantêm um pé na superfície (${cm(report.soleOff)} fora)`)
  if (report.palmOff > OBSTACLE_LIMITS.handContact) return reasonOf(`its arms cannot keep a palm on the surface (${cm(report.palmOff)} off)`, `os braços não mantêm a palma na superfície (${cm(report.palmOff)} fora)`)
  const parts = [['shell', 'the body', 'o corpo'], ['arms', 'an arm', 'um braço'], ['legs', 'a leg', 'uma perna'], ['feet', 'a foot', 'um pé']] as const
  for (const [key, en, pt] of parts) if (p[key] > limit) return reasonOf(`${en} would go ${cm(p[key])} into the obstacle`, `${pt} entraria ${cm(p[key])} no obstáculo`)
  if (p.floor > limit) return reasonOf(`a foot would go ${cm(p.floor)} under the floor`, `um pé entraria ${cm(p.floor)} no chão`)
  // a move that ends standing on the top has its soles on it: they are read against it by the penetration and the contact, not by a clearance
  if (!onto && report.footClearance < OBSTACLE_LIMITS.footClearance) return reasonOf(`a foot would pass ${cm(report.footClearance)} from the obstacle (it needs ${cm(OBSTACLE_LIMITS.footClearance)})`, `um pé passaria a ${cm(report.footClearance)} do obstáculo (precisa de ${cm(OBSTACLE_LIMITS.footClearance)})`)
  if (report.pelvisKick > OBSTACLE_LIMITS.pelvisKick) return reasonOf(`its pelvis would jump: its step changes by ${cm(report.pelvisKick)} from one key to the next`, `a pelve saltaria: o passo dela muda ${cm(report.pelvisKick)} de um quadro para o seguinte`)
  if (over && report.bodyClearance < OBSTACLE_LIMITS.bodyClearance) return reasonOf(`its hips would pass ${cm(report.bodyClearance)} over the top (they need ${cm(OBSTACLE_LIMITS.bodyClearance)})`, `o quadril passaria a ${cm(report.bodyClearance)} do topo (precisa de ${cm(OBSTACLE_LIMITS.bodyClearance)})`)
  if (hasBeam && report.headClearance < OBSTACLE_LIMITS.headClearance) return reasonOf('it is too tall to pass under the beam, even crouched as low as its legs allow', 'é alto demais para passar sob a viga, mesmo agachado o máximo que as pernas permitem')
  return { ok: true }
}

/** The moves that have a plan (`obstacle-plans.ts`). */
const PLANNED: readonly ObstacleKind[] = ['step_over', 'crouch_under', 'vault', 'mantle']

const cache = new WeakMap<Skeleton, Map<string, ObstacleMove>>()

/** A move with no poses (the body is told why in its verdict). */
const unplanned = (kind: ObstacleKind, obstacle: Obstacle): Omit<ObstacleMove, 'verdict'> => ({ kind, obstacle, front: 0, duration: 0, times: new Float64Array(0), poses: [], plan: null, report: { penetration: { shell: 0, arms: 0, legs: 0, feet: 0, floor: 0 }, soleOff: 0, palmOff: Number.NaN, clamped: [], headClearance: Infinity, bodyClearance: Infinity, footClearance: Infinity, pelvisStep: 0, pelvisKick: 0 } })

/** The move `kind` for `skeleton` and `obstacle`: solved, read against the box, with its verdict (the result is kept per body and obstacle). */
export const obstacleMoveOf = (skeleton: Skeleton, kind: ObstacleKind, obstacle: Obstacle): ObstacleMove => {
  const id = `${kind}:${obstacle.height}:${obstacle.depth}:${obstacle.width}:${obstacle.base ?? 0}`
  let perBody = cache.get(skeleton)
  if (!perBody) cache.set(skeleton, (perBody = new Map()))
  const known = perBody.get(id)
  if (known) return known
  if (!PLANNED.includes(kind)) {
    // no plan for this move yet: it is not made up, the body is told it cannot do it
    const none: ObstacleMove = { ...unplanned(kind, obstacle), verdict: reasonOf('this move is not built yet', 'este movimento ainda não foi construído') }
    perBody.set(id, none)
    return none
  }
  if (kind === 'step_over') {
    // a foot that cannot rise over the top at all, whatever the plan: the body is told how high it gets
    const reach = stepOverReach(skeleton, obstacle)
    if (!reach.ok) {
      const none: ObstacleMove = { ...unplanned(kind, obstacle), verdict: reasonOf(`too short for it: in a step its foot rises at most ${cm(reach.lift)} over the whole range of its hip, knee and ankle, and the top needs ${cm(reach.needs)}`, `baixo demais para isso: num passo o pé sobe no máximo ${cm(reach.lift)} em toda a amplitude do quadril, do joelho e do tornozelo, e o topo pede ${cm(reach.needs)}`) }
      perBody.set(id, none)
      return none
    }
  }
  if (kind === 'vault') {
    // a top too near its shoulders to push down on: the body is told how far below them it is
    const reach = vaultReach(skeleton, obstacle)
    if (!reach.ok) {
      const none: ObstacleMove = { ...unplanned(kind, obstacle), verdict: reasonOf(`too short for it: the top is ${cm(reach.below)} below its shoulders, and its hands push the body up over it only from ${cm(reach.needs)} below (half its arm)`, `baixo demais para isso: o topo fica ${cm(reach.below)} abaixo dos ombros, e as mãos só empurram o corpo por cima dele a partir de ${cm(reach.needs)} abaixo (meio braço)`) }
      perBody.set(id, none)
      return none
    }
  }
  if (kind === 'mantle') {
    // a top neither a step nor the hands at the top of the highest hop reach: the body is told how high its shoulder gets and how far its arm reaches
    const reach = mantleReach(skeleton, obstacle)
    if (!reach.ok) {
      const none: ObstacleMove = { ...unplanned(kind, obstacle), verdict: reasonOf(`too short for it: at the top of its highest hop its shoulder is at ${cm(reach.shoulder)} and its arm reaches ${cm(reach.reach)} from it, ${cm(reach.shoulder + reach.reach)} in all, under the top at ${cm(reach.top)}`, `baixo demais para isso: no pulo mais alto o ombro fica a ${cm(reach.shoulder)} e o braço alcança ${cm(reach.reach)} a partir dele, ${cm(reach.shoulder + reach.reach)} ao todo, abaixo do topo a ${cm(reach.top)}`) }
      perBody.set(id, none)
      return none
    }
  }
  // the plans are tried in order: the first the checks pass is the move; when none does, the body is told why the first fails
  let move: ObstacleMove | null = null
  for (const make of kind === 'mantle' ? mantlePlans(skeleton, obstacle) : plansOf(skeleton, kind, obstacle)) {
    const plan = make()
    const count = Math.round(plan.duration * OBSTACLE_MOVE_HZ) + 1
    const times = Float64Array.from({ length: count }, (_, k) => k / OBSTACLE_MOVE_HZ)
    const poses = Array.from({ length: count }, () => new Float64Array(skeleton.poseSize))
    solvePlan(skeleton, plan, times, poses)
    const report = measure(skeleton, plan, obstacle, times, poses)
    const tried: ObstacleMove = { kind, obstacle, front: plan.front, duration: plan.duration, times, poses, plan, report, verdict: verdictOf(report, (obstacle.base ?? 0) > 0, kind === 'vault', kind === 'mantle') }
    if (!move) move = tried
    if (tried.verdict.ok) {
      move = tried
      break
    }
  }
  perBody.set(id, move!)
  return move!
}

/** The poses of a move as a sequence the room plays like any other (an absolute root, one smooth curve through the keys, once). */
export const obstacleSequenceOf = (skeleton: Skeleton, move: ObstacleMove): DemoSequence => {
  if (!move.verdict.ok || !move.plan) throw new Error(`obstacle move ${move.kind}: no sequence for a body that cannot do it`)
  const labels = new Map(move.plan.labels.map(([t, text]) => [Math.round(t * OBSTACLE_MOVE_HZ), text]))
  const keys: SequenceKey[] = move.poses.map((pose, k) => {
    const angles: Record<string, number> = {}
    skeleton.defs.forEach((def, j) => {
      def.axes.forEach((axis, a) => {
        const value = pose[skeleton.slot[j]! + a]!
        if (value !== 0) angles[`${def.id}.${axis.name}`] = value
      })
    })
    const label = labels.get(k)
    return { t: move.times[k]!, angles, root: [pose[0]!, pose[1]!, pose[2]!] as const, ...(label ? { label } : {}) }
  })
  return { id: move.kind, name: OBSTACLE_MOVE_NAMES[move.kind], duration: move.duration, keys, continuous: true, loop: false, absolute: true }
}
