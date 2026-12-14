/** What the lot's wall of a generated plan lacks, for the construction tests of the content packs. The types are only what it reads. */
export interface LotPart {
  id: string
  aabb: [number, number, number, number]
  y0: number
  y1: number
  floor: number
}

interface LotPiece { side: string; type: string; u0: number; v0: number; u1: number; v1: number }

/** `S` and `D` are the structure and the doors of the SDK, which this file does not import. */
export interface LotPlan<S extends { parts: LotPart[]; construction?: { system: string } } = { parts: LotPart[]; construction?: { system: string } }, D = unknown> {
  structure: S
  doors: D[]
  lot?: { perimeter: LotPiece[]; gates: { id: string; u: number; v: number; width: number; height: number; model: string; side: string }[] } | null
}

/** A pillar this close to a point stands there. */
const AT = 0.45
/** Two plan boxes sharing more than this in both directions fill the same volume. */
const OVERLAP = 0.02

const centreOf = (part: LotPart): [number, number] => [(part.aabb[0] + part.aabb[2]) / 2, (part.aabb[1] + part.aabb[3]) / 2]
const overlaps = (a: LotPart['aabb'], b: LotPart['aabb']): boolean => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > OVERLAP && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > OVERLAP

/** Height a person or a car of the fleet passes under, metres. */
const CLEAR_OVER_GARAGE = 2.2

/**
 * Every gate has a pillar on each side: its inner face on the edge of the opening, from under the ground to the top of the leaf it holds (a tilt-up one
 * stands as high as its open leaf has to clear, with a head over the axle), and no two pillars of the lot fill one volume.
 */
function gatePillarFaults(plan: LotPlan): string[] {
  const columns = plan.structure.parts.filter((part) => part.id.startsWith('lot_column_'))
  const faults: string[] = []
  // a camp of canvas has no masonry: its gates stand on posts of their own (`lot/gates`)
  if (plan.structure.construction?.system === 'canvas') return []
  for (const gate of plan.lot?.gates ?? []) {
    const head = gate.model === 'tilting' ? Math.max(gate.height, CLEAR_OVER_GARAGE) + 0.1 : gate.height
    for (const [edge, face] of [[gate.u - gate.width / 2, 2], [gate.u + gate.width / 2, 0]] as const) {
      const beside = columns.filter((column) => Math.abs(column.aabb[face] - edge) < 0.02 && Math.abs(centreOf(column)[1] - gate.v) < 0.02)
      if (!beside.length) faults.push(`gate at ${gate.u}: no pillar with its face on ${edge.toFixed(2)}`)
      else if (!beside.some((column) => column.y0 < 0 && column.y1 >= head - 0.005)) faults.push(`gate at ${gate.u}: the pillar at ${edge.toFixed(2)} stops at ${beside[0]!.y1} under a head of ${head}`)
    }
  }
  columns.forEach((one, k) => {
    for (const other of columns.slice(k + 1)) if (overlaps(one.aabb, other.aabb)) faults.push(`${one.id} inside ${other.id}`)
  })
  return faults
}

/**
 * Its parts, a pillar at each end (corner, gate side or house), no span past `spacing`, nothing of it in a gate or in a wall of the house. A plan with no
 * masonry round its lot lacks nothing.
 */
export function lotWallFaults(plan: LotPlan, spacing: number): string[] {
  const masonry = plan.lot?.perimeter.filter((piece) => piece.type !== 'fence') ?? []
  if (!masonry.length) return gatePillarFaults(plan)
  const parts = plan.structure.parts
  const named = (prefix: string): LotPart[] => parts.filter((part) => part.id.startsWith(prefix))
  const walls = named('lot_wall_')
  const columns = named('lot_column_')
  const faults: string[] = gatePillarFaults(plan)
  if (!walls.length) faults.push('no lot wall in the structure')
  if (named('lot_ground_beam_').length !== walls.length) faults.push('a lot wall without its ground beam')
  if (named('lot_bond_beam_').length !== walls.length) faults.push('a lot wall without its bond beam')
  for (const wall of walls) {
    const alongU = wall.aabb[2] - wall.aabb[0] >= wall.aabb[3] - wall.aabb[1]
    const [a, c] = alongU ? [0, 1] : [1, 0]
    const half = (wall.aabb[c + 2]! - wall.aabb[c]!) / 2
    const [from, to] = [wall.aabb[a]!, wall.aabb[a + 2]!]
    const stations = columns
      .map(centreOf)
      .filter((at) => Math.abs(at[c]! - (wall.aabb[c]! + half)) <= half + 0.1 && at[a]! >= from - AT && at[a]! <= to + AT)
      .map((at) => at[a]!)
      .sort((x, y) => x - y)
    if (!stations.some((at) => Math.abs(at - from) <= AT) || !stations.some((at) => Math.abs(at - to) <= AT)) faults.push(`${wall.id}: an end without a pillar`)
    stations.slice(1).forEach((at, k) => {
      if (at - stations[k]! > spacing + 0.05) faults.push(`${wall.id}: ${(at - stations[k]!).toFixed(2)} m between pillars`)
    })
  }
  const lot = parts.filter((part) => part.id.startsWith('lot_'))
  // the two sides of a corner share a face, never a volume
  for (const family of [walls, named('lot_ground_beam_'), named('lot_bond_beam_')]) {
    family.forEach((one, k) => {
      for (const other of family.slice(k + 1)) if (overlaps(one.aabb, other.aabb) && Math.min(one.y1, other.y1) - Math.max(one.y0, other.y0) > OVERLAP) faults.push(`${one.id} inside ${other.id}`)
    })
  }
  const piles = named('lot_pile_')
  for (const column of columns) {
    const [u, v] = centreOf(column)
    const under = piles.some((pile) => Math.hypot(centreOf(pile)[0] - u, centreOf(pile)[1] - v) <= 0.02 && Math.abs(pile.y1 - column.y0) <= 0.02)
    if (!under) faults.push(`${column.id}: no bored pile under it`)
  }
  for (const house of [...named('wall_'), ...named('column_')].filter((part) => part.floor === 0)) {
    for (const part of lot.filter((p) => overlaps(p.aabb, house.aabb) && p.y1 > house.y0 && p.y0 < house.y1)) faults.push(`${part.id} inside ${house.id}`)
  }
  for (const gate of plan.lot!.gates) {
    const opening: LotPart['aabb'] = [gate.u - gate.width / 2, gate.v - 0.05, gate.u + gate.width / 2, gate.v + 0.05]
    // (a bored pile is under the ground: the gate passes over it)
    for (const part of lot.filter((p) => !p.id.startsWith('lot_pile_') && overlaps(p.aabb, opening))) faults.push(`${part.id} in the gate at ${gate.u}`)
    for (const u of [gate.u - gate.width / 2, gate.u + gate.width / 2]) {
      const meets = masonry.some((piece) => piece.side === gate.side && (Math.abs(piece.u0 - u) < 0.02 || Math.abs(piece.u1 - u) < 0.02))
      if (meets && !columns.map(centreOf).some(([pu, pv]) => Math.hypot(pu - u, pv - gate.v) <= AT)) faults.push(`no pillar beside the gate at ${u.toFixed(2)}`)
    }
  }
  return faults
}
