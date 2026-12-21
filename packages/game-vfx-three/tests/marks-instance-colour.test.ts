import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMarkLayer } from '../src/marks'
import { createFakeCanvas } from './fake-canvas'

/** three adds `instanceColor` on the first `setColorAt`, and a mesh with it is another program (USE_INSTANCING_COLOR): the warm-up draws the meshes `prepare` made, so they need it already. */
describe('the instanced marks that take a colour have it from prepare()', () => {
  const layer = () => createMarkLayer(THREE as never, { ground: undefined, createCanvas: createFakeCanvas, rockGeometry: new THREE.BoxGeometry(), plateGeometry: new THREE.BoxGeometry() })
  const meshes = (marks: ReturnType<typeof layer>) => marks.group.children.filter((child) => (child as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[]

  it('gives the rock, plate and scratch meshes an instance colour before any mark, and blood none', () => {
    const marks = layer()
    marks.prepare()
    const coloured = meshes(marks).filter((mesh) => mesh.instanceColor !== null)
    expect(meshes(marks)).toHaveLength(4)
    expect(coloured).toHaveLength(3)
  })

  it('keeps the same attribute when the first marks are drawn (the program does not change)', () => {
    const marks = layer()
    marks.prepare()
    const before = meshes(marks).map((mesh) => mesh.instanceColor)
    marks.handle({ type: 'add', mark: { kind: 'rock', x: 0, y: 0, z: 0, scale: [1, 1, 1], rotation: [0, 0, 0], plate: false, color: 0x303030 } })
    marks.handle({ type: 'add', mark: { kind: 'rock', x: 1, y: 0, z: 0, scale: [1, 1, 1], rotation: [0, 0, 0], plate: true, color: 0x303030 } })
    marks.handle({ type: 'add', mark: { kind: 'scrape', x: 0, z: 0, y: 0, length: 1, width: 0.1, rotation: 0, color: 0x202020 } as never })
    expect(meshes(marks).map((mesh) => mesh.instanceColor)).toEqual(before)
    expect(meshes(marks).map((mesh) => mesh.instanceColor).every((attribute, index) => attribute === before[index])).toBe(true)
  })
})
