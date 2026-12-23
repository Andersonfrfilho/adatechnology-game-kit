import type { OrganId } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { MannequinStruck } from '../src/mannequin/destructible'
import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'

// Owner, 2026-12-22: "e os órgãos".
const FMJ = { caliber: 9, energy: 480, mass: 7.45, ammo: 'fmj' }
describe.each(['male', 'female'] as const)('the organs a bullet goes through (%s)', (sex) => {
  let target: MannequinTarget
  let last: MannequinStruck
  const make = async (): Promise<void> => {
    target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex }, at: [0, 0, 0], onStruck: (struck) => (last = struck) })
    await target.avatar.mannequin.organs.ready()
  }
  beforeAll(make, 40_000)
  afterAll(() => target.dispose())
  const jointAt = (name: string): THREE.Vector3 => target.avatar.mannequin.nodes.get(name)!.getWorldPosition(new THREE.Vector3())
  /** A round flying to -z past a joint, `x` to the body's left (+) and `y` up from it. */
  const shoot = (joint: string, x: number, y: number, round: Partial<typeof FMJ> = {}): readonly OrganId[] => {
    target.avatar.root.updateMatrixWorld(true)
    const at = jointAt(joint)
    const direction: Vec3 = [0, 0, -1]
    const met = target.body.surfaceRay!({ origin: [at.x + x, at.y + y, at.z + 2], direction, maxDistance: 5 })!
    target.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, ...FMJ, ...round })
    return last.organs.map(({ organ }) => organ)
  }

  it('meets the heart behind the breastbone, a lung to the side, the liver on the right and the bowel in the belly', () => {
    const thorax = jointAt('neck').y - jointAt('thoracic').y
    expect(shoot('thoracic', 0.025, thorax * 0.3)).toContain('heart')
    target.clear()
    const side = shoot('thoracic', -0.09, thorax * 0.55)
    expect(side).toContain('lungs')
    expect(side).not.toContain('heart')
    target.clear()
    expect(shoot('thoracic', -0.07, 0)).toContain('liver')
    target.clear()
    expect(shoot('pelvis', 0.03, 0.06).some((organ) => organ === 'smallIntestine' || organ === 'largeIntestine')).toBe(true)
    target.clear()
    expect(shoot('head', 0.02, 0.08)).toContain('brain')
    target.clear()
    expect(shoot('hipL', 0.02, -0.2)).toEqual([])
    target.clear()
  })

  it('a wound that stays in the body goes no farther than the bullet does', () => {
    // a tired round stops in the front of the chest
    shoot('thoracic', 0.025, 0.06, { energy: 30 })
    expect(last.wound.exit).toBeNull()
    for (const { at } of last.organs) expect(at).toBeLessThanOrEqual(last.wound.depth)
    target.clear()
  })

  it('bleeds on after a hit in the heart until it can stand no more, and a thigh does not', async () => {
    // one that nothing has felled yet
    target.dispose()
    await make()
    const thorax = jointAt('neck').y - jointAt('thoracic').y
    shoot('hipL', 0.06, -0.2, { energy: 100 })
    const before = target.health
    for (let t = 0; t < 1; t += 1 / 60) target.update(1 / 60)
    expect(target.health).toBeCloseTo(before, 6)
    target.clear()
    shoot('thoracic', 0.025, thorax * 0.3, { energy: 200 })
    const hit = target.health
    expect(hit).toBeGreaterThan(0)
    for (let t = 0; t < 1; t += 1 / 60) target.update(1 / 60)
    expect(target.health).toBeLessThan(hit * 0.5)
    target.clear()
  })
})
