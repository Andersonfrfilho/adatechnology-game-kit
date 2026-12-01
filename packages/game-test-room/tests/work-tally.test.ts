import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createLog } from '../src/log'
import { createPerfRecorder } from '../src/perf-log'
import { countWork, createWorkTally } from '../src/work-tally'

const stops: Array<() => void> = []
afterEach(() => {
  for (const stop of stops.splice(0).reverse()) stop()
})

/** A recorder on a hand clock with the work counted on a stand-in world and physics, and on three.js. */
function setup() {
  const clock = { ms: 0 }
  const log = createLog()
  const tally = createWorkTally()
  const world = { raycast: (): null => null, raycastInto: (): boolean => false }
  const physics = { rayFirst: (): null => null, overlapSphere: (): number => 0 }
  stops.push(countWork(tally, { world, physics, THREE }))
  const recorder = createPerfRecorder({
    log, counts: () => ({ pieces: 0, fragments: 0, particles: 0, decals: 0, fires: 0 }), now: () => clock.ms,
    texts: { second: (v) => `${v.fps} fps`, slowFrame: (v) => `slow ${v.ms}` },
    work: tally,
  })
  const frame = (systems: Record<string, () => void>, work = 10): void => {
    const start = clock.ms
    recorder.frameStart()
    for (const [id, run] of Object.entries(systems)) {
      recorder.probe.enter(id)
      run()
      recorder.probe.leave(id)
    }
    clock.ms = start + work
    recorder.frameEnd()
    clock.ms = start + Math.max(work, 20)
  }
  return { frame, log, world, physics }
}

const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
mesh.updateMatrixWorld(true)

describe('the perf channel: the work each system asks for (perfWork)', () => {
  it('a second line says the rays and queries a frame asks for, and which systems ask them', () => {
    const { frame, log, world, physics } = setup()
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1))
    for (let index = 0; index < 51; index++) {
      frame({
        'smoke.confine': () => {
          for (let r = 0; r < 4; r++) world.raycast()
        },
        'player.ground': () => {
          physics.rayFirst()
          physics.overlapSphere()
        },
        'room.aim': () => ray.intersectObject(mesh, false),
      })
    }
    const second = log.entries({ channel: 'perf', type: 'perf_second' })[0]!.data as { work: Record<string, number>; workTop: Record<string, Record<string, number>> }
    expect(second.work).toEqual({ worldRays: 4, physicsQueries: 2, meshRays: 1, triangles: 12 })
    expect(second.workTop['smoke.confine']).toEqual({ worldRays: 4, physicsQueries: 0, meshRays: 0, triangles: 0 })
    expect(second.workTop['player.ground']).toMatchObject({ physicsQueries: 2 })
    expect(second.workTop['room.aim']).toMatchObject({ meshRays: 1, triangles: 12 })
  })

  it('a slow frame says what its systems asked for', () => {
    const { frame, log, world } = setup()
    frame({ 'smoke.confine': () => world.raycastInto() })
    frame({ 'smoke.confine': () => { for (let r = 0; r < 500; r++) world.raycastInto() } }, 90)
    frame({})
    expect(log.entries({ channel: 'perf', type: 'slow_frame' })[0]!.data).toMatchObject({ work: { 'smoke.confine': { worldRays: 500 } } })
  })

  it('takes the counters off when the room stops counting: the methods are the ones they were', () => {
    const raycast = THREE.Mesh.prototype.raycast
    const tally = createWorkTally()
    const world = { raycast: (): null => null }
    const own = world.raycast
    const stop = countWork(tally, { world, THREE })
    expect(THREE.Mesh.prototype.raycast).not.toBe(raycast)
    stop()
    expect(THREE.Mesh.prototype.raycast).toBe(raycast)
    expect(world.raycast).toBe(own)
    expect(Object.prototype.hasOwnProperty.call(THREE.Ray.prototype, 'intersectTriangle')).toBe(true)
  })
})
