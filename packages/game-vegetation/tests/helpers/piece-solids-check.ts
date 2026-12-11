import type { PieceSolid, PlantMesh, PlantPiece, Vec3 } from '../../src'

/** Pieces drawn as tubes: each says the cylinders it is drawn as (a cactus pad is a flattened blob, no tube: it is measured from what is drawn). */
const SOLID_KINDS = new Set(['trunk', 'branch', 'stem', 'arm', 'pot'])
/**
 * How far (a share of its radius, plus `SLACK`) a drawn point may stand off the side of the cylinders of its piece: a cylinder is as large as the ring it holds (`roundOf` of
 * game-vegetation), and the corners of a ring of three sides stand 0.56 of that radius outside it, more at the wide end of a tapering stretch (a cylinder takes
 * its middle); a pot's lip stands over its mean radius.
 */
const REACH = 0.85
const SLACK = 0.004
/** How far past an end: the pointed tip of a tube (`tube`, `end: 'point'`) is 1.2 of its drawn radius long (up to 1.9 of the cylinder's for a ring of three sides), at least 5 mm. */
const TIP = 1.9
const TIP_MIN = 0.005
/** Points taken along each edge of a triangle (its first corner included). */
const EDGE_STEPS = 8
/** A cylinder holds air when the drawing inside its length reaches less than this share of its radius (plus `SLACK`): the box round a bent branch, a pot held as its widest ring. */
const FILL = 0.85

type Frame = { readonly a: Vec3; readonly axis: Vec3; readonly length: number; readonly radius: number }

const frameOf = (solid: PieceSolid): Frame => {
  const [x, y, z, w] = solid.rotation
  // +y turned by the quaternion
  const axis: Vec3 = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]
  const h = solid.half[1]
  return { a: [solid.center[0] - axis[0] * h, solid.center[1] - axis[1] * h, solid.center[2] - axis[2] * h], axis, length: 2 * h, radius: solid.half[0] }
}

/** Where a point stands against a cylinder: how far along its axis (m from its first end) and how far from the axis. */
const placeOf = (frame: Frame, p: Vec3): { along: number; off: number } => {
  const d: Vec3 = [p[0] - frame.a[0], p[1] - frame.a[1], p[2] - frame.a[2]]
  const along = d[0] * frame.axis[0] + d[1] * frame.axis[1] + d[2] * frame.axis[2]
  const off = Math.hypot(d[0] - frame.axis[0] * along, d[1] - frame.axis[1] * along, d[2] - frame.axis[2] * along)
  return { along, off }
}

/** How far a point is outside a cylinder grown by `side` round it and `end` past its ends (0 inside). */
const outside = (frame: Frame, p: Vec3, grow: { readonly side: number; readonly end: number }): number => {
  const { along, off } = placeOf(frame, p)
  const past = along < 0 ? -along : along > frame.length ? along - frame.length : 0
  return Math.hypot(Math.max(0, off - frame.radius - grow.side), Math.max(0, past - grow.end))
}

/** Whether a point is inside the box of a solid (its half extents along its turned axes, plus `SLACK`): the box is what the engine holds round a cylinder. */
const insideBox = (solid: PieceSolid, p: Vec3): boolean => {
  const [x, y, z, w] = solid.rotation
  const axes: Vec3[] = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ]
  const d: Vec3 = [p[0] - solid.center[0], p[1] - solid.center[1], p[2] - solid.center[2]]
  return axes.every((axis, i) => Math.abs(d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]) <= solid.half[i]! + SLACK)
}

/** How far a point is outside the cylinders it is measured against (grown as a drawn point may stand off them). */
const outsideAll = (frames: readonly Frame[], p: Vec3): number => {
  let best = Infinity
  for (const frame of frames) best = Math.min(best, outside(frame, p, { side: frame.radius * REACH + SLACK, end: Math.max(frame.radius * TIP, TIP_MIN) + SLACK }))
  return best
}

/**
 * What is wrong with the solids of a plant's pieces (`PlantPiece.solids`): a tube piece without them, a solid that is not a round cylinder along its turned y, a drawn vertex
 * of the piece outside its cylinders, or a cylinder the drawing does not fill (air held). Empty when they are what the piece is drawn as.
 */
export const pieceSolidFaults = (plant: PlantMesh): string[] => {
  const out: string[] = []
  // a branch's foot is drawn from its parent's axis and its solid stops at the parent's side (game-vegetation `keepSolidsApart`): what is buried in the wood it hangs on is held by it
  const byId = new Map(plant.pieces.map((piece) => [piece.id, piece]))
  const heldBy = (piece: PlantPiece): PieceSolid[] => {
    const out: PieceSolid[] = []
    for (let up = piece.parent ? byId.get(piece.parent) : undefined; up; up = up.parent ? byId.get(up.parent) : undefined) out.push(...(up.solids ?? []))
    return out
  }
  for (const piece of plant.pieces) {
    // a fruit says its solids when it is drawn as a shell or a tube (a coconut, a banana); one drawn otherwise is measured from what is drawn
    const fruit = piece.kind === 'fruit' && piece.solids !== undefined
    if (!fruit && (!SOLID_KINDS.has(piece.kind) || piece.part !== 'wood')) continue
    const solids = piece.solids ?? []
    if (solids.length === 0) {
      out.push(`${piece.id}: no solids`)
      continue
    }
    for (const [i, solid] of solids.entries()) {
      const q = Math.hypot(...solid.rotation)
      if (solid.kind !== 'cylinder' || solid.half[0] !== solid.half[2] || !(solid.half[0] > 0) || !(solid.half[1] > 0) || Math.abs(q - 1) > 1e-6) out.push(`${piece.id} solid ${i}: not a round cylinder (${JSON.stringify(solid)})`)
    }
    const frames = solids.map(frameOf)
    const mesh = plant.parts[piece.part]!
    const reach = new Array<number>(frames.length).fill(0)
    let worst = 0
    let worstAt: Vec3 | undefined
    let outsideCount = 0
    let counted = 0
    // the corners of the piece's triangles and points along their edges: a long stretch of a tube is cut in cylinders (where it tapers) with no corner inside them
    const points: Vec3[] = []
    for (let k = piece.indexStart; k < piece.indexStart + piece.indexCount; k += 3) {
      const corners = [0, 1, 2].map((c): Vec3 => {
        const v = mesh.indices[k + c]! * 3
        return [mesh.positions[v]!, mesh.positions[v + 1]!, mesh.positions[v + 2]!]
      })
      for (let c = 0; c < 3; c++) {
        const [a, b] = [corners[c]!, corners[(c + 1) % 3]!]
        for (let step = 0; step < EDGE_STEPS; step++) {
          const t = step / EDGE_STEPS
          points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
        }
      }
    }
    const others = heldBy(piece)
    for (const p of points) {
      let best = outsideAll(frames, p)
      if (best > 0 && (others.some((other) => insideBox(other, p)) || outsideAll(others.map(frameOf), p) === 0)) best = 0
      counted++
      if (best > 0) outsideCount++
      if (best > worst) {
        worst = best
        worstAt = p
      }
      frames.forEach((frame, i) => {
        const { along, off } = placeOf(frame, p)
        if (along >= -SLACK && along <= frame.length + SLACK && off <= frame.radius * (1 + REACH) + SLACK) reach[i] = Math.max(reach[i]!, off)
      })
    }
    if (worstAt) out.push(`${piece.id}: ${outsideCount} of ${counted} points of its triangles outside its cylinders, the worst ${(worst * 1000).toFixed(1)} mm, at ${worstAt.map((c) => c.toFixed(3)).join(', ')}`)
    frames.forEach((frame, i) => {
      if (reach[i]! < frame.radius * FILL - SLACK) out.push(`${piece.id} solid ${i}: the drawing reaches ${(reach[i]! * 1000).toFixed(1)} mm of its ${(frame.radius * 1000).toFixed(1)} mm radius`)
    })
  }
  return out
}
