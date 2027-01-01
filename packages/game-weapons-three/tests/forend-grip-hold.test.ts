import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { gunInBody } from './support/gun-in-body'
import { deepestInGun, scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// Owner, 2026-12-28 (V3b): with the forend that has a vertical handle, the support hand holds the handle and pumps by it.
const HOSTS = [['remington_870', 'forend_grip_shells'], ['mossberg_500', 'forend_grip_shells_mossberg'], ['mossberg_590', 'forend_grip_shells_mossberg']] as const
const cases = HOSTS.flatMap(([weapon, id]) => (['male', 'female'] as const).map((sex) => ({ weapon, id, sex })))
/** The most the loose strap turns from one of its 40 points to the next, degrees. */
const FOLD = 45
const SLING = { id: 'sling', mount: 'sling' }
const on = (id: string) => ({ id, mount: 'rail_bottom' })

type Scene = ReturnType<typeof scene>
const reachOf = ({ gunner, support }: Scene): number => gunner.reach![support as 'R' | 'L'].positionError
const fit = ({ gunner }: Scene, ...parts: { id: string; mount: string }[]): void => gunner.fitted(parts as never)
const handleOf = ({ gunner }: Scene): THREE.Object3D => gunner.avatar.root.getObjectByName('forend-handle')!

/** How far the nearest point of the hand is from the sleeves of the five shells (12 mm round each axis, the shell's +x, 70 mm of it); negative inside. */
const offTheShells = (at: Scene, wrist: THREE.Object3D): number => {
  const point = new THREE.Vector3()
  let nearest = Infinity
  for (const shell of [0, 1, 2, 3, 4].map((i) => at.gunner.avatar.root.getObjectByName(`forend-shell-${i}`)!)) wrist.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const points = mesh.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      shell.worldToLocal(mesh.localToWorld(point.fromBufferAttribute(points, i)))
      const along = Math.max(-point.x, point.x - 0.07, 0), across = Math.hypot(point.y, point.z) - 0.012
      nearest = Math.min(nearest, along > 0 ? Math.hypot(along, Math.max(across, 0)) : across)
    }
  })
  return nearest
}

/** The support hand on the handle: closed round it from both sides, nothing of it inside, the wrist in its range. Lengths in metres, in the handle's own frame (its axis down -y). */
const expectOnHandle = (at: Scene, when: string, misses = 0.004): void => {
  const { gunner, joint, support } = at
  const handle = handleOf(at), wrist = gunner.avatar.root.getObjectByName(`wrist${support}`)!
  const inHandle = (id: string): THREE.Vector3 => handle.worldToLocal(joint(id + support))
  const out = support === 'L' ? -1 : 1
  expect(reachOf(at), `${when}: the palm off its place`).toBeLessThan(misses)
  const palm = inHandle('middleMCP')
  expect(palm.z * out, `${when}: the palm on the side of its own arm`).toBeGreaterThan(0.015)
  expect(Math.hypot(palm.x, palm.z), `${when}: the palm to the axis`).toBeLessThan(0.05)
  for (const finger of ['index', 'middle', 'ring', 'little']) {
    const tip = inHandle(`${finger}DIP`)
    expect(tip.z * out, `${when}: the ${finger} finger round to the other side`).toBeLessThan(-0.01)
    expect(Math.hypot(tip.x, tip.z), `${when}: the ${finger} finger loose`).toBeLessThan(0.05)
  }
  expect(deepestInGun(wrist, handle), `${when}: the hand inside the handle`).toBeLessThan(0.001)
  const off = offTheShells(at, wrist)
  expect(off, `${when}: the hand in the shells`).toBeGreaterThan(-0.001)
  const bend = 180 - (wrist.worldToLocal(joint(`elbow${support}`)).angleTo(wrist.worldToLocal(joint(`middleMCP${support}`))) * 180) / Math.PI
  expect(bend, `${when}: the wrist`).toBeLessThan(62)
}

describe('the support hand on the handle of a forend', () => {
  it.each(cases)('$weapon $sex: holds it at the three aims and crouched', { timeout: 120000 }, async ({ weapon, id, sex }) => {
    const at = scene(weapon, 'R', 'third', sex)
    fit(at, on(id))
    at.step(50)
    for (const pitch of [0, 0.35, -0.35]) {
      at.aim(pitch)
      at.step(50)
      expectOnHandle(at, `aim ${pitch}`)
      // the same as with the factory forend (long-gun-in-body)
      expect(gunInBody(at.gunner.avatar.root, at.model()).depth, `aim ${pitch}: the gun in the body`).toBeLessThanOrEqual(0.015)
      // the first weapon looks into every cell of the body: 32 s on a slow runner
      await yieldToRunner()
    }
    at.aim(0)
    at.goes.crouch = true
    at.step(80)
    expectOnHandle(at, 'crouched')
    at.gunner.dispose()
  })

  it.each(cases)('$weapon $sex: pumps by it after a shot and by hand, forward and back', ({ weapon, id, sex }) => {
    const at = scene(weapon, 'R', 'third', sex)
    fit(at, on(id))
    at.step(50)
    const forward = at.part('pump').position.x
    for (const [stroke, begin, frames] of [['shot', () => at.gunner.fired(1, false), 70], ['rack', () => at.gunner.act('rack'), 200]] as const) {
      begin()
      let farthest = 0
      for (let i = 0; i < frames; i++) {
        at.step()
        const travel = Math.abs(at.part('pump').position.x - forward)
        expect(reachOf(at), `${stroke}, frame ${i}: the hand goes with the handle`).toBeLessThan(0.004)
        if (travel > farthest + 0.01) expectOnHandle(at, `${stroke}, pump ${Math.round(travel * 1000)} mm back`)
        farthest = Math.max(farthest, travel)
      }
      expect(farthest, `${stroke}: the pump all the way back`).toBeGreaterThan(0.05)
      expectOnHandle(at, `after the ${stroke}`)
    }
    at.gunner.dispose()
  })

  it.each(cases)('$weapon $sex: goes to it and back to the factory forend without a jump', ({ weapon, id, sex }) => {
    const at = scene(weapon, 'R', 'third', sex)
    const before = at.joint(`wrist${at.support}`)
    let last = before
    const run = (when: string): void => {
      for (let i = 0; i < 50; i++) {
        at.step()
        const now = at.joint(`wrist${at.support}`)
        expect(now.distanceTo(last), `${when}, frame ${i}`).toBeLessThan(0.02)
        last = now
      }
    }
    fit(at, on(id))
    run('put on')
    expectOnHandle(at, 'put on')
    fit(at)
    run('taken off')
    expect(last.distanceTo(before), 'back where it was').toBeLessThan(0.003)
    at.gunner.dispose()
  })

  it.each(HOSTS.flatMap(([weapon, id]) => (['R', 'L'] as const).map((side) => ({ weapon, id, side }))))('$weapon $side: the loose strap goes under the end of the forend and by the handle, with the pump forward and back', ({ weapon, id, side }) => {
    const at = scene(weapon, side, 'third')
    fit(at, SLING, on(id))
    at.step(50)
    const root = at.gunner.avatar.root, strap = root.getObjectByName('long-gun-strap')!, forend = at.part('pump')
    const clear = (when: string): void => {
      expect(deepestInGun(strap, forend), `${when}: in the forend`).toBeLessThan(0.001)
      expect(deepestInGun(strap, root.getObjectByName(`wrist${at.support}`)!), `${when}: in the hand`).toBeLessThan(0.002)
      const position = (strap as THREE.Mesh).geometry.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3(), last = new THREE.Vector3()
      for (let i = 2; i < position.count; i += 2) {
        const breadth = a.fromBufferAttribute(position, i).distanceTo(b.fromBufferAttribute(position, i + 1))
        expect(breadth, `${when}: the breadth of the strap at ${i}`).toBeLessThan(0.036)
        const way = a.clone().add(b).multiplyScalar(0.5).sub(last.fromBufferAttribute(position, i - 2).add(b.fromBufferAttribute(position, i - 1)).multiplyScalar(0.5))
        if (i > 4) expect((way.angleTo(before) * 180) / Math.PI, `${when}: a fold in the strap at ${i}`).toBeLessThan(FOLD)
        before.copy(way)
      }
    }
    const before = new THREE.Vector3()
    clear('forward')
    const from = forend.position.x
    at.gunner.fired(1, false)
    for (let i = 0; i < 60 && Math.abs(forend.position.x - from) < 0.05; i++) at.step()
    expect(Math.abs(forend.position.x - from)).toBeGreaterThan(0.05)
    clear('back')
    at.gunner.dispose()
  })
})
