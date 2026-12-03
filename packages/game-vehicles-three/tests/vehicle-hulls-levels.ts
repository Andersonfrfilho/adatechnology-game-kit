import * as THREE from 'three'

import type { WorkerCoordinator } from '@adatechnology/game-contracts'
import { FLOATING_AREA, planHulls } from '@adatechnology/game-vehicles'
import type { HullPlanJob, HullPlanPiece, HullPlanResult } from '@adatechnology/game-vehicles'

import { createVehicleColliders } from '../src'
import { build } from './vehicle-colliders-support'

/** Hulls a model's level leaves free under its ceiling, as a share of the ceiling and at least `MIN_HEADROOM`: a piece that is changed (made 4% shorter, a part added) keeps being divided by itself, not by the order of the car. */
export const LEVEL_HEADROOM = 0.02
const MIN_HEADROOM = 3
/** Steps of the search for a model's level, between `FLOATING_AREA` and `MAX_LEVEL` on a log scale. */
const LEVEL_STEPS = 16
const MAX_LEVEL = 64
/** A level is written with this many significant digits, rounded up. */
const LEVEL_DIGITS = 3

/** The job the first car of model `id` sends to the division (the pieces of the intact car, as `hulls()` makes them), caught from a coordinator that never answers. */
export const hullJobOf = (id: string, maxHulls: number): HullPlanJob => {
  const { vehicle, frame, dispose } = build(id)
  try {
    let job: HullPlanJob | undefined
    const workers = { run: (_kind: unknown, sent: HullPlanJob) => ((job = sent), new Promise<HullPlanResult>(() => {})) } as unknown as WorkerCoordinator
    const colliders = createVehicleColliders(THREE, vehicle, frame, { hulls: true, maxHulls, workers })
    colliders.pieces()
    for (let call = 0; call < 10000 && !job; call++) colliders.hulls()
    if (!job) throw new Error(`${id}: the division was never sent`)
    return job
  } finally {
    dispose()
  }
}

/** The hulls the division of `job` makes at `level`, counted up to `cap` (a run that reaches `cap` is cut there). */
const hullsAt = (job: HullPlanJob, level: number, cap: number): number => planHulls({ ...job, maxHulls: cap, level }).leaves.length

const roundedUp = (value: number): number => {
  const scale = 10 ** (LEVEL_DIGITS - 1 - Math.floor(Math.log10(value)))
  return Math.ceil(value * scale) / scale
}

/**
 * The least level (m2, `LEVEL_DIGITS` digits) at which the pieces of `job` are divided into at most its `maxHulls` less the headroom of `ceiling`; 0 when `FLOATING_AREA` already fits.
 * A model whose pieces alone (`MAX_LEVEL`: hardly a cut) pass that keeps one hull under the ceiling: it is all but uncut, and a piece changed in it adds no cut.
 */
export const hullLevelFor = (job: HullPlanJob, ceiling: number): number => {
  const wanted = job.maxHulls - Math.max(MIN_HEADROOM, Math.ceil(ceiling * LEVEL_HEADROOM))
  const budget = hullsAt(job, MAX_LEVEL, wanted + 1) <= wanted ? wanted : job.maxHulls - 1
  const fits = (level: number): boolean => hullsAt(job, level, budget + 1) <= budget
  if (fits(0)) return 0
  if (!fits(MAX_LEVEL)) throw new Error(`no level up to ${MAX_LEVEL} m2 fits ${budget} hulls`)
  let low = Math.log(FLOATING_AREA), high = Math.log(MAX_LEVEL)
  for (let step = 0; step < LEVEL_STEPS; step++) {
    const middle = (low + high) / 2
    if (fits(Math.exp(middle))) high = middle
    else low = middle
  }
  const level = roundedUp(Math.exp(high))
  if (!fits(level)) throw new Error(`the level ${level} does not fit ${budget} hulls`)
  return level
}

/** The piece made shorter by `share` toward its middle along its longest side (a seat made narrower, a panel made shorter). */
export const shortened = (piece: HullPlanPiece, share: number): HullPlanPiece => {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < piece.vertices.length; i++) {
    low[i % 3] = Math.min(low[i % 3]!, piece.vertices[i]!)
    high[i % 3] = Math.max(high[i % 3]!, piece.vertices[i]!)
  }
  const sides = [0, 1, 2].map((axis) => high[axis]! - low[axis]!)
  const axis = sides.indexOf(Math.max(...sides))
  const middle = (low[axis]! + high[axis]!) / 2
  return { ...piece, vertices: piece.vertices.map((value, i) => (i % 3 === axis ? middle + (value - middle) * (1 - share) : value)) }
}

/** Each piece's hulls (by the key of the piece): the name and the points of every hull made of it, in order. */
export const hullsByPiece = (result: HullPlanResult): Map<string, string[]> => {
  const out = new Map<string, string[]>()
  for (const leaf of result.leaves) {
    const piece = leaf.unit.split('~')[0]!
    const list = out.get(piece) ?? []
    list.push(`${leaf.unit}:${leaf.path}:${Array.from(leaf.points).join(',')}`)
    out.set(piece, list)
  }
  return out
}
