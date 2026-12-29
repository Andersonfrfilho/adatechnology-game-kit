import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

/** Webbing, metres: half its breadth, its thickness, the most one edge of it is lifted over its middle to lie on a slope and the most an edge gives over a ridge: it hardly bends across, so an edge with nothing under it stays in line with the rest. */
export const WEBBING = { half: 0.02, thick: 0.0025, tilt: 0.014, gives: 0.006 } as const

/** The corners of a row: one edge, the middle and the other edge. */
export const ACROSS = [-1, 0, 1] as const
const CORNERS = ACROSS.length

/** How much a surface at `height` off the row draws its edge there: all of it nearby, nothing far under it. */
const drawOf = (height: number): number => {
  const { tilt } = WEBBING
  if (height >= -tilt) return height
  return height <= -3 * tilt ? 0 : -(height + 3 * tilt) / 2
}

/** How far the far edge of a row (+1) is lifted over its middle, by the heights its edges would lie at. */
export const tiltOf = (low: number, high: number): number => Math.min(WEBBING.tilt, Math.max(-WEBBING.tilt, (drawOf(high) - drawOf(low)) / 2))

/** How far to each side of its middle a row reaches, tilted by `tilt`. */
const reachOf = (tilt: number): number => Math.sqrt(WEBBING.half ** 2 - tilt ** 2)

/** How far the middle of a straight row tilted by `tilt` goes out for none of it to be under the heights of its edges and its middle. */
export const raiseOf = (low: number, middle: number, high: number, tilt: number): number => Math.max(middle, low + tilt, high - tilt)

/** How far an edge drawn in line with its row comes down to what is `gap` under it. */
const givesTo = (gap: number): number => (gap <= WEBBING.gives ? Math.max(0, gap) : Math.max(0, WEBBING.gives - (gap - WEBBING.gives) / 2))

export interface BandRow {
  readonly middle: THREE_NS.Vector3
  readonly across: THREE_NS.Vector3
  readonly normal: THREE_NS.Vector3
  /** How far out of `middle` the row lies, and how much higher its far edge is than its middle, metres. */
  raise: number
  tilt: number
  /** The heights over `middle` its two edges would lie at. */
  low: number
  high: number
}

/** Lays the three corners of a row. */
export const layRow = (into: readonly THREE_NS.Vector3[], { middle, across, normal, raise, tilt, low, high }: BandRow): void => {
  const flat = reachOf(tilt)
  const out = [raise - tilt - givesTo(raise - tilt - low), raise, raise + tilt - givesTo(raise + tilt - high)]
  ACROSS.forEach((edge, k) => into[k]!.copy(middle).addScaledVector(normal, out[k]!).addScaledVector(across, edge * flat))
}

/**
 * Takes back in line a row whose corners each went with the skin right under them: an edge the skin lifts stays where that took it, one it left (the shoulder came down under the edge of a
 * vest) goes on from the other edge and the middle. Leaves in `row` how it lies now.
 */
export const straighten = (corners: readonly THREE_NS.Vector3[], row: BandRow, spare: THREE_NS.Vector3): void => {
  const [near, middle, far] = corners as [THREE_NS.Vector3, THREE_NS.Vector3, THREE_NS.Vector3]
  row.middle.copy(middle)
  row.low = spare.subVectors(near, middle).dot(row.normal)
  row.high = spare.subVectors(far, middle).dot(row.normal)
  // between two edges that rise it is drawn tight
  row.raise = Math.max(0, (row.low + row.high - WEBBING.gives) / 2)
  const lined = (own: number, other: number): number => {
    const line = 2 * row.raise - Math.min(WEBBING.tilt, Math.max(-WEBBING.tilt, drawOf(other)))
    return line - own <= WEBBING.gives ? own : line - givesTo(line - own)
  }
  const low = lined(row.low, row.high), high = lined(row.high, row.low)
  // a corner taken back stays where the skin had it across the band, never farther from the middle than the webbing is wide
  const taken = (corner: THREE_NS.Vector3, side: -1 | 1, height: number): void => {
    const reach = reachOf(Math.min(WEBBING.tilt, Math.abs(height)))
    const out = Math.min(reach, Math.max(-reach, spare.subVectors(corner, middle).dot(row.across) * side))
    corner.copy(row.middle).addScaledVector(row.normal, height).addScaledVector(row.across, side * out)
  }
  if (low !== row.low) taken(near, -1, low)
  if (high !== row.high) taken(far, 1, high)
  middle.addScaledVector(row.normal, row.raise)
  row.tilt = Math.min(WEBBING.tilt, Math.max(-WEBBING.tilt, (high - low) / 2))
}

/** Which way a laid row faces: square to it as it is tilted. */
export const faceOf = (into: THREE_NS.Vector3, { across, normal, tilt }: BandRow): THREE_NS.Vector3 =>
  into.copy(normal).multiplyScalar(reachOf(tilt)).addScaledVector(across, -tilt).normalize()

/** The faces of a closed band of `rows` rows: its outer corners row by row, then those of its underside. */
export const bandIndex = (rows: number): number[] => {
  const index: number[] = []
  const under = rows * CORNERS
  const quad = (a: number, b: number, c: number, d: number): void => void index.push(a, b, c, b, d, c)
  for (let row = 1; row < rows; row++) {
    const from = (row - 1) * CORNERS, to = row * CORNERS
    for (const k of [0, 1]) {
      quad(from + k, from + k + 1, to + k, to + k + 1)
      quad(under + from + k + 1, under + from + k, under + to + k + 1, under + to + k)
    }
    quad(under + from, from, under + to, to)
    quad(from + 2, under + from + 2, to + 2, under + to + 2)
  }
  return index
}

/** The mean of each with those beside it, round a closed line whose last is its first. */
export const eased = (values: readonly number[]): number[] => {
  const around = values.length - 1
  return values.map((value, i) => (values[(i + around - 1) % around]! + value * 2 + values[(i + 1) % around]!) / 4)
}

/** Which way each row of a closed line (its last point is its first) lies: across it, and out of what it goes over, square to its way. `outs` are the ways out of the surface. */
export const rowFrames = (THREE: Three, line: readonly THREE_NS.Vector3[], outs: readonly THREE_NS.Vector3[]): { readonly across: THREE_NS.Vector3; readonly normal: THREE_NS.Vector3 }[] => {
  const around = line.length - 1
  let ways = outs.map((out) => out.toArray() as number[])
  // eased along the band: it turns over a few rows, never at one
  for (let pass = 0; pass < 2; pass++) {
    const columns = [0, 1, 2].map((axis) => eased(ways.map((way) => way[axis]!)))
    ways = ways.map((_, i) => columns.map((column) => column[i]!))
  }
  return line.map((_, i) => {
    const along = new THREE.Vector3().subVectors(line[(i + 1) % around]!, line[(i + around - 1) % around]!).normalize()
    const across = new THREE.Vector3().crossVectors(along, new THREE.Vector3().fromArray(ways[i]!)).normalize()
    return { across, normal: new THREE.Vector3().crossVectors(across, along) }
  })
}
