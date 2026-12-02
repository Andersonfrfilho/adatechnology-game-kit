import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { AnimationClipSpec, HandTargets, TestableModule } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { ScenarioContext } from '../src'
import { DOOR_ARM_REACH, DOOR_SHOULDER_HEIGHT } from '@adatechnology/game-player'
import { makeRoom } from './helpers'

const OPEN = 1.4
/** A cabinet 0.8 m wide with one door hinged on its left edge that swings out toward +z. */
const open: AnimationClipSpec = { id: 'open_door', duration: 1, keys: [{ t: 0, parts: { door: { rotation: [0, 0, 0] } } }, { t: 1, parts: { door: { rotation: [0, -OPEN, 0] } } }] }
const close: AnimationClipSpec = { id: 'close_door', duration: 1, keys: [{ t: 0, parts: { door: { rotation: [0, -OPEN, 0] } } }, { t: 1, parts: { door: { rotation: [0, 0, 0] } } }] }
const spec: DestructibleSpec = {
  name: 'cabinet',
  parts: [
    { id: 'body', material: 'mdf', mass: 30, shape: { kind: 'box', size: [0.8, 1.6, 0.5] }, position: [0, 0.8, 0] },
    { id: 'door', material: 'mdf', mass: 6, shape: { kind: 'box', size: [0.8, 1.5, 0.02] }, position: [-0.4, 0.8, 0.26] },
  ],
  joints: [{ id: 'hinge', a: 'body', b: 'door', kind: 'hinge' }],
}
const cabinet = (vehicle = false): TestableModule<ScenarioContext> => ({
  id: 'cabinets',
  name: 'Cabinets',
  group: 'Cabinets',
  items: () => [
    {
      id: 'cabinet',
      name: vehicle ? 'Car' : 'Cabinet',
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        const body = new three.Mesh(new three.BoxGeometry(0.8, 1.6, 0.5), new three.MeshStandardMaterial())
        body.position.set(0, 0.8, 0)
        g.add(body)
        // the door's origin is its hinge
        const door = new three.Group()
        door.name = 'door'
        door.position.set(-0.4, 0.8, 0.26)
        const leaf = new three.Mesh(new three.BoxGeometry(0.8, 1.5, 0.02), new three.MeshStandardMaterial())
        leaf.position.set(0.4, 0, 0)
        door.add(leaf)
        g.add(door)
        return g
      },
      // a vehicle's spec carries the `vehicle` tag and each leaf its role (game-vehicles)
      spec: vehicle ? { ...spec, tags: ['vehicle'], parts: spec.parts.map((p) => (p.id === 'door' ? { ...p, material: 'steel', tags: ['door'] } : p)) } : spec,
      movable: false,
      animations: [open, close],
    },
  ],
  scenarios: () => [],
})

const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}
const types = (room: ReturnType<typeof makeRoom>): string[] => room.log.entries().filter((e) => e.type.startsWith('door_') && e.type !== 'door_stepped_back').map((e) => e.type)

function setup(vehicle = false) {
  const sounds: string[] = []
  const room = makeRoom({ onSound: (k) => sounds.push(k), scenery: { table: null, shelf: null } })
  room.loadModule(cabinet(vehicle))
  const so = room.spawn('cabinet', [0, 0, -4], 0)
  return { room, so, sounds, door: so.root.getObjectByName('door')! }
}

describe('opening by hand', () => {
  it('finds the leaves of an item from its open clips', () => {
    const { room, so } = setup()
    expect(room.leaves(so.objectId)).toEqual(['door'])
  })

  it('E on the door opens it along its clip, and E again closes it, with the latch, the hinge and the leaf meeting the frame', () => {
    const { room, so, door, sounds } = setup()
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    expect(room.door?.phase).toBe('reach')
    run(room, 2)
    expect(room.leafOpening(so.objectId)).toBe(1)
    expect(door.rotation.y).toBeCloseTo(-OPEN, 5)
    expect(room.door).toBeNull()
    expect(sounds).toEqual(expect.arrayContaining(['door_wood_open', 'door_creak']))
    // the eye now rests inside the cabinet: the open door is the one E closes
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.9])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    run(room, 2)
    expect(room.leafOpening(so.objectId)).toBe(0)
    expect(door.rotation.y).toBeCloseTo(0, 5)
    expect(sounds.some((k) => k === 'door_wood_close' || k === 'door_wood_slam')).toBe(true)
    expect(types(room)).toEqual(['door_reach', 'door_opened', 'door_reach', 'door_closed'])
  })

  it("a vehicle's door has its own sounds: the car latch opening, the padded car shut closing (not the hollow metal of a fridge)", () => {
    const { room, so, sounds } = setup(true)
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    run(room, 2)
    expect(room.leafOpening(so.objectId)).toBe(1)
    expect(sounds).toContain('vehicle_door_open')
    expect(sounds).not.toContain('leaf_creak_metal')
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.9])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    run(room, 2)
    expect(room.leafOpening(so.objectId)).toBe(0)
    expect(sounds).toContain('vehicle_door_shut')
    expect(sounds).not.toContain('leaf_shut_metal')
  })

  it('the hand goes to the free edge of the leaf and follows it, and the body takes the pose', () => {
    const { room, so } = setup()
    room.setAvatar({ root: new THREE.Group(), update: () => undefined })
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    expect(room.useLeaf(so.objectId)).toBe(true)
    // the player walks first: in front of the handle, as near as the arm needs (the leaf that comes toward the body steps him back)
    run(room, 0.2)
    expect(room.avatarState().door).toMatchObject({ phase: 'reach', progress: 0 })
    for (let i = 0; i < 120 && room.avatarState().door?.phase === 'reach'; i++) room.update(1 / 60)
    expect(room.avatarState().door).toMatchObject({ pull: true })
    expect(room.avatarState().door?.phase).toMatch(/swing|release/)
    const [x, , z] = room.playerPosition
    expect(Math.hypot(x - 0.34, z - (-4 + 0.26))).toBeLessThan(0.9)
    expect(z).toBeGreaterThan(-4 + 0.26)
  })

  it.each(['first', 'third'] as const)('the hand on the handle goes through the body reach (same path as a held tool), in %s person, and the door pose is given in both', (mode) => {
    const { room, so } = setup()
    const reaches: Array<{ targets: HandTargets | null; view: unknown }> = []
    const poses: Array<unknown> = []
    room.setAvatar({ root: new THREE.Group(), update: (_dt, state) => void poses.push(state.door), reach: (targets, view) => void reaches.push({ targets, view }) })
    room.setCameraMode(mode)
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    expect(room.useLeaf(so.objectId)).toBe(true)
    run(room, 0.5)
    const doorHand = room.handState().targets
    expect(doorHand?.R).toBeTruthy()
    const last = reaches.at(-1)!
    expect(last.targets).toBe(doorHand)
    expect((last.view as { camera?: unknown; keepOutside?: unknown }).camera).toBe(room.camera)
    expect((last.view as { keepOutside?: unknown }).keepOutside).toBeTruthy()
    expect(room.handState().stance).toBe('hold')
    expect(poses.some((pose) => pose !== null && pose !== undefined)).toBe(true)
  })

  it('with a pistol in the right hand the left hand opens the door: the pistol stays in its hand (owner, 2026-11-24: the free hand works)', () => {
    const { room, so } = setup()
    const shoulders = { R: new THREE.Object3D(), L: new THREE.Object3D() }
    room.setAvatar({ root: new THREE.Group(), update: () => undefined, reach: () => undefined, shoulder: (side: 'R' | 'L') => shoulders[side] })
    room.setTool('glock_17')
    const gun = { R: { position: [0.2, 1.4, -2.9] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }, grip: 1 }
    room.loadModule({ id: 'gun', name: 'Gun', group: 'Test', items: () => [], attach: (lent) => lent.setHandTargets?.(() => gun) ?? (() => undefined) })
    room.look([0.2, 1.7, -2.6], [0.2, 1.1, -3.74])
    expect(room.useLeaf(so.objectId)).toBe(true)
    run(room, 0.6)
    const targets = room.handState().targets
    expect(targets?.L).toBeTruthy()
    expect(targets?.R).toEqual(gun.R)
  })

  it.each([['open', 'pull'], ['close', 'push']] as const)('the hand never stretches off the handle: %s (the leaf is %sed), it lets go or shoves at the reach limit and the leaf still gets to its goal', (way, kind) => {
    const { room, so, door } = setup()
    room.setAvatar({ root: new THREE.Group(), update: () => undefined, reach: () => undefined })
    // a handle at the height of the shoulder
    room.look([0.2, 1.7, -2.6], [0.2, 1.3, -3.74])
    const phases = new Set<string>()
    const reachOf = (): number => {
      const hand = room.handState().targets?.R
      if (!hand) return 0
      const [px, py, pz] = room.playerPosition
      const yaw = room.camera.rotation.y
      return Math.hypot(hand.position[0] - (px + Math.cos(yaw) * 0.2), hand.position[1] - (py + DOOR_SHOULDER_HEIGHT), hand.position[2] - (pz - Math.sin(yaw) * 0.2))
    }
    let worst = 0
    const play = (): void => {
      for (let i = 0; i < 600 && (i === 0 || room.door); i++) {
        room.update(1 / 60)
        const phase = room.avatarState().door?.phase
        if (phase) phases.add(phase)
        worst = Math.max(worst, reachOf())
      }
    }
    expect(room.useLeaf(so.objectId)).toBe(true)
    play()
    if (way === 'close') {
      phases.clear()
      expect(room.useLeaf(so.objectId)).toBe(true)
      play()
    }
    // the shoulder stands where the avatar puts it; the palm target is never farther than the arm plus the width of the hand
    expect(worst).toBeLessThanOrEqual(DOOR_ARM_REACH + 0.1)
    expect(phases.has('push')).toBe(kind === 'push')
    expect(room.leafOpening(so.objectId)).toBe(way === 'open' ? 1 : 0)
    expect(door.rotation.y).toBeCloseTo(way === 'open' ? -OPEN : 0, 5)
  })

  it('a locked door rattles and does not move', () => {
    const { room, so, door, sounds } = setup()
    room.lockLeaf(so.objectId)
    expect(room.useLeaf(so.objectId)).toBe(true)
    run(room, 1)
    expect(room.leafOpening(so.objectId)).toBe(0)
    expect(door.rotation.y).toBe(0)
    expect(sounds).toContain('door_locked_rattle')
    expect(types(room)).toEqual(['door_locked'])
    room.lockLeaf(so.objectId, false)
    room.useLeaf(so.objectId)
    run(room, 4)
    expect(room.leafOpening(so.objectId)).toBe(1)
  })

  it('a door opened over the player standing at its handle side sends the player back out of its arc and opens all the way', () => {
    const { room, so } = setup()
    // in front of the cabinet on the handle side, 0.4 m from its face: the free edge (0.8 m round the hinge at x -0.4, z -3.74) sweeps over the feet
    room.look([0.3, 1.7, -3.34], [0, 1.1, -3.74])
    room.useLeaf(so.objectId)
    run(room, 4)
    expect(room.log.entries({ type: 'door_blocked' })).toEqual([])
    expect(room.leafOpening(so.objectId)).toBe(1)
    expect(room.log.entries({ type: 'door_stepped_back' }).length).toBeGreaterThan(0)
    // clear of the open door's arc
    const [x, , z] = room.playerPosition
    expect(Math.hypot(x + 0.4, z + 3.74)).toBeGreaterThan(0.8)
  })

  it('a door stops at what is in its way', () => {
    const { room, so } = setup()
    // an old TV where the free edge of the door passes
    room.spawn('old_tv', [0.15, 0, -3.3], 0)
    room.look([1.5, 1.7, -2.5], [0, 1.1, -3.74])
    room.useLeaf(so.objectId)
    run(room, 2)
    const opening = room.leafOpening(so.objectId)
    expect(opening).toBeGreaterThan(0.05)
    expect(opening).toBeLessThan(0.9)
    expect(types(room)).toContain('door_blocked')
  })
})

/** A blind: a rail with one 6 mm slat that tilts on its long axis (thinner than two skins of the leaf's box). */
const tilt: AnimationClipSpec = { id: 'open_slat', duration: 1, keys: [{ t: 0, parts: { slat: { rotation: [0, 0, 0] } } }, { t: 1, parts: { slat: { rotation: [-1.4, 0, 0] } } }] }
const blindSpec: DestructibleSpec = {
  name: 'blind',
  parts: [
    { id: 'rail', material: 'plastic', mass: 1, shape: { kind: 'box', size: [1, 0.06, 0.08] }, position: [0, 2.3, 0] },
    { id: 'slat', material: 'plastic', mass: 0.1, shape: { kind: 'box', size: [1, 0.006, 0.05] }, position: [0, 2.2, 0] },
  ],
  joints: [{ id: 'cord', a: 'rail', b: 'slat', kind: 'hinge' }],
}
const blinds: TestableModule<ScenarioContext> = {
  id: 'blinds',
  name: 'Blinds',
  group: 'Blinds',
  items: () => [
    {
      id: 'blind',
      name: 'Blind',
      build: (T) => {
        const three = T as typeof THREE
        const g = new three.Group()
        const rail = new three.Mesh(new three.BoxGeometry(1, 0.06, 0.08), new three.MeshStandardMaterial())
        rail.position.set(0, 2.3, 0)
        g.add(rail)
        const slat = new three.Group()
        slat.name = 'slat'
        slat.position.set(0, 2.2, 0)
        slat.add(new three.Mesh(new three.BoxGeometry(1, 0.006, 0.05), new three.MeshStandardMaterial()))
        g.add(slat)
        return g
      },
      spec: blindSpec,
      movable: false,
      animations: [tilt],
    },
  ],
  scenarios: () => [],
}

describe('a thin leaf', () => {
  it("a blind's 6 mm slat tilts open: nothing on the line from it to the middle of the world stops it", () => {
    const { room } = setup()
    room.loadModule(blinds)
    // the cabinet of setup stands at z = -4, between the blind and the middle of the world: a leaf box turned inside out swept toward it
    const blind = room.spawn('blind', [0, 0, -8], 0)
    room.look([0, 1.7, -6.8], [0, 2.2, -8])
    room.useLeaf(blind.objectId, 'slat')
    run(room, 3)
    expect(room.log.entries({ type: 'door_blocked' })).toEqual([])
    expect(room.leafOpening(blind.objectId, 'slat')).toBe(1)
  })
})
