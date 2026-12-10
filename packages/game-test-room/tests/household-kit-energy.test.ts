// No rule of the kit makes energy on a piece of the household that is broken part by part (docs/checklist-ajustes.md §8.8: `goOverIfBalanced` gave a barbecue 0.26 J of a
// fall worth 0.0002 J, and a bed lying in its lowest pose 2.3 J of a fall worth none). The class is every piece of the household: the room's `kit_energy` invariant, which a
// rule over its piece's own fall writes to the log, must not fire on any of them.
import { describe, expect, it } from 'vitest'
import { householdItems, householdRoom, runFor } from './support/household-room'

const STATUS_LOST = new Set(['broken', 'collapsed', 'melted', 'ashes'])
const BLOW = 1500
/** Blows a part takes before it is left as it is (metal does not break), and seconds the piece is left to settle after each part. */
const MAX_BLOWS = 6
const SETTLE = 0.75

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
      runFor(room, SETTLE)
    }
    runFor(room, 3)
    const made = room.log.entries({ channel: 'check', type: 'fail', objectId: piece.objectId }).filter((entry) => (entry.data as { invariant?: string } | undefined)?.invariant === 'kit_energy')
    expect(made.map((entry) => entry.text)).toEqual([])
  })
})
