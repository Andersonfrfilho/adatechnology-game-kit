/**
 * Varredura do amassado de tiro em chapa (docs/checklist-ajustes.md §5, máquina de lavar com tiro): um tiro de 9 mm amassa a chapa em volta do furo, nunca a
 * chapa inteira. Medido em toda peça da casa que o tiro amassa (evento `dent`): todo vértice que o tiro move fica perto do furo.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '@adatechnology/game-destruction'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

const CALIBER_MM = 9
const ENERGY = 500
/** A vertex moved less than this (m) did not move. */
const MOVED = 0.0005
/** The farthest a 9 mm round dents a sheet from its hole (m): the dish round a bullet hole in a car door or a cabinet stays within a hand span of it. */
const LOCAL = 0.22
const RESHAPING = ['bend', 'crack', 'chip', 'spall', 'fracture', 'detach', 'yield', 'melt', 'collapse', 'destroyed'] as const
const FROM: readonly Vec3[] = [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, -1, 0]]

/** The drawn vertices of every mesh of the piece, in each mesh's own space: a dent changes them, the piece moving or a door swinging does not (nor the water in it, whose surface ripples). */
function localVertices(root: THREE.Object3D): Map<THREE.Mesh, Float32Array> {
  const out = new Map<THREE.Mesh, Float32Array>()
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const pos = mesh.isMesh && !mesh.userData.destructionDebris && !mesh.name.startsWith('fluid') ? mesh.geometry?.getAttribute('position') : undefined
    if (pos) out.set(mesh, Float32Array.from(pos.array as ArrayLike<number>))
  })
  return out
}

describe('um tiro amassa a chapa só em volta do furo', () => {
  it('nenhum vértice longe do furo se move', async () => {
    const area = await householdArea()
    const wrong: string[] = []
    const lines: string[] = []
    let shot = 0
    for (const item of area.items('en')) {
      const room = makeRoom({ scenery: { table: null, shelf: null } })
      room.loadModule(area)
      const piece = room.spawn(item.id, [0, 0, -8], 0)
      runFor(room, 0.2)
      const box = new THREE.Box3().setFromObject(piece.root)
      const center = box.getCenter(new THREE.Vector3())
      for (const from of FROM) {
        const origin: Vec3 = [center.x - from[0] * 3, center.y - from[1] * 3, center.z - from[2] * 3]
        const aim = room.world.raycast(origin, from, 6)
        if (!aim) continue
        const before = localVertices(piece.root)
        // where the round dented: in, and out the far side when it goes through
        const dents: THREE.Vector3[] = []
        let reshaped = false
        room.world.on('dent', (event) => { dents.push(new THREE.Vector3(...((event as { worldPoint: Vec3 }).worldPoint))) })
        // what else reshapes a mesh is judged by its own tests: a part bent, cracked, chipped, broken or torn off
        for (const type of RESHAPING) room.world.on(type, () => { reshaped = true })
        const [landed] = room.world.shoot(origin, from, ENERGY, CALIBER_MM)
        runFor(room, 0.1)
        if (!landed || dents.length === 0 || reshaped) continue
        shot++
        const after = localVertices(piece.root)
        piece.root.updateMatrixWorld(true)
        const v = new THREE.Vector3()
        const w = new THREE.Vector3()
        let moved = 0
        let farthest = 0
        for (const [mesh, was] of before) {
          const now = after.get(mesh)
          if (!now || now.length !== was.length) continue
          for (let i = 0; i < was.length; i += 3) {
            v.set(was[i]!, was[i + 1]!, was[i + 2]!).applyMatrix4(mesh.matrixWorld)
            w.set(now[i]!, now[i + 1]!, now[i + 2]!).applyMatrix4(mesh.matrixWorld)
            if (v.distanceTo(w) < MOVED) continue
            moved++
            farthest = Math.max(farthest, Math.min(...dents.map((dent) => dent.distanceTo(v))))
          }
        }
        lines.push(`${item.id}/${landed.part} de ${from.join(',')}: ${moved} vértices movidos, o mais longe a ${(farthest * 1000).toFixed(0)} mm do amassado`)
        if (farthest > LOCAL) wrong.push(lines[lines.length - 1]!)
      }
    }
    console.log(lines.join('\n'))
    expect(shot, 'tiros que amassaram chapa').toBeGreaterThanOrEqual(3)
    expect(wrong, `${wrong.length} de ${shot} tiros amassam longe do furo:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
