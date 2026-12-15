// The player walks through every door of a house in the real room, with the keys and the physics body: in from one side and back from the other, the door open.
// A 0.7 m opening left 0.60 m between its jambs, for a body 0.64 m across with its skin: the bathroom of a one-storey house could not be entered.
import { engine } from '@adatechnology/game-floorplan'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import { createFloorplanTestModule } from '@adatechnology/game-floorplan-three/testing'
import { defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'
import { roomPhysics } from './support/room-physics'

const STEP = 1 / 60
/** How far before the door's wall the walk starts, and how far past it the body must get (m). */
const FROM = 0.7
const PAST = 0.45
const ARENA = 40

const key = (code: string, down: boolean): void => void window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))

describe('the doors of a house, walked in the room', () => {
  it('single_storey_a: every door is walked through, both ways, the bathroom one too', { timeout: 300_000 }, () => {
    registerResidential(engine)
    registerStructure(engine)
    const room = makeRoom({ physics: roomPhysics(), arenaSize: ARENA, scenery: { table: null, shelf: null, target_wall: null } as never })
    const area = createFloorplanTestModule({ engine, arenaSize: ARENA, world: room.world, renderer: room.renderer, template: 'single_storey_a', house: { document: fakeDocument, vegetation: { GameVegetationSpecies: defaultVegetationSpecies() } } } as never)
    try {
      room.loadModule(area)
      room.openArea('floorplan_area')
      area.build()
      const run = (seconds: number): void => {
        for (let i = 0; i < seconds * 60; i++) room.update(STEP, { live: true })
      }
      run(1)
      const { house, plan } = area.houses[0]!
      const stopped: string[] = []
      for (const door of plan.doors.filter((d) => !d.blocked)) {
        if (!house.doors.find((leaf) => leaf.id === door.id)?.open) house.toggleDoor(door.id)
        run(2)
        /** A point `through` metres across the door's wall from its middle, in the plan (`[u, v]`). */
        const at = (through: number): [number, number] => (door.axis === 'u' ? [door.at, door.pos + through] : [door.pos + through, door.at])
        for (const side of [-1, 1]) {
          const [u0, v0] = at(side * FROM)
          const [u1, v1] = at(-side * FROM * 2)
          const from = house.group.localToWorld(new THREE.Vector3(u0, house.y0(door.floor), v0))
          const to = house.group.localToWorld(new THREE.Vector3(u1, house.y0(door.floor), v1))
          room.look([from.x, from.y + 1.7, from.z], [to.x, to.y + 1.7, to.z])
          run(0.3)
          key('KeyW', true)
          run(1.3)
          key('KeyW', false)
          run(0.3)
          const [x, y, z] = room.playerPosition
          const end = house.group.worldToLocal(new THREE.Vector3(x, y, z))
          const through = (door.axis === 'u' ? end.z : end.x) - door.pos
          if (through * -side < PAST) stopped.push(`${door.id} (${door.a} to ${door.b}, ${door.width} m) from side ${side}: stopped ${through.toFixed(2)} m from the wall`)
        }
      }
      expect(plan.doors.length).toBeGreaterThan(3)
      expect(stopped).toEqual([])
    } finally {
      room.dispose()
    }
  })
})
