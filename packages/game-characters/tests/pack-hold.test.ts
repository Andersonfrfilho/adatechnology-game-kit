import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { skeleton as pure } from '../src/index'

const bodyOf = (stature: number, sex: 'male' | 'female'): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1 }))
const [tall, middle, short] = [bodyOf(1.88, 'male'), bodyOf(1.76, 'male'), bodyOf(1.6, 'female')]

type Drawn = { readonly pose: Float64Array; readonly skeleton: pure.Skeleton; readonly place: readonly [number, number, number]; readonly isLow: boolean; readonly color: string }
/** Stick figures of all of them, from the front, a side and above: `SHOW=<file.svg>`. */
const draw = (rows: readonly (readonly Drawn[])[], file: string): void => {
  const views = [([x, y]: number[]) => [-x!, -y!], ([, y, z]: number[]) => [z!, -y!], ([x, , z]: number[]) => [-x!, z! - 1]] as const
  const lines = rows.flatMap((bodies, row) => bodies.flatMap(({ pose, skeleton, place: [left, ahead, yaw], isLow, color }) => {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, posed, !isLow)
    const low = isLow ? Math.min(...[...skeleton.index.values()].map((n) => posed.end[n * 3 + 1]!)) - 0.04 : 0
    const at = (from: ArrayLike<number>, n: number): number[] => {
      const [x, y, z] = [from[n * 3]!, from[n * 3 + 1]! - low, from[n * 3 + 2]!]
      return [left + Math.cos(yaw) * x + Math.sin(yaw) * z, y, ahead - Math.sin(yaw) * x + Math.cos(yaw) * z]
    }
    return views.flatMap((view, v) => [...skeleton.index.values()].map((n) => {
      const [[a, b], [c, d]] = [view(at(posed.position, n)), view(at(posed.end, n))] as [number[], number[]]
      const [ox, oy] = [180 + v * 360, 320 + row * 350]
      return `<line x1="${ox + a! * 160}" y1="${oy + b! * 160}" x2="${ox + c! * 160}" y2="${oy + d! * 160}" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`
    }))
  }))
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${rows.length * 350}"><rect width="100%" height="100%" fill="#fff"/>${lines.join('')}</svg>`)
}

describe('a pack that has hold of one on its feet', () => {
  const kinds = [middle, tall, short, middle]
  const rows: Drawn[][] = []
  for (const count of [2, 3, 4]) {
    it(`${count} of them: each mouth on its own part, no face in the body, none in another`, () => {
      const pose = pure.packPoseOf(middle, count)
      const bodies: Drawn[] = [{ pose, skeleton: middle, place: [0, 0, 0], isLow: false, color: '#c22' }]
      const holds = Array.from({ length: count }, (_, seat) => {
        const started = performance.now()
        const hold = pure.packHoldOf(kinds[seat]!, middle, seat, count, pose)
        if (process.env.SHOW) console.log(count, hold.site, hold.side, 'miss', (hold.misses * 100).toFixed(1), 'heads', (hold.heads * 100).toFixed(1), 'at', hold.left.toFixed(2), hold.ahead.toFixed(2), `${(performance.now() - started).toFixed(0)} ms`)
        bodies.push({ pose: hold.biter, skeleton: kinds[seat]!, place: [hold.left, hold.ahead, hold.yaw], isLow: hold.isLow, color: ['#26a', '#283', '#a60', '#606'][seat]! })
        return hold
      })
      rows.push(bodies)
      if (process.env.SHOW) draw(rows, process.env.SHOW)
      for (const hold of holds) {
        expect(hold.misses).toBeLessThan(0.02)
        expect(hold.heads).toBeLessThan(0.015)
        expect(hold.victim).toEqual(pose)
      }
      for (const [n, a] of holds.entries()) for (const b of holds.slice(n + 1)) expect(Math.hypot(a.left - b.left, a.ahead - b.ahead)).toBeGreaterThan(0.38)
    })
  }
})
