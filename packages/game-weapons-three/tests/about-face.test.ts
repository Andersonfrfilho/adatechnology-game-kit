import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner, penetrationsOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerShields } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildShieldModel, createBodyShields, shieldSpec } from '../src'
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
/** The gun is out from the head no farther than this share of what it is at the aim while the trunk turns fast. */
const DRAWN_IN = 0.8
/** The most the eyes turn in a frame, degrees: 180 in under half a second is a snap. */
const SNAP = 10
/** The most the hand goes in a frame round the body, metres. */
const HAND_JUMP = 0.12

/** The first person's lens (`WorldView`, degrees) on the narrowest screen, and how much of the gun is on it in every frame; past the edge of a shield, of what is there at the aim. */
const LENS = 72, SCREEN = 4 / 3
const SEEN = 0.8, SEEN_BESIDE_SHIELD = 0.75
/** The farthest a hand is turned from how it holds the gun, degrees (or 2 more than in the guard standing still), and the share of a wrist's, an elbow's or a shoulder's range the turn takes at the most. */
const HAND_TURNED = 9
const RANGE = 1
/** The gun and the arm that has it stay this far from the plates of a shield, metres; an arm is as thick as `shield-in-hand.test.ts` has it. */
const OFF_PLATES = 0.01, ARM_OFF_PLATES = 0.035
/** The fastest a part of the legs goes, metres a second, getting off the knee and back on it too. */
const FASTEST = 7
/** The most the head is pushed, metres a second squared. */
const PUSHED = 35
/** The head is tipped no more than this over what it is at the aim, degrees. */
const HEAD_TIPS = 15
const ARM = ['shoulder', 'elbow', 'forearm', 'wrist'] as const

type Setup = { weapon?: string; second?: string; side?: 'R' | 'L'; sex?: 'male' | 'female'; mode?: 'first' | 'third'; oneHand?: boolean; shield?: boolean; pitch?: number }
const scene = ({ weapon = 'glock_17', second = '', side = 'R', sex = 'male', mode = 'third', oneHand = false, shield = false }: Setup) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(LENS, SCREEN, 0.01, 50)
  const eyes = new THREE.Vector3()
  const view = { yaw: 0, pitch: 0, speed: 0, crouch: false, turned: 0 }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: view.yaw, pitch: view.pitch, cameraMode: mode, running: false, speed: Math.abs(view.speed), position: gunner.avatar.root.position.toArray() }) as never,
    ...(shield ? { shields: createBodyShields(() => ({ root: buildShieldModel(THREE, 'ballistic_shield', side === 'R' ? 'L' : 'R'), remove: () => undefined }) as never) as unknown as GunnerShields } : {}),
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
  /** One frame in the room's own order: the body where the last one left it, the eye on it, and then the gunner, who turns the view. */
  const step = (): void => {
    root.rotation.y = view.yaw + Math.PI
    // backwards: away from where it looks
    root.position.x += Math.sin(view.yaw) * view.speed * FRAME
    root.position.z += Math.cos(view.yaw) * view.speed * FRAME
    gunner.avatar.update(FRAME, { speed: Math.abs(view.speed), running: false, crouch: view.crouch, down: false, pitch: view.pitch })
    root.updateMatrixWorld(true)
    camera.position.copy(gunner.avatar.eye(eyes))
    gunner.update(FRAME, false)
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
  /** How far the gun is from the head, over the floor: on a knee the body is behind its place, bent the head is ahead of it. */
  const reachOut = (): number => {
    const gun = gunner.gun!.tool.model.getWorldPosition(new THREE.Vector3())
    const headAt = at('head')
    return Math.hypot(gun.x - headAt.x, gun.z - headAt.z)
  }
  const barrel = (): THREE.Vector3 => new THREE.Vector3(1, 0, 0).applyQuaternion(gunner.gun!.tool.model.getWorldQuaternion(new THREE.Quaternion()))
  /** How far the crown of the head is from straight up, degrees: a trunk that leans under a neck held for another one throws it back. */
  const tipped = (): number => (new THREE.Vector3(0, 1, 0).applyQuaternion(gunner.avatar.mannequin.nodes.get('head')!.getWorldQuaternion(new THREE.Quaternion())).angleTo(new THREE.Vector3(0, 1, 0)) * 180) / Math.PI
  const spotsOf = (every: number): THREE.Vector3[] => {
    const spots: THREE.Vector3[] = []
    gunner.gun!.tool.model.traverse((object) => {
      const at = (object as THREE.Mesh).geometry?.getAttribute('position')
      for (let i = 0; at && object.visible && i < at.count; i += Math.max(1, Math.ceil(at.count / every))) spots.push(new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, i).applyMatrix4(object.matrixWorld))
    })
    return spots
  }
  /** The space of the shield where the hand has it, from the world. */
  const toShield = (): THREE.Matrix4 => new THREE.Matrix4().compose(gunner.shield!.placed!.offset, gunner.shield!.placed!.quaternion, new THREE.Vector3(1, 1, 1)).premultiply(root.matrixWorld).invert()
  /** A plate of the shield one does not see through is between these two, both in its space. */
  const isHidden = (from: THREE.Vector3, to: THREE.Vector3): boolean => shieldSpec().parts.some((part) => {
    if (part.id === 'grip' || part.id === 'view_port') return false
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation ?? [0, 0, 0]))).invert()
    const [a, b] = [from, to].map((point) => point.clone().sub(new THREE.Vector3(...part.position)).applyQuaternion(turn)) as [THREE.Vector3, THREE.Vector3]
    const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(...(part.shape as { size: [number, number, number] }).size))
    const met = new THREE.Ray(a, b.clone().sub(a).normalize()).intersectBox(box, new THREE.Vector3())
    return met !== null && met.distanceTo(a) < b.distanceTo(a)
  })
  /** The share of the gun on the screen of the eyes, and not behind the shield. */
  const seen = (): number => {
    const spots = spotsOf(4)
    const inverse = gunner.shield ? toShield() : null
    const eye = inverse && camera.position.clone().applyMatrix4(inverse)
    const inView = spots.filter((spot) => {
      if (eye && isHidden(eye, spot.clone().applyMatrix4(inverse!))) return false
      if (spot.applyMatrix4(camera.matrixWorldInverse).z > -camera.near) return false
      spot.applyMatrix4(camera.projectionMatrix)
      return Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1
    })
    return inView.length / spots.length
  }
  /** How far the nearest of these is from the plates of the shield where the hand has it. */
  const offPlates = (points: readonly THREE.Vector3[]): number => {
    const inverse = toShield()
    let least = Infinity
    for (const part of shieldSpec().parts) {
      if (part.id === 'grip') continue
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation ?? [0, 0, 0]))).invert()
      const half = new THREE.Vector3(...(part.shape as { size: [number, number, number] }).size).multiplyScalar(0.5)
      for (const point of points) {
        const local = point.clone().applyMatrix4(inverse).sub(new THREE.Vector3(...part.position)).applyQuaternion(turn)
        least = Math.min(least, Math.hypot(Math.max(0, Math.abs(local.x) - half.x), Math.max(0, Math.abs(local.y) - half.y), Math.max(0, Math.abs(local.z) - half.z)))
      }
    }
    return least
  }
  const armOf = (hand: 'R' | 'L'): THREE.Vector3[] => (['shoulder', 'elbow'] as const).flatMap((from) => Array.from({ length: 8 }, (_, i) => at(`${from}${hand}`).lerp(at(`${from === 'shoulder' ? 'elbow' : 'wrist'}${hand}`), i / 7)))
  /** The share of its range the arm's joint nearest to an end takes. */
  const ranged = (joint: string): number => {
    const j = skeleton.index.get(joint)!
    let most = 0
    for (let k = 0; k < skeleton.slotCount[j]!; k++) {
      const angle = gunner.avatar.drawn.angles[skeleton.slot[j]! + k]!
      most = Math.max(most, angle / (angle >= 0 ? skeleton.max[j * 3 + k]! : skeleton.min[j * 3 + k]!) || 0)
    }
    return most
  }
  return { gunner, view, step, play, at, pressed, twice, reachOut, tipped, barrel, seen, spotsOf, offPlates, armOf, ranged }
}

vi.setConfig({ testTimeout: 120_000 })
// vitest's worker answers its host between two bodies
afterEach(() => new Promise<void>((done) => setTimeout(done)))

const CASES: (Setup & { name: string; crouch?: boolean; walking?: boolean; ahead?: boolean })[] = [
  { name: 'two hands, first person', mode: 'first' },
  { name: 'the left hand, a woman', side: 'L', sex: 'female', weapon: 'beretta_92fs' },
  { name: 'one hand', oneHand: true },
  { name: 'a pair, first person', second: 'beretta_92fs', mode: 'first' },
  { name: 'crouched, a woman, first person', walking: true, crouch: true, sex: 'female', mode: 'first' },
  { name: 'a long barrel, walking back', weapon: 'colt_python', walking: true },
  { name: 'behind a shield', shield: true },
  { name: 'behind a shield, first person', shield: true, mode: 'first' },
  { name: 'one hand, a woman, first person', oneHand: true, sex: 'female', mode: 'first' },
  { name: 'a long barrel, a woman, first person', weapon: 'colt_python', sex: 'female', mode: 'first' },
  { name: 'aiming high, first person', pitch: 0.5, mode: 'first' },
  { name: 'aiming low, first person', pitch: -0.5, mode: 'first' },
  { name: 'aiming high', pitch: 0.5 },
  { name: 'aiming low', pitch: -0.5 },
  { name: 'walking ahead, first person', walking: true, ahead: true, mode: 'first' },
  { name: 'on a knee, first person', crouch: true, mode: 'first' },
  { name: 'on a knee, a woman, the left hand', crouch: true, sex: 'female', side: 'L' },
]

describe('the about-face with a pistol at the aim', () => {
  it.each(CASES)('$name: the gun in, the feet round in steps, and at the aim the other way', ({ crouch = false, walking = false, ahead = false, pitch = 0, ...setup }) => {
    const { gunner, view, step, play, at, pressed, twice, reachOut, tipped, barrel, seen, spotsOf, offPlates, armOf, ranged } = scene(setup)
    play(50)
    Object.assign(view, { crouch, speed: walking ? (crouch ? 0.8 : 1.2) * (ahead ? -1 : 1) : 0 })
    if (walking || crouch) play(70)
    if (crouch && !walking) expect(gunner.avatar.kneeling).toBe('held')
    // over the floor a gun aimed high is nearer already: the level aim is the measure
    const aimedOut = reachOut()
    view.pitch = pitch
    if (pitch) play(20)
    const isFirst = setup.mode === 'first'
    const tippedAtAim = tipped()
    const seenAtAim = isFirst ? seen() : 0
    const holding = setup.oneHand || setup.shield ? ([setup.side ?? 'R'] as const) : (['R', 'L'] as const)
    for (const each of holding) expect(gunner.reach![each].positionError, `hand ${each} on the gun at the aim`).toBeLessThan(HAND_OFF)
    // the guard by itself, there and back, is the measure: the turn adds nothing to it
    const guarded = new Map<string, number>()
    const off = { R: HAND_OFF, L: HAND_OFF }, askewMost = { R: HAND_TURNED, L: HAND_TURNED }
    for (const guard of ['high', null] as const) {
      gunner.guard = guard
      for (let i = 0; i < 42; i++) {
        step()
        for (const hand of ['R', 'L'] as const) {
          const { positionError, angleError } = gunner.reach![hand]
          off[hand] = Math.max(off[hand], positionError + 0.002)
          askewMost[hand] = Math.max(askewMost[hand], (angleError * 180) / Math.PI + 2)
        }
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
    const hand = setup.side ?? 'R'
    const legs = ['toesL', 'toesR', 'ankleL', 'ankleR', 'kneeL', 'kneeR'] as const
    const last = new Map(legs.map((id) => [id, at(id)]))
    // the walk's own pace, which the turn begins with
    const going = new THREE.Vector3(Math.sin(view.yaw), 0, Math.cos(view.yaw)).multiplyScalar(walking ? (crouch ? 0.8 : 1.2) * (ahead ? -1 : 1) : 0)
    let head = at('head')
    /** Nothing of the legs is thrown and the head is not pushed, from the first frame until the body is as it was. */
    const smooth = (frame: number): void => {
      for (const id of legs) {
        const now = at(id), speed = now.distanceTo(last.get(id)!) / FRAME
        if (speed > FASTEST) problems.push(`${id} goes ${speed.toFixed(1)} m/s at frame ${frame}`)
        last.set(id, now)
      }
      const now = at('head'), goes = now.clone().sub(head).divideScalar(FRAME), pushed = goes.distanceTo(going) / FRAME
      if (pushed > PUSHED) problems.push(`the head is pushed ${pushed.toFixed(0)} m/s2 at frame ${frame}`)
      head = now
      going.copy(goes)
    }
    const drawn: { readonly feet: Record<string, THREE.Vector3>; readonly out: number; readonly up: number }[] = []
    let lastYaw = view.yaw, frames = 0, wrist = at('wristR').sub(gunner.avatar.root.position), deepest = '', deep = 0
    for (; ;) {
      step()
      frames++
      smooth(frames)
      if (!gunner.turningAbout || frames > 200) break
      expect(gunner.rooted).toBe(true)
      const turned = Math.abs(((view.yaw - lastYaw) * 180) / Math.PI)
      lastYaw = view.yaw
      if (turned > SNAP) problems.push(`the view snaps ${turned.toFixed(1)} at frame ${frames}`)
      drawn.push({ feet: { L: at('toesL'), R: at('toesR') }, out: reachOut(), up: barrel().y })
      for (const each of holding) {
        const { positionError, angleError } = gunner.reach![each], askew = (angleError * 180) / Math.PI
        if (positionError > off[each]) problems.push(`hand ${each} off ${(positionError * 1000).toFixed(0)} mm at frame ${frames}`)
        if (askew > askewMost[each]) problems.push(`hand ${each} turned ${askew.toFixed(0)} off the gun at frame ${frames}`)
        for (const joint of ARM) if (ranged(`${joint}${each}`) > RANGE + 1e-6) problems.push(`${joint}${each} past its range at frame ${frames}`)
      }
      if (tipped() > tippedAtAim + HEAD_TIPS) problems.push(`the head is tipped ${tipped().toFixed(0)} at frame ${frames}, ${tippedAtAim.toFixed(0)} at the aim`)
      if (isFirst) {
        const share = seen(), least = setup.shield ? seenAtAim * SEEN_BESIDE_SHIELD : SEEN
        if (share < least) problems.push(`${(share * 100).toFixed(0)}% of the gun seen at frame ${frames}`)
      }
      if (setup.shield && frames % PRESSED_EVERY === 0) {
        const gunOff = offPlates(spotsOf(60)), armOff = offPlates(armOf(hand))
        if (gunOff < OFF_PLATES) problems.push(`the gun ${(gunOff * 1000).toFixed(0)} mm from the shield at frame ${frames}`)
        if (armOff < ARM_OFF_PLATES) problems.push(`the arm ${(armOff * 1000).toFixed(0)} mm from the shield at frame ${frames}`)
      }
      const now = at('wristR').sub(gunner.avatar.root.position)
      const went = now.distanceTo(wrist)
      if (went > HAND_JUMP) problems.push(`the hand jumps ${(went * 100).toFixed(0)} cm at frame ${frames}`)
      wrist = now
      if (frames % PRESSED_EVERY === 0) for (const { a, b, depth } of pressed()) {
        const more = depth - Math.max(PRESSED, guarded.get(`${a}>${b}`) ?? 0)
        if (more > DEEPER && more > deep) [deep, deepest] = [more, `${a} > ${b} ${(depth * 1000).toFixed(0)} mm at frame ${frames}`]
      }
    }
    if (deepest) problems.push(deepest)
    // the gathering of the feet takes as long as they need: from the first step on the share counts back from the end
    const planted = new Map<string, THREE.Vector3>()
    let farthest = 0
    drawn.forEach(({ feet, out, up }, index) => {
      const share = 1 - ((drawn.length - index) * FRAME) / seconds
      for (const [foot, spans] of Object.entries(stands)) spans.forEach(([from, to], stand) => {
        if (share < from! + 0.03 || share > to! - 0.03) return
        const key = `${foot}${stand}`, now = feet[foot]!
        if (!planted.has(key)) planted.set(key, now)
        const slid = Math.hypot(now.x - planted.get(key)!.x, now.z - planted.get(key)!.z)
        if (slid > SLID) problems.push(`foot ${key} slides ${(slid * 1000).toFixed(0)} mm at ${share.toFixed(2)}`)
      })
      if (share < 0.38 || share > 0.7) return
      farthest = Math.max(farthest, out)
      if (up < 0.5) problems.push(`the barrel is level at ${share.toFixed(2)}: ${up.toFixed(2)}`)
    })
    if (farthest > aimedOut * DRAWN_IN) problems.push(`the gun is ${farthest.toFixed(2)} m out, ${aimedOut.toFixed(2)} at the aim`)
    expect(view.turned).toBeCloseTo(side * Math.PI, 6)
    for (let i = 1; i <= FRAMES - 60; i++) {
      step()
      smooth(frames + i)
    }
    expect(problems).toEqual([])
    expect(gunner.guarded).toBeLessThan(0.05)
    expect(barrel().z, 'the barrel the other way').toBeGreaterThan(0.98 * Math.cos(view.pitch))
    if (crouch) expect(gunner.avatar.kneeling, 'down on its knee again').toBe('held')
    gunner.dispose()
  })

  it('back held, or pressed twice slowly, or in a guard, sitting on its heel or lying: it does not turn', () => {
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
    gunner.low = true
    play(90)
    expect(gunner.avatar.kneeling).toBe('seated')
    refused('on its heel')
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
