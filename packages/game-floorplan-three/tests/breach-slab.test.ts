import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { GAME_DEPTH_PRECISION, coincidentFacesOf } from '@adatechnology/game-shapes-three'
import { EXPLOSIVES } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

type MaskData = { readonly data: Uint8Array; readonly w: number; readonly h: number; readonly start: number; readonly len: number; readonly y0: number; readonly height: number; readonly axes: { readonly along: number; readonly up: number } }

function c4(): { energy: number; tnt: number } {
  const explosive = EXPLOSIVES.find((x) => x.id === 'c4')
  if (!explosive?.tnt) throw new Error('no C4 with its TNT equivalent in the arsenal')
  return { energy: explosive.energy, tnt: explosive.tnt }
}

function setup() {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(planOf('sobrado', 3), { destruction: world, destructionRenderer: renderer })
  scene.add(house.group)
  house.destruction.activate()
  return { world, house, d: house.destruction }
}

/** The plaster mask the breach view drew for `partId` (its shells share it). */
function maskOf(house: ReturnType<typeof setup>['house'], partId: string): MaskData | undefined {
  let found: MaskData | undefined
  const items = house.structure.meshesOf(partId).filter((it) => it.mesh)
  house.group.traverse((object) => {
    const mask = (object.userData as { breachMask?: MaskData }).breachMask
    if (!found && mask && object.name === 'breach-shell' && items.some((it) => it.mesh!.parent === object.parent) && mask.axes.up === 2) found = mask
  })
  return found
}

/** Whether the mask is cut at a point of the house's space. */
const cutAt = (mask: MaskData, p: readonly number[]): boolean => {
  const i = Math.floor((p[mask.axes.along]! - mask.start) / mask.len * mask.w), j = Math.floor((p[mask.axes.up]! - mask.y0) / mask.height * mask.h)
  return mask.data[j * mask.w + i]! > 127
}

describe('a slab the world opened is drawn open', () => {
  it('a C4 charge 10 cm under a floor slab, off its middle, cuts a hole through it where the world opened it, and only there', () => {
    const { world, house, d } = setup()
    const slab = house.structure.parts.find((p) => /^slab_1_p\d+$/.test(p.id) && house.structure.meshesOf(p.id).some((it) => it.mesh))!
    expect(slab).toBeDefined()
    // a quarter of the way in along u and a third along v: a mask with u and v swapped, or mirrored, is cut somewhere else
    const u = slab.aabb[0] + (slab.aabb[2] - slab.aabb[0]) * 0.25, v = slab.aabb[1] + (slab.aabb[3] - slab.aabb[1]) * 0.35
    house.group.updateMatrixWorld(true)
    const at = house.group.localToWorld(new THREE.Vector3(u, slab.y0 - 0.1, v))
    const { energy, tnt } = c4()
    world.explode([at.x, at.y, at.z], energy, 15, undefined, { charge: { tnt } })
    for (let t = 0; t < 2; t += 0.1) world.update(0.1)
    d.breach.flush(Infinity)
    const opening = world.part(d.id!, slab.id)?.opening
    expect(opening).toBeDefined()
    expect(d.breach.has(slab.id)).toBe(true)
    const mask = maskOf(house, slab.id)!
    expect(mask).toBeDefined()
    const centre = house.group.worldToLocal(new THREE.Vector3(...opening!.center))
    expect(cutAt(mask, [centre.x, centre.y, centre.z])).toBe(true)
    // the point mirrored through the panel's middle, and the one with u and v swapped round it, stay whole
    const mu = slab.aabb[0] + slab.aabb[2] - centre.x, mv = slab.aabb[1] + slab.aabb[3] - centre.z
    expect(cutAt(mask, [mu, centre.y, mv])).toBe(false)
    expect(cutAt(mask, [slab.aabb[0] + (centre.z - slab.aabb[1]), centre.y, slab.aabb[1] + (centre.x - slab.aabb[0])])).toBe(false)
    const open = mask.data.reduce((k, x) => k + (x > 127 ? 1 : 0), 0)
    expect(open / mask.data.length).toBeLessThan(0.25)
  })

  it('the slab with its hole draws no two faces in one plane (CLAUDE.md §13): what the cut adds meets nothing of the house', () => {
    const { world, house, d } = setup()
    const slab = house.structure.parts.find((p) => /^slab_1_p\d+$/.test(p.id) && house.structure.meshesOf(p.id).some((it) => it.mesh))!
    house.group.updateMatrixWorld(true)
    const at = house.group.localToWorld(new THREE.Vector3((slab.aabb[0] + slab.aabb[2]) / 2, slab.y0 - 0.1, (slab.aabb[1] + slab.aabb[3]) / 2))
    const { energy, tnt } = c4()
    world.explode([at.x, at.y, at.z], energy, 15, undefined, { charge: { tnt } })
    for (let t = 0; t < 2; t += 0.1) world.update(0.1)
    d.breach.flush(Infinity)
    expect(d.breach.has(slab.id)).toBe(true)
    const after = coincidentFacesOf(house.group as never, { depth: GAME_DEPTH_PRECISION, maxHits: 50_000, maxPerPair: 4 })
    // what the slab's cut draws (its shell, the blocks laid bare at the edge of the hole) against everything; the walls' own cuts are another debt
    const cut = after.filter((hit) => /breach:slab_/.test(hit.labelA) || /breach:slab_/.test(hit.labelB))
    expect(cut.map((hit) => `${hit.labelA} × ${hit.labelB}`)).toEqual([])
  })
})
