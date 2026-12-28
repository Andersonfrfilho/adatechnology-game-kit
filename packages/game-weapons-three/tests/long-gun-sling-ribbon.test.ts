import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 240_000 })

// Owner, 2026-12-28: with the vertical handle on the forend the loose strap was twisted, thinned to a point by the support hand and changed its way at once there. Webbing hangs in an easy curve.
const HOSTS = [['remington_870', 'forend_grip_shells'], ['mossberg_500', 'forend_grip_shells_mossberg'], ['mossberg_590', 'forend_grip_shells_mossberg']] as const
const cases = HOSTS.flatMap(([weapon, id]) => (['R', 'L'] as const).flatMap((side) => [true, false].map((hasHandle) => ({ weapon, id, side, hasHandle }))))
/** The drawn breadth across its own way (metres, of 0.032), and the most it may turn and twist from one of its 40 points to the next, degrees. */
const MOST = { narrowest: 0.028, bend: 48, twist: 30 } as const

const measure = (strap: THREE.Mesh): { narrowest: number; bend: number; twist: number } => {
  const position = strap.geometry.getAttribute('position')
  const rows = Array.from({ length: position.count / 2 }, (_, i) => {
    const near = new THREE.Vector3().fromBufferAttribute(position, i * 2), far = new THREE.Vector3().fromBufferAttribute(position, i * 2 + 1)
    return { middle: near.clone().add(far).multiplyScalar(0.5), breadth: far.sub(near) }
  })
  let narrowest = Infinity, bend = 0, twist = 0
  for (let i = 1; i < rows.length; i++) {
    const { middle, breadth } = rows[i]!, last = rows[i - 1]!
    const way = middle.clone().sub(last.middle)
    if (i < rows.length - 1) bend = Math.max(bend, (way.angleTo(rows[i + 1]!.middle.clone().sub(middle)) * 180) / Math.PI)
    way.normalize()
    for (const each of [breadth, last.breadth]) narrowest = Math.min(narrowest, each.clone().addScaledVector(way, -each.dot(way)).length())
    twist = Math.max(twist, (last.breadth.angleTo(breadth) * 180) / Math.PI)
  }
  return { narrowest, bend, twist }
}

describe('the webbing of a long gun sling as it is drawn', () => {
  it.each(cases)('$weapon $side, handle $hasHandle: keeps its breadth, curves and twists little by little', ({ weapon, id, side, hasHandle }) => {
    const at = scene(weapon, side, 'third')
    at.gunner.fitted([{ id: 'sling', mount: 'sling' }, ...(hasHandle ? [{ id, mount: 'rail_bottom' }] : [])] as never)
    at.step(60)
    const strap = at.gunner.avatar.root.getObjectByName('long-gun-strap') as THREE.Mesh
    const faults: string[] = []
    const check = (when: string): void => {
      const { narrowest, bend, twist } = measure(strap)
      if (narrowest < MOST.narrowest) faults.push(`${when}: ${(narrowest * 1000).toFixed(0)} mm broad`)
      if (bend > MOST.bend) faults.push(`${when}: bends ${bend.toFixed(0)} degrees`)
      if (twist > MOST.twist) faults.push(`${when}: twists ${twist.toFixed(0)} degrees`)
    }
    for (const pitch of [0, 0.35, -0.35]) {
      at.aim(pitch)
      at.step(50)
      check(`aim ${pitch}`)
    }
    at.aim(0)
    at.step(40)
    const forward = at.part('pump').position.x
    let farthest = 0
    for (const [action, frames] of [['rack', 200], ['inspect', 130]] as const) {
      expect(at.gunner.act(action)).toBe(true)
      for (let i = 0; i < frames; i += 5) {
        at.step(5)
        farthest = Math.max(farthest, Math.abs(at.part('pump').position.x - forward))
        check(`${action}, frame ${i}`)
      }
    }
    expect(farthest, 'the pump went back').toBeGreaterThan(0.05)
    expect(faults).toEqual([])
    at.gunner.dispose()
  })
})
