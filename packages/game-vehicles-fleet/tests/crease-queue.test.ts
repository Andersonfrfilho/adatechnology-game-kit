import { describe, expect, it } from 'vitest'
import type { Mesh } from 'three'
import { buildVehicleItem, createCreaseQueue, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

const setup = (attach: boolean) => {
  const kit = makeFleetKit('en')
  const creaseQueue = createCreaseQueue()
  const item = buildVehicleItem(kit, 'midsize_sedan')
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, creaseQueue })
  const queue = creaseQueue.deferredQueue()
  if (attach) queue.attach?.()
  d.hit({ type: 'explosive', point: d.partWorldCenter('side_rear_left'), energy: 400000, radius: 3 })
  const meshes: Mesh[] = []
  item.root.traverse((obj) => {
    const o = obj as Mesh
    if (o.isMesh && o.geometry.userData.crease && o.geometry.attributes.position.count > 50000) meshes.push(o)
  })
  return { d, queue, meshes }
}

const normalsOf = (meshes: Mesh[]): number[][] => meshes.map((m) => Array.from(m.geometry.attributes.normal.array as Float32Array))
/** Bit for bit, as a boolean: a failed `toEqual` on a hundred thousand floats prints a diff that takes the runner minutes. */
const same = (a: number[][], b: number[][]): boolean => a.length === b.length && a.every((n, i) => n.length === b[i]!.length && n.every((v, k) => Object.is(v, b[i]![k])))

describe('vehicle crease through the shared queue', () => {
  it('keeps smoothing in the vehicle update until a budget attaches the queue, and asking for it changes nothing', () => {
    const { d, meshes, queue } = setup(false)
    const flat = normalsOf(meshes)
    for (let frame = 0; frame < 400; frame++) d.update!(1 / 60)
    expect(normalsOf(meshes)).not.toEqual(flat)
    expect(queue.pending(1)).toBe(0)
  })

  it('does not run in the frame of a cut, does not smooth in the vehicle update, and the queue ends with the exact normals of the update path', () => {
    const reference = setup(false)
    for (let frame = 0; frame < 400; frame++) reference.d.update!(1 / 60)

    const { d, meshes, queue } = setup(true)
    // a cut is a leaf's skin hung on the job's frame (`doorTears`), some frames after the blast: the frame it is hung in already paid for it
    const hung = (): number => {
      const tears = d.doorTears()!
      return tears.applied + tears.fallback
    }
    const cuts: number[] = []
    const askedInCut: number[] = []
    const moved: boolean[] = []
    let before = normalsOf(meshes)
    // the host's budget asks the queue every frame; nothing runs it here, so what the vehicle's own update does is what is seen
    for (let frame = 1; frame <= 60; frame++) {
      const was = hung()
      d.update!(1 / 60)
      const pending = queue.pending(frame)
      if (hung() > was) {
        cuts.push(frame)
        askedInCut.push(pending)
      }
      const now = normalsOf(meshes)
      moved.push(!same(now, before))
      before = now
    }
    expect(cuts.length).toBeGreaterThan(0)
    expect(askedInCut).toEqual(cuts.map(() => 0))
    // after the last cut the update leaves the normals as the cut made them: the smoothing waits in the queue
    const last = cuts[cuts.length - 1]!
    expect(moved.slice(last)).toEqual(moved.slice(last).map(() => false))
    const flat = before
    expect(queue.pending(61)).toBeGreaterThan(0)
    expect(same(flat, normalsOf(reference.meshes))).toBe(false)
    let frame = 61
    while (queue.pending(frame) > 0 && frame < 10061) {
      queue.run(Infinity, () => 0)
      frame++
    }
    expect(queue.pending(frame)).toBe(0)
    expect(same(normalsOf(meshes), normalsOf(reference.meshes))).toBe(true)
  })

  it('goes back to the vehicle update on detach', () => {
    const { d, meshes, queue } = setup(true)
    const flat = normalsOf(meshes)
    queue.detach?.()
    for (let frame = 0; frame < 400; frame++) d.update!(1 / 60)
    expect(normalsOf(meshes)).not.toEqual(flat)
  })
})
