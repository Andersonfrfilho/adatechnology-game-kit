import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

const FRAME = 1 / 60
const eyes = new THREE.Vector3()
const rig = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', holster: 'waist' | 'thigh' = 'waist') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const view = { pitch: 0, aim: 0, mode: 'first' as 'first' | 'third' }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => view.aim },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: view.pitch, cameraMode: view.mode }) as never,
    camera,
    side,
    settings: { sex, holster, pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const at = (id: string): THREE.Vector3 => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
  const play = (frames: number, speed = 0, each?: () => void): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      gunner.avatar.update(FRAME, { speed, running: false, crouch: gunner.lying, down: false, pitch: view.pitch })
      gunner.avatar.root.updateMatrixWorld(true)
      camera.position.copy(gunner.avatar.eye(eyes))
      each?.()
    }
  }
  /** The lowest corner of what is worn and held, by name. */
  const lowest = (): [string, number][] => {
    const found = new Map<string, number>()
    const point = new THREE.Vector3()
    gunner.avatar.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return
      const spots = mesh.geometry.getAttribute('position')
      // what a wound shows is drawn only once it is there
      for (let up: THREE.Object3D | null = object; up; up = up.parent) if (!up.visible) return
      let name = object.name
      for (let up = object.parent; up && up !== gunner.avatar.root; up = up.parent) if (up.name) name = `${up.name}>${name}`
      for (let i = 0; i < spots.count; i++) {
        const y = point.fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).y
        if (y < (found.get(name) ?? Infinity)) found.set(name, y)
      }
    })
    return [...found].sort((a, b) => a[1] - b[1])
  }
  return { gunner, view, at, play, lowest }
}

/** How far a hand may be off the gun, metres, and turned from its grip, radians. */
const OFF_GUN = 0.01
const TURNED = 0.25
/** What is worn sinks into the floor no deeper than this, metres: the pouch under the belly gives as cloth does. */
const SUNK = 0.025
/** The most the eyes go in a frame, metres: a body going down, never put down. */
const JUMP = 0.05
/** How far the hips may come up again on the way down, metres. */
const HOP = 0.035

describe('lying with a pistol', () => {
  it.each([
    ['glock_17', 'R', 'male'],
    ['beretta_92fs', 'L', 'female'],
    ['desert_eagle_mark_xix', 'R', 'female'],
    ['colt_python', 'L', 'male'],
  ] as const)('%s in the %s hand, %s: down on the elbows with both hands on it, crawls and gets up', { timeout: 90000 }, (weapon, side, sex) => {
    const { gunner, view, at, play, lowest } = rig(weapon, side, sex)
    play(40)
    const stood = at('eyeR').y
    let last = at('eyeR'), most = 0, offGun = 0
    const smooth = (): void => {
      const now = at('eyeR')
      most = Math.max(most, now.distanceTo(last))
      last = now
      // seen in the print of 2026-12-23: on all fours the gun hung 13 cm ahead of the hand
      offGun = Math.max(offGun, gunner.reach![side].positionError)
    }
    gunner.lying = true
    // the front foot swept under the floor and the whole body hopped 20 cm over it
    let hips = at('pelvis').y, lowestHips = hips, hop = 0
    play(260, 0, () => {
      smooth()
      hips = at('pelvis').y
      lowestHips = Math.min(lowestHips, hips)
      hop = Math.max(hop, hips - lowestHips)
    })
    expect(most, 'going down').toBeLessThan(JUMP)
    expect(hop, 'the hips up again on the way down').toBeLessThan(HOP)
    expect(at('eyeR').y).toBeLessThan(stood * 0.3)
    for (const mode of ['first', 'third'] as const) for (const [pitch, aim] of [[0, 0], [0, 1], [0.24, 0], [0.24, 1], [-0.16, 0], [-0.16, 1]] as const) {
      Object.assign(view, { pitch, aim, mode })
      play(36)
      const label = `${mode} ${pitch} ${aim}`
      for (const hand of ['R', 'L'] as const) {
        expect(gunner.reach![hand].positionError, `${label}: hand ${hand}`).toBeLessThan(OFF_GUN)
        expect(gunner.reach![hand].angleError, `${label}: hand ${hand} turned`).toBeLessThan(TURNED)
        expect(at(`elbow${hand}`).y, `${label}: elbow ${hand}`).toBeLessThan(0.2)
        expect(at(`elbow${hand}`).y, `${label}: elbow ${hand} in the floor`).toBeGreaterThan(0.015)
      }
      expect(gunner.gun!.tool.model.getWorldPosition(new THREE.Vector3()).y, `${label}: the gun`).toBeGreaterThan(0.08)
    }
    Object.assign(view, { pitch: 0, aim: 0 })
    play(36)
    const [name, low] = lowest()[0]!
    expect(low, name).toBeGreaterThan(-SUNK)
    const knees: number[] = []
    play(150, pure.PRONE_RULES.crawlSpeed, () => knees.push(at('kneeR').z - at('kneeL').z))
    expect(Math.max(...knees), 'the right knee ahead').toBeGreaterThan(0.05)
    expect(Math.min(...knees), 'the left knee ahead').toBeLessThan(-0.05)
    gunner.lying = false
    most = 0
    last = at('eyeR')
    play(330, 0, smooth)
    expect(most, 'getting up').toBeLessThan(JUMP)
    expect(at('eyeR').y).toBeGreaterThan(stood * 0.9)
    expect(offGun, 'the hand off the gun on the way').toBeLessThan(OFF_GUN)
    gunner.dispose()
  })
})
