import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { weaponHandsOf } from '@adatechnology/game-weapons'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createWeaponsTestModule } from '../src'
import { IN_HAND_NODE_NAME, VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { suiteRoomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A left-handed player (`?hand=left`, `ModuleHost.dominantHand` 'L') holds a long tool picked up as an item (a katana, a spear, a pickaxe) in the mirror image of the right-handed
// hold: the tool is on the left of the view in both cameras. The prop that draws the tools the gallery did not model (box-fx) took no `leftHanded` and kept every tool on the right
// (owner's print G10-1-katana-E-1p, 2026-12-07).

type Side = 'R' | 'L'
type View = 'first' | 'third'

/** Every weapon of the arsenal held in the hands (`weaponHandsOf`): the tools picked up as items (katana, spear, pickaxe, shovel...) and the guns. */
const weapons = [...arsenal.weapons.keys()].filter((id) => weaponHandsOf(arsenal, id).hands > 0).filter((id) => !process.env.SIDE_IDS || process.env.SIDE_IDS.split(',').includes(id))
/** A bow is held out by the hand that does not draw: the right-handed archer's bow hand is the left one. */
const heldByTheOtherHand = (id: string): boolean => arsenal.weapons.get(id)?.category === 'bow'

// a room per hand and camera, kept for the weapons of one camera (on a world that outlives the case, `suiteRoomPhysics`) and disposed when the cases move to the other (rooms
// left to the end of the file brought the physics down when they went together)
const rooms = new Map<string, TestRoom>()
const disposeRooms = (): void => {
  for (const room of rooms.values()) room.dispose()
  rooms.clear()
  document.body.replaceChildren()
}
afterAll(disposeRooms)
const roomOf = (side: Side, view: View): TestRoom => {
  const key = `${side}-${view}`
  const known = rooms.get(key)
  if (known) return known
  if ([...rooms.keys()].some((other) => !other.endsWith(`-${view}`))) disposeRooms()
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: suiteRoomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand: side, firstPersonArms: createFirstPersonArms(THREE, {}) })
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.setCameraMode(view)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  rooms.set(key, room)
  return room
}

/**
 * Where the hand that works the tool holds it across the view (m, the camera's x: right positive): the target the tool gives that hand (`handTargets`, the grip it holds, or a bow's
 * riser), whichever presentation draws it (the gallery's model or the prop). The model itself is not mirrored (a bolt handle stays on the right of the rifle, as a left-handed
 * shooter's rifle has it), so its box is not the measure; its grips are.
 */
const gripAcrossView = (room: TestRoom, side: Side): number | null => {
  const drawn = room.scene.children.some((node) => {
    if (node.name !== VIEWMODEL_NODE_NAME && node.name !== IN_HAND_NODE_NAME) return false
    let meshes = 0
    node.traverse((child) => void ((child as THREE.Mesh).isMesh && child.visible && meshes++))
    return meshes > 0
  })
  const grip = room.handState().targets?.[side]?.position
  if (!drawn || !grip) return null
  room.camera.updateMatrixWorld(true)
  return room.camera.worldToLocal(new THREE.Vector3(grip[0], grip[1], grip[2])).x
}

/** How far (m) the left-handed tool may be from the mirror image of the right-handed one, across the view. */
const MIRROR_TOLERANCE = 0.03
/** Nearer the middle of the view than this (m), a tool is worked from behind it (a gun on its tripod by its two spade grips), on neither side. */
const IN_THE_MIDDLE = 0.1

const settledAcrossView = (weapon: string, side: Side, view: View): number | null => {
  const room = roomOf(side, view)
  room.setTool(weapon)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  return gripAcrossView(room, side)
}

describe('a left-handed player holds a tool in the mirror image of a right-handed one', () => {
  it('the arsenal has them', () => expect(weapons.length).toBeGreaterThan(100))
  // one case per weapon (the whole arsenal in one case held the worker past vitest's 60 s RPC)
  it.each((['first', 'third'] as const).flatMap((view) => weapons.map((weapon) => [view, weapon] as const)))('%s person: %s in the hands is on the side of the hand that works it, the left-handed one mirrored', (view, weapon) => {
    const wrong: string[] = []
    const right = settledAcrossView(weapon, 'R', view)
    const left = settledAcrossView(weapon, 'L', view)
    if (right === null || left === null) wrong.push(`${weapon}: nothing drawn`)
    else {
      const cm = (x: number): string => `${(x * 100).toFixed(1)} cm`
      if (Math.abs(left + right) > MIRROR_TOLERANCE) wrong.push(`${weapon}: right-handed ${cm(right)}, left-handed ${cm(left)} (not its mirror)`)
      // a gun on its tripod is worked from behind it, in the middle; anything else is held on the side of the hand on its grip (a bow is held out by the other hand)
      if (Math.abs(right) > IN_THE_MIDDLE && (right > 0) === heldByTheOtherHand(weapon)) wrong.push(`${weapon}: right-handed on the wrong side, ${cm(right)}`)
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  }, 600_000)
})
