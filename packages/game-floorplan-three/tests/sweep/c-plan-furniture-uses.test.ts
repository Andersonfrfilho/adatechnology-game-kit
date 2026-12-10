/**
 * Varredura do grupo C (docs/checklist-ajustes.md §0, §8.1: o U/E não oferece a ação). Percorre todos os tipos de móvel das plantas:
 * - a mesma peça tem as mesmas ações em toda sala (§17): a gaveta ou a tampa que a casa oferece à mão (`PLAN_FURNITURE_HAND_PARTS`) também abre no
 *   item do catálogo das salas de teste (`furnitureItems`, usado pela sala da casa completa);
 * - nenhum tipo fica com o uso "por vir" (`PLAN_FURNITURE_WITHOUT_USE` com motivo de ação que falta). As mecânicas novas que o dono mandou para specs
 *   próprias em 2026-12-05 (subir em árvore, nadar, escorregar, colher fruta, pegar livro da estante, dirigir os veículos da planta) dizem "its own spec"
 *   e não são defeito da lista.
 * A falha lista cada tipo afetado.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { PLAN_FURNITURE_HAND_PARTS, PLAN_FURNITURE_WITHOUT_USE } from '../../src'
import { furnitureItems } from '../../src/test-area/furniture-items'
import { fakeDocument } from '../helpers/fake-document'

const PENDING = /to come|thread/

describe('grupo C: toda peça das plantas tem a ação dela em toda sala', () => {
  it('a gaveta ou tampa que a casa oferece também abre no item das salas', () => {
    const wrong: string[] = []
    const types = Object.keys(PLAN_FURNITURE_HAND_PARTS)
    const items = furnitureItems({ types, nameOf: (type) => type, document: fakeDocument as never })
    for (const type of types) {
      const item = items.find((candidate) => candidate.id === `furniture_${type}`)
      if (!item) {
        wrong.push(`${type}: sem item nas salas`)
        continue
      }
      const built = item.build(THREE) as THREE.Object3D
      const clips = [...(item.animations ?? []), ...((built.userData.animations as { name?: string; id?: string }[] | undefined) ?? [])]
      if (!clips.some((clip) => /^open/.test(String((clip as { name?: string; id?: string }).name ?? (clip as { id?: string }).id ?? '')))) wrong.push(`${type}: ${PLAN_FURNITURE_HAND_PARTS[type]} não abre no item das salas`)
    }
    expect(wrong, `${wrong.length} de ${types.length} tipos sem a parte que abre nas salas:\n${wrong.join('\n')}`).toEqual([])
  })

  it('nenhum tipo fica com a ação "por vir"', () => {
    const pending = Object.entries(PLAN_FURNITURE_WITHOUT_USE).filter(([, why]) => PENDING.test(why)).map(([type, why]) => `${type}: ${why}`)
    expect(pending, `${pending.length} tipos com a ação por vir:\n${pending.join('\n')}`).toEqual([])
  })
})
