import { describe, expect, it } from 'vitest'

import { measureFrames } from '../../game-test-room/tests/alloc/frame-alloc'
import { isSegmentId, skeleton as pure } from '../src/index'
import { lineReaches, solidsOf } from './helpers/aim-clearance'

/**
 * The region of the body a line of aim picks (owner, 2026-12-22: the blows go where the aim points, by region, and always land with somebody in reach). The points aimed at come from the
 * skeleton's joints and from the interaction shell, not from the surfaces the module reads.
 */
type Vec = [number, number, number]
const bodyOf = (stature: number, age: number, sex: 'male' | 'female' = 'male', build = 1): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build, muscularity: 'medium' }))
const MAN = bodyOf(1.76, 30)
const WOMAN = bodyOf(1.6, 34, 'female')
const HEAVY = bodyOf(1.72, 45, 'male', 1.5)
const CHILD = bodyOf(1.2, 7)
const EVERY = [['man', MAN], ['woman', WOMAN], ['heavy man', HEAVY], ['child', CHILD]] as const

const standing = (skeleton: pure.Skeleton, angles: Readonly<Record<string, number>> = {}): pure.PosedSkeleton => {
  const pose = pure.createPose(skeleton)
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    pose[pure.poseSlot(skeleton, joint, axis)] = value
  }
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  return posed
}
const GUARD = { 'shoulderL.flexion': 50, 'shoulderR.flexion': 50, 'elbowL.flexion': 130, 'elbowR.flexion': 130 }
const CROUCHED = { 'hipL.flexion': 95, 'hipR.flexion': 95, 'kneeL.flexion': 110, 'kneeR.flexion': 110, 'ankleL.dorsiflexion': 15, 'ankleR.dorsiflexion': 15 }

const lying = (skeleton: pure.Skeleton): pure.PosedSkeleton => {
  const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === 'knockout_back')!
  const pose = pure.createPose(skeleton)
  const t = animation.duration - 1e-6
  pure.samplePose(pure.compileSequence(skeleton, animation), t, pose)
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
  return posed
}

/** A body `ahead` metres in front of the striker (who stands at the origin looking to +z), turned to face it. */
const facing = (skeleton: pure.Skeleton, posed: pure.PosedSkeleton, ahead: number, across = 0, yaw = Math.PI): pure.AimBody => ({ skeleton, posed, frame: { x: across, y: 0, z: ahead, yaw } })
const world = (body: pure.AimBody, p: ArrayLike<number>): Vec => {
  const c = Math.cos(body.frame.yaw), s = Math.sin(body.frame.yaw)
  return [body.frame.x + p[0]! * c + p[2]! * s, body.frame.y + p[1]!, body.frame.z - p[0]! * s + p[2]! * c]
}
const local = (body: pure.AimBody, p: ArrayLike<number>): Vec => {
  const c = Math.cos(body.frame.yaw), s = Math.sin(body.frame.yaw)
  const x = p[0]! - body.frame.x, z = p[2]! - body.frame.z
  return [x * c - z * s, p[1]! - body.frame.y, x * s + z * c]
}
const jointAt = (body: pure.AimBody, id: string): Vec => {
  const j = body.skeleton.index.get(id)! * 3
  return world(body, body.posed.position.subarray(j, j + 3))
}
const between = (a: Vec, b: Vec, u = 0.5): Vec => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
/** A point of the trunk's front at a level's height and a share of the half breadth, from the shell. */
const trunkAt = (body: pure.AimBody, height: number, across: number): Vec => {
  const out = new Float64Array(6)
  pure.interaction.frontPoint(pure.interaction.bodyShellOf(body.skeleton), body.posed, height, across, out)
  return world(body, out)
}

const EYE: Vec = [0, 1.65, 0]
const SHOULDER: Vec = [0, 1.4, 0]
const lineTo = (at: Vec, extra: Partial<pure.AimLine> = {}, eye: Vec = EYE): pure.AimLine => ({
  eye,
  look: [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]],
  origin: SHOULDER,
  yaw: 0,
  opening: 70,
  max: 2,
  ...extra,
})
const pickOf = (bodies: readonly pure.AimBody[], line: pure.AimLine): pure.AimedRegion | null => pure.createRegionAim().pick(bodies, line)

/** What each region is aimed by, on the body itself. */
const TARGETS: Readonly<Record<pure.AimRegion, (body: pure.AimBody) => Vec>> = (() => {
  const torso = (body: pure.AimBody) => body.skeleton.measures.sections.torso
  const blow = (body: pure.AimBody, target: pure.BodyBlowTarget): number => pure.bodyBlowHeightOf(body.skeleton, target)
  const sided = (side: 'L' | 'R') => ({
    [`ribs${side}`]: (b: pure.AimBody) => trunkAt(b, blow(b, 'ribs'), side === 'L' ? 0.8 : -0.8),
    [`upperArm${side}`]: (b: pure.AimBody) => between(jointAt(b, `shoulder${side}`), jointAt(b, `elbow${side}`)),
    [`forearm${side}`]: (b: pure.AimBody) => between(jointAt(b, `elbow${side}`), jointAt(b, `wrist${side}`)),
    [`hand${side}`]: (b: pure.AimBody) => between(jointAt(b, `wrist${side}`), jointAt(b, `middleMCP${side}`)),
    [`thigh${side}`]: (b: pure.AimBody) => between(jointAt(b, `hip${side}`), jointAt(b, `knee${side}`), 0.6),
    [`shin${side}`]: (b: pure.AimBody) => between(jointAt(b, `knee${side}`), jointAt(b, `ankle${side}`)),
    [`foot${side}`]: (b: pure.AimBody) => between(jointAt(b, `ankle${side}`), jointAt(b, `toes${side}`), 0.7),
  })
  return {
    head: (b: pure.AimBody) => { const h = jointAt(b, 'head'); return [h[0], h[1] + 0.09 * (b.skeleton.measures.stature / 1.76), h[2]] },
    neck: (b: pure.AimBody) => between(jointAt(b, 'neck'), jointAt(b, 'head'), 0.15),
    chest: (b: pure.AimBody) => trunkAt(b, torso(b).chest.height, 0),
    stomach: (b: pure.AimBody) => trunkAt(b, blow(b, 'stomach'), 0),
    pelvis: (b: pure.AimBody) => trunkAt(b, (torso(b).hips.height + torso(b).iliacCrest.height) / 2, 0),
    ...sided('L'),
    ...sided('R'),
  } as Record<pure.AimRegion, (body: pure.AimBody) => Vec>
})()

describe('the region under the aim', () => {
  it.each(EVERY)('%s standing: every region, from in front', (_name, skeleton) => {
    const body = facing(skeleton, standing(skeleton), 0.8)
    // the neck from its own height: from above a chin covers it
    for (const region of pure.AIM_REGIONS) {
      const at = TARGETS[region](body)
      const picked = pickOf([body], lineTo(at, {}, region === 'neck' ? [0, at[1], 0] : EYE))
      expect(picked?.region, region).toBe(region)
      expect(picked?.direct, region).toBe(true)
      expect(picked?.segment, region).toBe(pure.AIM_REGION_SEGMENT[region])
    }
  })

  it('from behind the sides stay the body\'s own: its left ribs are on one hand of who strikes it from in front, on the other from behind', () => {
    const front = facing(MAN, standing(MAN), 0.8)
    const back = facing(MAN, standing(MAN), 0.8, 0, 0)
    const [x, y] = TARGETS.ribsL(front)
    expect(x).toBeLessThan(-0.05)
    expect(pickOf([front], lineTo([x, y, 0.72]))?.region).toBe('ribsL')
    expect(pickOf([back], lineTo([-x, y, 0.72]))?.region).toBe('ribsL')
    expect(pickOf([back], lineTo([x, y, 0.72]))?.region).toBe('ribsR')
  })

  it.each([['man', MAN], ['child', CHILD]] as const)('%s crouched and lying: the head, the chest, the shin where they are', (_name, skeleton) => {
    const crouched = facing(skeleton, standing(skeleton, CROUCHED), 0.9)
    expect(jointAt(crouched, 'head')[1]).toBeLessThan(0.8 * skeleton.measures.stature)
    expect(pickOf([crouched], lineTo(TARGETS.head(crouched)))?.region).toBe('head')
    expect(['shinL', 'footL']).toContain(pickOf([crouched], lineTo(TARGETS.shinL(crouched)))?.region)
    const down = facing(skeleton, lying(skeleton), 0.7, 0, Math.PI / 2)
    for (const region of ['head', 'chest', 'stomach', 'thighL', 'shinR'] as const) {
      const at = TARGETS[region](down)
      // who strikes stands beside the part aimed at
      const eye: Vec = [at[0], 1.65, at[2] - 0.4]
      const picked = pickOf([down], lineTo(at, { origin: [eye[0], 1.0, eye[2]], max: 1.3 }, eye))
      expect(picked?.region, region).toBe(region)
      expect(picked!.normal[1], `${region}: met from above`).toBeGreaterThan(0.3)
    }
  }, 60000)

  it('beside the body with somebody in reach: the region the line passes nearest to, not direct', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    const head = TARGETS.head(body)
    const shin = TARGETS.shinL(body)
    for (const [at, region] of [
      [[head[0] + 0.3, head[1], head[2]], 'head'],
      [[head[0], head[1] + 0.4, head[2]], 'head'],
      [[shin[0] - 0.2, shin[1], shin[2]], 'shinL'],
    ] as const) {
      const picked = pickOf([body], lineTo([...at]))
      expect(picked?.region).toBe(region)
      expect(picked?.direct).toBe(false)
      expect(picked?.inReach).toBe(true)
    }
    // straight down at one's own feet: the feet of who is in front; straight up: the head
    expect(pickOf([body], lineTo([0, 0, 0]))?.region).toMatch(/^foot/)
    expect(pickOf([body], lineTo([0, 9, 0]))?.region).toBe('head')
  })

  it('a guard in front of the face does not take the aim; the forearm itself is still aimed at where nothing is behind it', () => {
    const body = facing(MAN, standing(MAN, GUARD), 0.8)
    const hand = TARGETS.handL(body)
    const head = TARGETS.head(body)
    for (let u = 0; u <= 0.5; u += 0.1) {
      const picked = pickOf([body], lineTo(between(head, hand, u)))
      if (picked?.direct) expect(['head', 'neck', 'handL']).toContain(picked.region)
    }
    expect(pickOf([body], lineTo(head))?.region).toBe('head')
    expect(pickOf([body], lineTo(jointAt(body, 'elbowL')))?.region).not.toBe('head')
  })
})

describe('which body', () => {
  const near = facing(MAN, standing(MAN), 0.8)
  const far = facing(WOMAN, standing(WOMAN), 1.5)

  it('one behind the other: the one in front, and the one behind where the line clears the first', () => {
    expect(pickOf([far, near], lineTo(TARGETS.chest(near)))?.body).toBe(near)
    const aside = facing(WOMAN, standing(WOMAN), 1.5, 0.45)
    expect(pickOf([near, aside], lineTo(TARGETS.chest(aside)))?.body).toBe(aside)
  })

  it('side by side: the one the aim points at, though the other is nearer', () => {
    const left = facing(MAN, standing(MAN), 0.8, -0.4)
    const right = facing(WOMAN, standing(WOMAN), 1.1, 0.4)
    for (const region of ['head', 'stomach', 'shinL'] as const) {
      expect(pickOf([left, right], lineTo(TARGETS[region](right)))?.body, region).toBe(right)
      expect(pickOf([left, right], lineTo(TARGETS[region](left)))?.body, region).toBe(left)
    }
  })

  it('nobody in reach, or behind who strikes: nobody; past the reach a body never takes it from one in reach', () => {
    const line = lineTo(TARGETS.chest(near))
    expect(pickOf([], line)).toBeNull()
    expect(pickOf([far], { ...line, max: 0.9 })).toBeNull()
    expect(pickOf([near], { ...line, yaw: Math.PI })).toBeNull()
    expect(pickOf([near], { ...line, min: 3, max: 5 })).toBeNull()
    expect(pickOf([far, near], lineTo(TARGETS.head(far), { max: 0.9 }))?.body).toBe(near)
  })

  it('the reach is counted from the blow\'s origin: a fist that cannot get to the shin takes the nearest region it gets to', () => {
    const at = TARGETS.shinL(near)
    expect(pickOf([near], lineTo(at, { max: 2 }))?.region).toBe('shinL')
    const picked = pickOf([near], lineTo(at, { max: 0.85 }))!
    expect(picked.region).not.toBe('shinL')
    expect(picked.direct).toBe(false)
    expect(picked.distance).toBeLessThanOrEqual(0.85)
    // from the hip the same reach gets there
    expect(pickOf([near], lineTo(at, { origin: [0, 0.6, 0], max: 0.85 }))?.region).toBe('shinL')
  })
})

describe('the regions a blow takes', () => {
  const body = facing(MAN, standing(MAN), 0.8)
  it('the aim on one it does not take goes to the nearest it does', () => {
    const noHead = pure.AIM_REGIONS.filter((region) => region !== 'head')
    const picked = pickOf([body], lineTo(TARGETS.head(body), { regions: noHead }))
    expect(picked?.region).toBe('neck')
    expect(picked?.direct).toBe(false)
    expect(pickOf([body], lineTo(TARGETS.head(body), { regions: ['stomach', 'ribsL', 'thighL'] }))?.region).toBe('ribsL')
    expect(pickOf([body], lineTo(TARGETS.ribsL(body), { regions: ['stomach', 'ribsR'] }))?.region).toBe('stomach')
  })
  it('none of them in reach though the body is: still one of them, said out of reach', () => {
    const picked = pickOf([body], lineTo(TARGETS.head(body), { regions: ['footL', 'shinL'], max: 0.8 }))
    expect(picked?.region).toBe('shinL')
    expect(picked?.inReach).toBe(false)
  })
})

describe('the hold', () => {
  it('a line trembling on a border does not change the region; crossing it does, once each way', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    const aim = pure.createRegionAim()
    const stomach = TARGETS.stomach(body), ribs = TARGETS.ribsL(body)
    const changes = (path: readonly number[]): number => {
      let last: string | null = null
      let count = 0
      for (const u of path) {
        const { region } = aim.pick([body], lineTo(between(stomach, ribs, u)))!
        if (last !== null && region !== last) count++
        last = region
      }
      return count
    }
    // where a pick with no memory changes
    let border = 0
    while (pickOf([body], lineTo(between(stomach, ribs, border)))?.region === 'stomach') border += 0.005
    expect(border).toBeLessThan(1)
    aim.reset()
    // 5 mm to each side
    const tremble = 0.005 / Math.hypot(ribs[0] - stomach[0], ribs[1] - stomach[1], ribs[2] - stomach[2])
    expect(changes(Array.from({ length: 60 }, (_, i) => border + (i % 2 ? tremble : -tremble)))).toBe(0)
    aim.reset()
    expect(changes(Array.from({ length: 101 }, (_, i) => i / 100))).toBe(1)
    expect(changes(Array.from({ length: 101 }, (_, i) => 1 - i / 100))).toBe(1)
  })

  it('a line trembling between two bodies stays on one', () => {
    const left = facing(MAN, standing(MAN), 0.9, -0.35)
    const right = facing(MAN, standing(MAN), 0.9, 0.35)
    const aim = pure.createRegionAim()
    const picked = new Set(Array.from({ length: 40 }, (_, i) => aim.pick([left, right], lineTo([i % 2 ? 0.005 : -0.005, 1.2, 0.9]))!.body))
    expect(picked.size).toBe(1)
  })
})

describe('the contact', () => {
  it.each(EVERY)('%s: on the skin of the region said, on the side facing the blow, its normal out of the body', (_name, skeleton) => {
    const shell = pure.interaction.bodyShellOf(skeleton)
    for (const angles of [{}, GUARD, CROUCHED]) for (const yaw of [Math.PI, 0, Math.PI / 2, 2.4]) {
      const body = facing(skeleton, standing(skeleton, angles), 0.9, 0, yaw)
      for (const region of pure.AIM_REGIONS) {
        const picked = pickOf([body], lineTo(TARGETS[region](body), { regions: [region], max: 3 }))!
        expect(picked.region).toBe(region)
        expect(Math.hypot(...picked.normal)).toBeCloseTo(1, 6)
        expect(Math.hypot(...[0, 1, 2].map((c) => picked.point[c]! - SHOULDER[c]!))).toBeCloseTo(picked.distance, 9)
        const parts = region === 'head' ? { head: true } : region === 'neck' || pure.AIM_REGION_SEGMENT[region] === 'torso' || region === 'pelvis' ? { torso: true } : null
        if (!parts) continue
        const depth = (out: number): number => {
          const [x, y, z] = local(body, [0, 1, 2].map((c) => picked.point[c]! + picked.normal[c]! * out))
          return pure.interaction.depthIn(shell, body.posed, x, y, z, parts)
        }
        // a bent spine opens the shell a little between two joints: its skin and the lofted one part by a centimetre there
        const slack = angles === CROUCHED ? 0.012 : 0.003
        expect(depth(slack), `${region}: over the skin`).toBeLessThan(0.002)
        expect(depth(-0.012 - slack), `${region}: under the skin`).toBeGreaterThan(0)
      }
    }
  })

  it('aimed at, a contact is of the region it says: the line to it picks it again', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    for (const region of pure.AIM_REGIONS) {
      if (region === 'neck' || region.startsWith('foot')) continue
      const { point } = pickOf([body], lineTo(TARGETS[region](body), { regions: [region] }))!
      expect(pickOf([body], lineTo([point[0]!, point[1]!, point[2]!], {}, SHOULDER))?.region, region).toBe(region)
    }
  })

  it('stays put while the aim moves inside the region', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    const at = TARGETS.chest(body)
    const a = Array.from(pickOf([body], lineTo(at))!.point)
    const b = Array.from(pickOf([body], lineTo([at[0] + 0.03, at[1] + 0.02, at[2]]))!.point)
    expect(a).toEqual(b)
  })
})

describe('direct', () => {
  /** Every surface point of the trunk and the head well inside the outline as the eye sees it: what the line meets for certain. */
  const throughTrunk = (body: pure.AimBody, line: pure.AimLine): boolean => {
    const shell = pure.interaction.bodyShellOf(body.skeleton)
    const length = Math.hypot(line.look[0]!, line.look[1]!, line.look[2]!)
    for (let t = 0.3; t < 1.8; t += 0.01) {
      const [x, y, z] = local(body, [0, 1, 2].map((c) => line.eye[c]! + (line.look[c]! / length) * t))
      if (pure.interaction.depthIn(shell, body.posed, x, y, z, { torso: true, head: true }) > 0.02) return true
    }
    return false
  }

  it('on the seam of two pieces of the trunk the line is on the body', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    expect(pickOf([body], lineTo([-0.02, 1.24, 0.8]))?.direct).toBe(true)
    // got there through the head, which the blow does not take: not direct
    expect(pickOf([body], lineTo(TARGETS.neck(body), { regions: ['neck'] }, [0, 1.95, 0.55]))?.direct).toBe(false)
  })

  it.each(EVERY)('%s: sweeping the aim over the body with the region held, never lost while the line is in the trunk or the head', (_name, skeleton) => {
    for (const angles of [{}, CROUCHED]) {
      const body = facing(skeleton, standing(skeleton, angles), 0.8)
      const aim = pure.createRegionAim()
      const lost: string[] = []
      let inside = 0
      const top = jointAt(body, 'head')[1] + 0.1
      const bottom = jointAt(body, 'pelvis')[1]
      for (let row = 0; row <= 60; row++) for (let k = 0; k <= 40; k++) {
        const across = (row % 2 ? 1 : -1) * (k / 20 - 1) * 0.2
        const line = lineTo([across, bottom + ((top - bottom) * row) / 60, 0.8])
        const picked = aim.pick([body], line)!
        if (!throughTrunk(body, line)) continue
        inside++
        if (!picked.direct) lost.push(`${across.toFixed(3)} ${row}: ${picked.region}`)
      }
      expect(inside).toBeGreaterThan(200)
      expect(lost).toEqual([])
    }
  })

  it.each(EVERY)('%s: never said of a line that passes more than 5 mm off the body, always of one 3 cm or more in it', (_name, skeleton) => {
    const off: string[] = []
    const lost: string[] = []
    let touching = 0
    for (const [posture, posed] of [['standing', standing(skeleton)], ['crouched', standing(skeleton, CROUCHED)], ['lying', lying(skeleton)]] as const) {
      const body = posture === 'lying' ? facing(skeleton, posed, 1.4, 0, Math.PI / 2) : facing(skeleton, posed, 0.8)
      const solids = solidsOf(skeleton, posed)
      const eye = local(body, EYE)
      const height = posture === 'lying' ? 0.5 : skeleton.measures.stature * (posture === 'crouched' ? 0.85 : 1.05)
      const half = posture === 'lying' ? skeleton.measures.stature * 0.65 : 0.45
      for (let row = 0; row <= 48; row++) for (let k = 0; k <= 48; k++) {
        const at: Vec = [half * (k / 24 - 1), (height * row) / 48, posture === 'lying' ? 1.4 : 0.8]
        const picked = pickOf([body], lineTo(at, { max: 3 }))!
        const to = local(body, at)
        const length = Math.hypot(to[0] - eye[0], to[1] - eye[1], to[2] - eye[2])
        const dir: Vec = [(to[0] - eye[0]) / length, (to[1] - eye[1]) / length, (to[2] - eye[2]) / length]
        const line = `${posture} ${at[0].toFixed(3)} ${at[1].toFixed(3)} ${picked.region}`
        if (picked.direct) {
          touching++
          if (!lineReaches(solids, eye, dir, 0.005)) off.push(line + " m=" + ([0.01, 0.02, 0.05, 0.1].find((m) => lineReaches(solids, eye, dir, m)) ?? "far"))
        } else if (lineReaches(solids, eye, dir, -0.03)) lost.push(line)
      }
    }
    expect(touching).toBeGreaterThan(500)
    expect(off).toEqual([])
    expect(lost).toEqual([])
  }, 120000)

  it('held on one of two bodies side by side, it still says whether the line is on the one picked', () => {
    const left = facing(MAN, standing(MAN), 0.9, -0.3)
    const right = facing(MAN, standing(MAN), 0.9, 0.3)
    const aim = pure.createRegionAim()
    for (let i = 0; i <= 400; i++) {
      const line = lineTo([(i % 200 < 100 ? 1 : -1) * ((i % 100) / 50 - 1) * 0.45, 1.25, 0.9])
      const picked = aim.pick([left, right], line)!
      if (throughTrunk(picked.body, line)) expect(picked.direct, `${line.look[0]}`).toBe(true)
    }
  })
})

describe('the contact from the side', () => {
  it('goes round the trunk with the blow, no jump from the front to the back, facing the blow', () => {
    const posed = standing(MAN)
    for (const region of ['chest', 'stomach', 'ribsL', 'ribsR', 'pelvis'] as const) {
      let last: number[] | null = null
      for (let i = 0; i <= 720; i++) {
        const body = facing(MAN, posed, 0.8, 0, (i * Math.PI) / 360)
        const picked = pickOf([body], lineTo([0, 1.2, 0.8], { regions: [region], max: 3 }))!
        const at = local(body, picked.point)
        // half a degree of turn is 7 mm at the blow's origin
        if (last) expect(Math.hypot(at[0] - last[0]!, at[1] - last[1]!, at[2] - last[2]!), `${region} at ${i / 2} degrees`).toBeLessThan(0.02)
        last = at
        // the ribs of the far side cannot face it
        const away = [0, 1, 2].map((c) => SHOULDER[c]! - picked.point[c]!)
        const facesIt = (picked.normal[0]! * away[0]! + picked.normal[1]! * away[1]! + picked.normal[2]! * away[2]!) / Math.hypot(...away)
        if (!region.startsWith('ribs')) expect(facesIt, `${region} at ${i / 2} degrees`).toBeGreaterThan(0.5)
      }
    }
  })

  it('from in front the stomach and the ribs are where the blows to the body already land', () => {
    const body = facing(MAN, standing(MAN), 0.8)
    const out = new Float64Array(6)
    for (const [region, target, side] of [['stomach', 'stomach', 0], ['ribsL', 'ribs', 1], ['ribsR', 'ribs', -1]] as const) {
      pure.bodyBlowPointOf(pure.interaction.bodyShellOf(MAN), body.posed, target, side, 0, out)
      const at = world(body, out)
      const { point } = pickOf([body], lineTo(at, { regions: [region] }))!
      expect(Math.hypot(point[0]! - at[0], point[1]! - at[1], point[2]! - at[2]), region).toBeLessThan(0.03)
    }
  })
})

describe('a blow under way, and odd input', () => {
  const posed = standing(MAN)
  it('is followed on the same body and region by a second aim, out of the reach and with another body nearer', () => {
    const other = facing(WOMAN, standing(WOMAN), 0.8, 0.35)
    const started = pure.createRegionAim().pick([facing(MAN, posed, 0.9), other], lineTo(TARGETS.stomach(facing(MAN, posed, 0.9)), { max: 1 }))!
    expect(started.region).toBe('stomach')
    const { region } = started
    const follow = pure.createRegionAim()
    for (const ahead of [0.9, 1.15, 2.5, -1]) {
      const now = facing(MAN, posed, ahead)
      const picked = follow.pick([now], { eye: EYE, look: [0, 0, 1], origin: SHOULDER, yaw: 0, opening: 180, max: Infinity, regions: [region] })!
      expect(picked.body).toBe(now)
      expect(picked.region).toBe(region)
      expect(picked.inReach).toBe(true)
      expect(Math.abs(picked.point[2]! - ahead)).toBeLessThan(0.2)
    }
  })

  it('no region taken, or a reach that is not a number: nobody', () => {
    const body = facing(MAN, posed, 0.8)
    const line = lineTo(TARGETS.chest(body))
    expect(pickOf([body], { ...line, regions: [] })).toBeNull()
    expect(pickOf([body], { ...line, max: NaN })).toBeNull()
    expect(pickOf([body], { ...line, min: NaN })).toBeNull()
    expect(pickOf([body], { ...line, look: [NaN, 0, 1] })?.direct ?? false).toBe(false)
  })

  it('two bodies drawn from the same pose are told apart by their id', () => {
    const left = { ...facing(MAN, posed, 0.9, -0.35), id: 'left' }
    const right = { ...facing(MAN, posed, 0.9, 0.35), id: 'right' }
    for (const [first, x] of [[left, -0.35], [right, 0.35]] as const) for (const order of [[left, right], [right, left]]) {
      const aim = pure.createRegionAim()
      aim.pick(order, lineTo([x, 1.2, 0.9]))
      for (let i = 0; i < 10; i++) expect(aim.pick(order, lineTo([i % 2 ? 0.005 : -0.005, 1.2, 0.9]))?.body).toBe(first)
    }
  })
})

describe('a crowd', () => {
  const posed = Array.from({ length: 300 }, () => standing(MAN))
  const crowd = posed.map((one, i) => facing(MAN, one, 4 + Math.floor(i / 20), (i % 20) - 10))

  it('a body out of reach costs no surface; those in reach cost the same with three hundred about', () => {
    const near = facing(MAN, standing(MAN), 0.8)
    const aim = pure.createRegionAim()
    const line = lineTo(TARGETS.chest(near), { max: 1 })
    expect(aim.pick(crowd, line)).toBeNull()
    expect(aim.looked).toBe(0)
    aim.pick([near], line)
    const alone = aim.looked
    expect(alone).toBeGreaterThan(0)
    expect(alone).toBeLessThan(80)
    expect(aim.pick([...crowd, near], line)?.body).toBe(near)
    expect(aim.looked).toBe(alone)
  })

  it('a warm pick allocates nothing', async () => {
    const bodies = [...crowd, facing(MAN, standing(MAN), 0.8, -0.2), facing(WOMAN, standing(WOMAN), 1, 0.3)]
    const aim = pure.createRegionAim()
    const look = [0, -0.3, 1]
    const line = { ...lineTo([0, 0, 1]), look, regions: pure.AIM_REGIONS }
    let n = 0
    const frame = (): void => {
      n++
      look[0] = 0.4 * Math.sin(n * 0.05)
      look[1] = -0.6 + 0.6 * Math.cos(n * 0.03)
      aim.pick(bodies, line)
    }
    for (let i = 0; i < 6000; i++) frame()
    const run = await measureFrames(frame, 40)
    expect(run.frames).toBeGreaterThan(10)
    expect(run.medianBytes).toBeLessThanOrEqual(64)
  }, 60000)
})

describe('the vocabulary', () => {
  it('every region has its segment and its crowd region, and every segment but the jaw is some region\'s', () => {
    const segments = new Set(pure.AIM_REGIONS.map((region) => pure.AIM_REGION_SEGMENT[region]))
    expect(segments.size).toBe(16)
    expect(pure.AIM_REGION_BODY.ribsL).toBe('torso')
    expect(pure.AIM_REGION_BODY.neck).toBe('head')
    expect(pure.AIM_REGION_BODY.shinR).toBe('legR')
  })
  it('every joint of the skeleton, fingers and toes too, has the segment it carries', () => {
    expect(Object.keys(pure.SEGMENT_OF_JOINT).sort()).toEqual([...pure.JOINT_NAMES].sort())
    for (const joint of MAN.index.keys()) expect(isSegmentId(pure.SEGMENT_OF_JOINT[joint]!), joint).toBe(true)
    expect(pure.SEGMENT_OF_JOINT).toMatchObject({
      pelvis: 'pelvis', lumbar: 'torso', thoracic: 'torso', clavicleL: 'torso', neck: 'neck', head: 'head', eyeL: 'head', jaw: 'jaw', shoulderR: 'upperArmR', elbowR: 'forearmR', forearmR: 'forearmR',
      wristL: 'handL', littleDIPL: 'handL', thumbCMCR: 'handR', hipL: 'thighL', kneeR: 'shinR', ankleL: 'footL', toesR: 'footR',
    })
  })
})
