import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { ATTACHMENTS, CALIBERS, WEAPONS, canFit } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createBodyGuns } from '../src/fx/body-guns'
import { createLaserRaycast } from '../src/laser-raycast'

const catalogue = new Map(ATTACHMENTS.map((a) => [a.id, a]))
const CASES = WEAPONS.flatMap((def) => ATTACHMENTS.filter((a) => a.laser).flatMap((part) => {
  const caliber = CALIBERS.find(({ id }) => def.action.kind === 'firearm' && id === def.action.caliber) ?? null
  return part.mounts.filter((mount) => { return canFit(def, part, [], { caliber, catalogue, mount }).ok }).map((mount) => ({ weapon: def.id, id: part.id, mount }))
}))

// Owner, 2026-12-27: "the laser has a problem on every weapon". Every weapon of the arsenal that takes a laser, on every mount, in the hands of the mannequin.
/** Metres from the eye's wall the dot may be off it: walking and the kick move the gun one frame after the ray was measured. */
const MOVING = 0.05
const FRAME = 1 / 60

const bench = (side: 'R' | 'L') => {
  const scene = new THREE.Scene()
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  wall.position.set(0, 0, -6)
  scene.add(wall)
  const camera = new THREE.PerspectiveCamera()
  let clock = 0
  const guns = createBodyGuns()
  guns.lend({ audio: () => null, aim: () => 0, surface: () => undefined, drawing: () => ({ catalogue, raycast: ray }) })
  const ray = createLaserRaycast(THREE, scene, camera, { now: () => (clock += 100) })
  const goes = { speed: 0, crouch: false }
  let pitch = 0
  const gunner = createMannequinGunner({ THREE, guns: { create: (request) => guns.create(request as never) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 }, player: () => ({ pitch, yaw: 0, cameraMode: 'third', running: false, speed: goes.speed, position: gunner.avatar.root.position.toArray() }) as never, camera, side, settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} } })
  const { root } = gunner.avatar
  // as the room marks the body the player sees from
  root.userData.viewmodel = true
  scene.add(root)
  root.rotation.y = Math.PI
  const step = (frames: number): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: goes.speed, crouch: goes.crouch, running: false, down: false, pitch })
      scene.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.updateMatrixWorld(true)
    }
  }
  return { gunner, step, goes, aim: (to: number) => { pitch = to } }
}

const lasersOf = (model: THREE.Object3D, id: string) => {
  const piece = model.getObjectByName(`attachment:${id}`)!
  const meshes = piece.children.filter((node): node is THREE.Mesh => (node as THREE.Mesh).isMesh)
  return { piece, beam: meshes.find((mesh) => (mesh.material as THREE.Material).blending === THREE.AdditiveBlending)!, dot: meshes.find((mesh) => mesh.geometry.type === 'SphereGeometry')! }
}
const shown = (node: THREE.Object3D): boolean => {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (!at.visible) return false
  return true
}

const check = (model: THREE.Object3D, id: string, what: string, within: number): void => {
  const { piece, beam, dot } = lasersOf(model, id)
  expect(shown(beam), `${what}: the beam`).toBe(true)
  expect(shown(dot), `${what}: the dot`).toBe(true)
  const bore = new THREE.Vector3(1, 0, 0).transformDirection(model.matrixWorld)
  expect(new THREE.Vector3(1, 0, 0).transformDirection(piece.matrixWorld).angleTo(bore), `${what}: along the barrel`).toBeLessThan(0.01)
  const end = new THREE.Vector3(0.5, 0, 0).applyMatrix4(beam.matrixWorld), at = dot.getWorldPosition(new THREE.Vector3())
  expect(end.distanceTo(at), `${what}: the dot where the beam ends`).toBeLessThan(0.03)
  expect(Math.abs(at.z + 6), `${what}: the dot on the wall`).toBeLessThan(within)
}

describe('every weapon that takes a laser, on every mount, in the mannequin\'s hands', () => {
  for (const side of ['R', 'L'] as const) {
    it.each(CASES)(`${side} $weapon $id $mount`, ({ weapon, id, mount }) => {
      const { gunner, step, goes, aim } = bench(side)
      gunner.hold(weapon)
      step(10)
      gunner.fitted([{ id, mount, on: true }] as never)
      step(30)
      const model = gunner.gun!.tool.model as THREE.Object3D
      check(model, id, 'standing', 0.02)
      aim(0.25)
      step(40)
      check(model, id, 'aimed up', 0.02)
      aim(0)
      goes.speed = 1.4
      for (let i = 0; i < 4; i++) {
        step(9)
        check(model, id, 'walking', MOVING)
      }
      goes.speed = 0
      step(30)
      gunner.fired(1, false)
      step(3)
      check(model, id, 'in the kick', MOVING)
      step(40)
      gunner.fitted([{ id, mount, on: false }] as never)
      step(90)
      const off = lasersOf(model, id)
      expect([shown(off.beam), shown(off.dot)], 'switched off').toEqual([false, false])
      gunner.fitted([{ id, mount, on: true }] as never)
      step(90)
      gunner.stow(true, 0.5)
      step(150)
      // only a gun the hands can put away goes; the others stay in them
      if (gunner.gun!.tool.holstered) {
        const away = lasersOf(model, id)
        expect([shown(away.beam), shown(away.dot)], 'put away').toEqual([false, false])
      }
      gunner.fitted([] as never)
      step(90)
      expect(model.getObjectByName(`attachment:${id}`), 'taken off').toBeUndefined()
      gunner.dispose()
    })
  }

  it.each(['R', 'L'] as const)('a pistol in each hand (%s first): each laser ends where its own beam meets the wall', (side) => {
    const { gunner, step } = bench(side)
    gunner.hold('glock_17')
    gunner.pair('sig_sauer_p226')
    step(20)
    gunner.fitted([{ id: 'pistol_laser', mount: 'rail_bottom', on: true }] as never)
    gunner.fitted([{ id: 'pistol_laser', mount: 'rail_bottom', on: true }] as never, true)
    step(60)
    for (const gun of [gunner.gun!, gunner.offGun!]) check(gun.tool.model as THREE.Object3D, 'pistol_laser', gun === gunner.offGun ? 'second' : 'first', 0.02)
    gunner.dispose()
  })
})
