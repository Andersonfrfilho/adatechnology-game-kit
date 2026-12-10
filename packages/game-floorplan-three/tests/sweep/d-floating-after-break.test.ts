/**
 * Varredura do grupo D (docs/checklist-ajustes.md §0, §8.3, §5: o que fica no ar depois de quebrar; regra §12). Todo móvel do catálogo, sem exceção:
 * quebra o que o sustenta (toda parte que toca o chão; no que é pendurado, as partes presas à parede) e, 5 s depois, nada fica parado sem apoio.
 * O teste de catálogo antigo pulava o que pendurava, o que não montava e o que não tinha "pé"; este percorre tudo e lista cada móvel afetado.
 */
import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { floatingObjects } from '../helpers/broken-checks'
import { fakeDocument } from '../helpers/fake-document'
import { physicsOption } from '../setup-physics'
import { interactives } from '../helpers/interactives'

type PartLike = { readonly id: string; readonly material?: string; readonly shape: { readonly size?: readonly number[]; readonly height?: number }; readonly position?: readonly number[] }
const STEP = 1 / 30
const SECONDS = 5
const halfHeight = (part: PartLike): number => (part.shape.size ? part.shape.size[1]! / 2 : (part.shape.height ?? 0) / 2)

const breakPart = (world: ReturnType<typeof createDestruction>, id: string, part: PartLike): boolean => {
  const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
  for (let i = 0; i < 16; i++) {
    const state = world.part(id, part.id)
    if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') return true
    world.hitPart(id, part.id, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 40000, radius: 0.05, source: 'test' })
  }
  return world.part(id, part.id)?.status === 'broken'
}

const METALS = /steel|iron|alumin|metal|brass|copper/
// o que a planta declara sem peça solta (a escada é parte da planta) não entra
const types = defaultFurnitureCatalog()
  .filter((entry) => !(((entry as { category?: string }).category ?? '') in OTHER_DOMAIN_FURNITURE))
  .map((entry) => entry.type)
  .filter((type) => !(type in PLAN_FURNITURE_WITHOUT_PIECE))

/** O que um móvel deixa no ar quando o que o sustenta quebra: '' quando nada; o motivo quando o teste nem chega a quebrar. */
const floatingAfterSupportBreaks = (type: string): string => {
  let made: ReturnType<typeof furnitureSpec>
  try {
    made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } })
  } catch (error) {
    return `não monta (${(error as Error).message})`
  }
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  const parts = made.spec.parts as readonly PartLike[]
  const anchored = new Set(world.anchoredParts(id))
  const supports = parts.filter((part) => anchored.has(part.id) || (part.position?.[1] ?? 0) - halfHeight(part) < 0.03)
  const broken = supports.filter((part) => breakPart(world, id, part))
  // nada no chão e nada preso à parede: o móvel fica parado no ar só porque nada o tirou do lugar (o ar-condicionado de parede, que saía fixo sem peça presa)
  if (supports.length === 0) return 'nada o sustenta: nenhuma peça no chão nem presa à parede'
  // aço e ferro aguentam a pancada no mundo real: o que só se apoia em metal fica em pé, e isso não é defeito
  if (broken.length === 0 && supports.every((part) => METALS.test(part.material ?? ''))) return ''
  if (broken.length === 0) return `nada do que o sustenta quebra (${supports.map((part) => `${part.id}:${part.material ?? '?'}`).join(', ') || 'sem apoio'})`
  for (let t = 0; t < SECONDS; t += STEP) {
    world.update(STEP)
    renderer.update(STEP)
  }
  const floating = floatingObjects(world, renderer, scene)
  return floating.length > 0 ? `no ar depois de quebrar ${broken.map((part) => part.id).join(', ')}: ${floating.join(', ')}` : ''
}

describe('grupo D: nada fica no ar quando o que sustenta quebra', () => {
  it('todo móvel do catálogo, quebrado pelo apoio', async () => {
    const wrong: string[] = []
    for (const type of types) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      const why = floatingAfterSupportBreaks(type)
      if (why) wrong.push(`${type}: ${why}`)
    }
    expect(wrong, `${wrong.length} de ${types.length} móveis com algo no ar ou que não quebram pelo apoio:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
