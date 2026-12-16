import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

type Point = [number, number, number]

const LEAF = 'ix:gate:g1'
/** A 5.56 rifle round at the muzzle (J) and its calibre (mm), as the room's rifle fires it. */
const ENERGY = 1700
const CALIBER = 5.56
/** A mark lies on a drawn face of the leaf: the sheet, its ribs and its tube are all within this of one another across the leaf (m). */
const ON_THE_STEEL = 0.05

function setup() {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const houseRenderer = houseOf(planOf('single_storey_a', 1), { destruction: world, destructionRenderer: renderer })
  const { house } = houseRenderer
  scene.add(house.group)
  house.destruction.activate()
  const marks: Point[] = []
  const visuals = (renderer as unknown as { visuals: { addBulletMark: (...args: unknown[]) => void } }).visuals
  const draw = visuals.addBulletMark.bind(visuals)
  visuals.addBulletMark = (...args) => {
    marks.push((args[1] as { toArray: () => Point }).toArray())
    draw(...args)
  }
  const leafBox = () => {
    house.group.updateMatrixWorld(true)
    const box = new THREE.Box3()
    house.group.traverse((o) => { if (o.userData.destructionPart === LEAF) box.expandByObject(o) })
    return box
  }
  /** Shoots along `axis` (`sign` its way) at `at`, from 1 m out, and returns the marks left on the leaf, entry first. */
  const shoot = (at: Point, axis: 1 | 2, sign: 1 | -1) => {
    const origin: Point = [...at]
    const direction: Point = [0, 0, 0]
    origin[axis] -= sign
    direction[axis] = sign
    marks.length = 0
    const hit = world.shoot(origin, direction, ENERGY, CALIBER)[0]!
    renderer.update(0.016)
    return { hit, marks: marks.slice(0, 2) }
  }
  return { house, leafBox, shoot }
}

describe('bullet holes in a gate leaf', () => {
  it('go through the steel of the shut leaf from either side, with the exit on the leaf and not behind it', () => {
    const { leafBox, shoot } = setup()
    const centre = leafBox().getCenter(new THREE.Vector3())
    for (const [dx, sign] of [[-0.55, 1], [0.3, -1]] as const) {
      const { hit, marks } = shoot([centre.x + dx, centre.y - 0.6, centre.z], 2, sign)
      expect(hit.part).toBe(LEAF)
      expect(hit.penetrated).toBe(true)
      expect(marks).toHaveLength(2)
      expect(Math.abs(marks[1]![2] - marks[0]![2])).toBeGreaterThan(0.001)
      expect(Math.abs(marks[1]![2] - marks[0]![2])).toBeLessThan(ON_THE_STEEL)
    }
  })

  it('go through the leaf left open overhead, from below and from above', () => {
    const { house, leafBox, shoot } = setup()
    house.parts[LEAF]!.opens!(1)
    const box = leafBox()
    const centre = box.getCenter(new THREE.Vector3())
    expect(box.max.y - box.min.y).toBeLessThan(0.5)
    for (const sign of [1, -1] as const) {
      const { hit, marks } = shoot([centre.x + 0.31, centre.y, centre.z + 0.2 * sign], 1, sign)
      expect(hit.part).toBe(LEAF)
      expect(hit.penetrated).toBe(true)
      expect(marks).toHaveLength(2)
      expect(Math.abs(marks[1]![1] - marks[0]![1])).toBeLessThan(ON_THE_STEEL)
    }
  })
})
