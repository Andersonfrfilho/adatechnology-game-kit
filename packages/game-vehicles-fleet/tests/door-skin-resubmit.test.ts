import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import { BLAST_DENT_FRAME, DOOR_TEAR_FRAMES, buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { delayedWorkers } from './helpers/delayed-workers'
import { makeFleetKit } from './helpers/kit'
import { flyingParticles } from './helpers/particles'

/** Frames at least between two blasts; the next blast is made once both cars have nothing left to do (the car with no worker takes longer: its kernel runs here, in slices). */
const GAP = DOOR_TEAR_FRAMES + 10
const MAX_FRAMES = 800

/**
 * The bytes of every mesh of the car, skins, pieces and grains: what the cut made. Not where the loose pieces lie: the grains and torn leaves a run of
 * blasts throws come to rest elsewhere from car to car even when the job is only made 30 still frames after a cut (the skins they carry are the same bytes). Not the sparks of a fire
 * still in flight (`flyingParticles`): reemitted by the clock, which one is alive at the sampled frame says nothing about the car.
 */
function digestOf(root: Object3D, particles: ReadonlySet<Object3D>): string {
  let h = 2166136261
  const mix = (v: number) => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry || particles.has(o)) return
    meshes++
    mix(o.visible ? 1 : 0)
    for (const name of Object.keys(o.geometry.attributes).sort()) {
      const arr = o.geometry.attributes[name].array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i] as number)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i])
  })
  return `${meshes}:${h}`
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the doors torn one blast after another take the skins cut over what the doors before them left (CLAUDE.md §14)', () => {
  // one vehicle per test: a test holding the thread for the whole fleet starves vitest's own messages (`Timeout calling onTaskUpdate`)
  const single: Record<string, number> = {}
  it.each(fleetVehicleIds)('%s: every door torn alone by its blast takes the answer of its job on time, and the car ends bit for bit as the doors cut in the frame', async (key) => {
    // a worker that answers the frame after the job was made, well inside the deadline the car gives it
    let frame = 0
    const workers = delayedWorkers(1, () => frame)
    const car = async (withWorkers: boolean) => {
      const kit = makeFleetKit('en')
      const item = buildVehicleItem(kit, key)
      const d = createVehicleDestructible(kit, item.vehicle, { id: key, frame: item.root, ...(withWorkers ? { workers } : {}) })
      await settle()
      return { item, d }
    }
    const plain = await car(false)
    const cached = await car(true)
    const doors = cached.d
      .describe()
      .parts.map((p) => p.id)
      .filter((id) => id.startsWith('door_'))
    single[key] = 0
    for (const door of doors) {
      const was = cached.d.doorTears()!
      for (const X of [plain, cached]) X.d.hit({ type: 'explosive', point: X.d.partWorldCenter(door), energy: 400000, radius: 3 })
      // the queue's frame, read before each update: the update that takes the snapshot submits the job (`at`; the parts the blast tears off go first), its answer is due `BLAST_DENT_FRAME` after it for the dent, and the cut
      // hangs in the step the queue gave its skin (never before `DOOR_TEAR_FRAMES`)
      let at = -1
      let skinDue = -1
      let appliedAt = -1
      let dentAt = -1
      const idle = (): boolean => [plain, cached].every((X) => X.d.consequences().pending() === 0 && X.d.doorTears()!.pending === 0)
      for (let step = 1; step <= MAX_FRAMES && (step <= GAP || !idle()); step++) {
        frame++
        const now = cached.d.consequences().now()
        for (const X of [plain, cached]) X.d.update!(1 / 60)
        await settle()
        if (at < 0 && cached.d.doorTears()!.submitted > was.submitted) {
          at = now
          skinDue = Math.max(-1, ...cached.d.consequences().schedule().filter((e) => e.kind === 'skin' && e.queued >= at).map((e) => e.step))
        }
        if (appliedAt < 0 && cached.d.doorTears()!.applied > was.applied) appliedAt = now
        if (dentAt < 0 && cached.d.doorTears()!.dents > was.dents) dentAt = now
      }
      const now = cached.d.doorTears()!
      // a blast that tore one door or lid alone: its job was applied within the deadline over the body as it stands (a part the job does not cut, like the gate of a bed,
      // is not counted); two torn in one blast are two cuts of one job
      if (now.applied - was.applied !== 1) continue
      single[key]++
      // the cut is the worker's answer taken on time: the dent and the cut hung by the frame they are due (`latencyFrames`), none made by this thread, none late, no job dropped for a body that changed, none left waiting
      expect({ door, fallback: now.fallback - was.fallback, late: now.late - was.late, stale: now.stale - was.stale, pending: now.pending, dentOnTime: dentAt > 0 && dentAt <= at + BLAST_DENT_FRAME, cutOnTime: skinDue >= at + DOOR_TEAR_FRAMES && appliedAt > 0 && appliedAt <= skinDue }).toEqual({ door, fallback: 0, late: 0, stale: 0, pending: 0, dentOnTime: true, cutOnTime: true })
    }
    // the pieces' normals are smoothed over the next frames in the frame's cut, at once in the workers': the same once both are done
    for (let frame = 0; frame < 300; frame++) for (const X of [plain, cached]) X.d.update!(1 / 60)
    expect(digestOf(cached.item.root, flyingParticles(cached.item.vehicle))).toBe(digestOf(plain.item.root, flyingParticles(plain.item.vehicle)))
    cached.d.dispose?.()
    plain.d.dispose?.()
  }, 120000)

  it('tears doors one blast at a time on most cars with doors (the check above is not empty)', () => {
    const withDoors = Object.values(single).filter((n) => n > 0).length
    expect(withDoors).toBeGreaterThan(20)
  })
})
