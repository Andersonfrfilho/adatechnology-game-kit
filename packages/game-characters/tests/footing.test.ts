import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

// Owner, 2026-12-28: "virar a câmera agachado ele desliza o corpo": the body turned as a statue, its feet swept over the floor. The feet stay, and step round one at a time.
const FRAME = 1 / 60
/** The ball of a foot this near its lowest is on the floor, metres. */
const ON_FLOOR = 0.006

const bodyOf = (sex: 'male' | 'female') => pure.buildSkeleton(pure.bodyMeasuresOf({ sex, stature: sex === 'male' ? 1.75 : 1.62, age: 30, build: 1, muscularity: 'medium' }))

/** A body standing or crouched, its trunk turned `rate` radians a second for `turning` seconds and then still for one. */
const turned = (sex: 'male' | 'female', crouched: boolean, rate: number, turning: number) => {
  const skeleton = bodyOf(sex)
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), before = pure.createPosedSkeleton(skeleton)
  const footing = pure.createFooting(skeleton)
  const clip = crouched ? pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'crouch_idle')!) : null
  const view = { mode: 'stands', crouched, toward: 0, slant: 0 } as const
  const toes = ['toesL', 'toesR'].map((id) => skeleton.index.get(id)!), chest = skeleton.index.get('thoracic')!
  let yaw = 0
  const was = [[0, 0, 0], [0, 0, 0]]
  const seen = { dragged: 0, fastest: 0, steps: 0, bothUp: 0, chestMoved: 0, past: 0, yawLeft: 0 }
  const up = [false, false]
  const floor = [Infinity, Infinity]
  const frames = Math.round((turning + 1) / FRAME)
  for (let i = 0; i < frames; i++) {
    if (i > 2 && i * FRAME < turning) yaw += rate * FRAME
    if (clip) pure.samplePose(clip, 0, pose)
    else pose.fill(0)
    pure.poseSkeleton(skeleton, pose, posed)
    const frame = { x: 0, z: 0, yaw }
    const lower = footing.step(posed, frame, view, FRAME)
    pose[1] = posed.angles[1]! - lower
    pure.poseSkeleton(skeleton, pose, posed, false)
    before.position.set(posed.position)
    before.orientation.set(posed.orientation)
    footing.lay(pose, posed, frame)
    for (let c = 0; c < 3; c++) seen.chestMoved = Math.max(seen.chestMoved, Math.abs(posed.position[chest * 3 + c]! - before.position[chest * 3 + c]!))
    for (let c = 0; c < 4; c++) seen.chestMoved = Math.max(seen.chestMoved, Math.abs(posed.orientation[chest * 4 + c]! - before.orientation[chest * 4 + c]!))
    for (let k = 0; k < pose.length; k++) {
      if (posed.clamped[k]) seen.past = Math.max(seen.past, Math.abs(pose[k]! - posed.angles[k]!))
    }
    toes.forEach((j, k) => {
      const x = posed.position[j * 3]!, y = posed.position[j * 3 + 1]!, z = posed.position[j * 3 + 2]!
      const now = [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)]
      floor[k] = Math.min(floor[k]!, y)
      const isUp = y > floor[k]! + ON_FLOOR
      if (i > 0) {
        const went = Math.hypot(now[0]! - was[k]![0]!, now[2]! - was[k]![2]!)
        if (!isUp && !up[k]) seen.dragged += went
        else seen.fastest = Math.max(seen.fastest, went / FRAME)
      }
      if (isUp && !up[k]) seen.steps++
      up[k] = isUp
      was[k] = now
    })
    if (up[0] && up[1]) seen.bothUp++
  }
  const heading = (id: string): number => {
    const o = skeleton.index.get(id)! * 4, q = posed.orientation
    return Math.atan2(2 * (q[o + 1]! * q[o + 3]! + q[o]! * q[o + 2]!), 1 - 2 * (q[o]! ** 2 + q[o + 1]! ** 2))
  }
  seen.yawLeft = Math.max(Math.abs(heading('ankleL')), Math.abs(heading('ankleR')), Math.abs(heading('pelvis')))
  return seen
}

describe('the feet under a trunk that turns', () => {
  it.each([
    ['male', false, 1.5],
    ['male', true, 1.5],
    ['male', true, -1.5],
    ['female', false, -1.5],
    ['female', true, 1.5],
    ['male', true, 0.5],
    ['female', false, 3],
  ] as const)('%s, crouched %s, at %f rad/s: they stay on the floor and step round one after the other', (sex, crouched, rate) => {
    const seen = turned(sex, crouched, rate, 2)
    // dragged with the body, each foot goes over the floor by its distance from the middle times the turn: 0.17 m a radian standing, 0.34 crouched
    expect(seen.dragged).toBeLessThan(0.025 * Math.abs(rate) * 2)
    expect(seen.steps).toBeGreaterThanOrEqual(2)
    expect(seen.bothUp).toBe(0)
    expect(seen.fastest).toBeLessThan(5)
    // still again, the body is square to its feet
    expect(seen.yawLeft).toBeLessThan(0.02)
    // nothing above the loin moves by it, and no joint is asked past its range
    expect(seen.chestMoved).toBeLessThan(1e-9)
    expect(seen.past).toBeLessThan(0.1)
  })

  it('leaves a body that does not turn as it is, to the bit', () => {
    const skeleton = bodyOf('male')
    const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), footing = pure.createFooting(skeleton)
    pure.poseSkeleton(skeleton, pose, posed)
    const asPosed = Float64Array.from(posed.position), asked = Float64Array.from(pose)
    for (let i = 0; i < 20; i++) {
      expect(footing.step(posed, { x: 1, z: 2, yaw: 0.7 }, { mode: 'stands', crouched: false, toward: 0, slant: 0 }, FRAME)).toBe(0)
      footing.lay(pose, posed, { x: 1, z: 2, yaw: 0.7 })
    }
    expect(posed.position).toEqual(asPosed)
    expect(pose).toEqual(asked)
  })
})

/** What the arms' part does to the trunk, degrees: the loin bent, the chest turned. */
const LEANS = { flexion: 12, twist: 3 } as const

/** On one knee, the trunk turned `rate` radians a second for `turning` seconds, then still for one. */
const kneltTurn = (sex: 'male' | 'female', clipId: string, knee: 'L' | 'R', rate: number, turning: number) => {
  const skeleton = bodyOf(sex)
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), footing = pure.createFooting(skeleton)
  const clip = pure.compileSequence(skeleton, pure.ground.groundAnimationsOf(skeleton).find((animation) => animation.id === clipId)!)
  const { volume } = pure.ground.groundOf(skeleton)
  const loin = pure.poseSlot(skeleton, 'lumbar', 'flexion'), chestTwist = pure.poseSlot(skeleton, 'thoracic', 'twist')
  const joints = [`knee${knee}`, `toes${knee}`, `toes${knee === 'R' ? 'L' : 'R'}`].map((id) => skeleton.index.get(id)!)
  const seen = { dragged: [0, 0, 0], steps: 0, past: 0, chest: 0 }
  const up = [false, false, false], floor = [0, 0, 0], was = [[0, 0], [0, 0], [0, 0]], chestWas = [0, 0], chest = skeleton.index.get('thoracic')! * 3
  let yaw = 0
  for (let i = 0; i < Math.round((turning + 1) / FRAME); i++) {
    if (i > 2 && i * FRAME < turning) yaw += rate * FRAME
    pure.samplePose(clip, 0, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, clip.sequence as pure.ground.GroundAnimation, 0, posed)
    const frame = { x: 0.3, z: -0.2, yaw }
    footing.step(posed, frame, { mode: 'kneels', crouched: true, toward: 0, slant: 0, knee }, FRAME)
    pose[0] = posed.angles[0]! + footing.shiftX
    pose[1] = posed.angles[1]!
    pose[2] = posed.angles[2]! + footing.shiftZ
    // a long gun leans the trunk and turns it, after the feet are found and before they are laid
    pose[loin] = pose[loin]! + LEANS.flexion
    pose[chestTwist] = pose[chestTwist]! + LEANS.twist
    pure.poseSkeleton(skeleton, pose, posed, false)
    footing.lay(pose, posed, frame)
    for (let k = 0; k < pose.length; k++) if (posed.clamped[k]) seen.past = Math.max(seen.past, Math.abs(pose[k]! - posed.angles[k]!))
    const at = (o: number): [number, number] => [frame.x + posed.position[o]! * Math.cos(yaw) + posed.position[o + 2]! * Math.sin(yaw), frame.z - posed.position[o]! * Math.sin(yaw) + posed.position[o + 2]! * Math.cos(yaw)]
    const now = at(chest)
    if (i > 0) seen.chest = Math.max(seen.chest, Math.hypot(now[0] - chestWas[0]!, now[1] - chestWas[1]!) / FRAME)
    chestWas.splice(0, 2, ...now)
    joints.forEach((j, k) => {
      const y = posed.position[j * 3 + 1]!, spot = at(j * 3)
      if (i === 0) floor[k] = y
      const isUp = y > floor[k]! + 0.004
      if (i > 0 && !isUp && !up[k]) seen.dragged[k]! += Math.hypot(spot[0] - was[k]![0]!, spot[1] - was[k]![1]!)
      if (isUp && !up[k]) seen.steps++
      up[k] = isUp
      was[k] = spot
    })
  }
  return seen
}

describe('a body on one knee under a trunk that turns', () => {
  // Owner, 2026-12-28, with the shotgun: crouched and still, turning the camera slid the whole body: the knee went 0.45 m over the floor a radian
  const CLIPS = [['aim_kneel_held_r', 'R'], ['aim_kneel_seated_r', 'R'], ['aim_kneel_held_l', 'L'], ['aim_kneel_seated_l', 'L']] as const
  it.each((['male', 'female'] as const).flatMap((sex) => CLIPS.map(([clip, knee]) => [sex, clip, knee] as const)))('%s, %s: the knee and the feet stay, and what turns past the loin goes round on the knee', (sex, clip, knee) => {
    for (const rate of [0.4, 0.8, 1.5, 2.5, -0.4, -0.8, -1.5, -2.5]) {
      const turning = 3 / Math.abs(rate), seen = kneltTurn(sex, clip, knee, rate, turning)
      seen.dragged.forEach((metres, k) => expect.soft(metres / 3, `${['the knee', 'the toes behind', 'the front foot'][k]} at ${rate}`).toBeLessThan(0.01))
      expect.soft(seen.steps, `steps at ${rate}`).toBeGreaterThanOrEqual(4)
      // degrees: a leg that reaches as far as it goes is found to a thousandth of its range
      expect.soft(seen.past, `past a joint at ${rate}`).toBeLessThan(0.13)
      expect.soft(seen.chest, `the chest, m/s, at ${rate}`).toBeLessThan(2.1)
    }
  })
})

describe('the way the legs carry a body turned from where it goes', () => {
  const out = { toward: 0, slant: 0 }
  /** Where the legs walk once the hips are there, forwards or backwards, from the way the body goes. */
  const left = (way: number): number => {
    pure.walkOf(way, 0, out)
    pure.walkOf(way, out.toward, out)
    const off = way - out.toward - out.slant
    return Math.abs(off - Math.PI * Math.round(off / Math.PI))
  }

  it('is all of it, ahead, back and to either side of the aim of a bladed stance (54 degrees)', () => {
    for (const aimed of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      expect(left(aimed + 0.94)).toBeLessThan(1e-9)
      expect(Math.abs(out.toward)).toBeLessThanOrEqual(pure.FOOTING.walks)
      expect(Math.abs(out.slant)).toBeLessThanOrEqual(pure.FOOTING.slants)
    }
  })

  it('leaves the rest to a sideways gait near a quarter turn', () => {
    pure.walkOf(Math.PI / 2, 0, out)
    expect(Math.abs(out.slant)).toBeLessThan(1e-9)
  })
})

/** A crouched body walked in place by its gait, `way` radians aside of its trunk, a wall `away` metres from its middle on its left: how deep a foot goes into it, how fast one goes, metres (a second), and the last pose. */
const walkedBeside = (sex: 'male' | 'female', way: number, away: number, isFelt: boolean) => {
  const skeleton = bodyOf(sex)
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton), footing = pure.createFooting(skeleton)
  const clip = pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === 'crouch_walk')!)
  const view = { mode: 'walks' as const, crouched: true, toward: 0, slant: 0, hasRoom: isFelt ? (x: number, _z: number, radius: number) => x + radius <= away : undefined }
  const points = ['L', 'R'].flatMap((side) => [[posed.end, skeleton.index.get(`toes${side}`)! * 3], [posed.position, skeleton.index.get(`ankle${side}`)! * 3]] as const)
  const was = points.map(() => [0, 0])
  let deepest = 0, fastest = 0
  for (let i = 0; i < 180; i++) {
    pure.walkOf(way, footing.turned, view)
    pure.samplePose(clip, (i * FRAME) % clip.sequence.duration, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const frame = { x: 0, z: 0, yaw: 0 }, lower = footing.step(posed, frame, view, FRAME)
    pose[1] = posed.angles[1]! - lower
    pure.poseSkeleton(skeleton, pose, posed, false)
    footing.lay(pose, posed, frame)
    points.forEach(([from, j], k) => {
      const x = from[j]!, z = from[j + 2]!
      deepest = Math.max(deepest, x - away)
      if (i > 0) fastest = Math.max(fastest, Math.hypot(x - was[k]![0]!, z - was[k]![1]!) / FRAME)
      was[k] = [x, z]
    })
  }
  return { deepest, fastest, pose }
}

describe('the feet of a gait beside a wall', () => {
  it.each([['male', 0.9], ['female', 0.9], ['male', -2.4], ['female', -2.4]] as const)('%s, walking %f rad aside of its trunk: no foot goes into it', (sex, way) => {
    const blind = walkedBeside(sex, way, 0.31, false), felt = walkedBeside(sex, way, 0.31, true)
    expect(blind.deepest, 'the wall is in the way of the stride').toBeGreaterThan(0.01)
    expect(felt.deepest).toBeLessThan(0.001)
    expect(felt.fastest, 'and none jumps').toBeLessThan(blind.fastest * 1.5)
  })

  it('leaves the gait as it is where there is room, to the bit', () => {
    expect(walkedBeside('male', 0.9, 5, true).pose).toEqual(walkedBeside('male', 0.9, 5, false).pose)
  })
})
