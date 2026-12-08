/** A cell or a hole of a wall in the plane of its mask: along the wall from its start (`a` to `b`) and up (`y0` to `y1`). */
export interface NearbySpan { readonly a: number; readonly b: number; readonly y0: number; readonly y1: number }
/** A round patch (an opening, a flake of plaster) at `s` along and `y` up, of radius `r`. */
export interface NearbyDisc { readonly s: number; readonly y: number; readonly r: number }
/** A crater through a unit at `s` along and `y` up, of half sizes `rs` and `ry`. */
export interface NearbyPit { readonly s: number; readonly y: number; readonly rs: number; readonly ry: number }

/** What may lay a cell bare, as found around it: a subset of each list, in no particular order. */
export interface NearbyFound<THole extends NearbySpan, TDisc extends NearbyDisc, TPit extends NearbyPit, TFlake extends NearbyDisc> {
  readonly holes: readonly THole[]
  readonly discs: readonly TDisc[]
  readonly pits: readonly TPit[]
  readonly flakes: readonly TFlake[]
}

/** The holes, openings, craters and flakes of a wall bucketed on a grid of the mask's plane. */
export interface NearbyGrid<THole extends NearbySpan, TDisc extends NearbyDisc, TPit extends NearbyPit, TFlake extends NearbyDisc> {
  readonly buckets: Map<number, { holes: THole[]; discs: TDisc[]; pits: TPit[]; flakes: TFlake[] }>
  readonly empty: NearbyFound<THole, TDisc, TPit, TFlake>
}

/** Metres of a side of a bucket. */
const GRID = 0.25
/** Slack on every reach, so that rounding never leaves out what the exact test would take. */
const SLACK = 1e-6
const KEY_OFFSET = 1 << 15
const keyOf = (i: number, j: number): number => (i + KEY_OFFSET) * (KEY_OFFSET * 2) + (j + KEY_OFFSET)

/**
 * Buckets what can lay bare the units of a wall (`reach` metres around a hole, an opening or a crater, twice its radius around a flake) by where the middle
 * of a cell (`cells`) would have to be to be within that reach. Only a filter: the caller still makes the exact test on what `nearbyAt` returns, so the
 * cells it finds are the ones a test against every hole would find.
 */
export function nearbyGrid<THole extends NearbySpan, TDisc extends NearbyDisc, TPit extends NearbyPit, TFlake extends NearbyDisc>(
  cells: readonly NearbySpan[],
  lists: { readonly holes: readonly THole[]; readonly discs: readonly TDisc[]; readonly pits: readonly TPit[]; readonly flakes: readonly TFlake[] },
  reach: number,
): NearbyGrid<THole, TDisc, TPit, TFlake> {
  let halfWidth = 0
  let halfHeight = 0
  for (const c of cells) {
    halfWidth = Math.max(halfWidth, (c.b - c.a) / 2)
    halfHeight = Math.max(halfHeight, (c.y1 - c.y0) / 2)
  }
  const buckets: NearbyGrid<THole, TDisc, TPit, TFlake>['buckets'] = new Map()
  const put = (s0: number, s1: number, y0: number, y1: number, add: (bucket: { holes: THole[]; discs: TDisc[]; pits: TPit[]; flakes: TFlake[] }) => void): void => {
    const i0 = Math.floor((s0 - halfWidth - SLACK) / GRID), i1 = Math.floor((s1 + halfWidth + SLACK) / GRID)
    const j0 = Math.floor((y0 - halfHeight - SLACK) / GRID), j1 = Math.floor((y1 + halfHeight + SLACK) / GRID)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const key = keyOf(i, j)
        let bucket = buckets.get(key)
        if (!bucket) buckets.set(key, (bucket = { holes: [], discs: [], pits: [], flakes: [] }))
        add(bucket)
      }
    }
  }
  for (const h of lists.holes) put(h.a - reach, h.b + reach, h.y0 - reach, h.y1 + reach, (bucket) => bucket.holes.push(h))
  for (const d of lists.discs) put(d.s - d.r - reach, d.s + d.r + reach, d.y - d.r - reach, d.y + d.r + reach, (bucket) => bucket.discs.push(d))
  for (const p of lists.pits) {
    const r = Math.max(p.rs, p.ry) + reach
    put(p.s - r, p.s + r, p.y - r, p.y + r, (bucket) => bucket.pits.push(p))
  }
  for (const f of lists.flakes) put(f.s - 2 * f.r, f.s + 2 * f.r, f.y - 2 * f.r, f.y + 2 * f.r, (bucket) => bucket.flakes.push(f))
  return { buckets, empty: { holes: [], discs: [], pits: [], flakes: [] } }
}

/** What of the grid may lay bare the cell `c` (the bucket of its middle). */
export function nearbyAt<THole extends NearbySpan, TDisc extends NearbyDisc, TPit extends NearbyPit, TFlake extends NearbyDisc>(
  grid: NearbyGrid<THole, TDisc, TPit, TFlake>,
  c: NearbySpan,
): NearbyFound<THole, TDisc, TPit, TFlake> {
  return grid.buckets.get(keyOf(Math.floor((c.a + c.b) / 2 / GRID), Math.floor((c.y0 + c.y1) / 2 / GRID))) ?? grid.empty
}

/** Items bucketed along the wall by their range `[s0, s1]`: `near(a, b)` gives each item whose range may meet `[a, b]`, once, in the order they were given. */
export interface AlongIndex<TItem> {
  near(a: number, b: number): readonly TItem[]
}

/** Buckets `items` along the wall (a filter only: the caller still makes its exact test on what `near` returns). */
export function alongIndex<TItem>(items: readonly TItem[], rangeOf: (item: TItem) => readonly [number, number]): AlongIndex<TItem> {
  const buckets = new Map<number, number[]>()
  items.forEach((item, at) => {
    const [s0, s1] = rangeOf(item)
    for (let i = Math.floor((s0 - SLACK) / GRID); i <= Math.floor((s1 + SLACK) / GRID); i++) {
      const bucket = buckets.get(i)
      if (bucket) bucket.push(at)
      else buckets.set(i, [at])
    }
  })
  return {
    near(a, b) {
      const found = new Set<number>()
      for (let i = Math.floor((a - SLACK) / GRID); i <= Math.floor((b + SLACK) / GRID); i++) for (const at of buckets.get(i) ?? []) found.add(at)
      return [...found].sort((x, y) => x - y).map((at) => items[at]!)
    },
  }
}
