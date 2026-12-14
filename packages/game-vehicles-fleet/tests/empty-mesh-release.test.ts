import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { delayedWorkers } from './helpers/delayed-workers'
import { makeFleetKit } from './helpers/kit'

/** The nine blasts of the room's sequence, one after another on the same car. */
const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']

const isEmptyMesh = (o: THREE.Object3D): boolean => {
  const m = o as THREE.Mesh
  return !!m.isMesh && (m.geometry?.attributes.position?.count ?? 1) === 0
}

/** A coordinator with one worker that answers each job on this thread, as the worker would (the door-skin job of the car is cut ahead of time by it). */
const syncWorkers = (): WorkerCoordinator =>
  ({ run: <I, O>(kind: TaskKind<I, O>, input: I) => Promise.resolve(kind.run(input)), stats: () => ({ workers: 1, kinds: [] }) }) as unknown as WorkerCoordinator

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** What `scene()` took out of its trees that has no triangle left: through `removeFromParent` (what `discardObject3D` calls), or with a bare `remove`. */
async function removalsOf(scene: () => Promise<void>): Promise<{ released: number; bare: string[] }> {
  const out = { released: 0, bare: [] as string[] }
  let inRelease = false
  const remove = THREE.Object3D.prototype.remove
  const removeFromParent = THREE.Object3D.prototype.removeFromParent
  THREE.Object3D.prototype.remove = function (this: THREE.Object3D, ...objects: THREE.Object3D[]) {
    for (const o of objects) {
      if (!isEmptyMesh(o)) continue
      if (inRelease) out.released++
      else out.bare.push(o.name)
    }
    return remove.apply(this, objects)
  }
  THREE.Object3D.prototype.removeFromParent = function (this: THREE.Object3D) {
    inRelease = true
    try {
      return removeFromParent.call(this)
    } finally {
      inRelease = false
    }
  }
  try {
    await scene()
  } finally {
    THREE.Object3D.prototype.remove = remove
    THREE.Object3D.prototype.removeFromParent = removeFromParent
  }
  return out
}

describe('a mesh a cut leaves with no triangle leaves the car through the release of game-shapes-three (CLAUDE.md §8)', () => {
  it.each([
    ['blasts cut in the frame', undefined],
    ['blasts cut by the job of a worker', 1],
  ] as const)('%s: none is taken off with a bare remove', async (_, delay) => {
    let frame = 0
    const out = await removalsOf(async () => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, 'midsize_sedan')
      const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, ...(delay ? { workers: delayedWorkers(delay, () => frame) } : {}) })
      for (const part of HITS) {
        d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
        for (let f = 0; f < 60; f++) {
          frame++
          d.update!(1 / 60)
        }
      }
      d.dispose?.()
    })
    expect(out.bare).toEqual([])
    // the check is not empty: the blasts did leave meshes with no triangle
    expect(out.released).toBeGreaterThan(0)
  }, 120000)

  it('a leaf opened with the skin the workers cut ahead of time, and with the skin cut in the frame: none is taken off with a bare remove', async () => {
    const out = await removalsOf(async () => {
      for (const workers of [syncWorkers(), undefined]) {
        for (const key of ['compact_hatch', 'entry_hatch', 'midsize_sedan']) {
          const kit = makeFleetKit('en')
          const item = buildVehicleItem(kit, key)
          const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, workers })
          await settle()
          const leaf = item.root.getObjectByName('lid')
          if (leaf) leaf.rotation.y = 0.6
          for (let f = 0; f < 60; f++) d.update!(1 / 60)
          d.dispose?.()
        }
      }
    })
    expect(out.bare).toEqual([])
    expect(out.released).toBeGreaterThan(0)
  }, 120000)
})
