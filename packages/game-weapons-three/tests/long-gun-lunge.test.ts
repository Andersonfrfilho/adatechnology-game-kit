import { MANNEQUIN_WHIP, createMannequinGunner, createMannequinTarget, createWhipAim } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// Owner, 2026-12-27: the blow with the butt "não tem muito a ver" in the third person. The whole body does it (USMC, "Marine Bayonet Training", FMFM 1-1, 303 to 305): the foot behind passes ahead, the
// hips and the shoulders go round, and the butt comes in last. Measured on the drawn body, the frames of the blow one by one.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)
/** The frames of a gun's blow: where it lands and where it ends. */
const framesOf = (weapon: string) => ({ LANDS: Math.round(LONG_GUNS[weapon]!.butt.lands / FRAME), END: Math.ceil(LONG_GUNS[weapon]!.butt.seconds / FRAME) })

const scene = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', cameraMode: 'first' | 'third' = 'third') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.updateMatrixWorld(true)
    }
  }
  root.rotation.y = Math.PI
  step(60)
  const joint = (id: string): THREE.Vector3 => root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3())
  const { parts } = gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }
  /** The middle of the butt plate. */
  const buttAt = (): THREE.Vector3 => parts.pump!.parent!.localToWorld(new THREE.Vector3(0, -0.06, 0))
  /** The plate of the butt: its middle, its heel and its toe, and between them. */
  const plate = (): THREE.Vector3[] => [0, -0.03, -0.06, -0.09, -0.12].map((y) => parts.pump!.parent!.localToWorld(new THREE.Vector3(0, y, 0)))
  /** How far round the line from one joint to the other is, degrees, the working side ahead positive. */
  const round = (part: 'hip' | 'shoulder'): number => {
    const across = joint(`${part}${side === 'R' ? 'L' : 'R'}`).sub(joint(`${part}${side}`))
    return (Math.atan2(across.z, Math.abs(across.x)) * 180) / Math.PI
  }
  return { gunner, step, joint, buttAt, plate, round, side, ...framesOf(weapon) }
}

type Seen = { readonly butt: THREE.Vector3; readonly hips: number; readonly shoulders: number; readonly pelvis: THREE.Vector3; readonly rear: THREE.Vector3; readonly front: THREE.Vector3; readonly off: number; readonly looks: number }
/** The whole blow, frame by frame, at a point of the world or at nobody. */
const blow = (made: ReturnType<typeof scene>, at: readonly [number, number, number] | null, each?: () => void): readonly Seen[] => {
  const { gunner, step, joint, buttAt, round, side, END } = made
  const other = side === 'R' ? 'L' : 'R'
  const look = (): Seen => {
    const head = new THREE.Vector3(0, 0, 1).applyQuaternion(gunner.avatar.root.getObjectByName('head')!.getWorldQuaternion(new THREE.Quaternion()))
    return { butt: buttAt(), hips: round('hip'), shoulders: round('shoulder'), pelvis: joint('pelvis'), rear: joint(`toes${side}`), front: joint(`toes${other}`), off: Math.max(gunner.reach!.R.positionError, gunner.reach!.L.positionError), looks: Math.abs((Math.atan2(head.x, -head.z) * 180) / Math.PI) }
  }
  const seen = [look()]
  expect(gunner.whip(at && ((point) => void point.set(...at)))).toBe(true)
  for (let i = 0; i < END + 2; i++) {
    step()
    each?.()
    seen.push(look())
  }
  return seen
}
/** The frame a value has gone half of its way from its least to its most before the landing. */
const halfway = (values: readonly number[], LANDS: number): number => {
  const until = values.slice(0, LANDS + 2), least = Math.min(...until), from = until.indexOf(least), most = Math.max(...until)
  return until.findIndex((value, i) => i > from && value >= (least + most) / 2)
}

const BODIES = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

describe('the butt stroke of a long gun, seen from outside', () => {
  it.each(BODIES)('$weapon $side $sex: the hips, the shoulders and the foot behind go into it, one after the other, and come back', ({ weapon, side, sex }) => {
    const made = scene(weapon, side, sex), { LANDS } = made
    const seen = blow(made, null)
    const [first] = seen, lands = seen[LANDS + 1]!, last = seen.at(-1)!
    const least = (key: 'hips' | 'shoulders'): number => Math.min(...seen.slice(0, LANDS).map((at) => at[key]))
    expect(lands.hips - least('hips'), 'the hips').toBeGreaterThan(55)
    expect(lands.shoulders - least('shoulders'), 'the shoulders').toBeGreaterThan(70)
    expect(first!.pelvis.z - lands.pelvis.z, 'the weight goes ahead').toBeGreaterThan(0.18)
    expect(first!.rear.z - lands.rear.z, 'the foot behind passes').toBeGreaterThan(0.4)
    expect(Math.max(...seen.slice(0, LANDS).map((at) => at.rear.y)) - first!.rear.y, 'it is lifted').toBeGreaterThan(0.04)
    expect(Math.max(...seen.map((at) => at.front.distanceTo(first!.front))), 'the other one stands').toBeLessThan(0.02)
    const drawn = Math.max(...seen.slice(0, LANDS).map((at) => at.butt.z))
    expect(drawn - lands.butt.z, 'the way of the butt').toBeGreaterThan(0.8)
    // no rigid block: the hips lead, the chest follows, the arms are last
    const hips = halfway(seen.map((at) => at.hips), LANDS), chest = halfway(seen.map((at) => at.shoulders - at.hips), LANDS), arms = halfway(seen.map((at) => -at.butt.z), LANDS)
    expect(chest - hips, `hips ${hips}, chest ${chest}`).toBeGreaterThanOrEqual(2)
    expect(arms - hips, `hips ${hips}, butt ${arms}`).toBeGreaterThanOrEqual(3)
    expect(Math.abs(last.hips - first!.hips), 'back in the stance').toBeLessThan(1.5)
    expect(last.butt.distanceTo(first!.butt)).toBeLessThan(0.02)
    expect(last.rear.distanceTo(first!.rear)).toBeLessThan(0.01)
    made.gunner.dispose()
  })

  const PLACES = [['head', [0, 1.6, -0.98]], ['chest', [0, 1.3, -0.98]], ['ribs of the gun side', [0.14, 1.2, -0.95]], ['ribs of the other', [-0.14, 1.2, -0.95]], ['stomach', [0, 1.08, -0.95]], ['chest, near', [0, 1.3, -0.85]]] as const
  it.each(BODIES.flatMap((body) => PLACES.map(([place, at]) => ({ ...body, place, at }))))('$weapon $side $sex, the $place: the butt lands there, both hands on the gun, the eyes on it, nothing in the body', ({ weapon, side, sex, at }) => {
    const made = scene(weapon, side, sex), { LANDS, END } = made
    let deepest = 0, frame = 0, part = '', nearest = Infinity
    const seen = blow(made, at, () => {
      if (frame === LANDS) nearest = made.plate().reduce((least, corner) => Math.min(least, corner.distanceTo(new THREE.Vector3(...at))), Infinity)
      // out of the pocket and back into it the butt passes the arm (`long-gun-in-body.test.ts` holds that)
      if (++frame % 3 !== 0 || frame < 15 || frame > END - 14) return
      const found = gunInBody(made.gunner.avatar.root, made.gunner.gun!.tool.model)
      if (found.depth > deepest) [deepest, part] = [found.depth, `${found.part} at ${frame}`]
    })
    expect(nearest, 'the butt off the point').toBeLessThan(0.03)
    expect(Math.max(...seen.map((now) => now.off)), 'a hand off the gun').toBeLessThan(0.03)
    expect(seen[LANDS + 1]!.looks, 'the head off who is struck').toBeLessThan(15)
    expect(deepest * 1000, part).toBeLessThan(15)
    made.gunner.dispose()
  })

  it.each(BODIES)('$weapon $side $sex: with somebody there the butt stops on the skin, on the way in and out, and the foot that passes stays off theirs', ({ weapon, side, sex }) => {
    for (const [region, height] of [['head', 1.62], ['chest', 1.32], ['stomach', 1.08]] as const) {
      const made = scene(weapon, side, sex)
      const target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, -1.08], yaw: 0 })
      target.avatar.root.updateMatrixWorld(true)
      const aim = createWhipAim(MANNEQUIN_WHIP.regions), { lunges } = made.gunner.gun!.tool
      const shoulder = made.gunner.shoulder(new THREE.Vector3()).toArray()
      const lock = aim.lock([target], { eye: [0, 1.62, 0], look: [0, height - 1.62, -1], shoulder, yaw: Math.PI, reach: lunges!.reach, step: lunges!.step })!
      expect(lock.region).toBe(region)
      const point = new THREE.Vector3()
      aim.follow(lock, shoulder, point)
      let deepest = 0, frame = 0, part = ''
      const seen = blow(made, point.toArray(), () => {
        if (++frame % 2 !== 0) return
        const found = gunInBody(target.avatar.root, made.gunner.gun!.tool.model)
        if (found.depth > deepest) [deepest, part] = [found.depth, `${found.part} at ${frame}`]
      })
      expect(deepest * 1000, `${region}: ${part}`).toBeLessThan(35)
      const toes = target.avatar.root.getObjectByName('toesL')!.getWorldPosition(new THREE.Vector3()).z
      expect(Math.min(...seen.map((at) => at.rear.z)) - toes, 'the feet').toBeGreaterThan(0.15)
      target.dispose()
      made.gunner.dispose()
    }
  })

  it.each(BODIES)('$weapon $side $sex: from its own eyes the blow is the one it was: the arms and the gun, no step', ({ weapon, side, sex }) => {
    const made = scene(weapon, side, sex, 'first')
    const seen = blow(made, null)
    expect(Math.max(...seen.map((at) => at.rear.distanceTo(seen[0]!.rear)))).toBeLessThan(0.02)
    expect(Math.max(...seen.map((at) => Math.abs(at.hips - seen[0]!.hips)))).toBeLessThan(6)
    made.gunner.dispose()
  })
})
