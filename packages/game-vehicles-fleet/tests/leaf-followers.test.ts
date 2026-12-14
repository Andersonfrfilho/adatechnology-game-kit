import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

const MODELS = ['midsize_sedan', 'compact_hatch', 'midsize_pickup']

/** Meshes the model draws as plates (rigid, the dent carries them), with where each one's centre is in the world. */
function platesOf(root: Object3D): Array<{ mesh: Mesh; at: [number, number, number] }> {
  root.updateMatrixWorld(true)
  const found: Array<{ mesh: Mesh; at: [number, number, number] }> = []
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh || !mesh.userData.plate) return
    mesh.geometry.computeBoundingBox()
    const c = mesh.geometry.boundingBox!.getCenter(mesh.position.clone()).applyMatrix4(mesh.matrixWorld)
    found.push({ mesh, at: [c.x, c.y, c.z] })
  })
  return found
}

describe('what a torn leaf takes with it is what touched it before the blast dented the body', () => {
  it.each(MODELS)('%s: a plate that sat on the lid leaves with it, though the dent pushed the plate first', (model) => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, model)
    const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root })
    const lid = d.describe().parts.find((p) => p.id === 'lid')
    if (!lid) return
    const reach = Math.max(...(lid.shape as { size: readonly number[] }).size) / 2
    const centre = d.partWorldCenter('lid')
    // the plates that stand on the lid: their centre is inside the reach of the lid's own part
    const onLid = platesOf(item.root).filter((p) => Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1], p.at[2] - centre[2]) < reach * 0.9)
    d.hit({ type: 'explosive', point: centre, energy: 400000, radius: 3 })
    for (let f = 0; f < 120; f++) d.update!(1 / 60)
    const pivot = item.root.getObjectByName('lid')
    const torn = !!pivot && pivot.parent !== item.vehicle.vehicle
    expect(torn, `${model}: the blast on the lid tears it off`).toBe(true)
    if (model === 'midsize_sedan') expect(onLid).toHaveLength(1)
    for (const p of onLid) {
      let up: Object3D | null = p.mesh
      while (up && up !== pivot) up = up.parent
      expect(up, `${model}: the plate left on the body`).toBe(pivot)
    }
  }, 120000)

  it('the sedan has a plate on its lid to test with, and the blast dents it first', () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root })
    const centre = d.partWorldCenter('lid')
    const before = platesOf(item.root).filter((p) => Math.hypot(p.at[0] - centre[0], p.at[1] - centre[1], p.at[2] - centre[2]) < 0.6)
    expect(before).toHaveLength(1)
    d.hit({ type: 'explosive', point: centre, energy: 400000, radius: 3 })
    const after = platesOf(item.root).find((p) => p.mesh === before[0]!.mesh)!
    expect(Math.hypot(after.at[0] - before[0]!.at[0], after.at[1] - before[0]!.at[1], after.at[2] - before[0]!.at[2])).toBeGreaterThan(0.1)
  })
})
