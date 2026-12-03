// The rain on a street: where it falls, where it runs and where it goes. Pure and finite: every litre that falls is in a store (soil of a planting bed, the sidewalk's sheet, the gutter, a puddle at an inlet)
// or went into an inlet's grate; nothing is made or lost (`RunoffState.balance`). The arrays are made once; a step allocates nothing.

/** Litres a square metre of planting-bed soil takes before it is saturated and runs over onto the sidewalk (a 20 mm film: wet loam). */
export const BED_SOAK = 20
/** The sidewalk's cross fall toward the street (NBR 9050: 2 % at most) and the sheet's speed over it, metres per second. */
export const SIDEWALK_FALL = 0.02
export const SHEET_SPEED = 0.12
/** The gutter (sarjeta): its width, metres, and how fast the water runs along it at the street's least fall (Manning, shallow). */
export const GUTTER_WIDTH = 0.4
export const GUTTER_SPEED = 0.6
/** What an inlet's grate takes, litres per second, with its pond under it. */
export const INLET_CAPACITY = 25
/** Seconds for a puddle, the sheet on the sidewalk and the soil of a bed to lose most of their water once the rain stops: the puddle goes in minutes, the soil last. */
export const DRY_SECONDS = { sheet: 60, pond: 420, soil: 900 } as const
/** The area a puddle spreads over at an inlet, square metres. */
export const POND_AREA = 4

export type RunoffInlet = { readonly id: string; readonly x: number; readonly side: 0 | 1 }
export type RunoffDownspout = { readonly id: string; readonly x: number; readonly side: 0 | 1; /** Roof area it drains, square metres. */ readonly area: number }
export type RunoffBed = { readonly id: string; readonly x0: number; readonly x1: number; readonly side: 0 | 1; /** Depth across the sidewalk, metres. */ readonly depth: number }

export type RunoffParams = {
  /** The stretch of street along x. */
  readonly x0: number
  readonly x1: number
  /** Half the road's width, metres: the road's rain runs to the gutter of its side. */
  readonly halfRoad: number
  /** The sidewalk's width, metres. */
  readonly sidewalk: number
  readonly inlets: readonly RunoffInlet[]
  readonly downspouts: readonly RunoffDownspout[]
  readonly beds: readonly RunoffBed[]
  readonly cell?: number
}

export type RunoffBalance = { readonly fallen: number; readonly taken: number; readonly stored: number; /** Litres the sun and the air took back (the ground dries). */ readonly evaporated: number }

export type RunoffState = {
  readonly cell: number
  readonly count: number
  /** Litres in each gutter cell, by side (index `side * count + cell`). */
  readonly gutter: Float32Array
  /** Litres of sheet water on each sidewalk cell. */
  readonly sheet: Float32Array
  /** Litres of rain each planting bed holds, and what it can hold. */
  readonly soil: Float32Array
  readonly soilCapacity: Float32Array
  /** Litres ponded at each inlet. */
  readonly pond: Float32Array
  /** The cell each gutter cell runs to (the next cell downhill, or itself at an inlet). */
  readonly downhill: Int32Array
  /** The inlet each gutter cell drains to, an index into `inlets`, or -1 where there is none on that side. */
  readonly inletOf: Int32Array
  readonly inlets: readonly RunoffInlet[]
  readonly beds: readonly RunoffBed[]
  readonly downspouts: readonly RunoffDownspout[]
  /** An inlet that cannot take water (a blocked grate): it ponds. */
  readonly blocked: Uint8Array
  /** The storm gallery is broken: no inlet takes water. */
  isGalleryBroken: boolean
  step(dt: number, rainMmPerHour: number): void
  reset(): void
  balance(): RunoffBalance
  /** The gutter cells the water of a downspout runs through, to the inlet it ends in (`-1`: it ends nowhere). */
  pathOfDownspout(id: string): { readonly cells: readonly number[]; readonly inlet: number }
  /** The same for a cell of the sidewalk (`side`, `cell`): across it to the gutter, along the gutter to the inlet. */
  pathOfSidewalk(side: 0 | 1, cell: number): { readonly cells: readonly number[]; readonly inlet: number }
  /** The planting bed cells overflow onto: bed index to the sidewalk cells it covers. */
  cellsOfBed(index: number): readonly number[]
}

const clampIndex = (value: number, count: number): number => Math.max(0, Math.min(count - 1, value))

export function createRunoff(params: RunoffParams): RunoffState {
  const cell = params.cell ?? 1
  const count = Math.max(1, Math.ceil((params.x1 - params.x0) / cell))
  const cellOf = (x: number): number => clampIndex(Math.floor((x - params.x0) / cell), count)
  const gutter = new Float32Array(count * 2)
  const sheet = new Float32Array(count * 2)
  const soil = new Float32Array(params.beds.length)
  const soilCapacity = Float32Array.from(params.beds.map((bed) => (bed.x1 - bed.x0) * bed.depth * BED_SOAK))
  const pond = new Float32Array(params.inlets.length)
  const blocked = new Uint8Array(params.inlets.length)
  const downhill = new Int32Array(count * 2)
  const inletOf = new Int32Array(count * 2).fill(-1)
  const inletCell = params.inlets.map((inlet) => inlet.side * count + cellOf(inlet.x))
  // each gutter cell runs to the nearest inlet of its side along the street: the street's fall is toward the inlets (they stand at its low points)
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < count; i++) {
      const at = side * count + i
      downhill[at] = at
      let best = -1
      let bestDistance = Infinity
      params.inlets.forEach((inlet, index) => {
        if (inlet.side !== side) return
        const distance = Math.abs(cellOf(inlet.x) - i)
        if (distance < bestDistance) {
          best = index
          bestDistance = distance
        }
      })
      inletOf[at] = best
      if (best >= 0 && bestDistance > 0) downhill[at] = at + Math.sign(cellOf(params.inlets[best]!.x) - i)
    }
  }
  const bedCells = params.beds.map((bed) => {
    const out: number[] = []
    for (let i = cellOf(bed.x0); i <= cellOf(bed.x1 - 1e-6); i++) out.push(bed.side * count + i)
    return out
  })
  const bedAt = new Int32Array(count * 2).fill(-1)
  bedCells.forEach((cells, index) => cells.forEach((at) => (bedAt[at] = index)))
  let fallen = 0
  let taken = 0
  let evaporated = 0
  const sum = (array: Float32Array): number => {
    let total = 0
    for (let i = 0; i < array.length; i++) total += array[i]!
    return total
  }

  const state: RunoffState = {
    cell,
    count,
    gutter,
    sheet,
    soil,
    soilCapacity,
    pond,
    downhill,
    inletOf,
    inlets: params.inlets,
    beds: params.beds,
    downspouts: params.downspouts,
    blocked,
    isGalleryBroken: false,
    step(dt, rainMmPerHour) {
      if (!(dt > 0)) return
      const perSquareMetre = (Math.max(0, rainMmPerHour) / 3600) * dt
      if (perSquareMetre === 0) {
        // dry: what stands dries, the sheet first, the puddles after, the soil of the beds last
        const lose = (array: Float32Array, seconds: number): void => {
          const share = 1 - Math.exp(-dt / seconds)
          for (let i = 0; i < array.length; i++) {
            const out = array[i]! * share
            array[i] = array[i]! - out
            evaporated += out
          }
        }
        lose(sheet, DRY_SECONDS.sheet)
        lose(pond, DRY_SECONDS.pond)
        lose(soil, DRY_SECONDS.soil)
      }
      if (perSquareMetre > 0) {
        for (let side = 0; side < 2; side++) {
          for (let i = 0; i < count; i++) {
            const at = side * count + i
            const road = perSquareMetre * cell * params.halfRoad
            gutter[at] = gutter[at]! + road
            fallen += road
            const walk = perSquareMetre * cell * params.sidewalk
            fallen += walk
            const bed = bedAt[at]!
            if (bed < 0) sheet[at] = sheet[at]! + walk
            else {
              // the bed takes its share; what it cannot hold runs over onto the sidewalk beside it
              const room = soilCapacity[bed]! - soil[bed]!
              const share = walk
              const absorbed = Math.min(room, share)
              soil[bed] = soil[bed]! + absorbed
              sheet[at] = sheet[at]! + (share - absorbed)
            }
          }
        }
        for (const spout of params.downspouts) {
          const litres = perSquareMetre * spout.area
          gutter[spout.side * count + cellOf(spout.x)] += litres
          fallen += litres
        }
      }
      // the sheet crosses the sidewalk to the kerb and over it into the gutter
      const crossing = Math.min(1, (dt * SHEET_SPEED) / Math.max(0.1, params.sidewalk))
      for (let at = 0; at < count * 2; at++) {
        const moved = sheet[at]! * crossing
        sheet[at] = sheet[at]! - moved
        gutter[at] = gutter[at]! + moved
      }
      // the gutter runs downhill to its inlet, which takes what it can
      const along = Math.min(1, (dt * GUTTER_SPEED) / cell)
      for (let side = 0; side < 2; side++) {
        const first = side * count
        const forward = side === 0
        for (let n = 0; n < count; n++) {
          const at = forward ? first + n : first + count - 1 - n
          const to = downhill[at]!
          if (to === at) continue
          const moved = gutter[at]! * along
          gutter[at] = gutter[at]! - moved
          gutter[to] = gutter[to]! + moved
        }
      }
      for (let index = 0; index < inletCell.length; index++) {
        const at = inletCell[index]!
        const water = gutter[at]!
        const volume = water + pond[index]!
        const canTake = state.isGalleryBroken || blocked[index] === 1 ? 0 : INLET_CAPACITY * dt
        const into = Math.min(volume, canTake)
        taken += into
        // what is left stands: in the gutter's last cell up to a puddle's worth, and the rest in the pond
        const left = volume - into
        const keep = Math.min(left, GUTTER_WIDTH * cell * 1)
        gutter[at] = keep
        pond[index] = left - keep
      }
    },
    reset() {
      for (const array of [gutter, sheet, soil, pond]) array.fill(0)
      fallen = 0
      taken = 0
      evaporated = 0
    },
    balance: () => ({ fallen, taken, stored: sum(gutter) + sum(sheet) + sum(soil) + sum(pond), evaporated }),
    pathOfDownspout(id) {
      const spout = params.downspouts.find((entry) => entry.id === id)
      if (!spout) return { cells: [], inlet: -1 }
      return state.pathOfSidewalk(spout.side, cellOf(spout.x))
    },
    pathOfSidewalk(side, at) {
      const cells: number[] = []
      let current = side * count + clampIndex(at, count)
      for (let guard = 0; guard < count * 2; guard++) {
        cells.push(current)
        if (downhill[current] === current) break
        current = downhill[current]!
      }
      const inlet = inletOf[current] ?? -1
      return { cells, inlet: inlet >= 0 && inletCell[inlet] === current ? inlet : -1 }
    },
    cellsOfBed: (index) => bedCells[index] ?? [],
  }
  return state
}
