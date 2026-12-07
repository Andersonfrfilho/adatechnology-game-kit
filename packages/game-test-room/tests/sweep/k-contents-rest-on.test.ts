/**
 * Varredura do grupo K (docs/checklist-ajustes.md §5, "despensa destruída: os itens que estavam dentro ficam flutuando" e "guarda-roupa destruído: roupas, cabides e
 * caixas ficam flutuando sem o móvel"; regra §12). Cada pilha desenhada numa peça da casa fica na vaga só enquanto a parte em que está apoiada (`SlotSpec.on`, medida
 * pela montagem) está inteira e na peça. No código antigo a sala só olhava se havia alguma caixa desenhada até 3 cm abaixo: com a prateleira quebrada, o rodapé da
 * despensa (2,1 cm abaixo do fundo) e as gavetas do guarda-roupa (2,4 cm abaixo do piso do vão) seguravam as pilhas no ar, e a granada no pé da despensa deixava as
 * pilhas de baixo enterradas no chão com a peça.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { TestableItem } from '@adatechnology/game-contracts'
import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'
import { builtOf, householdArea, runFor, stacksOf } from '../support/household-room'

const SECONDS = 3
/** A stack drawn more than this (m) over what is drawn under it is in the air (`CONTENTS_REST_GAP` of the room). */
const AIR = 0.03
/** A stack drawn more than this (m) under the floor went into it. */
const UNDER_FLOOR = -0.02

type Room = ReturnType<typeof makeRoom>

const tagOf = (node: THREE.Object3D): { container: string; slot: number; item: string } => node.userData.contents as { container: string; slot: number; item: string }
const keyOf = (node: THREE.Object3D): string => `${tagOf(node).container}#${tagOf(node).slot}`
/** The drawn stack a mesh belongs to, or null. */
const stackOf = (node: THREE.Object3D | null): THREE.Object3D | null => {
  for (let at = node; at; at = at.parent) if (at.userData.contents) return at
  return null
}
const isShown = (node: THREE.Object3D | null): boolean => {
  for (let at = node; at; at = at.parent) if (!at.visible) return false
  return true
}

/** The first drawn surface straight under the middle of the stack (a part of a piece, another stack, the floor): what it is and how far under the stack's bottom. */
const under = (scene: THREE.Object3D, node: THREE.Object3D): { readonly part: string | undefined; readonly stack: THREE.Object3D | null; readonly gap: number } => {
  const box = new THREE.Box3().setFromObject(node)
  const middle = box.getCenter(new THREE.Vector3())
  const ray = new THREE.Raycaster(middle, new THREE.Vector3(0, -1, 0), 0, 50)
  ray.layers.enableAll()
  // what a stack can lie on: a part of a piece, another stack or the ground; the water of a basin is not
  const solid = (object: THREE.Object3D): boolean => object.userData.destructionPart !== undefined || stackOf(object) !== null || /^terrain/.test(object.name)
  const hit = ray.intersectObject(scene, true).find((h) => (h.object as THREE.Mesh).isMesh && isShown(h.object) && stackOf(h.object) !== node && solid(h.object))
  if (!hit) return { part: undefined, stack: null, gap: box.min.y }
  // a tilted stack's lowest corner is under the middle of its bottom: the gap is measured from the middle, so a stack lying on a tilted board reads 0 or less
  return { part: hit.object.userData.destructionPart as string | undefined, stack: stackOf(hit.object), gap: middle.y - (box.max.y - box.min.y) / 2 - hit.point.y }
}

const ownerOf = (room: Room, partId: string): string | undefined => room.world.ids().find((objectId) => room.world.state(objectId)?.parts.some((part) => part.id === partId))
const breakPart = (room: Room, partId: string, at: THREE.Vector3): void => {
  for (let blow = 0; blow < 40; blow++) {
    const owner = ownerOf(room, partId)
    if (!owner || room.world.part(owner, partId)?.status === 'broken') return
    room.world.hitPart(owner, partId, { type: 'blunt', point: [at.x, 1, at.z], energy: 3e7, radius: 1 })
  }
}

/** A room of the household area whose catalogue has every item the pieces hold (the room lets a stack go only as an item it knows). */
async function stockedRoom(holders: readonly TestableItem[]): Promise<Room> {
  const stockItems = [...new Set(holders.flatMap((item) => stacksOf(builtOf(item)).map((node) => tagOf(node).item)))]
  const template = demoItems('en').find((item) => item.id === 'glass_bottle') as ReturnType<typeof demoItems>[number]
  const room = makeRoom({ scenery: { table: null, shelf: null }, catalog: demoItems('en', stockItems.map((id) => ({ ...template, id, name: id }))) })
  room.loadModule(await householdArea())
  return room
}

/** How far over what is drawn under it each stack of a piece is drawn, by stack. */
const gapsOf = (room: Room, root: THREE.Object3D): Map<string, number> => {
  room.scene.updateMatrixWorld(true)
  return new Map(stacksOf(root).map((node) => [keyOf(node), under(room.scene, node).gap]))
}

/**
 * What is wrong with the stacks of a piece now: still drawn though the part measured under it is broken or gone, drawn higher over what is under it than when the
 * piece was spawned (and over `AIR`: a layout that already draws a stack in the air is not this guard's), or under the floor.
 */
function wrongStacks(room: Room, root: THREE.Object3D, objectId: string, broken: ReadonlyMap<string, string>, spawned: ReadonlyMap<string, number>): string[] {
  room.scene.updateMatrixWorld(true)
  const standing = new Set((room.world.state(objectId)?.parts ?? []).filter((part) => part.status === 'intact' || part.status === 'damaged').map((part) => part.id))
  const wrong: string[] = []
  for (const node of stacksOf(root)) {
    const box = new THREE.Box3().setFromObject(node)
    const { gap } = under(room.scene, node)
    const support = broken.get(keyOf(node))
    if (support !== undefined && !standing.has(support)) wrong.push(`${keyOf(node)} ainda desenhada sem a parte ${support} embaixo (fundo a ${box.min.y.toFixed(2)} m)`)
    else if (gap > Math.max(AIR, (spawned.get(keyOf(node)) ?? 0) + 0.01)) wrong.push(`${keyOf(node)} ${(gap * 100).toFixed(1)} cm acima do que está desenhado embaixo`)
    else if (box.min.y < UNDER_FLOOR) wrong.push(`${keyOf(node)} enterrada ${(-box.min.y * 100).toFixed(1)} cm no chão`)
  }
  return wrong
}

describe('grupo K: o que uma prateleira segura cai quando ela some', () => {
  it('toda peça da casa com conteúdo desenhado: sem a parte embaixo de cada pilha, nenhuma pilha fica desenhada no ar', async () => {
    const area = await householdArea()
    const holders = area.items('en').filter((item) => stacksOf(builtOf(item)).length > 0)
    expect(holders.length, 'peças com conteúdo').toBeGreaterThan(5)
    const wrong: string[] = []
    const unbroken: string[] = []
    let measured = 0
    // one room a piece: the parts of two pieces share ids (`mdf_7`), and a part that came away is looked for among every object of the room
    for (const item of holders) {
      await new Promise<void>((resolve) => setImmediate(resolve))
      const room = await stockedRoom(holders)
      const pieces = [{ item, piece: room.spawn(item.id, [0, 0, -8], 0) }]
      runFor(room, 0.2)
      const spawnedGaps = pieces.map(({ piece }) => gapsOf(room, piece.root))
      room.scene.updateMatrixWorld(true)
      // what each stack rests on, measured in the room: the part of the piece drawn straight under it, or what the stack under it rests on (lowest stacks first)
      const supports = pieces.map(({ piece }) => {
        const found = new Map<string, string>()
        const bottom = (node: THREE.Object3D): number => new THREE.Box3().setFromObject(node).min.y
        for (const node of stacksOf(piece.root).sort((a, b) => bottom(a) - bottom(b))) {
          const hit = under(room.scene, node)
          const part = hit.stack ? found.get(keyOf(hit.stack)) : hit.part
          if (part !== undefined && hit.gap <= AIR && room.world.part(piece.objectId, part)) found.set(keyOf(node), part)
        }
        return found
      })
      pieces.forEach(({ item, piece }, at) => {
        const parts = new Set(supports[at]?.values())
        if (parts.size === 0) wrong.push(`${item.id}: nenhuma pilha com a parte embaixo medida`)
        for (const part of parts) {
          breakPart(room, part, piece.root.position)
          const owner = ownerOf(room, part)
          if (owner && room.world.part(owner, part)?.status !== 'broken') unbroken.push(`${item.id}:${part}`)
        }
        measured += [...(supports[at]?.values() ?? [])].filter((part) => !unbroken.includes(`${item.id}:${part}`)).length
      })
      runFor(room, SECONDS)
      pieces.forEach(({ item, piece }, at) => {
        for (const line of wrongStacks(room, piece.root, piece.objectId, supports[at] ?? new Map(), spawnedGaps[at] ?? new Map())) wrong.push(`${item.id}: ${line}`)
      })
    }
    console.info(`k-contents-rest-on: ${measured} pilhas sobre parte quebrada em ${holders.length} peças; apoio que não quebrou: ${unbroken.join(', ') || 'nenhum'}`)
    expect(measured, 'pilhas sobre uma parte medida e quebrada').toBeGreaterThan(40)
    expect(wrong, `${wrong.length} pilhas erradas em ${holders.length} peças:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)

  it('despensa e guarda-roupa com uma granada no pé: nenhuma pilha fica no ar nem enterrada no chão', async () => {
    const area = await householdArea()
    const holders = area.items('en').filter((item) => item.id === 'pantry' || item.id === 'wardrobe')
    expect(holders.map((item) => item.id).sort()).toEqual(['pantry', 'wardrobe'])
    const wrong: string[] = []
    for (const item of holders) {
      const room = await stockedRoom(holders)
      const piece = room.spawn(item.id, [0, 0, -8], 0)
      runFor(room, 0.2)
      const before = room.spawned().length
      const spawnedGaps = gapsOf(room, piece.root)
      expect(room.blastAt('m67', [piece.root.position.x, 0.2, piece.root.position.z + 0.5])).toBe(true)
      runFor(room, 4)
      for (const line of wrongStacks(room, piece.root, piece.objectId, new Map(), spawnedGaps)) wrong.push(`${item.id}: ${line}`)
      if (room.spawned().length === before) wrong.push(`${item.id}: nenhuma pilha virou item solto`)
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  }, 300_000)
})
