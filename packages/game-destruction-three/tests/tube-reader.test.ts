import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { tubeGeometry } from '@adatechnology/game-shapes-three'
import type { TubeNearReader } from '@adatechnology/game-shapes'
import { burstAsks, POLES } from '../../game-shapes/tests/fixtures/tube-gaps'
import { Visuals } from '../src/visual'
import type { MeshVis } from '../src/internal'

/** What `Visuals` keeps of the tubes asked and not drawn yet in the workers. */
interface Waiting {
  readonly tubeJobs: Map<MeshVis, { tube: unknown; abort: AbortController; waited: number; queued: number; arrays: null; failed: boolean; due: boolean }>
}

/** A ray through the pole at the last crater asked of it, from outside. */
const rayAt = (mesh: THREE.Mesh, angle: number, y: number): { origin: [number, number, number]; direction: [number, number, number]; near: number; far: number } => {
  const from = new THREE.Vector3(Math.sin(angle) * 2, y, Math.cos(angle) * 2).applyMatrix4(mesh.matrixWorld)
  const to = new THREE.Vector3(0, y, 0).applyMatrix4(mesh.matrixWorld)
  const d = to.clone().sub(from).normalize()
  return { origin: [from.x, from.y, from.z], direction: [d.x, d.y, d.z], near: 0, far: 10 }
}

describe('the reader of a tube asked (Visuals.tubeReaderOf): one a mesh, let go with the tube (CLAUDE.md §8)', () => {
  it('reads every tube asked of a mesh by one reader at a time, each taking over from the one before, and lets it go when the mesh is restored', () => {
    const tube = POLES[1]!
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = new THREE.Mesh(tubeGeometry(THREE, tube), new THREE.MeshStandardMaterial())
    mesh.position.set(1, 0.6, -2)
    mesh.updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const jobs = (visuals as unknown as Waiting).tubeJobs
    const readers: TubeNearReader[] = []
    for (const gaps of burstAsks(11, tube, 30)) {
      mv.pendingTube = { ...tube, gaps }
      jobs.set(mv, { tube: mv.pendingTube, abort: new AbortController(), waited: 0, queued: -1, arrays: null, failed: false, due: false })
      const c = gaps.craters![gaps.craters!.length - 1]!
      visuals.traceMeshes([mv], rayAt(mesh, c.angle, c.y), false)
      const reader = mv.tubeReader!
      expect(reader.tube).toBe(mv.pendingTube)
      // a second read of the same tube reads what the first read: nothing followed again
      const flooded = reader.flooded
      visuals.traceMeshes([mv], rayAt(mesh, c.angle, c.y), false)
      expect(mv.tubeReader).toBe(reader)
      expect(reader.flooded).toBe(flooded)
      readers.push(reader)
    }
    // each reader before the last gave what it kept to the next: only the mesh's own reader keeps anything
    expect(readers.slice(0, -1).every((r) => r.flooded === 0)).toBe(true)
    expect(readers[readers.length - 1]).toBe(mv.tubeReader)
    visuals.restoreMesh(mv)
    expect(mv.tubeReader).toBeUndefined()
    expect(mv.pendingTube).toBeUndefined()
  })

  it('lets the reader go when the tube asked is given up (the mesh discarded)', () => {
    const tube = POLES[0]!
    const visuals = new Visuals(THREE, false, 1000)
    const mesh = new THREE.Mesh(tubeGeometry(THREE, tube), new THREE.MeshStandardMaterial())
    mesh.updateMatrixWorld(true)
    const mv = visuals.makeMeshVis(mesh, 'pole')
    const gaps = burstAsks(4, tube, 5)[4]!
    mv.pendingTube = { ...tube, gaps }
    ;(visuals as unknown as Waiting).tubeJobs.set(mv, { tube: mv.pendingTube, abort: new AbortController(), waited: 0, queued: -1, arrays: null, failed: false, due: false })
    const c = gaps.craters![0]!
    visuals.traceMeshes([mv], rayAt(mesh, c.angle, c.y), false)
    expect(mv.tubeReader).toBeDefined()
    visuals.forgetTube(mv)
    expect(mv.tubeReader).toBeUndefined()
  })
})

describe('the readers of tubes asked are kept for the poles read last only (CLAUDE.md §8)', () => {
  it('shooting more poles than it keeps readers for lets go of the oldest, and a burst on one pole keeps its reader from ask to ask', () => {
    const tube = POLES[1]!
    const visuals = new Visuals(THREE, false, 1000)
    const jobs = (visuals as unknown as Waiting).tubeJobs
    const poles: MeshVis[] = []
    for (let p = 0; p < 12; p++) {
      const mesh = new THREE.Mesh(tubeGeometry(THREE, tube), new THREE.MeshStandardMaterial())
      mesh.position.set(p * 3, 0.6, -2)
      mesh.updateMatrixWorld(true)
      const mv = visuals.makeMeshVis(mesh, `pole${p}`)
      poles.push(mv)
      let reader: TubeNearReader | undefined
      for (const gaps of burstAsks(20 + p, tube, 6)) {
        mv.pendingTube = { ...tube, gaps }
        jobs.set(mv, { tube: mv.pendingTube, abort: new AbortController(), waited: 0, queued: -1, arrays: null, failed: false, due: false })
        const c = gaps.craters![gaps.craters!.length - 1]!
        visuals.traceMeshes([mv], rayAt(mesh, c.angle, c.y), false)
        // within the burst each reader takes over from the one before (it keeps nothing after)
        if (reader) expect(reader.flooded).toBe(0)
        reader = mv.tubeReader
      }
      // the tube drawn: the reader stays for the next burst on this pole while it is among the last read
      jobs.delete(mv)
      delete mv.pendingTube
    }
    const kept = poles.filter((mv) => mv.tubeReader !== undefined)
    expect(kept.length).toBeLessThanOrEqual(4)
    expect(kept).toEqual(poles.slice(-kept.length))
  })
})
