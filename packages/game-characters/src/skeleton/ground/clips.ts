import type { AnimationCategory, BodyAnimation } from '../animation-catalogue'
import type { SequenceKey } from '../demo-sequences'
import type { BodyMeasures } from '../measures'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import { GROUND_POSTURES, GROUND_SOURCES } from './postures'
import type { GroundPostureId } from './postures'
import { lowestOfParts, solveGroundPosture } from './solve'
import type { SolvedKey } from './solve'
import { groundVolumeOf, partIndex } from './volume'
import type { GroundPart, GroundVolume } from './volume'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * The ground clips (owner, 2026-12-15): each a chain of postures of `GROUND_POSTURES` with the time between them, solved for one body. They are building blocks: an interaction
 * (push, stumble, fall, lie, get up, help up) chains them with `groundKeysOf` (its `start` and `at` continue a chain where another ended), and the mannequin area plays each one alone, from standing back to standing.
 *
 * A key names a posture, the seconds since the key before (`after`), how long the body holds it (`hold`, a static phase: the contacts touch and the centre of mass stands over the
 * support), and the parts that stay where they were in the key before (`anchor`: a foot that does not slide, the buttocks that land under where they were). Between keys the angles
 * blend (smoothstep, as every clip of the catalogue) and the whole body stays on the floor (`groundBody`).
 *
 * Durations: no source opened gives the time to crouch, kneel or sit down (the floor-rise studies time the whole rise: Schwickert et al. 2016, 3.7 s from lying to standing at 20 to
 * 50 years); the times of a transition here are declared estimates, at real time, and grow with age by the ratio of the older to the younger medians of that study (5.7 / 3.7 at 60
 * and over, linear from 50): Alexander et al. 1997 found healthy older adults about twice as slow.
 */
export type GroundClipKey = {
  readonly posture: GroundPostureId
  /** Seconds since the key before, at the reference age (the first key: 0). */
  readonly after: number
  /** Seconds the posture is held after reaching it (a static phase). */
  readonly hold?: number
  readonly anchor?: readonly GroundPart[]
  /** The caption from this key on. */
  readonly label: string
}

export type GroundClipDef = {
  readonly id: string
  readonly name: Names
  readonly sources: readonly (keyof typeof GROUND_SOURCES)[]
  /** The keys for a body (the strategy may depend on it). */
  keys(m: BodyMeasures): readonly GroundClipKey[]
}

export const GROUND_CAPTIONS: Readonly<Record<string, Names>> = {
  stand: { en: 'stand', 'pt-BR': 'em pé' },
  down: { en: 'down', 'pt-BR': 'descer' },
  hold: { en: 'hold', 'pt-BR': 'manter' },
  up: { en: 'up', 'pt-BR': 'subir' },
  kneel: { en: 'kneel', 'pt-BR': 'ajoelhar' },
  sit: { en: 'sit', 'pt-BR': 'sentar' },
}

const FEET: readonly GroundPart[] = ['ballL', 'ballR']
const BUTTOCKS: readonly GroundPart[] = ['buttockL', 'buttockR']
const key = (posture: GroundPostureId, after: number, label: string, extra: Partial<GroundClipKey> = {}): GroundClipKey => ({ posture, after, label, ...extra })

/** Stand, go down to a posture in `after` seconds with `anchor` in place, hold it, and come back up. */
const downAndUp = (target: GroundPostureId, after: number, anchor: readonly GroundPart[], hold: number): readonly GroundClipKey[] => [
  key('stand', 0, 'stand', { hold: 0.6 }),
  key(target, after, 'hold', { anchor, hold }),
  key('stand', after, 'stand', { anchor, hold: 0.6 }),
]

export const GROUND_CLIPS: readonly GroundClipDef[] = [
  {
    id: 'crouch_half',
    name: { en: 'Crouch (half)', 'pt-BR': 'Agachar (meio)' },
    sources: ['hemmerich2006', 'yamasaki2010', 'kasuyama2009'],
    keys: () => downAndUp('crouch_half', 0.9, FEET, 2),
  },
  {
    id: 'squat_full',
    name: { en: 'Crouch (full squat)', 'pt-BR': 'Agachar (cócoras)' },
    sources: ['hemmerich2006', 'ganokroj2021', 'yamasaki2010', 'kasuyama2009'],
    keys: () => downAndUp('squat_full', 1.2, FEET, 2),
  },
  {
    id: 'kneel_one',
    name: { en: 'Kneel on one knee', 'pt-BR': 'Ajoelhar (um joelho)' },
    sources: ['vansant1988'],
    keys: () => downAndUp('kneel_one', 1.3, ['ballL'], 2),
  },
  {
    id: 'kneel_both',
    name: { en: 'Kneel on both knees', 'pt-BR': 'Ajoelhar (dois joelhos)' },
    sources: ['ganokroj2021', 'vansant1988'],
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.6 }),
      key('kneel_one', 1.3, 'down', { anchor: ['ballL'] }),
      key('kneel_both', 0.9, 'hold', { anchor: ['kneeR'], hold: 2 }),
      key('kneel_one', 0.9, 'up', { anchor: ['kneeR'] }),
      key('stand', 1.3, 'stand', { anchor: ['ballL'], hold: 0.6 }),
    ],
  },
  {
    id: 'sit_cross',
    name: { en: 'Sit on the floor (legs crossed)', 'pt-BR': 'Sentar no chão (pernas cruzadas)' },
    sources: ['ganokroj2021', 'hemmerich2006'],
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.6 }),
      key('squat_full', 1.2, 'down', { anchor: FEET }),
      key('sit_cross', 1.2, 'sit', { anchor: BUTTOCKS, hold: 3 }),
      key('squat_full', 1.4, 'up', { anchor: BUTTOCKS }),
      key('stand', 1.4, 'stand', { anchor: FEET, hold: 0.6 }),
    ],
  },
  {
    id: 'sit_long',
    name: { en: 'Sit on the floor (legs out)', 'pt-BR': 'Sentar no chão (pernas esticadas)' },
    sources: ['ganokroj2021'],
    keys: () => [
      key('stand', 0, 'stand', { hold: 0.6 }),
      key('squat_full', 1.2, 'down', { anchor: FEET }),
      key('sit_long', 1.3, 'sit', { anchor: BUTTOCKS, hold: 3 }),
      key('squat_full', 1.5, 'up', { anchor: BUTTOCKS }),
      key('stand', 1.4, 'stand', { anchor: FEET, hold: 0.6 }),
    ],
  },
]

/** How much slower an older body moves through a floor transfer: 1 to 50 years, the ratio of the medians of Schwickert et al. 2016 (5.7 / 3.7 s) from 60 on, linear between. */
export const timeScaleOf = (m: Pick<BodyMeasures, 'age'>): number => 1 + (5.7 / 3.7 - 1) * Math.min(1, Math.max(0, (m.age - 50) / 10))

/** A solved posture of a body, cached per body (a posture is solved once whatever clip uses it). */
type Solved = SolvedKey & { readonly variant: number; readonly met: boolean }
const SOLVED = new WeakMap<Skeleton, { volume: GroundVolume; postures: Map<GroundPostureId, Solved> }>()

/** The ground volume and the solved postures of a body (made on first use). */
export const groundOf = (skeleton: Skeleton): { readonly volume: GroundVolume; posture(id: GroundPostureId): Solved } => {
  let entry = SOLVED.get(skeleton)
  if (!entry) {
    entry = { volume: groundVolumeOf(skeleton), postures: new Map() }
    SOLVED.set(skeleton, entry)
  }
  const { volume, postures } = entry
  return {
    volume,
    posture(id) {
      let solved = postures.get(id)
      if (!solved) {
        solved = solveGroundPosture(volume, GROUND_POSTURES[id](skeleton.measures))
        postures.set(id, solved)
      }
      return solved
    },
  }
}

/** A key of a ground clip solved for a body: the pose key of the catalogue, the posture, and the span it is held over. */
export type GroundSequenceKey = SequenceKey & { readonly posture: GroundPostureId; readonly holdUntil: number }

const P = new Float64Array(3)
const Q = new Float64Array(3)

/** The mean place over the floor (x, z) of the lowest points of `parts` of a posed body, shifted by (dx, dz). */
const placeOf = (volume: GroundVolume, posed: PosedSkeleton, parts: readonly GroundPart[], out: Float64Array): void => {
  out[0] = 0
  out[2] = 0
  for (const part of parts) {
    lowestOfParts(volume, posed, [partIndex(part)], P)
    out[0] = out[0]! + P[0]! / parts.length
    out[2] = out[2]! + P[2]! / parts.length
  }
}

/**
 * The keys of a chain of ground keys for a body, starting at time `start` with the root at (x, z) = `at` for the first key: each key's root moves the body over the floor so its
 * anchored parts stay where they were in the key before. Every time is scaled by `timeScaleOf` the body.
 */
export function groundKeysOf(skeleton: Skeleton, keys: readonly GroundClipKey[], start = 0, at: readonly [number, number] = [0, 0]): GroundSequenceKey[] {
  const ground = groundOf(skeleton)
  const scale = timeScaleOf(skeleton.measures)
  const out: GroundSequenceKey[] = []
  let t = start
  let previous: { solved: Solved; dx: number; dz: number } | null = null
  for (const k of keys) {
    const solved = ground.posture(k.posture)
    let dx = at[0] - solved.root[0]
    let dz = at[1] - solved.root[2]
    if (previous && k.anchor && k.anchor.length > 0) {
      // where the anchored parts were in the key before, and where they are in this posture at its own root
      placeOf(ground.volume, previous.solved.posed, k.anchor, Q)
      const wasX = Q[0]! + previous.dx
      const wasZ = Q[2]! + previous.dz
      placeOf(ground.volume, solved.posed, k.anchor, Q)
      dx = wasX - Q[0]!
      dz = wasZ - Q[2]!
    } else if (previous) {
      dx = previous.dx + previous.solved.root[0] - solved.root[0]
      dz = previous.dz + previous.solved.root[2] - solved.root[2]
    }
    t += k.after * scale
    const root = [solved.root[0] + dx, solved.root[1], solved.root[2] + dz] as const
    const holdUntil = t + (k.hold ?? 0) * scale
    out.push({ t, angles: solved.angles, root, label: k.label, posture: k.posture, holdUntil })
    // the end of the hold: the same pose again, no caption of its own
    if (k.hold) {
      t = holdUntil
      out.push({ t, angles: solved.angles, root, posture: k.posture, holdUntil })
    }
    previous = { solved, dx, dz }
  }
  return out
}

/** A ground clip as an animation of the catalogue for one body (`category` 'ground', `floor` 'body': the player puts the whole body on the floor). */
export type GroundAnimation = Omit<BodyAnimation, 'keys' | 'floor'> & { readonly floor: 'body'; readonly keys: readonly GroundSequenceKey[] }

const CATEGORY: AnimationCategory = 'ground'
const ANIMATIONS = new WeakMap<Skeleton, readonly GroundAnimation[]>()

/** The ground clips for one body, in selector order. The keys are solved the first time they are read (a body that never plays a ground clip solves nothing). */
export const groundAnimationsOf = (skeleton: Skeleton): readonly GroundAnimation[] => {
  const cached = ANIMATIONS.get(skeleton)
  if (cached) return cached
  const made = GROUND_CLIPS.map((def): GroundAnimation => {
    let keys: readonly GroundSequenceKey[] | null = null
    const solve = (): readonly GroundSequenceKey[] => (keys ??= groundKeysOf(skeleton, def.keys(skeleton.measures)))
    return {
      id: def.id,
      name: def.name,
      category: CATEGORY,
      loop: true,
      floor: 'body',
      captions: GROUND_CAPTIONS,
      events: [],
      source: def.sources.map((id) => GROUND_SOURCES[id]).join('; '),
      get duration() {
        const all = solve()
        return all[all.length - 1]!.t
      },
      get keys() {
        return solve()
      },
    }
  })
  ANIMATIONS.set(skeleton, made)
  return made
}
