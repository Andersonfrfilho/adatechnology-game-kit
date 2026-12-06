import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type * as THREE_NS from 'three'
import type { HostSeating, ItemSeat, ModuleHost, TestableModule } from '@adatechnology/game-contracts'
import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'
import type { RoomAvatar, TestRoomItem } from '../src'
import { SEAT_LOOK, SEAT_SECONDS } from '../src/seat-motion'

const SEAT_HEIGHT = 0.45
const SEATS: ItemSeat[] = [
  { id: 'left', pose: 'sit', pos: [-0.4, SEAT_HEIGHT, 0], ry: 0, exit: [-0.4, 0, 0.8] },
  { id: 'right', pose: 'sit', pos: [0.4, SEAT_HEIGHT, 0], ry: 0, exit: [0.4, 0, 0.8] },
]
const benchSpec = { name: 'bench', parts: [{ id: 'seat', material: 'wood_hard', mass: 18, shape: { kind: 'box' as const, size: [1.4, 0.06, 0.45] as [number, number, number] }, position: [0, SEAT_HEIGHT - 0.03, 0] as [number, number, number] }], joints: [] }
const buildBench = (T: typeof THREE_NS): THREE_NS.Object3D => {
  const root = new T.Group()
  const seat = new T.Mesh(new T.BoxGeometry(1.4, 0.06, 0.45), new T.MeshStandardMaterial())
  seat.name = 'seat'
  seat.position.y = SEAT_HEIGHT - 0.03
  root.add(seat)
  return root
}
const bench = (seats: ItemSeat[] = SEATS): TestRoomItem => ({ id: 'bench', name: 'Bench', group: 'Furniture', build: buildBench, spec: benchSpec, movable: false, seats })

const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}
const roomWithBench = (rotationY = 0, seats?: ItemSeat[]) => {
  const room = makeRoom({ catalog: [...demoItems('en'), bench(seats)], scenery: { table: null, shelf: null } })
  const so = room.spawn('bench', [0, 0, -2], rotationY)
  return { room, objectId: so.objectId }
}

const BED: ItemSeat[] = [{ id: 'bed', pose: 'lie', pos: [0, SEAT_HEIGHT, 0], ry: 0, exit: [0, 0, 0.9] }]
const key = (code: string, type: 'keydown' | 'keyup' = 'keydown'): void => void window.dispatchEvent(new KeyboardEvent(type, { code }))
const tap = (room: ReturnType<typeof makeRoom>, code: string): void => {
  key(code)
  room.update(1 / 60)
  key(code, 'keyup')
}
/** An avatar that keeps what the room hands it each frame. */
const recordingAvatar = (): { avatar: RoomAvatar; seats: Array<{ pose: string; surface: number; progress?: number } | null> } => {
  const seats: Array<{ pose: string; surface: number; progress?: number } | null> = []
  const avatar: RoomAvatar = { root: new THREE.Group(), update: (_dt, state) => void seats.push(state.seat ? { ...state.seat } : null), eye: (out = new THREE.Vector3()) => out.set(0, 1.2, 0) }
  return { avatar, seats }
}

describe('sitting on the seats an item brings', () => {
  it('sits down animated: the eye goes from the feet to the seat and turns to the front of the item', () => {
    const { room, objectId } = roomWithBench()
    room.look([0.6, 1.7, -0.5], [0.4, 0.5, -2])
    const seat = room.sit(objectId)
    expect(seat).toMatchObject({ objectId, seatId: 'right', pose: 'sit' })
    // a third of the way the eye is between the feet and the seat, not on it (no teleport)
    run(room, SEAT_SECONDS.sit / 3)
    expect(room.camera.position.z).toBeGreaterThan(-1.9)
    expect(room.camera.position.z).toBeLessThan(-0.55)
    run(room, SEAT_SECONDS.sit)
    expect(room.camera.position.x).toBeCloseTo(0.4, 2)
    expect(room.camera.position.z).toBeCloseTo(-2, 2)
    expect(room.camera.position.y).toBeCloseTo(SEAT_HEIGHT + 0.62, 1)
    // the front of the bench is +z: the player looks that way
    const look = room.camera.getWorldDirection(new THREE.Vector3())
    expect(look.z).toBeGreaterThan(0.9)
    expect(room.seat).toEqual(seat)
  })

  it('a walk key gets up at the seat exit, animated, and the keys walk again after', () => {
    const { room, objectId } = roomWithBench()
    room.sit(objectId, 'left')
    run(room, 0.7)
    key('KeyW')
    room.update(1 / 60)
    // getting up takes a moment: still on the seat's way out, not walking off
    expect(room.seat).not.toBeNull()
    run(room, 0.7)
    expect(room.seat).toBeNull()
    expect(room.playerPosition[0]).toBeCloseTo(-0.4, 1)
    expect(room.playerPosition[2]).toBeGreaterThan(-1.3)
    run(room, 0.3)
    key('KeyW', 'keyup')
    expect(room.playerPosition[2]).toBeGreaterThan(-1.1)
    run(room, 0.5)
    expect(room.camera.position.y).toBeGreaterThan(1.5)
  })

  it('E and Space get up at the exit; E never grabs or pushes the seat, and reaches no other listener', () => {
    for (const code of ['KeyE', 'Space']) {
      const { room, objectId } = roomWithBench()
      room.look([0, 1.7, -0.5], [-0.4, 0.45, -2])
      room.sit(objectId, 'left')
      run(room, 0.7)
      let heard = 0
      const listen = (e: KeyboardEvent): void => void (e.code === code && heard++)
      window.addEventListener('keydown', listen)
      tap(room, code)
      window.removeEventListener('keydown', listen)
      expect(heard).toBe(0)
      run(room, 0.7)
      expect(room.seat).toBeNull()
      expect(room.playerPosition[2]).toBeCloseTo(-1.2, 1)
      const types = room.log.entries().map((e) => e.type)
      expect(types).toContain('stand')
      expect(types.filter((type) => type === 'grab' || type.startsWith('push_'))).toEqual([])
      room.dispose()
    }
  })

  it('the seat and its exit turn with the item', () => {
    const { room, objectId } = roomWithBench(Math.PI / 2)
    room.sit(objectId, 'left')
    run(room, 0.7)
    // turned a quarter: local -x goes to +z, the front (+z) goes to +x
    expect(room.camera.position.x).toBeCloseTo(0, 2)
    expect(room.camera.position.z).toBeCloseTo(-2 + 0.4, 2)
    expect(room.stand()).toBe(true)
    run(room, 0.7)
    expect(room.playerPosition[0]).toBeCloseTo(0.8, 1)
    expect(room.playerPosition[2]).toBeCloseTo(-1.6, 1)
  })

  it('with its own exit blocked (that side of the bed against a column) the body gets up at the exit of the other place, never stays down', () => {
    const bothSides: ItemSeat[] = [
      { id: 'near', pose: 'lie', pos: [0, SEAT_HEIGHT, 0], ry: 0, exit: [0, 0, 0.9] },
      { id: 'far', pose: 'lie', pos: [0, SEAT_HEIGHT, 0], ry: 0, exit: [0, 0, -0.9] },
    ]
    const { room, objectId } = roomWithBench(0, bothSides)
    room.spawn('brick_column', [0, 0, -1.1])
    run(room, 1)
    room.sit(objectId, 'near')
    run(room, SEAT_SECONDS.lie + 0.1)
    expect(room.stand()).toBe(true)
    run(room, SEAT_SECONDS.lie + 0.1)
    expect(room.seat).toBeNull()
    expect(room.playerPosition[2]).toBeCloseTo(-2 - 0.9, 1)
  })

  it('lying down, the view starts up over the feet, within the lie limits', () => {
    const { room, objectId } = roomWithBench(0, BED)
    room.sit(objectId, 'bed')
    run(room, SEAT_SECONDS.lie + 0.1)
    const look = room.camera.getWorldDirection(new THREE.Vector3())
    expect(Math.asin(look.y)).toBeCloseTo(SEAT_LOOK.lie.pitch, 1)
    expect(SEAT_LOOK.lie.pitchMin).toBeGreaterThan(0)
  })

  it('the body gets the seat eased in, keeps the seat facing while the view turns, and is let go on its feet', () => {
    const { room, objectId } = roomWithBench()
    const { avatar, seats } = recordingAvatar()
    room.setAvatar(avatar)
    room.sit(objectId, 'left')
    run(room, SEAT_SECONDS.sit + 0.1)
    const progress = seats.filter((seat) => seat !== null).map((seat) => seat!.progress ?? 1)
    expect(progress[0]!).toBeLessThan(0.2)
    expect(progress.at(-1)).toBe(1)
    for (let i = 1; i < progress.length; i++) expect(progress[i]!).toBeGreaterThanOrEqual(progress[i - 1]!)
    expect(seats.at(-1)).toMatchObject({ pose: 'sit', surface: expect.closeTo(SEAT_HEIGHT, 2) })
    const facing = avatar.root.rotation.y
    room.look([-0.4, 1.2, -2], [3, 1.2, -2])
    room.update(1 / 60)
    expect(Math.cos(avatar.root.rotation.y - facing)).toBeCloseTo(1, 5)
    tap(room, 'KeyE')
    run(room, 0.7)
    expect(seats.at(-1)).toBeNull()
  })

  it('a thing without seats, an unknown seat and standing while not seated do nothing', () => {
    const { room, objectId } = roomWithBench()
    const crate = room.spawn(demoItems('en')[0]!.id, [2, 0, -2], 0)
    expect(room.sit(crate.objectId)).toBeNull()
    expect(room.sit(objectId, 'middle')).toBeNull()
    expect(room.stand()).toBe(false)
    expect(room.seat).toBeNull()
  })

  it('the log says who sat and got up', () => {
    const { room, objectId } = roomWithBench()
    room.sit(objectId)
    room.stand()
    const types = room.log.entries().map((e) => e.type)
    expect(types).toContain('sit')
    expect(types).toContain('stand')
  })

  it('a reset of the room lets go of the seat', async () => {
    const { room, objectId } = roomWithBench()
    room.sit(objectId)
    await room.runScenarios([{ id: 'reset', name: 'reset', run: () => undefined }])
    expect(room.seat).toBeNull()
  })

  it('a module item brings its seats to the room', () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    const module: TestableModule = { id: 'seats_module', name: 'Seats', group: 'Seats', items: () => [{ id: 'module_bench', name: 'Bench', build: (T) => buildBench(T as typeof THREE_NS), spec: benchSpec, movable: false, seats: SEATS }] }
    room.loadModule(module)
    const so = room.spawn('module_bench', [0, 0, -2], 0)
    expect(room.sit(so.objectId, 'right')?.seatId).toBe('right')
  })
})

describe('the host seating a module hands its own seats to (a house piece of furniture)', () => {
  const withModuleSofa = () => {
    const room = makeRoom({ scenery: { table: null, shelf: null } })
    let host: ModuleHost | null = null
    room.loadModule({ id: 'house_like', name: 'House', group: 'House', items: () => [], attach: (lent) => ((host = lent), () => undefined) })
    const sofa = buildBench(THREE)
    sofa.position.set(0, 0, -2)
    room.scene.add(sofa)
    const seating = (host as ModuleHost | null)?.seating as HostSeating
    return { room, sofa, seating }
  }

  it('sits and lies on what the module hands, holds the walk, and E gets up at the exit calling the module back once', () => {
    const { room, sofa, seating } = withModuleSofa()
    expect(seating).toBeDefined()
    let stood = 0
    room.look([0, 1.7, -0.5], [-0.4, 0.45, -2])
    expect(seating.sit({ objectId: 'house0:sofa', root: sofa, seats: [...SEATS, ...BED] }, 'bed', () => stood++)).toBe(true)
    // on its feet still: the body has not started into the seat
    expect(seating.current).toEqual({ objectId: 'house0:sofa', seatId: 'bed', pose: 'lie', progress: 0 })
    run(room, SEAT_SECONDS.lie + 0.1)
    expect(room.camera.position.x).toBeCloseTo(0, 2)
    expect(room.camera.position.z).toBeCloseTo(-2, 2)
    // the walk is held: W gets up instead of walking off the seat with the body still lying
    const before = room.playerPosition[2]
    tap(room, 'KeyE')
    expect(stood).toBe(1)
    run(room, SEAT_SECONDS.lie + 0.1)
    expect(seating.current).toBeNull()
    expect(room.playerPosition[2]).toBeCloseTo(-2 + 0.9, 1)
    expect(room.playerPosition[2]).not.toBeCloseTo(before, 1)
    // standing again does nothing and does not call the module twice
    expect(seating.stand()).toBe(false)
    expect(stood).toBe(1)
  })

  it('tells how far into the seat the body is, from its feet to seated', () => {
    const { room, sofa, seating } = withModuleSofa()
    seating.sit({ objectId: 'house0:sofa', root: sofa, seats: SEATS }, 'left')
    run(room, SEAT_SECONDS.sit / 2)
    expect(seating.current?.progress).toBeGreaterThan(0.2)
    expect(seating.current?.progress).toBeLessThan(0.8)
    run(room, SEAT_SECONDS.sit)
    expect(seating.current?.progress).toBe(1)
  })

  it('a seat that moves takes the seated body with it (the seat of a vehicle driven): the place, the height and the way it faces', () => {
    const { room, sofa, seating } = withModuleSofa()
    seating.sit({ objectId: 'house0:sofa', root: sofa, seats: SEATS }, 'left')
    run(room, SEAT_SECONDS.sit + 0.1)
    const eyeBefore = room.camera.position.y
    const yawBefore = room.seat!.facing
    // the holder drives off: 3 m along x, 0.2 m up a ramp, a quarter turn
    for (let i = 0; i < 60; i++) {
      sofa.position.x += 3 / 60
      sofa.position.y += 0.2 / 60
      sofa.rotation.y += Math.PI / 2 / 60
      sofa.updateMatrixWorld(true)
      room.update(1 / 60)
    }
    const hips = sofa.localToWorld(new THREE.Vector3(...SEATS[0]!.pos))
    expect(room.seat!.hips[0]).toBeCloseTo(hips.x, 3)
    expect(room.seat!.hips[1]).toBeCloseTo(hips.y, 3)
    expect(room.seat!.hips[2]).toBeCloseTo(hips.z, 3)
    expect(room.playerPosition[0]).toBeCloseTo(hips.x, 2)
    expect(room.playerPosition[2]).toBeCloseTo(hips.z, 2)
    expect(room.camera.position.y - eyeBefore).toBeCloseTo(0.2, 2)
    expect(room.seat!.facing - yawBefore).toBeCloseTo(Math.PI / 2, 3)
    // still seated: carried, not got up
    expect(seating.current?.seatId).toBe('left')
  })

  it("hands the body the lean of the seat's backrest", () => {
    const seats: Array<{ recline?: number } | null> = []
    const avatar: RoomAvatar = { root: new THREE.Group(), update: (_dt, state) => void seats.push(state.seat ? { ...state.seat } : null), eye: (out = new THREE.Vector3()) => out.set(0, 1.2, 0) }
    const { room, sofa, seating } = withModuleSofa()
    room.setAvatar(avatar)
    seating.sit({ objectId: 'house0:sofa', root: sofa, seats: [{ ...SEATS[0]!, recline: 0.22 }] }, 'left')
    run(room, SEAT_SECONDS.sit + 0.1)
    expect(seats[seats.length - 1]?.recline).toBe(0.22)
  })

  it('an unknown seat is refused', () => {
    const { sofa, seating } = withModuleSofa()
    expect(seating.sit({ objectId: 'house0:sofa', root: sofa, seats: SEATS }, 'nope')).toBe(false)
    expect(seating.current).toBeNull()
  })

  it('a seat with an entry is reached through it: the eye walks to the doorway first, then to the seat, not straight through the wall between', () => {
    const doorway: ItemSeat[] = [{ id: 'cabin', pose: 'sit', pos: [0, SEAT_HEIGHT, 0], ry: 0, entry: [0.8, 0, 1], exit: [0.8, 0, 1] }]
    const { room, objectId } = roomWithBench(0, doorway)
    room.look([-0.8, 1.7, -1], [0, 0.5, -2])
    expect(room.sit(objectId)).toMatchObject({ objectId, seatId: 'cabin' })
    // halfway the eye is over the doorway (x 0.8, z -1 in the world), where a straight line from (-0.8, -1) to the seat (0, -2) would be at (-0.4, -1.5)
    run(room, SEAT_SECONDS.sit / 2)
    expect(room.camera.position.x).toBeCloseTo(0.8, 1)
    expect(room.camera.position.z).toBeCloseTo(-1, 1)
    run(room, SEAT_SECONDS.sit)
    expect(room.camera.position.x).toBeCloseTo(0, 2)
    expect(room.camera.position.z).toBeCloseTo(-2, 2)
  })
})
