/**
 * Varredura das camadas planas (docs/checklist-ajustes.md §5: "fogão: tiro na porta do forno deixa a porta toda branca"). O vidro da janela do forno é um plano
 * desenhado 2,5 mm à frente da moldura, na mesma peça (a porta) que a chapa: no código antigo o amassado de um tiro, alargado para alcançar os quatro cantos do
 * plano, empurrava cada malha da peça pela sua própria grade de vértices, e o vidro afundava atrás da moldura clara longe do tiro (11 de 180 pontos da porta
 * trocavam o vidro escuro pela moldura com um tiro só). A classe: toda peça da casa cuja parte tem uma camada plana (vidro, tela, etiqueta, mostrador)
 * desenhada sobre um corpo: depois de um tiro na parte, a camada continua a primeira coisa que se vê a mais de `AWAY` do tiro.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { makeRoom } from '../helpers'
import { householdArea, runFor } from '../support/household-room'

/** Metres from the hit beyond which what is drawn must stay as it was. */
const AWAY = 0.05
const GRID = 9
const partOf = (mesh: THREE.Object3D): string | undefined => (mesh.userData.destructionPart ?? mesh.parent?.userData.destructionPart) as string | undefined
const shown = (node: THREE.Object3D): boolean => {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (!at.visible) return false
  return true
}
/** The world normal of a mesh with no thickness (all its vertices in one plane), else null. */
const flatNormal = (mesh: THREE.Mesh): THREE.Vector3 | null => {
  const box = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)
  const size = box.getSize(new THREE.Vector3())
  const axis = size.x <= size.y && size.x <= size.z ? 0 : size.y <= size.z ? 1 : 2
  if (size.getComponent(axis) > 1e-6 || mesh.geometry.getAttribute('position').count < 3) return null
  return new THREE.Vector3().setComponent(axis, 1).transformDirection(mesh.matrixWorld)
}
const firstMesh = (root: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3): THREE.Intersection | undefined => {
  const ray = new THREE.Raycaster(from, dir)
  ray.layers.enableAll()
  return ray.intersectObject(root, true).find((hit) => (hit.object as THREE.Mesh).isMesh && !hit.object.userData.destructionDebris && shown(hit.object))
}

describe('a flat layer drawn on a part stays drawn where the round did not land', () => {
  it('toda peça da casa com camada plana sobre um corpo na mesma parte: um tiro na parte não esconde a camada longe do tiro', async () => {
    const area = await householdArea()
    const wrong: string[] = []
    let layers = 0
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
        if (mesh.isMesh && !mesh.userData.destructionDebris && part && shown(mesh)) byPart.set(part, [...(byPart.get(part) ?? []), mesh])
      })
      for (const [part, meshes] of byPart) {
        const bodies = meshes.filter((mesh) => !flatNormal(mesh))
        for (const layer of meshes.filter((mesh) => flatNormal(mesh))) {
          if (bodies.length === 0) continue
          const box = new THREE.Box3().setFromObject(layer)
          const center = box.getCenter(new THREE.Vector3())
          const normal = flatNormal(layer)!
          // the side it is seen from: the one where the layer is what a ray meets first
          const out = [normal, normal.clone().negate()].find((n) => firstMesh(piece.root, center.clone().addScaledVector(n, 2), n.clone().negate())?.object === layer)
          if (!out) continue
          const points: THREE.Vector3[] = []
          const size = box.getSize(new THREE.Vector3())
          for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
            // edge to edge, 2 mm in: a layer sinks behind what frames it first at its edges
            const at = (k: number, axis: number): number => (size.getComponent(axis) < 0.004 ? 0.5 : (0.002 + (size.getComponent(axis) - 0.004) * (k / (GRID - 1))) / size.getComponent(axis))
            const p = box.min.clone().add(new THREE.Vector3(size.x * at(i, 0), size.y * at(normal.y > 0.9 || normal.y < -0.9 ? i : j, 1), size.z * at(Math.abs(normal.x) > 0.9 ? i : j, 2)))
            const hit = firstMesh(piece.root, p.clone().addScaledVector(out, 2), out.clone().negate())
            if (hit?.object === layer) points.push(hit.point.clone())
          }
          if (points.length < 4) continue
          // rounds into the part: through the middle of the layer and off it toward each corner
          const owner = room.world.ids().find((objectId) => room.world.state(objectId)?.parts.some((p) => p.id === part))
          if (!owner) continue
          const struck: THREE.Vector3[] = []
          for (const toward of [center, box.max, box.min, new THREE.Vector3(box.max.x, box.min.y, box.max.z), new THREE.Vector3(box.min.x, box.max.y, box.min.z)]) {
            const aim = center.clone().lerp(toward, 0.4)
            const hit = firstMesh(piece.root, aim.clone().addScaledVector(out, 2), out.clone().negate())
            if (!hit || room.world.part(owner, part)?.status === 'broken') continue
            const muzzle = hit.point.clone().addScaledVector(out, 2)
            room.world.shoot([muzzle.x, muzzle.y, muzzle.z], [-out.x, -out.y, -out.z], 500, 9)
            runFor(room, 0.2)
            struck.push(hit.point.clone())
          }
          if (struck.length === 0 || room.world.part(owner, part)?.status === 'broken' || !shown(layer)) continue
          layers++
          const far = points.filter((p) => struck.every((s) => p.distanceTo(s) > AWAY))
          const lost = far.filter((p) => firstMesh(piece.root, p.clone().addScaledVector(out, 2), out.clone().negate())?.object !== layer)
          if (lost.length > 0) wrong.push(`${item.id}/${part}: a camada plana escondida em ${lost.length} de ${far.length} pontos longe do tiro`)
        }
      }
    }
    expect(layers, 'camadas planas baleadas').toBeGreaterThanOrEqual(3)
    expect(wrong, `${wrong.length} de ${layers} camadas:\n${wrong.join('\n')}`).toEqual([])
  }, 900_000)
})
