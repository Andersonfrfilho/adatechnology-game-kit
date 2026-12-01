// The player's body as a piece's control moves it (`ControlledBody`, CLAUDE.md §18): the piece times the use (here a fixture that does what the SDK of the
// object does), the room moves and draws the body: standing at the piece's spot facing it with the walk held (a man peeing in a toilet, a plunger worked), or
// seated on the piece's seat and up again when the piece says the seconds are over; and the body's sex told to the piece.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { ControlBodyAction, ControlledBody, ItemControls, ItemControlsHost, ItemSeat } from '@adatechnology/game-contracts'

import { demoItems } from './fixtures/demo-items'
import { makeRoom } from './helpers'
import type { RoomAvatar, RoomAvatarState, TestRoomItem } from '../src'

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const run = (room: ReturnType<typeof makeRoom>, seconds: number): void => {
  for (let i = 0; i < seconds * 60; i++) room.update(1 / 60)
}

const SEAT: ItemSeat = { id: 'seat', pose: 'sit', pos: [0, 0.42, 0.06], ry: 0, exit: [0, 0, 0.65] }
const STAND: ControlBodyAction = { pose: 'relieve_stand', seconds: 2, at: [0, 0, 0.62], faces: [0, 0.3, 0.12] }
const SIT: ControlBodyAction = { pose: 'relieve_sit', seconds: 2, seat: 'seat' }

/** A low block with a seat, whose one control runs `body` on the host's body for its seconds and keeps the sex the host told it and what the body refused. */
const fixture = (body: ControlBodyAction, told: Array<string | null>): TestRoomItem => ({
  id: 'fixture',
  name: 'fixture',
  group: 'Furniture',
  build: (T) => {
    const root = new T.Group()
    const block = new T.Mesh(new T.BoxGeometry(0.4, 0.4, 0.5), new T.MeshStandardMaterial())
    block.position.set(0, 0.2, 0)
    root.add(block)
    return root
  },
  spec: { name: 'fixture', parts: [{ id: 'body', material: 'ceramic', mass: 30, shape: { kind: 'box', size: [0.4, 0.4, 0.5] }, position: [0, 0.2, 0] }], joints: [] },
  movable: false,
  seats: [SEAT],
  controls: (): ItemControls => {
    let running: { body: ControlledBody; time: number } | null = null
    return {
      list: () => [{ id: 'use', label: 'Use it', available: true }],
      run: (_id, host: ItemControlsHost) => {
        const lent = host.body?.() ?? null
        told.push(lent?.sex ?? null)
        const why = lent ? lent.blocked(body) : 'no body'
        if (why || !lent?.begin(body)) return { ok: false, text: why ?? 'refused' }
        running = { body: lent, time: 0 }
        return { ok: true, text: 'used', body }
      },
      update: (dt) => {
        if (!running) return
        running.time += dt
        if (!running.body.step(running.time, Math.min(1, running.time / body.seconds))) running = null
        else if (running.time >= body.seconds) {
          running.body.end()
          running = null
        }
      },
      dispose: () => undefined,
    }
  },
})

/** A body that keeps what the room hands it each frame. */
const recordingAvatar = (sex: 'male' | 'female'): { avatar: RoomAvatar; states: RoomAvatarState[] } => {
  const states: RoomAvatarState[] = []
  const avatar: RoomAvatar = {
    root: new THREE.Group(),
    sex,
    update: (_dt, state) => void states.push({ ...state }),
    eye: (out = new THREE.Vector3()) => out.set(0, 1.6, 0),
  }
  return { avatar, states }
}

const roomWith = (body: ControlBodyAction, sex: 'male' | 'female') => {
  const told: Array<string | null> = []
  const room = makeRoom({ catalog: [...demoItems('en'), fixture(body, told)], scenery: { table: null, shelf: null } })
  const { avatar, states } = recordingAvatar(sex)
  room.setAvatar(avatar)
  room.spawn('fixture', [0, 0, -3], 0)
  room.look([0, 1.7, -1.6], [0, 0.3, -2.9])
  return { room, states, told }
}
const useIt = (): void => {
  press('KeyU')
  // the menu of the room made last (each room adds its own)
  const menu = [...document.querySelectorAll<HTMLElement>('[data-action-menu]')].at(-1)
  const button = [...(menu?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => b.dataset.action === 'control:use')
  button?.click()
}

describe('what the body does while a control runs', () => {
  it('stands at the spot facing the piece, the walk held, with the pose handed to the body until the seconds end', () => {
    const { room, states, told } = roomWith(STAND, 'male')
    useIt()
    expect(told).toEqual(['male'])
    run(room, 1)
    // the spot is 0.62 m in front of the piece at z -3, facing it (-z)
    expect(room.playerPosition[0]).toBeCloseTo(0, 2)
    expect(room.playerPosition[2]).toBeCloseTo(-2.38, 2)
    expect(room.camera.getWorldDirection(new THREE.Vector3()).z).toBeLessThan(-0.3)
    expect(states.at(-1)?.fixture).toMatchObject({ pose: 'relieve_stand' })
    expect(states.at(-1)?.fixture?.progress).toBeGreaterThan(0.3)
    press('KeyW')
    run(room, 0.3)
    expect(room.playerPosition[2]).toBeCloseTo(-2.38, 2)
    run(room, 1.5)
    expect(states.at(-1)?.fixture ?? null).toBeNull()
  })

  it('sits on the piece’s seat for the seconds and gets up at its exit', () => {
    const { room, states, told } = roomWith(SIT, 'female')
    useIt()
    expect(told).toEqual(['female'])
    run(room, 1)
    expect(room.seat).toMatchObject({ seatId: 'seat', pose: 'sit' })
    expect(states.at(-1)?.seat).toMatchObject({ pose: 'sit' })
    expect(states.at(-1)?.fixture ?? null).toBeNull()
    run(room, 3)
    expect(room.seat).toBeNull()
  })

  it('a seat the piece does not have is refused before the body moves', () => {
    const { room, told } = roomWith({ pose: 'relieve_sit', seconds: 2, seat: 'throne' }, 'male')
    useIt()
    expect(told).toEqual(['male'])
    run(room, 1)
    expect(room.seat).toBeNull()
  })
})
