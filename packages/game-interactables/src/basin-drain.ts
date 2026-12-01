/**
 * The water of a basin with a trap (`BasinSpec.drain`, a toilet's bowl and siphon), as a real one runs: the still water stands at the weir; a flush pours the
 * cistern's water in from under the rim, the level rises over the weir and, `prime` metres over it, the siphon primes and pulls the bowl down, swirling, until air
 * breaks it below the weir; the refill tube then brings the water back to the weir while the cistern fills. What lies in the bowl rides the siphon's swirl down to the
 * trap: a thing whose second size is wider than the trap lodges there, more soft waste than one flush carries packs there; either clogs the trap, and the next flush
 * rises over the rim instead of going down (the litres over it come out as `spilled`). A plunger's strokes break a packed clog and pull a lodged thing back up.
 * Pure: no three.js, no clock of its own (the host's `dt`), deterministic.
 */
import type { BasinSpec, DrainSpec } from './types'

export type BasinContentKind = 'urine' | 'feces' | 'paper' | 'object'

/** Where a thing in the bowl is: `afloat` in the bowl, `going` down the swirl to the trap, `lodged` in the trap, `gone` through it. */
export type BasinContentStage = 'afloat' | 'going' | 'lodged' | 'gone'

export interface BasinContent {
  readonly id: string
  readonly kind: BasinContentKind
  readonly kg: number
  /** Width, height and depth, metres. */
  readonly size: readonly [number, number, number]
  /** The world's id of a loose thing (an object dropped in the bowl). */
  readonly objectId?: string
  readonly stage: BasinContentStage
  /** Around the bowl's axis, radians, and out from it (0 the axis to 1 the wall at the water's level). */
  readonly angle: number
  readonly radius: number
  /** 0 at the water's surface to 1 at the trap. */
  readonly depth: number
}

export type DrainPhase = 'still' | 'filling' | 'siphon' | 'refill'

export type ClogCause = 'none' | 'object' | 'packed'

export interface BasinDrainState {
  readonly litres: number
  /** Metres of water over the basin's floor. */
  readonly level: number
  readonly phase: DrainPhase
  /** How hard the water turns, 0 still to 1 the full siphon. */
  readonly swirl: number
  /** Radians the water has turned in the bowl since it was made: the rim's jets and the siphon turn it by the litres they move. */
  readonly turned: number
  /** 0 a clear trap to 1 shut. */
  readonly clog: number
  readonly cause: ClogCause
  /** How full the cistern is, 0 to 1. */
  readonly cistern: number
  readonly contents: readonly BasinContent[]
}

/** What one step did beyond the state: litres that went over the rim and the loose things that went down the trap. The drain reuses it: read it before the next step. */
export interface BasinDrainStep {
  readonly spilled: number
  readonly swallowed: readonly string[]
}

export interface BasinContentInput {
  readonly kind: BasinContentKind
  readonly kg: number
  readonly size: readonly [number, number, number]
  readonly objectId?: string
  /** Litres of liquid it brings (urine). */
  readonly litres?: number
}

export interface BasinDrain {
  /** Pours `litres` of the cistern's water in over the next seconds (the flush); the cistern gives only what it has. Returns the litres poured. */
  flush(litres: number): number
  /** Something lands in the bowl: urine adds its litres to the water, a solid floats in it until the siphon takes it. */
  add(content: BasinContentInput): void
  /** One push and pull of a plunger: it needs the cup under water. Returns false when it found no water to work. */
  plunge(): boolean
  update(dt: number): BasinDrainStep
  state(): BasinDrainState
  /** What a step reads of the state without building it: the litres, the level in metres, the clog and its cause. */
  litres(): number
  level(): number
  clog(): number
  cause(): ClogCause
  /** Whether the water holds waste (urine, feces, paper), not only loose things: what goes over the rim is sewage. */
  dirty(): boolean
  /** Everything the drain is now, as plain JSON (`WorldState`): the water, the cistern, the clog and what is in the bowl or stuck in the trap. */
  save(): BasinDrainSave
  /** Puts the drain back where `save` found it. */
  restore(saved: BasinDrainSave): void
}

/** The water of a basin with a trap as a save keeps it (`BasinDrain.save`). */
export interface BasinWater {
  litres: number
  phase: DrainPhase
  swirl: number
  turned: number
  clog: number
  cause: ClogCause
  cistern: number
  /** Seconds the flush still pours, and its litres a second. */
  pouring: number
  pourRate: number
  /** Kg of soft waste the siphon of this flush has carried through. */
  carried: number
}

/** A thing in the bowl as a save keeps it: what the state shows plus where it came in and how far down the siphon has taken it. */
export type BasinContentSave = BasinContent & {
  /** Where it was round the axis when it came, and out from it. */
  readonly start: number
  readonly startRadius: number
  /** 0 at the surface to 1 at the trap: the share of `TRAP_LITRES` the siphon has pulled since it took the thing. */
  readonly travel: number
}

export interface BasinDrainSave {
  readonly water: Readonly<BasinWater>
  /** How many things have come into the bowl: the next one's id and place. */
  readonly serial: number
  readonly contents: readonly BasinContentSave[]
}

/** Seconds a flush pours its water in. */
export const FLUSH_POUR_SECONDS = 3
/** Over this the trap counts as clogged. */
export const CLOGGED = 0.5
/** Litres a second the refill tube brings back to the weir. */
const REFILL_RATE = 0.12
/** Metres under the weir the level falls before air breaks the siphon. */
const BREAK_DEPTH = 0.035
/** Of the siphon's rate, what spills over a weir that is not primed. */
const WEIR_SHARE = 0.25
/** What a shut trap still lets through, of its rate (water seeps round a clog). */
const SEEP = 0.04
/** Radians the bowl's water turns for each litre the rim's jets pour in or the siphon pulls out (the jets are angled round the rim). */
const TURN_PER_LITRE = 2.4
/** Litres the siphon pulls while a thing rides the water from the surface to the trap. */
const TRAP_LITRES = 3.5
/** How much of a packed clog one plunger stroke breaks, and of a lodged thing's hold. */
const PLUNGE_PACKED = 0.34
const PLUNGE_LODGED = 0.2
/** Metres of water the plunger's cup needs over the trap's mouth. */
export const PLUNGER_WATER = 0.03
/** A soft lump this much wider than the trap does not pass it (it squeezes, a hard thing does not). */
const SOFT_SQUEEZE = 1.6
/** How close the swirl gets to where it is headed before it is there (it eases in for ever otherwise, and the water would never be still). */
const SWIRL_SETTLED = 1e-4

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
/** The second size of a thing: what must pass the trap's round passage when it goes in lengthwise. */
const passingSize = (size: readonly [number, number, number]): number => [...size].sort((a, b) => b - a)[1] ?? 0

type Content = { -readonly [K in keyof BasinContentSave]: BasinContentSave[K] }

export function createBasinDrain(basin: BasinSpec, drain: DrainSpec): BasinDrain {
  const width = basin.to[0] - basin.from[0]
  const deep = basin.to[2] - basin.from[2]
  const radius = Math.min(width, deep) / 2
  /** m² of the bowl's water at any level (the basin is upright). */
  const area = basin.shape === 'round' ? Math.PI * radius * radius : width * deep
  const litresAt = (level: number): number => area * level * 1000
  const levelOf = (litres: number): number => litres / (area * 1000)
  const capacity = litresAt(basin.to[1] - basin.from[1])
  const still = litresAt(drain.weir)
  const water: BasinWater = { litres: still, phase: 'still', swirl: 0, turned: 0, clog: 0, cause: 'none', cistern: 1, pouring: 0, pourRate: 0, carried: 0 }
  let serial = 0
  let contents: Content[] = []
  /** The state built once and kept while nothing changes (a still bowl is read every frame). */
  let shown: BasinDrainState | null = null
  const step: { spilled: number; swallowed: string[] } = { spilled: 0, swallowed: [] }

  const open = (): number => Math.max(SEEP, 1 - water.clog)

  const lodge = (c: Content, packed: boolean): void => {
    c.stage = 'lodged'
    c.depth = 1
    c.radius = 0
    water.clog = packed ? Math.max(water.clog, Math.min(0.95, water.clog + 0.55 + 0.3 * (c.kg / drain.carries))) : 0.97
    water.cause = water.cause === 'object' || !packed ? 'object' : 'packed'
  }

  /** A thing reaches the trap: it passes when it fits and the flush still carries (true), else it lodges. */
  const reachTrap = (c: Content, swallowed: string[]): boolean => {
    const hard = c.kind === 'object'
    if (passingSize(c.size) > drain.trap * (hard ? 1 : SOFT_SQUEEZE) || (!hard && water.carried + c.kg > drain.carries)) {
      lodge(c, !hard)
      return false
    }
    if (!hard) water.carried += c.kg
    c.stage = 'gone'
    if (c.objectId) swallowed.push(c.objectId)
    return true
  }

  /** What is in the bowl rides the water: round with it by the litres moved, and down to the trap by the litres the siphon pulls. */
  const stepContents = (moved: number, pulled: number, swallowed: string[]): void => {
    water.turned += moved * TURN_PER_LITRE
    // urine is in the water itself: the siphon's water takes it
    const takesUrine = water.phase === 'siphon' && water.swirl > 0.3
    let leaving = false
    for (const c of contents) {
      if (c.kind === 'urine' && takesUrine) leaving = true
      if (c.stage === 'gone' || c.stage === 'lodged') continue
      c.angle = c.start + water.turned
      if (water.phase !== 'siphon' || c.kind === 'urine') continue
      c.stage = 'going'
      c.travel = clamp01(c.travel + pulled / TRAP_LITRES)
      c.depth = Math.max(c.depth, c.travel)
      c.radius = c.startRadius * (1 - c.travel)
      if (c.travel >= 1 && reachTrap(c, swallowed)) leaving = true
    }
    if (leaving) contents = contents.filter((c) => c.stage !== 'gone' && !(c.kind === 'urine' && takesUrine))
  }

  /** The water that leaves down the trap in `dt`: over the weir, or pulled by the primed siphon. */
  const outflow = (dt: number): number => {
    const level = levelOf(water.litres)
    if (water.phase === 'siphon') return drain.siphon * open() * dt * Math.sqrt(clamp01(level / Math.max(1e-3, drain.weir)))
    const head = level - drain.weir
    if (head <= 0) return 0
    return drain.siphon * WEIR_SHARE * open() * dt * Math.sqrt(clamp01(head / drain.prime))
  }

  const stepPhase = (): void => {
    const head = levelOf(water.litres) - drain.weir
    if (water.phase !== 'siphon' && head >= drain.prime && open() > CLOGGED) {
      water.phase = 'siphon'
      water.carried = 0
      return
    }
    if (water.phase === 'siphon' && (head <= -BREAK_DEPTH || open() <= CLOGGED)) water.phase = 'refill'
    if (water.phase === 'refill' && water.litres >= still - 1e-6 && water.pouring <= 0) water.phase = 'still'
    if (water.phase === 'still' && water.pouring > 0) water.phase = 'filling'
    if (water.phase === 'filling' && water.pouring <= 0 && head <= 1e-4) water.phase = 'still'
  }

  /** The water a step brings: the flush's pour and the refill tube's back to the weir (none past a clog: the bowl is already full). */
  const stepInflow = (dt: number): number => {
    const poured = water.pouring > 0 ? water.pourRate * Math.min(dt, water.pouring) : 0
    water.pouring = Math.max(0, water.pouring - dt)
    water.litres += poured
    if ((water.phase === 'refill' || water.phase === 'still') && water.litres < still && water.clog < CLOGGED) water.litres = Math.min(still, water.litres + REFILL_RATE * dt)
    return poured
  }

  return {
    flush(asked) {
      shown = null
      const litresIn = asked * water.cistern
      water.cistern = 0
      if (litresIn <= 0) return 0
      water.pouring = FLUSH_POUR_SECONDS
      water.pourRate = litresIn / FLUSH_POUR_SECONDS
      if (water.phase === 'still') water.phase = 'filling'
      return litresIn
    },
    add(content) {
      shown = null
      water.litres += content.litres ?? 0
      const k = serial++
      const start = k * 2.39996
      const startRadius = 0.25 + ((k * 0.37) % 0.45)
      contents.push({
        start,
        startRadius,
        travel: 0,
        id: `c${k}`,
        kind: content.kind,
        kg: content.kg,
        size: content.size,
        ...(content.objectId ? { objectId: content.objectId } : {}),
        stage: 'afloat',
        angle: start + water.turned,
        radius: startRadius,
        depth: content.kind === 'object' ? 0.5 : 0,
      })
    },
    plunge() {
      shown = null
      if (levelOf(water.litres) < PLUNGER_WATER) return false
      if (water.clog <= 0) return true
      const lodged = contents.filter((c) => c.stage === 'lodged')
      const hard = lodged.some((c) => c.kind === 'object')
      water.clog = Math.max(0, water.clog - (hard ? PLUNGE_LODGED : PLUNGE_PACKED))
      if (water.clog > CLOGGED * 0.4) return true
      // the strokes broke the pack (it goes down with the water over the weir) or pulled the lodged thing back up into the bowl
      water.clog = 0
      water.cause = 'none'
      for (const c of lodged) {
        if (c.kind === 'object') Object.assign(c, { stage: 'afloat', depth: 0.6, radius: 0.3, startRadius: 0.3, travel: 0 })
        else c.stage = 'gone'
      }
      contents = contents.filter((c) => c.stage !== 'gone')
      return true
    },
    update(dt) {
      step.spilled = 0
      step.swallowed.length = 0
      if (dt <= 0) return step
      const { litres, swirl, cistern, phase, clog } = water
      const count = contents.length
      water.cistern = clamp01(water.cistern + dt / drain.refill)
      const poured = stepInflow(dt)
      const out = Math.min(water.litres, outflow(dt))
      water.litres -= out
      stepPhase()
      const pull = water.phase === 'siphon' ? clamp01(out / (drain.siphon * dt)) : 0
      const jets = poured > 0 ? 0.35 : 0
      const swirlTo = Math.max(pull, jets)
      water.swirl = Math.abs(swirlTo - water.swirl) < SWIRL_SETTLED ? swirlTo : water.swirl + (swirlTo - water.swirl) * clamp01(dt * 6)
      const moved = poured + out
      stepContents(moved, water.phase === 'siphon' ? out : 0, step.swallowed)
      step.spilled = Math.max(0, water.litres - capacity)
      water.litres -= step.spilled
      const changed = moved > 0 || water.litres !== litres || water.swirl !== swirl || water.cistern !== cistern || water.phase !== phase || water.clog !== clog || contents.length !== count
      if (changed) shown = null
      return step
    },
    state() {
      shown ??= {
        litres: water.litres,
        level: levelOf(water.litres),
        phase: water.phase,
        swirl: water.swirl,
        turned: water.turned,
        clog: water.clog,
        cause: water.cause,
        cistern: water.cistern,
        contents: contents.map(({ start: _start, startRadius: _startRadius, travel: _travel, ...c }) => c),
      }
      return shown
    },
    litres: () => water.litres,
    level: () => levelOf(water.litres),
    clog: () => water.clog,
    cause: () => water.cause,
    dirty: () => contents.some((c) => c.kind !== 'object'),
    save: () => ({ water: { ...water }, serial, contents: contents.map((c) => ({ ...c })) }),
    restore(saved) {
      shown = null
      Object.assign(water, saved.water)
      serial = saved.serial
      contents = saved.contents.map((c) => ({ ...c }))
    },
  }
}
