import { LOADS_THEN_WORKS, RELOAD_STAGES } from './reload-stages'
import type { FirearmAction, ReloadKind, ReloadRequest, ReloadStageId, WeaponAction } from './types'

export type ReloadableAction = Extract<WeaponAction, { kind: 'firearm' | 'launcher' }>

export interface ReloadPlan {
  readonly kind: ReloadKind
  /** Seconds per round when the weapon loads one at a time, null when the whole magazine goes in at once. */
  readonly step: number | null
  /** Seconds until the first round (or the whole magazine) is in. */
  readonly first: number
  /** Seconds of the whole reload; the stages are placed along it. */
  readonly total: number
  /** Rounds that go in one at a time (0 when the whole magazine goes in at once). */
  readonly rounds: number
  /** Seconds after the last round for the action to be worked (the pump, the lever, the charging handle of an empty tube), 0 when there is none. */
  readonly tail: number
}

/** Seconds the action takes to be worked after an empty tube is loaded when the rule gives no `timings.cycle`. */
export const ACTION_WORK_SECONDS = 0.5
/** Share of the weapon's reload a round already in the hand takes to be put in: the hand's trip to the body for it (the bow's quiver: 0.05 to 0.35 of the clip, and back) is left out. */
export const HELD_ROUND_SHARE = 0.4
/** Seconds the last round of an empty tube takes to be seated (the hand puts it in, leaves the port and is back on the grip) before the action is worked. */
export const ACTION_DELAY_SECONDS = 0.6
/** Seconds a revolver loaded round by round takes before the first round can go in (latch, cylinder out, cases out), and after the last one to be closed and gripped again. */
export const REVOLVER_OPEN_SECONDS = 1.2
/** Share of the trip of a round at which it is in its chamber: a reload interrupted from then on keeps it. */
export const REVOLVER_SEATED_SHARE = 0.9
export const REVOLVER_CLOSE_SECONDS = 0.86

export const isReloadable = (action: WeaponAction): action is ReloadableAction => action.kind === 'firearm' || action.kind === 'launcher'

const baseSeconds = (action: ReloadableAction): number => action.timings?.reload ?? action.reload

const secondsPerRound = (action: ReloadableAction): number | undefined => {
  if (action.kind !== 'firearm') return undefined
  return action.timings?.perRound ?? (action.perRound ? baseSeconds(action) : undefined)
}

const pickKind = (action: ReloadableAction, ammo: number, oneAtATime: boolean, request: ReloadRequest): ReloadKind => {
  if (action.kind === 'launcher') return action.disposable ? 'empty' : 'tactical'
  if (request === 'one_by_one' && oneAtATime) return 'one_by_one'
  if (request === 'full') return ammo === 0 ? 'empty' : 'tactical'
  if (oneAtATime && (action.family === 'revolver' || ammo > 0)) return 'one_by_one'
  return ammo === 0 ? 'empty' : 'tactical'
}

/** How a reload goes: tactical (a magazine swap), empty (with the action to work after) or one by one; `full` loads a revolver all at once with a speed loader. */
export const planReload = (action: ReloadableAction, ammo: number, capacity: number, reserve: number, request: ReloadRequest): ReloadPlan => {
  if (request === 'in_hand') {
    const seconds = secondsPerRound(action) ?? baseSeconds(action) * HELD_ROUND_SHARE
    return { kind: 'in_hand', step: null, first: seconds, total: seconds, rounds: 1, tail: 0 }
  }
  const perRound = secondsPerRound(action)
  const revolver = action.kind === 'firearm' && action.family === 'revolver'
  const oneAtATime = perRound !== undefined && request !== 'full'
  const kind = pickKind(action, ammo, oneAtATime, request)
  if (perRound !== undefined && oneAtATime && (kind === 'one_by_one' || (kind === 'empty' && action.kind === 'firearm' && !revolver))) {
    const rounds = Math.max(1, Math.min(capacity - ammo, reserve))
    const loading = rounds * perRound
    const works = kind === 'empty' && action.kind === 'firearm' && action.family !== undefined && LOADS_THEN_WORKS.has(action.family)
    // the last round needs `ACTION_DELAY_SECONDS` to be seated before the action is worked, and the closing stage sits at a fraction of the reload (the tables, 0.87 to 0.89): the
    // action never starts before the last round is in and seated
    const closingAt = works && action.family ? RELOAD_STAGES[action.family].empty.find((entry) => entry.stage !== 'round_in')?.at ?? 0.88 : 0.88
    const tail = works ? Math.max(ACTION_DELAY_SECONDS + (action.timings?.cycle ?? ACTION_WORK_SECONDS), (loading + ACTION_DELAY_SECONDS) / closingAt - loading) : 0
    const opens = revolver ? REVOLVER_OPEN_SECONDS : 0
    const closes = revolver ? REVOLVER_CLOSE_SECONDS : tail
    return { kind, step: perRound, first: opens + perRound, total: opens + loading + closes, rounds, tail: closes }
  }
  const seconds = kind === 'empty' ? action.timings?.reloadEmpty ?? baseSeconds(action) : baseSeconds(action)
  return { kind, step: null, first: seconds, total: seconds, rounds: 0, tail: 0 }
}

/** The action worked on a tube left or cut short with nothing chambered: the round in hand seated, the stroke, and the closing stage of the family's table. */
export const planChambering = (action: FirearmAction): { readonly seconds: number; readonly closesAt: number; readonly stage: ReloadStageId | undefined } => {
  const closing = action.family ? RELOAD_STAGES[action.family].empty.find((entry) => entry.stage !== 'round_in') : undefined
  return { seconds: ACTION_DELAY_SECONDS + (action.timings?.cycle ?? ACTION_WORK_SECONDS), closesAt: ACTION_DELAY_SECONDS, stage: closing?.stage }
}

/** A round put into a tube lying on the belly, as shares of its time: the hand down at the belt, the shell taken, at the port. The elbow goes a metre round the shoulder each way: the most of the round is the way. */
export const TUBE_ROUND_LYING = { atBelt: 0.41, leaves: 0.455, atPort: 0.9 } as const

/**
 * Seconds longer than from the port the support hand takes to the forend with a round cut short at `share` of its time (`perRound` seconds at the gun's own pace): a body slowed (`pace` over 1) brings it back the way round the flank it went, no quicker than
 * it brings a shell. At the gun's own pace none: the shot's stroke begins no sooner than the hand is there.
 */
export const handBackSeconds = ({ share, perRound, pace }: { readonly share: number; readonly perRound: number; readonly pace: number }): number => {
  if (pace <= 1) return 0
  const { atBelt, leaves, atPort } = TUBE_ROUND_LYING
  const away = share < leaves ? Math.min(1, share / atBelt) : Math.max(0, (atPort - share) / (atPort - leaves))
  return away * (atPort - leaves) * perRound * pace
}

/** The same reload done `pace` times slower (faster under 1): lying on the belly, hurt, tired. */
export const pacedReload = (plan: ReloadPlan, pace: number): ReloadPlan =>
  pace === 1 ? plan : { ...plan, step: plan.step === null ? null : plan.step * pace, first: plan.first * pace, total: plan.total * pace, tail: plan.tail * pace }

/** The steps of a reload with the time they happen, scaled to the duration of this weapon's reload. */
export const reloadStages = (action: ReloadableAction, plan: ReloadPlan, startAt: number): { stage: ReloadStageId; at: number }[] => {
  if (!action.family) return []
  // a round from the hand goes in as one round of a round-by-round reload does
  return RELOAD_STAGES[action.family][plan.kind === 'in_hand' ? 'one_by_one' : plan.kind].map((entry) => ({ stage: entry.stage, at: startAt + entry.at * plan.total }))
}
