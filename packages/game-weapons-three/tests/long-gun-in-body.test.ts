import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { buildWeaponModelById } from '../src/models'
import { sightLineOf } from '../src/models/sight-line'
import { gunInBody } from './support/gun-in-body'
import { scene as sceneOfReload } from './support/long-gun-scene'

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
 * The deepest the gun may be in each part, mm, over a whole gesture: none in the head, the neck, the pelvis or the thighs; the rest is what was measured on 2026-12-28 and only goes down. `chest` is over what the
 * shouldered stance already has there (`REST`). The arms are looked at one by one, the hands left out: the stock went 30 to 42 mm into the forearm of the grip (owner, 2026-12-28), which its wrist bent past
 * its range (60 to 110 degrees) does. What is left in an upper arm is the pistol grip's butt against a woman's tucked elbow, on the way in and out.
 * The blow (`whip`), measured again on 2026-12-31: 16 mm in the forearm of the grip of a man with a pistol grip, on the way back into the shoulder, and none in the others. Still open, and not held here: a second blow
 * struck straight after one, out of the high guard.
 */
const MOST = {
  inspect: { forearm: 5, upperArm: 24, supportForearm: 0, supportUpperArm: 0 },
  check: { forearm: 5, upperArm: 21, supportForearm: 0, supportUpperArm: 0 },
  rack: { forearm: 5, upperArm: 21, supportForearm: 0, supportUpperArm: 0 },
  whip: { forearm: 17, upperArm: 0, supportForearm: 0, supportUpperArm: 0 },
} as const
const CHEST_OVER_REST = 4
/** The deepest the shouldered gun may be in the body, mm, wherever it is aimed: the toe of the butt sinks in the flesh of the pocket (measured up to 14 on 2026-12-26; 55 to 64 before). */
const REST = 15
/** The aim, radians: level, up and down. */
const PITCHES = [0, 0.35, -0.35]

const HIPS = /pelvis|thigh/
const PARTS = [['head', /cranium|neck/], ['chest', /thoracic/], ['pelvis', HIPS]] as const

const ARMS = [['forearm', 'forearm', false], ['upperArm', 'upperArm', false], ['supportForearm', 'forearm', true], ['supportUpperArm', 'upperArm', true]] as const
/** The drawn arms of the hand on the grip and of the one on the forend. */
const armsOf = (side: 'R' | 'L') => ARMS.map(([part, name, other]) => [part, new RegExp(`${name}.*@.*${(side === 'R') === other ? 'L' : 'R'}$`)] as const)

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
    const deepest = { head: 0, chest: 0, pelvis: 0, forearm: 0, upperArm: 0, supportForearm: 0, supportUpperArm: 0 }
    const looked = [...PARTS, ...armsOf(side)]
    const look = (): void => {
      for (const [part, name] of looked) deepest[part] = Math.max(deepest[part], gunInBody(gunner.avatar.root, model(), name).depth * 1000)
    }
    look()
    const rest = deepest.chest
    expect(gesture === 'whip' ? gunner.whip(null) : gunner.act(gesture)).toBe(true)
    for (let i = 0; i < 400 && gunner.gun!.tool.action; i++) {
      step()
      look()
    }
    const seen = JSON.stringify(deepest, (_, value: unknown) => (typeof value === 'number' ? Math.round(value) : value))
    expect(deepest.head, seen).toBeLessThan(1)
    expect(deepest.pelvis, seen).toBeLessThan(1)
    for (const [part] of ARMS) expect(deepest[part], `${part} ${seen}`).toBeLessThanOrEqual(MOST[gesture][part])
    expect(deepest.chest, seen).toBeLessThanOrEqual(rest + CHEST_OVER_REST)
    gunner.dispose()
  })
})

/** Frames a round takes, the rule's own pace, and the rounds loaded one after the other: past the seven of the chest, so that the belt is reached too. */
const ROUND = 33
const ROUND_LYING = 50
/** The middle of the chest of who lies on the belly is under this, metres (0.18 measured; 0.74 on the knee). */
const CHEST_LYING = 0.3
const ROUNDS = 9
/** The hand on the grip while the gun is loaded, metres and radians off where the gun asks for it: what `long-gun-grip.test.ts` allows it at rest. A forearm is not kept clear by the hand leaving the gun. */
const GRIP_OFF = { metres: 0.001, radians: 0.035 }

/** The lowest point of the drawn gun, metres over the floor. */
const lowestOf = (gun: THREE.Object3D): number => {
  let low = Infinity
  const point = new THREE.Vector3()
  gun.traverseVisible((node) => {
    const spots = (node as THREE.Mesh).geometry?.getAttribute('position')
    for (let i = 0; i < (spots?.count ?? 0); i++) low = Math.min(low, point.fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(node.matrixWorld).y)
  })
  return low
}

// Reported on 2026-12-28 (G0c): the butt 42 to 45 mm in the chest about the sixth frame, out of the shoulder and back into it, and the gun up to 30 mm in the support forearm as it brings a shell from the chest.
describe('a long gun being loaded stays out of the body and in the hand', () => {
  const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => (['standing', 'crouched', 'lying'] as const).flatMap((posture) => (['reload', 'reload_empty'] as const).map((action) => ({ weapon, side, sex, posture, action }))))))
  it.each(cases)('$weapon $side $sex, $posture: $action', { timeout: 240_000 }, ({ weapon, side, sex, posture, action }) => {
    const { gunner, step, model, goes } = sceneOfReload(weapon, side, 'third', sex)
    if (posture !== 'standing') {
      goes.crouch = true
      gunner.lying = posture === 'lying'
      step(posture === 'lying' ? 320 : 120)
    }
    if (posture === 'lying') expect(gunner.avatar.root.getObjectByName('thoracic')!.getWorldPosition(new THREE.Vector3()).y, 'the chest at the floor').toBeLessThan(CHEST_LYING)
    const frames = posture === 'lying' ? ROUND_LYING : ROUND
    const looked = [...PARTS, ...armsOf(side)]
    // the shell in the hand is looked at with the gun, but for the hips: in its loop it lies where the belt has it, up to 20 mm in the bent thigh of who crouches (`shell-carrier.ts`)
    const shell = model().getObjectByName('held-shell')!
    const inside = (name: RegExp): number => {
      const wasShown = shell.visible
      if (name === HIPS) shell.visible = false
      const depth = gunInBody(gunner.avatar.root, model(), name).depth * 1000
      shell.visible = wasShown
      return depth
    }
    const rest = inside(/thoracic/)
    const wrong: string[] = []
    const play = (what: string, frames: number): void => {
      for (let i = 1; i <= frames; i++) {
        step()
        for (const [part, name] of looked) {
          const depth = inside(name)
          if (depth > (part === 'chest' ? rest + CHEST_OVER_REST : 1)) wrong.push(`${part} ${depth.toFixed(0)} mm (${what}, frame ${i})`)
        }
        const low = lowestOf(model())
        if (low <= 0) wrong.push(`the gun ${(low * -1000).toFixed(0)} mm in the floor (${what}, frame ${i})`)
        const { positionError, angleError } = gunner.reach![side]
        if (positionError > GRIP_OFF.metres || angleError > GRIP_OFF.radians) wrong.push(`the grip ${(positionError * 1000).toFixed(1)} mm, ${angleError.toFixed(3)} rad (${what}, frame ${i})`)
      }
    }
    expect(gunner.act(action)).toBe(true)
    // the round of an empty gun goes the same way: what it has of its own is the forend worked at the end
    const rounds = action === 'reload' ? ROUNDS : 1
    for (let round = 1; round <= rounds; round++) {
      play(`round ${round}`, frames)
      gunner.loaded('round')
    }
    if (action === 'reload_empty') {
      gunner.loaded('work')
      play('the forend worked', 50)
    }
    gunner.loaded('done')
    play('back in the shoulder', 30)
    expect(wrong.join('; ')).toBe('')
    gunner.dispose()
  })
})
