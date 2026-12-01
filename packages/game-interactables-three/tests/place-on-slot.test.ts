import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { drawSlotContents, placeOnSlot } from '../src'

/** A drawn item as the catalogue draws it: origin at the bottom centre, y up (a toothbrush 2 x 18 x 2 cm). */
const brush = (): THREE.Object3D => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02))
  mesh.position.y = 0.09
  const root = new THREE.Group()
  root.add(mesh)
  return root
}

const boxOf = (object: THREE.Object3D): THREE.Box3 => {
  object.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(object)
}

describe('placeOnSlot', () => {
  it('stands an item with its base on the slot', () => {
    const item = brush()
    placeOnSlot(THREE, item, [0.2, 0.8, 0.02])
    const box = boxOf(item)
    expect(box.min.y).toBeCloseTo(0.8, 6)
    expect(box.max.y).toBeCloseTo(0.98, 6)
  })

  for (const lay of ['x', 'z'] as const) {
    it(`lays an item along ${lay}, lying on the slot with its middle on the slot's point`, () => {
      const parent = new THREE.Group()
      const item = brush()
      parent.add(item)
      placeOnSlot(THREE, item, [0.2, 0.8, 0.02], 0, lay)
      expect(item.parent).toBe(parent)
      const box = boxOf(item)
      const size = box.getSize(new THREE.Vector3())
      expect(box.min.y).toBeCloseTo(0.8, 6)
      expect(size.y).toBeCloseTo(0.02, 6)
      expect(lay === 'x' ? size.x : size.z).toBeCloseTo(0.18, 6)
      const middle = box.getCenter(new THREE.Vector3())
      expect(middle.x).toBeCloseTo(0.2, 6)
      expect(middle.z).toBeCloseTo(0.02, 6)
    })
  }
})

describe('drawSlotContents', () => {
  const box = (): THREE.Object3D => {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.03))
    mesh.position.y = 0.09
    root.add(mesh)
    return root
  }
  const spec = {
    containers: [
      {
        id: 'counter',
        volume: { center: [0, 0.9, 0] as [number, number, number], half: [0.3, 0.1, 0.2] as [number, number, number] },
        slots: [
          { pos: [-0.2, 0.8, 0] as [number, number, number], max: [0.1, 0.04, 0.1] as [number, number, number] },
          { pos: [0, 0.9, 0] as [number, number, number], max: [0.1, 0.1, 0.1] as [number, number, number], part: 'drawer' },
          { pos: [0.2, 0.8, 0] as [number, number, number], max: [0.05, 0.04, 0.2] as [number, number, number], lay: 'z' as const },
          { pos: [0.1, 0.8, 0] as [number, number, number], max: [0.1, 0.1, 0.1] as [number, number, number] },
        ],
        contents: [{ type: 'soap', qty: 1 }, null, { type: 'toothpaste', qty: 1, data: { dirt: 0.5 } }, null],
      },
    ],
  }

  it('draws what the piece comes with, laid as its slot says, tagged with the container and the slot, then what the roll gives the free slots', () => {
    const group = new THREE.Group()
    const rolled: number[] = []
    const drawn = drawSlotContents(THREE, group, spec, {
      buildItem: (stack) => (stack.type === 'unknown' ? null : box()),
      roll: (_container, free) => {
        rolled.push(free.length)
        return [{ type: 'cup', qty: 2 }]
      },
    })
    expect(rolled).toEqual([1])
    expect(drawn.map((object) => object.userData.contents)).toEqual([
      { container: 'counter', slot: 0, item: 'soap', qty: 1 },
      { container: 'counter', slot: 2, item: 'toothpaste', qty: 1, data: { dirt: 0.5 } },
      { container: 'counter', slot: 3, item: 'cup', qty: 2 },
    ])
    expect(drawn.map((object) => object.name)).toEqual(['contents_counter_0', 'contents_counter_1', 'contents_counter_2'])
    expect(drawn.every((object) => object.parent === group)).toBe(true)
    const laid = boxOf(drawn[1]!)
    expect(laid.min.y).toBeCloseTo(0.8, 6)
    expect(laid.getSize(new THREE.Vector3()).z).toBeCloseTo(0.18, 6)
  })

  it('leaves the free slots empty without a roll, and draws nothing for an id the builder does not have', () => {
    const drawn = drawSlotContents(THREE, new THREE.Group(), { containers: [{ ...spec.containers[0]!, contents: [{ type: 'unknown', qty: 1 }, null, null, null] }] }, { buildItem: (stack) => (stack.type === 'unknown' ? null : box()) })
    expect(drawn).toEqual([])
  })
})
