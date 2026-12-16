import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildToolClips } from '../src/animation/clip-set'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import type { BodyId, Layer } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import { createWeaponsTestModule } from '../src'
import { feedSourceOf, feedTimesOf } from '../src/fx/reload-feed'
import { arsenal, disposeRooms, keyR, setupWithBody, step, stubRenderer } from './support/reload-room'

afterEach(disposeRooms)

// A reload takes what it loads from a real place of the body (a pouch of the vest or the belt), carries it to the gun, and the old magazine falls: measured on the hand targets
// the room lends the arms and on the weapon's meshes, never on the drawn arm.

type Source = { readonly hand: 'L' | 'R'; readonly slot: string }
/** What each family of the catalogue is reloaded from (the owner's choice, 2026-11-30): long-gun magazines from the vest, pistol magazines, loaders and shells from the belt, the heavy loads from the dump bag. */
const SOURCE_BY_FAMILY: Readonly<Record<string, Source>> = {
  pistol: { hand: 'L', slot: 'pouchBelt' },
  rifle: { hand: 'L', slot: 'pouchChest' },
  p90: { hand: 'L', slot: 'pouchChest' },
  boltmag: { hand: 'L', slot: 'pouchChest' },
  revolver: { hand: 'L', slot: 'pouchBelt' },
  cylinder: { hand: 'R', slot: 'pouchBelt' },
  bolt: { hand: 'R', slot: 'pouchBelt' },
  semiint: { hand: 'R', slot: 'pouchBelt' },
  pump: { hand: 'R', slot: 'pouchBelt' },
  semi12: { hand: 'R', slot: 'pouchBelt' },
  lever: { hand: 'R', slot: 'pouchBelt' },
  break: { hand: 'R', slot: 'pouchBelt' },
  belt: { hand: 'L', slot: 'pouchBag' },
  rocket: { hand: 'L', slot: 'pouchBag' },
  flame: { hand: 'L', slot: 'pouchBag' },
  bow: { hand: 'R', slot: 'quiver' },
}
const SOURCE_BY_WEAPON: Readonly<Record<string, Source>> = {}
const REACH = 0.06

type Entry = { id: string; family: string; hasMag: boolean }
const entries: Entry[] = [...arsenal.weapons.values()]
  .filter((def) => hasWeaponModel(def.id))
  .flatMap((def) => {
    const model = buildWeaponModelById(THREE, def.id)!
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'rifle', reloadFamily: undefined })
    return clips.reload || clips.feed ? [{ id: def.id, family: model.parts.family, hasMag: !!model.parts.mag }] : []
  })

type Trip = { overhead: number; reached: number | null; closest: number; carriedFrames: number; carriedAway: number; carriedGoneAt: number | null; magazinesFallen: number; slotFound: boolean }

/** Empties the weapon, reloads and watches the hand that goes for the load: how close it comes to the pouch, and what it carries. */
function watchReload(id: string, view: 'first' | 'third', source: Source): Trip {
  const { room, last, slotAt } = setupWithBody(view)
  room.setTool(id)
  step(room, 40)
  for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
    room.use()
    step(room, 6)
  }
  step(room, 90)
  const trip: Trip = { overhead: -Infinity, reached: null, closest: Infinity, carriedFrames: 0, carriedAway: 0, carriedGoneAt: null, magazinesFallen: 0, slotFound: slotAt(source.slot) !== null }
  keyR()
  const viewmodel = (): THREE.Object3D | undefined => room.scene.getObjectByName('weapon-viewmodel')
  let frame = 0
  let started = false
  for (; frame < 60 * 14; frame++) {
    room.update(1 / 60)
    if (room.tool.reloading) started = true
    else if (started && trip.reached !== null && frame > 30) break
    const pouch = slotAt(source.slot)
    const target = last().targets?.[source.hand]
    if (pouch && target) {
      const away = pouch.distanceTo(new THREE.Vector3(...target.position))
      trip.closest = Math.min(trip.closest, away)
      if (trip.reached === null && away < REACH) trip.reached = frame
    }
    const gun = viewmodel()
    if (gun && target) trip.overhead = Math.max(trip.overhead, target.position[1] - new THREE.Box3().setFromObject(gun).max.y)
    const carried = gun?.getObjectByName('reload-carried')
    if (carried && target) {
      trip.carriedFrames++
      // how far the hand is from the item it carries (its nearest point: a hand holds a long arrow by one end, a magazine by its body)
      trip.carriedAway = Math.max(trip.carriedAway, new THREE.Box3().setFromObject(carried).distanceToPoint(new THREE.Vector3(...target.position)))
    } else if (trip.carriedFrames > 0 && trip.carriedGoneAt === null) trip.carriedGoneAt = frame
  }
  return trip
}

describe('every reload takes what it loads from a place of the body', () => {
  it('the catalogue has the weapons', () => expect(entries.length).toBeGreaterThan(100))

  // a flamethrower burns its fuel for minutes before the tank is empty: the room cannot be driven to its reload in a test, so its trip is read off the clip
  it.each(entries.filter((entry) => entry.family === 'flame').map((entry) => entry.id))('%s: the refuelling clip sends the hand to the dump bag', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'rifle', reloadFamily: undefined })
    expect(feedTimesOf(clips.reload!)).not.toBeNull()
    expect(feedSourceOf(model, id)?.slot).toBe('pouchBag')
  })

  it.each(entries.filter((entry) => entry.family !== 'flame').map((entry) => [entry.id, entry.family] as const))('%s (%s): the hand goes to the pouch of the body, then to the gun, carrying what the pouch held', (id, family) => {
    const source = SOURCE_BY_WEAPON[id] ?? SOURCE_BY_FAMILY[family]
    expect(source, `a source for the family ${family}`).toBeDefined()
    const trip = watchReload(id, 'third', source!)
    expect(trip.slotFound, `the body has the place ${source!.slot}`).toBe(true)
    expect(trip.reached, `the ${source!.hand} hand reaches ${source!.slot} (closest ${trip.closest.toFixed(3)} m)`).not.toBeNull()
    expect(trip.carriedFrames, 'the item is seen in the hand on the way').toBeGreaterThan(2)
    expect(trip.carriedAway, 'the item rides the hand').toBeLessThan(0.2)
    expect(trip.carriedGoneAt, 'the hand put it in').not.toBeNull()
    expect(trip.overhead, 'the hand never goes up over the gun').toBeLessThan(0.2)
  })
})


describe('the pouches sit where the gear is worn', () => {
  it('the belt pouch is on the supporting hand\'s side below the chest row, which is on the front of the vest', () => {
    const { slotAt } = setupWithBody('third')
    const belt = slotAt('pouchBelt')!
    const chest = slotAt('pouchChest')!
    const bag = slotAt('pouchBag')!
    expect(belt.y).toBeLessThan(chest.y - 0.1)
    expect(chest.y).toBeGreaterThan(1.0)
    expect(chest.y).toBeLessThan(1.3)
    expect(belt.y).toBeGreaterThan(0.75)
    expect(belt.y).toBeLessThan(1.0)
    expect(bag.y).toBeLessThan(1.0)
  })
})

describe('what each kind of weapon takes from the body', () => {
  it('a pistol: the supporting hand takes the magazine from the belt pouch, in either view', () => {
    for (const view of ['first', 'third'] as const) {
      const trip = watchReload('glock_17', view, { hand: 'L', slot: 'pouchBelt' })
      expect(trip.reached, `${view}: closest ${trip.closest.toFixed(3)}`).not.toBeNull()
    }
  })

  it('a rifle: the supporting hand takes the magazine from the vest, in either view', () => {
    for (const view of ['first', 'third'] as const) {
      const trip = watchReload('ak_47', view, { hand: 'L', slot: 'pouchChest' })
      expect(trip.reached, `${view}: closest ${trip.closest.toFixed(3)}`).not.toBeNull()
    }
  })

  it('the P90, whose magazine lies on top: the new one is carried over the gun', () => {
    const trip = watchReload('fn_p90', 'third', { hand: 'L', slot: 'pouchChest' })
    expect(trip.reached).not.toBeNull()
    expect(trip.carriedFrames).toBeGreaterThan(2)
  })

  it('a revolver: the support hand brings a speed loader of its six rounds from the belt while the shooting hand keeps the grip', () => {
    const trip = watchReload('revolver_357', 'third', { hand: 'L', slot: 'pouchBelt' })
    expect(trip.reached).not.toBeNull()
    expect(trip.carriedFrames).toBeGreaterThan(2)
  })

  it('a pump shotgun: one visit of the shooting hand to the belt for each shell', () => {
    const { room, last, slotAt } = setupWithBody('third')
    room.setTool('remington_870')
    step(room, 40)
    for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
      room.use()
      step(room, 12)
    }
    step(room, 90)
    const shells = room.tool.capacity
    const pouch = slotAt('pouchBelt')!
    keyR()
    let near = false
    let visits = 0
    for (let frame = 0; frame < 60 * 30; frame++) {
      room.update(1 / 60)
      const target = last().targets?.R
      const close = !!target && pouch.distanceTo(new THREE.Vector3(...target.position)) < REACH
      if (close && !near) visits++
      near = close
    }
    expect(visits).toBeGreaterThanOrEqual(Math.min(shells, 4))
  })

  it('the RPG-7: the supporting hand goes to the dump bag and brings the rocket to the tube', () => {
    const trip = watchReload('rpg_7', 'third', { hand: 'L', slot: 'pouchBag' })
    expect(trip.reached).not.toBeNull()
    expect(trip.carriedFrames).toBeGreaterThan(2)
  })
})

describe('the old magazine is a body of the physics world', () => {
  it('falls out of the gun as a debris body that comes to rest on the floor', { timeout: 120000 }, async () => {
    const world = (await createJoltEngine()).createWorld({ ...KIT_WORLD })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const room = createTestRoom({ physics: createPhysicsLoop(world), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
    room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal }))
    room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip })))
    room.look([0, 1.7, 5], [0, 1.2, -11])
    room.setCameraMode('third')
    room.setTool('glock_17')
    step(room, 40)
    const layers: readonly Layer[] = ['debris']
    const loose = (): BodyId[] => {
      const found: BodyId[] = []
      world.overlapShape({ kind: 'box', half: [500, 200, 500] }, [0, 0, 0], [0, 0, 0, 1], found, { layers })
      return found
    }
    room.use()
    step(room, 60)
    const before = loose().length
    keyR()
    for (let frame = 0; frame < 60 * 2; frame++) room.update(1 / 60)
    const bodies = loose()
    expect(bodies.length).toBe(before + 1)
    const pose = new Float64Array(7)
    for (let frame = 0; frame < 60 * 6 && !bodies.every((id) => world.isSleeping(id)); frame++) room.update(1 / 60)
    const added = bodies.at(-1)!
    world.readPose(added, pose, 0)
    expect(pose[1]).toBeLessThan(0.25)
    expect(pose[1]).toBeGreaterThan(-0.01)
    room.dispose()
    world.dispose()
  })
})
