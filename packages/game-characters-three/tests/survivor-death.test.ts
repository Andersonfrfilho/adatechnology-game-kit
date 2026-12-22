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

type Death = { readonly headSpeed: number; readonly offBalance: number; readonly headEnd: number; readonly pelvisRise: number; readonly moved: number; readonly endError: number; readonly lateMotion: number; readonly yawChange: number }

describe('a survivor who dies', () => {
  const scene = new THREE.Scene()
  const cases = ATTACKS.flatMap((attack) => [false, true].map((crouched) => ({ ...attack, crouched, survivor: survivorOf(`${attack.from}-${crouched}`) })))
  let bodies: SurvivorBodies

  beforeAll(async () => {
    bodies = createSurvivorBodies({ THREE, scene, survivors: cases.map((c) => c.survivor), toolOf: emptyTool, looks: [{ body: { sex: 'male' } }], crouchers: (index) => cases[index]!.crouched })
    const skeleton = bodies.bodies[0]!.skeleton
    while (!Object.values(pure.KNOCKOUT_CLIPS).every(({ down }) => pure.ground.groundKeysReady(skeleton, down))) await new Promise((resolve) => setTimeout(resolve, 50))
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

  let deaths: Death[] = []
  beforeAll(() => {
    for (let k = 0; k < 90; k++) bodies.update(DT)
    const watched = cases.map((c, index) => {
      const body = bodies.bodies[index]!
      const at = (name: string): THREE.Vector3 => {
        const i = body.skeleton.index.get(name)! * 3
        return new THREE.Vector3(body.drawn.position[i], body.drawn.position[i + 1], body.drawn.position[i + 2]).applyEuler(body.root.rotation).add(body.root.position)
      }
      return { c, body, at, yaw: body.root.rotation.y, start: body.root.position.clone(), head: at('head'), standing: at('pelvis').y, pelvis: at('pelvis').y, headSpeed: 0, pelvisRise: 0, offBalance: Infinity, moved: 0, lateMotion: 0 }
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
        w.pelvisRise = Math.max(w.pelvisRise, pelvis.y - w.pelvis)
        w.pelvis = pelvis.y
        if (w.offBalance === Infinity && pelvis.y < pure.FALL_MEASURED_KNOCKOUT.pelvisBelow * w.body.skeleton.measures.stature) w.offBalance = k * DT
        w.moved = Math.max(w.moved, w.body.root.position.distanceTo(w.start))
      }
    }
    deaths = watched.map((w) => {
      const rest = restOf(w.body.skeleton, w.c.side)
      let endError = 0
      for (const name of ['head', 'pelvis', 'ankleL', 'ankleR']) {
        const i = w.body.skeleton.index.get(name)! * 3
        endError = Math.max(endError, Math.hypot(w.body.drawn.position[i]! - rest[i]!, w.body.drawn.position[i + 1]! - rest[i + 1]!, w.body.drawn.position[i + 2]! - rest[i + 2]!))
      }
      return { headSpeed: w.headSpeed, offBalance: w.offBalance, headEnd: w.head.y, pelvisRise: w.pelvisRise, moved: w.moved, endError, lateMotion: w.lateMotion, yawChange: Math.abs(w.body.root.rotation.y - w.yaw) }
    })
    process.stdout.write(`${JSON.stringify(cases.map((c, i) => ({ from: c.from, crouched: c.crouched, ...deaths[i] })))}\n`)
  })

  for (const [index, c] of cases.entries()) {
    it(`hit from the ${c.from}${c.crouched ? ', crouched' : ''}: falls ${c.side} at the pace of a knockout and stays there`, () => {
      const death = deaths[index]!
      const stature = bodies.bodies[index]!.skeleton.measures.stature
      // a body falling about its feet as a rod does: its far end is never faster than sqrt(3 g L)
      expect(death.headSpeed).toBeLessThan(Math.sqrt(3 * GRAVITY * stature))
      // a crouched body is under way already: only the standing one takes the whole measured drop
      if (!c.crouched) expect(death.offBalance).toBeGreaterThanOrEqual(pure.FALL_MEASURED_KNOCKOUT.within - 2 * DT)
      expect(death.offBalance).toBeLessThan(1)
      expect(death.endError).toBeLessThan(0.02)
      expect(death.headEnd).toBeLessThan(0.35)
      expect(death.lateMotion).toBeLessThan(0.02)
      expect(death.moved).toBe(0)
      expect(death.yawChange).toBe(0)
    })
  }
})
