// A lid, a flap or a hatch (a leaf that turns about a horizontal axis and swings in the vertical plane) is opened from in front of its handle: the player does not walk into the piece,
// kick it away and chase it. "Cooler: the character walks forward and nothing happens" came from the stand beside the leaf, made for a door turning about a vertical axis, that
// lands on the front corner of a small piece for a lid (docs/checklist-ajustes.md §8.1). The class is every movable piece of the household with such a leaf.
import { describe, expect, it } from 'vitest'
import type { TestableItem } from '@adatechnology/game-contracts'
import { householdItems, householdRoom, leafPartsOf, menuIsOpen, press, runFor } from './support/household-room'

/** The leaves of a piece that turn about a horizontal axis: its `open_*` clips whose last key rotates mostly about x or z. */
const horizontalLeaves = (item: TestableItem): string[] =>
  leafPartsOf(item).filter((part) =>
    (item.animations ?? []).some((clip) => {
      const rotation = clip.keys[clip.keys.length - 1]?.parts?.[part]?.rotation
      return /^open/.test(clip.id) && rotation !== undefined && Math.abs(rotation[1]) < Math.max(Math.abs(rotation[0]), Math.abs(rotation[2]))
    }),
  )

const LIDDED = (await householdItems()).filter((item) => item.movable !== false && horizontalLeaves(item).length > 0)
/** How far a piece may be pushed while its lid is opened by hand, metres. */
const SETTLE = 0.1

describe('a lid is opened from in front of it without kicking the piece away', () => {
  it('the household has movable pieces with a lid, the cooler among them', () => {
    expect(LIDDED.map((item) => item.id)).toContain('cooler')
  })

  it.each(LIDDED.map((item) => item.id))('%s: the hand opens its lid and the piece stays where it stood', async (id) => {
    const { room, items, spawn } = await householdRoom()
    const item = items.find((candidate) => candidate.id === id)!
    const piece = spawn(item)
    const part = horizontalLeaves(item)[0]!
    const before = piece.root.position.clone()
    room.look([before.x, 1.5, before.z + 2], [before.x, 0.3, before.z])
    expect(room.useLeaf(piece.objectId, part)).toBe(true)
    runFor(room, 4)
    expect(room.leafOpening(piece.objectId, part)).toBeGreaterThan(0.95)
    expect(piece.root.position.distanceTo(before)).toBeLessThan(SETTLE)
    expect(room.log.entries({ type: 'kick' })).toHaveLength(0)
  })

  it('E on the lid of the cooler opens it', async () => {
    const { room, items, spawn } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === 'cooler')!)
    const before = piece.root.position.clone()
    room.look([before.x, 1.2, before.z + 1.2], [before.x + 0.2, 0.46, before.z])
    press('KeyE')
    if (menuIsOpen()) press('KeyE')
    runFor(room, 4)
    expect(room.leafOpening(piece.objectId)).toBeGreaterThan(0.95)
    expect(piece.root.position.distanceTo(before)).toBeLessThan(SETTLE)
  })
})
