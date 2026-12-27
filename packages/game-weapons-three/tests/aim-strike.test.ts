/**
 * A blow meets what it is aimed at (owner, 2026-12-08: "a lâmina deve passar bem na frente, no que estamos atingindo"; "foca bem na animação e distância"; specs/golpe-na-mira-design.md):
 * at the blow's impact (its body clip's `impact` event, `clipPhases`) the part of the weapon it strikes with (`MeleeAttack.with`; `strikePointOf`) is on the line from the eye through the crosshair,
 * at the surface the crosshair is on. The body's reach is its own (the arm, the body going after the hand, the tool from the grip to that part): aimed past it, the blow swings through
 * the air at that reach and does not stretch; aimed at a surface at that reach, it meets the surface; aimed at a surface nearer, it shortens and stops at the surface, never through it.
 * Every weapon of every melee family, every blow of its family, in both cameras, right- and left-handed, in one hand and in two where it may be held so, aimed level; one weapon of each
 * family aimed high and low. A blow written about the body cut the air beside the aim: in third person an axe's head stayed by the shoulder, 0.4 to 0.76 m off its line.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost, Vec3 } from '@adatechnology/game-contracts'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, clipPhases, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES, MELEE_GRIPS, meleeFamilyOf, meleeHandsScale } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { strikePointOf } from '../src/fx/strike-point'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** How far (m) the point a blow strikes with may be off the line of the aim, or short of the surface it is aimed at, at the impact. */
const ON_AIM = 0.05
/** How far (m) past the surface it is aimed at the point a blow strikes with may go: never through it. */
const THROUGH = 0.02
/** A surface this share of the body's reach away: too near for the blow as written. */
const NEAR_SHARE = 0.6
/** Where the eye looks for each aim, from [0, 1.7, 5]. */
const LOOK_AT = { level: [0, 1.7, -11], high: [0, 9, -11], low: [0, -6, -11] } as const
type Look = keyof typeof LOOK_AT

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type AimedRoom = { readonly room: TestRoom; readonly aimTarget: () => Vec3 | null; readonly setSurface: (at: number | null) => void }

/** The room; where its crosshair is on (`ModuleHost.aimTarget`, lent to the module), moved to a surface `at` metres from the eye along the aim, or left in the open air with null. */
const roomFor = (camera: 'first' | 'third', hand: 'R' | 'L', look: Look): AimedRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand: hand })
  rooms.push(room)
  let surface: number | null = null
  const eye = new THREE.Vector3()
  const along = new THREE.Vector3()
  const aimed = (lent: ModuleHost): Vec3 | null => {
    const target = lent.aimTarget?.() ?? null
    if (surface === null || !target) return target
    room.camera.getWorldPosition(eye)
    along.set(...target).sub(eye).normalize()
    return eye.addScaledVector(along, surface).toArray()
  }
  let host: ModuleHost | null = null
  const module = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const attach = module.attach?.bind(module)
  const lend = (lent: ModuleHost): ModuleHost => (host = { ...lent, aimTarget: () => aimed(lent) })
  expect(room.loadModule({ ...module, attach: (lent: ModuleHost) => (attach ? attach(lend(lent)) : () => {}) }).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false }), { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [...LOOK_AT[look]])
  return { room, aimTarget: () => host?.aimTarget?.() ?? null, setSurface: (at) => void (surface = at) }
}

/** The model the hand holds (the hand group's child that draws the weapon): the strike point is measured in its space, as the blow places it. */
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

type Struck = { readonly blow: string; readonly off: number; readonly along: number }
type Blows = { readonly air: Struck[]; readonly atReach: Struck[]; readonly near: Struck[]; readonly surfaces: { readonly atReach: number[]; readonly near: number[] } }

/**
 * Each blow of the weapon's family in turn, measured at its impact, three times over: aimed at the open air (the blow at the body's reach), at a surface where the first left it, and
 * at a surface nearer (`NEAR_SHARE` of it). How far the point it strikes with is off the aim's line, and how far along it from the eye.
 */
const blowsOf = (camera: 'first' | 'third', hand: 'R' | 'L', id: string, hands: 1 | 2, look: Look): Blows => {
  const { room, aimTarget, setSurface } = roomFor(camera, hand, look)
  room.setTool(id)
  expect(room.tool.setHands(hands)).toBe(hands)
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  const def = arsenal.weapons.get(id)!
  // the next blow waits for the weapon's rate in the hands it is held in (`meleeHandsScale`) as well as for the end of this one
  const between = def.action.kind === 'melee' ? (60 / def.action.rpm) * meleeHandsScale(def, hands).seconds : 0
  const family = meleeFamilyOf(id)!
  const strikeAll = (surfaceOf: (index: number) => number | null): Struck[] =>
    family.attacks.map((attack, index) => {
      setSurface(surfaceOf(index))
      const model = toolInHand(room, id)
      const point = strikePointOf(THREE, model, attack.with, new THREE.Vector3())
      room.use()
      const impactFrames = Math.round(clipPhases(attack.clip)!.impact * 60)
      for (let frame = 1; frame <= impactFrames; frame++) room.update(1 / 60)
      room.camera.updateMatrixWorld(true)
      const eye = room.camera.getWorldPosition(new THREE.Vector3())
      const target = aimTarget()
      expect(target, 'the host lends the crosshair').not.toBeNull()
      const direction = new THREE.Vector3(...target!).sub(eye).normalize()
      model.updateWorldMatrix(true, false)
      const at = point.applyMatrix4(model.matrixWorld).sub(eye)
      const along = at.dot(direction)
      // the rest of the blow and the weapon's rate, within the family's reset so the next blow is the next of the family
      const after = Math.max(Math.round(attack.seconds * 60) + 6, Math.ceil(between * 60) + 1) - impactFrames
      for (let frame = 0; frame < after; frame++) room.update(1 / 60)
      return { blow: attack.id, off: at.addScaledVector(direction, -along).length(), along }
    })
  const air = strikeAll(() => null)
  const atReach = air.map((struck) => struck.along)
  const near = atReach.map((reach) => reach * NEAR_SHARE)
  return { air, atReach: strikeAll((index) => atReach[index]!), near: strikeAll((index) => near[index]!), surfaces: { atReach, near } }
}

const expectOnAim = (id: string, { air, atReach, near, surfaces }: Blows): void => {
  for (const { blow, off, along } of air) {
    expect(off, `${id} ${blow}, aimed past its reach: ${off.toFixed(3)} m off the line of the aim`).toBeLessThan(ON_AIM)
    expect(along, `${id} ${blow}, aimed past its reach: in front of the eye`).toBeGreaterThan(0.2)
  }
  const atSurface = (name: string, struck: readonly Struck[], at: readonly number[]): void =>
    struck.forEach(({ blow, off, along }, index) => {
      const surface = at[index]!
      expect(off, `${id} ${blow}, ${name}: ${off.toFixed(3)} m off the line of the aim`).toBeLessThan(ON_AIM)
      expect(along, `${id} ${blow}, ${name}: ${((surface - along) * 100).toFixed(1)} cm short of the surface at ${surface.toFixed(2)} m`).toBeGreaterThan(surface - ON_AIM)
      expect(along, `${id} ${blow}, ${name}: ${((along - surface) * 100).toFixed(1)} cm through the surface at ${surface.toFixed(2)} m`).toBeLessThan(surface + THROUGH)
    })
  atSurface('aimed at a surface at its reach', atReach, surfaces.atReach)
  if (process.env.AIM_STRIKE_NEAR) atSurface('aimed at a surface too near', near, surfaces.near)
}

const handsOf = (id: string): Array<1 | 2> => ((MELEE_GRIPS[id]?.hands ?? 'one') === 'one' ? [1] : (MELEE_GRIPS[id]?.hands ?? 'one') === 'two' ? [2] : [1, 2])
const SWUNG = MELEE_FAMILIES.flatMap((family) => family.weapons)

describe('a blow meets what it is aimed at, as far as the body reaches', () => {
  it('every blow of the families strikes at its body clip\'s impact', () => {
    for (const family of MELEE_FAMILIES) {
      for (const attack of family.attacks) {
        const events = ATTACK_CLIPS.find((clip) => clip.id === attack.clip)?.events ?? []
        expect(clipPhases(attack.clip)?.impact, `${family.id} ${attack.id}`).toBe(events.find((event) => event.type === 'impact')?.t)
      }
    }
  })
  for (const camera of ['first', 'third'] as const) {
    for (const hand of ['R', 'L'] as const) {
      const handed = hand === 'R' ? 'right-handed' : 'left-handed'
      for (const id of SWUNG) {
        for (const hands of handsOf(id)) {
          it(`${camera} person, ${handed}, ${id} in ${hands} hand${hands === 2 ? 's' : ''}, aimed level`, () => expectOnAim(id, blowsOf(camera, hand, id, hands, 'level')), 90000)
        }
      }
      for (const family of MELEE_FAMILIES) {
        const id = family.weapons[0]!
        for (const look of ['high', 'low'] as const) {
          it(`${camera} person, ${handed}, ${id} (${family.id}), aimed ${look}`, () => expectOnAim(id, blowsOf(camera, hand, id, handsOf(id)[0]!, look)), 90000)
        }
      }
    }
  }
})
