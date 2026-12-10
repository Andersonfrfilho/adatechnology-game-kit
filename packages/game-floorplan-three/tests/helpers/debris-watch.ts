import * as THREE from 'three'
import type { DestructionWorld } from '@adatechnology/game-destruction'

/**
 * Most seconds a light fragment may stand still with nothing drawn within `SUPPORT_GAP` under it. One that stops is put to sleep after 0.4 s (`SETTLE_SECONDS` of the fragment
 * system) and a sleeper looks again at what is under it within a few updates; a quarter of a second still in the air is already less than the system takes to put it to sleep,
 * so one over it is one the system believed held. Before the fix the paper of a toppled bookcase stayed 9.35 s in the air.
 */
export const HANGING = 0.25
/** A sheet of paper or a chip that stops is still within this (m) of what it lies on. */
export const SUPPORT_GAP = 0.05
/**
 * How deep (m) past the face a fragment's middle must get in one update to have gone into a part: a sheet lifted onto what it slides on grazes a hem by millimetres; one
 * going through the thinnest board of the catalogue (6 mm) gets deeper than this.
 */
export const INTO = 0.005
/** Below this (m) between two updates a fragment has not moved. */
const STILL = 1e-4
/** The size rule of the big debris, a rigid body in the engine since spec 020 (`isBig` of game-destruction-three): its own guards judge it, not this one. */
const BIG_LENGTH = 0.2
const BIG_WIDTH = 0.03
const DOWN = new THREE.Vector3(0, -1, 0)
/** How far (m) around a fragment another fragment may be to be what it lies on: the longest light fragment is under 0.2 m. */
const AROUND = 0.4

const isBig = (scale: THREE.Vector3): boolean => {
  const [, middle, longest] = [scale.x, scale.y, scale.z].sort((a, b) => a - b)
  return (longest ?? 0) >= BIG_LENGTH && (middle ?? 0) >= BIG_WIDTH
}

interface Watched {
  /** Seconds in a row it has not moved held only by what is shaped but not drawn there. */
  onUnshaped: number
  /** Where it was after the last update. */
  at: THREE.Vector3
  /** Its scale when first seen: a fragment fading away shrinks, and is no longer judged. */
  size: number
  /** Seconds in a row it has not moved with nothing drawn under it. */
  hanging: number
}

export interface DebrisFindings {
  /** Light fragments seen. */
  readonly fragments: number
  /** The longest time (s) one stayed still with nothing drawn within `SUPPORT_GAP` under it, and where. */
  readonly longestHanging: number
  readonly hangingAt: string
  /** Light fragments whose way, as seen from a drawn part that moved more than `INTO` where the fragment was in that update, went into that part where the destruction world has a face too, and the first of them. */
  readonly crossed: number
  readonly firstCrossing: string
  /** The same through a part that stood still in that update. */
  readonly crossedStill: number
  readonly firstCrossingStill: string
  /** Light fragments that went into a drawn part where the destruction world has no face on that way: the part is drawn other than it is shaped. */
  readonly unshaped: number
  readonly firstUnshaped: string
  /** The longest time (s) one stayed still on what is there only as a shape, not as a drawing: a world part or the box of a fragment where nothing is drawn under it. */
  readonly longestOnUnshaped: number
  readonly onUnshapedAt: string
}

/**
 * Watches every light fragment (a mesh named `fragment` too small to be a rigid body) after each update, against what is drawn, never against what the fragment system asks:
 * whether it stands still with nothing drawn under it, and whether its way this update, seen from each drawn part (where the fragment was, carried by the part's own move, to
 * where it is now), went in through a face of a part still showing.
 */
export function watchDebris(scene: THREE.Scene, world: DestructionWorld, solidsOf: () => THREE.Object3D[], ground: (x: number, z: number) => number = () => 0): { afterUpdate(dt: number): void; findings(): DebrisFindings } {
  const watched = new Map<THREE.Object3D, Watched>()
  const matrices = new Map<THREE.Mesh, THREE.Matrix4>()
  const ray = new THREE.Raycaster()
  const box = new THREE.Box3()
  const reach = new THREE.Box3()
  const from = new THREE.Vector3()
  const way = new THREE.Vector3()
  const corner = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  let longest = 0
  let hangingAt = ''
  const crossers = new Set<THREE.Object3D>()
  const stillCrossers = new Set<THREE.Object3D>()
  let firstCrossingStill = ''
  const unshaped = new Set<THREE.Object3D>()
  let firstUnshaped = ''
  let longestOnUnshaped = 0
  let onUnshapedAt = ''
  const unitBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  unitBox.matrixAutoUpdate = false
  let firstCrossing = ''
  let clock = 0

  const drawnSolids = (): THREE.Mesh[] => {
    const out: THREE.Mesh[] = []
    for (const root of solidsOf()) {
      root.traverseVisible((node) => {
        const mesh = node as THREE.Mesh
        if (mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && mesh.name !== 'fragment') out.push(mesh)
      })
    }
    return out
  }

  /** The gap (m) under the lowest corner of the fragment's box down to what is drawn, other fragments and the ground. */
  const gapUnder = (fragment: THREE.Mesh, below: THREE.Object3D[]): number => {
    let gap = Infinity
    let lowest = Infinity
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(fragment.matrixWorld)
      gap = Math.min(gap, corner.y - ground(corner.x, corner.z))
      ray.set(corner.setY(corner.y + 0.01), DOWN)
      ray.near = 0
      ray.far = SUPPORT_GAP + 0.02
      const hit = ray.intersectObjects(below, false)[0]
      if (hit) gap = Math.min(gap, corner.y - 0.01 - hit.point.y)
      lowest = Math.min(lowest, corner.y)
    }
    // a sheet lying across the top of a book touches it at its middle, its ends overhanging: the support is under the centre too
    ray.set(corner.setFromMatrixPosition(fragment.matrixWorld), DOWN)
    ray.near = 0
    ray.far = SUPPORT_GAP + 0.02 + (corner.y - lowest)
    const under = ray.intersectObjects(below, false)[0]
    if (under) gap = Math.min(gap, lowest - under.point.y)
    return gap
  }

  /** The gap (m) under the lowest corner of the fragment down to what the fragment system knows: the world's parts and the boxes of the other fragments. */
  const shapedGapUnder = (fragment: THREE.Mesh, others: THREE.Mesh[]): number => {
    let gap = Infinity
    let lowest = Infinity
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(fragment.matrixWorld)
      const hit = world.raycast([corner.x, corner.y + 0.01, corner.z], [0, -1, 0], SUPPORT_GAP + 0.02)
      if (hit) gap = Math.min(gap, corner.y - hit.point[1]!)
      ray.set(corner.setY(corner.y + 0.01), DOWN)
      ray.near = 0
      ray.far = SUPPORT_GAP + 0.02
      for (const other of others) {
        unitBox.matrixWorld.copy(other.matrixWorld)
        const onBox = ray.intersectObject(unitBox, false)[0]
        if (onBox) gap = Math.min(gap, corner.y - 0.01 - onBox.point.y)
      }
      lowest = Math.min(lowest, corner.y - 0.01)
    }
    // lying across the top of a part by its middle, the ends overhanging: the world's part under the centre supports it too
    corner.setFromMatrixPosition(fragment.matrixWorld)
    const under = world.raycast([corner.x, corner.y, corner.z], [0, -1, 0], SUPPORT_GAP + 0.02 + (corner.y - lowest))
    if (under) gap = Math.min(gap, lowest - under.point[1]!)
    return gap
  }

  return {
    afterUpdate(dt: number): void {
      clock += dt
      scene.updateMatrixWorld(true)
      const solids = drawnSolids()
      const fragments: THREE.Mesh[] = []
      scene.traverse((node) => {
        if (node.name === 'fragment') fragments.push(node as THREE.Mesh)
      })
      const near = solids.map((mesh) => box.setFromObject(mesh).clone())
      for (const fragment of fragments) {
        if (isBig(fragment.scale)) continue
        const now = fragment.position
        const seen = watched.get(fragment)
        if (!seen) {
          watched.set(fragment, { at: now.clone(), size: fragment.scale.x, hanging: 0, onUnshaped: 0 })
          continue
        }
        if (fragment.scale.x !== seen.size) continue
        const moved = seen.at.distanceTo(now)
        if (moved > STILL) {
          seen.hanging = 0
          seen.onUnshaped = 0
          solids.forEach((mesh, index) => {
            const was = matrices.get(mesh)
            from.copy(seen.at)
            if (was) from.applyMatrix4(inverse.copy(was).invert()).applyMatrix4(mesh.matrixWorld)
            way.copy(now).sub(from)
            const length = way.length()
            if (length < 1e-6 || !reach.copy(near[index]!).expandByScalar(length).containsPoint(now)) return
            ray.set(from, way.normalize())
            ray.near = 0
            ray.far = length
            const entry = ray.intersectObject(mesh, false)[0]
            if (!entry || length - entry.distance < INTO) return
            const where = `${mesh.name} of ${mesh.parent?.name} at ${clock.toFixed(2)} s, from ${from.toArray().map((v) => v.toFixed(3))} to ${now.toArray().map((v) => v.toFixed(3))}`
            // the world, told where every piece is at the end of the update, along the same way: no face there is a part drawn other than it is shaped
            if (!world.raycast([from.x, from.y, from.z], [way.x, way.y, way.z], length - INTO)) {
              if (unshaped.size === 0) firstUnshaped = where
              unshaped.add(fragment)
              return
            }
            // moving: the part carried the point where the fragment was further than a graze in this update
            if (from.distanceTo(seen.at) > INTO) {
              if (crossers.size === 0) firstCrossing = where
              crossers.add(fragment)
              return
            }
            if (stillCrossers.size === 0) firstCrossingStill = where
            stillCrossers.add(fragment)
          })
        } else {
          // what may be under it: the drawn parts whose box reaches it, and the fragments around it
          const others = fragments.filter((other) => other !== fragment && Math.abs(other.position.x - now.x) < AROUND && Math.abs(other.position.z - now.z) < AROUND)
          const below = [...solids.filter((_, index) => reach.copy(near[index]!).expandByScalar(SUPPORT_GAP + 0.02).containsPoint(now)), ...others]
          const drawnGap = gapUnder(fragment, below)
          if (drawnGap > SUPPORT_GAP && shapedGapUnder(fragment, others) <= SUPPORT_GAP) {
            seen.hanging = 0
            seen.onUnshaped += dt
            if (seen.onUnshaped > longestOnUnshaped) {
              longestOnUnshaped = seen.onUnshaped
              onUnshapedAt = `${now.toArray().map((v) => v.toFixed(2))} at ${clock.toFixed(2)} s`
            }
          } else if (drawnGap > SUPPORT_GAP) {
            seen.onUnshaped = 0
            seen.hanging += dt
            if (seen.hanging > longest) {
              longest = seen.hanging
              hangingAt = `${now.toArray().map((v) => v.toFixed(2))} at ${clock.toFixed(2)} s`
            }
          } else {
            seen.hanging = 0
            seen.onUnshaped = 0
          }
        }
        seen.at.copy(now)
      }
      matrices.clear()
      for (const mesh of solids) matrices.set(mesh, mesh.matrixWorld.clone())
    },
    findings(): DebrisFindings {
      return { fragments: watched.size, longestHanging: longest, hangingAt, crossed: crossers.size, firstCrossing, crossedStill: stillCrossers.size, firstCrossingStill, unshaped: unshaped.size, firstUnshaped, longestOnUnshaped, onUnshapedAt }
    },
  }
}
