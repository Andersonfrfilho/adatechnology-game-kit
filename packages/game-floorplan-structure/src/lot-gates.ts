import type { ResultGate } from '@adatechnology/game-floorplan'

/**
 * Metres a garage's tilt-up leaf measures from the ground to its axle. Open, the leaf lies flat up there, so this is the height cars and people pass
 * under: the usual 2.20 m clear of a residential garage (the fleet's cars and pickups reach 2.03 m) plus the leaf's own thickness.
 */
export const GARAGE_GATE_LEAF_HEIGHT = 2.25
/** Metres the pillars of a tilt-up gate rise over its leaf: their head, where the axle is set. */
export const LOT_GATE_PILLAR_HEAD = 0.14

/** Metres a sliding leaf runs past its opening behind the wall: what keeps it on its guides. */
export const SLIDING_GATE_TAIL = 0.9
/** Metres of the lot a sliding leaf needs past its travel, for its end stop. */
const SLIDING_GATE_END = 1.2

type PlacedGate = Pick<ResultGate, 'id' | 'u' | 'v' | 'width' | 'model'>
interface GateLot {
  readonly rect: readonly number[]
  readonly gates: readonly PlacedGate[]
}

/**
 * The side a sliding leaf runs to: along +u when the lot has room there, else along -u. A side that takes it across another gate of the same wall is
 * given up for the other, and 0 says it has neither: the leaf would stand in that gate, open or closed.
 */
export function lotSlideSide(gate: PlacedGate, lot: GateLot): 1 | -1 | 0 {
  const [a, b] = [gate.u - gate.width / 2, gate.u + gate.width / 2]
  const fits = (side: 1 | -1): boolean => (side > 0 ? b + gate.width + SLIDING_GATE_END <= lot.rect[2]! : a - gate.width - SLIDING_GATE_END >= lot.rect[0]!)
  const crosses = (side: 1 | -1): boolean => {
    const [from, to] = side > 0 ? [a, b + gate.width + SLIDING_GATE_TAIL] : [a - gate.width - SLIDING_GATE_TAIL, b]
    return lot.gates.some((other) => other.id !== gate.id && Math.abs(other.v - gate.v) < 0.02 && other.u + other.width / 2 > from && other.u - other.width / 2 < to)
  }
  const first = fits(1) ? 1 : -1
  if (!crosses(first)) return first
  const second = first > 0 ? -1 : 1
  return fits(second) && !crosses(second) ? second : 0
}

/** The kind of gate that is built where the plan asks for one: where a sliding leaf has no side to run to, it tilts up. */
export const lotGateModel = (gate: PlacedGate, lot: GateLot): PlacedGate['model'] => (gate.model === 'sliding' && lotSlideSide(gate, lot) === 0 ? 'tilting' : gate.model)

/** How tall a gate of the lot is built: a tilt-up one as tall as its open leaf has to clear, whatever the wall beside it stands. */
export const lotGateLeafHeight = (gate: Pick<ResultGate, 'model' | 'height'>): number =>
  gate.model === 'tilting' ? Math.max(gate.height, GARAGE_GATE_LEAF_HEIGHT) : gate.height

const LOT_GATE_PILLAR_PREFIX = 'lot_column_gate_'

/** Whether a part of the structure is a pillar beside a gate of the lot: it holds the leaf and stands over the wall. */
export const isLotGatePillar = (part: { readonly id: string }): boolean => part.id.startsWith(LOT_GATE_PILLAR_PREFIX)

export const lotGatePillarId = (gateId: string, side: 'a' | 'b'): string => `${LOT_GATE_PILLAR_PREFIX}${gateId}_${side}`
