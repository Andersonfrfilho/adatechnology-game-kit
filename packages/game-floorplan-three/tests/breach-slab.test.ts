import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

type MaskData = { readonly data: Uint8Array; readonly w: number; readonly h: number }

function setup() {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(planOf('sobrado', 3), { destruction: world, destructionRenderer: renderer })
  scene.add(house.group)
  house.destruction.activate()
  return { world, house, d: house.destruction }
}

/** The plaster masks of the shells drawn for `partId` (what the breach view cut out of its range). */
function masksOf(house: ReturnType<typeof setup>['house'], partId: string): MaskData[] {
  const ranges = new Set(house.structure.meshesOf(partId).map((it) => it.mesh).filter(Boolean))
  const out: MaskData[] = []
  house.group.traverse((object) => {
    const mask = (object.userData as { breachMask?: MaskData }).breachMask
    if (mask && object.parent && [...ranges].some((mesh) => mesh!.parent === object.parent) && !out.includes(mask)) out.push(mask)
  })
  return out
}

describe('a slab the world opened is drawn open', () => {
  it('a C4 charge 10 cm under a floor slab cuts a hole through it, where the world opened it, and only there', () => {
    const { world, house, d } = setup()
    const slab = house.structure.parts.find((p) => /^slab_1_p\d+$/.test(p.id) && house.structure.meshesOf(p.id).some((it) => it.mesh))!
    expect(slab).toBeDefined()
    const centre: [number, number, number] = [(slab.aabb[0] + slab.aabb[2]) / 2, slab.y0 - 0.1, (slab.aabb[1] + slab.aabb[3]) / 2]
    house.group.updateMatrixWorld(true)
    const at = house.group.localToWorld(new THREE.Vector3(...centre))
    world.explode([at.x, at.y, at.z], 345_600, 15, undefined, { charge: { tnt: 0.76 } })
    for (let t = 0; t < 2; t += 0.1) world.update(0.1)
    d.breach.flush(Infinity)
    expect(world.part(d.id!, slab.id)?.opening).toBeDefined()
    expect(d.breach.has(slab.id)).toBe(true)
    const masks = masksOf(house, slab.id)
    expect(masks.length).toBeGreaterThan(0)
    const open = masks.reduce((n, m) => n + m.data.reduce((k, v) => k + (v > 127 ? 1 : 0), 0), 0)
    const total = masks.reduce((n, m) => n + m.w * m.h, 0)
    // a hole about the opening's size (r 0.55 m: ~0.95 m2 with its ragged edge), not the whole panel (4 x 5 m)
    expect(open).toBeGreaterThan(0)
    expect(open / total).toBeLessThan(0.25)
  })
})
