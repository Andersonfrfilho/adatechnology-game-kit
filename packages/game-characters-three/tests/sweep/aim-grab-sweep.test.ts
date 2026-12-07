/**
 * Varredura de mira e pega como na página: todo item do catálogo montado como a página monta (as partes e os colisores tirados das malhas desenhadas, `specFromObject3D`, não uma
 * caixa do tamanho do item), largado no chão à frente e deixado assentar, é mirável (a mira num ponto da superfície desenhada acerta o próprio item) e pegável (`grab` pega, a menos
 * que a sala o recuse por peso ou tamanho, com `grab_refused` no log). Um cabo de vassoura deitado tem 2,4 cm: a mira tem de cair nele, não no centro da caixa (que é chão).
 * O que ainda falha fica em `aim-grab-known.json` com a causa medida, e a lista só diminui. Medir só uma parte: `SWEEP_IDS=broom,broomstick`, ou `SWEEP_FROM=<n> SWEEP_LIMIT=30`.
 */
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { frames, itemOf, settle, setup } from '../support/hand-measure'
import known from './aim-grab-known.json'

const FROM = Number(process.env.SWEEP_FROM ?? 0)
const LIMIT = Number(process.env.SWEEP_LIMIT ?? Infinity)
const ONLY = process.env.SWEEP_IDS?.split(',')
const holdable = GOODS_ITEMS.filter((item) => !ONLY || ONLY.includes(item.id)).filter((item) => (item.size as readonly number[]).every((side) => side > 0)).slice(FROM, FROM + LIMIT)

/** The eye above and behind the point it aims at (m): a player standing over a thing on the floor, looking down at it. */
const EYE_ABOVE = 1.55
const EYE_BEHIND = 0.6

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
  // as the page: no spec, the room takes the parts from the meshes drawn
  const { spec: _box, ...asThePage } = itemOf(id)
  const { room } = setup([asThePage], 'R')
  try {
    room.setCameraMode('first')
    frames(room, 10)
    room.look([0, EYE_ABOVE, 0.5], [0, EYE_ABOVE, -5])
    const spawned = room.spawn(id, [0, 0, -0.5], 0)
    frames(room, 90)
    const seen = seenPoint(spawned.root)
    if (!seen) return `${id}: nada desenhado à vista`
    room.look(seen.eye.toArray(), seen.point.toArray())
    const aimed = room.inspect()
    if (aimed?.objectId !== spawned.objectId) return `${id}: a mira num ponto dele acerta ${aimed?.objectId ?? 'nada'}/${aimed?.partId ?? ''} (${room.spawned().map((other) => other.objectId).join(', ')})`
    if (room.grab()) return null
    return room.log.entries({ type: 'grab_refused' }).length > 0 ? null : `${id}: mirado e não pego, sem grab_refused`
  } finally {
    room.dispose()
  }
}

describe('varredura: todo item montado como na página é mirável e pegável', () => {
  it('cada item largado no chão é acertado pela mira e pego (ou recusado com o motivo)', async () => {
    const knownIds = new Set(Object.keys(known.ids))
    const fresh: string[] = []
    const fixed: string[] = []
    for (const def of holdable) {
      const problem = problemOf(def.id)
      if (problem && !knownIds.has(def.id)) fresh.push(problem)
      if (!problem && knownIds.has(def.id)) fixed.push(def.id)
      await settle()
    }
    expect(fresh, fresh.join('\n')).toEqual([])
    expect(fixed, `itens da lista que já se miram e pegam: tire de aim-grab-known.json:\n${fixed.join('\n')}`).toEqual([])
  }, 3_600_000)
})
