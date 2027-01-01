import { MANNEQUIN_RANGE_ID, createMannequinRangeModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import { createSeizing, knockOutcome } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { expect } from 'vitest'

import { createBodyGuns } from '../../src/fx/body-guns'
import { createBodyShields } from '../../src/fx/body-shields'
import { roomPhysics } from './room-physics'

type RangeOptions = Parameters<typeof createMannequinRangeModule>[0]
type RangePlayer = NonNullable<RangeOptions['player']>

/** The range in the real test room, joined as its page joins them (`examples/characters-test-area/src/range.js`): the room keeps the rounds, the reloads and the shots. */
export const openRangeRoom = async ({ weapon = 'beretta_92fs', camera = 'third' }: { readonly weapon?: string; readonly camera?: 'first' | 'third' } = {}) => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const container = document.body.appendChild(document.createElement('div'))
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer, ui: false })
  registerBodyMaterial(room.world as never)
  const own = room.avatar
  /** Every round fired, by its way. */
  const shots: { readonly direction: readonly number[] }[] = []
  const probe = room.loadModule({ id: 'probe', name: 'Probe', group: 'Test', items: () => [], attach: () => () => undefined })
  expect(probe.problems).toEqual([])
  const module = createMannequinRangeModule({
    locale: 'pt-BR',
    register: (body: { readonly id: string }) => {
      room.world.register(body as never)
      return () => room.world.remove(body.id)
    },
    player: {
      guns: createBodyGuns() as unknown as RangePlayer['guns'],
      shields: createBodyShields as unknown as RangePlayer['shields'],
      disarm: { seizing: createSeizing, knocked: knockOutcome },
      step: (step: object) => room.shovePlayer({ ...step, strength: 0 } as never),
      turnView: (yaw: number) => room.viewControl.turnBy(0, yaw),
      wear: (avatar: unknown) => room.setAvatar((avatar ?? own) as RoomAvatar | null),
      take: (id: string, keepOff = false) => room.setTool(id, { keepOff }),
      reserve: (rounds: number, off: boolean) => {
        const state = off ? room.offTool : room.tool
        if (state) state.reserve = rounds
      },
      takeOff: (id: string | null) => room.setOffTool(id),
      heading: (heading: never) => room.viewControl.setBodyHeading(heading),
    },
  } as unknown as RangeOptions)
  expect(room.loadModule(module).problems).toEqual([])
  room.openArea(MANNEQUIN_RANGE_ID)
  room.setTool(weapon)
  room.setCameraMode(camera)
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      room.update(1 / 60)
      each?.()
    }
  }
  run(0.2)
  await module.ready()
  run(0.5)
  const bench = room.bench(MANNEQUIN_RANGE_ID)!
  const key = (code: string, init: KeyboardEventInit = {}): void => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init }))
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, ...init }))
  }
  /** The guns on the floor or falling to it, in the world. */
  const loose = (): THREE.Vector3[] => {
    const found: THREE.Vector3[] = []
    room.scene.updateMatrixWorld(true)
    room.scene.traverse((object: THREE.Object3D) => {
      if (object.name === 'loose-gun') found.push(object.children[0]!.getWorldPosition(new THREE.Vector3()))
    })
    return found
  }
  /** Runs until `is`, letting what is solved off the frame settle; `again` now and then. */
  const waits = async (is: () => boolean, again?: () => void): Promise<void> => {
    for (let i = 0; i < 150 && !is(); i++) {
      if (i % 10 === 0) again?.()
      run(0.1)
      await new Promise((next) => setTimeout(next, 0))
    }
  }
  const close = (): void => {
    room.dispose()
    container.remove()
  }
  return { room, bench, run, key, loose, waits, close, shots, dom }
}
