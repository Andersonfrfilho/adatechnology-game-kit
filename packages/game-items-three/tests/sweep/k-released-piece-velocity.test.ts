/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regra §12): toda peça que a mão larga, de todo item do catálogo (tamanho e peso reais). Depois de carregada, a peça
 * posta no chão (o kit diz velocidade zero) não guarda a velocidade da mão, e a arremessada (o kit dá a velocidade do arremesso) sai com ela.
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { KIT_WORLD } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { PieceSystem } from '../../../game-destruction-three/src/pieces'

const engine = await createJoltEngine()

const STEP = 1 / 60
const CARRY_FRAMES = 40
const HAND_STEP = 0.05
const HAND_HEIGHT = 1.2
const LEFT_DOWN_SPEED = 0.5
const THROW_SPEED = 5

const speedOf = (velocity: readonly number[]): number => Math.hypot(velocity[0]!, velocity[1]!, velocity[2]!)

/** A piece of the item's size and weight, settled on the ground, then carried by a hand that moves `HAND_STEP` a frame. */
function carried(item: (typeof GOODS_ITEMS)[number], world: PhysicsWorld): { readonly system: PieceSystem; readonly held: ReturnType<PieceSystem['get']> } {
  const system = new PieceSystem(THREE, { physics: world, groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene() })
  const root = new THREE.Object3D()
  const half: [number, number, number] = [item.size[0] / 2, item.size[1] / 2, item.size[2] / 2]
  root.position.set(0, half[1], 0)
  system.create('item', root, half, new THREE.Vector3(), item.weight)
  for (let i = 0; i < 200; i++) system.update(STEP)
  const held = system.get('item')
  if (!held) throw new Error(`${item.id}: no piece`)
  held.held = true
  held.sleeping = false
  for (let i = 1; i <= CARRY_FRAMES; i++) {
    root.position.set(HAND_STEP * i, HAND_HEIGHT, 0)
    root.updateMatrixWorld(true)
    system.update(STEP)
  }
  return { system, held }
}

describe('grupo K: a peça que a mão larga não guarda a velocidade da mão', () => {
  it('todo item do catálogo, posto no chão ou arremessado', () => {
    const wrong: string[] = []
    for (const item of GOODS_ITEMS) {
      const world = engine.createWorld({ ...KIT_WORLD })
      const put = carried(item, world)
      put.held!.held = false
      put.held!.velocity = [0, 0, 0]
      put.system.update(STEP)
      const keeps = speedOf(put.held!.velocity)
      if (keeps > LEFT_DOWN_SPEED) wrong.push(`${item.id}: posto no chão guarda ${keeps.toFixed(1)} m/s da mão`)
      world.dispose()
      const another = engine.createWorld({ ...KIT_WORLD })
      const thrown = carried(item, another)
      thrown.held!.held = false
      thrown.held!.velocity = [0, 0, -THROW_SPEED]
      thrown.system.update(STEP)
      const out = thrown.held!.velocity
      if (Math.abs(out[2]! + THROW_SPEED) > THROW_SPEED * 0.1 || Math.abs(out[0]!) > THROW_SPEED * 0.1) wrong.push(`${item.id}: arremessado a ${THROW_SPEED} m/s sai a ${out.map((v) => v.toFixed(1)).join(', ')}`)
      another.dispose()
    }
    expect(wrong, `${wrong.length} de ${GOODS_ITEMS.length} itens:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
