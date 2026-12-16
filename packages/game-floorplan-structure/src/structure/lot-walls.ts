import type { Lot, LotPerimeterPiece } from '@adatechnology/game-floorplan'

import { touches, wallBox } from '../geometry'
import { GROUND } from '../types'
import type { Construction, Rect, StructurePart } from '../types'
import { masonryConstruction } from '../presets'
import { CONSTRUCTION_SYSTEMS } from '../registry'
import type { BuildContext, BuildWall } from './context'
import { GROUND_BEAM_DEPTH, addGroundBeam } from './ground-beams'
import { addLotGatePillars } from './lot-gates'
import { addLotPiles } from './lot-piles'
import { addCornerPillars, addPlates } from './plates'
import { WALL_PILLAR_SIDE, addWallPillars } from './wall-pillars'
import { addWallPart } from './walls'

/** Most metres the lot's wall runs between two pillars: no slab holds its top, so it is shorter than a house wall's span. */
export const LOT_WALL_PILLAR_SPACING = 3
/** Height of the masonry base a lot railing stands on, metres. */
const LOT_RAILING_BASE_HEIGHT = 0.5
/** A stretch of the perimeter shorter than this is nothing (the plan's own segments are at least as long). */
const MIN_RUN = 0.05

/** The stretches of [from, to] left once `holes` are taken out. */
function cutBy(from: number, to: number, holes: readonly [number, number][]): [number, number][] {
  let left: [number, number][] = [[from, to]]
  for (const [a, b] of holes) {
    left = left.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [...(a > x ? [[x, a] as [number, number]] : []), ...(b < y ? [[b, y] as [number, number]] : [])]))
  }
  return left.filter(([x, y]) => y - x >= MIN_RUN)
}

const runsAlongU = (piece: LotPerimeterPiece): boolean => Math.abs(piece.v1 - piece.v0) < 1e-6

/**
 * How far the box of a stretch goes past its end at (u, v), so that no two stretches fill one volume: where it meets a wall of another side of the lot, the
 * one along u runs through a corner to the far face of the other, and any other end stops at the near face of the wall it meets.
 */
function reachAt(masonry: readonly LotPerimeterPiece[], alongU: boolean, u: number, v: number): number {
  const met = masonry.find((other) => {
    if (runsAlongU(other) === alongU) return false
    const [along, across, from, to, line] = runsAlongU(other) ? [u, v, other.u0, other.u1, other.v0] : [v, u, other.v0, other.v1, other.u0]
    return Math.abs(across - line) < 0.02 && along > Math.min(from, to) - 0.02 && along < Math.max(from, to) + 0.02
  })
  if (!met) return 0
  const corner = [[met.u0, met.v0], [met.u1, met.v1]].some(([a, b]) => Math.hypot(a! - u, b! - v) < 0.02)
  return alongU && corner ? met.thickness / 2 : -met.thickness / 2
}

/**
 * The masonry stretches of the lot's perimeter (walls, and the base of a railing). A fence is no masonry. A stretch ends flush with what stops it (a face of
 * a ground-floor wall or a pillar of the house, the side of a gate, the face of the lot's wall it meets (`reachAt`).
 */
function lotWallRuns(context: BuildContext, gatePillars: readonly StructurePart[]): BuildWall[] {
  const perimeter: readonly LotPerimeterPiece[] = (context.source.lot as Pick<Lot, 'perimeter'> | null | undefined)?.perimeter ?? []
  const house = [
    ...context.source.walls.filter((wall) => wall.floor === 0 && wall.type !== 'railing').map((wall) => wallBox(wall)),
    // the house's pillars stand out of its walls
    ...context.builder.parts.filter((part) => part.floor === 0 && /^(wall_)?column_/.test(part.id)).map((part) => part.aabb),
  ]
  // a stub between a corner and a gate that lies wholly in the gate's pillar is the pillar, not a wall: the wall of the other side runs on into it
  const inPillar = ({ u0, v0, u1, v1, thickness }: LotPerimeterPiece): boolean => {
    const half = thickness / 2 + 0.005
    return gatePillars.some(({ aabb: [x0, z0, x1, z1] }) => Math.min(u0, u1) >= x0 - 0.005 && Math.max(u0, u1) <= x1 + 0.005 && Math.min(v0, v1) >= z0 - half && Math.max(v0, v1) <= z1 + half)
  }
  const masonry = perimeter.filter((piece) => (piece.type === 'wall' || piece.type === 'railing') && !inPillar(piece))
  return masonry
    .flatMap((piece) => {
      const alongU = Math.abs(piece.v1 - piece.v0) < 1e-6
      const line = alongU ? piece.v0 : piece.u0
      const ends = alongU ? [piece.u0, piece.u1] : [piece.v0, piece.v1]
      const thickness = piece.thickness
      const holes = house
        .filter((box) => (alongU ? box[1] : box[0]) < line + thickness / 2 - 1e-6 && (alongU ? box[3] : box[2]) > line - thickness / 2 + 1e-6)
        .map((box): [number, number] => (alongU ? [box[0], box[2]] : [box[1], box[3]]))
      const stretches = cutBy(Math.min(...ends), Math.max(...ends), holes)
      return stretches.flatMap(([from, to], k): BuildWall[] => {
        const id = stretches.length > 1 ? `${piece.id}_${k}` : piece.id
        const span = alongU ? { axis: 'u' as const, u0: from, v0: line, u1: to, v1: line } : { axis: 'v' as const, u0: line, v0: from, u1: line, v1: to }
        const reach = (along: number): number => reachAt(masonry, alongU, alongU ? along : line, alongU ? line : along)
        const [low, high, half] = [from - reach(from), to + reach(to), thickness / 2]
        const box: Rect = alongU ? [low, line - half, high, line + half] : [line - half, low, line + half, high]
        if (high - low < MIN_RUN) return []
        const h = piece.type === 'railing' ? LOT_RAILING_BASE_HEIGHT : piece.height
        return [{ floor: 0, ...span, thickness, h, sides: ['outside', 'outside'], exterior: true, type: 'wall', id: `lot_wall_${id}`, legacyKey: `lot_${id}`, role: 'wall', material: '', box }]
      })
    })
}

/** The house's construction when it is masonry; a timber house still has a masonry wall round its lot. */
function lotConstruction(context: BuildContext, thickness: number): Construction {
  const construction = context.construction.system === 'masonry' ? context.construction : masonryConstruction(context.source)
  return { ...construction, walls: { ...construction.walls, thickness } }
}

/** A lot with a fence has no wall to take the thickness from: its gate pillars are those of this wall. */
const PILLAR_WALL_THICKNESS = 0.15

/**
 * The lot's wall as confined masonry, built by the steps of the house's walls on the ground (y = 0, whatever the house's floor stands at): ground beam,
 * brick, bond beam, a bored pile under each pillar (`addLotPiles`) and pillars on both sides of every gate (`addLotGatePillars`), at every end, corner and at most every `LOT_WALL_PILLAR_SPACING` metres. It reads the house's
 * context and writes only its own `lot_*` parts: nothing of the house rests on them.
 */
export function addLotWalls(context: BuildContext, groundBeams: boolean): void {
  const perimeter = (context.source.lot as Pick<Lot, 'perimeter'> | null | undefined)?.perimeter ?? []
  const construction = lotConstruction(context, perimeter.find((piece) => piece.type !== 'fence')?.thickness ?? PILLAR_WALL_THICKNESS)
  const gatePillars = addLotGatePillars({ ...context, construction }, groundBeams ? -GROUND_BEAM_DEPTH : 0)
  const runs = lotWallRuns(context, gatePillars)
  for (const run of runs) run.material = construction.walls.material
  const lot: BuildContext = {
    ...context,
    construction,
    system: CONSTRUCTION_SYSTEMS.get(construction.system)!,
    walls: runs,
    wallParts: new Map(),
    groundBeams: new Map(),
    floorCount: 1,
    isUnit: false,
    isTimber: false,
    // square whatever the house's units are: it fits the short stub the plan leaves between a corner and a gate
    pillar: { across: WALL_PILLAR_SIDE, along: WALL_PILLAR_SIDE },
    elevation: 0,
    base0: GROUND,
    level: () => 0,
    ceilingOf: () => 0,
    topOf: () => 0,
    baseOf: () => GROUND,
  }
  for (const run of runs) {
    if (groundBeams) addGroundBeam(lot, run, run.id.replace('lot_wall_', 'lot_ground_beam_'))
    addWallPart(lot, run, 0, { spacing: LOT_WALL_PILLAR_SPACING })
  }
  // a bond beam never runs on across a gate or across the house
  const { plates } = addPlates(lot, runs, 0, { prefix: 'lot_bond_beam_', maxGap: MIN_RUN, onWalls: true })
  for (const pillar of gatePillars) for (const plate of plates.filter((p) => touches(p.aabb, pillar.aabb, 0.01))) context.builder.rest(plate, pillar, 'rebar')
  const corners = addCornerPillars(lot, runs, 0, plates, 'lot_column_', gatePillars)
  const taken = [...gatePillars, ...corners]
  const along = context.wallPillarSpacing ? addWallPillars(lot, runs, 0, plates, taken, LOT_WALL_PILLAR_SPACING, 'lot_column_wall_') : []
  addLotPiles(context, [...taken, ...along], groundBeams ? -GROUND_BEAM_DEPTH : 0)
}
