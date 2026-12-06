// The lot's ground covers (its lawn, its paving, the deck round a pool) are not laid over a pit a piece is set into (a pool's water): each cover is laid as the
// pieces of its rectangle left round the pits.
import type { Rect } from '../kernel-types.js'

const EPS = 1e-6

const overlaps = (a: Rect, b: Rect): boolean => a[0] < b[2] - EPS && a[2] > b[0] + EPS && a[1] < b[3] - EPS && a[3] > b[1] + EPS

/** `rect` without `hole`: up to four rectangles (the strips before and after it along z, then left and right of it between them). Pure. */
function cutOne(rect: Rect, hole: Rect): Rect[] {
  if (!overlaps(rect, hole)) return [rect]
  const out: Rect[] = []
  const z0 = Math.max(rect[1], hole[1])
  const z1 = Math.min(rect[3], hole[3])
  if (hole[1] > rect[1] + EPS) out.push([rect[0], rect[1], rect[2], hole[1]])
  if (hole[3] < rect[3] - EPS) out.push([rect[0], hole[3], rect[2], rect[3]])
  if (hole[0] > rect[0] + EPS) out.push([rect[0], z0, hole[0], z1])
  if (hole[2] < rect[2] - EPS) out.push([hole[2], z0, rect[2], z1])
  return out
}

/** What is left of `rect` round every hole. Pure. */
export function cutRect(rect: Rect, holes: readonly Rect[]): Rect[] {
  let pieces: Rect[] = [rect]
  for (const hole of holes) pieces = pieces.flatMap((piece) => cutOne(piece, hole))
  return pieces
}

/** Whether `rect` meets any of `holes`. */
export const meetsAny = (rect: Rect, holes: readonly Rect[]): boolean => holes.some((hole) => overlaps(rect, hole))

/** The part of a polygon (`[x, z]` points) inside a rectangle (Sutherland–Hodgman against its four sides). Pure. */
export function clipPolygon(polygon: readonly (readonly [number, number])[], rect: Rect): Array<[number, number]> {
  let points: Array<[number, number]> = polygon.map((p) => [p[0], p[1]])
  const sides: Array<[(p: readonly number[]) => number]> = [[(p) => p[0]! - rect[0]], [(p) => rect[2] - p[0]!], [(p) => p[1]! - rect[1]], [(p) => rect[3] - p[1]!]]
  for (const [inside] of sides) {
    const next: Array<[number, number]> = []
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!
      const b = points[(i + 1) % points.length]!
      const da = inside(a)
      const db = inside(b)
      if (da >= 0) next.push(a)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    points = next
    if (points.length === 0) break
  }
  return points
}
