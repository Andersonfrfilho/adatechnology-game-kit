import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HOLD_PART_TAG } from '@adatechnology/game-contracts'

import { createPieceLift } from '../src/piece-lift'

// A piece asleep has its root's matrix frozen by the destruction renderer (`matrixAutoUpdate = false`): the lift turned the root back to measure the piece in its own frame and
// read the frame it lay in. A broom taken lying on the floor was held by the axis of its lying box, flat beside the body (owner's report G10-1, 2026-12-07); stood up, it held right.

/** A broom: a 1.3 m handle (the bar a hand holds, `HOLD_PART_TAG`) on a 30 cm head. */
const broom = (): { objectId: string; root: THREE.Group; mass: number } => {
  const root = new THREE.Group()
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.06))
  head.position.set(0, 0.05, 0)
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 8))
  handle.position.set(0, 0.7, 0)
  handle.userData[HOLD_PART_TAG] = true
  root.add(head, handle)
  return { objectId: 'broom', root, mass: 0.6 }
}

/** What the lift measures of the piece in its own frame. */
const measured = (piece: ReturnType<typeof broom>) => {
  const lift = createPieceLift(THREE, 60)
  const centre = new THREE.Vector3()
  const size = new THREE.Vector3()
  lift.measure(piece, centre, size)
  const round = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 1000) / 1000 + 0)
  return {
    centre: round(centre.toArray()),
    size: round(size.toArray()),
    bar: lift.bar(piece, centre, HOLD_PART_TAG),
    tips: lift.tips(piece, centre).map(round),
    sections: lift.sections(piece, centre),
  }
}

describe('the lift measures a piece in its own frame however it lies', () => {
  it('a broom lying asleep (its root frozen, turned a quarter onto its side) measures as the broom standing', () => {
    const standing = broom()
    standing.root.updateMatrixWorld(true)
    const lying = broom()
    lying.root.position.set(0.4, 0.03, -1)
    lying.root.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
    // as `DestructionRenderer` leaves the root of a piece asleep
    lying.root.updateMatrix()
    lying.root.matrixAutoUpdate = false
    lying.root.updateMatrixWorld(true)
    const turned = lying.root.matrixWorld.clone()
    const expected = measured(standing)
    const got = measured(lying)
    expect(got.size).toEqual(expected.size)
    expect(got.centre).toEqual(expected.centre)
    expect(got.bar?.direction.map((value) => Math.round(Math.abs(value) * 1000) / 1000)).toEqual(expected.bar?.direction.map((value) => Math.round(Math.abs(value) * 1000) / 1000))
    expect(got.tips).toEqual(expected.tips)
    expect(got.sections).toEqual(expected.sections)
    // and the piece lies as it lay
    expect(lying.root.matrixWorld.equals(turned)).toBe(true)
  })
})
