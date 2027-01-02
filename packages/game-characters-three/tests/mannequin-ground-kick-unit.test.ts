import { skeleton as pure } from '@adatechnology/game-characters'
import { createFightVitals } from '@adatechnology/game-player'
import { describe, expect, it } from 'vitest'

import { GROUND_KICK_AHEAD, groundKickChoiceOf, groundKickResultOf, groundKickTopsOf, leaveLegsOut } from '../src/test-area/mannequin-ground-kick'
import type { GroundKicked, Kicker, LyingBody } from '../src/test-area/mannequin-ground-kick'

/**
 * The pure side of the kick at a body on the floor (`mannequin-ground-kick.ts`): who is chosen, from where, and what the contact does to the vitals. The room's own run is `mannequin-ground-kick.test.ts`.
 */
const SKELETON = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const lying = (x: number, z: number, yaw = 0): LyingBody => {
  const animation = pure.ground.groundAnimationsOf(SKELETON).find((a) => a.id === 'knockout_back')!
  const compiled = pure.compileSequence(SKELETON, animation)
  const pose = pure.createPose(SKELETON)
  const t = animation.duration - 1e-6
  pure.samplePose(compiled, t, pose)
  const posed = pure.createPosedSkeleton(SKELETON)
  pure.poseSkeleton(SKELETON, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(SKELETON).volume, animation, t, posed)
  return { skeleton: SKELETON, posed, x, z, yaw }
}
/** The body lying with its head top at world (`x`, `z`), as the room places it (yaw 0). */
const withHeadAt = (x: number, z: number): LyingBody => {
  const body = lying(0, 0)
  const tops = groundKickTopsOf(body, new Float64Array(6))
  return { ...body, x: x - tops[0]!, z: z - tops[2]! }
}
/** A kicker at the origin looking along -z (yaw 0), down by default. */
const kicker = (pitch = -1.2): Kicker => ({ x: 0, z: 0, yaw: 0, eye: 1.6, pitch })

describe('who a ground kick goes for', () => {
  it('chooses none when the body is on its feet', () => {
    expect(groundKickChoiceOf(kicker(), [null])).toBeNull()
  })
  it('chooses none when the kicker looks level or up: the ordinary kick', () => {
    const body = withHeadAt(0, -0.5)
    expect(groundKickChoiceOf(kicker(-1.2), [body])).not.toBeNull()
    expect(groundKickChoiceOf(kicker(0), [body])).toBeNull()
    expect(groundKickChoiceOf(kicker(0.4), [body])).toBeNull()
  })
  it('chooses none when the body lies out of the reach', () => {
    expect(groundKickChoiceOf(kicker(), [withHeadAt(0, -3)])).toBeNull()
  })
  it(`chooses none when the body lies behind the kicker, past ${GROUND_KICK_AHEAD} degrees off its front`, () => {
    expect(groundKickChoiceOf(kicker(), [withHeadAt(0, 0.5)])).toBeNull()
    expect(groundKickChoiceOf(kicker(), [withHeadAt(0.6, 0.05)])).toBeNull()
  })
})

describe('what a ground kick does at its contact', () => {
  const input = (vitals = createFightVitals()) => ({ vitals, region: 'head' as const, force: 1, lying: lying(0, -0.5), short: 0.01, tolerance: 0.06, x: 0, z: 0 })
  it('is missed when the foot stopped short or the body got up meanwhile (no longer lying)', () => {
    expect(groundKickResultOf({ ...input(), short: 0.2 }).outcome).toBe('missed')
    expect(groundKickResultOf({ ...input(), lying: null }).outcome).toBe('missed')
  })
  it('takes the region\u2019s health', () => {
    const vitals = createFightVitals()
    const before = vitals.state.health
    const result = groundKickResultOf(input(vitals))
    expect(result.outcome).toBe('taken')
    if (result.outcome === 'taken') expect(result.damage).toBeCloseTo(before - vitals.state.health, 9)
  })
  it('knocks out after enough kicks, health never under 0; one more kick on the body out does no damage and keeps health', () => {
    const vitals = createFightVitals()
    let knocked = false
    for (let i = 0; i < 40 && !knocked; i++) {
      const result = groundKickResultOf(input(vitals))
      knocked = result.outcome === 'taken' && result.knockout
    }
    expect(knocked).toBe(true)
    expect(vitals.state.knockedOut).toBe(true)
    expect(vitals.state.health).toBeGreaterThanOrEqual(0)
    const health = vitals.state.health
    const again = groundKickResultOf(input(vitals))
    expect(again).toMatchObject({ outcome: 'taken', damage: 0, knockout: false, unconscious: true })
    expect(vitals.state.health).toBe(health)
    // waking (the end of its rise) lets a blow take health again
    vitals.wake()
    const woken = vitals.state.health
    vitals.take({ zone: 'head', force: 1, blocked: false })
    expect(vitals.state.health).toBeLessThan(woken)
  })
})

describe('the limbs a blow draws in, stopped on the legs of who struck', () => {
  const DT = 1 / 60
  /** What a frame may ask for once the shares are known: each asked is a whole body posed. */
  const POSES = 15
  const blow = (): GroundKicked => ({ region: 'hips', t: DT, side: 1, prone: false, way: [0, 1], push: 0, done: 0 })
  /** One frame with the left arm and the left leg on the player's past these shares, 10 cm deeper by the whole of it; how many poses it took. */
  const frame = (kicked: GroundKicked, dt: number, armL: number, legL: number): number => {
    let poses = 0
    leaveLegsOut(kicked, dt, () => {
      poses++
      const { limbs } = kicked
      return Math.max(0, limbs!.armL - armL, limbs!.legL - legL) / 10
    })
    return poses
  }

  it('finds the share of each again every frame, asking for no pose twice', () => {
    const kicked = blow()
    frame(kicked, DT, 0.5, 0.7)
    for (let i = 0; i < 30; i++) {
      kicked.t += DT
      expect(frame(kicked, DT, 0.5, 0.7)).toBeLessThanOrEqual(POSES)
      // the leg pressed 1.2 cm in the arm or the knee, and no deeper
      for (const [share, room] of [[kicked.limbs!.armL, 0.62], [kicked.limbs!.legL, 0.82]] as const) {
        expect(share).toBeLessThanOrEqual(room + 1e-9)
        expect(share).toBeGreaterThan(room - 0.05)
      }
      expect(kicked.limbs).toMatchObject({ armR: 1, legR: 1 })
    }
  })

  it('a frame of no time at the very start of a blow leaves the shares numbers', () => {
    const kicked: GroundKicked = { ...blow(), t: 0, limbs: { armL: 1, armR: 1, legL: 1, legR: 1 } }
    frame(kicked, 0, 0.5, 0.7)
    for (const share of Object.values(kicked.limbs!)) expect(share).toBe(1)
  })
})
