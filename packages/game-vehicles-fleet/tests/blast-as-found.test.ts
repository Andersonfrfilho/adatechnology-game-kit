import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'
import { flyingParticles } from './helpers/particles'

const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']

const hash = (h: number, v: number): number => Math.imul(h ^ v, 16777619) >>> 0

/** The geometry of every mesh of the car (its arrays and index, not where it is): one hash per mesh, sorted, the particles in flight left out. */
function shapes(root: Object3D, particles: ReadonlySet<Object3D>): number[] {
  const out: number[] = []
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry || particles.has(o)) return
    let h = 2166136261
    for (const name of Object.keys(o.geometry.attributes).sort()) {
      const arr = o.geometry.attributes[name]!.array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) h = hash(h, bits[i]!)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) h = hash(h, index.array[i]!)
    out.push(h)
  })
  return out.sort((a, b) => a - b)
}

/** The sedan after the nine blasts, `tweak` run on it in the frame after them, and ten seconds of the queue: the shapes of its meshes. */
function run(tearFrames: number | undefined, tweak?: (root: Object3D) => void): number[] {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, 'midsize_sedan')
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, ...(tearFrames ? { tearFrames } : {}) })
  for (const part of HITS) d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
  d.update!(1 / 60)
  tweak?.(item.root)
  for (let frame = 1; frame < 600; frame++) d.update!(1 / 60)
  return shapes(item.root, flyingParticles(item.vehicle))
}

const differing = (a: readonly number[], b: readonly number[]): number => {
  const left = [...b]
  let n = 0
  for (const h of a) {
    const at = left.indexOf(h)
    if (at < 0) n++
    else left.splice(at, 1)
  }
  return n
}

describe('what a blast does is made on the car as the blast found it', () => {
  const base = run(undefined)

  it('the dent and the stain on the hood are the same however far it swung open before the steps that make them', () => {
    // the hood popped by the blast swings a few degrees in the frames before its dent and stain are made: swung further, it must give the same hood
    const swung = run(undefined, (root) => {
      const hood = root.getObjectByName('hood')!
      hood.rotation.z += 0.3 * Math.sign(hood.rotation.z || 1)
    })
    expect(swung.length).toBe(base.length)
    expect(differing(swung, base)).toBe(0)
  })

  it('the edge of a torn door is measured on its own side, whatever the steps before it left of the other side', () => {
    // the door's skin hung two frames later: its edge's rays run two frames later, on a car whose other side has changed in between
    const later = run(15)
    expect(later.length).toBe(base.length)
    expect(differing(later, base)).toBe(0)
  })
})
