/**
 * Varredura do grupo K (docs/checklist-ajustes.md §0; regra §12): todo item do catálogo que a mão pega. Carregado e posto no chão, não guarda a velocidade da mão
 * (horizontal abaixo de `LEFT_DOWN_SPEED`); arremessado, sai com a velocidade do arremesso, não com a da mão.
 */
import { createGoodsItems, goodsText } from '@adatechnology/game-items-goods'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createItemsTestModule, ITEM_PREFIX } from '../../src'
import { roomPhysics } from '../support/room-physics'

const STEP = 1 / 60
const CARRY_FRAMES = 40
const HAND_SPEED = 3
const SETTLE_FRAMES = 30
/** Where a person's eyes are (m): what the hand holds is in front of them, not at the floor. */
const EYE_HEIGHT = 1.5
const LEFT_DOWN_SPEED = 0.8
const THROW_SPEED = 8
/**
 * The most spin (rad/s) a hand can give what it lets go of: about two turns a second, a fast wrist flick. What the piece turns by in the hand is the hand's alone; the
 * hold drive's correction against what it rests on (a broomstick held tip down wound up 25-47 rad/s) is not, and no hand gives it. The catalogue's highest is 4.8.
 */
const MAX_HAND_SPIN = 12
const BREAKS = new Set(['detach', 'fracture', 'break', 'fluid.splash'])

const catalog = createGoodsItems()
const stubRenderer = (): THREE.WebGLRenderer => ({ domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined }) as unknown as THREE.WebGLRenderer

const run = (room: TestRoom, frames: number): void => {
  for (let i = 0; i < frames; i++) room.update(STEP)
}

/** Where the piece's centre of mass is (`Piece.localCenter` is relative; a piece the engine no longer has as one broke on the throw, which the test leaves out) to the root's origin: a long thing's root is nowhere near it, and turns about the centre, not the root). */
const centreOf = (room: TestRoom, objectId: string, root: THREE.Object3D): THREE.Vector3 => root.localToWorld(new THREE.Vector3(...(room.renderer.piece(objectId)?.localCenter ?? [0, 0, 0])))

const horizontalSpeed = (room: TestRoom, objectId: string, root: THREE.Object3D, frames: number): number => {
  root.updateMatrixWorld(true)
  const from = centreOf(room, objectId, root)
  run(room, frames)
  root.updateMatrixWorld(true)
  const to = centreOf(room, objectId, root)
  return Math.hypot(to.x - from.x, to.z - from.z) / (frames * STEP)
}

type Carried = { readonly held: boolean; readonly root: THREE.Object3D }

/** Looks at the piece from the front and takes it; then walks the eye sideways at `HAND_SPEED` for `CARRY_FRAMES`. */
const takeAndCarry = (room: TestRoom, objectId: string, root: THREE.Object3D, eye: THREE.Vector3): Carried => {
  const at = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3())
  room.look([at.x, EYE_HEIGHT, at.z + 1], [at.x, at.y, at.z])
  run(room, 3)
  const held = room.grab()
  if (!held) return { held, root }
  eye.copy(at)
  for (let frame = 1; frame <= CARRY_FRAMES; frame++) {
    const x = at.x + HAND_SPEED * STEP * frame
    room.look([x, EYE_HEIGHT, at.z + 1], [x, at.y, at.z])
    room.update(STEP)
  }
  // the hand stops, as a person's does to put a thing down, and the eyes level off: a throw goes forward, not into the floor
  const x = at.x + HAND_SPEED * STEP * CARRY_FRAMES
  room.look([x, EYE_HEIGHT, at.z + 1], [x, EYE_HEIGHT, at.z])
  run(room, SETTLE_FRAMES)
  void objectId
  return { held, root }
}

describe('grupo K: o item que a mão larga não guarda a velocidade da mão', () => {
  it('todo item do catálogo que a mão pega: posto no chão fica parado, arremessado sai com a velocidade do arremesso', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false })
    room.loadModule(createItemsTestModule({ catalog, locale: 'en', translate: (key, locale) => goodsText(key, locale) }))
    room.setTool('hand')
    const items = catalog.list()
    const wrong: string[] = []
    let carried = 0
    items.forEach((item) => {
      const spawnLogged = room.log.entries().length
      const piece = room.spawn(`${ITEM_PREFIX}${item.id}`, [0, 0, -3], 0)
      run(room, 20)
      const first = takeAndCarry(room, piece.objectId, piece.root, new THREE.Vector3())
      if (!first.held) {
        room.clear()
        return
      }
      carried++
      room.grab()
      const putDown = horizontalSpeed(room, piece.objectId, piece.root, 4)
      if (putDown > LEFT_DOWN_SPEED) wrong.push(`${item.id}: posto no chão sai a ${putDown.toFixed(1)} m/s`)
      run(room, 60)
      const second = takeAndCarry(room, piece.objectId, piece.root, new THREE.Vector3())
      if (!second.held) {
        room.clear()
        return
      }
      room.throwHeld(THROW_SPEED)
      const spin = Math.hypot(...(room.renderer.piece(piece.objectId)?.angularVelocity ?? [0, 0, 0]))
      if (spin > MAX_HAND_SPIN) wrong.push(`${item.id}: arremessado sai girando a ${spin.toFixed(1)} rad/s`)
      const thrown = horizontalSpeed(room, piece.objectId, piece.root, 4)
      // what broke when it landed from the hand (a bottle of wine, a paper bag) is no longer the piece the throw was measured on
      const brokeOnThrow = room.log.entries().slice(spawnLogged).some((entry) => BREAKS.has(entry.type))
      if (!brokeOnThrow && Math.abs(thrown - THROW_SPEED) > THROW_SPEED * 0.5) wrong.push(`${item.id}: arremessado a ${THROW_SPEED} m/s sai a ${thrown.toFixed(1)} m/s`)
      room.clear()
    })
    expect(carried, 'itens que a mão pegou').toBeGreaterThan(50)
    expect(wrong, `${wrong.length} de ${carried} itens:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
