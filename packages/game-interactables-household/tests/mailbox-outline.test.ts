// Seen from the front, a mailbox is its box: nothing of it shows outside the outline of the box (docs/checklist-ajustes.md §10.7). The post mailbox (the
// arched one of the us region) closed its arch with a whole disc round the spring line, which hung under the floor of the box; its flap was a square up to
// the top of the arch, its roof facets stood out of the walls and its liner came out through the roof: from the front and from below the box read as an
// ellipse. Every region's mailbox is measured, every piece drawn closed (the flap shut), except the post, its foot and the arm under the box, and the flag
// on its side.
import type { Vec3 } from '@adatechnology/game-interactables'
import type { Primitive } from '@adatechnology/game-props3d'
import { describe, expect, it } from 'vitest'

import { archEndBoards } from '../src/builders/yard'
import { cornersOf } from '../src'
import { build, REGIONS } from './helpers'

/** The floor and the walls of the box are this thick, metres. */
const SHEET = 0.012
/** Measuring slack, metres. */
const SLACK = 0.0005
/** The pieces are drawn to the millimetre (`round3`): a corner on the arch may be this far out of it. */
const ROUNDING = 0.001

type Box = Extract<Primitive, { kind: 'box' }>

/** The corners of every closed piece of the mailbox of `region` but the post, its foot, the arm and the flag, and the box's floor and walls. */
const mailboxOf = (region: string) => {
  const { rec } = build('mailbox', {}, region)
  const statics = rec.primitives
  const floor = statics.find((p): p is Box => p.kind === 'box' && p.material === 'metal' && Math.abs(p.h - SHEET) < 1e-6 && p.w > 0.2)!
  const by = floor.y
  const half = floor.w / 2
  const walls = statics.filter((p): p is Box => p.kind === 'box' && p.material === 'metal' && Math.abs(p.w - SHEET) < 1e-6 && Math.abs(Math.abs(p.x) - (half - SHEET / 2)) < 1e-4)
  const wallTop = Math.max(...walls.map((p) => p.y + p.h))
  const points: { piece: string; at: Vec3 }[] = []
  for (const p of statics) {
    const corners = cornersOf(p)
    if (corners.every((c) => c[1] <= by + 1e-6)) continue // post, foot, arm
    for (const at of corners) points.push({ piece: `${p.kind} ${p.color.toString(16)}`, at })
  }
  for (const part of Object.values(rec.parts)) {
    if (part.id === 'flag') continue
    for (const p of part.primitives) for (const c of cornersOf(p)) points.push({ piece: `${part.id} ${p.kind}`, at: [c[0] + part.pivot[0], c[1] + part.pivot[1], c[2] + part.pivot[2]] })
  }
  return { by, half, wallTop, points, arched: points.some(({ at }) => at[1] > wallTop + 0.03) }
}

describe.each(REGIONS)('the mailbox of the %s region, seen from the front', (region) => {
  it('shows nothing under the floor of its box nor out of its sides', () => {
    const { by, half, points } = mailboxOf(region)
    const under = points.filter(({ at }) => at[1] < by - SLACK)
    // the flat roof overhangs the walls by a centimetre
    const out = points.filter(({ at }) => Math.abs(at[0]) > half + 0.01 + SLACK)
    console.log(`MAILBOX ${region}: ${under.length} corners under the floor (lowest ${Math.min(...points.map(({ at }) => at[1] - by)).toFixed(3)} m), ${out.length} out of the sides`)
    expect(under.map(({ piece }) => piece), 'under the floor of the box').toEqual([])
    expect(out.map(({ piece }) => piece), 'out of the sides of the box').toEqual([])
  })

  it('over its walls, keeps inside the arch of its roof', () => {
    const { half, wallTop, points, arched } = mailboxOf(region)
    if (!arched) return
    const out = points.filter(({ at }) => at[1] > wallTop + SLACK && Math.hypot(at[0], at[1] - wallTop) > half + ROUNDING)
    const worst = Math.max(...points.filter(({ at }) => at[1] > wallTop).map(({ at }) => Math.hypot(at[0], at[1] - wallTop) - half))
    console.log(`MAILBOX ${region} arch: ${out.length} corners out of the arch (worst ${(worst * 1000).toFixed(1)} mm out): ${[...new Set(out.map(({ piece }) => piece))].join(', ')}`)
    expect([...new Set(out.map(({ piece }) => piece))], 'out of the arch').toEqual([])
  })
})

describe('the boards that close the end of an arch', () => {
  it('cover the inside of the arch and keep within its outside', () => {
    const outer = 0.13 * Math.cos(Math.PI / 12)
    const inner = outer - SHEET
    const boards = archEndBoards(outer, inner, 6)
    expect(boards[0]![0]).toBe(0)
    expect(boards.at(-1)![1]).toBeGreaterThanOrEqual(inner)
    for (let k = 1; k < boards.length; k++) expect(boards[k]![0]).toBe(boards[k - 1]![1])
    // within the outside: the top corners of each board stand on or inside the circle through the arch's corners
    for (const [, top, width] of boards) expect(Math.hypot(width, top)).toBeLessThanOrEqual(0.13 + 1e-9)
  })
})
