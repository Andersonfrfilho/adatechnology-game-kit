// What a piece holds falls when what it lay on is gone: the letters of a mailbox whose box is broken do not stay in the air where the box was (docs/checklist-ajustes.md §0 grupo D).
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CONTENTS_REST_GAP, isCarriedBy } from '../src/contents-release'
import { householdRoom, runFor, stacksOf } from './support/household-room'

const stack = { min: [0, 1.02, 0] as [number, number, number], max: [0.2, 1.05, 0.1] as [number, number, number] }

describe('what carries a stack', () => {
  it('a drawn box under the stack, its top at the stack bottom, carries it', () => {
    expect(isCarriedBy([[-0.1, 0.9, -0.1, 0.3, 1.02, 0.2]], stack)).toBe(true)
  })

  it('a box beside the stack, or one that fell far under it, does not', () => {
    expect(isCarriedBy([[0.5, 0.9, 0, 0.9, 1.02, 0.1]], stack)).toBe(false)
    expect(isCarriedBy([[0, 0, 0, 0.2, 0.25, 0.1]], stack)).toBe(false)
    expect(isCarriedBy([], stack)).toBe(false)
  })

  it('a box that tops out within the gap under the stack carries it, one a hand lower does not', () => {
    expect(isCarriedBy([[0, 0.5, 0, 0.2, stack.min[1] - CONTENTS_REST_GAP + 0.001, 0.1]], stack)).toBe(true)
    expect(isCarriedBy([[0, 0.5, 0, 0.2, stack.min[1] - CONTENTS_REST_GAP - 0.01, 0.1]], stack)).toBe(false)
  })
})

describe('the letters of a mailbox whose box is broken', () => {
  it('stay in the box while it stands, and fall to the ground once its floor is gone', async () => {
    const { room, spawn, items } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === 'mailbox')!)
    const lowest = (): number => Math.min(...stacksOf(piece.root).map((node) => new THREE.Box3().setFromObject(node).min.y))
    const isLetter = (node: THREE.Object3D): boolean => /letter|bill|flyer|postcard/.test((node.userData.contents as { item: string }).item)
    const letters = stacksOf(piece.root).filter(isLetter).length
    expect(letters).toBeGreaterThan(0)
    expect(lowest()).toBeGreaterThan(0.9)
    for (const part of room.world.state(piece.objectId)?.parts ?? []) room.world.hitPart(piece.objectId, part.id, { type: 'blunt', point: [piece.root.position.x, 1.1, piece.root.position.z], energy: 3e7, radius: 1 })
    runFor(room, 5)
    expect(stacksOf(piece.root).filter(isLetter)).toHaveLength(0)
    const loose = room.spawned().filter((object) => object.objectId !== piece.objectId && new THREE.Box3().setFromObject(object.root).min.y < 0.3 && /letter|bill|flyer|postcard/.test(object.itemId))
    expect(loose.length).toBe(letters)
  })
})
