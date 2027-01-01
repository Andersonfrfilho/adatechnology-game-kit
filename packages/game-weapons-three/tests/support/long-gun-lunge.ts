import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../../src/fx/body-guns'
import { gunInBody } from './gun-in-body'

// Owner, 2026-12-27: the blow with the butt "não tem muito a ver" in the third person. The whole body does it (USMC, "Marine Bayonet Training", FMFM 1-1, 303 to 305): the foot behind passes ahead, the
// hips and the shoulders go round, and the butt comes in last. Measured on the drawn body, the frames of the blow one by one.
const FRAME = 1 / 60
export const GUNS = Object.keys(LONG_GUNS)
/** The frames of a gun's blow: where it lands and where it ends. */
const framesOf = (weapon: string) => ({ LANDS: Math.round(LONG_GUNS[weapon]!.butt.lands / FRAME), END: Math.ceil(LONG_GUNS[weapon]!.butt.seconds / FRAME) })

export const scene = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', cameraMode: 'first' | 'third' = 'third', vest: 'none' | 'bare' | 'loaded' = 'none') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: vest === 'loaded' ? 'chest' : 'waist', pouch: vest === 'loaded' ? 'chest' : 'waist', vest: vest !== 'none', supportGrip: 'wrap', finishes: {} },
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

export type Seen = { readonly butt: THREE.Vector3; readonly hips: number; readonly shoulders: number; readonly pelvis: THREE.Vector3; readonly rear: THREE.Vector3; readonly front: THREE.Vector3; readonly off: number; readonly looks: number }
/** The whole blow, frame by frame, at a point of the world or at nobody. */
export const blow = (made: ReturnType<typeof scene>, at: readonly [number, number, number] | null, each?: () => void): readonly Seen[] => {
  const { gunner, step, joint, buttAt, round, side, END } = made
  const other = side === 'R' ? 'L' : 'R'
  const look = (): Seen => {
    const head = new THREE.Vector3(0, 0, 1).applyQuaternion(gunner.avatar.root.getObjectByName('head')!.getWorldQuaternion(new THREE.Quaternion()))
    return { butt: buttAt(), hips: round('hip'), shoulders: round('shoulder'), pelvis: joint('pelvis'), rear: joint(`toes${side}`), front: joint(`toes${other}`), off: Math.max(gunner.reach!.R.positionError, gunner.reach!.L.positionError), looks: (Math.atan2(head.x, -head.z) * 180) / Math.PI }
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
/** A blow at each point, one after the other from the same body: the butt lands there, both hands on the gun, the eyes on it, nothing in the body. */
export const landsClean = ({ weapon, side, sex, vest = 'none' }: { readonly weapon: string; readonly side: 'R' | 'L'; readonly sex: 'male' | 'female'; readonly vest?: 'none' | 'bare' | 'loaded' }, points: readonly (readonly [number, number, number] | ((shoulder: THREE.Vector3) => readonly [number, number, number]))[], /** Which way the head is to be turned for it, degrees: ahead, when left out. */ bearing = (_at: readonly [number, number, number]): number => 0): void => {
  const made = scene(weapon, side, sex, 'third', vest), { LANDS, END } = made
  for (const at of points) {
    const point = typeof at === 'function' ? at(made.gunner.shoulder(new THREE.Vector3())) : at
    let deepest = 0, frame = 0, part = '', nearest = Infinity
    const seen = blow(made, point, () => {
      if (frame === LANDS) nearest = made.plate().reduce((least, corner) => Math.min(least, corner.distanceTo(new THREE.Vector3(...point))), Infinity)
      // out of the pocket and back into it the butt passes the arm (`long-gun-in-body.test.ts` holds that)
      if (++frame % 3 !== 0 || frame < 15 || frame > END - 14) return
      const found = gunInBody(made.gunner.avatar.root, made.gunner.gun!.tool.model)
      if (found.depth > deepest) [deepest, part] = [found.depth, `${found.part} at ${frame}`]
    })
    expect(nearest, 'the butt off the point').toBeLessThan(0.03)
    expect(Math.max(...seen.map((now) => now.off)), 'a hand off the gun').toBeLessThan(0.03)
    expect(Math.abs(seen[LANDS + 1]!.looks - bearing(point)), 'the head off who is struck').toBeLessThan(15)
    expect(deepest * 1000, part).toBeLessThan(15)
    made.step(30)
  }
  made.gunner.dispose()
}

/** Where somebody in front is struck, metres from between the feet. */
export const PLACES = [['head', [0, 1.6, -0.98]], ['chest', [0, 1.3, -0.98]], ['ribs of the gun side', [0.14, 1.2, -0.95]], ['ribs of the other', [-0.14, 1.2, -0.95]], ['stomach', [0, 1.08, -0.95]], ['chest, near', [0, 1.3, -0.85]]] as const

const BODIES = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

/** Over a plate carrier, with nothing on it or with the holster and the shells there. */
export const overCarrier = (vest: 'bare' | 'loaded'): void => void describe(`the butt stroke of a long gun over a plate carrier, ${vest}, seen from outside`, () => {
  it.each(BODIES.flatMap((body) => PLACES.map(([place, at]) => ({ ...body, place, at }))))('$weapon $side $sex, the $place: it lands there, both hands on the gun, nothing in the body', ({ at, ...body }) => {
    landsClean({ ...body, vest }, [at])
  }, 120_000)
})

/** How far from the working shoulder a head off to a side is, metres; how far to the working side of the middle, and how high. */
const REACH = 0.95
const ASIDE = [-0.22, -0.15, 0.15, 0.22], HEIGHTS = [1.5, 1.58, 1.65]

/** At a head off to a side. */
export const atHeadAside = (vest: 'none' | 'bare', hand: 'R' | 'L'): void => void describe(`the butt stroke of a long gun at a head off to a side, ${hand}, seen from outside${vest === 'none' ? '' : ', over a plate carrier'}`, () => {
  it.each(BODIES.filter(({ side }) => side === hand).flatMap((body) => ASIDE.map((aside) => ({ ...body, aside }))))('$weapon $side $sex, $aside m to the working side: it lands there, both hands on the gun, nothing in the body', ({ aside, ...body }) => {
    const across = body.side === 'R' ? aside : -aside
    landsClean({ ...body, vest }, HEIGHTS.map((up) => ({ x, y, z }: THREE.Vector3) => [across, up, z - Math.sqrt(REACH ** 2 - (up - y) ** 2 - (across - x) ** 2)] as const), ([x, , z]) => (Math.atan2(x, -z) * 180) / Math.PI)
  }, 180_000)
})
