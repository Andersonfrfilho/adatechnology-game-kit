// What lies inside an open piece of the household (a carton in the fridge, a letter in the mailbox, a bottle in the cooler) is offered by U and taken by E: the stack the aim
// lands on goes to the hand, and a letter is read in the hand with the read use of the catalogue. A stack behind a shut leaf is not there to take. The class is every
// piece of the household area that draws what it holds, not the fridge or the mailbox alone (docs/checklist-ajustes.md §5 and §8.1).
import { describe, expect, it } from 'vitest'
import type { TestableItem } from '@adatechnology/game-contracts'
import { builtOf, choose, householdItems, householdRoom, listed, leafPartsOf, lookAt, menuIsOpen, offeredStack, openAll, press, runFor, stacksOf } from './support/household-room'

const holding = (item: TestableItem): boolean => stacksOf(builtOf(item)).length > 0
const HOLDING = (await householdItems()).filter(holding)

describe('what is inside an open piece is offered by U and taken by E', () => {
  it('the household has pieces that draw what they hold', async () => {
    expect(HOLDING.length).toBeGreaterThan(10)
  })

  it.each(HOLDING.map((item) => item.id))('%s: U offers to take the stack the aim lands on once it is open, and E takes it to the hand', async (id) => {
    const { room, items, spawn } = await householdRoom()
    const item = items.find((candidate) => candidate.id === id)!
    const piece = spawn(item)
    openAll(room, item, piece.objectId)
    const offered = offeredStack(room, piece.root)
    expect(offered, 'U does not offer to take what is inside').not.toBeNull()
    lookAt(room, offered!.node, offered!.eye)
    press('KeyE')
    // a stack that can also be read asks which: the first choice is taking it
    if (menuIsOpen()) press('KeyE')
    runFor(room, 2)
    expect(offered!.node.parent, 'E left the stack where it was').toBeNull()
    expect(room.log.entries({ type: 'take_contents' })).toHaveLength(1)
    expect(room.throwHeld(), 'the hand does not hold what was taken').toBe(true)
  })

  it('a stack behind a shut door, lid or flap is not offered: what the piece shows from outside is all there is to aim at', async () => {
    const { room, items, spawn } = await householdRoom()
    const shut = ['fridge', 'fridge_compact', 'wardrobe', 'kitchen_cabinet_wall', 'bathroom_cabinet', 'cooler', 'mailbox', 'trash_bin', 'wheelie_bin']
    const failed: string[] = []
    for (const item of items.filter((candidate) => shut.includes(candidate.id))) {
      const piece = spawn(item)
      if (leafPartsOf(item).length === 0) failed.push(`${item.id}: has nothing that shuts`)
      if (offeredStack(room, piece.root)) failed.push(`${item.id}: U offers to take what is behind its shut leaf`)
      expect(room.log.entries({ type: 'take_contents' })).toHaveLength(0)
    }
    expect(failed).toEqual([])
  })

  it('E on a shut piece opens it and does not take what is inside', async () => {
    const { room, items, spawn } = await householdRoom()
    const cooler = items.find((item) => item.id === 'cooler')!
    const piece = spawn(cooler)
    const [stack] = stacksOf(piece.root)
    lookAt(room, stack!)
    press('KeyE')
    if (menuIsOpen()) press('KeyE')
    runFor(room, 4)
    expect(room.log.entries({ type: 'take_contents' })).toHaveLength(0)
  })
})

describe('a letter in the mailbox is read', () => {
  it('U lists reading it beside taking it, and reading takes it to the hand and plays the read use', async () => {
    const { room, items, spawn } = await householdRoom()
    const mailbox = items.find((item) => item.id === 'mailbox')!
    const piece = spawn(mailbox)
    openAll(room, mailbox, piece.objectId)
    const stacks = stacksOf(piece.root)
    expect(stacks.length).toBeGreaterThan(0)
    let read = false
    for (const node of stacks) {
      lookAt(room, node)
      press('KeyU')
      const entries = listed()
      if (!entries.includes('read')) {
        if (menuIsOpen()) press('KeyU')
        continue
      }
      expect(entries.slice(0, 2)).toEqual(['take', 'read'])
      expect(choose('read')).toBe(true)
      read = true
      break
    }
    expect(read, 'no letter of the mailbox offers reading').toBe(true)
    runFor(room, 3)
    expect(room.log.entries({ type: 'take_contents' })).toHaveLength(1)
    expect(room.log.entries({ type: 'use_item' }).map((entry) => entry.data?.use)).toEqual(['read'])
  })

  it('E on a letter asks take or read, taking first', async () => {
    const { room, items, spawn } = await householdRoom()
    const mailbox = items.find((item) => item.id === 'mailbox')!
    const piece = spawn(mailbox)
    openAll(room, mailbox, piece.objectId)
    const letter = stacksOf(piece.root).find((node) => ['letter', 'bill', 'flyer', 'postcard'].includes(node.userData.contents.item))!
    lookAt(room, letter)
    press('KeyE')
    expect(listed().slice(0, 2)).toEqual(['take', 'read'])
    press('KeyE')
    runFor(room, 2)
    expect(room.log.entries({ type: 'take_contents' })).toHaveLength(1)
    expect(room.log.entries({ type: 'use_item' })).toHaveLength(0)
  })
})
