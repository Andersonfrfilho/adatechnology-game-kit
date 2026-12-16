/**
 * In third person a left-handed player (`ModuleHost.dominantHand` 'L') holds a tool held by its handle (a pickaxe, a katana, a spear, a bat) in the mirror image of a
 * right-handed one: the tool's place and its long axis on the body, and the two drawn hands on it, are the right-handed ones mirrored across the body's middle plane. The body's arm
 * reach took the left arm for the support one (its elbow, its bend, the chest turned toward it), so a left-handed tool was left with the working hand off its grip, sideways
 * (owner's prints G10-1-improvised_spear-E-3p, G10-1-katana-E-3p, 2026-12-07).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { weaponHandsOf } from '@adatechnology/game-weapons'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createWeaponsTestModule } from '../src'
import { IN_HAND_NODE_NAME, VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

type Side = 'R' | 'L'

/** The tools held by a handle: the tools and the melee weapons (a spear and a bat are held by both hands on the handle although one hand may carry them). */
const tools = [...arsenal.weapons.values()]
  .filter((def) => weaponHandsOf(arsenal, def.id).hands > 0 && (def.action.kind === 'tool' || def.action.kind === 'melee'))
  .map((def) => def.id)
  .filter((id) => !process.env.SIDE_IDS || process.env.SIDE_IDS.split(',').includes(id))

/** How far (m) the left-handed tool and hands may be from the mirror image of the right-handed ones. */
const MIRROR_DISTANCE = 0.04
/** How far (radians) the left-handed tool's axis may turn from the mirror of the right-handed one. */
const MIRROR_ANGLE = (8 * Math.PI) / 180

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Held = { readonly at: THREE.Vector3; readonly axis: THREE.Vector3; readonly hands: Record<Side, THREE.Vector3 | null> }

/** The tool as drawn on the body at rest in third person (the player at the origin facing -z, so the body's right is +x): its model's place and long axis, and the drawn hands. */
const heldOnBody = (id: string, side: Side): Held | null => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, dominantHand: side })
  rooms.push(room)
  room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
  const body = toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }))
  room.setAvatar(body)
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.7, -11])
  room.setTool(id)
  for (let i = 0; i < 90; i++) room.update(1 / 60)
  const node = room.scene.children.find((child) => child.name === IN_HAND_NODE_NAME || child.name === VIEWMODEL_NODE_NAME)
  const model = node?.children.find((child) => child.children.length > 0 || (child as THREE.Mesh).isMesh)
  if (!model) return null
  model.updateWorldMatrix(true, false)
  const player = new THREE.Vector3(...room.playerPosition)
  // its place is where the hand holds it (its handle's mark): a tool lying on its side has its origin on one face, which a tool flipped over for the other hand carries to the other face
  const handle = model.getObjectByName('handle')
  const at = (handle ? handle.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3().setFromMatrixPosition(model.matrixWorld)).sub(player)
  const axis = new THREE.Vector3().setFromMatrixColumn(model.matrixWorld, 0).normalize()
  const hand = (of: Side): THREE.Vector3 | null => {
    const pose = body.reached?.(of)
    return pose ? new THREE.Vector3(...pose.position).sub(player) : null
  }
  return { at, axis, hands: { R: hand('R'), L: hand('L') } }
}

const mirrored = (v: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(-v.x, v.y, v.z)
const cm = (v: THREE.Vector3): string => v.toArray().map((x) => (x * 100).toFixed(1)).join(', ')

describe('third person: a left-handed player holds a tool by its handle in the mirror image of a right-handed one', () => {
  it('the arsenal has them', () => {
    expect(tools).toEqual(expect.arrayContaining(['pickaxe', 'katana', 'improvised_spear', 'baseball_bat']))
  })
  // one case per tool (every tool in one case held the worker past vitest's 60 s RPC)
  it.each(tools)('%s: its place, its long axis and the hands on it are the right-handed ones mirrored', (id) => {
    const wrong: string[] = []
    const right = heldOnBody(id, 'R')
    const left = heldOnBody(id, 'L')
    if (!right || !left) wrong.push(`${id}: nothing drawn`)
    else {
      if (left.at.distanceTo(mirrored(right.at)) > MIRROR_DISTANCE) wrong.push(`${id}: right-handed at ${cm(right.at)}, left-handed at ${cm(left.at)} cm`)
      // the axis of the tool is a line: either way along it
      const angle = Math.min(left.axis.angleTo(mirrored(right.axis)), left.axis.angleTo(mirrored(right.axis).negate()))
      if (angle > MIRROR_ANGLE) wrong.push(`${id}: axis ${right.axis.toArray().map((x) => x.toFixed(2))} right-handed, ${left.axis.toArray().map((x) => x.toFixed(2))} left-handed (${((angle * 180) / Math.PI).toFixed(0)}° off the mirror)`)
      for (const [working, other] of [['R', 'L'], ['L', 'R']] as const) {
        const a = right.hands[working]
        const b = left.hands[other]
        if (a && b && b.distanceTo(mirrored(a)) > MIRROR_DISTANCE) wrong.push(`${id}: right-handed ${working} hand at ${cm(a)}, left-handed ${other} hand at ${cm(b)} cm`)
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  }, 600_000)
})
