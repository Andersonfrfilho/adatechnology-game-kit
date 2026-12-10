import type { Vec3 } from '../types'
import type { Ctx } from '../ctx'
import type { Branch } from '../geometry/branches'

/** Maximum number of separate main branches a tree is split into (more are merged into the last). */
export const MAX_MAIN_BRANCHES = 6

export interface CrownAnchor {
  /** crown piece id that the foliage near `points` goes to */
  crownId: string
  branchId: string
  points: Vec3[]
}

/**
 * Draw the trunk and every branch as separate wood pieces: 'trunk', then 'branch0'..'branch5' (a main branch, i.e. level 1, with all
 * the branches that grow from it). `draw(branch, index)` draws one branch (index -1 is the trunk).
 * Returns the anchors that `crownPicker` uses to hand each mass of foliage to the branch it grows on.
 */
export function drawTreeWood(ctx: Ctx, tree: { trunk: Branch; branches: Branch[] }, draw: (br: Branch, index: number) => void): CrownAnchor[] {
  ctx.piece('trunk', 'trunk')
  draw(tree.trunk, -1)
  const top = tree.trunk.pts[tree.trunk.pts.length - 1]
  const anchors: CrownAnchor[] = [{ crownId: 'crown', branchId: 'trunk', points: [top] }]
  let main = -1
  let current: CrownAnchor | undefined
  for (let i = 0; i < tree.branches.length; i++) {
    const br = tree.branches[i]
    if (br.level <= 1) {
      main++
      const k = Math.min(main, MAX_MAIN_BRANCHES - 1)
      const id = `branch${k}`
      ctx.piece(id, 'branch', 'trunk', br.pts[0])
      current = anchors.find((a) => a.branchId === id)
      if (!current) {
        current = { crownId: `crown${k}`, branchId: id, points: [] }
        anchors.push(current)
      }
    }
    if (current) current.points.push(br.pts[br.pts.length - 1])
    draw(br, i)
  }
  ctx.piece('trunk', 'trunk')
  return anchors
}

/** Distance from `p` to the segment `a`-`b`, with heights divided by `squash` (a squashed clump measured as a ball). */
function squashedSegmentDistance(p: Vec3, a: Vec3, b: Vec3, squash: number): number {
  const ab: Vec3 = [b[0] - a[0], (b[1] - a[1]) / squash, b[2] - a[2]]
  const ap: Vec3 = [p[0] - a[0], (p[1] - a[1]) / squash, p[2] - a[2]]
  const lengthSq = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
  const t = lengthSq > 0 ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / lengthSq)) : 0
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t)
}

/** A mass of leaves: a clump of centre `p`, radius `r`, squashed by `sq` in height. */
export interface LeafMass {
  p: Vec3
  r: number
  sq: number
}

/** Hands what is drawn next to the crown of the mass of leaves of centre `center` (see `crownPicker`). */
export type EnterCrown = (center: Vec3, radius: number, squash: number) => void

/**
 * Returns `crownsFor(masses)`, which, given the clumps of the crown, returns `enterCrown`: call it before drawing a mass of leaves (a clump with its leaves, blossoms
 * and twig, a strip hanging from a branch) and the mass goes, whole, to one crown. The clump nearest the top of the trunk is the trunk's own crown (its leader); every
 * other mass goes to the crown of the drawn branch it sits deepest in (or nearest to). Handing each triangle to the nearest branch end instead cut clumps into slivers
 * held by a branch they did not touch.
 */
export function crownPicker(ctx: Ctx, anchors: CrownAnchor[]): (masses: readonly LeafMass[]) => EnterCrown {
  const crownOf = new Map(anchors.map((anchor) => [anchor.branchId, anchor.crownId]))
  const leader = anchors[0]
  const top = leader?.points[0]
  const branches = ctx.wood.tubes.filter((tube) => crownOf.has(tube.tag) && tube.tag !== leader?.branchId)
  const wood = branches.length > 0 ? branches : ctx.wood.tubes.filter((tube) => crownOf.has(tube.tag))
  return (masses) => {
    let leaderMass: Vec3 | undefined
    let leaderGap = Infinity
    for (const mass of top ? masses : []) {
      const gap = squashedSegmentDistance(mass.p, top as Vec3, top as Vec3, mass.sq) - mass.r
      if (gap < leaderGap) {
        leaderGap = gap
        leaderMass = mass.p
      }
    }
    return (center, radius, squash) => {
      if (leader && center === leaderMass) {
        ctx.piece(leader.crownId, 'crown', leader.branchId)
        return
      }
      let best = wood[0]?.tag ?? leader?.branchId ?? 'trunk'
      let bestDepth = Infinity
      for (const tube of wood) {
        for (let i = 0; i + 1 < tube.path.length; i++) {
          const depth = squashedSegmentDistance(center, tube.path[i], tube.path[i + 1], squash) - radius - Math.max(tube.radii[i] ?? 0, tube.radii[i + 1] ?? 0)
          if (depth < bestDepth) {
            bestDepth = depth
            best = tube.tag
          }
        }
      }
      ctx.piece(crownOf.get(best) ?? 'crown', 'crown', best)
    }
  }
}
