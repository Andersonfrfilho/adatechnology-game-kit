import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Mesh, Object3D } from 'three'
import { buildVehicleItem } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/**
 * `kit.impact` dents the body through a pure function over typed arrays (`impact-dent.ts`): the bytes it leaves (every position and normal of every mesh)
 * are the ones the loop that was inline in `impact` left. The digests below were taken from that inline loop (HEAD 7db48a0bf) before it was moved.
 */

function digestOf(root: Object3D, only?: ReadonlySet<Object3D>): string {
  let h = 2166136261
  const mix = (v: number): void => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  root.traverse((o: Object3D) => {
    const m = o as Mesh
    if (!m.isMesh || !m.geometry || (only && !only.has(o))) return
    meshes++
    for (const name of ['position', 'normal']) {
      const a = m.geometry.attributes[name]?.array
      if (!a) continue
      const bits = new Uint32Array(a.buffer, a.byteOffset, a.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i]!)
    }
  })
  return `${meshes}:${h}`
}

type Hit = { at: [number, number, number]; dir: [number, number, number]; force: number }

/** A bullet on the side, a crash on the front and on the rear, a heavy one on the roof: the four ways the main thread dents a body. */
const HITS: Hit[] = [
  { at: [0.2, 0.7, 0.9], dir: [0, 0, -1], force: 0.5 },
  { at: [1.9, 0.6, 0.1], dir: [-1, 0, 0], force: 1.2 },
  { at: [-1.9, 0.7, -0.3], dir: [1, 0, 0.2], force: 1.0 },
  { at: [0.1, 1.3, 0.2], dir: [0, -1, 0], force: 1.4 },
]

const dented = (model: string): string[] => {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, model)
  // the body's skin alone (the meshes that dent), then the whole scene (the decals a hit leaves too)
  const body = new Set<Object3D>(item.vehicle.deform as Object3D[])
  const out = [digestOf(item.root, body)]
  for (const hit of HITS) {
    kit.impact(item.vehicle, new THREE.Vector3(...hit.at), new THREE.Vector3(...hit.dir), hit.force, { noFx: true, noStain: true })
    out.push(digestOf(item.root, body))
  }
  out.push(digestOf(item.root))
  return out
}

describe('the body dented by the main thread', () => {
  it.each([
    ['midsize_sedan', ['68:4187475983', '68:1596053079', '68:1448610284', '68:4228734868', '68:2614885095', '558:1395560420']],
    ['compact_hatch', ['70:3646402026', '70:3298795762', '70:868403310', '70:3712609810', '70:1386171478', '582:1568074122']],
    ['cargo_van', ['12:2961560215', '12:532544057', '12:4259889556', '12:51289313', '12:2522819319', '351:412647968']],
  ])('leaves the same bytes in every mesh as the loop that was inline in impact (%s)', (model, expected) => {
    expect(dented(model)).toEqual(expected)
  })
})
