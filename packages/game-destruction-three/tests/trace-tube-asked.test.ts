import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { tubeGeometry } from '@adatechnology/game-shapes-three'
import type { TubeData } from '@adatechnology/game-shapes-three'
import { burstGaps, POLES } from '../../game-shapes/tests/fixtures/tube-gaps'
import { raysOf } from '../../game-shapes/tests/fixtures/tube-rays'
import { buildTube } from '../src/tube-hole'
import { Visuals } from '../src/visual'
import type { MeshVis } from '../src/internal'

/** The pole as a scene places it: in a group turned and moved, its material the street's. */
const placed = (geometry: THREE.BufferGeometry): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())
  const group = new THREE.Group()
  group.position.set(3.1, 0.6, -2.4)
  group.rotation.set(0.05, 0.7, -0.03)
  group.add(mesh)
  group.updateMatrixWorld(true)
  return mesh
}

/** What `Visuals` keeps of the tubes asked and not drawn yet: those the running batch holds, and those in the workers. */
interface Waiting {
  readonly tubeBuilds: Map<MeshVis, () => void>
  readonly tubeJobs: Map<MeshVis, { tube: TubeData; abort: AbortController; waited: number; queued: number; arrays: null; failed: boolean; due: boolean }>
}

describe('Visuals.traceMeshes on a tube asked and not drawn yet: the faces of the tube drawn, bit for bit (CLAUDE.md §14)', () => {
  for (const seeds of [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]) {
    it(`meets every ray of the battery where the drawn tube meets it, held by the batch or in a worker, and draws nothing (seeds ${seeds.join(', ')})`, () => {
      for (const seed of seeds) {
        const tube = POLES[seed % POLES.length]!
        const gaps = burstGaps(seed, tube, [1, 4, 12, 30, 60][seed % 5]!)
        const asked = new Visuals(THREE, false, 1000)
        const drawn = new Visuals(THREE, false, 1000)
        // one pole still drawn plain with the tube asked of it waiting; the other drawn as that tube
        const waiting = asked.makeMeshVis(placed(tubeGeometry(THREE, tube)), 'pole')
        const plain = waiting.mesh.geometry
        const built = drawn.makeMeshVis(placed(tubeGeometry(THREE, tube, gaps)), 'pole')
        waiting.pendingTube = { ...tube, gaps }
        const held = seed % 2 === 0
        const lists = asked as unknown as Waiting
        if (held) lists.tubeBuilds.set(waiting, () => buildTube(THREE, waiting))
        else lists.tubeJobs.set(waiting, { tube: waiting.pendingTube, abort: new AbortController(), waited: 0, queued: -1, arrays: null, failed: false, due: false })
        let met = 0
        raysOf(built.mesh, tube, gaps, seed, 200).forEach((ray, i) => {
          const o = ray.ray.origin, d = ray.ray.direction
          const query = { origin: [o.x, o.y, o.z] as const, direction: [d.x, d.y, d.z] as const, near: ray.near, far: ray.far }
          const a = asked.traceMeshes([waiting], { ...query, origin: [...query.origin], direction: [...query.direction] }, held)
          const b = drawn.traceMeshes([built], { ...query, origin: [...query.origin], direction: [...query.direction] }, held)
          if (b) met++
          const same = a === b || (!!a && !!b && Object.is(a.distance, b.distance) && a.normal.every((v, k) => Object.is(v, b.normal[k])))
          expect(same, `seed ${seed}, ray ${i}: ${JSON.stringify(a)} against ${JSON.stringify(b)}`).toBe(true)
        })
        expect(met).toBeGreaterThan(100)
        expect(waiting.mesh.geometry, 'nothing drawn for the rays').toBe(plain)
      }
    }, 300_000)
  }
})
