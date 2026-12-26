import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-26: "em um dos prints notei algo entrando na pele". Run up against somebody, the free hand swung into their chest, its wrist showing through the skin, and a gun left at the aim went through them.
const FRAME = 1 / 60
/** The ground speeds of a walk and of a run, metres a second. */
const WALK = 1.4, RUN = 4.2
/** The room stops a body this far from the middle of the other one, whose chest is this deep, metres. */
const STOPS = 0.57, CHEST = 0.12
/** Over this height a gun carried muzzle up is beside the neck, in the air, metres. */
const SHOULDERS = 1.45
/** What a hand may brush their chest by as a run ends against it, metres. */
const BRUSHES = 0.04
/** Where it starts from, and how long it is looked at once it stands there. */
const FROM = 3, STANDS = 60
const HANDS = ['wristR', 'wristL', 'middleMCPR', 'middleMCPL'] as const

type Approach = { readonly speed: number; readonly mode: 'first' | 'third'; readonly guard: 'high' | null; readonly side?: 'R' | 'L' }
const farthestIn = ({ speed, mode, guard, side = 'R' }: Approach): number => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(72, 4 / 3, 0.01, 50)
  let going = speed
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, pitch: 0, cameraMode: mode, running: going > WALK, speed: going, position: gunner.avatar.root.position.toArray() }) as never,
    nearest: (out: THREE.Vector3) => Boolean(out.set(0, 0, -FROM)),
    camera,
    side,
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, oneHanded: false },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold('glock_17')
  gunner.guard = guard
  const { root, mannequin } = gunner.avatar
  root.rotation.y = Math.PI
  const at = new THREE.Vector3(), eye = new THREE.Vector3()
  let deepest = -Infinity
  const step = (): void => {
    gunner.avatar.update(FRAME, { speed: going, running: going > WALK, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    camera.position.copy(gunner.avatar.eye(eye))
    camera.updateMatrixWorld(true)
    gunner.update(FRAME, false)
    root.updateMatrixWorld(true)
  }
  going = 0
  for (let i = 0; i < 30; i++) step()
  going = speed
  for (let i = 0, stood = 0; stood < STANDS; i++) {
    if (i > 600) throw new Error('it never gets there')
    root.position.z = Math.max(STOPS - FROM, root.position.z - going * FRAME)
    if (root.position.z <= STOPS - FROM) {
      stood++
      going = 0
    }
    step()
    const { muzzle, model } = gunner.gun!.tool as unknown as { muzzle: { x: number; y: number; z: number }; model: THREE.Object3D }
    const points = [...HANDS.map((id) => mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())), model.localToWorld(at.set(muzzle.x, muzzle.y, muzzle.z)).clone()]
    for (const { y, z } of points) if (y < SHOULDERS) deepest = Math.max(deepest, -(FROM - CHEST) - z)
  }
  return deepest
}

describe('a pistol before somebody it is run up against', () => {
  it.each<Approach>([
    { speed: RUN, mode: 'first', guard: null }, { speed: RUN, mode: 'third', guard: null }, { speed: RUN, mode: 'first', guard: 'high' }, { speed: RUN, mode: 'third', guard: 'high', side: 'L' },
    { speed: WALK, mode: 'first', guard: null }, { speed: WALK, mode: 'third', guard: null }, { speed: WALK, mode: 'third', guard: 'high' },
  ])('at $speed m/s, $mode person, guard $guard: neither hand nor the gun goes into them', (approach) => {
    expect(farthestIn(approach)).toBeLessThan(BRUSHES)
  }, 60000)
})
