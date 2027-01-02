/**
 * Varredura de mira e pega como na página: todo item do catálogo carregado pelo módulo da área de itens (`createItemsTestModule`, o caminho da página: `roomItemOf` com todos os
 * campos do item, as partes e os colisores tirados das malhas desenhadas), largado no chão à frente e deixado assentar, é mirável (a mira num ponto da superfície desenhada acerta o
 * próprio item) e pegável (`grab` pega, a menos que a sala o recuse por peso ou tamanho, com `grab_refused` no log), e o que foi pego termina na mão: uma das mãos desenhadas fica
 * junto da caixa do item. Montado à mão pelo teste, o item perdia campos que a página tem (a vassoura sem `supportGripDistance`, 2026-12-07): a varredura passava e a página não.
 * Um cabo de vassoura deitado tem 2,4 cm: a mira tem de cair nele, não no centro da caixa (que é chão).
 * O que ainda falha fica em `aim-grab-known.json` com a causa medida, e a lista só diminui. Medir só uma parte: `SWEEP_IDS=broom,broomstick`, ou `SWEEP_FROM=<n> SWEEP_LIMIT=30`.
 * Quanto roda: o push (CI) roda 1 de cada 16 itens mais os da lista conhecida; a rodada diária (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) roda o catálogo inteiro, com as mesmas asserções (tests/helpers/full-sweep.ts).
 */
import { createGoodsItems, GOODS_ITEMS, goodsText } from '@adatechnology/game-items-goods'
import { createItemsTestModule } from '@adatechnology/game-items-three'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { itemsSwept } from '../helpers/full-sweep'
import { frames, settle, setup } from '../support/hand-measure'
import known from './aim-grab-known.json'

const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)
const ONLY = process.env.SWEEP_IDS?.split(',')
const holdable = itemsSwept(GOODS_ITEMS.filter((item) => !ONLY || ONLY.includes(item.id)).filter((item) => (item.size as readonly number[]).every((side) => side > 0)).slice(FROM, FROM + LIMIT), new Set(Object.keys(known.ids)))

/** The eye above and behind the point it aims at (m): a player standing over a thing on the floor, looking down at it. */
const EYE_ABOVE = 1.55
const EYE_BEHIND = 0.6
/** A hand on what it holds: the middle of the drawn palm no farther than this (m) from the box of the thing. */
const IN_HAND = 0.08

/** The points the eye tries on a mesh: its middle, then its corners (the middle of a ring, a roll of tape, is its hole). */
const aimsOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const box = new THREE.Box3().setFromObject(mesh)
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => new THREE.Vector3(index & 1 ? box.max.x : box.min.x, index & 2 ? box.max.y : box.min.y, index & 4 ? box.max.z : box.min.z))
  const middle = box.getCenter(new THREE.Vector3())
  return [middle, ...corners.map((corner) => corner.lerp(middle, 0.25))]
}

/** A point of the drawn surface of `root` the eye sees: the first triangle hit on a line from the eye to one of its meshes, the largest first. */
const seenPoint = (root: THREE.Object3D): { eye: THREE.Vector3; point: THREE.Vector3 } | null => {
  root.updateWorldMatrix(true, true)
  const meshes: THREE.Mesh[] = []
  root.traverse((node) => void ((node as THREE.Mesh).isMesh && node.visible && meshes.push(node as THREE.Mesh)))
  const volume = (mesh: THREE.Mesh): number => {
    const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3())
    return size.x * size.y * size.z
  }
  for (const mesh of meshes.sort((a, b) => volume(b) - volume(a))) {
    for (const aim of aimsOf(mesh)) {
      const eye = new THREE.Vector3(aim.x, EYE_ABOVE, aim.z + EYE_BEHIND)
      const ray = new THREE.Raycaster(eye, aim.clone().sub(eye).normalize(), 0, 5)
      // what is drawn on any layer is seen (a model may put its parts on a layer of their own)
      ray.layers.enableAll()
      const hit = ray.intersectObject(root, true)[0]
      if (hit) return { eye, point: hit.point }
    }
  }
  return null
}

const problemOf = (id: string): string | null => {
  // as the page: the items area's module makes the room's item from the catalogue's
  const { room, body } = setup([], 'R')
  try {
    room.loadModule(createItemsTestModule({ catalog: createGoodsItems(), translate: goodsText }) as never)
    room.setCameraMode('first')
    frames(room, 10)
    room.look([0, EYE_ABOVE, 0.5], [0, EYE_ABOVE, -5])
    const spawned = room.spawn(`item_${id}`, [0, 0, -0.5], 0)
    frames(room, 90)
    const seen = seenPoint(spawned.root)
    if (!seen) return `${id}: nada desenhado à vista`
    room.look(seen.eye.toArray(), seen.point.toArray())
    const aimed = room.inspect()
    if (aimed?.objectId !== spawned.objectId) return `${id}: a mira num ponto dele acerta ${aimed?.objectId ?? 'nada'}/${aimed?.partId ?? ''} (${room.spawned().map((other) => other.objectId).join(', ')})`
    if (!room.grab()) return room.log.entries({ type: 'grab_refused' }).length > 0 ? null : `${id}: mirado e não pego, sem grab_refused`
    // a thing that is a tool of the arsenal is equipped: the weapons module draws it in the hand (measured there, `tool-upright-third`, `left-handed-third`); the hand
    // reaches it and closes on it first, and the arsenal picks it up then (`pickup_tool`, game-test-room take-catalogue.test.ts)
    const weapon = (GOODS_ITEMS.find((item) => item.id === id) as { readonly weapon?: string } | undefined)?.weapon
    for (let k = 0; weapon && k < 6 * 60 && room.log.entries({ type: 'pickup_tool' }).length === 0; k++) frames(room, 1)
    if (weapon) return room.tool.def.id === weapon ? null : `${id}: pego, mas a ferramenta na mão é ${room.tool.def.id}, não ${weapon}`
    // a thing on wheels (`carry.wheels`: the cart, the wheelbarrow) is taken by its handle and pushed, never lifted (game-test-room take-catalogue.test.ts)
    const onWheels = (GOODS_ITEMS.find((item) => item.id === id) as { readonly carry?: { readonly wheels?: boolean } } | undefined)?.carry?.wheels === true
    if (onWheels) return room.push.state?.objectId === spawned.objectId ? null : `${id}: sobre rodas, mas o clique não começou a empurrá-lo`
    // the hand goes to it and brings it in; then the body drawn in third person shows where it is
    frames(room, 120)
    room.setCameraMode('third')
    room.look([0, 1.7, 0.5], [0, 1.7, -11])
    frames(room, 60)
    const box = new THREE.Box3().setFromObject(spawned.root)
    const hands = (['R', 'L'] as const).map((side) => body.reached?.(side)).filter((pose) => pose !== undefined && pose !== null)
    const nearest = Math.min(...hands.map((pose) => box.distanceToPoint(new THREE.Vector3(...pose.position))))
    return nearest <= IN_HAND ? null : `${id}: pego, mas a mão desenhada mais perto fica a ${Number.isFinite(nearest) ? (nearest * 100).toFixed(1) : '∞'} cm dele`
  } finally {
    room.dispose()
  }
}

describe('varredura: todo item carregado como na página é mirável, pegável e termina na mão', () => {
  const knownIds = new Set(Object.keys(known.ids))
  // um caso por item (a varredura inteira num caso só segurava o worker além dos 60 s do RPC do vitest)
  it.each(holdable.map((def) => def.id))('%s largado no chão é acertado pela mira e pego (ou recusado com o motivo), e fica na mão', async (id) => {
    const problem = problemOf(id)
    await settle()
    if (knownIds.has(id)) expect(problem, `${id} da lista já se mira e pega: tire de aim-grab-known.json`).not.toBeNull()
    else expect(problem).toBeNull()
  }, 600_000)
})
