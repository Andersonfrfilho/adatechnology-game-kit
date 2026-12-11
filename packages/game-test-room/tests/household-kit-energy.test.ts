// No rule of the kit makes energy on a piece of the household that is broken part by part (docs/checklist-ajustes.md §8.8: `goOverIfBalanced` gave a barbecue 0.26 J of a
// fall worth 0.0002 J, and a bed lying in its lowest pose 2.3 J of a fall worth none). The class is every piece of the household: the room's `kit_energy` invariant, which a
// rule over its piece's own fall writes to the log, must not fire on any of them.
import { describe, expect, it } from 'vitest'
import type { TestRoom } from '../src'
import { householdItems, householdRoom, runFor } from './support/household-room'

const STATUS_LOST = new Set(['broken', 'collapsed', 'melted', 'ashes'])
const BLOW = 1500
/** Blows a part takes before it is left as it is (metal does not break), and the most seconds the room is left to settle after each part. */
const MAX_BLOWS = 6
const SETTLE = 0.75

/**
 * Steps the room until every piece in it sleeps again, `SETTLE` seconds at most: a rule over a piece's fall runs only while something falls, so the frames after the room
 * is at rest check nothing. A barbecue is 484 parts (each brick of its brickwork a part of its own), and settling the whole `SETTLE` after each of them stepped 21,780 frames
 * of a room at rest, near the test's limit on a loaded runner.
 */
const settle = (room: TestRoom): void => {
  for (let frame = 0; frame < Math.round(SETTLE * 60); frame++) {
    room.update(1 / 60)
    if (room.renderer.pieces().every((piece) => piece.sleeping)) return
  }
}

const PIECES = (await householdItems()).filter((item) => item.movable !== false)

describe('breaking a piece of the household part by part makes no energy', () => {
  it('the household has movable pieces, a bed among them', () => {
    expect(PIECES.map((item) => item.id)).toContain('bed_single')
  })

  it.each(PIECES.map((item) => item.id))('%s: no rule of the kit gives it more than its own fall', async (id) => {
    const { room, items, spawn } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === id)!)
    const parts = room.world.state(piece.objectId)?.parts.map((part) => part.id) ?? []
    for (const partId of parts) {
      const at = piece.root.position
      for (let blow = 0; blow < MAX_BLOWS; blow++) {
        const state = room.world.part(piece.objectId, partId)
        if (!state || STATUS_LOST.has(state.status)) break
        room.world.hitPart(piece.objectId, partId, { type: 'blunt', point: [at.x, at.y + 0.3, at.z], direction: [0, -0.2, -1], energy: BLOW, radius: 0.1, source: 'test' })
      }
      settle(room)
    }
    runFor(room, 3)
    const made = room.log.entries({ channel: 'check', type: 'fail', objectId: piece.objectId }).filter((entry) => (entry.data as { invariant?: string } | undefined)?.invariant === 'kit_energy')
    expect(made.map((entry) => entry.text)).toEqual([])
  })
})
