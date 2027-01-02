import { skeleton as pure } from '@adatechnology/game-characters'
import { createCarrySockets, createHeldRig, createLeanInto, createMannequin } from '@adatechnology/game-characters-three'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import type { Vec3 } from '@adatechnology/game-contracts'
import { HANDGUNS, SHIELDS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildShieldModel, createBodyGuns, createShieldInHand, shieldSpec } from '../src'

/** The shield in one hand and a handgun in the other: the fist closed on its bar, the gun past the edge, nothing through anything, on every body and with either hand. */
const FRAME = 1 / 60
const shield = SHIELDS.ballistic_shield
const bodies = ['average_m', 'average_f'] as const
const skeletons = Object.fromEntries(bodies.map((id) => [id, pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === id)!))]))
/** Half an arm's thickness, a hair less than drawn: the bones keep this far from the panel. */
const ARM = 0.035
const SIDES = ['R', 'L'] as const

const holding = (weapon: string, side: 'R' | 'L', body: (typeof bodies)[number], crouch = 0) => {
  const skeleton = skeletons[body]!
  const mannequin = createMannequin(skeleton, { THREE })
  const sockets = createCarrySockets(THREE, mannequin)
  const gun = createBodyGuns().create({ THREE, weapon, side, hands: 2, holster: 'waist', pouch: 'waist' })!
  gun.tool.outward = shield.gunOut
  for (const piece of [gun.holster, gun.pouch]) if (piece) sockets[piece.socket as 'waistR'].add(piece.root)
  const other: 'R' | 'L' = side === 'R' ? 'L' : 'R'
  const held = createShieldInHand({ THREE, side: other })
  held.model.add(buildShieldModel(THREE, 'ballistic_shield', other))
  held.beside(gun.tool.placed)
  const rigs = { gun: createHeldRig(skeleton, mannequin, gun.tool, { sockets }), shield: createHeldRig(skeleton, mannequin, held) }
  const posed = pure.createPosedSkeleton(skeleton)
  const leanInto = createLeanInto(skeleton)
  let pitch = 0
  let raised = false
  const step = (): void => {
    gun.tool.alone = held.keepsHand
    gun.tool.setPitch(pitch)
    gun.tool.update(FRAME, { fired: 0, reloading: false, guard: raised ? 'high' : null })
    held.update(FRAME)
    const pose = pure.createPose(skeleton)
    if (crouch) for (const at of SIDES) {
      pose[pure.poseSlot(skeleton, `hip${at}`, 'flexion')] = crouch
      pose[pure.poseSlot(skeleton, `knee${at}`, 'flexion')] = crouch * 1.6
    }
    pure.poseSkeleton(skeleton, pose, posed, true)
    leanInto(pose, posed, held.lean)
    rigs.gun.apply(pose, posed, null, 0)
    rigs.shield.apply(pose, posed, null, 0)
    pure.poseSkeleton(skeleton, pose, posed, true)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
  }
  const point = (joint: string): THREE.Vector3 => new THREE.Vector3().fromArray(posed.position, skeleton.index.get(joint)! * 3)
  /** How far the nearest point of the way between two joints is from the plates, less than nothing inside one; the shield as it is placed. */
  const clear = (points: readonly THREE.Vector3[]): number => {
    let least = Infinity
    const inverse = new THREE.Matrix4().compose(held.placed.offset, held.placed.quaternion, new THREE.Vector3(1, 1, 1)).invert()
    for (const part of shieldSpec().parts) {
      if (part.id === 'grip') continue
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rotation ?? [0, 0, 0]))).invert()
      const half = new THREE.Vector3(...(part.shape as { size: Vec3 }).size).multiplyScalar(0.5)
      for (const at of points) {
        const local = at.clone().applyMatrix4(inverse).sub(new THREE.Vector3(...part.position)).applyQuaternion(turn)
        least = Math.min(least, Math.hypot(Math.max(0, Math.abs(local.x) - half.x), Math.max(0, Math.abs(local.y) - half.y), Math.max(0, Math.abs(local.z) - half.z)))
      }
    }
    return least
  }
  const along = (from: string, to: string, tail = 1): THREE.Vector3[] => Array.from({ length: 12 }, (_, i) => point(from).lerp(point(to), (i / 11) * tail))
  const arms = (): number => Math.min(...SIDES.flatMap((at) => [clear(along(`shoulder${at}`, `elbow${at}`)), clear(along(`elbow${at}`, `wrist${at}`))]))
  const gunPoints = (): THREE.Vector3[] => {
    const points: THREE.Vector3[] = []
    gun.tool.model.traverse((object) => {
      const at = (object as THREE.Mesh).geometry?.getAttribute('position')
      for (let i = 0; at && i < at.count; i += 3) points.push(new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, i).applyMatrix4(object.matrixWorld))
    })
    return points
  }
  for (let i = 0; i < 60; i++) step()
  return { gun, held, rigs, step, arms, clear, point, gunPoints, other, side, skeleton, setPitch: (next: number) => (pitch = next), setRaised: (on: boolean) => (raised = on) }
}
type Holding = ReturnType<typeof holding>
const check = (at: Holding, label: string): void => {
  const { rigs, other, side } = at
  expect(rigs.shield.reach[other].positionError, `${label}: the hand on the bar`).toBeLessThan(0.006)
  expect(rigs.shield.reach[other].angleError, `${label}: the wrist`).toBeLessThan(0.12)
  expect(rigs.gun.reach[side].positionError, `${label}: the hand on the gun`).toBeLessThan(0.006)
  expect(at.arms(), `${label}: an arm in the shield`).toBeGreaterThan(ARM)
  expect(at.clear(at.gunPoints()), `${label}: the gun in the shield`).toBeGreaterThan(0.01)
}

describe('a ballistic shield and a handgun', () => {
  it.each(Object.keys(HANDGUNS).flatMap((weapon) => SIDES.map((side) => ({ weapon, side }))))('$weapon in the $side hand: held past the edge, up, level and down', ({ weapon, side }) => {
    for (const body of bodies) {
      const at = holding(weapon, side, body)
      check(at, `${body} level`)
      for (const pitch of [0.6, -0.6]) {
        at.setPitch(pitch)
        for (let i = 0; i < 30; i++) at.step()
        check(at, `${body} ${pitch}`)
      }
      at.setPitch(0)
      at.setRaised(true)
      for (let i = 0; i < 60; i++) at.step()
      check(at, `${body} muzzle up`)
    }
  })

  it.each(bodies)('%s: the eyes look through the view port, the shield covers from over the mouth to under the belly and never goes into the ground', (body) => {
    const at = holding('beretta_92fs', 'R', body)
    const inverse = new THREE.Matrix4().compose(at.held.placed.offset, at.held.placed.quaternion, new THREE.Vector3(1, 1, 1)).invert()
    for (const eye of ['eyeR', 'eyeL']) {
      const seen = at.point(eye).applyMatrix4(inverse)
      const top = shield.size.height / 2 - shield.viewPort.below
      expect(seen.y).toBeLessThan(top - 0.03)
      expect(seen.y).toBeGreaterThan(top - shield.viewPort.height + 0.03)
      expect(Math.abs(seen.z), eye).toBeLessThan(shield.size.middle / 2 - 0.02)
      expect(seen.x, 'behind it').toBeLessThan(-0.15)
    }
    expect(at.held.placed.offset.y - shield.size.height / 2).toBeLessThan(at.point('hipR').y + 0.06)
    const low = holding('beretta_92fs', 'R', body, 1.5)
    expect(low.held.placed.offset.y - shield.size.height / 2).toBeGreaterThanOrEqual(shield.poses.floor - 1e-6)
  })

  it.each(SIDES.flatMap((side) => bodies.map((body) => ({ side, body }))))('$body, gun in the $side hand: hung from the sling for a magazine change and taken back', ({ side, body }) => {
    const at = holding('beretta_92fs', side, body)
    let least = Infinity
    let farthest = 0
    const until = (done: () => boolean, each?: () => void): void => {
      for (let i = 0; i < 300 && !done(); i++) {
        at.step()
        least = Math.min(least, at.arms(), at.clear(at.gunPoints()))
        each?.()
      }
      expect(done()).toBe(true)
    }
    expect(at.held.act('hang')).toBe(true)
    until(() => at.held.hung)
    expect(at.gun.tool.act('reload_empty', undefined, 2.4)).toBe(true)
    until(() => !at.gun.tool.action, () => {
      // on its way from the shield it is still the body's: it answers for the gun once it is all there
      if (at.gun.tool.released.support < 0.02) farthest = Math.max(farthest, at.rigs.gun.reach[at.other].positionError)
    })
    expect(farthest, 'the free hand is on the magazine and the slide').toBeLessThan(0.03)
    expect(at.held.act('take')).toBe(true)
    until(() => !at.held.hung && !at.held.action)
    for (let i = 0; i < 40; i++) at.step()
    check(at, 'taken back')
    expect(least, 'something in the shield on the way').toBeGreaterThan(0)
  })

  it('goes no farther than who is before it, and the blow lands as it gets there', () => {
    // owner, 2026-12-25: "quando eu bati com o escudo no avancar da batida a mulher atravessou o escudo"
    const at = holding('beretta_92fs', 'R', 'average_m')
    const rest = at.held.placed.offset.z, room = 0.05
    const landed: number[] = []
    let most = 0, least = 0, still = 0, longest = 0, last = rest
    at.held.onBlow = () => landed.push(room - (at.held.placed.offset.z - rest))
    at.held.act('bash')
    for (let i = 0; i < 60; i++) {
      at.held.against(room - (at.held.placed.offset.z - rest))
      at.step()
      const z = at.held.placed.offset.z
      most = Math.max(most, z - rest)
      if (!landed.length) least = Math.min(least, z - rest)
      still = at.held.action && Math.abs(z - last) < 0.0005 ? still + 1 : 0
      longest = Math.max(longest, still)
      last = z
    }
    expect(least, 'drawn back before it goes').toBeLessThan(-0.02)
    expect(longest, 'frames it stands still in the middle of the blow').toBeLessThan(5)
    expect(most).toBeLessThan(room + 0.015)
    expect(landed).toHaveLength(1)
    expect(landed[0]).toBeLessThan(0.03)
    expect(at.held.placed.offset.z).toBeCloseTo(rest, 2)
  })

  it('who stands in it already pushes it back with no jump, there and home', () => {
    const at = holding('beretta_92fs', 'R', 'average_m')
    const rest = at.held.placed.offset.z
    let last = rest, jump = 0
    at.held.act('bash')
    for (let i = 0; i < 60; i++) {
      at.held.against(-0.04 - (at.held.placed.offset.z - rest))
      at.step()
      jump = Math.max(jump, Math.abs(at.held.placed.offset.z - last))
      last = at.held.placed.offset.z
    }
    expect(jump).toBeLessThan(0.018)
    expect(at.held.action).toBeNull()
    expect(last).toBeCloseTo(rest, 2)
  })

  it('comes up from the floor to its guard in the hand, with no jump, and is no use before that', () => {
    const at = holding('beretta_92fs', 'R', 'average_m')
    const rest = at.held.placed.offset.clone(), last = new THREE.Vector3(0, 0.05, 0.7)
    at.held.lift({ position: last, quaternion: new THREE.Quaternion(-0.5, 0.5, -0.5, 0.5) })
    expect(at.held.act('bash')).toBe(false)
    expect(at.held.hung).toBe(false)
    let jump = 0, frames = 0
    for (; frames < 120 && at.held.action === 'lift'; frames++) {
      at.step()
      jump = Math.max(jump, last.distanceTo(at.held.placed.offset))
      last.copy(at.held.placed.offset)
    }
    expect(frames).toBeGreaterThan(40)
    expect(frames).toBeLessThan(90)
    expect(jump).toBeLessThan(0.06)
    for (let i = 0; i < 20; i++) at.step()
    expect(at.held.placed.offset.distanceTo(rest)).toBeLessThan(0.02)
    check(at, 'in the guard')
  })

  it('strikes ahead once and comes back', () => {
    const at = holding('beretta_92fs', 'R', 'average_m')
    const rest = at.held.placed.offset.z
    let most = 0, blows = 0
    at.held.onBlow = () => blows++
    expect(at.held.act('bash')).toBe(true)
    expect(at.held.act('bash')).toBe(false)
    for (let i = 0; i < 60; i++) {
      at.step()
      most = Math.max(most, at.held.placed.offset.z - rest)
      check(at, `frame ${i}`)
    }
    expect(blows).toBe(1)
    expect(most).toBeGreaterThan(shield.attacks[0]!.reach * 0.9)
    expect(Math.abs(at.held.placed.offset.z - rest)).toBeLessThan(0.003)
  })
})
