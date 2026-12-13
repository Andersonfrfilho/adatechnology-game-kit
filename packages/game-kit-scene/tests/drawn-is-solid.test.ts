// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import { describe, expect, it } from 'vitest'

import { measureDrawn, problemsOf } from './drawn-is-solid-helper'
import type { DrawnDebt } from './drawn-is-solid-helper'
import { makeHousesRoom } from './houses-scene-helper'

/** What the house draws and the world does not own yet. Each entry only shrinks. */
const HOUSE_DEBT: readonly DrawnDebt[] = [
  { match: /\/lot\/|^merge:cloth/, why: 'lot items (barbecue, laundry sink, kennel, clothes line, service post) and the top of the wall have no part (R7, R16)', groups: 6 },
  { match: /\/veg\//, why: 'the lot plants are one merged mesh per group, not world objects (R27 of the lot)', groups: 3 },
  { match: /\/(roof|tN)\/|roof_framing/, why: 'roof layers and gables (roof/, worked on apart)', groups: 7 },
  { match: /\/fN\/|^part:tank|^part:lid_water/, why: 'wall finishes, frames and the water tank drawn over or beside their parts', groups: 9 },
  { match: /^part:(conduit|boxes|pipe|drain)/, why: 'installations drawn inside walls and thinner than their parts (utilities/, worked on apart)', groups: 10 },
  { match: /^(part|ix|dyn|static|merge):/, why: 'moving parts of the interactive objects of the house find no owner in the destruction world', groups: 35 },
]

/** What the street draws that is no object of the world yet, and is not of this fix. */
const STREET_DEBT: readonly DrawnDebt[] = [
  { match: /^network:(mv|lv|telecom|drops)$/, why: 'a wire is no object of the world: it is cut through its pole or insulator', groups: 4 },
  { match: /^network:surface|^street:(kerb|beds|parking)$/, why: 'covers, boxes, kerbs, bed stones and bay paint are no objects of the world', groups: 4 },
]

describe('what is drawn is solid: the house on its street', () => {
  it('a ray and a walking body find every drawn thing, but for the listed debt', async () => {
    const room = await makeHousesRoom({ withStreet: true })
    const measure = measureDrawn({ roots: room.roots(), world: room.world.destruction.world, blocked: room.blocked })
    console.log([...measure].map(([name, group]) => `${name} u=${group.unowned}/${group.points} o=${group.open}/${group.walkPoints}`).join('\n'))
    expect(problemsOf(measure, [...STREET_DEBT, ...HOUSE_DEBT])).toEqual({ broken: [], paid: [] })
  }, 600000)
})
