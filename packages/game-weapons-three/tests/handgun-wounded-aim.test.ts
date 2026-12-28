import { createWoundCapabilities } from '@adatechnology/game-characters'
import type { WoundRegion } from '@adatechnology/game-characters'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

/** A body bent over its belly or staggering still aims where it looks: the barrel stays along the view, and near the eyes. */
const FRAME = 1 / 60
/** Degrees the barrel may be off the view, and metres the gun may go from where it was before the eyes (the walk of a healthy body: 3 cm). */
const OFF = 0.1
const STRAYS = 0.035

const aimOf = (view: 'first' | 'third', speed: number, wound: WoundRegion, pitch: number): { readonly off: number; readonly strays: number } => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  let now = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch, yaw: 0, cameraMode: view, running: false, speed: now, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold('glock_17')
  const wounds = createWoundCapabilities()
  gunner.avatar.setWounds(wounds.capabilities)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const at = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion()
  const look = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch))
  let off = 0
  const spots: THREE.Vector3[] = []
  for (let i = 0; i < 420; i++) {
    now = i < 30 ? 0 : speed
    if (i === 60) wounds.wound(wound, 0.9)
    wounds.step(FRAME)
    root.position.z -= now * FRAME
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: now, running: false, crouch: false, down: false, pitch })
    root.updateMatrixWorld(true)
    gunner.avatar.viewEye(camera.position)
    if (i < 90) continue
    const { model } = gunner.gun!.tool
    way.set(1, 0, 0).applyQuaternion(model.getWorldQuaternion(turn))
    off = Math.max(off, way.angleTo(look))
    spots.push(model.getWorldPosition(at).clone().sub(camera.position))
  }
  gunner.dispose()
  const strays = Math.max(...spots.map((spot) => spot.distanceTo(spots[0]!)))
  return { off: (off * 180) / Math.PI, strays }
}

it.each((['first', 'third'] as const).flatMap((view) => (['stomach', 'head'] as const).map((wound) => ({ view, wound }))))('$view person, hurt in the $wound: the barrel stays on the crosshair, standing and walking', ({ view, wound }) => {
  for (const speed of [0, 1]) for (const pitch of [-0.5, 0, 0.5]) {
    const { off, strays } = aimOf(view, speed, wound, pitch)
    expect(off).toBeLessThan(OFF)
    expect(strays).toBeLessThan(STRAYS)
  }
}, 60_000)
