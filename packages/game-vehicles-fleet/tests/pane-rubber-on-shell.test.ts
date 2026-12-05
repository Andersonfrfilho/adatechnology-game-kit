import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** How far off the shell the middle of the rubber may run, metres (half the few millimetres the pane stands out of the shell). */
const OFF_SHELL = 0.003
/** The shell is looked for from this far out along the pane's normal, metres. */
const PROBE = 0.05
/** The runs across the pane (its foot and its top) are read; this near the pane's sides, over the pillars the shell rounds off, they are not. */
const SIDE = 0.05
/** The shell is also looked for this far round each point, metres. */
const AROUND = 0.004
/** At least this share of the rubber's middle finds the shell under it. */
const READ_SHARE = 0.8
/** The rubber round a pane is the tube that runs within this of the pane, metres. */
const RUBBER_NEAR = 0.02

/** The middle line of a tube (world): the mean of each ring of its vertices (`TubeGeometry` lays them ring by ring, `radialSegments + 1` a ring). */
function middleOf(tube: THREE.Mesh): THREE.Vector3[] {
  const position = tube.geometry.attributes.position!
  const ring = ((tube.geometry as THREE.TubeGeometry).parameters.radialSegments ?? 8) + 1
  const middle: THREE.Vector3[] = []
  const v = new THREE.Vector3()
  for (let start = 0; start + ring <= position.count; start += ring) {
    const sum = new THREE.Vector3()
    for (let i = start; i < start + ring - 1; i++) sum.add(v.fromBufferAttribute(position, i))
    middle.push(sum.divideScalar(ring - 1).applyMatrix4(tube.matrixWorld))
  }
  return middle
}

/** The pane's normal (world) at its vertex nearest to `p`. */
function normalNear(pane: THREE.Mesh, p: THREE.Vector3): THREE.Vector3 {
  const geometry = pane.geometry
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  const position = geometry.attributes.position!
  const v = new THREE.Vector3()
  let best = 0
  let nearest = Infinity
  for (let i = 0; i < position.count; i++) {
    const d = v.fromBufferAttribute(position, i).applyMatrix4(pane.matrixWorld).distanceToSquared(p)
    if (d < nearest) [nearest, best] = [d, i]
  }
  return new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal!, best).transformDirection(pane.matrixWorld)
}

// the rubber round a windshield or rear window drawn on the greenhouse shell (`glassQuad` with `onShell`) runs round the pane's edge centred
// on the shell under it: centred on the pane's edge, a few millimetres off the shell, the round rubber overhung the paint at the pane's foot and
// left a slot under its lip, where a round from the front met its underside and its mark hung off the rubber (compact_hatch, 2026-12-04)
describe('the rubber across a pane drawn on the shell (its foot and its top) runs centred on the shell', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const item = buildVehicleItem(makeFleetKit('en'), id)
    item.root.updateMatrixWorld(true)
    const panes = (item.vehicle.glass as THREE.Mesh[]).filter((pane) => (pane.userData.glass as { seated?: boolean } | undefined)?.seated)
    if (!panes.length) return
    const meshes: THREE.Mesh[] = []
    item.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh)
    })
    const tubes = meshes.filter((m) => m.geometry.type === 'TubeGeometry')
    const shell = meshes.filter((m) => !tubes.includes(m) && !m.userData.glass)
    const ray = new THREE.Raycaster()
    for (const pane of panes) {
      const key = (pane.userData.glass as { key?: string }).key
      const near = new THREE.Box3().setFromObject(pane).expandByScalar(RUBBER_NEAR)
      const rubber = tubes.filter((t) => middleOf(t).every((q) => near.containsPoint(q)))
      expect(rubber.length, `${id}: the rubber of ${key}`).toBe(1)
      const paneBox = new THREE.Box3().setFromObject(pane)
      const middle = middleOf(rubber[0]!).filter((p) => p.x > paneBox.min.x + SIDE && p.x < paneBox.max.x - SIDE)
      let read = 0
      for (const p of middle) {
        const n = normalNear(pane, p)
        // the skin under the pane is cut away up to its foot: the rays are cast round the point too, and the nearest answer is the shell there
        const across = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
        const along = new THREE.Vector3().crossVectors(n, across)
        let off = Infinity
        for (const side of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const from = p.clone().addScaledVector(across, side[0] * AROUND).addScaledVector(along, side[1] * AROUND).addScaledVector(n, PROBE)
          ray.set(from, n.clone().negate())
          ray.far = PROBE * 2
          // every surface the ray meets: a wiper parked over the shell is met first
          for (const hit of ray.intersectObjects(shell, false)) off = Math.min(off, Math.abs(hit.distance - PROBE))
        }
        if (!Number.isFinite(off)) continue
        read++
        expect(off, `${id}: the rubber of ${key} at ${p.toArray().map((x) => x.toFixed(3))} runs off the shell`).toBeLessThanOrEqual(OFF_SHELL)
      }
      expect(read, `${id}: the shell under the rubber of ${key}`).toBeGreaterThan(middle.length * READ_SHARE)
    }
  })
})
