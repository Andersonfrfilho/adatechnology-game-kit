import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const LEFT = 0
/** How far (m) a corner may be inside a face or the floor and still count as touching it: the margin a shard turned to fit keeps from each side is 0.2 mm. */
const TOLERANCE = 1e-4

type Size = readonly [number, number, number]
/** A slot between two standing faces (x = LEFT facing right, x = right facing left) over a floor at y = 0; `rightStands` false takes the right face away. */
function makeSlot(width: number): { system: FragmentSystem; scene: THREE.Scene; state: { rightStands: boolean } } {
  const state = { rightStands: true }
  const right = LEFT + width
  const sweep: FragmentSystemOptions['sweep'] = (from, d, distance) => {
    if (d[0] < 0) {
      const t = (LEFT - from[0]) / d[0]
      return t < 0 || t > distance ? null : { point: [LEFT, from[1] + d[1] * t, from[2] + d[2] * t], normal: [1, 0, 0] }
    }
    if (d[0] > 0 && state.rightStands) {
      const t = (right - from[0]) / d[0]
      return t < 0 || t > distance ? null : { point: [right, from[1] + d[1] * t, from[2] + d[2] * t], normal: [-1, 0, 0] }
    }
    return null
  }
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, sweep, life: 0 } as unknown as FragmentSystemOptions)
  return { system, scene, state }
}

/** The eight corners of the shard's box in the world. */
function cornersOf(mesh: THREE.Mesh): THREE.Vector3[] {
  mesh.updateMatrixWorld(true)
  return Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(mesh.matrixWorld))
}

const isAsleep = (mesh: THREE.Mesh): boolean => !mesh.matrixAutoUpdate

/** A shard turned `tilt` rad about z, in the middle of the slot a little above the floor, going at the left face. */
function dropInto(slot: ReturnType<typeof makeSlot>, size: Size, tilt: number, width: number): THREE.Mesh {
  const look = slot.system.materialFor('paper', 0xf0ece0, false)
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt)
  const reach = Math.max(...size)
  return slot.system.spawn(
    { id: 'shard', shape: 'slab', center: [LEFT + width * 0.6, reach + 0.1, 0], rotation: turn.toArray(), velocity: [-0.4, -0.2, 0], angularVelocity: [0, 0, 0], size: [...size], material: 'paper', mass: 0.01 } as never,
    look, 'home', 100,
  ) as THREE.Mesh
}

const SIZES: ReadonlyArray<readonly [string, Size]> = [
  ['a chip', [0.008, 0.006, 0.007]],
  ['a sheet of a book', [0.079, 0.003, 0.106]],
  ['a board', [0.3, 0.018, 0.12]],
  ['a plank', [0.6, 0.04, 0.2]],
]
const TILTS = [0, 0.47, 1.1, Math.PI / 2]

/** The least thickness (m) a fragment is given however thin it was drawn (`SHEET_MIN_HALF` of the fragment system, twice): a gap narrower than that is no gap it can lie across. */
const LEAST_THICKNESS = 0.005

/** The gaps: a hair over what the shard is thick (one it can just lie across), then shares of its longest side, from narrower than it is long to wider. */
const gapsOf = (size: Size): number[] => {
  const thin = Math.max(Math.min(...size), LEAST_THICKNESS)
  const long = Math.max(...size)
  return [thin + 0.002, 0.3 * long, 0.55 * long, 1.5 * long, 4 * long].filter((gap, i, all) => gap >= thin + 0.002 && all.indexOf(gap) === i)
}

describe('a shard that comes to rest in a gap', () => {
  for (const [name, size] of SIZES) {
    for (const tilt of TILTS) {
      it(`${name}, turned ${tilt.toFixed(2)} rad: no corner of it sleeps inside a face or the floor, whatever the gap`, () => {
        for (const width of gapsOf(size)) {
          const slot = makeSlot(width)
          const shard = dropInto(slot, size, tilt, width)
          for (let t = 0; t < 8; t += STEP) slot.system.update(STEP)
          const where = `gap ${(width * 1000).toFixed(1)} mm`
          expect(isAsleep(shard), `${where}: it came to rest`).toBe(true)
          for (const corner of cornersOf(shard)) {
            expect(corner.x, `${where}: a corner in the left face`).toBeGreaterThanOrEqual(LEFT - TOLERANCE)
            expect(corner.x, `${where}: a corner in the right face`).toBeLessThanOrEqual(LEFT + width + TOLERANCE)
            expect(corner.y, `${where}: a corner in the floor`).toBeGreaterThanOrEqual(-TOLERANCE)
          }
        }
      })
    }
  }

  it('wedged between two sides that stop holding it on one, it comes down to what is under it and lies there outside the side that is left', () => {
    const size: Size = [0.079, 0.003, 0.106]
    const width = 0.044
    const slot = makeSlot(width)
    const shard = dropInto(slot, size, 0, width)
    for (let t = 0; t < 4; t += STEP) slot.system.update(STEP)
    expect(isAsleep(shard)).toBe(true)
    const heldAt = shard.position.y
    slot.state.rightStands = false
    for (let t = 0; t < 6; t += STEP) slot.system.update(STEP)
    expect(isAsleep(shard)).toBe(true)
    expect(shard.position.y).toBeLessThan(heldAt - 0.01)
    for (const corner of cornersOf(shard)) {
      expect(corner.x).toBeGreaterThanOrEqual(LEFT - TOLERANCE)
      expect(corner.y).toBeGreaterThanOrEqual(-TOLERANCE)
    }
  })
})
