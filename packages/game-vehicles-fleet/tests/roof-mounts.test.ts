import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every piece that stands on a roof (`userData.roofMount`: the fin of the antenna, the feet of the rails), on every vehicle of the fleet: its base
 * meets the roof under it. The roof is read by rays on what is drawn, so a piece set on the line the roof is drawn from, where the shell rounds
 * that line off, fails here. No vehicle is named: a new model is checked the day it enters the fleet.
 */

/** The base may stand over the roof by this much at most (a seam, not a gap), metres. */
const GAP = 0.003
/** A ray starts this far over a point of the base: under the rail a foot carries, over any depth a base is set into the roof. */
const RAY_FROM = 0.05
/** A ray that meets nothing this far down is over nothing, metres. */
const RAY_FAR = 0.5
/** Points of a piece within this of its lowest point make its base, metres. */
const BASE_BAND = 0.002

const baseOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const pos = mesh.geometry.attributes.position
  let low = Infinity
  for (let i = 0; i < pos.count; i++) low = Math.min(low, pos.getY(i))
  const out: THREE.Vector3[] = []
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) <= low + BASE_BAND) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))
  return out
}

describe('the pieces on the roof of every vehicle of the fleet', () => {
  const kit = makeFleetKit('en')
  let mounts = 0
  it.each(fleetVehicleIds)('%s: every piece on the roof stands on it', (key) => {
    const item = buildVehicleItem(kit, key)
    item.root.updateMatrixWorld(true)
    const pieces: THREE.Mesh[] = []
    const body: THREE.Mesh[] = []
    item.root.traverseVisible((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      ;(mesh.userData.roofMount ? pieces : body).push(mesh)
    })
    mounts += pieces.length
    const ray = new THREE.Raycaster()
    const down = new THREE.Vector3(0, -1, 0)
    const floating: string[] = []
    for (const piece of pieces) {
      let worst = -Infinity
      for (const p of baseOf(piece)) {
        ray.set(p.clone().addScaledVector(down, -RAY_FROM), down)
        ray.far = RAY_FAR
        const hit = ray.intersectObjects(body, false)[0]
        worst = Math.max(worst, hit ? p.y - hit.point.y : Infinity)
      }
      if (worst > GAP) floating.push(`${piece.geometry.type} at x ${piece.position.x.toFixed(2)} z ${piece.position.z.toFixed(2)}: ${(worst * 1000).toFixed(1)} mm over the roof`)
    }
    expect(floating, `${key}: pieces over the roof`).toEqual([])
    kit.dispose(item.vehicle)
  }, 120000)
  it('the fleet has pieces on its roofs (the mark is still given)', () => expect(mounts).toBeGreaterThan(0))
})
