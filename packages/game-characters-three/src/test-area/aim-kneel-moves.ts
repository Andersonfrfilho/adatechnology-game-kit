import { skeleton as pure } from '@adatechnology/game-characters'

const { AIM_KNEEL, AIM_PRONE } = pure.ground
const CRAWL = 'crawl_prone'
/** How the body crouches with a gun: on the knee of `side`, lower, sitting on that `heel`, bowed to the `ankle` of the other leg, or face down on its `belly`. */
export type AimKneel = { readonly side: pure.Side; readonly on: 'knee' | 'heel' | 'ankle' | 'belly'; /** It goes down on it standing too, not only crouched. */ readonly standing?: boolean }
export type KneelMove = keyof typeof AIM_KNEEL | keyof typeof AIM_PRONE | 'crawl'
export type KneelAt = { readonly move: KneelMove; readonly side: pure.Side }

const SIDES = [
  ['R', 'r'],
  ['L', 'l'],
] as const
const NAMED = { ...AIM_KNEEL, ...AIM_PRONE } as const
const MOVES = Object.keys(NAMED) as readonly (keyof typeof NAMED)[]
const CLIPS: ReadonlyMap<string, KneelAt> = new Map(MOVES.flatMap((move) => SIDES.map(([side, letter]) => [NAMED[move](letter), { move, side }] as const)))
/** The crawl is one clip for both hands. */
const CRAWLS = { move: 'crawl', side: 'R' } as const satisfies KneelAt
export const kneelAtOf = (clip: string): KneelAt | null => (clip === CRAWL ? CRAWLS : (CLIPS.get(clip) ?? null))
export const kneelClipOf = (move: KneelMove, side: pure.Side): string => (move === 'crawl' ? CRAWL : NAMED[move](side === 'R' ? 'r' : 'l'))
/** On its belly, or on its way there or back. */
export const isProneMove = (move: KneelMove): boolean => move === 'crawl' || move in AIM_PRONE

/** Seconds of the fades that carry no move of their own: to and from the crouched walk, and from one knee to the other. */
const SHIFT = 0.4
const JOIN = 0.2
/** The move that undoes another: turned round halfway, the body goes back from where it is. */
const BACK: Partial<Record<KneelMove, KneelMove>> = { down: 'up', up: 'down', sit: 'unsit', unsit: 'sit', bow: 'unbow', unbow: 'bow' }

/** What the body goes on with once on its knee, and what each move off it is for. */
const FROM_KNEE = { knee: 'held', heel: 'sit', ankle: 'bow', belly: 'lie' } as const satisfies Record<AimKneel['on'], KneelMove>
const OF = { sit: 'heel', seated: 'heel', unsit: 'heel', bow: 'ankle', bowed: 'ankle', unbow: 'ankle' } as const

export type KneelStep = {
  /** The kneel's clip to start, or `leave`: the clip the gait asks for. */
  readonly start: KneelMove | 'leave'
  /** The share of the clip it starts at. */
  readonly from: number
  readonly fade: number
}
export type KneelView = {
  readonly at: KneelAt | null
  /** How much of the clip playing is behind, 0 to 1. */
  readonly share: number
  readonly wanted: AimKneel | null
  /** What the body does once off the knee. */
  readonly after: 'stand' | 'other'
  /** The room walks it. */
  readonly moving?: boolean
  /** The body is already bent (a squat, a crouched walk): it goes to the knee without standing up first. */
  readonly bent: boolean
}
/** What the kneeling body plays next; null keeps the clip it is in. Only for a body kneeling or told to. */
const CRAWL_FADE = 0.25
/** On the belly: a move there or back is finished before the other starts, and nothing but getting up leads off it. */
const proneStepOf = ({ at, share, wanted, moving = false }: KneelView & { readonly at: KneelAt }): KneelStep | null => {
  const go = (start: KneelMove, fade = JOIN): KneelStep => ({ start, from: 0, fade })
  if (at.move === 'rise') return share < 1 ? null : go('held')
  if (at.move === 'lie' && share < 1) return null
  if (wanted?.on !== 'belly') return go('rise', at.move === 'crawl' ? CRAWL_FADE : JOIN)
  if (moving) return at.move === 'crawl' ? null : go('crawl', CRAWL_FADE)
  return at.move === 'lain' ? null : go('lain', at.move === 'crawl' ? CRAWL_FADE : JOIN)
}
export const kneelStepOf = (view: KneelView): KneelStep | null => {
  const { at, share, wanted, after, bent } = view
  if (at && isProneMove(at.move)) return proneStepOf({ ...view, at })
  if (!at) return bent ? { start: 'held', from: 0, fade: SHIFT } : { start: 'down', from: 0, fade: JOIN }
  if (wanted && wanted.side !== at.side) return { start: 'held', from: 0, fade: SHIFT }
  if (!wanted && after === 'other') return { start: 'leave', from: 0, fade: SHIFT }
  const isOver = share >= 1
  const back = (): KneelStep => ({ start: BACK[at.move]!, from: 1 - Math.min(1, share), fade: JOIN })
  const go = (start: KneelStep['start']): KneelStep => ({ start, from: 0, fade: JOIN })
  const on = wanted?.on
  switch (at.move) {
    case 'down':
      if (!on) return back()
      return isOver ? go(FROM_KNEE[on]) : null
    case 'up':
      if (on) return back()
      return isOver ? go('leave') : null
    case 'held':
      if (!on) return go('up')
      return on === 'knee' ? null : go(FROM_KNEE[on])
    case 'sit':
    case 'bow':
      if (on !== OF[at.move]) return back()
      return isOver ? go(at.move === 'sit' ? 'seated' : 'bowed') : null
    case 'seated':
    case 'bowed':
      return on === OF[at.move] ? null : go(at.move === 'seated' ? 'unsit' : 'unbow')
    case 'unsit':
    case 'unbow':
      if (on === OF[at.move]) return back()
      if (!isOver) return null
      return go(on ? FROM_KNEE[on] : 'up')
    default:
      return null
  }
}
