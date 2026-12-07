/**
 * Varredura do grupo D (docs/checklist-ajustes.md §8.3, "árvore pequena flutuando"; regra §12). A copa de uma árvore é desenhada em dois cachos de folhagem, e o de cima
 * ficava solto no ar acima do de baixo (a árvore pequena em toda semente, a grande em 2 de 3), preso só por uma junta através do vão. Toda peça do catálogo com folhagem,
 * em muitas sementes: cada parte de folhagem chega ao chão por partes que se tocam (caixas envolventes, folga de 1 cm), nenhuma fica pendurada no vazio.
 */
import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../../src'
import { OTHER_DOMAIN_FURNITURE, PLAN_FURNITURE_WITHOUT_PIECE } from '../../src/testing'
import { fakeDocument } from '../helpers/fake-document'
import { interactives } from '../helpers/interactives'

type Shape = { readonly kind: string; readonly size?: readonly number[]; readonly radius?: number; readonly height?: number }
type PartLike = { readonly id: string; readonly material?: string; readonly anchored?: boolean; readonly shape: Shape; readonly position?: readonly number[]; readonly rotation?: readonly number[] }
type Bounds = readonly [number, number, number, number, number, number]

/** Folga de toque (m): duas partes a menos que isto uma da outra se tocam. */
const TOUCH = 0.01
/** Sementes de cada peça: a folhagem é sorteada por semente. */
const SEEDS = 40

const boundsOf = (part: PartLike): Bounds => {
  const s = part.shape
  const half = s.size ? s.size.map((side) => side / 2) : s.kind === 'sphere' ? [s.radius ?? 0, s.radius ?? 0, s.radius ?? 0] : [s.radius ?? 0, (s.height ?? 0) / 2, s.radius ?? 0]
  const [hx = 0, hy = 0, hz = 0] = half
  const [x = 0, y = 0, z = 0] = part.position ?? []
  const [rx = 0, ry = 0, rz = 0] = part.rotation ?? []
  const place = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))
  const box = new THREE.Box3(new THREE.Vector3(-hx, -hy, -hz), new THREE.Vector3(hx, hy, hz)).applyMatrix4(place)
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]
}

const touches = (a: Bounds, b: Bounds): boolean =>
  a[0] <= b[3] + TOUCH && b[0] <= a[3] + TOUCH && a[1] <= b[4] + TOUCH && b[1] <= a[4] + TOUCH && a[2] <= b[5] + TOUCH && b[2] <= a[5] + TOUCH

/** As partes de folhagem que não chegam ao chão (nem a uma parte presa) por partes que se tocam. */
const hangingFoliage = (parts: readonly PartLike[]): string[] => {
  const bounds = parts.map(boundsOf)
  const reached = new Set<number>()
  const queue: number[] = []
  parts.forEach((part, index) => {
    if (part.anchored === true || (bounds[index]?.[1] ?? 1) <= TOUCH) {
      reached.add(index)
      queue.push(index)
    }
  })
  for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
    const from = bounds[index]
    if (!from) continue
    bounds.forEach((other, next) => {
      if (reached.has(next) || !touches(from, other)) return
      reached.add(next)
      queue.push(next)
    })
  }
  return parts.filter((part, index) => part.material === 'foliage' && !reached.has(index)).map((part) => part.id)
}

const types = defaultFurnitureCatalog()
  .filter((entry) => !(((entry as { category?: string }).category ?? '') in OTHER_DOMAIN_FURNITURE))
  .map((entry) => entry.type)
  .filter((type) => !(type in PLAN_FURNITURE_WITHOUT_PIECE))

const partsOf = (type: string, seed: number): readonly PartLike[] | undefined => {
  try {
    return furnitureSpec(THREE, type, { seed, catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } }).spec.parts as readonly PartLike[]
  } catch {
    return undefined
  }
}

describe('grupo D: a folhagem se apoia no que a segura, nunca no ar', () => {
  it('toda peça do catálogo com folhagem, em várias sementes', () => {
    const leafy = types.filter((type) => partsOf(type, 1)?.some((part) => part.material === 'foliage'))
    expect(leafy.length, 'peças com folhagem no catálogo').toBeGreaterThanOrEqual(6)
    const wrong: string[] = []
    for (const type of leafy) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const hanging = hangingFoliage(partsOf(type, seed) ?? [])
        if (hanging.length > 0) wrong.push(`${type} semente ${seed}: ${hanging.length} partes de folhagem no ar (${hanging.slice(0, 4).join(', ')})`)
      }
    }
    const types_ = new Set(wrong.map((line) => line.split(' ')[0]))
    expect(wrong, `${wrong.length} casos em ${types_.size} de ${leafy.length} peças (${[...types_].join(', ')}):\n${wrong.slice(0, 20).join('\n')}`).toEqual([])
  })
})
