import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { buildWeaponModelById } from '../src/models'
import { sightLineOf } from '../src/models/sight-line'
import { gunInBody } from './support/gun-in-body'

// Owner, 2026-12-26: "the gun goes through the right arm and the chest on the way out of the shoulder and back". The drawn mesh of the gun against the drawn body.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)

const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', sex: 'male' | 'female' = 'male', loose?: unknown, aimed = 0) => {
  const guns = createBodyGuns()
  if (loose) guns.lend({ loose, audio: () => null, aim: () => 0, surface: () => undefined } as never)
  const camera = new THREE.PerspectiveCamera()
  let pitch = 0
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => aimed },
    player: () => ({ pitch, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      // the room gives the body the aim's yaw every frame: the gun's blade is taken from it
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.updateMatrixWorld(true)
    }
  }
  const joint = (id: string): THREE.Vector3 => root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3())
  const model = (): THREE.Object3D => gunner.gun!.tool.model
  const part = (name: 'pump'): THREE.Object3D => (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts[name]!
  const support = side === 'R' ? 'L' : 'R'
  step(90)
  return { gunner, camera, step, joint, model, part, support, aim: (to: number) => { pitch = to }, side }
}


/**
 * The deepest the gun may be in each part, mm, over a whole gesture: none in the head or the neck; the rest is what was measured on 2026-12-26 and only goes down. `chest` is over what the
 * shouldered stance already has there (`REST`).
 */
const MOST = {
  inspect: { upperArm: 58, pelvis: 0 },
  check: { upperArm: 0, pelvis: 0 },
  rack: { upperArm: 44, pelvis: 51 },
  whip: { upperArm: 53, pelvis: 0 },
} as const
const CHEST_OVER_REST = 4
/** The deepest the shouldered gun may be in the body, mm, wherever it is aimed: the toe of the butt sinks in the flesh of the pocket (measured up to 14 on 2026-12-26; 55 to 64 before). */
const REST = 15
/** The aim, radians: level, up and down. */
const PITCHES = [0, 0.35, -0.35]

const PARTS = [['head', /cranium|neck/], ['upperArm', /upperArm/], ['chest', /thoracic/], ['pelvis', /pelvis|thigh/]] as const

describe('a long gun in the shoulder', () => {
  const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))
  it.each(cases)('$weapon $side $sex: the butt rests in the pocket, not in the chest, level, up and down', ({ weapon, side, sex }) => {
    const { gunner, step, model, aim } = scene(weapon, side, 'third', sex)
    for (const pitch of PITCHES) {
      aim(pitch)
      step(30)
      expect(gunInBody(gunner.avatar.root, model()).depth * 1000, `aimed ${pitch}`).toBeLessThanOrEqual(REST)
    }
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $sex: from its own eyes the sights are on the line of sight and both hands on the gun, level, up and down', ({ weapon, side, sex }) => {
    const { gunner, camera, step, part, aim } = scene(weapon, side, 'first', sex, undefined, 1)
    const line = sightLineOf(THREE, buildWeaponModelById(THREE, weapon, { worn: 'separate' })!, {} as never)
    for (const pitch of PITCHES) {
      aim(pitch)
      step(30)
      const gun = part('pump').parent!
      const from = gun.localToWorld(new THREE.Vector3(0, line.front.y, 0)), way = gun.localToWorld(new THREE.Vector3(1, line.front.y, 0)).sub(from).normalize()
      const eye = camera.position.clone().sub(from)
      expect(eye.addScaledVector(way, -eye.dot(way)).length(), `off the line, aimed ${pitch}`).toBeLessThan(0.002)
      expect(way.angleTo(new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch))), `turned from the aim, aimed ${pitch}`).toBeLessThan(0.02)
      for (const hand of ['R', 'L'] as const) expect(gunner.reach![hand].positionError, `${hand} aimed ${pitch}`).toBeLessThan(0.005)
    }
    gunner.dispose()
  })
})

describe('a long gun off the shoulder stays out of the body', () => {
  const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (Object.keys(MOST) as (keyof typeof MOST)[]).map((gesture) => ({ weapon, side, sex, gesture })))))
  it.each(cases)('$weapon $side $sex $gesture', ({ weapon, side, sex, gesture }) => {
    const { gunner, step, model } = scene(weapon, side, 'third', sex)
    const deepest = { head: 0, upperArm: 0, chest: 0, pelvis: 0 }
    const look = (): void => {
      const found = gunInBody(gunner.avatar.root, model())
      const part = PARTS.find(([, name]) => name.test(found.part))?.[0]
      if (part) deepest[part] = Math.max(deepest[part], found.depth * 1000)
    }
    look()
    const rest = deepest.chest
    expect(gesture === 'whip' ? gunner.whip(null) : gunner.act(gesture)).toBe(true)
    for (let i = 0; i < 400 && gunner.gun!.tool.action; i++) {
      step()
      if (i % 3 === 0) look()
    }
    const seen = JSON.stringify(deepest, (_, value: unknown) => (typeof value === 'number' ? Math.round(value) : value))
    expect(deepest.head, seen).toBeLessThan(1)
    expect(deepest.upperArm, seen).toBeLessThanOrEqual(MOST[gesture].upperArm)
    expect(deepest.pelvis, seen).toBeLessThanOrEqual(MOST[gesture].pelvis)
    expect(deepest.chest, seen).toBeLessThanOrEqual(rest + CHEST_OVER_REST)
    gunner.dispose()
  })
})
