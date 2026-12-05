/** A box in a template's own space: its centre, half sizes and the turn about the vertical axis that carries its z axis outward from the lathe's axis. */
export interface LocalBox {
  readonly center: readonly [number, number, number]
  readonly half: readonly [number, number, number]
  readonly turn: number
  /** True for a disc: the whole round slab, held as a cylinder along y (`kind: 'cylinder'`) rather than as boxes. */
  readonly isDisc?: true
}

/** One horizontal band of the profile's cross-section: the side's two edges at the band's bottom and top. */
interface Band {
  readonly y0: number
  readonly y1: number
  readonly innerAtBottom: number
  readonly innerAtTop: number
  readonly outerAtBottom: number
  readonly outerAtTop: number
}

const EPSILON = 1e-9

/** The bands the closed profile's cross-section is cut into at every height a vertex sits at (even-odd between the edges that cross each band). */
function bandsOf(points: readonly (readonly [number, number])[]): Band[] {
  const edges = points.map((a, i) => [a, points[(i + 1) % points.length]!] as const).filter(([a, b]) => Math.abs(a[1] - b[1]) > EPSILON)
  const heights = [...new Set(points.map((p) => p[1]))].sort((a, b) => a - b)
  const bands: Band[] = []
  for (let i = 0; i + 1 < heights.length; i++) {
    const y0 = heights[i]!
    const y1 = heights[i + 1]!
    if (y1 - y0 <= EPSILON) continue
    const middle = (y0 + y1) / 2
    const crossing = edges
      .filter(([a, b]) => (a[1] - middle) * (b[1] - middle) < 0)
      .map(([a, b]) => {
        const at = (y: number): number => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
        return { bottom: at(y0), top: at(y1), middle: at(middle) }
      })
      .sort((a, b) => a.middle - b.middle)
    for (let k = 0; k + 1 < crossing.length; k += 2) {
      const inner = crossing[k]!
      const outer = crossing[k + 1]!
      bands.push({ y0, y1, innerAtBottom: inner.bottom, innerAtTop: inner.top, outerAtBottom: outer.bottom, outerAtTop: outer.top })
    }
  }
  return bands
}

const reachesAxis = (band: Band): boolean => Math.abs(band.innerAtBottom) <= EPSILON && Math.abs(band.innerAtTop) <= EPSILON

/** A band cut into pieces thin enough that a box round a piece holds no more air than the side is thick. */
function piecesOf(band: Band): Band[] {
  const slant = Math.max(Math.abs(band.innerAtTop - band.innerAtBottom), Math.abs(band.outerAtTop - band.outerAtBottom))
  const thickness = Math.max(Math.min(band.outerAtBottom - band.innerAtBottom, band.outerAtTop - band.innerAtTop), (band.outerAtBottom - band.innerAtBottom + band.outerAtTop - band.innerAtTop) / 4)
  // a side as slanted as it is thick needs one piece per thickness of run; the piece count is bounded by the height the side rises over its own thickness
  const count = Math.max(1, Math.min(Math.ceil(slant / thickness), Math.ceil((band.y1 - band.y0) / thickness)))
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
  return Array.from({ length: count }, (_, j) => {
    const t0 = j / count
    const t1 = (j + 1) / count
    return {
      y0: lerp(band.y0, band.y1, t0),
      y1: lerp(band.y0, band.y1, t1),
      innerAtBottom: lerp(band.innerAtBottom, band.innerAtTop, t0),
      innerAtTop: lerp(band.innerAtBottom, band.innerAtTop, t1),
      outerAtBottom: lerp(band.outerAtBottom, band.outerAtTop, t0),
      outerAtTop: lerp(band.outerAtBottom, band.outerAtTop, t1),
    }
  })
}

/**
 * The boxes a hollow lathe is made of, or `null` when its profile (closed back on itself) leaves nothing open: every band of its cross-section then reaches the axis, or the
 * profile encloses nothing, and the one box round it holds no air worth saying. A band that reaches the axis is a disc; one that does not is a side, and a side is a ring of
 * boxes turned about the axis, one per sector. Their count is the least for which the outer face of a box (a chord) sags from the side's outer radius by no more than a quarter
 * of the side's thickness, and never more than the facets the lathe is drawn with, which already are chords. The box's outer corners stand on the outer radius and its inner face
 * on the inner radius, so no box stands in the hollow.
 */
export function latheBoxes(points: readonly (readonly [number, number])[], facets: number, phiStart: number, phiLength: number): LocalBox[] | null {
  if (points.length < 3 || phiLength <= 0 || facets < 1) return null
  const bands = bandsOf(points).flatMap(piecesOf)
  if (!bands.some((band) => !reachesAxis(band) && band.outerAtBottom - band.innerAtBottom > EPSILON)) return null
  const share = phiLength / (Math.PI * 2)
  let sectors = 3
  for (const band of bands) {
    const outer = Math.max(band.outerAtBottom, band.outerAtTop)
    const thickness = reachesAxis(band) ? outer : Math.min(band.outerAtBottom - band.innerAtBottom, band.outerAtTop - band.innerAtTop)
    if (outer <= EPSILON || thickness <= EPSILON) continue
    const sag = Math.min(thickness / (4 * outer), 1)
    sectors = Math.max(sectors, Math.ceil((Math.PI * share) / Math.acos(1 - sag)))
  }
  sectors = Math.max(1, Math.min(sectors, Math.max(1, Math.round(facets * share))))
  const halfAngle = phiLength / (2 * sectors)
  const boxes: LocalBox[] = []
  for (const band of bands) {
    const inner = Math.min(band.innerAtBottom, band.innerAtTop)
    const outer = Math.max(band.outerAtBottom, band.outerAtTop)
    if (outer - inner <= EPSILON) continue
    if (reachesAxis(band) && share >= 1) {
      boxes.push({ center: [0, (band.y0 + band.y1) / 2, 0], half: [outer, (band.y1 - band.y0) / 2, outer], turn: 0, isDisc: true })
      continue
    }
    const face = Math.max(outer * Math.cos(halfAngle), inner + (outer - inner) / 2)
    const halfWidth = outer * Math.sin(halfAngle)
    for (let i = 0; i < sectors; i++) {
      const turn = phiStart + (i + 0.5) * 2 * halfAngle
      const middle = (inner + face) / 2
      boxes.push({ center: [middle * Math.sin(turn), (band.y0 + band.y1) / 2, middle * Math.cos(turn)], half: [halfWidth, (band.y1 - band.y0) / 2, (face - inner) / 2], turn })
    }
  }
  return boxes.length > 0 ? boxes : null
}
