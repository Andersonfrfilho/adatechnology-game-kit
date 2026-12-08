import { it } from 'vitest'
import { writeHeapSnapshot } from 'node:v8'
import { fakeRoom } from './helpers/area-room'
import { THREE } from './helpers/houses'
import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { fakeDocument } from './helpers/fake-document'

it('heap per switch', { timeout: 600000 }, () => {
  const room = fakeRoom(process.env.IV ? { house: { document: fakeDocument, interactives: { GameInteractables, GameInteractablesHousehold, GameInteractablesThree } } } as never : {})
  const gc = (globalThis as { gc?: () => void }).gc!
  const plans = ['single_storey_a', 'mansion', 'townhouse']
  const heap: number[] = []
  for (let cycle = 0; cycle < 6; cycle++) {
    for (const template of plans) {
      room.set('template', template)
      room.act('build')
      const house = room.module.houses[0]!.house
      const c = new THREE.Box3().setFromObject(house.group).getCenter(new THREE.Vector3())
      room.world.explode([c.x, 1, c.z], 345600, 18)
      for (const id of room.world.ids()) room.world.hit(id, { type: 'fire', point: [c.x, 0.3, c.z], temperature: 900, radius: 4, duration: 3 })
      room.frame(1)
    }
    room.act('clear')
    room.frame(0.1)
    gc(); gc()
    if (cycle === 2 || cycle === 5) writeHeapSnapshot('/tmp/claude-1000/-home-miyazaki-Documents-personal/822a089f-879d-4bec-b02e-9925280b9f9d/scratchpad/heap-' + cycle + '.heapsnapshot')
    heap.push(Math.round(process.memoryUsage().heapUsed / 1e5) / 10)
    console.log('cycle', cycle, 'heapMB', heap.at(-1), 'ids', room.world.ids().length, 'scene', room.scene.children.length, room.renderer.stats())
  }
})
