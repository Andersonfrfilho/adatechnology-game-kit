// Counters of the work a frame asks for, read without a clock: rays into three.js meshes, triangles tested by a ray, queries to the physics world and to the
// destruction world. A count is the same on every machine and every load, so a budget on it holds in CI (CLAUDE.md §9: no timing there).
import * as THREE from 'three'

import type { PhysicsWorld } from '@adatechnology/game-physics'
import type { TestRoom } from '@adatechnology/game-test-room'

export interface FrameWork {
  /** `Mesh.raycast` of three.js: a ray asked of one drawn mesh. Instanced and skinned meshes, points and lines answer through their own `raycast` and are not counted here. */
  meshRays: number
  /** Triangles a ray tested (`Ray.intersectTriangle`): a ray that sweeps a heavy mesh, or every mesh, shows here. */
  triangles: number
  /** Queries to the physics world (rays, casts, overlaps, contacts, penetration). */
  physicsQueries: number
  /** Rays asked of the destruction world (`raycast`, `raycastInto`). */
  worldRays: number
}

export const emptyWork = (): FrameWork => ({ meshRays: 0, triangles: 0, physicsQueries: 0, worldRays: 0 })

const counted: FrameWork = emptyWork()

/** The running totals since the probes went in: read before and after the frames, and take the difference. */
export const workSoFar = (): FrameWork => ({ ...counted })

export const workBetween = (before: FrameWork, after: FrameWork, frames: number): FrameWork => ({
  meshRays: (after.meshRays - before.meshRays) / frames,
  triangles: (after.triangles - before.triangles) / frames,
  physicsQueries: (after.physicsQueries - before.physicsQueries) / frames,
  worldRays: (after.worldRays - before.worldRays) / frames,
})

type Method = (...args: never[]) => unknown

function countCalls<T extends object>(target: T, names: readonly string[], key: keyof FrameWork): void {
  const methods = target as unknown as Record<string, Method | undefined>
  for (const name of names) {
    const own = methods[name]
    if (typeof own !== 'function') continue
    methods[name] = function (this: unknown, ...args: never[]): unknown {
      counted[key]++
      return own.apply(this, args)
    }
  }
}

let threeCounted = false

/** Counts the rays and triangles of three.js (once for the process: every module draws with this three.js). */
export function countThree(): void {
  if (threeCounted) return
  threeCounted = true
  countCalls(THREE.Mesh.prototype, ['raycast'], 'meshRays')
  countCalls(THREE.Ray.prototype, ['intersectTriangle'], 'triangles')
}

/** Counts the queries of a physics world (before the room takes it). */
export function countPhysics(world: PhysicsWorld): void {
  countCalls(world, ['rayAll', 'rayFirst', 'overlapSphere', 'overlapShape', 'sphereCastAll', 'contactBodies', 'penetration'], 'physicsQueries')
}

/** Counts the rays of the room's destruction world. */
export function countWorldRays(room: TestRoom): void {
  countCalls(room.world, ['raycast', 'raycastInto'], 'worldRays')
}
