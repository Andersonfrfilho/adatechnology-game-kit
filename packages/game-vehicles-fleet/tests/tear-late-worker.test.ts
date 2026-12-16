import { describe, expect, it } from 'vitest'
import type { BufferGeometry, Mesh, Object3D } from 'three'
import { BLAST_DENT_FRAME, buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'
import { delayedWorkers } from './helpers/delayed-workers'

/**
 * A worker that takes real frames (CLAUDE.md §14, `vehicles.door-tear`): an instant fake never shows a kernel slower than the fixed frame. Here the answer comes K frames after the
 * job is submitted. For K before the job's frame (`BLAST_DENT_FRAME`) the main thread makes none of the kernel and hangs the worker's bytes; from it on the main thread makes the
 * result at the frame, the late answer is counted once, and the geometry is byte for byte the same.
 */
const DT = 1 / 60

const bytesOf = (g: BufferGeometry): string => {
  let h = 2166136261
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.attributes[name]!.array
    const bits = new Uint32Array(a.buffer, a.byteOffset, a.length)
    for (let i = 0; i < bits.length; i++) h = Math.imul(h ^ bits[i]!, 16777619) >>> 0
  }
  if (g.index) for (let i = 0; i < g.index.array.length; i++) h = Math.imul(h ^ g.index.array[i]!, 16777619) >>> 0
  return `${g.attributes.position?.count}:${h}`
}

function run(delay: number): { digest: string[]; delayed: ReturnType<typeof delayedWorkers>['delayed']; tears: NonNullable<ReturnType<ReturnType<typeof createVehicleDestructible>['doorTears']>> } {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, 'midsize_sedan')
  let d: ReturnType<typeof createVehicleDestructible> | null = null
  const workers = delayedWorkers(delay, () => d?.consequences().now() ?? 0)
  d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root, workers })
  d.hit({ type: 'explosive', point: d.partWorldCenter('door_front_left'), energy: 400000, radius: 3 })
  d.hit({ type: 'explosive', point: d.partWorldCenter('door_rear_right'), energy: 400000, radius: 3 })
  for (let i = 0; i < BLAST_DENT_FRAME + 60; i++) d.update!(DT)
  const digest: string[] = []
  item.root.traverse((o: Object3D) => {
    const m = o as Mesh
    if (m.isMesh && m.geometry) digest.push(`${m.name}|${bytesOf(m.geometry)}`)
  })
  const tears = d.doorTears()!
  d.dispose?.()
  return { digest, delayed: workers.delayed, tears }
}

describe('a worker that answers after K frames', () => {
  const early = [3, BLAST_DENT_FRAME - 2]
  const late = [BLAST_DENT_FRAME + 2, Number.POSITIVE_INFINITY]
  const reference = run(Number.POSITIVE_INFINITY)

  it.each(early)('K=%i (before the job frame): the main thread makes none of the kernel and hangs the worker bytes', (k) => {
    const r = run(k)
    expect(r.tears.applied).toBeGreaterThan(0)
    expect(r.delayed.mainRuns).toBe(0)
    expect(r.tears).toMatchObject({ fallback: 0, dentFallback: 0, late: 0, stale: 0 })
    expect(r.delayed.late).toBe(0)
    expect(r.digest).toEqual(reference.digest)
  })

  it.each(late)('K=%d (from the job frame on): the main thread makes it at the frame, the late answer is counted once, the geometry is the same', (k) => {
    const r = run(k)
    expect(r.tears.applied).toBeGreaterThan(0)
    expect(r.delayed.late).toBe(1)
    expect(r.delayed.mainRuns).toBeGreaterThan(0)
    expect(r.tears.late).toBe(1)
    expect(r.tears.fallback + r.tears.dentFallback).toBeGreaterThan(0)
    expect(r.digest).toEqual(reference.digest)
  })
})
