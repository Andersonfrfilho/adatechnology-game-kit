import * as THREE from 'three'
import type { PartSettlement } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import type { PartVis } from '../src/internal'
import { SETTLE_SECONDS, SettlementView, STRAIGHTEN_SECONDS } from '../src/settlement'
import type { Visuals } from '../src/visual'

/**
 * A part goes down for two reasons that have nothing to do with each other: the ground under it went down (`PartState.settlement`) and the frame it is of gave on the
 * feet it had left (`AssemblyFlex.settlement`, spec 023). Both were kept in the one line of the part, so furniture on ground that had gone down lost the ground's line
 * the moment it lost a foot: it was drawn back up by what the ground had taken it down.
 */
describe('what the ground took a part down by and what its frame sagged by are drawn one over the other', () => {
  it('a part 3 cm down with the ground that then sags 4 cm is drawn 7 cm down', () => {
    // a point of the part's mesh, and how far down it has been drawn
    const point = new THREE.Vector3(0.5, 0.7, 0)
    let down = 0
    const visuals = {
      sink: (_mesh: unknown, dropAt: (world: THREE.Vector3) => number): boolean => {
        down += dropAt(point)
        return true
      },
      commit: (): void => {},
    } as unknown as Visuals
    const view = new SettlementView(THREE, visuals)
    const pv = { id: 'top', gone: 'none', meshes: [{}] } as unknown as PartVis
    const root = new THREE.Object3D()
    const line = (drop: number): PartSettlement => ({ from: [0, 0.7, 0], to: [1, 0.7, 0], drop: [drop, drop] })

    view.follow(root, [[pv, line(0.03)]])
    view.update(SETTLE_SECONDS)
    expect(down).toBeCloseTo(0.03, 9)

    view.follow(root, [[pv, line(0.04)]], 'sagged')
    view.update(SETTLE_SECONDS)
    expect(down).toBeCloseTo(0.07, 9)

    // the ground goes down further while the sag stays: only the ground's share is drawn again
    view.follow(root, [[pv, line(0.05)]])
    view.update(SETTLE_SECONDS)
    expect(down).toBeCloseTo(0.09, 9)
    expect(view.count).toBe(0)
  })
})

/** A board 2 m long drawn by its corners, in the frame of `root`: the least of `Visuals` that `SettlementView` moves and measures it by. */
const boardOf = (root: THREE.Object3D): { view: SettlementView; pv: PartVis; corners: THREE.Vector3[] } => {
  const box = new THREE.Box3(new THREE.Vector3(-1, 0.7, -0.2), new THREE.Vector3(1, 0.72, 0.2))
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 0.72 : 0.7, i & 4 ? 0.2 : -0.2))
  const visuals = {
    sink: (_mesh: unknown, dropAt: (world: THREE.Vector3) => number, _write: boolean, toward = new THREE.Vector3(0, -1, 0)): boolean => {
      const down = toward.clone().transformDirection(root.matrixWorld.clone().invert())
      for (const corner of corners) corner.addScaledVector(down, dropAt(corner.clone().applyMatrix4(root.matrixWorld)))
      return true
    },
    commit: (): void => {},
    shown: (): boolean => true,
    localBox: (_mesh: unknown, out: THREE.Box3): THREE.Box3 => out.copy(box),
  } as unknown as Visuals
  return { view: new SettlementView(THREE, visuals), pv: { id: 'top', gone: 'none', meshes: [{ mesh: root }] } as unknown as PartVis, corners }
}

describe('a sag released', () => {
  const line: PartSettlement = { from: [-1, 0.71, 0], to: [1, 0.71, 0], drop: [0, 0.1, 0.2] }

  it('of a piece that leaned since it sagged leaves its board as it was built, to the last bit of its own shape', () => {
    const root = new THREE.Object3D()
    const { view, pv, corners } = boardOf(root)
    const built = corners.map((corner) => corner.clone())
    view.follow(root, [[pv, line]], 'sagged')
    view.update(SETTLE_SECONDS)
    root.rotation.set(0.3, 0, 0.2)
    root.updateMatrixWorld(true)
    expect(view.release(root, [pv], 'sagged', true)).not.toBeNull()
    corners.forEach((corner, i) => expect(corner.distanceTo(built[i]!)).toBeLessThan(1e-9))
    expect(pv.sagged).toBeUndefined()
  })

  it('lies where it was drawn, and what bend is left goes over a quarter of a second', () => {
    const root = new THREE.Object3D()
    const { view, pv, corners } = boardOf(root)
    const built = corners.map((corner) => corner.clone())
    view.follow(root, [[pv, line]], 'sagged')
    view.update(SETTLE_SECONDS)
    const drawn = corners.map((corner) => corner.clone())
    const released = view.release(root, [pv], 'sagged', true)!
    // 20 cm down over 2 m: the corners lie within the 1 cm the turn shortens the board by, where building it again put them 20 cm up
    corners.forEach((corner, i) => expect(corner.clone().applyMatrix4(released.lie).distanceTo(drawn[i]!)).toBeLessThan(0.01))
    released.bend()
    expect(view.count).toBe(1)
    view.update(STRAIGHTEN_SECONDS)
    expect(view.count).toBe(0)
    corners.forEach((corner, i) => expect(corner.distanceTo(built[i]!)).toBeLessThan(1e-9))
  })
})
