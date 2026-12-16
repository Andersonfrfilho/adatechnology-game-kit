/**
 * The hands' path of a blow is solved in the chest's frame, inside the arms' shells (specs/golpe-na-mira-design.md §2.4 rev. 3, §10.2): the working grip swings about the arc's
 * centre while the support hand slides on the haft, so neither grip ever leaves its arm's reach; the tool clears the head and the trunk; the impact is the decided pose; the turn
 * the hands and the wrist add to the trunk's never passes the stroke's; a view (the first person's) keeps the hands of the windup in it. Its allocation: strike-hand-path-alloc.test.ts.
 * The body here is synthetic: two sphere shells 0.34 m apart, a head sphere and a torso capsule, chest-local (x right, y up, -z forward).
 */
import { describe, expect, it } from 'vitest'

import type { ArmShell, Vec3 } from '@adatechnology/game-contracts'

import { createHandPath, handPathPointsInto, solveHandPath } from '../src'
import type { HandPathPlane } from '../src'
import { EXACT, HALF_WIDTH, HEAD, LEFT, RIGHT, SLIDE, TORSO, TRUNK_SHARE, cases, dot, fullReach, inputOf, length, minus, plus, unit } from './support/hand-path-body'

/** The impact to a millimetre. */
const IMPACT_WITHIN = 0.001

const segmentPoint = (from: Vec3, to: Vec3, point: Vec3): number => {
  const way = minus(to, from)
  const k = Math.max(0, Math.min(1, dot(minus(point, from), way) / dot(way, way)))
  return length(minus(point, plus(from, way, k)))
}
const segmentSegment = (a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): number => {
  let best = Infinity
  // dense enough for a check: the closest pair of two short segments to a tenth of a millimetre
  for (let i = 0; i <= 400; i++) best = Math.min(best, segmentPoint(b0, b1, plus(a0, minus(a1, a0), i / 400)))
  return best
}

const points = { grip: [0, 0, 0] as Vec3, support: [0, 0, 0] as Vec3, tool: [0, 0, 0] as Vec3 }

const inShell = (grip: Vec3, shell: ArmShell): boolean => {
  const distance = length(minus(grip, shell.joint))
  return distance >= shell.near - EXACT && distance <= shell.far + EXACT
}

describe('the hands of a blow travel inside the arms', () => {
  it('reaches: every family at level, high and low has a full-reach impact both arms land', () => {
    const path = createHandPath()
    for (const each of cases) expect(fullReach(each, path), each.name).toBeGreaterThan(0.3)
  })

  for (const each of cases) {
    it(`${each.name}: every sample's grips are in their shells, the tool clears the head and the trunk, the impact is the decided pose, the turn never passes the stroke's`, () => {
      const path = createHandPath()
      const rho = fullReach(each, path)
      const input = inputOf(each, rho)
      solveHandPath(input, path)
      expect(path.reached).toBe(true)
      expect(path.samples.length).toBeGreaterThan(20)
      for (const sample of path.samples) {
        handPathPointsInto(sample, points)
        const label = `${sample.section} ${sample.share.toFixed(2)}`
        expect(inShell(points.grip, RIGHT), `${label}: working grip ${length(minus(points.grip, RIGHT.joint)).toFixed(4)} m from its shoulder`).toBe(true)
        if (each.twoHands) {
          expect(inShell(points.support, LEFT), `${label}: support grip ${length(minus(points.support, LEFT.joint)).toFixed(4)} m from its shoulder`).toBe(true)
          expect(sample.slide, `${label}: support on the haft`).toBeGreaterThanOrEqual(SLIDE.min - EXACT)
          expect(sample.slide).toBeLessThanOrEqual(SLIDE.max + EXACT)
        }
        const butt = plus(points.grip, points.tool, -0.05)
        const tip = plus(points.grip, points.tool, each.toolLength)
        expect(segmentPoint(butt, tip, HEAD.centre) - HEAD.radius - HALF_WIDTH, `${label}: tool clear of the head`).toBeGreaterThan(-1e-4)
        expect(segmentSegment(butt, tip, TORSO.from, TORSO.to) - TORSO.radius - HALF_WIDTH, `${label}: tool clear of the trunk`).toBeGreaterThan(-1e-4)
      }
      const impact = path.samples.find((sample) => sample.section === 'strike' && sample.share === 1)
      expect(impact, 'an impact sample').toBeDefined()
      handPathPointsInto(impact!, points)
      expect(length(minus(points.grip, input.impact.grip)), 'impact grip').toBeLessThan(IMPACT_WITHIN)
      expect(length(minus(points.tool, input.impact.tool)), 'impact tool').toBeLessThan(IMPACT_WITHIN)
      expect(path.turnEffective).toBeLessThanOrEqual(input.turn.windUp + EXACT)
      expect(path.turnEffective).toBeGreaterThanOrEqual(0)
    })
  }

  it('with a view (the first person), every windup sample keeps the working hand in it', () => {
    // a view straight ahead from between the eyes: ±35° each way, not behind the face
    const half = 0.6
    const view: HandPathPlane[] = [
      { normal: [Math.cos(half), 0, -Math.sin(half)], offset: 0 },
      { normal: [-Math.cos(half), 0, -Math.sin(half)], offset: 0 },
      { normal: [0, Math.cos(half), -Math.sin(half)], offset: -0.25 * Math.cos(half) },
      { normal: [0, -Math.cos(half), -Math.sin(half)], offset: 0.25 * Math.cos(half) },
    ]
    const inside = (point: Vec3): boolean => view.every((plane) => dot(plane.normal, point) + plane.offset >= -EXACT)
    const path = createHandPath()
    let checked = 0
    for (const each of cases) {
      const rho = fullReach(each, path)
      const input = { ...inputOf(each, rho, view), rest: { grip: [0.12, 0, -0.45] as Vec3, tool: unit([0, 0.7, -0.7]) } }
      // the impact is the decision's, the same in both cameras: a blow aimed below the view lands out of it, and only its windup is the solver's to keep in
      if (!inside(input.impact.grip)) continue
      checked++
      solveHandPath(input, path)
      for (const sample of path.samples) {
        if (sample.section !== 'windup') continue
        handPathPointsInto(sample, points)
        expect(inside(points.grip), `${each.name} windup ${sample.share.toFixed(2)}: hand at ${points.grip.map((x) => x.toFixed(3)).join(',')}`).toBe(true)
      }
    }
    expect(checked, 'level and high blows of every family land in the view').toBeGreaterThanOrEqual(14)
  })

  it("the arms swing the tool: the hands' turn keeps at least the arm's measured share of the stroke's, whatever the trunk turns", () => {
    // the stroke's turn is measured in the frame of the view (`attack-strokes-measured.test.ts` of game-weapons-three): the arm's sweep and the wrist's lag, no trunk in it. The table
    // is solved in the chest's frame, which the trunk carries: the trunk's turn comes on top and takes none of the hands' (specs/golpe-na-mira-design.md §12.4)
    const path = createHandPath()
    const short: string[] = []
    for (const each of cases) {
      const stroke = each.attack.stroke
      if (stroke.path === 'thrust') continue
      solveHandPath(inputOf(each, fullReach(each, path)), path)
      const least = stroke.windUpTurn - stroke.wristLag
      if (path.handsTurn < least - EXACT) short.push(`${each.name} ${path.handsTurn.toFixed(3)} < ${least.toFixed(3)}`)
    }
    expect(short, 'swings whose hands turn less than the arm does').toEqual([])
  })

  it("the follow-through is the arms' too: the trunk's turn after the impact takes none of it", () => {
    // `followTurn` is measured in the view's frame like the strike's turn; the trunk that turns on past the impact carries the chest's frame and adds to it in the world
    const path = createHandPath()
    const taken: string[] = []
    for (const each of cases) {
      if (each.attack.stroke.path === 'thrust') continue
      const input = inputOf(each, fullReach(each, path))
      const alone = solveHandPath(input, path).followTurn
      const turned = solveHandPath({ ...input, turn: { ...input.turn, trunkFollow: TRUNK_SHARE * input.turn.follow } }, path).followTurn
      if (Math.abs(turned - alone) > EXACT) taken.push(`${each.name} ${alone.toFixed(3)} → ${turned.toFixed(3)}`)
    }
    expect(taken, 'swings whose follow-through the trunk took').toEqual([])
  })

  it("the chord is measured from where the trunk's trials put the strike's start (`trunkMotion`), not from a turn about the centre", () => {
    // the trunk's motion as a turn about `axis` through `centre` by `angle`: p' = R p + (centre − R centre)
    const motionOf = (axis: Vec3, centre: Vec3, angle: number): { turn: [number, number, number, number]; shift: Vec3 } => {
      const half = Math.sin(angle / 2)
      const turn: [number, number, number, number] = [axis[0] * half, axis[1] * half, axis[2] * half, Math.cos(angle / 2)]
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const along = dot(axis, centre) * (1 - cos)
      const turned: Vec3 = [
        centre[0] * cos + (axis[1] * centre[2] - axis[2] * centre[1]) * sin + axis[0] * along,
        centre[1] * cos + (axis[2] * centre[0] - axis[0] * centre[2]) * sin + axis[1] * along,
        centre[2] * cos + (axis[0] * centre[1] - axis[1] * centre[0]) * sin + axis[2] * along,
      ]
      return { turn, shift: minus(centre, turned) }
    }
    const path = createHandPath()
    let differed = 0
    for (const each of cases) {
      if (each.attack.stroke.path === 'thrust') continue
      const input = inputOf(each, fullReach(each, path))
      const told = solveHandPath(input, path).turnEffective
      // the trunk's trials saying what the old count assumed give the same path
      const same = solveHandPath({ ...input, trunkMotion: motionOf([...input.axis], [...input.centre], input.turn.trunk) }, path).turnEffective
      expect(same, `${each.name}: a trunk turned by its own turn about the centre`).toBeCloseTo(told, 9)
      // a trunk that had turned the other way at the strike's start puts it ahead of the impact: the chord no longer leads, and the hands' turn is what pays for it
      const against = solveHandPath({ ...input, trunkMotion: motionOf([...input.axis], [...input.centre], -2 * input.turn.trunk - 1) }, path).turnEffective
      if (Math.abs(against - told) > 1e-6) differed++
    }
    expect(differed, 'swings whose turn the trunk turned against changes').toBeGreaterThanOrEqual(10)
  })

})
