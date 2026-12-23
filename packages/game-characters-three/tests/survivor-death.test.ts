import { skeleton as pure } from '@adatechnology/game-characters'
import type { Survivor } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createSurvivorBodies } from '../src'
import type { HeldTool, SurvivorBodies } from '../src'

/**
 * A survivor who dies falls (owner: every fall has its own animation by cause, never the clip of lying down): the SDK's knockout fall to the side the attack throws it, from the pose it died in,
 * held on the floor. The drawing in the two cameras is checked by prints, outside the CI (§9).
 */

const DT = 1 / 60
const GRAVITY = 9.81
/** Seconds drawn after the death: past the settling and the rock of any knockout fall. */
const WATCHED = 4
const BLADE = 0.4
const YAW = 0.7

/** A tool with nothing to hold: the rig hangs an empty model on the wrist. */
const emptyTool = (): HeldTool => {
  const anchor = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const haft = { along: 0, depth: 0.02, half: 0.015 }
  return { id: 'empty', side: 'R', hands: 1, model: new THREE.Group(), working: anchor, workingNow: anchor, support: null, hafts: { working: haft, support: null }, blade: BLADE, motionOf: () => undefined, place: () => ({}), dispose: () => undefined }
}

const survivorOf = (id: string): Survivor => ({ id, gun: undefined as never, x: 2, z: -3, yaw: YAW, speed: 0, pitch: 0, hp: 100, alive: true, state: 'aim', target: -1, deadFor: 0, blowX: 0, blowZ: 0, fired: 0 })

/** The way the attack throws the body, in its own frame (+x left, +z front), and the knockout clip of that side. */
const ATTACKS = [
  { from: 'front', thrown: [0, -1], side: 'back' },
  { from: 'right', thrown: [1, 0], side: 'left' },
  { from: 'left', thrown: [-1, 0], side: 'right' },
] as const

type Death = { readonly headRise: number; readonly headSpeed: number; readonly offBalance: number; readonly headEnd: number; readonly pelvisRise: number; readonly moved: number; readonly firstStep: number; readonly endError: number; readonly lateMotion: number; readonly yawChange: number }

describe('a survivor who dies', () => {
  const scene = new THREE.Scene()
  const cases = ATTACKS.flatMap((attack) => [false, true].map((crouched) => ({ ...attack, crouched, survivor: survivorOf(`${attack.from}-${crouched}`) })))
  let bodies: SurvivorBodies

  beforeAll(() => {
    bodies = createSurvivorBodies({ THREE, scene, survivors: cases.map((c) => c.survivor), toolOf: emptyTool, looks: [{ body: { sex: 'male' } }], crouchers: (index) => cases[index]!.crouched })
    // every body's knockout falls solved here (reading the keys solves them), whatever the drawing asked for: nothing here waits on the frames off the drawing. The lying clip too, so a
    // body that only lay down would show it
    const falls = ['prone_idle', ...Object.values(pure.KNOCKOUT_CLIPS).map(({ down }) => down as string)]
    for (const { skeleton } of bodies.bodies) for (const animation of pure.ground.groundAnimationsOf(skeleton)) if (falls.includes(animation.id)) expect(animation.keys.length).toBeGreaterThan(0)
  }, 120_000)

  afterAll(() => bodies.dispose())

  /** The last posture of the knockout clip of `side`, joint positions in the body's frame. */
  const restOf = (skeleton: pure.Skeleton, side: keyof typeof pure.KNOCKOUT_CLIPS): Float64Array => {
    const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === pure.KNOCKOUT_CLIPS[side].down)!
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const t = animation.duration - 1e-6
    pure.samplePose(pure.compileSequence(skeleton, animation), t, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
    return Float64Array.from(posed.position)
  }

  /** The fastest the head goes in the SDK's own knockout fall of `side` from standing, on the floor, as played. */
  const clipHeadSpeedOf = (skeleton: pure.Skeleton, direction: readonly [number, number]): number => {
    const plan = pure.fallOf(skeleton, { cause: 'knockout', direction, energy: 1 }, 0.5)!
    const motion = pure.fallMotionOf(skeleton, plan, undefined, true, 0.5)
    const animation = pure.ground.groundAnimationsOf(skeleton).find((entry) => entry.id === plan.down)!
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const head = skeleton.index.get('head')! * 3
    const before = new THREE.Vector3()
    const now = new THREE.Vector3()
    let fastest = 0
    for (let k = 0; k * DT <= WATCHED; k++) {
      const t = motion.sample(k * DT, pose)
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, t, posed)
      now.fromArray(posed.position, head)
      if (k > 0) fastest = Math.max(fastest, now.distanceTo(before) / DT)
      before.copy(now)
    }
    return fastest
  }

  let deaths: Death[] = []
  beforeAll(() => {
    for (let k = 0; k < 90; k++) bodies.update(DT)
    const watched = cases.map((c, index) => {
      const body = bodies.bodies[index]!
      const at = (name: string): THREE.Vector3 => {
        const i = body.skeleton.index.get(name)! * 3
        return new THREE.Vector3(body.drawn.position[i], body.drawn.position[i + 1], body.drawn.position[i + 2]).applyEuler(body.root.rotation).add(body.root.position)
      }
      return { c, body, at, yaw: body.root.rotation.y, start: body.root.position.clone(), hips: at('pelvis'), firstStep: 0, head: at('head'), died: at('head').y, pelvis: at('pelvis').y, headRise: 0, headSpeed: 0, pelvisRise: 0, offBalance: Infinity, lateMotion: 0 }
    })
    for (const { c } of watched) {
      const [x, z] = c.thrown
      Object.assign(c.survivor, { alive: false, state: 'dead', hp: 0, blowX: x * Math.cos(YAW - BLADE) + z * Math.sin(YAW - BLADE), blowZ: -x * Math.sin(YAW - BLADE) + z * Math.cos(YAW - BLADE) })
    }
    for (let k = 1; k * DT <= WATCHED; k++) {
      bodies.update(DT)
      for (const w of watched) {
        const head = w.at('head')
        const pelvis = w.at('pelvis')
        const speed = head.distanceTo(w.head) / DT
        w.headSpeed = Math.max(w.headSpeed, speed)
        if (k * DT > WATCHED - 1) w.lateMotion = Math.max(w.lateMotion, speed)
        w.head = head
        w.headRise = Math.max(w.headRise, head.y - w.died)
        w.pelvisRise = Math.max(w.pelvisRise, pelvis.y - w.pelvis)
        w.pelvis = pelvis.y
        if (w.offBalance === Infinity && pelvis.y < pure.FALL_MEASURED_KNOCKOUT.pelvisBelow * w.body.skeleton.measures.stature) w.offBalance = k * DT
        if (k === 1) w.firstStep = Math.hypot(pelvis.x - w.hips.x, pelvis.z - w.hips.z)
      }
    }
    deaths = watched.map((w) => {
      const rest = restOf(w.body.skeleton, w.c.side)
      let endError = 0
      for (const name of ['head', 'pelvis', 'ankleL', 'ankleR']) {
        const i = w.body.skeleton.index.get(name)! * 3
        endError = Math.max(endError, Math.hypot(w.body.drawn.position[i]! - rest[i]!, w.body.drawn.position[i + 1]! - rest[i + 1]!, w.body.drawn.position[i + 2]! - rest[i + 2]!))
      }
      return { headRise: w.headRise, headSpeed: w.headSpeed, offBalance: w.offBalance, headEnd: w.head.y, pelvisRise: w.pelvisRise, moved: w.body.root.position.distanceTo(w.start), firstStep: w.firstStep, endError, lateMotion: w.lateMotion, yawChange: Math.abs(w.body.root.rotation.y - w.yaw) }
    })
    process.stdout.write(`${JSON.stringify(cases.map((c, i) => ({ from: c.from, crouched: c.crouched, ...deaths[i] })))}\n`)
  })

  for (const [index, c] of cases.entries()) {
    it(`hit from the ${c.from}${c.crouched ? ', crouched' : ''}: falls ${c.side} at the pace of a knockout and stays there`, () => {
      const death = deaths[index]!
      // no faster than the clip it plays (a tenth over: the pose it starts from and its own seed)
      expect(death.headSpeed).toBeLessThan(clipHeadSpeedOf(bodies.bodies[index]!.skeleton, c.thrown) * 1.1)
      // a dead body does not come up: crouched, it falls from the crouch
      expect(death.headRise).toBeLessThan(0.05)
      // a crouched body is under way already: only the standing one takes the whole measured drop
      if (!c.crouched) expect(death.offBalance).toBeGreaterThanOrEqual(pure.FALL_MEASURED_KNOCKOUT.within - 2 * DT)
      expect(death.offBalance).toBeLessThan(1)
      expect(death.endError).toBeLessThan(0.02)
      expect(death.headEnd).toBeLessThan(0.35)
      expect(death.lateMotion).toBeLessThan(0.02)
      expect(death.moved).toBeLessThan(1e-9)
      // the frame it dies draws it where it was: the hips do not jump over the floor
      expect(death.firstStep).toBeLessThan(0.01)
      expect(death.yawChange).toBe(0)
    })

    // a body falling about its feet as a rod does: its far end is never faster than sqrt(3 g L)
    it(`hit from the ${c.from}${c.crouched ? ', crouched' : ''}: the head is no faster than a body can fall`, () => {
      expect(deaths[index]!.headSpeed).toBeLessThan(Math.sqrt(3 * GRAVITY * bodies.bodies[index]!.skeleton.measures.stature))
    })
  }
})
