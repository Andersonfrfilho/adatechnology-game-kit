import type { Lot, LotPerimeterPiece, ResultGate } from '@adatechnology/game-floorplan'

import { LOT_GATE_PILLAR_HEAD, lotGateLeafHeight, lotGateModel, lotGatePillarId } from '../lot-gates'
import { GROUND } from '../types'
import type { Rect, StructurePart } from '../types'
import type { BuildContext } from './context'
import { WALL_PILLAR_SIDE } from './wall-pillars'

/** A wall of the lot that turns this close to a gate turns in the gate's own pillar. */
const CORNER_REACH = WALL_PILLAR_SIDE + 0.1

interface GatePillar {
  readonly id: string
  from: number
  to: number
  readonly line: number
  top: number
}

type LotGate = Pick<ResultGate, 'id' | 'u' | 'v' | 'axis' | 'width' | 'height' | 'model'>

interface SourceLot {
  readonly rect?: readonly number[]
  readonly gates?: readonly LotGate[]
  readonly perimeter?: Lot['perimeter']
}

const lotOf = (context: BuildContext): SourceLot => (context.source.lot ?? {}) as SourceLot

/** The pillar of one side of a gate: its inner face on the edge of the opening, widened over a corner of the lot's wall that falls beside it. */
function pillarOf(gate: LotGate, side: 'a' | 'b', perimeter: readonly LotPerimeterPiece[]): GatePillar {
  const out = side === 'a' ? -1 : 1
  const edge = gate.u + (out * gate.width) / 2
  const corner = perimeter
    .filter((piece) => Math.abs(piece.u1 - piece.u0) < 1e-6 && Math.min(Math.abs(piece.v0 - gate.v), Math.abs(piece.v1 - gate.v)) < 0.02)
    .map((piece) => piece.u0)
    .find((u) => (u - edge) * out >= -0.02 && (u - edge) * out <= CORNER_REACH)
  const own = edge + out * WALL_PILLAR_SIDE
  // never thinner than a pillar: a corner on the very edge of the gate only asks for the pillar's own side
  const reach = corner === undefined ? own : corner + (out * WALL_PILLAR_SIDE) / 2
  const far = (reach - own) * out > 0 ? reach : own
  // as high as every wall that ends in it or beside it, so it carries their bond beams; over an axle it rises a head further
  const meets = (u: number, v: number): boolean => Math.abs(v - gate.v) < 0.02 && u >= Math.min(edge, far) - 0.02 && u <= Math.max(edge, far) + 0.02
  const along = (piece: LotPerimeterPiece): boolean => Math.abs(piece.v0 - gate.v) < 0.02 && Math.abs(piece.v1 - gate.v) < 0.02
  const wall = Math.max(0, ...perimeter.filter((piece) => along(piece) || meets(piece.u0, piece.v0) || meets(piece.u1, piece.v1)).map((piece) => piece.height))
  const leaf = lotGateLeafHeight(gate) + (gate.model === 'tilting' ? LOT_GATE_PILLAR_HEAD : 0)
  return { id: lotGatePillarId(gate.id, side), from: Math.min(edge, far), to: Math.max(edge, far), line: gate.v, top: Math.max(leaf, wall) }
}

/** Two gates close together share the pillar between them. */
function shared(pillars: readonly GatePillar[]): GatePillar[] {
  const out: GatePillar[] = []
  for (const pillar of [...pillars].sort((a, b) => a.line - b.line || a.from - b.from)) {
    const last = out[out.length - 1]
    if (last && last.line === pillar.line && pillar.from <= last.to + 1e-6) {
      last.to = Math.max(last.to, pillar.to)
      last.top = Math.max(last.top, pillar.top)
    } else out.push({ ...pillar })
  }
  return out
}

/**
 * A concrete pillar on each side of every gate of the lot, from `baseY` to the head of the leaf it holds. It is the wall's own pillar there (the leaf
 * hangs on the wall's frame, not on a second one), and it stands alone beside a fence.
 */
export function addLotGatePillars(context: BuildContext, baseY: number): StructurePart[] {
  const { rect = [-Infinity, -Infinity, Infinity, Infinity], gates = [], perimeter = [] } = lotOf(context)
  const sides = gates
    .filter((gate) => gate.axis === 'u')
    .map((gate) => ({ ...gate, model: lotGateModel(gate, { rect, gates }) }))
    .flatMap((gate) => [pillarOf(gate, 'a', perimeter), pillarOf(gate, 'b', perimeter)])
  return shared(sides).map((spec) => {
    const aabb: Rect = [spec.from, spec.line - WALL_PILLAR_SIDE / 2, spec.to, spec.line + WALL_PILLAR_SIDE / 2]
    const pillar = context.builder.add({ id: spec.id, role: 'column', material: context.construction.frame.pillars, aabb, y0: baseY, y1: spec.top }, { floor: 0 })
    context.builder.rest(pillar, GROUND, 'rebar')
    return pillar
  })
}
