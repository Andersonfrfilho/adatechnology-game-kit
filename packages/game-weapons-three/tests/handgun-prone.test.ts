import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner, penetrationsOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVERS, REVOLVER_ENDS } from './support/revolvers'
import { yieldToRunner } from './support/yield-to-runner'

const FRAME = 1 / 60
const eyes = new THREE.Vector3()
const rig = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', holster: 'waist' | 'thigh' | 'chest' = 'waist') => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const view = { pitch: 0, aim: 0, mode: 'first' as 'first' | 'third' }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => view.aim },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: view.pitch, cameraMode: view.mode }) as never,
    camera,
    side,
    settings: { sex, holster, pouch: 'waist', vest: holster === 'chest', supportGrip: 'wrap', finishes: {} },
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
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return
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
    ...REVOLVERS.map((id) => [id, 'L', 'male'] as const),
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
    // soft parts of the body flatten under it
    const [name, low] = lowest().find(([part]) => !part.includes('pelvic:'))!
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

/** Worked lying: how far the working hand may be off the gun, and the other one behind what it goes to while it swings round the ribs, metres. */
const WORKED_OFF = 0.02
/** And turned from it, radians: more, and the grip goes through the fingers. */
const TWISTED = 0.35
const TRAILS = 0.1
/** The most that hand goes in a frame, metres: 13 cm is 8 m/s, a hand thrown. */
const HAND_JUMP = 0.13
/** How deep a magazine let go of tips into the floor as it lands, and the middle of an elbow on its way over it, metres. */
const TIPPED = 0.04
const ELBOW_SUNK = 0.045
/** How near the middle of the head the gun may come, metres (half the length of a skull and its skin): seen in the print of 2026-12-23 a revolver was loaded inside the hair. */
const HEAD_ROUND = 0.1
/** Seconds of a reload and of an accessory put on. */
const RELOADS = 1.8
/** How far that hand may be off the piece it fits or the slide it pulls, metres, and when it does, by share of the action (`FITS`: before its place to home; `RACKS`: held to let go). */
const OFF_PIECE = 0.025
const SEATED: Readonly<Record<string, readonly [number, number]>> = { fit: [0.55, 0.74], remove: [0.26, 0.45], reload_empty: [0.73, 0.81], rack: [0.4, 0.62], clear: [0.55, 0.7], cock: [0.36, 0.66], decock: [0.32, 0.72], safety_on: [0.4, 0.5], safety_off: [0.4, 0.5] }
/** How deep a part of the body may go into another, metres: arms that touch press in 8 mm. Seen in the prints of 2026-12-23: the hand through the thigh getting up, the forearm through the face racking. */
const PRESSED = 0.012
const FITTED = 3
type Rig = ReturnType<typeof rig>
const PIECES = [['suppressor', 'muzzle'], ['red_dot', 'rail_top'], ['weapon_light', 'rail_bottom']] as const

/** The parts of the body more than `PRESSED` deep in another. */
const pressed = (gunner: Rig['gunner']): string[] => {
  const { mannequin, skeleton } = gunner.avatar
  const chest = skeleton.measures.sections.torso.chest.height - skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
  return penetrationsOf(THREE, mannequin, chest, PRESSED).map(({ a, b, depth }) => `${a} > ${b} ${(depth * 1000).toFixed(0)} mm`)
}

describe('a pistol worked lying on the belly', () => {
  it.each(['male', 'female'] as const)('goes down and gets up with no part through another: %s', { timeout: 110000 }, (sex) => {
    const { gunner, play } = rig('glock_17', 'R', sex)
    play(40)
    for (const lying of [true, false]) {
      gunner.lying = lying
      for (let frame = 0; frame < 170; frame++) {
        play(1)
        if (frame % 4 === 0) expect(pressed(gunner), `${lying ? 'down' : 'up'} at ${frame}`).toEqual([])
      }
      play(90)
    }
    gunner.dispose()
  })

  /** Plays an action to its end and checks every frame of it. */
  const worked = async ({ gunner, at, play }: Rig, side: 'R' | 'L', weapon: string, label: string, start: () => boolean): Promise<boolean> => {
    if (!start()) return false
    const other = side === 'R' ? 'L' : 'R'
    const box = new THREE.Box3(), part = new THREE.Box3(), head = new THREE.Vector3(), point = new THREE.Vector3()
    const seated = REVOLVERS.includes(weapon) && label === 'reload_empty' ? undefined : SEATED[label.split(' ')[0]!]
    const behind: number[] = []
    const most = { off: 0, twisted: 0, trails: 0, jump: 0, seated: 0 }, least = { gun: Infinity, wrists: Infinity, elbow: Infinity, otherElbow: Infinity, head: Infinity }
    let last: THREE.Vector3 | null = null, frames = 0
    for (; frames < 400; frames++) {
      play(1)
      const { tool } = gunner.gun!
      if (frames > 5 && !tool.action) break
      box.makeEmpty()
      tool.model.traverseVisible((object) => {
        const { geometry } = object as THREE.Mesh
        if (!geometry) return
        geometry.computeBoundingBox()
        box.union(part.copy(geometry.boundingBox!).applyMatrix4(object.matrixWorld))
      })
      least.gun = Math.min(least.gun, box.min.y)
      head.copy(at('eyeR')).add(at('eyeL')).divideScalar(2).lerp(at('head'), 0.45)
      tool.model.traverseVisible((object) => {
        const spots = (object as THREE.Mesh).geometry?.getAttribute('position')
        for (let i = 0; i < (spots?.count ?? 0); i += 5) least.head = Math.min(least.head, point.fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(object.matrixWorld).distanceTo(head))
      })
      least.wrists = Math.min(least.wrists, at('wristR').y, at('wristL').y)
      least.elbow = Math.min(least.elbow, at(`elbow${side}`).y)
      least.otherElbow = Math.min(least.otherElbow, at(`elbow${other}`).y)
      const reach = gunner.reach
      most.off = Math.max(most.off, reach?.[side]?.positionError ?? 0)
      most.twisted = Math.max(most.twisted, reach?.[side]?.angleError ?? 0)
      most.trails = Math.max(most.trails, reach?.[other]?.positionError ?? 0)
      behind.push(reach?.[other]?.positionError ?? 0)
      if (frames % 6 === 0) expect(pressed(gunner), `${label}: the body through itself at ${frames}`).toEqual([])
      const hand = at(`wrist${other}`)
      if (last) most.jump = Math.max(most.jump, hand.distanceTo(last))
      last = hand
    }
    if (seated) most.seated = Math.max(...behind.slice(Math.floor(seated[0] * frames), Math.ceil(seated[1] * frames)))
    expect(frames, `${label}: ends`).toBeLessThan(400)
    expect(most.off, `${label}: the hand off the gun`).toBeLessThan(WORKED_OFF)
    expect(most.twisted, `${label}: the gun turned in the hand`).toBeLessThan(TWISTED)
    expect(most.trails, `${label}: the other hand behind`).toBeLessThan(TRAILS)
    expect(most.seated, `${label}: the other hand off what it works`).toBeLessThan(OFF_PIECE)
    expect(most.jump, `${label}: the other hand thrown`).toBeLessThan(HAND_JUMP)
    expect(least.gun, `${label}: the gun in the floor`).toBeGreaterThan(-TIPPED)
    expect(least.head, `${label}: the gun in the head`).toBeGreaterThan(HEAD_ROUND)
    expect(least.wrists, `${label}: a wrist in the floor`).toBeGreaterThan(0.015)
    expect(least.elbow, `${label}: the elbow in the floor`).toBeGreaterThan(0.015)
    expect(least.otherElbow, `${label}: the other elbow in the floor`).toBeGreaterThan(-ELBOW_SUNK)
    play(30)
    // the actions of one weapon together hold the worker for most of a minute
    await yieldToRunner()
    return true
  }

  it.each([
    ['glock_17', 'R', 'male', 'waist'],
    ['glock_17', 'L', 'female', 'chest'],
    ['beretta_92fs', 'R', 'female', 'thigh'],
    ['desert_eagle_mark_xix', 'L', 'male', 'waist'],
    ['desert_eagle_mark_xix', 'R', 'female', 'waist'],
    ['colt_python', 'L', 'female', 'waist'],
    ['colt_python', 'R', 'male', 'waist'],
    // the other revolvers by their two ends (25 s each: all six were run once, all passed)
    ...REVOLVER_ENDS.map((id) => [id, 'R', 'male', 'waist'] as const),
  ] as const)('%s in the %s hand, %s, %s holster', { timeout: 110000 }, async (weapon, side, sex, holster) => {
    const made = rig(weapon, side, sex, holster)
    const { gunner, play } = made
    play(40)
    gunner.lying = true
    play(260)
    const done = (label: string, start: () => boolean): Promise<boolean> => worked(made, side, weapon, label, start)
    for (let shot = 0; shot < 3; shot++) {
      gunner.fired(1, false)
      play(8)
      expect(gunner.reach![side].positionError, 'fired: the hand on the gun').toBeLessThan(WORKED_OFF)
    }
    play(30)
    for (const kind of ['reload', 'reload_empty'] as const) expect(await done(kind, () => gunner.act(kind, RELOADS * (REVOLVERS.includes(weapon) ? 4 / 3 : 1) * gunner.beltPace)), kind).toBe(true)
    if (REVOLVERS.includes(weapon)) expect(await done('rounds', () => gunner.act('reload', undefined, false, 3)), 'rounds').toBe(true)
    for (const kind of ['rack', 'clear', 'check', 'inspect', 'cock', 'decock', 'safety_on', 'safety_off'] as const) await done(kind, () => gunner.act(kind))
    // the holster on the chest is under the body
    expect(gunner.refusesLying('main')).toBe(holster === ('chest' as string) ? 'chest' : null)
    for (const move of ['holster', 'draw'] as const) expect(await done(move, () => gunner.toggle('main')), move).toBe(holster !== ('chest' as string))
    for (const [id, mount] of PIECES) {
      if (!(await done(`fit ${id}`, () => gunner.accessory({ action: 'fit', id, mount, seconds: FITTED * gunner.beltPace })))) continue
      gunner.fitted([{ id, mount }])
      await done(`press ${id}`, () => gunner.accessory({ action: 'press', id, mount }))
      expect(await done(`remove ${id}`, () => gunner.accessory({ action: 'remove', id, mount, seconds: FITTED * gunner.beltPace })), `remove ${id}`).toBe(true)
      gunner.fitted([])
    }
    gunner.dispose()
  })
})
