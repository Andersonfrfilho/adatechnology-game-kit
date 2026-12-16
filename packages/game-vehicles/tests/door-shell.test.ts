import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '../src'
import { DOOR_SHELL_DEPTH, DOOR_SHELL_MAX_DEPTH, DOOR_SHELL_MIN_DEPTH, doorShell, doorShellEdges, openEdgeCount } from '../src/destructible/door-shell'
import { makeKit } from './helpers/kit'

/** A curved strip of skin, as the cut leaves it: a grid of triangles bulging out across the car, open on all four edges. */
function curvedSkin(side: number): number[] {
  const out: number[] = []
  const at = (i: number, j: number): [number, number, number] => [i * 0.1, j * 0.1, side * (0.9 + 0.03 * Math.sin((j / 6) * Math.PI))]
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 6; j++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      out.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
  return out
}

const visibleMeshesIn = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverseVisible((object: THREE.Object3D) => {
    if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh)
  })
  return meshes
}

/** Every triangle of the meshes, in the frame of `frame`. */
function trianglesOf(meshes: THREE.Mesh[], frame: THREE.Object3D): number[] {
  const inverse = new THREE.Matrix4().copy(frame.matrixWorld).invert()
  const out: number[] = []
  const v = new THREE.Vector3()
  for (const mesh of meshes) {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) out.push(...v.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray())
  }
  return out
}

/** Mean depth across the car (z) of the meshes' corners, in the frame of `frame`. */
function meanAcross(meshes: THREE.Mesh[], frame: THREE.Object3D): number {
  const points = trianglesOf(meshes, frame)
  let sum = 0
  for (let k = 2; k < points.length; k += 3) sum += points[k]!
  return sum / (points.length / 3)
}

describe('a door is a closed volume with depth', () => {
  it('closes an open skin: the fold covers every free edge and the inner panel stands the depth behind it', () => {
    for (const side of [-1, 1]) {
      const skin = curvedSkin(side)
      expect(openEdgeCount(skin)).toBeGreaterThan(0)
      const shell = doorShell({ positions: skin, side })
      expect(openEdgeCount([...skin, ...shell.flange, ...shell.inner])).toBe(0)
      // each triangle moved in by the depth (its corners in reversed order: it faces into the car)
      for (let t = 0; t < skin.length; t += 9) {
        const across = (points: ArrayLike<number>): number => (points[t + 2]! + points[t + 5]! + points[t + 8]!) / 3
        expect(across(skin) - across(shell.inner)).toBeCloseTo(side * DOOR_SHELL_DEPTH, 6)
      }
    }
    expect(DOOR_SHELL_DEPTH).toBeGreaterThanOrEqual(0.08)
    expect(DOOR_SHELL_DEPTH).toBeLessThanOrEqual(0.12)
  })

  it('with the door card the cabin draws, the inner panel is the flat plane behind the card, never closer to the skin than the least depth', () => {
    for (const side of [-1, 1]) {
      const skin = curvedSkin(side)
      // the skin bulges from 0.9 to 0.93 across the car: a card at 0.85 sets the plane there, one at 0.92 is cut short by the least depth
      for (const flat of [0.85, 0.92]) {
        const shell = doorShell({ positions: skin, side, flat })
        expect(openEdgeCount([...skin, ...shell.flange, ...shell.inner])).toBe(0)
        // each triangle of the inner panel is the skin's with its last two corners swapped (it faces into the car)
        for (let t = 0; t < skin.length; t += 9) {
          for (const [to, from] of [[0, 0], [1, 2], [2, 1]] as const) {
            const along = side * skin[t + from * 3 + 2]!
            expect(side * shell.inner[t + to * 3 + 2]!).toBeCloseTo(Math.min(flat, along - DOOR_SHELL_MIN_DEPTH), 6)
          }
        }
      }
    }
  })

  it('every door of a car, once open, is its skin closed by the fold and the inner panel, with no card short of its edge', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_shell', frame: item.root })
    const doors = d.describe().parts.map((part) => part.id).filter((id) => /^door_/.test(id))
    expect(doors.length).toBeGreaterThanOrEqual(2)
    const vehicle = d.vehicle.vehicle as THREE.Object3D
    for (const id of doors) {
      const piv = item.root.getObjectByName(id)!
      piv.rotation.set(0, 0.8, 0)
      piv.rotation.set(0, 0, 0)
      item.root.updateMatrixWorld(true)
      const meshes = visibleMeshesIn(piv)
      const fold = meshes.filter((mesh) => mesh.userData.doorShell === 'fold')
      const inner = meshes.filter((mesh) => mesh.userData.doorShell === 'inner')
      expect([fold.length, inner.length], id).toEqual([1, 1])
      // the skin is what the door took off the body; with the fold and the inner panel it closes, with no edge left open
      const skin = meshes.filter((mesh) => mesh.userData.doorSkin)
      expect(skin.length, id).toBeGreaterThan(0)
      expect(openEdgeCount(trianglesOf([...skin, ...fold, ...inner], vehicle)), id).toBe(0)
      // the inner panel stands behind the skin across the car: the door's depth, or the flat plane of the card the cabin draws in it
      // (the paint on the door also draws small parts that follow it, the handle's base, so the means only frame the depth)
      const depth = Math.abs(meanAcross(skin, vehicle) - meanAcross(inner, vehicle))
      expect(depth, id).toBeGreaterThanOrEqual(DOOR_SHELL_MIN_DEPTH)
      expect(depth, id).toBeLessThanOrEqual(DOOR_SHELL_MAX_DEPTH)
      // the flat card of the old construction (inset from the edge, short of it) is gone from the door
      expect(meshes.filter((mesh) => !mesh.userData.doorShell && mesh.geometry.type === 'BufferGeometry' && (mesh.material as THREE.MeshStandardMaterial).color?.getHexString() === '3b3e42'), id).toEqual([])
    }
  })
})

describe('the weld of a door skin', () => {
  /** The weld as it was first written, cells looked up by their name: the reference the hashed weld must give again, edge for edge and in the same order. */
  const freeEdgesByName = (positions: ArrayLike<number>): number[][] => {
    const WELD = 1e-5
    const cellOf = (v: number): number => Math.round(v / WELD)
    const points: number[] = []
    const cells = new Map<string, number[]>()
    const ids: number[] = []
    for (let i = 0; i < positions.length / 3; i++) {
      const [x, y, z] = [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!]
      let found: number | undefined
      for (let a = -1; a <= 1 && found === undefined; a++)
        for (let b = -1; b <= 1 && found === undefined; b++)
          for (let c = -1; c <= 1 && found === undefined; c++)
            for (const id of cells.get(`${cellOf(x) + a},${cellOf(y) + b},${cellOf(z) + c}`) ?? []) {
              if (Math.abs(points[id * 3]! - x) <= WELD && Math.abs(points[id * 3 + 1]! - y) <= WELD && Math.abs(points[id * 3 + 2]! - z) <= WELD) {
                found = id
                break
              }
            }
      if (found === undefined) {
        found = points.length / 3
        points.push(x, y, z)
        const key = `${cellOf(x)},${cellOf(y)},${cellOf(z)}`
        cells.set(key, [...(cells.get(key) ?? []), found])
      }
      ids.push(found)
    }
    const uses = new Map<string, { count: number; from: number; to: number }>()
    for (let t = 0; t < ids.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = ids[t + k]!
        const b = ids[t + ((k + 1) % 3)]!
        if (a === b) continue
        const key = a < b ? `${a}:${b}` : `${b}:${a}`
        const use = uses.get(key)
        if (use) use.count++
        else uses.set(key, { count: 1, from: a, to: b })
      }
    const corner = (id: number): number[] => [points[id * 3]!, points[id * 3 + 1]!, points[id * 3 + 2]!].map((v) => Math.fround(v))
    return [...uses.values()].filter((use) => use.count === 1).map((use) => [...corner(use.to), ...corner(use.from)])
  }

  it('finds the same free edges, in the same order, as the weld by cell name, with corners a hair apart and across cell borders', () => {
    let seed = 7
    const random = (): number => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (const jitter of [0, 4e-6, 9e-6, 2e-5]) {
      // every corner moved by up to `jitter`: below the weld some corners still meet, above it the skin falls apart into loose triangles
      const skin = curvedSkin(1).map((v) => v + (random() - 0.5) * 2 * jitter)
      const shell = doorShell({ positions: skin, side: 1 })
      const reference = freeEdgesByName(skin)
      expect(shell.freeEdges).toBe(reference.length)
      reference.forEach((edge, i) => expect(Array.from(shell.flange.subarray(i * 18, i * 18 + 6))).toEqual(edge))
    }
  })

  it('gives each welded corner as the skin corner it first met: the skin a hair moved has its welded corners at those corners', () => {
    const skin = curvedSkin(1)
    const edges = doorShellEdges(skin)
    const first = edges.first!
    expect(first.length * 3).toBe(edges.points.length)
    for (let id = 0; id < first.length; id++) for (let k = 0; k < 3; k++) expect(edges.points[id * 3 + k]).toBe(skin[first[id]! * 3 + k])
    // the closed shell of the moved skin, with the points read at the first corners, is the shell worked out on the moved skin
    const moved = skin.map((v) => v + 3e-7)
    const points = new Float64Array(first.length * 3)
    for (let id = 0; id < first.length; id++) for (let k = 0; k < 3; k++) points[id * 3 + k] = moved[first[id]! * 3 + k]!
    const own = doorShell({ positions: moved, side: 1 })
    const reused = doorShell({ positions: moved, side: 1 }, { points, free: edges.free, first })
    expect(Array.from(reused.flange)).toEqual(Array.from(own.flange))
    expect(Array.from(reused.inner)).toEqual(Array.from(own.inner))
  })
})
