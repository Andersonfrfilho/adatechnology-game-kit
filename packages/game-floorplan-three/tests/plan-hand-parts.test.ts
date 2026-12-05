import { describe, expect, it } from 'vitest'
import { saunaLayout } from '@adatechnology/game-props3d'

import { PLAN_FURNITURE_HAND_PARTS, PLAN_FURNITURE_WITHOUT_USE, gestureOfHouseTarget } from '../src'
import type { TargetRef } from '../src/kernel-types-systems'
import { houseOf, planOf } from './helpers/houses'

/** The catalogue size of each type the test lays (game-floorplan-residential's catalog). */
const SIZES: Readonly<Record<string, { w: number; d: number; h: number }>> = {
  desk: { w: 1.1, d: 0.6, h: 0.75 },
  office_desk: { w: 1.4, d: 0.7, h: 0.75 },
  office_desk_large: { w: 1.6, d: 0.8, h: 0.75 },
  vanity_table: { w: 1, d: 0.5, h: 0.8 },
  hamper: { w: 0.35, d: 0.3, h: 0.5 },
  water_tank: { w: 1, d: 1, h: 1.8 },
  sauna: { w: 2, d: 2, h: 2.1 },
}

/** A plan with the piece in its yard, square to the axes, its front (+z) to the body. */
function houseWith(type: string) {
  const plan = planOf('casaA', 3)
  const lotItem = plan.items.find((item) => item.outdoor)
  if (!lotItem) throw new Error('the plan has nothing in its yard to copy')
  const size = SIZES[type]
  if (!size) throw new Error(`no size for ${type}`)
  const piece = { ...lotItem, id: `test_${type}`, type, category: type, ...size, ry: 0, y: 0 }
  plan.items.push(piece)
  return { ...houseOf(plan), piece }
}

/** The eye of a body standing in front of the piece and looking at the height of the part it works. */
function eyeFacing(piece: { x: number; z: number; d: number }, height: number) {
  const z = piece.z + piece.d / 2 + 0.55
  return { x: piece.x, y: 1.6, z, floor: 0, yaw: Math.PI, pitch: Math.atan2(height - 1.6, z - piece.z) }
}

describe('the drawers and lids of the plan pieces are worked by hand, with the body pulling them (CLAUDE.md §18)', () => {
  it('each type declared with a hand part has left the list of the types without a use', () => {
    for (const type of Object.keys(PLAN_FURNITURE_HAND_PARTS)) expect(PLAN_FURNITURE_WITHOUT_USE[type], type).toBeUndefined()
  })

  for (const [type, part] of Object.entries(PLAN_FURNITURE_HAND_PARTS)) {
    it(`a ${type} offers its ${part}, the hand pulls it and it opens`, () => {
      const { house, piece } = houseWith(type)
      const size = SIZES[type]!
      // a door is worked at the middle of its leaf, and the sauna's is beside the middle of its front (the doorway `saunaLayout` draws)
      const height = part === 'drawer' ? size.h - 0.12 : part === 'door' ? 0.9 : size.h
      const sideways = part === 'door' ? saunaLayout(size.w, size.d).doorwayX : 0
      // a body steps around the piece until it looks at the part
      const eyes = [0, 0.15, -0.15, 0.3, -0.3].flatMap((dy) => [0, 0.2, -0.2].map((dx) => ({ ...eyeFacing(piece, height + dy), x: piece.x + sideways + dx })))
      const eye = eyes.find((candidate) => (house.target(candidate)?.target as TargetRef | undefined)?.type === part)
      expect(eye, `no eye in front of the ${type} looks at its ${part}`).toBeDefined()
      const ref = house.target(eye!)!.target as TargetRef
      expect(ref.id).toBe(piece.id)
      const worked = gestureOfHouseTarget(ref)
      expect(worked?.gesture).toBe('pull')
      // the hand goes to the part, within the piece's box (a lid on top, a drawer on its front)
      expect(Math.abs(worked!.at[0]! - piece.x)).toBeLessThanOrEqual(size.w / 2 + 0.1)
      expect(Math.abs(worked!.at[2]! - piece.z)).toBeLessThanOrEqual(size.d / 2 + 0.12)
      expect(worked!.at[1]!).toBeLessThanOrEqual(size.h + 0.1)
      const pieces = (ref as TargetRef & { pieces: Array<{ t: number; target: number }> }).pieces
      expect(pieces.length).toBeGreaterThan(0)
      expect(pieces[0]!.t).toBe(0)
      house.interact(eye!)
      for (let i = 0; i < 6; i++) house.update(0.25, 250 * (i + 1))
      expect(pieces[0]!.t).toBe(1)
    })
  }

  it('the lid of a water tank turns with the tank: it is a part inside the tank part, its hinge on the rim', () => {
    const { house, piece } = houseWith('water_tank')
    const tank = house.parts[`tank_${piece.id}`]?.group
    const lid = house.parts[`lid_${piece.id}`]?.group
    expect(tank, 'the tank part').toBeDefined()
    expect(lid, 'the lid part').toBeDefined()
    expect(lid!.parent).toBe(tank)
    lid!.updateWorldMatrix(true, false)
    const hinge = lid!.getWorldPosition(lid!.position.clone())
    // the hinge is on the back of the rim, over the tank and inside its footprint
    expect(Math.hypot(hinge.x - piece.x, hinge.z - piece.z)).toBeLessThanOrEqual(0.5)
    expect(hinge.y).toBeGreaterThan(1.1)
    expect(hinge.y).toBeLessThanOrEqual(1.9)
  })
})
