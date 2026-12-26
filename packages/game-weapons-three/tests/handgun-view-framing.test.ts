import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-26: seen from the body's own eyes the pistol at the aim seemed turned to the left (its grip was 13 cm off the middle), and running with it in the high guard it left the view by its edge.
const FRAME = 1 / 60
const STANDS = 40
const FRAMES = 200
const READ_FROM = 120
/** The room's own first person, degrees and shape. */
const FOV = 75
const ASPECT = 16 / 9
/** How far from the middle of the view the barrel may be at the aim in both hands, metres. */
const OFF_MIDDLE = 0.05
/** The share of the gun that may be past the edges of the view. */
const CUT_OFF = 0.02

const seen = ({ sex, side, guard, speed }: { readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly guard: 'high' | null; readonly speed: number }): { readonly across: number; readonly cut: number } => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.02, 100)
  let now = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: 0, yaw: 0, cameraMode: 'first', running: now > 2, speed: now, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold('glock_17')
  gunner.guard = guard
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const at = new THREE.Vector3()
  let across = 0, cut = 0
  for (let i = 0; i < FRAMES; i++) {
    now = i < STANDS ? 0 : speed
    root.position.z -= now * FRAME
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: now, running: now > 2, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    gunner.avatar.viewEye(camera.position)
    camera.updateMatrixWorld(true)
    if (i < READ_FROM) continue
    const { model } = gunner.gun!.tool
    model.updateMatrixWorld(true)
    across = Math.max(across, Math.abs(camera.worldToLocal(model.getWorldPosition(at)).x))
    let all = 0, past = 0
    model.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const points = mesh.geometry.getAttribute('position')
      for (let k = 0; k < points.count; k++) {
        at.fromBufferAttribute(points, k).applyMatrix4(mesh.matrixWorld).project(camera)
        all++
        if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || at.z > 1) past++
      }
    })
    cut = Math.max(cut, past / all)
  }
  gunner.dispose()
  return { across, cut }
}

describe('a handgun in the view of the body that holds it', () => {
  const BODIES = (['male', 'female'] as const).flatMap((sex) => (['R', 'L'] as const).map((side) => ({ sex, side })))
  it.each(BODIES)('$sex, $side: at the aim in both hands it is near the middle, standing and walking', (body) => {
    for (const speed of [0, 1.3]) expect(seen({ ...body, guard: null, speed }).across).toBeLessThan(OFF_MIDDLE)
  }, 60000)
  it.each(BODIES)('$sex, $side: in the high guard it stays in the view, standing, walking and running', (body) => {
    for (const speed of [0, 1.3, 3.6]) expect(seen({ ...body, guard: 'high', speed }).cut).toBeLessThan(CUT_OFF)
  }, 60000)
})
