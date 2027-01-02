import { compileSequence, solveLegs } from './demo-sequences'
import type { CompiledSequence, DemoSequence, LegSolve } from './demo-sequences'
import type { BodyMeasures } from './measures'
import type { Skeleton } from './skeleton'

/**
 * The clips compiled so far, shared by the bodies of the same measures. A gait whose legs are solved for the body costs up to a quarter of a second (`sideGaitLegs`), and each body solved it
 * again at its first step sideways, in the middle of the game. A page may bring the legs solved at its build (`writeClipLegs` there, `readClipLegs` here).
 */
type Kept = { readonly said: string; readonly compiled: CompiledSequence }
const compiled = new Map<string, Kept>()
/** The legs of a clip: the slots of the pose the solve wrote and, key by key, what it wrote there. */
type Legs = readonly [slots: readonly number[], values: readonly (readonly number[])[]]
const legs = new Map<string, Legs>()
/** The most of each that is kept (a crowd of bodies all different, dozens of clips each); past it the one asked for longest ago goes. */
const MOST_KEPT = 400
/** Engines differ in the last digit of a power: what the build solved is asked for with these. */
const KEY_DIGITS = 9
const WRITTEN_DIGITS = 10

const bodies = new WeakMap<BodyMeasures, string>()
const bodyOf = ({ measures }: Skeleton): string => {
  let body = bodies.get(measures)
  if (body === undefined) bodies.set(measures, (body = JSON.stringify(measures, (_key, value: unknown) => (typeof value === 'number' ? Number(value.toPrecision(KEY_DIGITS)) : value))))
  return body
}
const keep = <T>(all: Map<string, T>, key: string, value: T): T => {
  all.delete(key)
  all.set(key, value)
  if (all.size > MOST_KEPT) all.delete(all.keys().next().value!)
  return value
}
const legsKeyOf = (skeleton: Skeleton, { id, keys, duration, side, stance, crouch }: DemoSequence): string => `${id} ${keys.length} ${duration.toPrecision(KEY_DIGITS)} ${JSON.stringify([side, stance, crouch])} ${bodyOf(skeleton)}`

const rememberedLegs: LegSolve = (skeleton, source, times, poses) => {
  if (!source.side && !source.stance && !source.crouch) return
  const key = legsKeyOf(skeleton, source)
  const known = legs.get(key)
  if (known) {
    const [slots, values] = known
    poses.forEach((pose, i) => slots.forEach((slot, k) => (pose[slot] = values[i]![k]!)))
    keep(legs, key, known)
    return
  }
  const before = poses.map((pose) => Float64Array.from(pose))
  solveLegs(skeleton, source, times, poses)
  const slots = [...before[0]!.keys()].filter((slot) => poses.some((pose, i) => pose[slot] !== before[i]![slot]))
  keep(legs, key, [slots, poses.map((pose) => slots.map((slot) => pose[slot]!))])
}

/** `compileSequence`, once for all the bodies of the same measures: what comes back is shared, nobody writes in it. */
export const sharedSequence = (skeleton: Skeleton, source: DemoSequence): CompiledSequence => {
  const key = `${source.id} ${bodyOf(skeleton)}`
  const said = JSON.stringify(source)
  const kept = compiled.get(key)
  return keep(compiled, key, kept?.said === said ? kept : { said, compiled: compileSequence(skeleton, source, rememberedLegs) }).compiled
}

/** Every clip's legs solved so far, as text for `readClipLegs` of a page whose bodies are the same. */
export const writeClipLegs = (): string => JSON.stringify([...legs], (_key, value: unknown) => (typeof value === 'number' ? Number(value.toPrecision(WRITTEN_DIGITS)) : value))

/** Takes the legs `writeClipLegs` wrote: what is asked and not among them is solved as ever. */
export const readClipLegs = (text: string): void => {
  for (const [key, value] of JSON.parse(text) as [string, Legs][]) keep(legs, key, value)
}
