import { createRng } from './math'

/**
 * How a crater (a coat flaked off, concrete or brick broken out round a round) is drawn: never a punched disc, the same for every round, but a ragged outline
 * picked out of a few made once (`CRATER_VARIANTS`, shared by every mark: nothing is made per shot), turned, stretched and sized by the shot's seed, so two rounds
 * never leave the same mark (bugs-rua R34).
 */
export const CRATER_VARIANTS = 8
/** Points round the outline of a crater. */
export const CRATER_SIDES = 22
/** Least share of its radius the outline comes in to, between its bites. */
const CRATER_INNER = 0.55
/** How much a crater is stretched one way over the other (its shorter axis, share of the longer). */
const CRATER_SQUASH = [0.68, 1] as const
/**
 * Share of its nominal size a crater is drawn at: the same round breaks out more or less of the face where it lands. Never less than the nominal size, so the
 * least a caller asks for (the 2.4 cm of a pistol round in brick) stays the least drawn, nor much more, so the most stays the most (the 5 cm of a 9 mm in a
 * house's brick): a shot differs from the next by its outline, its turn and its stretch more than by its size.
 */
export const CRATER_SIZE = [1, 1.1] as const

/**
 * The outline of crater variant `variant`: `CRATER_SIDES` radii within the unit disc (the far one at 1), a few broad lobes and finer bites at the rim, as
 * broken plaster and concrete are.
 */
export function craterOutline(variant: number): Float32Array {
  const rnd = createRng(0x2c1b3c6d ^ Math.imul(variant + 1, 0x9e3779b1))
  const lobes = 2 + Math.floor(rnd() * 3)
  const phase = rnd() * Math.PI * 2
  const radii = new Float32Array(CRATER_SIDES)
  let far = 0
  for (let i = 0; i < CRATER_SIDES; i++) {
    const a = (i / CRATER_SIDES) * Math.PI * 2
    const broad = 0.5 + 0.5 * Math.sin(a * lobes + phase)
    radii[i] = 0.6 + 0.25 * broad + 0.25 * rnd()
    far = Math.max(far, radii[i]!)
  }
  for (let i = 0; i < CRATER_SIDES; i++) radii[i] = Math.max(CRATER_INNER, radii[i]! / far)
  return radii
}

/** A fan of triangles over a crater outline (`craterOutline`): its middle first, then one point a side, the last closing on the first. */
export function craterFan(radii: Float32Array): { positions: Float32Array; indices: number[] } {
  const n = radii.length
  const positions = new Float32Array((n + 1) * 3)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    positions[(i + 1) * 3] = Math.cos(a) * radii[i]!
    positions[(i + 1) * 3 + 1] = Math.sin(a) * radii[i]!
  }
  const indices: number[] = []
  for (let i = 0; i < n; i++) indices.push(0, i + 1, ((i + 1) % n) + 1)
  return { positions, indices }
}

/** How one shot's crater is drawn: which outline, turned how far about its normal, stretched how (across × along) and how big (share of its nominal size). */
export interface CraterPose {
  readonly variant: number
  readonly turn: number
  readonly across: number
  readonly along: number
  readonly size: number
}

/** The pose of the crater of the shot `seed` (the event's hash): the same shot always the same, two shots apart. */
export function craterPose(seed: number): CraterPose {
  const rnd = createRng(seed ^ 0x5bd1e995)
  const variant = Math.floor(rnd() * CRATER_VARIANTS) % CRATER_VARIANTS
  const turn = rnd() * Math.PI * 2
  const along = CRATER_SQUASH[0] + (CRATER_SQUASH[1] - CRATER_SQUASH[0]) * rnd()
  const size = CRATER_SIZE[0] + (CRATER_SIZE[1] - CRATER_SIZE[0]) * rnd()
  return { variant, turn, across: 1, along, size }
}
