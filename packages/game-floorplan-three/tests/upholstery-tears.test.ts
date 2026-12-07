import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction, MATERIALS, TEAR_CALIBERS } from '@adatechnology/game-destruction'
import type { Vec3 } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

/**
 * A round tears cloth where it goes in (docs/checklist-ajustes.md §5: "sofá com muitos tiros: o tecido não mostra nenhum estrago", "colchões da cama: nenhum
 * estrago"): a frayed rim a little wider than the round and what lies behind it showing, whether the cloth is the cover coat of a cushion or a cover drawn as a part
 * of its own (the cover of an arm, the back of a sofa). The old renderer tore only the coat; a cover part took an 11 mm dark dot. The class: every part of a
 * material that tears (`fracture: 'tear'`) a round reaches from outside, on every furniture type of the catalogue that has one.
 */
const catalog = defaultFurnitureCatalog()
const TEARS = new Set(MATERIALS.filter((material) => material.fracture === 'tear').map((material) => material.id))
const CALIBER_MM = 9
const FROM: readonly Vec3[] = [[0, -1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]]
const STEP = 1 / 60

const made = (type: string) => {
  try {
    return furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, options: { chairs: false } })
  } catch {
    return undefined
  }
}
const UPHOLSTERED = catalog.map((entry) => entry.type).filter((type) => made(type)?.spec.parts.some((part) => TEARS.has(part.material)))

describe('a round tears the upholstery of every furniture type where it goes in', () => {
  it('the catalogue has upholstered furniture (sofas, armchairs, beds)', () => {
    expect(UPHOLSTERED).toEqual(expect.arrayContaining(['armchair', 'sofa_3seat', 'double_bed']))
  })

  it('a round into the cover of an arm shows the foam padding behind the cover in the tear, not a dark dot', () => {
    const furniture = made('armchair')!
    const scene = new THREE.Scene()
    const world = createDestruction()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const id = world.add(furniture.spec, { id: 'armchair' })
    const root = furniture.build(THREE)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root)
    const [landed] = world.shoot([2, 0.35, 0], [-1, 0, 0], 500, CALIBER_MM)
    for (let i = 0; i < 3; i++) {
      world.update(STEP)
      renderer.update(STEP)
    }
    expect(landed?.part).toBe('arm_cover_outer_0')
    const cover = root.getObjectByName('arm_cover_outer_0')!
    const cores = cover.children.filter((child) => child.userData.tear !== undefined).map((tear) => (tear.userData.tear as { core: number }).core)
    expect(cores).toContain(MATERIALS.find((material) => material.id === 'foam')!.visual!.innerColor)
  })

  it.each(UPHOLSTERED)('%s: every cloth or foam part a round lands on shows a tear at least as wide as the round', (type) => {
    const furniture = made(type)!
    const scene = new THREE.Scene()
    const world = createDestruction()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const id = world.add(furniture.spec, { id: type })
    const root = furniture.build(THREE)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root)
    const meshesOf = new Map<string, THREE.Mesh[]>()
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      const part = (mesh.userData.destructionPart ?? mesh.parent?.userData.destructionPart) as string | undefined
      if (mesh.isMesh && part) meshesOf.set(part, [...(meshesOf.get(part) ?? []), mesh])
    })
    const wrong: string[] = []
    const seen = new Set<string>()
    // what is judged is a hole the world opened in a part that tears (a round that only dents it, a bush of leaves, leaves no hole to tear around)
    const holed = new Set<string>()
    world.on('hole', (event) => holed.add((event as { part: string }).part))
    for (const part of furniture.spec.parts.filter((p) => TEARS.has(p.material))) {
      const c = part.position
      const from = FROM.find((d) => world.raycast([c[0] - d[0] * 3, c[1] - d[1] * 3, c[2] - d[2] * 3], d, 6)?.part === part.id)
      if (!from) continue
      holed.clear()
      const [landed] = world.shoot([c[0] - from[0] * 3, c[1] - from[1] * 3, c[2] - from[2] * 3], from, 500, CALIBER_MM)
      for (let i = 0; i < 3; i++) {
        world.update(STEP)
        renderer.update(STEP)
      }
      const hit = landed?.part
      const landedPart = furniture.spec.parts.find((p) => p.id === hit)
      if (!hit || !landedPart || !TEARS.has(landedPart.material) || !holed.has(hit) || seen.has(hit)) continue
      seen.add(hit)
      const tears = (meshesOf.get(hit) ?? []).flatMap((mesh) => mesh.children.filter((child) => child.userData.tear !== undefined))
      const widest = tears.length > 0 ? Math.max(...tears.map((tear) => Math.max(...(tear.userData.tear as { radii: Float32Array }).radii) * tear.getWorldScale(new THREE.Vector3()).x)) : 0
      if (widest < (CALIBER_MM / 1000) * TEAR_CALIBERS * 0.9) wrong.push(`${hit} (${landedPart.material}): ${tears.length} tears, widest ${(widest * 1000).toFixed(1)} mm`)
    }
        // the upholstery the report is about is judged, never skipped
    // a planter or garden bed is masonry and plants, no upholstery: only its name says bed
    if (/sofa|armchair|bed/.test(type) && !/planter|garden/.test(type)) expect(seen.size, 'cloth and foam parts holed').toBeGreaterThanOrEqual(2)
    expect(wrong).toEqual([])
  })
})
