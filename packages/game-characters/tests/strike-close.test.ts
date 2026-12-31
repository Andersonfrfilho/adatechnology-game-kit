import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ sex: 'male', stature: 1.75, age: 30, build: 1 }))
const poseOf = (angles: Readonly<Record<string, number>>): Float64Array => {
  const pose = pure.createPose(skeleton)
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    pose[pure.poseSlot(skeleton, joint, axis)] = value
  }
  return pose
}

describe('a blow thrown short', () => {
  it('is its clip with room, short with none, and goes from one to the other with no step', () => {
    expect(pure.shortShareOf(1)).toBe(0)
    expect(pure.shortShareOf(0.3)).toBe(1)
    expect(pure.shortForceOf(1)).toBe(1)
    expect(pure.shortForceOf(0)).toBeCloseTo(pure.CLOSE_STRIKE_DEFAULTS.shortForce)
    for (let room = 0; room < 1.2; room += 0.01) {
      expect(pure.shortShareOf(room) - pure.shortShareOf(room + 0.01)).toBeGreaterThanOrEqual(0)
      expect(pure.shortShareOf(room) - pure.shortShareOf(room + 0.01)).toBeLessThan(0.07)
      expect(pure.shortForceOf(room + 0.01) - pure.shortForceOf(room)).toBeLessThan(0.01)
    }
  })
})

describe('the clearance of the arms', () => {
  const straight = poseOf({ 'shoulderL.flexion': 90, 'elbowL.flexion': 10 })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  const other = (z: number): pure.ClearanceBody => ({ skeleton, posed, x: 0.15, y: 0, z, yaw: Math.PI, arms: false })
  const depthOf = (pose: Float64Array, body: pure.ClearanceBody): number => {
    const mine = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, pose, mine)
    const shell = pure.interaction.bodyShellOf(skeleton)
    return Math.max(...['elbowL', 'wristL', 'middleMCPL', 'indexDIPL'].map((id) => {
      const j = skeleton.index.get(id)! * 3
      return pure.interaction.depthIn(shell, body.posed, body.x - mine.position[j]!, mine.position[j + 1]!, body.z - mine.position[j + 2]!, { torso: true, head: true }, 0)
    }))
  }

  it('bends an arm asked through a body until it is out of it', () => {
    const body = other(0.5)
    const pose = straight.slice()
    expect(depthOf(pose, body)).toBeGreaterThan(0.02)
    const clearance = pure.createArmClearance(skeleton)
    for (let frame = 0; frame < 6; frame++) {
      pose.set(straight)
      clearance.clear(pose, true, { x: 0, z: 0, yaw: 0 }, [body], 1, 'L', 1 / 60)
    }
    expect(depthOf(pose, body)).toBeLessThan(0.005)
    expect(pose[pure.poseSlot(skeleton, 'elbowL', 'flexion')]!).toBeGreaterThan(40)
  })

  it.each([60, 30])('no hand leaps, whatever the arm is drawn back and folded for: one speed at %i frames a second', (fps) => {
    // a body that is there from one frame to the next, and then is not
    const clearance = pure.createArmClearance(skeleton)
    const pose = straight.slice()
    const at = { x: 0, z: 0, yaw: 0 }
    clearance.clear(pose, true, at, [], 0, 'L', 1 / fps)
    let last = clearance.knuckleOf('L').slice()
    let fastest = 0
    let held = false
    for (let frame = 0; frame < 2 * fps; frame++) {
      pose.set(straight)
      clearance.clear(pose, true, at, [other(0.4)], frame < fps ? 1 : 0, 'L', 1 / fps)
      const now = clearance.knuckleOf('L').slice()
      fastest = Math.max(fastest, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)) * fps)
      last = now
      if (frame === fps - 1) {
        expect(depthOf(pose, other(0.4))).toBeLessThan(0.005)
        held = clearance.holding
      }
    }
    expect(fastest).toBeLessThanOrEqual(pure.CLOSE_STRIKE_DEFAULTS.handSpeed + 1e-6)
    // held while it was there, and let go after
    expect(held).toBe(true)
    expect(clearance.holding).toBe(false)
    expect(pose[pure.poseSlot(skeleton, 'elbowL', 'flexion')]!).toBeCloseTo(10, 6)
  })

  it('leaves an arm that enters nothing as it was', () => {
    const pose = straight.slice()
    expect(pure.createArmClearance(skeleton).clear(pose, true, { x: 0, z: 0, yaw: 0 }, [other(1.4)], 1, 'L', 1 / 60)).toBe(0)
    expect([...pose]).toEqual([...straight])
  })
})

describe('the second hand of a shove at somebody whose arms are before the chest', () => {
  // both arms of the player ahead, the forearms of the other across the way of the left one
  const ahead = poseOf({ 'shoulderL.flexion': 70, 'elbowL.flexion': 20, 'shoulderR.flexion': 70, 'elbowR.flexion': 20 })
  const crossed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, poseOf({ 'shoulderL.flexion': 60, 'elbowL.flexion': 100, 'shoulderR.flexion': 60, 'elbowR.flexion': 100 }), crossed, true)
  const them: pure.ClearanceBody = { skeleton, posed: crossed, x: 0, y: 0, z: 0.85, yaw: Math.PI, arms: true }
  const mine = pure.createPosedSkeleton(skeleton)
  const inArms = (pose: Float64Array): number => {
    pure.poseSkeleton(skeleton, pose, mine, true)
    return Math.max(...['wristL', 'indexMCPL', 'middleMCPL', 'littleMCPL', 'indexDIPL', 'middleDIPL'].map((id) => {
      const j = skeleton.index.get(id)! * 3
      return pure.interaction.depthIn(pure.interaction.bodyShellOf(skeleton), crossed, them.x - mine.position[j]!, mine.position[j + 1]!, them.z - mine.position[j + 2]!, { arms: true }, 0)
    }))
  }

  it.each([30, 60, 120])('presses on them no deeper than the arm gives, and is taken out little by little once the shove is over (%i fps)', (fps) => {
    const clearance = pure.createArmClearance(skeleton)
    const pose = ahead.slice()
    const at = { x: 0, z: 0, yaw: 0 }
    const go = (both: boolean, contactIn?: number): Float64Array => {
      pose.set(ahead)
      clearance.clear(pose, true, at, [them], 1, 'R', 1 / fps, contactIn, both)
      return clearance.knuckleOf('L').slice()
    }
    expect(inArms(ahead)).toBeGreaterThan(0)
    let last = go(true, 0.3)
    for (let frame = 1; frame <= 0.3 * fps; frame++) last = go(true, 0.3 - frame / fps)
    expect(inArms(pose)).toBeLessThanOrEqual(0.035)
    // farther ahead than a hand that only gives way to them
    const giving = pure.createArmClearance(skeleton)
    for (let frame = 0; frame <= 0.3 * fps; frame++) giving.clear(ahead.slice(), true, at, [them], 1, 'R', 1 / fps)
    expect(last[2]!).toBeGreaterThan(giving.knuckleOf('L')[2]! + 0.002)
    const pressed = last
    let fastest = 0
    for (let frame = 0; frame < fps; frame++) {
      const now = go(false)
      fastest = Math.max(fastest, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)) * fps)
      last = now
    }
    // out of them in the end, and never at the ceiling of the hand's speed
    expect(inArms(pose)).toBe(0)
    expect(Math.hypot(...[0, 1, 2].map((c) => last[c]! - pressed[c]!))).toBeGreaterThan(0.002)
    expect(fastest).toBeLessThan(pure.CLOSE_STRIKE_DEFAULTS.handSpeed / 2)
  })
})

describe('a shove through the arms of who it is given to', () => {
  type Arms = Readonly<Record<string, number>>
  const both = (angles: Arms): Float64Array => poseOf(Object.fromEntries(Object.entries(angles).flatMap(([name, value]) => (name.startsWith('thoracic') ? [[name, value]] : ['L', 'R'].map((side) => [name.replace('.', `${side}.`), value])))))
  const guard = both({ 'shoulder.flexion': 20, 'elbow.flexion': 120 })
  const ahead: Arms = { 'shoulder.flexion': 70, 'elbow.flexion': 20 }
  const at = { x: 0, z: 0, yaw: 0 }
  const them = (angles: Arms, z: number, x = 0): pure.ClearanceBody => {
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, both(angles), posed, true)
    return { skeleton, posed, x, y: 0, z, yaw: Math.PI, arms: true }
  }
  /** A shove led by the right hand, from the guard to `to` in 0.3 s and held there 0.1 s more; `each` is told the pose of every frame. `strikes`: the left hand strikes too, or only gives way. */
  const shove = (to: Float64Array, body: pure.ClearanceBody, fps: number, each?: (pose: Float64Array) => void, strikes = true): pure.ArmClearance => {
    const clearance = pure.createArmClearance(skeleton)
    const pose = guard.slice()
    for (let frame = 0; frame <= Math.round(0.4 * fps); frame++) {
      const share = Math.min(1, frame / fps / 0.3)
      for (let s = 0; s < pose.length; s++) pose[s] = guard[s]! + (to[s]! - guard[s]!) * share
      clearance.clear(pose, true, at, [body], 1, 'R', 1 / fps, 0.3 - frame / fps, strikes)
      each?.(pose)
    }
    return clearance
  }
  /** How fast the hand that gives way (the one that is not `first`) goes at most in the second after the shove, metres a second. */
  const fastestAfter = (clearance: pure.ArmClearance, to: Float64Array, body: pure.ClearanceBody, first: 'L' | 'R', fps: number, contactIn?: number): number => {
    const gives = first === 'L' ? 'R' : 'L'
    let last = clearance.knuckleOf(gives).slice()
    let fastest = 0
    for (let frame = 0; frame < fps; frame++) {
      clearance.clear(to.slice(), true, at, [body], 1, first, 1 / fps, contactIn === undefined ? undefined : contactIn - frame / fps)
      const now = clearance.knuckleOf(gives).slice()
      fastest = Math.max(fastest, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)) * fps)
      last = now
    }
    return fastest
  }

  /** How near the fingers of the left hand come to the axes of their hands in a shove (a share of the two radii), and how many times one is on the other side of an axis from one frame to the next. */
  const handsMet = (body: pure.ClearanceBody, strikes: boolean): { nearest: number; through: number } => {
    const { hand } = skeleton.measures.sections
    const radii = hand.thickness / 2 + hand.fingerBreadth / 2
    const mine = pure.createPosedSkeleton(skeleton)
    const joint = (posed: pure.PosedSkeleton, id: string): number[] => [...posed.position.slice(skeleton.index.get(id)! * 3, skeleton.index.get(id)! * 3 + 3)]
    // (it faces this body: turned half round)
    const theirs = (id: string): number[] => joint(body.posed, id).map((v, c) => (c === 1 ? v : (c === 0 ? body.x : body.z) - v))
    const before = new Map<string, number[]>()
    let nearest = Infinity
    let through = 0
    shove(both(ahead), body, 60, (pose) => {
      pure.poseSkeleton(skeleton, pose, mine, true)
      for (const palm of ['indexMCPR', 'littleMCPR', 'indexMCPL', 'littleMCPL']) {
        const wrist = theirs(`wrist${palm.at(-1)}`)
        const along = theirs(palm).map((v, c) => v - wrist[c]!)
        for (const finger of ['index', 'middle', 'ring', 'little'].flatMap((f) => [`${f}MCPL`, `${f}PIPL`, `${f}DIPL`])) {
          const off = joint(mine, finger).map((v, c) => v - wrist[c]!)
          const share = off.reduce((sum, v, c) => sum + v * along[c]!, 0) / along.reduce((sum, v) => sum + v * v, 0)
          const key = `${palm} ${finger}`
          const last = before.get(key)
          before.delete(key)
          if (share <= 0 || share >= 1) continue
          const out = off.map((v, c) => v - along[c]! * share)
          nearest = Math.min(nearest, Math.hypot(...out) / radii)
          // from one side of the axis to the other in a frame, near it: through the hand
          if (last && Math.hypot(...out) < 2 * radii && Math.hypot(...last) < 2 * radii && out.reduce((sum, v, c) => sum + v * last[c]!, 0) < 0) through++
          before.set(key, out)
        }
      }
    }, strikes)
    return { nearest, through }
  }

  it.each([[20, 120, 0.8], [40, 105, 0.8], [50, 105, 0.8], [40, 120, 0.8], [50, 120, 0.8]])('the second hand stays on its own side of a hand in its way (their arms at %i and %i degrees, %f m)', (flexion, elbow, z) => {
    const { nearest, through } = handsMet(them({ 'shoulder.flexion': flexion, 'elbow.flexion': elbow }, z), true)
    expect(through).toBe(0)
    // (and it did come near them)
    expect(nearest).toBeLessThan(1)
    expect(nearest).toBeGreaterThanOrEqual(0.74)
  })

  // KNOWN LIMIT: from this near the hand starts in theirs and goes deep in it, striking or not
  it.each([[30, 120, 0.6], [40, 105, 0.6], [40, 120, 0.6]])('a second hand that starts in one of theirs goes through it no more for striking (their arms at %i and %i degrees, %f m)', (flexion, elbow, z) => {
    const body = them({ 'shoulder.flexion': flexion, 'elbow.flexion': elbow }, z)
    const strikes = handsMet(body, true)
    const givesWay = handsMet(body, false)
    expect(strikes.through).toBeLessThanOrEqual(givesWay.through)
    // (a tenth of a millimetre)
    expect(strikes.nearest).toBeGreaterThanOrEqual(givesWay.nearest - 0.005)
  })

  it.each([30, 60, 120])('the hand that led gives way little by little when the other leads after it, let go or in the next punch (%i fps)', (fps) => {
    const body = them({ 'shoulder.flexion': 20, 'elbow.flexion': 60 }, 0.7)
    for (const contactIn of [undefined, 0.2]) {
      const fastest = fastestAfter(shove(both(ahead), body, fps), both(ahead), body, 'L', fps, contactIn)
      expect(fastest).toBeGreaterThan(0.5)
      expect(fastest).toBeLessThan(pure.CLOSE_STRIKE_DEFAULTS.handSpeed / 2)
    }
  })

  it('an arm still in the trunk as the shove ends goes out little by little too, whichever way takes it out of there', () => {
    const body = them({ 'thoracic.flexion': 12.06, 'shoulder.flexion': 48.12, 'elbow.flexion': 89.12, 'shoulder.internalRotation': 57.46 }, 0.3, 0.18)
    const to = both({ 'shoulder.flexion': 58.23, 'elbow.flexion': 10.54, 'shoulder.abduction': 22.44 })
    const fastest = fastestAfter(shove(to, body, 60), to, body, 'R', 60)
    expect(fastest).toBeGreaterThan(0.5)
    expect(fastest).toBeLessThan(pure.CLOSE_STRIKE_DEFAULTS.handSpeed / 2)
  })
})

describe('two blows in a row with the same hand', () => {
  it('the fist goes from the place of the first to the place of the second, it is not there at once', () => {
    const posed = pure.createPosedSkeleton(skeleton)
    const straight = poseOf({ 'shoulderL.flexion': 80, 'elbowL.flexion': 40 })
    pure.poseSkeleton(skeleton, straight, posed, true)
    const at = (id: string): Float64Array => posed.position.slice(skeleton.index.get(id)! * 3, skeleton.index.get(id)! * 3 + 3)
    const knuckle = at('middleMCPL')
    const fist: pure.StrikeFist = { hand: 'L', guard: [knuckle[0]!, knuckle[1]!, knuckle[2]! - 0.3], knuckle, shoulder: at('shoulderL') }
    const face = [knuckle[0]!, knuckle[1]! + 0.12, knuckle[2]!]
    const belly = [knuckle[0]!, knuckle[1]! - 0.3, knuckle[2]!]
    const arms = pure.createFightArms(skeleton)
    const throwAt = (aim: readonly number[], weight: number): Float64Array => {
      arms.aim(straight.slice(), true, aim, weight, 1, 1 / 60)
      return arms.knuckle.slice()
    }
    arms.begin(fist)
    let last = throwAt(face, 1)
    arms.begin(fist)
    // the second is thrown from the first one's contact, the clip's weight nearly all there (`along` 1)
    let most = 0
    for (let frame = 0; frame <= 10; frame++) {
      const now = throwAt(belly, 0.8 + 0.02 * frame)
      most = Math.max(most, Math.hypot(...[0, 1, 2].map((c) => now[c]! - last[c]!)))
      last = now
    }
    expect(most).toBeLessThan(0.08)
    expect(Math.hypot(...[0, 1, 2].map((c) => last[c]! - belly[c]!))).toBeLessThan(0.01)
  })
})
