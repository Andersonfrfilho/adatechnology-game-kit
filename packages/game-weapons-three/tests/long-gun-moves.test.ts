import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { gunInBody } from './support/gun-in-body'

// The 870 on the move and on a knee (spec 032, P17 and P19): the hands stay on it and it stays out of the body.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)
/** How far a hand may be off the gun, metres (10 mm measured, a woman running in the high guard). */
const OFF_GUN = 0.012
/** And getting up off the floor, where the short support arm ends behind for a few frames (22 mm measured, a woman, getting up). */
const OFF_GETTING_UP = 0.025
/** The deepest the gun may be in the body, mm: carried (measured up to 17, aimed 0.6 down) and worked, fired or loaded (the butt kicks into the pocket, measured up to 30). */
const CARRIED_IN = 18
const WORKED_IN = 31
const KNEE = 0.08
const FOOT = 0.1
/** A hand on its way to or from the belt round the flank of a body lying down (27 mm measured, the last loop, behind the flank), and as the shell leaves its loop (10 mm measured). */
const OFF_ROUND_THE_FLANK = 0.03
const OFF_THE_SHELL = 0.014
/** Seconds of a round lying on the belly, the rule's: its own time and a half. */
const ROUND_LYING = 0.55 * 1.5

const scene = (weapon: string, side: 'R' | 'L', sex: 'male' | 'female', cameraMode: 'first' | 'third' = 'third', lent?: (guns: ReturnType<typeof createBodyGuns>) => void) => {
  const guns = createBodyGuns()
  lent?.(guns)
  const camera = new THREE.PerspectiveCamera()
  const s = { pitch: 0, speed: 0, running: false, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: s.pitch, yaw: 0, cameraMode, position: [0, 0, 0] }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  const worst = { hands: 0, depth: 0, where: '' }
  const play = (frames: number, what = '', /** Seconds of each. */ frame = FRAME): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(frame, false)
      root.rotation.y = Math.PI
      gunner.avatar.update(frame, { speed: s.speed, running: s.running, crouch: s.crouch || gunner.lying, down: false, pitch: s.pitch })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      if (!what) continue
      const off = Math.max(gunner.reach!.R.positionError, gunner.reach!.L.positionError)
      if (off > worst.hands) Object.assign(worst, { hands: off, where: `${what} at frame ${i}` })
      if (i % 4 === 0) worst.depth = Math.max(worst.depth, gunInBody(root, gunner.gun!.tool.model).depth * 1000)
    }
  }
  const at = (id: string): THREE.Vector3 => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
  /** The lowest the gun's own mesh is, metres. */
  const lowest = (): number => {
    let low = Infinity
    const point = new THREE.Vector3()
    gunner.gun!.tool.model.children[0]!.children[0]!.traverseVisible((node) => {
      const spots = (node as THREE.Mesh).geometry?.getAttribute('position')
      for (let i = 0; i < (spots?.count ?? 0); i++) low = Math.min(low, point.fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(node.matrixWorld).y)
    })
    return low
  }
  const check = (depth: number, what: string, off = OFF_GUN): void => {
    expect(worst.hands, `${what}: a hand off the gun (${worst.where})`).toBeLessThan(off)
    expect(worst.depth, `${what}: the gun in the body`).toBeLessThan(depth)
    Object.assign(worst, { hands: 0, depth: 0, where: '' })
  }
  play(90)
  return { gunner, s, play, at, check, lowest }
}

vi.setConfig({ testTimeout: 180_000 })
const BODIES = [['R', 'male'], ['R', 'female'], ['L', 'female'], ['L', 'male']] as const
const CASES = GUNS.flatMap((weapon) => BODIES.map(([side, sex]) => ({ weapon, side, sex })))

describe('a long gun on the move', () => {
  it.each(CASES)('$weapon $side $sex: walking and running, at the shoulder and in the guards, level, up and down', ({ weapon, side, sex }) => {
    const { gunner, s, play, check } = scene(weapon, side, sex)
    for (const pitch of [0, 0.6, -0.6]) for (const [speed, running, guard] of [[0, false, null], [1.4, false, null], [4.5, true, null], [0, false, 'high'], [0, false, 'low'], [1.4, false, 'high'], [1.4, false, 'low'], [4.5, true, 'high']] as const) {
      Object.assign(s, { pitch, speed, running })
      gunner.guard = guard
      play(45)
      play(40, `${speed} m/s, guard ${guard}, aimed ${pitch}`)
      check(CARRIED_IN, `${speed} m/s, guard ${guard}, aimed ${pitch}`)
    }
    Object.assign(s, { pitch: 0, speed: 1.4, running: false })
    gunner.guard = null
    expect(gunner.act('reload')).toBe(true)
    play(20)
    play(150, 'loading while walking')
    check(WORKED_IN, 'loading while walking')
    gunner.dispose()
  })

  it.each(CASES)('$weapon $side $sex: on the knee of the gun, down to the heel, walking crouched, firing and loading there', ({ weapon, side, sex }) => {
    const { gunner, s, play, at, check } = scene(weapon, side, sex)
    const front = side === 'R' ? 'L' : 'R'
    s.crouch = true
    play(90, 'going down')
    check(CARRIED_IN, 'going down')
    expect(at(`knee${side}`).y).toBeLessThan(KNEE)
    expect(at(`ankle${front}`).y).toBeLessThan(FOOT)
    for (const pitch of [0, 0.6, -0.6]) {
      s.pitch = pitch
      play(40)
      play(12, `on the knee, aimed ${pitch}`)
      check(CARRIED_IN, `on the knee, aimed ${pitch}`)
    }
    s.pitch = 0
    play(40)
    gunner.fired(1, false)
    play(90, 'fired')
    check(WORKED_IN, 'fired on the knee')
    expect(gunner.act('reload')).toBe(true)
    play(200, 'loading')
    check(WORKED_IN, 'loading on the knee')
    gunner.low = true
    play(90, 'sitting on the heel')
    check(WORKED_IN, 'sitting on the heel')
    expect(at(`knee${side}`).y).toBeLessThan(KNEE)
    gunner.low = false
    gunner.loaded('done')
    play(90)
    s.speed = 0.8
    play(30)
    play(90, 'walking crouched')
    check(WORKED_IN, 'walking crouched')
    expect(gunner.act('reload')).toBe(true)
    for (let round = 0; round < 3; round++) {
      play(42, `walking crouched, round ${round}`)
      gunner.loaded('round')
    }
    check(WORKED_IN, 'loading while walking crouched')
    gunner.loaded('done')
    play(40)
    s.speed = 0
    s.crouch = false
    play(150, 'getting up')
    check(WORKED_IN, 'getting up')
    gunner.dispose()
  })

  it.each(CASES)('$weapon $side $sex: down to the belly, firing and pumping there, crawling and up again, the gun never gone nor in the floor', ({ weapon, side, sex }) => {
    const { gunner, s, play, check, lowest } = scene(weapon, side, sex)
    const seen = (what: string): void => {
      expect(gunner.gun!.tool.model.visible, `${what}: the gun`).toBe(true)
      expect(lowest(), `${what}: the gun in the floor`).toBeGreaterThan(0)
    }
    gunner.lying = true
    for (let i = 0; i < 13; i++) {
      play(20, 'going down')
      seen(`going down, ${i}`)
    }
    check(WORKED_IN, 'going down')
    for (const pitch of [0, 0.24, -0.16]) {
      s.pitch = pitch
      play(40)
      play(12, `lying, aimed ${pitch}`)
      seen(`lying, aimed ${pitch}`)
      check(CARRIED_IN, `lying, aimed ${pitch}`)
    }
    s.pitch = 0
    play(40)
    gunner.fired(1, false)
    play(90, 'fired')
    check(WORKED_IN, 'fired lying')
    expect(gunner.act('rack')).toBe(true)
    play(140, 'pumping')
    seen('pumping')
    check(WORKED_IN, 'pumping lying')
    s.speed = 0.5
    play(30)
    play(96, 'crawling')
    check(WORKED_IN, 'crawling')
    seen('crawling')
    s.speed = 0
    play(40)
    gunner.lying = false
    for (let i = 0; i < 16; i++) {
      play(20, 'getting up')
      seen(`getting up, ${i}`)
    }
    check(WORKED_IN, 'getting up', OFF_GETTING_UP)
    gunner.dispose()
  })
})

describe('a long gun loaded lying on the belly', () => {
  it.each(CASES)('$weapon $side $sex: every shell from a loop the hand gets to, the gun kept out of the chest', ({ weapon, side, sex }) => {
    const { gunner, s, play, check } = scene(weapon, side, sex)
    s.crouch = false
    gunner.lying = true
    play(320)
    const support = side === 'R' ? 'L' : 'R'
    const shells = ['shell-carrier', 'shell-bandolier'].flatMap((worn) => gunner.avatar.root.getObjectByName(worn)!.children.filter((node) => !(node as THREE.Mesh).isMesh))
    expect(gunner.act('reload')).toBe(true)
    for (let round = 0; round < 8; round++) {
      const out = new Set(shells.filter((shell) => !shell.visible))
      let taken = 0
      for (let i = 0; i < Math.round(ROUND_LYING / FRAME); i++) {
        play(1, `round ${round}`)
        // not one frame off the gun as the hand leaves it: it goes from where it was
        if (i < 6) expect(gunner.reach![support].positionError, `round ${round}, the hand leaves the gun`).toBeLessThan(OFF_GUN)
        if (shells.some((shell) => !shell.visible && !out.has(shell)) && taken++ === 0) expect(gunner.reach![support].positionError, `round ${round}, the shell taken`).toBeLessThan(OFF_THE_SHELL)
      }
      expect(taken, `round ${round}: a shell is taken`).toBeGreaterThan(0)
      check(WORKED_IN, `round ${round}`, OFF_ROUND_THE_FLANK)
      gunner.loaded('round')
    }
    gunner.loaded('done')
    play(40)
    play(12, 'back on the forend')
    check(CARRIED_IN, 'back on the forend')
    gunner.dispose()
  })
})

describe('a long gun loaded lying, wherever the frames fall', () => {
  // the way round the flank ended in another posture of the arm than the one the belt takes: which frame it changed over in was chance, and with it the hand was up to 97 mm off, with every one of the guns
  it.each(GUNS)('%s: the hand keeps to its way with each round begun three quarters of a frame later', (weapon) => {
    const { gunner, play, check } = scene(weapon, 'R', 'male')
    gunner.lying = true
    play(320)
    expect(gunner.act('reload')).toBe(true)
    for (let round = 0; round < 8; round++) {
      play(1, `round ${round}`, FRAME * 1.75)
      play(Math.round(ROUND_LYING / FRAME) - 1, `round ${round}`)
      check(WORKED_IN, `round ${round}`, OFF_ROUND_THE_FLANK)
      gunner.loaded('round')
    }
    gunner.dispose()
  })
})

describe('a long gun is heard', () => {
  it.each(GUNS)('%s: the pump, the shell going in, the spent hull on the floor, the butt swung and the sling, each by its cue', (weapon) => {
    const heard: string[] = []
    const audio = { cue: (id: string) => void heard.push(id), casing: () => void heard.push('casing_lands'), thud: () => void heard.push('thud'), shot: () => undefined }
    const { gunner, play } = scene(weapon, 'R', 'male', 'third', (guns) => guns.lend({ audio: () => audio as never, aim: () => 0, surface: () => undefined }))
    const of = (start: () => void, frames: number): string[] => {
      heard.length = 0
      start()
      play(frames)
      return [...heard]
    }
    expect(of(() => gunner.fired(1, false), 150)).toEqual(expect.arrayContaining(['pump_back', 'pump_forward', 'casing_lands']))
    expect(of(() => void gunner.act('rack'), 200)).toEqual(expect.arrayContaining(['pump_back', 'pump_forward']))
    expect(of(() => void gunner.act('reload'), 90)).toContain('shell_insert')
    gunner.loaded('done')
    play(60)
    expect(of(() => void gunner.whip(null), 150).length).toBeGreaterThan(0)
    expect(of(() => void gunner.toggle('main'), 200)).toContain('weapon_holster')
    expect(of(() => void gunner.toggle('main'), 200)).toContain('weapon_holster')
    gunner.dispose()
  })
})
