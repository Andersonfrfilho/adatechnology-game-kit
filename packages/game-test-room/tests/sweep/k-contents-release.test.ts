/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0 grupo D; regra §12): toda peça do catálogo da casa que desenha conteúdo (`userData.contents`: caixa de correio, geladeira,
 * armário, estante, lixeira...). Quebram-se todas as suas partes e 5 s depois nenhuma pilha desenhada fica no ar: cada uma virou item solto da sala (ou saiu da peça).
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { TestableItem } from '@adatechnology/game-contracts'
import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'
import { builtOf, householdArea, runFor, stacksOf } from '../support/household-room'

const SECONDS = 5
const CHUNK = 30
const ON_THE_GROUND = 0.1

const stackItemsOf = (item: TestableItem): string[] => [...new Set(stacksOf(builtOf(item)).map((node) => (node.userData.contents as { item: string }).item))]

describe('grupo K: o que uma peça guarda cai quando a peça quebra', () => {
  it('toda peça da casa com conteúdo desenhado, quebrada por inteiro', async () => {
    const area = await householdArea()
    const holders = area.items('en').filter((item) => stacksOf(builtOf(item)).length > 0)
    expect(holders.length, 'peças com conteúdo').toBeGreaterThan(5)
    const stockItems = [...new Set(holders.flatMap(stackItemsOf))]
    const demo = demoItems('en')
    const template = demo.find((item) => item.id === 'glass_bottle') as (typeof demo)[number]
    const catalog = demoItems('en', stockItems.map((id) => ({ ...template, id, name: id })))
    const wrong: string[] = []
    for (let from = 0; from < holders.length; from += CHUNK) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      const room = makeRoom({ scenery: { table: null, shelf: null }, catalog })
      room.loadModule(await householdArea())
      const slotOf = (at: number): [number, number, number] => [-12.6 + (at % 10) * 2.8, 0, -10 + Math.floor(at / 10) * 5]
      const group = holders.slice(from, from + CHUNK)
      const pieces = group.map((item, at) => ({ item, piece: room.spawn(item.id, slotOf(at), 0) }))
      runFor(room, 0.2)
      for (const { piece } of pieces) {
        for (const part of room.world.state(piece.objectId)?.parts ?? []) {
          for (let blow = 0; blow < 12 && room.world.part(piece.objectId, part.id)?.status !== 'broken'; blow++) {
            room.world.hitPart(piece.objectId, part.id, { type: 'blunt', point: [piece.root.position.x, 1, piece.root.position.z], energy: 3e7, radius: 1 })
          }
        }
        runFor(room, 0.05)
      }
      runFor(room, SECONDS)
      for (const { item, piece } of pieces) {
        const hanging = stacksOf(piece.root).filter((node) => new THREE.Box3().setFromObject(node).min.y > ON_THE_GROUND)
        if (hanging.length > 0) wrong.push(`${item.id}: ${hanging.length} pilha(s) no ar (${[...new Set(hanging.map((node) => (node.userData.contents as { item: string }).item))].join(', ')})`)
      }
    }
    expect(wrong, `${wrong.length} de ${holders.length} peças com conteúdo no ar:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
