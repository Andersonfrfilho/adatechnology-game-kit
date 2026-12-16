import { describe, expect, it } from 'vitest'
import type { TaskHandle, TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'

/**
 * What the car's thread copies to hand a job to a worker (CLAUDE.md §14, §15): the copy of a mesh is made once for as long as the mesh is the same, whatever job reads it, and it is
 * made in memory the worker reads in place, so the message copies nothing again. A blast that tears a door and, a few frames later, a lid is two jobs (two waves of tears, `stale` 0): the
 * second one finds the body's arrays copied by the first (and by the door-skin job when the car appeared) and copies only what changed in between.
 */
const DT = 1 / 60
const MODEL = 'midsize_sedan'

const arraysOf = (input: unknown, into: Set<ArrayBufferView> = new Set(), seen = new Set<unknown>()): Set<ArrayBufferView> => {
  if (!input || typeof input !== 'object' || seen.has(input)) return into
  seen.add(input)
  if (ArrayBuffer.isView(input)) into.add(input)
  else for (const v of Object.values(input)) arraysOf(v, into, seen)
  return into
}
const bytesOf = (arrays: Iterable<ArrayBufferView>): number => [...arrays].reduce((n, a) => n + a.byteLength, 0)
const digest = (arrays: Iterable<ArrayBufferView>): string[] => [...arrays].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'))

type Sent = { kind: string; arrays: Set<ArrayBufferView>; before: string[]; after: string[]; sharedOutput: boolean }

function recordingWorkers(sent: Sent[]): WorkerCoordinator {
  return {
    submit<I, O>(kind: TaskKind<I, O>, input: I): TaskHandle<O> {
      const arrays = arraysOf(input)
      const before = digest(arrays)
      const value = kind.run(structuredClone(input))
      sent.push({ kind: kind.id, arrays, before, after: digest(arrays), sharedOutput: [...arraysOf(value)].some((a) => typeof SharedArrayBuffer === 'function' && a.buffer instanceof SharedArrayBuffer) })
      return { dueFrame: 12, ready: true, collect: () => value, promise: new Promise<O>(() => undefined), source: 'worker', cancel: () => undefined } as TaskHandle<O>
    },
    run<I>(kind: TaskKind<I, unknown>, input: I): Promise<never> {
      sent.push({ kind: kind.id, arrays: arraysOf(input), before: [], after: [], sharedOutput: false })
      return new Promise<never>(() => undefined)
    },
    stats: () => ({ workers: 1, kinds: [] }),
  } as unknown as WorkerCoordinator
}

describe('the arrays a job hands to a worker are copied once and read in place', () => {
  it(`${MODEL}: a door and then a lid torn by one fire are two jobs, the second copies only what the first did not`, () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, MODEL)
    const sent: Sent[] = []
    const d = createVehicleDestructible(kit, item.vehicle, { id: MODEL, frame: item.root, workers: recordingWorkers(sent) })
    const tank = d.model.parts.find((p) => p.role === 'fuel_tank')!.id
    for (let i = 0; i < 1200 && !d.status().exploded; i++) {
      if (i % 10 === 0) d.hit({ type: 'fire', point: d.partWorldCenter(tank), radius: 0.6, temperature: 1500, duration: 0.5 })
      d.update!(DT)
    }
    for (let i = 0; i < 90; i++) d.update!(DT)
    const tears = sent.filter((s) => s.kind === 'vehicles.door-tear')
    expect(tears.length, 'the fire tore a door and then a lid: two jobs').toBe(2)
    const [first, second] = tears as [Sent, Sent]
    // the kernel only reads what it is handed, and what it answers is not the shared memory it read
    for (const s of sent.filter((x) => x.before.length)) {
      expect(s.after, `${s.kind} wrote into its input`).toEqual(s.before)
      expect(s.sharedOutput, `${s.kind} answered with an array of the shared memory it read`).toBe(false)
    }
    if (typeof SharedArrayBuffer === 'function') {
      // the matrices and boxes of a mesh (a few dozen bytes) are made for the job; what is the body's is in shared memory
      const copiedByMessage = bytesOf([...second.arrays].filter((a) => a.byteLength >= 1024 && !(a.buffer instanceof SharedArrayBuffer)))
      expect(copiedByMessage, 'bytes the message copies to the worker').toBe(0)
    }
    // the second job reads the arrays of the first for every mesh the first did not change: a bound on what is copied again
    const reused = (job: Sent, before: Sent[]): number => bytesOf([...job.arrays].filter((a) => before.some((x) => x.arrays.has(a)))) / bytesOf(job.arrays)
    const skin = sent.filter((s) => s.kind === 'vehicles.door-skin')
    expect(skin.length, 'the car handed its body to the door-skin job when it appeared').toBeGreaterThan(0)
    // the first tear job reads the arrays the door-skin job copied when the car appeared (nothing changed the body since), the second those of the first for the meshes the door's cut left alone
    expect(reused(first, skin), 'share of the first job copied before').toBeGreaterThan(0.8)
    expect(reused(second, [first, ...skin]), 'share of the second job copied before').toBeGreaterThan(0.2)
    d.dispose?.()
  }, 120000)
})
