/**
 * Varredura do estofado (docs/checklist-ajustes.md §5: "sofá (poltrona) com muitos tiros: o tecido não mostra nenhum estrago na superfície" e "colchões da cama
 * com tiros: nenhum estrago"). Um tiro no pano rasga o pano: borda desfiada e o que está atrás aparecendo, seja o pano uma capa (camada da espuma) ou uma peça
 * de pano desenhada por si (a capa do braço, o tampo da almofada, o lençol do colchão). No código antigo só a capa rasgava; a peça de pano levava um ponto
 * escuro do tamanho do calibre (11 mm, uns 5 px a 2,5 m), e a peça de pano é quase toda a superfície do estofado.
 * A classe: toda parte de material que rasga (`fracture: 'tear'`) de toda peça da casa que a bala alcança por fora.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS, TEAR_CALIBERS } from '@adatechnology/game-destruction'
import type { Vec3 } from '@adatechnology/game-destruction'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

const TEARS = new Set(MATERIALS.filter((material) => material.fracture === 'tear').map((material) => material.id))
const CALIBER_MM = 9
const ENERGY = 500
/** How far from where a round lands a drawn face of the part may be and still carry its mark: the renderer's decal snap (`DECAL_SNAP`, visual.ts). */
const DRAWN_NEAR = 0.03
/** Directions a round comes from, outside in: down onto a seat or a mattress, and level onto every side. */
const FROM: readonly Vec3[] = [[0, -1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]]
const partOf = (mesh: THREE.Object3D): string | undefined => (mesh.userData.destructionPart ?? mesh.parent?.userData.destructionPart) as string | undefined
const tearsOn = (meshes: readonly THREE.Mesh[]): THREE.Object3D[] => meshes.flatMap((mesh) => mesh.children.filter((child) => child.userData.tear !== undefined))
const radiusOf = (tear: THREE.Object3D): number => Math.max(...(tear.userData.tear as { radii: Float32Array }).radii) * tear.getWorldScale(new THREE.Vector3()).x

describe('o estofado rasga onde a bala entra', () => {
  it('toda parte de pano ou espuma que a bala alcança por fora mostra um rasgo com borda desfiada, do tamanho da bala ou maior', async () => {
    const area = await householdArea()
    const wrong: string[] = []
    let shot = 0
    for (const item of area.items('en')) {
      const room = makeRoom({ scenery: { table: null, shelf: null } })
      room.loadModule(area)
      const piece = room.spawn(item.id, [0, 0, -8], 0)
      runFor(room, 0.2)
      piece.root.updateMatrixWorld(true)
      const byPart = new Map<string, THREE.Mesh[]>()
      piece.root.traverse((node) => {
        const mesh = node as THREE.Mesh
        const part = partOf(mesh)
        if (!mesh.isMesh || mesh.userData.destructionDebris || !part || !TEARS.has(String(mesh.userData.destructionMaterial))) return
        byPart.set(part, [...(byPart.get(part) ?? []), mesh])
      })
      const seen = new Set<string>()
      // what is judged is a hole the world opened in a part that tears (a round that only dents it leaves no hole to tear around)
      const holed = new Set<string>()
      room.world.on('hole', (event) => holed.add((event as { part: string }).part))
      for (const [part, meshes] of byPart) {
        const center = new THREE.Box3().setFromObject(meshes[0]!).getCenter(new THREE.Vector3())
        // the first side a round meets this part from outside the piece (the world's own ray) where the part is drawn there: a mark goes on a drawn face within the
        // renderer's snap (`DECAL_SNAP`, 3 cm) of where the round lands or nowhere (bugs-rua R34, R35), and a sheet hung edge-on to a round from above has none
        const drawnAt = (d: Vec3): boolean => {
          const origin: Vec3 = [center.x - d[0] * 3, center.y - d[1] * 3, center.z - d[2] * 3]
          const landing = room.world.raycast(origin, d, 6)
          if (landing?.part !== part) return false
          const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...d))
          ray.layers.enableAll()
          const met = ray.intersectObjects(meshes, false)[0]
          return !!met && met.point.distanceTo(new THREE.Vector3(...landing.point)) <= DRAWN_NEAR
        }
        const from = FROM.find(drawnAt)
        if (!from) continue
        holed.clear()
        const [landed] = room.world.shoot([center.x - from[0] * 3, center.y - from[1] * 3, center.z - from[2] * 3], from, ENERGY, CALIBER_MM)
        runFor(room, 0.1)
        // what is judged is the part the round landed on, if it tears, once per part
        const hit = landed?.part
        const marked = hit ? byPart.get(hit) : undefined
        if (!hit || !marked || !holed.has(hit) || seen.has(hit)) continue
        seen.add(hit)
        shot++
        const tears = tearsOn(marked)
        const widest = tears.length > 0 ? Math.max(...tears.map(radiusOf)) : 0
        if (widest < (CALIBER_MM / 1000) * TEAR_CALIBERS * 0.9) wrong.push(`${item.id}/${hit} (${marked[0]!.userData.destructionMaterial}): ${tears.length} rasgos, o maior ${(widest * 1000).toFixed(1)} mm`)
      }
    }
    expect(shot, 'partes de pano e espuma baleadas').toBeGreaterThanOrEqual(20)
    expect(wrong, `${wrong.length} de ${shot} partes sem rasgo:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
