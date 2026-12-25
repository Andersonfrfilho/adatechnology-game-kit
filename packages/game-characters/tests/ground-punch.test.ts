import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * Punching a body on the floor (owner, 2026-12-23: the punch always went to the groin): the bare regions of a body as it lies, the nearest to the aim first; what the floor or another part covers is left out,
 * and a look that passes over the body goes to what lies in front of the feet.
 */
const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.62, sex: 'female', age: 34, build: 1, muscularity: 'medium' }))
const REACH = 1.4

/** The body at the end of ground clip `id`, posed after `change`. */
const lyingAt = (id: string, change?: (pose: Float64Array) => void): pure.AimBody => {
  const animation = pure.ground.groundAnimationsOf(WOMAN).find((a) => a.id === id)!
  const pose = pure.createPose(WOMAN)
  const t = animation.duration - 1e-6
  pure.samplePose(pure.compileSequence(WOMAN, animation), t, pose)
  change?.(pose)
  const posed = pure.createPosedSkeleton(WOMAN)
  pure.poseSkeleton(WOMAN, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(WOMAN).volume, animation, t, posed)
  return { skeleton: WOMAN, posed, frame: { x: 0, y: 0, z: 0, yaw: 0 } }
}
const jointOf = (body: pure.AimBody, id: string): readonly [number, number, number] => {
  const j = WOMAN.index.get(id)! * 3
  return [body.posed.position[j]!, body.posed.position[j + 1]!, body.posed.position[j + 2]!]
}
/** What a punch finds from half a metre to the body's `side` of joint `beside`, looking at joint `at` (null: straight ahead). */
const find = (body: pure.AimBody, beside: string, at: string | null, side = 1): pure.GroundPunchRegions => {
  const [x, , z] = jointOf(body, beside)
  const [hx, , hz] = jointOf(body, 'head'), [px, , pz] = jointOf(body, 'pelvis')
  const long = Math.hypot(hx - px, hz - pz)
  const across = [((hz - pz) / long) * side, (-(hx - px) / long) * side] as const
  const eye = [x + across[0] * 0.5, 1.55, z + across[1] * 0.5] as const
  const to = at ? jointOf(body, at) : ([x, 1.55, z] as const)
  return pure.createGroundPunchAim()(body, { eye, look: [to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]], from: [eye[0], 1.3, eye[2]], reach: REACH })
}

describe('the regions of a body on the floor a punch finds', () => {
  it('on its back: the region looked at, and straight ahead the one in front of the feet', () => {
    const body = lyingAt('knockout_back')
    expect(find(body, 'head', 'head')).toMatchObject({ direct: true })
    expect(find(body, 'head', 'head').regions[0]).toBe('head')
    expect(find(body, 'lumbar', 'neck').regions).toContain('chest')
    expect(find(body, 'lumbar', 'pelvis').regions[0]).toBe('pelvis')
    expect(['head', 'neck']).toContain(find(body, 'head', null).regions[0])
    expect(['stomach', 'pelvis', 'chest', 'ribsL', 'ribsR']).toContain(find(body, 'lumbar', null).regions[0])
    expect(['thighL', 'thighR', 'shinL', 'shinR']).toContain(find(body, 'kneeL', null).regions[0])
  }, 60000)

  it('an arm laid over the belly covers it: the punch goes to the bare region beside', () => {
    const bare = lyingAt('knockout_back')
    expect(find(bare, 'lumbar', 'lumbar').regions).toContain('stomach')
    // both forearms over the belly
    const covered = lyingAt('knockout_back')
    const { position } = covered.posed
    // the right forearm along the body right over where the fist would land
    const [x, y, z] = jointOf(covered, 'lumbar')
    const [hx, , hz] = jointOf(covered, 'head')
    const long = Math.hypot(hx - x, hz - z)
    const from = [x + ((hz - z) / long) * 0.5, 1.3, z - ((hx - x) / long) * 0.5]
    const { point } = pure.createRegionAim().pick([covered], { eye: from, look: [x - from[0]!, y - from[1]!, z - from[2]!], origin: from, yaw: 0, opening: 180, max: Infinity, regions: ['stomach'] })!
    ;[['elbowR', 0.15], ['wristR', -0.1], ['middleMCPR', -0.18]].forEach(([id, along]) => {
      const way = Number(along) / long
      position.set([point[0]! + (hx - x) * way, point[1]! + 0.05, point[2]! + (hz - z) * way], WOMAN.index.get(id as string)! * 3)
    })
    const { regions } = find(covered, 'lumbar', 'lumbar')
    expect(regions).not.toContain('stomach')
    expect(regions.length).toBeGreaterThan(3)
  }, 60000)

  it('on its side: the ribs it lies on are left out', () => {
    const { regions } = find(lyingAt('knockout_left'), 'lumbar', 'lumbar')
    const { regions: other } = find(lyingAt('knockout_left'), 'lumbar', 'lumbar', -1)
    for (const found of [regions, other]) {
      expect(found.length).toBeGreaterThan(3)
      expect(found).not.toContain('ribsL')
    }
  }, 60000)
})

describe('what of a body a fist touches', () => {
  const body = ((): pure.AimBody => {
    const posed = pure.createPosedSkeleton(WOMAN)
    pure.poseSkeleton(WOMAN, pure.createPose(WOMAN), posed)
    return { skeleton: WOMAN, posed, frame: { x: 1, y: 0, z: 2, yaw: Math.PI / 2 } }
  })()
  const touch = pure.createStrikeTouch()
  /** A joint of it in the world, `out` metres in front of it (its front is +x there). */
  const at = (id: string, out: number): readonly [number, number, number] => {
    const [x, y, z] = jointOf(body, id)
    return [1 + z + out, y, 2 - x]
  }
  it('a hand, a shin, the belly: each its own region; clear of the skin, nothing', () => {
    expect(touch(body, [at('middleMCPL', 0.02)], 0.03)?.region).toBe('handL')
    // an open hand held before the face is met by its fingers first, well past the knuckles
    expect(touch(body, [at('middleDIPL', 0.02)], 0.03)?.region).toBe('handL')
    const [knee, ankle] = [at('kneeR', 0), at('ankleR', 0)]
    expect(touch(body, [[(knee[0] + ankle[0]) / 2, (knee[1] + ankle[1]) / 2, (knee[2] + ankle[2]) / 2]], 0.03)).toEqual({ region: 'shinR', gap: 0 })
    expect(['stomach', 'pelvis', 'chest']).toContain(touch(body, [at('lumbar', 0.1)], 0.03)?.region)
    expect(touch(body, [at('lumbar', 0.4)], 0.03)).toBeNull()
  })
})
