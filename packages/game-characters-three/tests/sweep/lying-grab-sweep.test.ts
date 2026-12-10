/**
 * A thing held by its bar (a broom, a hoe, a crowbar: `ItemDef.supportGrip`) taken from the floor lying on its side is held as when it was taken standing: the same pose in the
 * working hand. The lift measured the thing in its own frame by turning its root back, and the root of a piece asleep has its matrix frozen: a broom knocked over and taken was held
 * by the axis of the box it lay in, flat beside the body (owner's print G10-1-broom-E-3p, 2026-12-07). The items come as the page has them, through the items area's module.
 * Measure only some: `SWEEP_IDS=broom,hoe`.
 */
import { createGoodsItems, GOODS_ITEMS, goodsText } from '@adatechnology/game-items-goods'
import { createItemsTestModule } from '@adatechnology/game-items-three'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { frames, settle, setup } from '../support/hand-measure'

const ONLY = process.env.SWEEP_IDS?.split(',')
/** Held by a bar and not a tool of the arsenal (those are drawn by the weapons module, not carried as the item). */
const bars = GOODS_ITEMS.filter((item) => (item as { supportGrip?: unknown }).supportGrip !== undefined && !(item as { weapon?: string }).weapon).map((item) => item.id).filter((id) => !ONLY || ONLY.includes(id))

/** How far (m) and how much (radians) the thing taken lying may sit in the hand from where it sat taken standing. */
const SAME_PLACE = 0.03
const SAME_TURN = (10 * Math.PI) / 180
/** Tipped this far (radians) from standing, the thing lies. */
const LYING = Math.PI / 4

/** `bar`: the thing's long axis in its own frame; `round`: its other two sizes are the same, so how it is rolled about that axis is no pose (a plain pole). */
type InHand = { readonly at: THREE.Vector3; readonly turn: THREE.Quaternion; readonly tipped: number; readonly bar: THREE.Vector3; readonly round: boolean }

/** The thing in the working hand after it was taken from the floor (knocked over first when `knocked`): its place and turn in the hand's frame, and how far it lay tipped. */
const takenFrom = (id: string, knocked: boolean): InHand | null => {
  const { room, body } = setup([], 'R')
  try {
    room.loadModule(createItemsTestModule({ catalog: createGoodsItems(), translate: goodsText }) as never)
    room.setCameraMode('first')
    frames(room, 10)
    room.look([0, 1.55, 0.5], [0, 1.55, -5])
    // a stride in front of the feet: the foot of the kick reaches only so far (the ray of `footRay` is a metre long), and a thing further than that was never hit and fell by itself
    const spawned = room.spawn(`item_${id}`, [0, 0, 0.3], 0)
    spawned.root.updateWorldMatrix(true, true)
    const size = new THREE.Box3().setFromObject(spawned.root).getSize(new THREE.Vector3()).toArray()
    const long = size.indexOf(Math.max(...size))
    const [a, b] = size.filter((_, k) => k !== long) as [number, number]
    const bar = new THREE.Vector3().setComponent(long, 1)
    const round = Math.abs(a - b) < 0.1 * Math.max(a, b)
    frames(room, 90)
    if (knocked) {
      room.look([0, 1.55, 0.5], [0, 0.5, 0.3])
      room.kick()
      frames(room, 240)
    }
    const tipped = new THREE.Vector3(0, 1, 0).applyQuaternion(spawned.root.quaternion).angleTo(new THREE.Vector3(0, 1, 0))
    // the eye over the middle of its biggest mesh, a stride behind it
    spawned.root.updateWorldMatrix(true, true)
    const meshes: THREE.Mesh[] = []
    spawned.root.traverse((node) => void ((node as THREE.Mesh).isMesh && meshes.push(node as THREE.Mesh)))
    const volume = (mesh: THREE.Mesh): number => new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).toArray().reduce((a, b) => a * b, 1)
    const biggest = meshes.sort((a, b) => volume(b) - volume(a))[0]
    if (!biggest) return null
    const middle = new THREE.Box3().setFromObject(biggest).getCenter(new THREE.Vector3())
    room.look([middle.x, 1.55, middle.z + 0.6], middle.toArray())
    if (!room.grab()) return null
    frames(room, 240)
    const hand = body.reached?.('R')
    if (!hand) return null
    const handTurn = new THREE.Quaternion(...hand.quaternion)
    const inverse = handTurn.clone().invert()
    spawned.root.updateWorldMatrix(true, false)
    const at = spawned.root.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(...hand.position)).applyQuaternion(inverse)
    return { at, turn: inverse.multiply(spawned.root.getWorldQuaternion(new THREE.Quaternion())), tipped, bar, round }
  } finally {
    room.dispose()
  }
}

describe('varredura: o que se segura pela barra é pego deitado como em pé', () => {
  it('the catalogue has them', () => expect(bars).toEqual(expect.arrayContaining(['broom', 'broomstick', 'hoe', 'crowbar'])))
  it('each one knocked over and taken sits in the hand as taken standing', async () => {
    const wrong: string[] = []
    let lying = 0
    for (const id of bars) {
      const standing = takenFrom(id, false)
      await settle()
      const knocked = takenFrom(id, true)
      await settle()
      if (!standing || !knocked) {
        wrong.push(`${id}: not taken (${standing ? 'standing' : 'knocked over'})`)
        continue
      }
      if (knocked.tipped < LYING) continue
      lying++
      const off = knocked.at.distanceTo(standing.at)
      // a pole is the same in the hand rolled any way about its length: what has to match is where it points
      const angle = standing.round ? standing.bar.clone().applyQuaternion(knocked.turn).angleTo(standing.bar.clone().applyQuaternion(standing.turn)) : knocked.turn.angleTo(standing.turn)
      if (off > SAME_PLACE || angle > SAME_TURN) wrong.push(`${id}: taken lying sits ${(off * 100).toFixed(1)} cm and ${((angle * 180) / Math.PI).toFixed(0)}° from where it sat taken standing`)
    }
    expect(wrong, wrong.join('\n')).toEqual([])
    // the kick laid most of them down: what is compared is a thing that lay
    expect(lying).toBeGreaterThanOrEqual(Math.ceil(bars.length / 2))
  }, 1_800_000)
})
