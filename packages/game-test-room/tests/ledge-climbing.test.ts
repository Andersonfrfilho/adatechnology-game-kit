// Jump, take the edge and climb onto it (docs/checklist-ajustes.md 10.18): the player in front of a wall of the houses (`wallPiece`) jumps and is on it, or past it,
// within a few seconds; a wall higher than the body's jump and reach (3.06 m) refuses it and the jump stays a jump; a free pantry hung on tips toward the player.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { furnitureSpec, wallPiece } from '@adatechnology/game-floorplan-three'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import type { TestableModule } from '@adatechnology/game-contracts'
import type { ScenarioContext, TestRoom } from '../src'
import type { RoomAvatar, RoomAvatarState, RoomVaultWall } from '../src/avatar'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { householdArea } from './support/household-room'
import { roomPhysics } from './support/room-physics'

const STEP = 1 / 60
const holdKey = (code: string, down: boolean): void => void window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const run = (room: TestRoom, seconds: number): void => {
  for (let t = 0; t < seconds; t += STEP) room.update(STEP, { live: true })
}

const walls = { garden: wallPiece(THREE, { w: 3, h: 0.95, house: { document: fakeDocument as unknown as Document } }), low: wallPiece(THREE, { w: 3, h: 1.8, house: { document: fakeDocument as unknown as Document } }), high: wallPiece(THREE, { w: 3, h: 3.5, house: { document: fakeDocument as unknown as Document } }) }
const wallModule: TestableModule<ScenarioContext> = {
  id: 'climb_walls',
  name: 'Climb walls',
  group: 'Climb',
  items: () => [
    ...Object.entries(walls).map(([id, wall]) => ({ id: `wall_${id}`, name: id, movable: false, build: (T: unknown) => wall.build(T as typeof THREE), spec: wall.spec as DestructibleSpec, ...(wall.follow ? { follow: wall.follow } : {}) })),
  ],
  scenarios: () => [],
}

/** The player 0.6 m in front of the drawn face of `piece`, then walked up against it. */
function walkUpTo(room: TestRoom, root: THREE.Object3D): void {
  room.look([0, 1.7, new THREE.Box3().setFromObject(root).max.z + 0.6], [0, 1.7, -10])
  holdKey('KeyW', true)
  run(room, 1)
  holdKey('KeyW', false)
  run(room, 0.2)
}

const jump = (room: TestRoom): void => {
  holdKey('Space', true)
  run(room, 0.1)
  holdKey('Space', false)
}

/** The room with the wall laid at z = -3 across the way, the player 0.6 m in front of its face looking at it. */
function roomWithWall(id: 'wall_garden' | 'wall_low' | 'wall_high'): { room: TestRoom; dispose: () => void } {
  const room = makeRoom({ scenery: { table: null, shelf: null, target_wall: null } as never })
  room.loadModule(wallModule)
  const piece = room.spawn(id, [0, 0, -3], 0)
  run(room, 0.5)
  walkUpTo(room, piece.root)
  return { room, dispose: () => room.dispose() }
}

/** A body that goes over a low wall in one second, its place 1.4 m on. */
const VAULTER = (walls: RoomVaultWall[], times: number[]): RoomAvatar =>
  ({
    root: new THREE.Group(),
    vault: (wall: RoomVaultWall) => (walls.push(wall), wall.height < 1.05 ? { front: 0.6, span: () => ({ from: 0, to: 1 }), along: (time: number) => 1.4 * time } : null),
    update: (_dt: number, state: RoomAvatarState) => void (state.vault && times.push(state.vault.time)),
    dispose: () => undefined,
  }) as unknown as RoomAvatar

describe('a low wall in front of a body that vaults', () => {
  it('is gone over in one move, measured as it stands, and the player is on its feet past it', { timeout: 120000 }, () => {
    const { room, dispose } = roomWithWall('wall_garden')
    const measured: RoomVaultWall[] = []
    const times: number[] = []
    try {
      const avatar = VAULTER(measured, times)
      room.setAvatar(avatar)
      run(room, 0.2)
      jump(room)
      let highest = 0
      for (let t = 0; t < 1.6; t += STEP) {
        room.update(STEP, { live: true })
        highest = Math.max(highest, avatar.root.position.y)
      }
      expect(room.log.entries({ type: 'wall_vault' })).toHaveLength(1)
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(0)
      expect(measured[0]!.height).toBeGreaterThan(0.8)
      expect(measured[0]!.height).toBeLessThan(1.05)
      expect(measured[0]!.depth).toBeLessThan(0.3)
      expect(times.length).toBeGreaterThan(40)
      // carried level: the body's own move takes it over the wall
      expect(highest).toBeLessThan(0.1)
      const [, y, z] = room.playerPosition
      expect(z).toBeLessThan(-3.2)
      expect(y).toBeLessThan(0.2)
    } finally {
      dispose()
    }
  })

  it('a wall the body cannot vault is climbed as any edge', { timeout: 120000 }, () => {
    const { room, dispose } = roomWithWall('wall_low')
    try {
      room.setAvatar(VAULTER([], []))
      run(room, 0.2)
      jump(room)
      run(room, 1)
      expect(room.log.entries({ type: 'wall_vault' })).toHaveLength(0)
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(1)
    } finally {
      dispose()
    }
  })
})

describe('jump, take the edge and climb', () => {
  it('in front of a wall of 1.8 m a jump takes its edge and the player is up on it (or past it) within 3 s', { timeout: 120000 }, () => {
    const { room, dispose } = roomWithWall('wall_low')
    try {
      const from = room.playerPosition
      holdKey('Space', true)
      run(room, 0.1)
      holdKey('Space', false)
      let seconds = 0
      for (; seconds < 4 && !room.log.entries({ type: 'ledge_top' }).length; seconds += STEP) room.update(STEP, { live: true })
      run(room, 0.5)
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(1)
      expect(seconds).toBeLessThan(3)
      const at = room.playerPosition
      // over or past the wall's face, not back where it jumped from
      expect(at[2]).toBeLessThan(from[2] - 0.6)
      expect(at[1] > 1.5 || at[2] < -3.2).toBe(true)
    } finally {
      dispose()
    }
  })

  it('a wall of 3.5 m is higher than the jump and the arms reach: refused as too high, the player stays in front of it', { timeout: 120000 }, () => {
    const { room, dispose } = roomWithWall('wall_high')
    try {
      const from = room.playerPosition
      holdKey('Space', true)
      run(room, 0.1)
      holdKey('Space', false)
      run(room, 1.5)
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(0)
      const refused = room.log.entries({ type: 'ledge_refused' })
      expect(refused).toHaveLength(1)
      expect((refused[0]!.data as { reason: string }).reason).toBe('too_high')
      expect(Math.abs(room.playerPosition[2] - from[2])).toBeLessThan(0.3)
    } finally {
      dispose()
    }
  })

  it('a free pantry (2 m, 50 kg, 45 cm deep) does not hold the body hanging on its top: refused as too light, and it tips toward the player', { timeout: 120000 }, async () => {
    const room = makeRoom({ scenery: { table: null, shelf: null, target_wall: null } as never })
    room.loadModule(await householdArea())
    try {
      const shelf = room.spawn('pantry', [0, 0, -3], 0)
      run(room, 1)
      const upright = new THREE.Vector3(0, 1, 0).applyQuaternion(shelf.root.quaternion).y
      // close in front of it, not walked into (the body would push it over)
      room.look([0, 1.7, new THREE.Box3().setFromObject(shelf.root).max.z + 0.42], [0, 1.7, -10])
      run(room, 0.3)
      jump(room)
      run(room, 2.5)
      const refused = room.log.entries({ type: 'ledge_refused' })
      expect(refused.map((entry) => (entry.data as { reason: string }).reason)).toEqual(['too_light'])
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(0)
      // the body's weight tipped it: its up is no longer up
      expect(upright).toBeGreaterThan(0.99)
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(shelf.root.quaternion).y).toBeLessThan(0.9)
    } finally {
      room.dispose()
    }
  })

  it('on top of a wardrobe (fixed, 2.1 m) the climb ends standing on its top, not put down on its lowest shelf inside it', { timeout: 120000 }, async () => {
    const room = makeRoom({ physics: roomPhysics(), scenery: { table: null, shelf: null, target_wall: null } as never })
    room.loadModule(await householdArea())
    try {
      const wardrobe = room.spawn('wardrobe', [0, 0, -3], 0)
      run(room, 1)
      const box = new THREE.Box3().setFromObject(wardrobe.root)
      room.look([0, 1.7, box.max.z + 0.5], [0, 1.7, -10])
      run(room, 0.3)
      holdKey('KeyW', true)
      run(room, 0.5)
      jump(room)
      holdKey('KeyW', false)
      for (let seconds = 0; seconds < 4 && !room.log.entries({ type: 'ledge_top' }).length; seconds += STEP) room.update(STEP, { live: true })
      run(room, 1)
      expect(room.log.entries({ type: 'ledge_top' })).toHaveLength(1)
      // where the eye of the climb put the feet: the top, a second later still
      expect(room.playerPosition[1]).toBeCloseTo(box.max.y, 1)
    } finally {
      room.dispose()
    }
  })

  it('under the eaves of a pergola (beam at 2.36-2.60 m, within reach 2.25 + jump 0.81 = 3.06 m, open underneath), jumping takes the eaves and climbs onto the top', { timeout: 120000 }, () => {
    const pergola = furnitureSpec(THREE, 'pergola', { document: fakeDocument as unknown as Document })
    const room = makeRoom({ physics: roomPhysics(), scenery: { table: null, shelf: null, target_wall: null } as never })
    room.loadModule({
      id: 'climb_pergola',
      name: 'Climb pergola',
      group: 'Climb',
      items: () => [{ id: 'pergola', name: 'pergola', movable: false, build: (T: unknown) => pergola.build(T as typeof THREE), spec: pergola.spec as DestructibleSpec }],
      scenarios: () => [],
    })
    try {
      const piece = room.spawn('pergola', [0, 0, -3], 0)
      run(room, 0.5)
      const box = new THREE.Box3().setFromObject(piece.root)
      // Stand in front of the open span (x = 0, between the corner posts) facing the front eaves
      room.look([0, 1.7, box.max.z + 0.35], [0, 1.7, -10])
      run(room, 0.2)
      jump(room)
      let seconds = 0
      for (; seconds < 4 && !room.log.entries({ type: 'ledge_top' }).length; seconds += STEP) room.update(STEP, { live: true })
      run(room, 0.5)
      expect(room.log.entries({ type: 'ledge_climb' })).toHaveLength(1)
      expect(room.log.entries({ type: 'ledge_top' })).toHaveLength(1)
      expect(room.playerPosition[1]).toBeGreaterThan(2.2)
    } finally {
      room.dispose()
    }
  })
})
