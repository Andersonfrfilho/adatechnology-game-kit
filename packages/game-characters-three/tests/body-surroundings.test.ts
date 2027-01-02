import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { createBodySurroundings } from '../src/runtime/body-surroundings'
import type { StandingBox } from '../src/runtime/body-surroundings'

const body = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1 }))
const WHOLE = { armL: false, armR: false, legL: false, legR: false }
/** A wall 20 cm thick across the z axis, in stretches of half a metre as the stage says it. */
const wallAt = (z: number, height = 2.6, turned = false): StandingBox[] =>
  Array.from({ length: 8 }, (_, n) => {
    const [a, b] = [-2 + n * 0.5, -1.5 + n * 0.5]
    return { rect: turned ? [z - 0.1, a, z + 0.1, b] as const : [a, z - 0.1, b, z + 0.1] as const, height }
  })
/** On its back, its head `ahead` of its middle, the arms out. */
const lying = (() => {
  const posed = pure.createPosedSkeleton(body)
  const angles = pure.ground.declaredPose(body, { 'pelvis.flexion': 90, 'shoulderL.abduction': 80, 'shoulderR.abduction': 80 })
  pure.poseSkeleton(body, angles, posed, true)
  const pose = pure.mixablePoseOf(body, posed)
  const low = Math.min(...Array.from({ length: body.count }, (_, n) => pose.position[n * 3 + 1]!))
  const middle = pose.position[body.index.get('pelvis')! * 3 + 2]!
  for (let n = 0; n < body.count; n++) {
    pose.position[n * 3 + 1] = pose.position[n * 3 + 1]! - low + 0.06
    pose.position[n * 3 + 2] = pose.position[n * 3 + 2]! - middle
  }
  return pose
})()
const spotsOf = (x: number, z: number, yaw: number): readonly (readonly [number, number, number])[] =>
  Array.from({ length: body.count }, (_, n) => {
    const [px, py, pz] = [0, 1, 2].map((k) => lying.position[n * 3 + k]!) as [number, number, number]
    return [x + Math.cos(yaw) * px + Math.sin(yaw) * pz, py, z - Math.sin(yaw) * px + Math.cos(yaw) * pz]
  })
const settled = (walls: StandingBox[], z: number, yaw: number, x = 0) => {
  const round = createBodySurroundings({ walls: () => walls })
  const steps: number[] = []
  let was = { x, y: 0, z, yaw }
  for (let frame = 0; frame < 120; frame++) {
    const place = { x, y: 0, z, yaw }
    round.move(1, place)
    steps.push(Math.hypot(place.x - was.x, place.z - was.z))
    was = place
    round.look(1, body, lying, { x, y: 0, z, yaw }, x, z, WHOLE, true, 1 / 60, frame)
  }
  return { round, place: was, most: Math.max(...steps) }
}

describe('a body that lies by a wall', () => {
  for (const turned of [false, true]) {
    it(`has no part in it nor through it, whichever way it fell (${turned ? 'a wall along z' : 'a wall along x'})`, () => {
      for (const side of [1, -1]) {
        for (let turn = 0; turn < 12; turn++) {
          const yaw = (turn / 12) * Math.PI * 2
          // its middle where the crowd lets it stand: 35 cm off the middle of the wall
          const [x, z] = turned ? [side * 0.35, 0] : [0, side * 0.35]
          const { place, most } = settled(wallAt(0, 2.6, turned), z, yaw, x)
          for (const spot of spotsOf(place.x, place.z, yaw)) expect(side * (turned ? spot[0] : spot[2])).toBeGreaterThan(0.1)
          // pushed off as it falls, never at a jump
          expect(most).toBeLessThan(0.05)
        }
      }
    })
  }
  it('drawn from another place than its middle, is looked at where it is drawn and kept on the side its middle is on', () => {
    const walls = wallAt(0)
    const round = createBodySurroundings({ walls: () => walls })
    // it fell to its middle from 65 cm away, beyond the wall
    const away = 0.65
    const fallen = pure.createMixablePose(body)
    fallen.position.set(lying.position)
    for (let n = 0; n < body.count; n++) fallen.position[n * 3 + 2] = fallen.position[n * 3 + 2]! + away
    const from = { x: 0, y: 0, z: 0.35 - away, yaw: 0 }
    for (let frame = 0; frame < 120; frame++) round.look(1, body, fallen, from, 0, 0.35, WHOLE, true, 1 / 60, frame)
    const place = { ...from }
    round.move(1, place)
    for (const spot of spotsOf(place.x, place.z + away, 0)) expect(spot[2]).toBeGreaterThan(0.1)
  })
  it('stays where it fell when nothing of it gets there', () => {
    expect(settled(wallAt(3), 0, 0).place).toMatchObject({ x: 0, z: 0 })
  })
  it('goes back to its own place once nothing keeps it off', () => {
    const { round } = settled(wallAt(0), 0.35, Math.PI)
    for (let frame = 0; frame < 120; frame++) round.look(1, body, lying, { x: 0, y: 0, z: 0.35, yaw: Math.PI }, 0, 0.35, WHOLE, false, 1 / 60, frame)
    const place = { x: 0, y: 0, z: 0.35, yaw: 0 }
    expect(round.move(1, place)).toBe(false)
    expect(place.z).toBe(0.35)
  })
})

it('each part of it lies on what is under it: a slab at the foot of a wall lifts the arm that is on it and not the others', () => {
  const HIGH = 0.06
  const round = createBodySurroundings({ groundAt: (x) => (x > 0.3 ? HIGH : 0) })
  const into = pure.createMixablePose(body)
  const copy = (from: pure.MixablePose, to: pure.MixablePose): void => {
    to.position.set(from.position)
    to.orientation.set(from.orientation)
  }
  // with its hands on the floor
  const flat = pure.createMixablePose(body)
  copy(lying, flat)
  const over = flat.position[body.index.get('wristL')! * 3 + 1]! - 0.05
  for (let n = 0; n < body.count; n++) flat.position[n * 3 + 1] = flat.position[n * 3 + 1]! - over
  const laid = round.settle(body, flat, { x: 0, y: 0, z: 0, yaw: 0 }, into, copy)
  const rise = (joint: string): number => laid.position[body.index.get(joint)! * 3 + 1]! - flat.position[body.index.get(joint)! * 3 + 1]!
  expect(rise('wristL')).toBeGreaterThan(0.02)
  expect(rise('wristL')).toBeLessThanOrEqual(HIGH + 1e-6)
  expect(rise('indexDIPL')).toBeCloseTo(rise('wristL'), 5)
  for (const joint of ['wristR', 'pelvis', 'head', 'ankleL']) expect(rise(joint)).toBeCloseTo(0, 5)
})
