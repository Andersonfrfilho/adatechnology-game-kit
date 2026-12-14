import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'
import { flyingParticles } from './helpers/particles'

/**
 * The geometry a blast leaves after its queue has drained, byte for byte, on four models, with the skins cut in the frame and by the workers. A step of the queue that is
 * split in pieces (`consequence-queue.ts`) changes when the car is drawn, never what it is drawn as: these digests were taken at c8d22f714, before the leaf's step was sliced.
 * Retaken when the door-tear job got its deadline of 12 frames from the kind (`BLAST_DENT_FRAME`, approved by the owner, measurement 17): the compact hatch, the cargo van and
 * the pickup draw every mesh bit for bit as before (positions, normals and indices, in the same order, also after 3000 frames); only the resting place of the 51 to 75 torn
 * pieces of each changed, because the tear now applies 12 frames after the blast. The two more meshes of the sedan (759 to 761) were the sparks of its fire (1.2 x 1.2 x 10 cm rods, alive for
 * under a second and reemitted by the clock: 4 to 7 of them at the frame of the sample): a particle in flight is not a piece of the car, so the digest leaves it out (`flyingParticles`); the compact
 * hatch had 3 of them in its 772, so it is 769 (the same bytes as before, three meshes fewer); the van and the pickup had none. Retaken when a torn leaf's followers (plate, emblem, trim) were
 * chosen by where they stood before the blast's dent (`localBoxBeforeDent`) and not by where the dent had pushed them: the sedan's plate and emblem leave with its lid, the doors take back the
 * trim and bolts the dent had moved off them (755 to 756 meshes; 750 of the 755 keep positions, normals and indices bit for bit, the others are those two doors' shells and trim). The hatch, the van and the pickup are
 * unchanged by it. The sedan is retaken with them when a later wave of the blast went ahead of the tail of a door's edge detail (`CONSEQUENCE_YIELDS`): 756 meshes, the same order, and every mesh's geometry (positions, normals, indices) bit for bit as before; only the matrix of 180 torn pieces changed, they fly earlier. The sedan and the hatch are retaken when a door's edge stopped taking the far side of the car, seen
 * through the opening, as its own liner (door-edges.ts): one edge band each changes, every other mesh bit for bit; the van and the pickup are unchanged by it.
 * Retaken when a door's cut weighed the same with no coordinator as with a worker (`door-tear.ts`: skin, no longer skin + shapeCut): the throws of the torn leaves fall a frame earlier or later, so the
 * matrices of the thrown pieces change (sedan, hatch); the geometry of every mesh (positions, normals, indices, in the same order) is the same bit for bit, measured without the matrices on the old and the new queue.
 */
const MODELS: Record<string, readonly string[]> = {
  midsize_sedan: ['door_front_left', 'lid'],
  compact_hatch: ['lid', 'door_front_right'],
  cargo_van: ['door_front_left'],
  midsize_pickup: ['door_front_left', 'lid'],
}
const EXPECTED: Record<string, string> = {
  'midsize_sedan:frame': '756:3983936708',
  'midsize_sedan:workers': '756:3983936708',
  'compact_hatch:frame': '769:2066343945',
  'compact_hatch:workers': '769:2066343945',
  'cargo_van:frame': '458:3334521619',
  'cargo_van:workers': '458:3334521619',
  'midsize_pickup:frame': '586:4153186069',
  'midsize_pickup:workers': '586:4153186069',
}

const syncWorkers = (): WorkerCoordinator =>
  ({ run<I, O>(kind: TaskKind<I, O>, input: I): Promise<O> { return Promise.resolve(kind.run(input)) }, stats: () => ({ workers: 1, kinds: [] }) }) as unknown as WorkerCoordinator
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

function digestOf(root: Object3D, particles: ReadonlySet<Object3D>): string {
  let h = 2166136261
  const mix = (v: number): void => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  root.updateMatrixWorld(true)
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry || particles.has(o)) return
    meshes++
    mix(o.visible ? 1 : 0)
    for (const name of Object.keys(o.geometry.attributes).sort()) {
      const arr = o.geometry.attributes[name]!.array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i]!)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i]!)
    for (const e of o.matrixWorld.elements) mix(Math.round(e * 1e5))
  })
  return `${meshes}:${h}`
}

describe('the leaf a blast tears off is the same geometry whichever way its step is cut', () => {
  it.each(Object.entries(MODELS).flatMap(([model, parts]) => [[model, parts, false] as const, [model, parts, true] as const]))('%s (workers: %s)', async (model, parts, withWorkers) => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, model)
    const d = createVehicleDestructible(kit, item.vehicle, { id: model, frame: item.root, ...(withWorkers ? { workers: syncWorkers() } : {}) })
    await settle()
    const ids = d.describe().parts.map((p) => p.id)
    for (const part of parts.filter((p) => ids.includes(p))) {
      d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
      for (let f = 0; f < 60; f++) d.update!(1 / 60)
      await settle()
    }
    for (let f = 0; f < 300; f++) d.update!(1 / 60)
    const key = `${model}:${withWorkers ? 'workers' : 'frame'}`
    expect(digestOf(item.root, flyingParticles(item.vehicle))).toBe(EXPECTED[key])
    d.dispose?.()
  }, 120000)
})
