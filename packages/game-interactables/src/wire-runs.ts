// A wire fixed along what it runs on (a conduit strapped up a pole, a cable clipped along a wall): each stretch of it goes with the part under it. Where the
// part under it changes (two stretches of a pole), the wire is cut in two at the seam: whole, the two runs meet there and read as one; when the parts come
// apart each run goes with its own, and the wire is broken at the seam, never drawn straight through the air from one part to the other.
import type { Vec3 } from './types'

/** One stretch of a wire and what holds it. */
export type WireRun<THolder> = {
  readonly holder: THolder
  readonly points: Vec3[]
}

export type WireRunsParams<THolder> = {
  readonly points: readonly Vec3[]
  /** Longest step (metres) between two points the holder is read at: where the holder changes is found within it. */
  readonly step: number
  /** What holds the wire at a point (the part it is fixed on there). */
  readonly holderOf: (point: Vec3) => THolder
}

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** The points of the wire every `step` at most along it, its own points kept. */
function along(points: readonly Vec3[], step: number): Vec3[] {
  const out: Vec3[] = points.length ? [[...points[0]!] as Vec3] : []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step))
    for (let k = 1; k <= steps; k++) out.push(lerp(a, b, k / steps))
  }
  return out
}

/** The runs of a wire by what holds it, in order along it; two runs that follow each other share the point half way between their last and first readings. */
export function wireRuns<THolder>(params: WireRunsParams<THolder>): WireRun<THolder>[] {
  const points = along(params.points, Math.max(1e-3, params.step))
  if (points.length < 2) return []
  const holders = points.map((p) => params.holderOf(p))
  const runs: WireRun<THolder>[] = []
  let current: { holder: THolder; points: Vec3[] } = { holder: holders[0]!, points: [points[0]!] }
  for (let i = 1; i < points.length; i++) {
    if (holders[i] === current.holder) {
      current.points.push(points[i]!)
      continue
    }
    const seam = lerp(points[i - 1]!, points[i]!, 0.5)
    current.points.push(seam)
    runs.push(current)
    current = { holder: holders[i]!, points: [[...seam] as Vec3, points[i]!] }
  }
  runs.push(current)
  return runs
}
