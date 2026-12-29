import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { CYLINDER_SWAP, ROUND_TRIP } from '../src/fx/sidearm-cylinder'
import { hasWeaponModel } from '../src/models'
import type { ModelParts } from '../src/models'

// Spec 032, T4.1: loading a revolver one round at a time seen from the body's own eyes, the round going in and the cylinder have to be in the view.
const FRAME = 1 / 60
const STANDS = 40
/** The room's own first person, degrees and shape. */
const FOV = 75
const ASPECT = 16 / 9
/** How near the edge of the view (1) the middle of the cylinder and the round may be: the lower half of the screen is where the hands and the HUD are. */
const INSIDE = 0.4
const ROUNDS = 3
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
const cases = revolvers.flatMap((id) => (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ id, sex, side }))))

const worst = ({ id, sex, side }: (typeof cases)[number]): { readonly cylinder: number; readonly round: number } => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.02, 100)
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'first', running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(id, true)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const at = new THREE.Vector3()
  const edge = (object: THREE.Object3D): number => {
    object.getWorldPosition(at).project(camera)
    return at.z > 1 ? Infinity : Math.max(Math.abs(at.x), Math.abs(at.y))
  }
  let cylinder = 0, round = 0, time = 0
  const step = (): void => {
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.viewEye(camera.position)
    camera.updateMatrixWorld(true)
  }
  for (let i = 0; i < STANDS; i++) step()
  expect(gunner.act('reload', undefined, false, ROUNDS)).toBe(true)
  const { tool } = gunner.gun!
  while (time < CYLINDER_SWAP.back + ROUNDS * ROUND_TRIP.seconds) {
    step()
    time += FRAME
    const gone = time - CYLINDER_SWAP.back
    if (gone < 0) continue
    const s = (gone % ROUND_TRIP.seconds) / ROUND_TRIP.seconds
    // from where the hand presents it behind the chamber until it is in
    if (s < ROUND_TRIP.before || s >= ROUND_TRIP.seated) continue
    tool.model.updateMatrixWorld(true)
    cylinder = Math.max(cylinder, edge((tool as unknown as { readonly parts: ModelParts }).parts.cylinder!))
    const single = tool.model.getObjectByName('revolver-round')!
    expect(single.visible).toBe(true)
    round = Math.max(round, edge(single))
  }
  gunner.dispose()
  return { cylinder, round }
}

describe('a revolver loaded one round at a time seen from the own eyes', () => {
  it.each(cases)('$id, $sex, $side: the cylinder and each round going in are in the view', (one) => {
    const found = worst(one)
    expect(found.cylinder).toBeLessThan(INSIDE)
    expect(found.round).toBeLessThan(INSIDE)
  }, 60000)
})
