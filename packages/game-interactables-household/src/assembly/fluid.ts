// The water a fixture of the pack holds (a sink's bowl, a toilet's), lying in the bowl the spec says it has.
import type { ModuleItemFluid } from '@adatechnology/game-contracts'
import type { BasinSpec } from '@adatechnology/game-interactables'

import { round } from './geometry'
import type { Triple } from './geometry'
import type { AssembledPart } from './parts'

interface FluidFixture {
  capacity: number
  liters: number
  size: Triple
  opening: number
}

/** A bowl filled to the brim spills over its lip at the first wobble of the load: it starts at most this much full. */
const BOWL_FILL_MAX = 0.7
const WATER_TEMPERATURE = 18
/** Fixtures that hold water: inner size (m), litres at the start and of the whole, how wide the opening is. */
const FLUIDS: Readonly<Record<string, FluidFixture>> = {
  sink_kitchen: { liters: 4, capacity: 14, size: [0.5, 0.16, 0.36], opening: 0.2 },
  sink_bathroom: { liters: 2, capacity: 6, size: [0.34, 0.12, 0.28], opening: 0.15 },
  gourmet_counter: { liters: 4, capacity: 14, size: [0.5, 0.16, 0.36], opening: 0.2 },
  gourmet_counter_small: { liters: 4, capacity: 14, size: [0.5, 0.16, 0.36], opening: 0.2 },
  utility_sink: { liters: 8, capacity: 28, size: [0.5, 0.25, 0.4], opening: 0.22 },
  toilet: { liters: 3, capacity: 6, size: [0.3, 0.18, 0.3], opening: 0.14 },
}

interface FluidParams {
  type: string
  basin: BasinSpec | undefined
  parts: readonly AssembledPart[]
  /** The id of the ceramic body piece, else the biggest: where the water lies when the spec names no bowl. */
  basinPiece: string | undefined
}

/** The liquid of a fixture of the pack, or none for a type that holds no water. */
export function fluidOf({ type, basin, parts, basinPiece }: FluidParams): ModuleItemFluid | undefined {
  const fixture = FLUIDS[type]
  if (!fixture) return undefined
  if (basin) return bowlFluid(fixture, basin, parts)
  const part = parts.find((p) => p.id === basinPiece)
  if (!part) return undefined
  const top = part.position[1] + part.shape.size[1] / 2
  return {
    container: { capacity: fixture.capacity, liquid: 'water', liters: fixture.liters, temperature: WATER_TEMPERATURE, shape: { kind: 'box', size: [...fixture.size] }, opening: fixture.opening },
    part: part.id,
    uses: ['pour'],
    offset: [part.position[0], round(top - fixture.size[1] - 0.01), part.position[2]],
  }
}

const isInside = (offset: Triple, part: AssembledPart): boolean =>
  [0, 1, 2].every((k) => Math.abs(offset[k] + (k === 1 ? 0.005 : 0) - part.position[k]) <= part.shape.size[k] / 2 + 0.01)

/**
 * The liquid in the bowl the spec says: a box as wide and deep as the bowl (an upright cylinder in a round one), from its floor, held by the piece the floor belongs to.
 * The fluid world fills the shape in proportion to `capacity`, so its capacity is what the bowl holds, and never more water than that.
 */
function bowlFluid(fixture: FluidFixture, bowl: BasinSpec, parts: readonly AssembledPart[]): ModuleItemFluid {
  const size = [0, 1, 2].map((k) => round(bowl.to[k] - bowl.from[k])) as Triple
  const offset: Triple = [round((bowl.from[0] + bowl.to[0]) / 2), round(bowl.from[1]), round((bowl.from[2] + bowl.to[2]) / 2)]
  const radius = round(Math.min(size[0], size[2]) / 2)
  const isRound = bowl.shape === 'round'
  const capacity = round((isRound ? Math.PI * radius * radius * size[1] : size[0] * size[1] * size[2]) * 1000, 2)
  const part = parts.find((p) => isInside(offset, p)) ?? parts[0]
  return {
    container: {
      capacity,
      liquid: 'water',
      liters: Math.min(fixture.liters, round(capacity * BOWL_FILL_MAX, 2)),
      temperature: WATER_TEMPERATURE,
      shape: isRound ? { kind: 'cylinder', radius, height: size[1] } : { kind: 'box', size },
      opening: Math.min(fixture.opening, radius),
    },
    ...(part ? { part: part.id } : {}),
    uses: ['pour'],
    offset,
  }
}
