// The doorway of a house is open air where the leaf is not. The frame (`jamb:<door>`) is one part of the destruction world made of its two jambs and its head: it
// declares the opening between them as its aperture, as a window frame does with its glass, or the part's box fills the whole doorway. And the leaf (`door:<door>`)
// is measured where it stood when the house was built: when it swings, its part goes with it (`HouseDestruction.pose`). Before either, smoke blown at an open door
// stopped in the middle of it, and a round or a body met an invisible frame and a shut leaf there (CLAUDE.md §12: nothing invisible collides).
import { createDestruction } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'

const cases = [['casaA', 1], ['sobrado', 3], ['mercado', 2]] as const

describe('the doorway of a house', () => {
  for (const [template, seed] of cases) {
    it(`${template}: a ray across the middle of every doorway, a metre over its floor, meets the leaf when the door is shut and nothing of the door when it is open`, () => {
      const world = createDestruction({ seed: 1 })
      const plan = planOf(template, seed)
      const { house } = houseOf(plan, { destruction: world })
      house.destruction.activate()
      house.group.updateMatrixWorld(true)
      const met: string[] = []
      const across = (state: string): void => {
        for (const door of plan.doors) {
          const y = ((plan.floors[door.floor] as { y0?: number } | undefined)?.y0 ?? 0) + 1
          const alongU = door.axis === 'u'
          // the plan's (u, v) is the house's own (x, z): from half a metre on one side of the wall, through the middle of the opening, to half a metre past it
          const start = house.group.localToWorld(new THREE.Vector3(alongU ? door.at : door.pos - 0.5, y, alongU ? door.pos - 0.5 : door.at))
          const hit = world.raycast([start.x, start.y, start.z], alongU ? [0, 0, 1] : [1, 0, 0], 1)
          // shut, the leaf is what the ray meets; open, a swinging leaf stands along the wall at its hinge, out of the middle of the doorway
          if (hit?.part === `jamb:${door.id}`) met.push(`${door.id} (${state}): the frame`)
          if (state === 'shut' && !door.blocked && hit?.part !== `door:${door.id}`) met.push(`${door.id} (shut): ${hit?.part ?? 'nothing'}, not its leaf`)
          if (state === 'open' && door.model !== 'steel' && hit?.part === `door:${door.id}`) met.push(`${door.id} (open): its leaf, still shut in the world`)
        }
      }
      for (const door of plan.doors) if (house.doors.find((leaf) => leaf.id === door.id)?.open) house.toggleDoor(door.id)
      for (let i = 0; i < 120; i++) house.update(1 / 60)
      across('shut')
      for (const door of plan.doors) house.toggleDoor(door.id)
      for (let i = 0; i < 120; i++) house.update(1 / 60)
      across('open')
      expect(plan.doors.length).toBeGreaterThan(1)
      expect(met).toEqual([])
    })
  }
})
