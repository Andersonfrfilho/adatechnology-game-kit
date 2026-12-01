import * as THREE from 'three'
import type { PartSettlement } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import type { PartVis } from '../src/internal'
import { SETTLE_SECONDS, SettlementView } from '../src/settlement'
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
