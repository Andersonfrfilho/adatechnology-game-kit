import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner, penetrationsOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerShields } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBodyShields } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-25: aiming with a pistol, back pressed twice turns the body about, the gun drawn in to the chest meanwhile and back at the aim at the end, facing the other way.
const FRAME = 1 / 60
const FRAMES = 110
/** A hand is no farther from its place on the gun, metres. */
const HAND_OFF = 0.015
/** The foot that stands moves no farther than this over its whole stand, metres. */
const SLID = 0.012
/** How deep a part of the body may go into another, metres (or as deep as it does in the guard standing still), how much more than that turning, and every how many frames it is measured. */
const PRESSED = 0.012
const DEEPER = 0.002
const PRESSED_EVERY = 5
/** The muzzle is out from the chest no farther than this share of what it is at the aim while the trunk turns fast. */
const DRAWN_IN = 0.8
/** The most the eyes turn in a frame, degrees: 180 in under half a second is a snap. */
const SNAP = 10
/** The most the hand goes in a frame round the body, metres. */
const HAND_JUMP = 0.12

type Setup = { weapon?: string; second?: string; side?: 'R' | 'L'; sex?: 'male' | 'female'; mode?: 'first' | 'third'; oneHand?: boolean; shield?: boolean }
const scene = ({ weapon = 'glock_17', second = '', side = 'R', sex = 'male', mode = 'third', oneHand = false, shield = false }: Setup) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  const eyes = new THREE.Vector3()
  const view = { yaw: 0, pitch: 0, speed: 0, crouch: false, turned: 0 }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: view.yaw, pitch: view.pitch, cameraMode: mode, running: false, speed: view.speed, position: gunner.avatar.root.position.toArray() }) as never,
    ...(shield ? { shields: createBodyShields(() => ({ root: new THREE.Group(), remove: () => undefined }) as never) as unknown as GunnerShields } : {}),
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, oneHanded: oneHand, ...(shield ? { shield: 'ballistic_shield' as const } : {}) },
    turnView: (yaw) => {
      view.yaw += yaw
      view.turned += yaw
    },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  if (second) gunner.pair(second)
  const { root } = gunner.avatar
  const step = (): void => {
    gunner.update(FRAME, false)
    root.rotation.y = view.yaw + Math.PI
    // backwards: away from where it looks
    root.position.x += Math.sin(view.yaw) * view.speed * FRAME
    root.position.z += Math.cos(view.yaw) * view.speed * FRAME
    gunner.avatar.update(FRAME, { speed: view.speed, running: false, crouch: view.crouch, down: false, pitch: view.pitch })
    root.updateMatrixWorld(true)
    camera.position.copy(gunner.avatar.eye(eyes))
    camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ')
    camera.updateMatrixWorld(true)
  }
  const play = (frames: number): void => {
    for (let i = 0; i < frames; i++) step()
  }
  const at = (id: string): THREE.Vector3 => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
  const { skeleton } = gunner.avatar
  const chest = skeleton.measures.sections.torso.chest.height - skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
  const pressed = () => penetrationsOf(THREE, gunner.avatar.mannequin, chest, PRESSED)
  const twice = (now = 10): boolean => {
    expect(gunner.pressBack(now)).toBe(false)
    return gunner.pressBack(now + 0.2)
  }
  /** How far the muzzle's side of the gun is from the body's upright. */
  const reachOut = (): number => {
    const gun = gunner.gun!.tool.model.getWorldPosition(new THREE.Vector3())
    return Math.hypot(gun.x - root.position.x, gun.z - root.position.z)
  }
  const barrel = (): THREE.Vector3 => new THREE.Vector3(1, 0, 0).applyQuaternion(gunner.gun!.tool.model.getWorldQuaternion(new THREE.Quaternion()))
  return { gunner, view, step, play, at, pressed, twice, reachOut, barrel }
}

vi.setConfig({ testTimeout: 120_000 })
// vitest's worker answers its host between two bodies
afterEach(() => new Promise<void>((done) => setTimeout(done)))

const CASES: (Setup & { name: string; crouch?: boolean; walking?: boolean })[] = [
  { name: 'two hands, first person', mode: 'first' },
  { name: 'the left hand, a woman', side: 'L', sex: 'female', weapon: 'beretta_92fs' },
  { name: 'one hand', oneHand: true },
  { name: 'a pair, first person', second: 'beretta_92fs', mode: 'first' },
  { name: 'crouched, a woman, first person', walking: true, crouch: true, sex: 'female', mode: 'first' },
  { name: 'a long barrel, walking back', weapon: 'colt_python', walking: true },
  { name: 'behind a shield', shield: true },
]

describe('the about-face with a pistol at the aim', () => {
  it.each(CASES)('$name: the gun in, the feet round in steps, and at the aim the other way', ({ crouch = false, walking = false, ...setup }) => {
    const { gunner, view, step, play, at, pressed, twice, reachOut, barrel } = scene(setup)
    play(50)
    Object.assign(view, { crouch, speed: walking ? (crouch ? 0.8 : 1.2) : 0 })
    if (walking) play(70)
    const aimedOut = reachOut()
    // the guard by itself, there and back, is the measure: the turn adds nothing to it
    const guarded = new Map<string, number>()
    const off = { R: HAND_OFF, L: HAND_OFF }
    for (const guard of ['high', null] as const) {
      gunner.guard = guard
      for (let i = 0; i < 42; i++) {
        step()
        for (const hand of ['R', 'L'] as const) off[hand] = Math.max(off[hand], gunner.reach![hand].positionError + 0.002)
        if (i % PRESSED_EVERY === 0) for (const { a, b, depth } of pressed()) guarded.set(`${a}>${b}`, Math.max(depth, guarded.get(`${a}>${b}`) ?? 0))
      }
    }
    const side = (setup.side ?? 'R') === 'R' ? 1 : -1
    expect(twice()).toBe(true)
    view.speed = 0
    const problems: string[] = []
    const { steps, seconds } = pure.ABOUT_FACE
    const inner = side > 0 ? 'L' : 'R', outer = side > 0 ? 'R' : 'L'
    const stands = { [inner]: [[steps[0], steps[1]], [steps[2], 1]], [outer]: [[steps[1], steps[2]]] } as Record<string, number[][]>
    const planted = new Map<string, THREE.Vector3>()
    const hands = setup.oneHand || setup.shield ? ([setup.side ?? 'R'] as const) : (['R', 'L'] as const)
    let lastYaw = view.yaw, frames = 0, wrist = at('wristR').sub(gunner.avatar.root.position), farthest = 0, deepest = '', deep = 0
    while (gunner.turningAbout && frames < 200) {
      step()
      frames++
      const share = Math.min(1, (frames * FRAME) / seconds)
      if (!gunner.turningAbout) break
      expect(gunner.rooted).toBe(true)
      const turned = Math.abs(((view.yaw - lastYaw) * 180) / Math.PI)
      lastYaw = view.yaw
      if (turned > SNAP) problems.push(`the view snaps ${turned.toFixed(1)} at ${share.toFixed(2)}`)
      for (const [foot, spans] of Object.entries(stands)) spans.forEach(([from, to], index) => {
        if (share < from! + 0.02 || share > to! - 0.02) return
        const key = `${foot}${index}`, now = at(`toes${foot}`)
        if (!planted.has(key)) planted.set(key, now)
        const slid = Math.hypot(now.x - planted.get(key)!.x, now.z - planted.get(key)!.z)
        if (slid > SLID) problems.push(`foot ${key} slides ${(slid * 1000).toFixed(0)} mm at ${share.toFixed(2)}`)
      })
      for (const hand of hands) {
        const away = gunner.reach![hand].positionError
        if (away > off[hand]) problems.push(`hand ${hand} off ${(away * 1000).toFixed(0)} mm at ${share.toFixed(2)}`)
      }
      const now = at('wristR').sub(gunner.avatar.root.position)
      const went = now.distanceTo(wrist)
      if (went > HAND_JUMP) problems.push(`the hand jumps ${(went * 100).toFixed(0)} cm at ${share.toFixed(2)}`)
      wrist = now
      if (share > 0.38 && share < 0.7) {
        farthest = Math.max(farthest, reachOut())
        if (barrel().y < 0.5) problems.push(`the barrel is level at ${share.toFixed(2)}: ${barrel().y.toFixed(2)}`)
      }
      if (frames % PRESSED_EVERY === 0) for (const { a, b, depth } of pressed()) {
        const more = depth - Math.max(PRESSED, guarded.get(`${a}>${b}`) ?? 0)
        if (more > DEEPER && more > deep) [deep, deepest] = [more, `${a} > ${b} ${(depth * 1000).toFixed(0)} mm at ${share.toFixed(2)}`]
      }
    }
    if (deepest) problems.push(deepest)
    if (farthest > aimedOut * DRAWN_IN) problems.push(`the gun is ${farthest.toFixed(2)} m out, ${aimedOut.toFixed(2)} at the aim`)
    expect(problems).toEqual([])
    expect(view.turned).toBeCloseTo(side * Math.PI, 6)
    play(FRAMES - 60)
    expect(gunner.guarded).toBeLessThan(0.05)
    expect(barrel().z, 'the barrel the other way').toBeGreaterThan(0.98)
    gunner.dispose()
  })

  it('back held, or pressed twice slowly, or in a guard, on a knee or lying: it does not turn', () => {
    const { gunner, view, play, twice } = scene({})
    play(50)
    expect(gunner.pressBack(1)).toBe(false)
    play(40)
    expect(gunner.pressBack(1.6)).toBe(false)
    const refused = (what: string): void => {
      expect(twice(), what).toBe(false)
      play(5)
      expect(gunner.turningAbout, what).toBe(false)
    }
    gunner.guard = 'high'
    play(50)
    refused('in a guard')
    gunner.guard = null
    play(50)
    view.crouch = true
    play(90)
    expect(gunner.avatar.kneeling).toBe('held')
    refused('on a knee')
    gunner.lying = true
    play(170)
    refused('lying')
    expect(view.turned).toBe(0)
    gunner.dispose()
  })

  it('pressed again on the way it goes on, the mouse adds to it, and the body is where the view is after', () => {
    const { gunner, view, play, twice, barrel } = scene({})
    play(50)
    expect(twice(1)).toBe(true)
    play(20)
    expect(twice(1.4)).toBe(false)
    view.yaw += 0.3
    play(50)
    expect(gunner.turningAbout).toBe(false)
    expect(view.turned).toBeCloseTo(Math.PI, 6)
    expect(view.yaw).toBeCloseTo(Math.PI + 0.3, 6)
    play(50)
    const at = barrel()
    expect(at.x * -Math.sin(view.yaw) + at.z * -Math.cos(view.yaw)).toBeGreaterThan(0.98)
    // and round again to where it was
    expect(twice(5)).toBe(true)
    play(70)
    expect(view.turned).toBeCloseTo(2 * Math.PI, 6)
    gunner.dispose()
  })
})
