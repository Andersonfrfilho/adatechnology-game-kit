import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '../src'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { RoomAvatar, RoomAvatarGaits, RoomAvatarState, TestRoom, TestRoomOptions } from '../src'
import { thirdPersonPose, THIRD_PERSON_DEFAULTS } from '../src/avatar'
import { stubRenderer } from './helpers'
import { roomPhysics } from './support/room-physics'

const crate: DestructibleSpec = { name: 'crate', parts: [{ id: 'body', material: 'wood_soft', shape: { kind: 'box', size: [0.4, 0.4, 0.4] }, position: [0, 0.2, 0] }], joints: [] }
const crateItem = {
  id: 'crate',
  name: 'Crate',
  group: 'Test',
  build: (T: unknown) => {
    const three = T as typeof THREE
    const m = new three.Mesh(new three.BoxGeometry(0.4, 0.4, 0.4), new three.MeshStandardMaterial())
    m.name = 'body'
    m.position.y = 0.2
    const g = new three.Group()
    g.add(m)
    return g
  },
  spec: crate,
}

type Fake = RoomAvatar & { calls: Array<{ dt: number; state: RoomAvatarState }>; handSocket: THREE.Object3D }

const fakeAvatar = (): Fake => {
  const root = new THREE.Group()
  const handSocket = new THREE.Object3D()
  handSocket.position.set(0.3, 1.1, -0.4)
  root.add(handSocket)
  const calls: Fake['calls'] = []
  return { root, calls, handSocket, update: (dt, state) => void calls.push({ dt, state: { ...state } }), hand: () => handSocket }
}

const room = (extra: Partial<TestRoomOptions> = {}): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  return createTestRoom({ physics: extra.physics ?? roomPhysics(), THREE, container, catalog: [], renderer: stubRenderer(), ui: false, ...extra })
}
const key = (code: string, init: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { code, ...init }))

describe('thirdPersonPose (the team game shoulder camera)', () => {
  const free = () => null
  it('stands back 3.8 m and 0.9 m to the right of a player facing -z', () => {
    const pose = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }, THIRD_PERSON_DEFAULTS, free)
    expect(pose.pivot[0]).toBeCloseTo(0.9)
    expect(pose.pivot[1]).toBeCloseTo(1.95)
    expect(pose.pivot[2]).toBeCloseTo(0)
    expect(pose.position[0]).toBeCloseTo(0.9)
    expect(pose.position[1]).toBeCloseTo(2.05)
    expect(pose.position[2]).toBeCloseTo(3.8)
    expect(pose.direction[2]).toBeCloseTo(-1)
  })
  it('crouching lowers the pivot to 1.4 m', () => {
    expect(thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: true }, THIRD_PERSON_DEFAULTS, free).pivot[1]).toBeCloseTo(1.4)
  })
  it('a page can keep the pivot where it was when the body crouches', () => {
    const standing = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }, { ...THIRD_PERSON_DEFAULTS, crouchUp: THIRD_PERSON_DEFAULTS.up }, free)
    const crouched = thirdPersonPose({ x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: true }, { ...THIRD_PERSON_DEFAULTS, crouchUp: THIRD_PERSON_DEFAULTS.up }, free)
    expect(crouched.pivot[1]).toBeCloseTo(standing.pivot[1])
    // the room takes it: crouched in third person, the camera is drawn from where it stood
    const drawnY = (): number => {
      const back = r2.applyCamera()
      const y = r2.camera.position.y
      back()
      return y
    }
    const r2 = room()
    r2.setThirdPerson({ crouchUp: THIRD_PERSON_DEFAULTS.up })
    r2.setAvatar(fakeAvatar())
    r2.setCameraMode('third')
    for (let i = 0; i < 30; i++) r2.update(1 / 60)
    const before = drawnY()
    key('KeyC')
    for (let i = 0; i < 30; i++) r2.update(1 / 60)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }))
    expect(drawnY()).toBeCloseTo(before, 2)
    expect(before).toBeGreaterThan(1.9)
  })
  it('a wall pulls the camera in 0.3 m short, never closer than 0.2 m', () => {
    const wall = (distance: number) => () => distance
    const input = { x: 0, z: 0, feet: 0, yaw: 0, pitch: 0, crouch: false }
    expect(thirdPersonPose(input, THIRD_PERSON_DEFAULTS, wall(2)).free).toBeCloseTo(1.7)
    expect(thirdPersonPose(input, THIRD_PERSON_DEFAULTS, wall(0.1)).free).toBeCloseTo(0.2)
  })
})

describe('room avatar', () => {
  it('puts the body at the feet with the yaw, hidden in first person and shown in third', () => {
    const r = room()
    const a = fakeAvatar()
    r.setAvatar(a)
    expect(r.avatar).toBe(a)
    expect(r.scene.children).toContain(a.root)
    expect(a.root.visible).toBe(false)
    r.look([2, 1.7, 3], [2, 1.7, -10])
    r.update(1 / 60)
    expect(a.root.position.x).toBeCloseTo(2)
    expect(a.root.position.z).toBeCloseTo(3)
    expect(a.root.position.y).toBe(0)
    expect(Math.cos(a.root.rotation.y)).toBeCloseTo(-1) // yaw 0 looks down -z, the body's front (+z) turned the other way
    r.setCameraMode('third')
    expect(a.root.visible).toBe(true)
    r.setAvatar(null)
    expect(r.scene.children).not.toContain(a.root)
  })

  it('tells the avatar the feet are off the floor through a jump, and on it again after', () => {
    const r = room()
    const a = fakeAvatar()
    r.setAvatar(a)
    for (let i = 0; i < 30; i++) r.update(1 / 60)
    expect(a.calls.at(-1)!.state.airborne).toBe(false)
    key('Space')
    const seen: boolean[] = []
    for (let i = 0; i < 20; i++) {
      r.update(1 / 60)
      seen.push(a.calls.at(-1)!.state.airborne === true)
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
    expect(seen.some(Boolean)).toBe(true)
    for (let i = 0; i < 120; i++) r.update(1 / 60)
    expect(a.calls.at(-1)!.state.airborne).toBe(false)
  })

  it('gives the avatar speed, running, armed, pitch and the state a module sets', () => {
    const r = room()
    const a = fakeAvatar()
    r.setAvatar(a)
    r.look([0, 1.7, 5], [0, 1.7, -10])
    for (let i = 0; i < 5; i++) r.update(1 / 60)
    expect(a.calls.at(-1)!.state).toMatchObject({ speed: 0, crouch: false, down: false, armed: false })
    r.walk([0, 0, 0], 0)
    for (let i = 0; i < 30; i++) {
      r.walk([0, 0, 5 - (i + 1) * 0.05], 0) // 3 m/s at 60 fps
      r.update(1 / 60)
    }
    expect(a.calls.at(-1)!.state.speed).toBeGreaterThan(1.5)
    r.setTool('glock_17')
    r.setAvatarState({ crouch: true, down: true })
    r.update(1 / 60)
    expect(a.calls.at(-1)!.state).toMatchObject({ armed: true, crouch: true, down: true })
    expect(r.avatarState()).toMatchObject({ crouch: true, down: true })
    r.setAvatarState({ armed: false })
    r.update(1 / 60)
    expect(a.calls.at(-1)!.state.armed).toBe(false)
    r.setAvatarState({ armed: null })
    r.update(1 / 60)
    expect(a.calls.at(-1)!.state.armed).toBe(true)
  })

  describe('a body lying face down (RoomAvatar.prone)', () => {
    type Lying = { speed: number; eye: number; depth: number; crouched: boolean }
    const lying = (view: Lying | null, codes: readonly string[]): { speed: number; eye: number; jumped: number } => {
      const r = room()
      let now = view
      const avatar: RoomAvatar = { ...fakeAvatar(), prone: () => now }
      r.setAvatar(avatar)
      r.look([0, 1.7, 0], [0, 1.7, -10])
      for (let i = 0; i < 5; i++) r.update(1 / 60)
      const stood = r.playerPosition[1]!
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code }))
      for (let i = 0; i < 40; i++) r.update(1 / 60)
      const from = [...r.playerPosition]
      for (let i = 0; i < 30; i++) r.update(1 / 60)
      const to = r.playerPosition
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
      const restore = r.applyCamera()
      const eye = r.camera.position.y
      restore()
      now = null
      return { speed: Math.hypot(to[0]! - from[0]!, to[2]! - from[2]!) / 0.5, eye, jumped: Math.abs(to[1]! - stood) }
    }
    it('walks at the speed it asks for, whatever Shift says, and keeps the eye at its own height over the feet', () => {
      const crawl = lying({ speed: 0.35, eye: 0.3, depth: 1, crouched: false }, ['KeyW'])
      expect(crawl.speed).toBeCloseTo(0.35, 1)
      expect(crawl.eye).toBeCloseTo(0.3, 1)
      expect(lying({ speed: 0.35, eye: 0.3, depth: 1, crouched: false }, ['ShiftLeft', 'KeyW']).speed).toBeCloseTo(0.35, 1)
    })
    it('does not walk while it asks for no speed, and does not jump', () => {
      const still = lying({ speed: 0, eye: 0.3, depth: 1, crouched: false }, ['KeyW', 'Space'])
      expect(still.speed).toBeLessThan(0.02)
      expect(still.jumped).toBeLessThan(0.01)
    })
    it('the eye goes from where the room has it to its own by the depth', () => {
      const half = lying({ speed: 0, eye: 0.3, depth: 0.5, crouched: false }, [])
      expect(half.eye).toBeGreaterThan(0.9)
      expect(half.eye).toBeLessThan(1.1)
    })
    it('holds the crouch it chose against the real latch: the first press of C C toggles it, the body gives that back, and the keys do not toggle it lying', () => {
      const r = room()
      let now: Lying | null = null
      r.setAvatar({ ...fakeAvatar(), prone: () => now })
      r.look([0, 1.7, 0], [0, 1.7, -10])
      const tap = (): void => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
        for (let i = 0; i < 4; i++) r.update(1 / 60)
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }))
        r.update(1 / 60)
      }
      for (let i = 0; i < 5; i++) r.update(1 / 60)
      // standing: the first press latches the crouch (the real latch), the body lies down meaning to be standing
      tap()
      expect(r.avatarState().crouch).toBe(true)
      now = { speed: 0, eye: 0.3, depth: 1, crouched: false }
      for (let i = 0; i < 3; i++) r.update(1 / 60)
      expect(r.avatarState().crouch).toBe(false)
      // lying, a tap of C does nothing to it
      tap()
      expect(r.avatarState().crouch).toBe(false)
      // up again: still standing, not crouched
      now = null
      for (let i = 0; i < 30; i++) r.update(1 / 60)
      expect(r.avatarState().crouch).toBe(false)
      // crouched first: the tap that stood it up, then lying and getting up crouched
      tap()
      tap()
      expect(r.avatarState().crouch).toBe(false)
      tap()
      expect(r.avatarState().crouch).toBe(true)
      now = { speed: 0, eye: 0.3, depth: 1, crouched: true }
      for (let i = 0; i < 3; i++) r.update(1 / 60)
      now = null
      for (let i = 0; i < 30; i++) r.update(1 / 60)
      expect(r.avatarState().crouch).toBe(true)
    })
  })

  describe('the speed by the direction of the keys', () => {
    const GAITS: RoomAvatarGaits = { walk: 1.3, run: 3.6, crouchWalk: 0.8, backward: { walk: 0.72, run: 0.74 }, sideways: { walk: 0.56, run: 0.84 } }
    /** The speed the player goes at (m/s) holding `codes` for half a second, after 0.2 s to get up to it, looking down -z. */
    const speedOf = (codes: readonly string[], gaits: RoomAvatarGaits | null): number => {
      const r = room()
      const avatar: RoomAvatar = gaits ? { ...fakeAvatar(), gaits: () => gaits } : fakeAvatar()
      r.setAvatar(avatar)
      r.look([0, 1.7, 0], [0, 1.7, -10])
      for (let i = 0; i < 5; i++) r.update(1 / 60)
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code }))
      for (let i = 0; i < 12; i++) r.update(1 / 60)
      const from = [...r.playerPosition]
      for (let i = 0; i < 30; i++) r.update(1 / 60)
      const to = r.playerPosition
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
      return Math.hypot(to[0]! - from[0]!, to[2]! - from[2]!) / 0.5
    }
    it('goes at the declared share of the walk back, across and on the diagonals, and at the run\'s share with Shift', () => {
      const ahead = speedOf(['KeyW'], GAITS)
      expect(ahead).toBeCloseTo(GAITS.walk, 1)
      expect(speedOf(['KeyS'], GAITS) / ahead).toBeCloseTo(0.72, 2)
      expect(speedOf(['KeyA'], GAITS) / ahead).toBeCloseTo(0.56, 2)
      expect(speedOf(['KeyD'], GAITS) / ahead).toBeCloseTo(0.56, 2)
      // a diagonal is between its two axes, the ellipse through them: forward-left slower than forward, faster than left
      const diagonal = speedOf(['KeyW', 'KeyA'], GAITS) / ahead
      expect(diagonal).toBeLessThan(1)
      expect(diagonal).toBeGreaterThan(0.56)
      expect(diagonal).toBeCloseTo(1 / Math.hypot(Math.SQRT1_2, Math.SQRT1_2 / 0.56), 2)
      const backLeft = speedOf(['KeyS', 'KeyA'], GAITS) / ahead
      expect(backLeft).toBeLessThan(0.72)
      expect(backLeft).toBeGreaterThan(0.56 * 0.9)
      // running: the run's own shares (backward 0.74, across 0.84) of 3.6 m/s
      const run = speedOf(['ShiftLeft', 'KeyW'], GAITS)
      expect(run).toBeCloseTo(GAITS.run, 1)
      expect(speedOf(['ShiftLeft', 'KeyS'], GAITS) / run).toBeCloseTo(0.74, 2)
      expect(speedOf(['ShiftLeft', 'KeyA'], GAITS) / run).toBeCloseTo(0.84, 2)
    })
    it('a body without the factors, or with the gaits alone, goes the same every way', () => {
      const plain: RoomAvatarGaits = { walk: 1.3, run: 3.6, crouchWalk: 0.8 }
      const ahead = speedOf(['KeyW'], plain)
      expect(speedOf(['KeyS'], plain)).toBeCloseTo(ahead, 3)
      expect(speedOf(['KeyA'], plain)).toBeCloseTo(ahead, 3)
      expect(speedOf(['KeyW', 'KeyD'], plain)).toBeCloseTo(ahead, 3)
      // and no body at all: the room's own walk, every way alike
      const own = speedOf(['KeyW'], null)
      expect(speedOf(['KeyS'], null)).toBeCloseTo(own, 3)
      expect(speedOf(['KeyA'], null)).toBeCloseTo(own, 3)
    })
  })

  it('a teleport is not a stride', () => {
    const r = room()
    const a = fakeAvatar()
    r.setAvatar(a)
    r.update(1 / 60)
    r.look([9, 1.7, 9], [9, 1.7, 0])
    r.update(1 / 60)
    expect(a.calls.at(-1)!.state.speed).toBe(0)
  })

  it.each([
    ['look', (r: TestRoom, z: number) => r.look([0, 1.7, z], [0, 1.7, 0])],
    ['placePlayer', (r: TestRoom, z: number) => r.placePlayer([0, 1.7, z], [0, 1.7, 0])],
  ] as const)('nor is one as near as a stride (%s)', (_, put) => {
    const r = room()
    const a = fakeAvatar()
    r.setAvatar(a)
    r.look([0, 1.7, 3], [0, 1.7, 0])
    r.update(1 / 60)
    r.update(1 / 60)
    put(r, 3.1)
    for (let i = 0; i < 4; i++) {
      r.update(1 / 60)
      expect(a.calls.at(-1)!.state.speed).toBe(0)
    }
    expect(a.root.position.z).toBeCloseTo(3.1, 3)
  })

  it('V goes round the three views (eyes, over the shoulder, from the front) when a body is set, logs it and tells the listeners; without a body V stays the kick', () => {
    const r = room()
    const seen: unknown[] = []
    r.on('camera', (m) => seen.push(m))
    key('KeyV')
    expect(r.cameraMode).toBe('first')
    r.setAvatar(fakeAvatar())
    key('KeyV')
    expect(r.cameraMode).toBe('third')
    // from the front the body is still seen from outside
    key('KeyV')
    expect(r.cameraMode).toBe('third')
    key('KeyV')
    expect(r.cameraMode).toBe('first')
    expect(seen).toEqual(['third', 'first'])
    const entries = r.log.entries({ channel: 'action', type: 'camera' })
    expect(entries.map((e) => e.data?.mode)).toEqual(['third', 'first'])
    expect(entries[0]!.text).toBe('View: 3rd person')
  })

  it('the log line is in pt-BR with that locale', () => {
    const r = room({ locale: 'pt-BR' })
    r.setAvatar(fakeAvatar())
    r.setCameraMode('third')
    expect(r.log.entries({ type: 'camera' })[0]!.text).toBe('Câmera: 3ª pessoa')
  })

  it('shows the camera behind the player for the render only, and puts it back', () => {
    const r = room()
    r.setAvatar(fakeAvatar())
    r.look([0, 1.7, 5], [0, 1.7, -10])
    r.setCameraMode('third')
    const eye = r.camera.position.clone()
    const restore = r.applyCamera()
    expect(r.camera.position.z).toBeGreaterThan(eye.z + 3)
    expect(r.camera.position.x).toBeCloseTo(eye.x + 0.9, 1)
    restore()
    expect(r.camera.position.distanceTo(eye)).toBeLessThan(1e-9)
    r.setCameraMode('first')
    const restoreFirst = r.applyCamera()
    expect(r.camera.position.distanceTo(eye)).toBeLessThan(1e-9)
    restoreFirst()
  })

  it('the camera does not go through the wall behind the player', () => {
    const r = room()
    r.setAvatar(fakeAvatar())
    const wallZ = (r.world.state('target_wall') as unknown as { position?: [number, number, number] } | null)?.position?.[2] ?? -13
    r.look([0, 1.7, wallZ + 1.6], [0, 1.7, wallZ + 10]) // back to the target wall
    r.setCameraMode('third')
    const restore = r.applyCamera()
    expect(r.camera.position.z).toBeGreaterThan(wallZ)
    expect(r.camera.position.z).toBeLessThan(wallZ + 1.6 + 3.7)
    restore()
  })

  it('the camera comes back out once the wall is behind it no more, easing and not jumping', () => {
    const r = room()
    r.setAvatar(fakeAvatar())
    const wallZ = (r.world.state('target_wall') as unknown as { position?: [number, number, number] } | null)?.position?.[2] ?? -13
    r.look([0, 1.7, wallZ + 1.6], [0, 1.7, wallZ + 10])
    r.setCameraMode('third')
    r.update(1 / 60)
    const boomOf = (): number => {
      const eyeZ = r.camera.position.z
      const restore = r.applyCamera()
      const boom = Math.abs(r.camera.position.z - eyeZ)
      restore()
      return boom
    }
    const pulledIn = boomOf()
    expect(pulledIn).toBeLessThan(2)
    r.look([0, 1.7, wallZ + 12], [0, 1.7, wallZ + 20])
    const booms: number[] = []
    for (let i = 0; i < 180; i++) {
      r.update(1 / 60)
      booms.push(boomOf())
    }
    expect(booms[booms.length - 1]).toBeGreaterThan(3.5)
    const steps = booms.slice(1).map((boom, i) => boom - booms[i]!)
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-9)
    expect(Math.max(...steps)).toBeLessThan(0.2)
    expect(steps.slice(1).every((step, i) => step <= steps[i]! + 1e-9)).toBe(true)
  })

  // wide: the shoulder camera's ray is off to one side, and now it has a floor to land on if it misses
  const wideCrate = { ...crateItem, spec: { ...crate, parts: [{ ...crate.parts[0]!, mass: 5, shape: { kind: 'box' as const, size: [4, 3, 0.4] as [number, number, number] }, position: [0, 1.5, 0] as [number, number, number] }] } }
  // drawn as wide as the world knows it: a round lands where the crate is drawn (`DestructionWorld.setSurfaceTracer`), so the drawing and the shape agree
  const drawnWide = {
    ...wideCrate,
    build: (T: unknown) => {
      const three = T as typeof THREE
      const m = new three.Mesh(new three.BoxGeometry(4, 3, 0.4), new three.MeshStandardMaterial())
      m.name = 'body'
      m.position.y = 1.5
      const g = new three.Group()
      g.add(m)
      return g
    },
  }

  it('shots keep leaving the eye toward what the camera sees', () => {
    const r = room({ catalog: [drawnWide] })
    r.setAvatar(fakeAvatar())
    r.spawn('crate', [0, 0, -4], 0)
    r.look([0, 1.7, 0], [0, 0.2, -4])
    r.setCameraMode('third')
    r.setTool('glock_17')
    r.waitUntilReady()
    const before = r.tool.ammo
    r.use()
    expect(r.tool.ammo).toBe(before - 1)
    expect(r.log.entries({ type: 'shoot' })).toHaveLength(1)
    expect(r.log.entries({ type: 'hole' }).length + r.log.entries({ type: 'dent' }).length).toBeGreaterThan(0)
  })

  it('a carried item follows the avatar hand in both views', () => {
    const r = room({ catalog: [wideCrate] })
    const a = fakeAvatar()
    r.setAvatar(a)
    r.look([0, 1.7, 0], [0, 0.2, -1.5])
    r.spawn('crate', [0, 0, -1.5], 0)
    r.setCameraMode('third')
    expect(r.grab()).toBe(true)
    for (let i = 0; i < 120; i++) r.update(1 / 60)
    const hand = a.handSocket.getWorldPosition(new THREE.Vector3())
    const crateRoot = r.spawned()[0]!.root
    expect(crateRoot.position.distanceTo(hand)).toBeLessThan(0.6)
    r.setCameraMode('first')
    for (let i = 0; i < 120; i++) r.update(1 / 60)
    expect(crateRoot.position.distanceTo(hand)).toBeLessThan(0.6)
  })
})

describe('the view a body lets the player pitch', () => {
  const lockedRoom = (): { r: TestRoom; a: Fake; look: (dy: number) => void } => {
    const renderer = stubRenderer()
    const r = room({ renderer })
    const a = fakeAvatar()
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => renderer.domElement })
    document.dispatchEvent(new Event('pointerlockchange'))
    const look = (dy: number): void => {
      const event = new MouseEvent('mousemove')
      Object.defineProperty(event, 'movementX', { value: 0 })
      Object.defineProperty(event, 'movementY', { value: dy })
      window.dispatchEvent(event)
      r.update(1 / 60)
    }
    return { r, a, look }
  }
  const pitchOf = (a: Fake): number => a.calls.at(-1)!.state.pitch
  const unlock = (): void => {
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null })
    document.dispatchEvent(new Event('pointerlockchange'))
  }

  it('keeps the view within the range the body declares, down and up, and brings a pitch already past it inside at once', () => {
    const { r, a, look } = lockedRoom()
    a.pitchRange = () => ({ down: 1.0, up: 0.6 })
    r.setAvatar(a)
    look(-300) // 0.66 rad up
    expect(pitchOf(a)).toBeCloseTo(0.6, 6)
    look(5000) // far down
    expect(pitchOf(a)).toBeCloseTo(-1.0, 6)
    look(-100)
    expect(pitchOf(a)).toBeCloseTo(-1.0 + 100 * 0.0022, 6)
    // already past the range when a body is set: brought inside it that frame
    r.setAvatar(null)
    look(-2000)
    r.setAvatar(a)
    r.update(1 / 60)
    expect(pitchOf(a)).toBeCloseTo(0.6, 6)
    unlock()
  })

  it('a body without a range keeps the room limits (about 86 degrees each way), and so does the room once the ranged body is taken away', () => {
    const { r, a, look } = lockedRoom()
    r.setAvatar(a)
    look(-5000)
    expect(pitchOf(a)).toBeCloseTo(1.5, 6)
    look(10000)
    expect(pitchOf(a)).toBeCloseTo(-1.5, 6)
    const ranged = fakeAvatar()
    ranged.pitchRange = () => ({ down: 0.5, up: 0.5 })
    r.setAvatar(ranged)
    look(0)
    expect(pitchOf(ranged)).toBeCloseTo(-0.5, 6)
    r.setAvatar(a)
    look(10000)
    expect(pitchOf(a)).toBeCloseTo(-1.5, 6)
    unlock()
  })
})
