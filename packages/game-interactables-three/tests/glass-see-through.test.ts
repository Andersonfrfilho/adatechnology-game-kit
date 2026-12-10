import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createHousehold } from '@adatechnology/game-interactables-household'

import { createMeshApi } from '../src'

/**
 * A glass door is seen through: a pane, or a bowl, is one sheet of glass, so a look through it crosses at most two glass surfaces (into the glass and out of it) before
 * it meets what is behind. The porthole of the washing machine was a stack of closed glass discs, eight faces deep along its axis, and the drum's ribs behind it did not show
 * (docs/checklist-ajustes.md, washing machine strip v3, 2026-12-07).
 */
const household = createHousehold({ region: 'br', locale: 'en' })
/** Surfaces of glass a look through a door may cross: into one sheet and out of it. */
const MOST_GLASS = 2

type Built = { readonly group: THREE.Object3D; readonly parts: Record<string, THREE.Object3D>; readonly spec: ReturnType<typeof household.build> }

const buildOf = (typeId: string): Built => {
  const mesh = createMeshApi(THREE, { quality: 'game' })
  const spec = household.build(typeId, { seed: 3 }, mesh.api)
  const { group, parts } = mesh.finish(spec)
  group.updateMatrixWorld(true)
  // both faces of every surface are counted, whichever way the material shows
  group.traverse((node) => {
    const material = (node as THREE.Mesh).material
    for (const one of Array.isArray(material) ? material : material ? [material] : []) one.side = THREE.DoubleSide
  })
  return { group, parts: parts as Record<string, THREE.Object3D>, spec }
}

const isGlass = (object: THREE.Object3D): boolean => object.userData.material === 'glass'

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) out.push(node as THREE.Mesh)
  })
  return out
}

/** The surfaces a ray crosses: hits at one distance on one mesh are one surface (a ray on the diagonal of a quad meets both its triangles). */
const surfacesOf = (hits: readonly THREE.Intersection[]): THREE.Intersection[] =>
  hits.filter((hit, i) => !hits.slice(0, i).some((earlier) => earlier.object === hit.object && Math.abs(earlier.distance - hit.distance) < 1e-6))

/** The glass surfaces a ray crosses before it meets anything that is not glass, and that first thing (undefined when it meets nothing). */
const lookThrough = (group: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): { readonly glass: number; readonly behind?: THREE.Object3D } => {
  const direction = to.clone().sub(from).normalize()
  const hits = surfacesOf(new THREE.Raycaster(from, direction, 0, from.distanceTo(to) + 1).intersectObjects(meshesOf(group), false))
  let glass = 0
  for (const hit of hits) {
    if (!isGlass(hit.object)) return { glass, behind: hit.object }
    glass++
  }
  return { glass }
}

const within = (object: THREE.Object3D, ancestor: THREE.Object3D): boolean => {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (node === ancestor) return true
  return false
}

describe('glass doors are seen through', () => {
  it('the washing machine: from the middle of its door every look into the drum crosses the glass bowl twice at most and meets the drum', () => {
    const { group, parts } = buildOf('washing_machine')
    const door = parts.door!
    const drum = parts.drum!
    const glass = new THREE.Box3()
    for (const mesh of meshesOf(door).filter(isGlass)) glass.expandByObject(mesh)
    expect(glass.isEmpty(), 'the door has glass').toBe(false)
    const centre = glass.getCenter(new THREE.Vector3())
    const from = new THREE.Vector3(centre.x, centre.y, glass.max.z + 0.3)
    const drumBox = new THREE.Box3().setFromObject(drum)
    const depth = (drumBox.min.z + drumBox.max.z) / 2
    // the back of the drum and its wall all round, a drum's radius short of the side so the look clears the door's ring
    const targets = [new THREE.Vector3(centre.x, centre.y, drumBox.min.z + 0.02)]
    for (let degrees = 0; degrees < 360; degrees += 45) {
      const angle = (degrees * Math.PI) / 180
      targets.push(new THREE.Vector3(centre.x + 0.17 * Math.cos(angle), centre.y + 0.17 * Math.sin(angle), depth))
    }
    const faults = targets.flatMap((to) => {
      const look = lookThrough(group, from, to)
      const sees = look.behind !== undefined && within(look.behind, drum)
      return look.glass <= MOST_GLASS && sees ? [] : [`toward (${to.toArray().map((v) => v.toFixed(2)).join(', ')}): ${look.glass} glass surfaces, then ${look.behind ? (within(look.behind, drum) ? 'the drum' : String(look.behind.userData.material ?? look.behind.name)) : 'nothing'}`]
    })
    expect(faults).toEqual([])
  })

  it('every glass door of the catalogue: a look straight through its glass crosses two glass surfaces at most', () => {
    const faults: string[] = []
    const doors: string[] = []
    for (const type of household.types) {
      const { group, parts, spec } = buildOf(type.id)
      for (const part of spec.parts ?? []) {
        const node = parts[part.id]
        if (!node || (part.motion.kind !== 'hinge' && part.motion.kind !== 'slide')) continue
        const panes = meshesOf(node).filter(isGlass)
        if (panes.length === 0) continue
        doors.push(`${type.id}/${part.id}`)
        const glass = new THREE.Box3()
        for (const pane of panes) glass.expandByObject(pane)
        const size = glass.getSize(new THREE.Vector3())
        // a 3 x 3 grid over the middle of the glass, looked through along the axis it is thinnest on, from both sides
        const axis = size.x <= size.y && size.x <= size.z ? 0 : size.y <= size.z ? 1 : 2
        const [u, v] = [0, 1, 2].filter((k) => k !== axis) as [number, number]
        for (const a of [-0.3, 0, 0.3]) {
          for (const b of [-0.3, 0, 0.3]) {
            const at = glass.getCenter(new THREE.Vector3())
            at.setComponent(u, at.getComponent(u) + a * size.getComponent(u))
            at.setComponent(v, at.getComponent(v) + b * size.getComponent(v))
            for (const side of [1, -1]) {
              const from = at.clone().setComponent(axis, (side > 0 ? glass.max : glass.min).getComponent(axis) + side * 0.05)
              const to = at.clone().setComponent(axis, (side > 0 ? glass.min : glass.max).getComponent(axis) - side * 0.001)
              // only the glass of this door counts: what stands behind it (a drum, a shelf) ends the look
              const hits = surfacesOf(new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to)).intersectObjects(panes, false))
              if (hits.length > MOST_GLASS) faults.push(`${type.id} ${part.id} at (${a}, ${b}) from ${side > 0 ? '+' : '-'}${'xyz'[axis]}: ${hits.length} glass surfaces`)
            }
          }
        }
      }
      group.removeFromParent()
    }
    expect(doors, 'glass doors of the catalogue (the washing machine and the shower at least)').toEqual(expect.arrayContaining(['washing_machine/door', 'shower/glass_door']))
    expect(faults).toEqual([])
  })
})
