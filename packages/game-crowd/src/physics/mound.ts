import { LIE_PARTS, LIE_PELVIS, agentLiesAt, corpseLiesAt, corpseShareOf, descentsOf, liesOf, lyingShareOf } from '../down-body'
import { wearDown } from '../limb-damage'
import { mix32 } from '../identity'
import { BALANCE, STATE } from '../types'
import type { Corpse } from '../types'
import type { PhysicsContext } from './context'

const CELLS_PER_BODY = LIE_PARTS
const CLIMB_HEIGHT = 0.25
const ELEVATED = 0.05
const NEUTRAL_MASS = 70
/**
 * The steepest step of the mound between two neighbouring cells, millimetres, and the passes that bring it down: a heap of bodies has an angle of repose, so the bodies stacked higher
 * than this over a neighbour slide down onto it. Without it the dead of a horde that comes single file stack in the cells of its path into a ridge as high as `maxHeight` and one cell wide,
 * a wall no one climbs (a step past half a metre blocks a walker), and the horde jams behind its own dead. Under the half metre a walker steps up, so a mound is a slope it climbs.
 * Design values, no source (no angle of repose of a heap of bodies is measured): 300 mm a cell and 4 passes, chosen under the half-metre step.
 */
const REPOSE_MILLIMETRES = 300
const REPOSE_PASSES = 4
const NEIGHBOURS = [-1, 1, -1, 0, -1, -1, 0, -1, 0, 1, 1, -1, 1, 0, 1, 1] as const

export type Mound = {
  /** Millimetres of lying bodies per navigation cell, recomputed every step. */
  readonly height: Uint16Array
  step(): void
  /** Kilograms of the agents that stand on the three cells of the lying body of agent `i`, as of the last step. */
  weightOn(i: number): number
  /** The cell the pelvis of the lying body of agent `i` is in (-1 off the grid). */
  trunkCellOf(i: number): number
}

type Entries = { count: number; cell: Int32Array; thickness: Uint16Array; identity: Uint32Array; agent: Int32Array }

const BODY_IDENTITY_SCALE = 1e6

export function createMound(ctx: PhysicsContext, extraBodies: number, height: Uint16Array): Mound {
  const { store, grid } = ctx
  const options = ctx.options.mound!
  const balance = ctx.options.balance!
  const cellCount = grid.n * grid.n
  // a cell enters once per body part, once more per slide onto it from empty (the ceiling, then each pass of the repose)
  const touched = new Int32Array((store.capacity + extraBodies) * CELLS_PER_BODY * (2 + REPOSE_PASSES))
  let touchedCount = 0
  const entryCapacity = (store.capacity + extraBodies) * CELLS_PER_BODY
  const entries: Entries = { count: 0, cell: new Int32Array(entryCapacity), thickness: new Uint16Array(entryCapacity), identity: new Uint32Array(entryCapacity), agent: new Int32Array(entryCapacity) }
  const standMass = new Float32Array(cellCount)
  const standTouched = new Int32Array(store.capacity)
  let standTouchedCount = 0
  const maxMillimetres = Math.round(options.maxHeight * 1000)
  const cells: [number, number, number] = [0, 0, 0]

  const { bodies } = balance
  const lies = liesOf(bodies)
  const descents = descentsOf(bodies)
  const place = { x: 0, z: 0 }

  const trunkCellOf = (i: number): number => {
    agentLiesAt(store, i, lies, LIE_PELVIS, place)
    return grid.cellOf(place.x, place.z)
  }
  /** What lying agent `i` adds to the heap (mm): a body still coming down is not a whole body on the floor yet. */
  const thicknessOf = (i: number): number => Math.round(options.bodyThickness * store.build[i]! * 1000 * lyingShareOf(store, i, bodies, descents))
  const hips = { x: 0, z: 0 }
  /** Where part `part` of a lying body is, into `out`: a corpse of the ledger, or agent `i` when `data` is null. */
  const partAt = (i: number, data: Corpse | null, part: number, out: { x: number; z: number }): void => {
    if (data) corpseLiesAt(data, bodies, lies, part, out)
    else agentLiesAt(store, i, lies, part, out)
  }
  /**
   * The cells of a lying body (`partAt`), by the places of its parts. Two parts in one cell would have it lie on itself, and the body goes on past its neck and its knees: one that shares the cell of
   * the hips is taken further out the same way, into the next.
   */
  const cellsOf = (i: number, data: Corpse | null): void => {
    partAt(i, data, LIE_PELVIS, hips)
    const middle = grid.cellOf(hips.x, hips.z)
    for (let part = 0; part < CELLS_PER_BODY; part++) {
      if (part === LIE_PELVIS) {
        cells[part] = middle
        continue
      }
      partAt(i, data, part, place)
      const dx = place.x - hips.x
      const dz = place.z - hips.z
      const long = Math.hypot(dx, dz)
      let cell = grid.cellOf(place.x, place.z)
      for (let out = grid.cell / 4; cell === middle && long > 0 && out <= 2 * grid.cell; out += grid.cell / 4) cell = grid.cellOf(place.x + (dx / long) * out, place.z + (dz / long) * out)
      cells[part] = cell === middle || (part > LIE_PELVIS && cell === cells[0]) ? -1 : cell
    }
  }

  /** Lays the body in `cells`. */
  const addBody = (millimetres: number, identity: number, agent: number): void => {
    for (const cell of cells) {
      if (cell < 0) continue
      if (height[cell] === 0) touched[touchedCount++] = cell
      height[cell]! += millimetres
      const index = entries.count++
      entries.cell[index] = cell
      entries.thickness[index] = millimetres
      entries.identity[index] = identity
      entries.agent[index] = agent
    }
  }

  const sumBodies = (): void => {
    for (let k = 0; k < touchedCount; k++) height[touched[k]!] = 0
    touchedCount = 0
    entries.count = 0
    for (let i = 0; i < store.n; i++) {
      const state = store.balance[i]
      if (store.band[i] !== 0 || (state !== BALANCE.FALLEN && state !== BALANCE.GETTING_UP)) continue
      cellsOf(i, null)
      addBody(thicknessOf(i), store.identity[i]!, i)
    }
    const reach = options.corpseRadius * options.corpseRadius
    for (const { id, data, sink } of ctx.corpseList()) {
      // a corpse over the cap that the player waits to look away from can outnumber the room made for them: the surplus lies flat on the ground
      if (entries.count + CELLS_PER_BODY > entryCapacity) break
      if ((data.x - ctx.centre.x) ** 2 + (data.z - ctx.centre.z) ** 2 > reach) continue
      // a sinking body is lower in the heap by as much as it has sunk, and one that died on its feet or on its way down is still coming down
      cellsOf(-1, data)
      addBody(Math.round(options.corpseThickness * data.build * 1000 * (1 - sink) * corpseShareOf(data, ctx.corpseAge(id), bodies, descents)), mix32(Math.floor(data.seed * BODY_IDENTITY_SCALE)), -1)
    }
  }

  const isOpenCell = (cell: number): boolean => grid.occ[cell] === 0 || grid.occ[cell] === 3

  /** The lowest of the 8 neighbours that is open and has room for `millimetres` more; -1 when none has. Ties go to the lowest cell number. */
  const lowestNeighbour = (cell: number, millimetres: number): number => {
    const cx = cell % grid.n
    const cz = Math.floor(cell / grid.n)
    let best = -1
    for (let k = 0; k < NEIGHBOURS.length; k += 2) {
      const nx = cx + NEIGHBOURS[k]!
      const nz = cz + NEIGHBOURS[k + 1]!
      if (nx < 0 || nz < 0 || nx >= grid.n || nz >= grid.n) continue
      const neighbour = nz * grid.n + nx
      if (!isOpenCell(neighbour) || height[neighbour]! + millimetres > maxMillimetres) continue
      if (best < 0 || height[neighbour]! < height[best]! || (height[neighbour] === height[best] && neighbour < best)) best = neighbour
    }
    return best
  }

  const slideEntry = (index: number): void => {
    const cell = entries.cell[index]!
    const target = lowestNeighbour(cell, entries.thickness[index]!)
    if (target < 0) return
    if (height[target] === 0) touched[touchedCount++] = target
    height[target]! += entries.thickness[index]!
    height[cell]! -= entries.thickness[index]!
    entries.cell[index] = target
    const agent = entries.agent[index]!
    if (agent < 0) return
    store.x[agent]! += ((target % grid.n) - (cell % grid.n)) * grid.cell
    store.z[agent]! += (Math.floor(target / grid.n) - Math.floor(cell / grid.n)) * grid.cell
  }

  /** The bodies of a cell above the ceiling, taken in the order of their identity, slide to a lower neighbour: the result depends on who is in the cell, not on who was added first. */
  const capHeights = (): void => {
    let over = false
    for (let k = 0; k < touchedCount && !over; k++) over = height[touched[k]!]! > maxMillimetres
    if (!over) return
    const order = Array.from({ length: entries.count }, (_, index) => index).sort((a, b) => entries.cell[a]! - entries.cell[b]! || entries.identity[a]! - entries.identity[b]! || a - b)
    let current = -1
    let running = 0
    for (const index of order) {
      const cell = entries.cell[index]!
      if (cell !== current) {
        current = cell
        running = 0
      }
      if (height[cell]! <= maxMillimetres) continue
      if (running + entries.thickness[index]! <= maxMillimetres) running += entries.thickness[index]!
      else slideEntry(index)
    }
    for (let k = 0; k < touchedCount; k++) if (height[touched[k]!]! > maxMillimetres) height[touched[k]!] = maxMillimetres
  }

  /** The lowest open neighbour's height of `cell`, millimetres (the cell's own when none is open). */
  const lowestAround = (cell: number): number => {
    const cx = cell % grid.n
    const cz = Math.floor(cell / grid.n)
    let low = height[cell]!
    for (let k = 0; k < NEIGHBOURS.length; k += 2) {
      const nx = cx + NEIGHBOURS[k]!
      const nz = cz + NEIGHBOURS[k + 1]!
      if (nx < 0 || nz < 0 || nx >= grid.n || nz >= grid.n) continue
      const neighbour = nz * grid.n + nx
      if (isOpenCell(neighbour) && height[neighbour]! < low) low = height[neighbour]!
    }
    return low
  }

  /** The dead heaped steeper than `REPOSE_MILLIMETRES` over a neighbour slide down onto the lowest one, in the order of their identity (a lying body that lives keeps its place: it gets up). */
  const spreadHeights = (): void => {
    let steep = false
    for (let k = 0; k < touchedCount && !steep; k++) steep = height[touched[k]!]! - lowestAround(touched[k]!) > REPOSE_MILLIMETRES
    if (!steep) return
    const order = Array.from({ length: entries.count }, (_, index) => index)
      .filter((index) => entries.agent[index]! < 0)
      .sort((a, b) => entries.identity[a]! - entries.identity[b]! || a - b)
    for (let pass = 0; pass < REPOSE_PASSES; pass++) {
      let moved = false
      for (const index of order) {
        const cell = entries.cell[index]!
        const target = lowestNeighbour(cell, entries.thickness[index]!)
        if (target < 0 || height[cell]! - height[target]! <= REPOSE_MILLIMETRES) continue
        slideEntry(index)
        moved = true
      }
      if (!moved) return
    }
  }

  const seatFallen = (): void => {
    let top = 0
    for (let k = 0; k < touchedCount; k++) top = Math.max(top, height[touched[k]!]!)
    ctx.stats.moundMax = top / 1000
    for (let i = 0; i < store.n; i++) {
      const state = store.balance[i]
      if (store.band[i] !== 0 || (state !== BALANCE.FALLEN && state !== BALANCE.GETTING_UP)) continue
      const cell = trunkCellOf(i)
      if (cell >= 0) store.y[i] = Math.max(0, (height[cell]! - thicknessOf(i)) / 1000)
    }
  }

  const weighStanding = (): void => {
    for (let k = 0; k < standTouchedCount; k++) standMass[standTouched[k]!] = 0
    standTouchedCount = 0
    let climbers = 0
    for (let i = 0; i < store.n; i++) {
      const state = store.balance[i]
      if (store.band[i] !== 0 || store.state[i] === STATE.PILE_STEP || (state !== BALANCE.STANDING && state !== BALANCE.STAGGERING)) continue
      if (store.y[i]! >= CLIMB_HEIGHT) climbers++
      if (store.y[i]! <= ELEVATED) continue
      const cell = grid.cellOf(store.x[i]!, store.z[i]!)
      if (cell < 0) continue
      if (standMass[cell] === 0) standTouched[standTouchedCount++] = cell
      standMass[cell]! += store.mass[i]!
    }
    ctx.stats.climbers = climbers
  }

  /** Every lying body takes damage for the weight standing on its three cells (`trampleDps` per 70 kg); a death waits for the end of the step. */
  const trample = (): void => {
    if (!standTouchedCount) return
    for (let i = 0; i < store.n; i++) {
      const state = store.balance[i]
      if (store.band[i] !== 0 || (state !== BALANCE.FALLEN && state !== BALANCE.GETTING_UP)) continue
      const mass = weightOn(i)
      if (!mass) continue
      if (wearDown(store, i, balance.trampleDps * (mass / NEUTRAL_MASS) * ctx.h, ctx.typeOf(i).traits?.limbCombat === true)) ctx.deferKill(i)
    }
  }

  const step = (): void => {
    sumBodies()
    capHeights()
    spreadHeights()
    seatFallen()
    weighStanding()
    trample()
  }

  const weightOn = (i: number): number => {
    cellsOf(i, null)
    let mass = 0
    for (const cell of cells) if (cell >= 0) mass += standMass[cell]!
    return mass
  }

  return { height, step, weightOn, trunkCellOf }
}
