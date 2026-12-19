/**
 * The blow lands where it is aimed with the tool where the drawn arm holds it (specs/golpe-na-mira-design.md §13, owner's decision 2026-12-17 "Projetar o caminho"): the arm is
 * the only thing that moves, and the tool is the drawn hand with the grip it rests in (`tool = hand · G`, §13.2). At the blow's impact the striking point of that tool is within
 * 25 mm of the aim's line (aimed past the reach: on the line, at the arm's reach) and of the surface it is aimed at. Measured off the drawn hand, not off the model: a tool placed on
 * the aim with the palm off its handle (§13.1) fails it, and so does a palm on the handle with the tool beside the aim. Every family's first weapon, both hands, both cameras, aimed
 * high, level and low.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost, Vec3 } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES, MELEE_GRIPS, meleeFamilyOf } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { strikePointOf } from '../src/fx/strike-point'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** How far (m) the striking point of the tool the drawn hand holds may be off the aim's line, and off the surface it is aimed at (`ON_AIM / 2` of aim-strike). */
const ON_ARM = 0.025
/** Where the eye looks for each aim, from [0, 1.7, 5]. */
const LOOK_AT = { level: [0, 1.7, -11], high: [0, 9, -11], low: [0, -6, -11] } as const
type Look = keyof typeof LOOK_AT
type Camera = 'first' | 'third'

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Struck = { readonly blow: string; readonly off: number; readonly along: number }

const setup = (camera: Camera, hand: 'R' | 'L', look: Look) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  let surface: number | null = null
  const eye = new THREE.Vector3()
  const along = new THREE.Vector3()
  let host: ModuleHost | null = null
  const aimed = (lent: ModuleHost): Vec3 | null => {
    const target = lent.aimTarget?.() ?? null
    if (surface === null || !target) return target
    room.camera.getWorldPosition(eye)
    along.set(...target).sub(eye).normalize()
    return eye.addScaledVector(along, surface).toArray()
  }
  const module = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const attach = module.attach?.bind(module)
  const lend = (lent: ModuleHost): ModuleHost => (host = { ...lent, aimTarget: () => aimed(lent) })
  expect(room.loadModule({ ...module, attach: (lent: ModuleHost) => (attach ? attach(lend(lent)) : () => {}) }).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [...LOOK_AT[look]])
  /** The working hand as drawn, in the world: the 1p view's hand pose, or the 3p rig's hand group. */
  const handWorld = (out: THREE.Matrix4): THREE.Matrix4 => {
    if (camera === 'first') {
      const pose = arms.handPose(hand)
      arms.root.updateMatrixWorld(true)
      return out.compose(pose.position, pose.quaternion, new THREE.Vector3(1, 1, 1)).premultiply(arms.root.matrixWorld)
    }
    const arm = hand === 'R' ? avatar.rig.armR : avatar.rig.armL
    const group = (arm.el as unknown as THREE.Object3D).getObjectByName(`hand_group_${hand}`)!
    avatar.root.updateMatrixWorld(true)
    return out.copy(group.matrixWorld)
  }
  return { room, handWorld, aimTarget: () => host?.aimTarget?.() ?? null, setSurface: (at: number | null) => void (surface = at) }
}

const toolInHand = (room: TestRoom, id: string): THREE.Object3D => {
  const found: THREE.Object3D[] = []
  room.scene.traverse((node) => {
    if (node.name !== 'weapon-in-hand' || !node.visible) return
    const model = node.children.find((child) => child.name === id || child.getObjectByName(id))
    if (model) found.push(model)
  })
  expect(found.length, `${id} is in a hand`).toBe(1)
  return found[0]!
}

/** Each blow of the family at its impact, aimed at the open air and then at a surface where the first left it: the striking point of `hand · G` off the aim's line, and along it. */
const blowsOf = (camera: Camera, hand: 'R' | 'L', id: string, hands: 1 | 2, look: Look): { air: Struck[]; atSurface: Struck[]; surfaces: number[] } => {
  const { room, handWorld, aimTarget, setSurface } = setup(camera, hand, look)
  room.setTool(id)
  expect(room.tool.setHands(hands)).toBe(hands)
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  const def = arsenal.weapons.get(id)!
  const between = def.action.kind === 'melee' ? 60 / def.action.rpm : 0
  const family = meleeFamilyOf(id)!
  const hold = new THREE.Matrix4()
  const drawnTool = new THREE.Matrix4()
  const strikeAll = (surfaceOf: (index: number) => number | null): Struck[] =>
    family.attacks.map((attack, index) => {
      setSurface(surfaceOf(index))
      const model = toolInHand(room, id)
      // G: the tool in the hand it rests in, before the blow
      model.updateWorldMatrix(true, false)
      const grip = handWorld(hold).invert().multiply(model.matrixWorld)
      const point = strikePointOf(THREE, model, attack.with, new THREE.Vector3())
      room.use()
      const impactFrames = Math.round(clipPhases(attack.clip)!.impact * 60)
      for (let frame = 1; frame <= impactFrames; frame++) room.update(1 / 60)
      room.camera.updateMatrixWorld(true)
      const eye = room.camera.getWorldPosition(new THREE.Vector3())
      const target = aimTarget()
      expect(target, 'the host lends the crosshair').not.toBeNull()
      const direction = new THREE.Vector3(...target!).sub(eye).normalize()
      const at = point.applyMatrix4(handWorld(drawnTool).multiply(grip)).sub(eye)
      const along = at.dot(direction)
      const after = Math.max(Math.round(attack.seconds * 60) + 6, Math.ceil(between * 60) + 1) - impactFrames
      for (let frame = 0; frame < after; frame++) room.update(1 / 60)
      return { blow: attack.id, off: at.addScaledVector(direction, -along).length(), along }
    })
  const air = strikeAll(() => null)
  const surfaces = air.map((struck) => struck.along)
  return { air, atSurface: strikeAll((index) => surfaces[index]!), surfaces }
}

const handsOf = (id: string): 1 | 2 => ((MELEE_GRIPS[id]?.hands ?? 'one') === 'two' ? 2 : 1)

describe('the blow lands where it is aimed with the tool where the drawn arm holds it (§13)', () => {
  for (const camera of ['first', 'third'] as const) {
    for (const hand of ['R', 'L'] as const) {
      for (const family of MELEE_FAMILIES) {
        const id = family.weapons[0]!
        for (const look of ['high', 'level', 'low'] as const) {
          it(`${camera} person, ${hand === 'R' ? 'right' : 'left'}-handed, ${id} (${family.id}), aimed ${look}`, () => {
            const { air, atSurface, surfaces } = blowsOf(camera, hand, id, handsOf(id), look)
            for (const { blow, off, along } of air) {
              expect(off, `${id} ${blow}, aimed past its reach: ${(off * 1000).toFixed(0)} mm off the aim's line`).toBeLessThanOrEqual(ON_ARM)
              expect(along, `${id} ${blow}, aimed past its reach: in front of the eye`).toBeGreaterThan(0.2)
            }
            atSurface.forEach(({ blow, off, along }, index) => {
              expect(off, `${id} ${blow}, at a surface: ${(off * 1000).toFixed(0)} mm off the aim's line`).toBeLessThanOrEqual(ON_ARM)
              expect(Math.abs(along - surfaces[index]!), `${id} ${blow}, at a surface: ${((along - surfaces[index]!) * 1000).toFixed(0)} mm from it`).toBeLessThanOrEqual(ON_ARM)
            })
          }, 90000)
        }
      }
    }
  }
})
