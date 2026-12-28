import { describe, expect, it } from 'vitest'

import { skeleton } from '../src'

const bodyOf = (stature: number) => skeleton.buildSkeleton(skeleton.bodyMeasuresOf({ sex: 'male', stature, age: 30, build: 1 } as never))
const me = bodyOf(1.75)
const other = bodyOf(1.78)
const posed = skeleton.createPosedSkeleton(other)
skeleton.poseSkeleton(other, skeleton.createPose(other), posed)
/** The other body 0.8 m ahead, facing the one that strikes. */
const seen = { skeleton: other, posed, frame: { x: 0, y: 0, z: 0.8, yaw: Math.PI } }
const HERE = { x: 0, y: 0, z: 0, yaw: 0 }
const skin = skeleton.createBodySkin()
skin.read(seen)

const poseAt = (id: string, time: number): Float64Array => {
  const pose = skeleton.createPose(me)
  skeleton.samplePose(skeleton.compileSequence(me, skeleton.kickAnimationOf(me, id)), time, pose)
  return pose
}

describe('the regions the kicks and the shove take', () => {
  it('are regions of the aim, each with a reaction', () => {
    for (const kind of ['front', 'side', 'round', 'sweep'] as const) {
      expect(skeleton.KICK_REGIONS[kind].length).toBeGreaterThan(0)
      for (const region of skeleton.KICK_REGIONS[kind]) expect(skeleton.AIM_REGIONS).toContain(region)
    }
    expect(skeleton.KICK_REGIONS.sweep).toEqual(['shinL', 'shinR'])
    expect(skeleton.kickPlaceOnRegion('front', 'shinL')).toBe('thighL')
    expect(skeleton.kickPlaceOnRegion('sweep', 'shinR')).toBe('footR')
    expect(['upperArmL', 'ribsR', 'pelvis'].map((region) => skeleton.pushPlaceOf(region as never))).toEqual(['shoulders', 'chest', 'belly'])
  })
})

describe('the skin of a body', () => {
  it('is outside of it, and inside at its middle; a sweep meets it at the ankle', () => {
    expect(skin.distance(0, 1.1, 0.8)).toBeLessThan(-0.05)
    expect(skin.distance(0, 1.1, 0.2)).toBeGreaterThan(0.3)
    const point = new Float64Array(3), normal = new Float64Array(3)
    skeleton.sweptPointOf(seen, skin, 'L', [0, 0, 0], point, normal)
    expect(Math.abs(skin.distance(point[0]!, point[1]!, point[2]!))).toBeLessThan(0.002)
    expect(point[1]!).toBeLessThan(0.25)
    expect(normal[2]!).toBeLessThan(-0.9)
  })
})

describe('a planted kick', () => {
  it('has its foot on the point asked, the standing foot where the clip has it', () => {
    const id = skeleton.kickClipId('front', 'R')
    const clip = skeleton.compileSequence(me, skeleton.kickAnimationOf(me, id))
    const kick = skeleton.createPlantedKick(me, 'R', 'front')
    const pose = poseAt(id, clip.sequence.duration * 0.45)
    const own = skeleton.createPosedSkeleton(me)
    skeleton.poseSkeleton(me, pose, own)
    const stood = Array.from(own.position.subarray(me.index.get('toesL')! * 3, me.index.get('toesL')! * 3 + 3))
    kick.begin(pose)
    const aim = skeleton.createRegionAim()
    const found = aim.pick([seen], { eye: [0, 1, 0], look: [0, 0, 1], origin: [0, 1, 0], yaw: 0, opening: 180, max: Infinity, regions: ['stomach'] })!
    let best = Infinity
    for (let way = 0; way < kick.attempts; way++) {
      const { shortBy } = kick.attempt(way, found.point, found.normal, skin, HERE)
      if (shortBy >= best) continue
      best = shortBy
      kick.keep()
    }
    expect(best).toBeLessThan(0.02)
    expect(kick.lay(pose, true, found.point, found.normal, skin, HERE, 1)).toBeLessThan(0.02)
    skeleton.poseSkeleton(me, pose, own, true)
    const toes = me.index.get('toesL')! * 3
    expect(Math.hypot(own.position[toes]! - stood[0]!, own.position[toes + 2]! - stood[2]!)).toBeLessThan(0.02)
  })
})

describe('the way out of a body on every side', () => {
  it('is not looked for again while neither of the two moves, and is when one does', () => {
    const kick = skeleton.createPlantedKick(me, 'R', 'sweep')
    let asked = 0
    let moved = 0
    /** Bodies packed together all round: no way out within reach. */
    const crowd = { ...skin, distance: (x: number, y: number, z: number, within?: number) => (asked++, Math.min(...[-0.5, -0.25, 0, 0.25, 0.5].flatMap((dx) => [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((dz) => skin.distance(x + dx + moved, y, z + dz + 0.8, within))))) }
    const out = (): { asked: number; went: readonly number[]; ms: number } => {
      const pose = skeleton.createPose(me)
      asked = 0
      const from = performance.now()
      expect(kick.keepTrunkOut(pose, true, crowd, HERE, 0, -1, 'over')).toBe(false)
      return { asked, went: [pose[0]!, pose[2]!], ms: performance.now() - from }
    }
    const first = out(), again = out()
    console.log(`way out: ${first.asked} looks at the skin, ${first.ms.toFixed(1)} ms; still, ${again.asked} and ${again.ms.toFixed(1)} ms`)
    expect(again.went).toEqual(first.went)
    expect(again.asked).toBeLessThan(first.asked / 2)
    moved = 0.02
    expect(out().asked).toBeGreaterThan(again.asked * 2)
  })
})

describe('a kick looked for as it plays', () => {
  it('is found standing where the clip lands it, wherever the frame laid before had the foot', () => {
    const contactPose = poseAt(skeleton.kickClipId('sweep', 'L'), 0.34)
    const point = new Float64Array(3), normal = new Float64Array(3)
    skeleton.sweptPointOf(seen, skin, 'R', [0.6, 0, 0], point, normal)
    const kick = skeleton.createPlantedKick(me, 'L', 'sweep')
    kick.begin(contactPose)
    const { shortBy } = kick.attempt(0, point, normal, skin, HERE)
    const away = Float64Array.from(contactPose)
    away[2] = away[2]! + 0.3
    kick.lay(away, true, point, normal, skin, HERE, 0)
    expect(kick.attempt(0, point, normal, skin, HERE).shortBy).toBeCloseTo(shortBy, 6)
  })
})

describe('a palm push', () => {
  it('has the spots of the two palms mirrored in the reference pose', () => {
    const push = skeleton.createPalmPush(me)
    const own = skeleton.createPosedSkeleton(me)
    skeleton.poseSkeleton(me, skeleton.createPose(me), own)
    const left = new Float64Array(3), right = new Float64Array(3)
    for (const spot of skeleton.PALM_SPOTS) {
      expect(push.palmAt(own, 'L', left, spot)).toBeCloseTo(push.palmAt(own, 'R', right, spot), 9)
      expect(left[0]!).toBeCloseTo(-right[0]!, 6)
      expect(left[1]!).toBeCloseTo(right[1]!, 6)
      expect(left[2]!).toBeCloseTo(right[2]!, 6)
    }
  })

  it('has both palms on the skin of the place asked, higher for the shoulders than for the belly', () => {
    const clip = skeleton.compileSequence(me, skeleton.bodyAnimationsOf(me).find(({ id }) => id === 'shove_two_hands')!)
    const contactPose = skeleton.createPose(me)
    skeleton.samplePose(clip, clip.sequence.keys.find(({ label }) => label === 'contact')!.t, contactPose)
    const push = skeleton.createPalmPush(me)
    const own = skeleton.createPosedSkeleton(me)
    const palm = new Float64Array(3)
    const heights = (['shoulders', 'chest', 'belly'] as const).map((place) => {
      push.begin(contactPose)
      push.attempt(place, seen, skin, HERE)
      push.keep()
      const pose = Float64Array.from(contactPose)
      push.lay(pose, place, seen, skin, HERE, 1)
      skeleton.poseSkeleton(me, pose, own)
      for (const side of ['L', 'R'] as const) {
        push.palmAt(own, side, palm)
        expect(Math.abs(skin.distance(palm[0]!, palm[1]!, palm[2]!))).toBeLessThan(0.02)
      }
      return palm[1]!
    })
    expect(heights[0]!).toBeGreaterThan(heights[1]! + 0.05)
    expect(heights[1]!).toBeGreaterThan(heights[2]! + 0.05)
  })
})
