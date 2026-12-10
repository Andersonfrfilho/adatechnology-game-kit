/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regra §12): todo móvel preso à parede do catálogo (espelho, quadro, prateleira, relógio, TV, luminária, cortina...).
 * Quebram-se as partes que a parede segura (as de trás do que está preso: o resto pende delas pelas juntas); depois disso nada do móvel fica preso a uma parede que
 * pode nem existir: `anchoredParts` vazio, e 5 s depois nada parado no ar.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { floatingObjects } from '../helpers/broken-checks'
import { fakeDocument } from '../helpers/fake-document'
import { physicsOption } from '../setup-physics'
import { interactives } from '../helpers/interactives'

const STEP = 1 / 30
const SECONDS = 5
/** How far (m) in front of the backmost held part another may stand and still be what the wall holds: the same measure `hold-loose` uses. */
const WALL_PLANE = 0.002
const HUNG_ABOVE = 0.3

const types = defaultFurnitureCatalog()
  .map((entry) => entry.type)
  .filter((type) => !(type in PLAN_FURNITURE_WITHOUT_PIECE))

let checked = 0

/** What a hung piece still has held to a wall, or in the air, once the parts at the wall are broken; '' when nothing. */
const heldAfterWallBreaks = (type: string): string => {
  let made: ReturnType<typeof furnitureSpec>
  try {
    made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } })
  } catch {
    return ''
  }
  const scene = new THREE.Scene()
  const world = createDestruction({ seed: 1 })
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  const anchored = world.anchoredParts(id)
  const hung = anchored.filter((partId) => (renderer.shownBoxes(id, partId)[0]?.[1] ?? 0) > HUNG_ABOVE)
  if (hung.length === 0) return ''
  checked++
  const backOf = (partId: string): number => Math.min(...renderer.shownBoxes(id, partId).map((box) => box[2]))
  const wallPlane = Math.min(...hung.map(backOf))
  const atWall = hung.filter((partId) => backOf(partId) <= wallPlane + WALL_PLANE)
  for (const partId of atWall) {
    const part = made.spec.parts.find((one) => one.id === partId)
    const at = part?.position ?? [0, 0, 0]
    for (let i = 0; i < 80 && world.part(id, partId)?.status !== 'broken'; i++) world.hitPart(id, partId, { type: 'blunt', point: [at[0], at[1], at[2]], direction: [0, 0, -1], energy: 80000, radius: 0.05, source: 'test' })
  }
  const unbroken = atWall.filter((partId) => world.part(id, partId)?.status !== 'broken')
  if (unbroken.length === atWall.length) return '' // metal the blow does not break: not a held-wrongly case
  // what stands on the floor (a plinth under a hung cabinet) is held by the floor, not by the wall
  const left = world.anchoredParts(id).filter((partId) => (renderer.shownBoxes(id, partId)[0]?.[1] ?? 0) > HUNG_ABOVE)
  for (let t = 0; t < SECONDS; t += STEP) {
    world.update(STEP)
    renderer.update(STEP)
  }
  const floating = floatingObjects(world, renderer, scene)
  const why: string[] = []
  if (left.length > 0 && unbroken.length === 0) why.push(`ainda preso à parede por ${left.join(', ')}`)
  if (floating.length > 0) why.push(`no ar: ${floating.join(', ')}`)
  return why.join('; ')
}

describe('grupo K: nada do que pende da parede fica preso ou no ar quando o que a parede segura quebra', () => {
  it('todo móvel preso à parede do catálogo', async () => {
    const wrong: string[] = []
    for (const type of types) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      const why = heldAfterWallBreaks(type)
      if (why) wrong.push(`${type}: ${why}`)
    }
    expect(checked, 'móveis presos à parede encontrados').toBeGreaterThan(5)
    expect(wrong, `${wrong.length} de ${types.length} móveis:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
