import { GROUND } from '../types'
import { unionOf } from '../geometry'
import type { Rect } from '../types'
import type { BuildContext } from './context'

/** Half the side of a balcony's pillar, m (20 cm, NBR 6118). */
const HALF = 0.1
/** Under this (m) a pillar is no more than a pad: the slab is cast down to the ground. */
const SHORTEST_PILLAR = 0.3
/** A corner this near the house (m) is at its floor's edge. */
const REACH = 0.15

const around = (u: number, v: number, half: number): Rect => [u - half, v - half, u + half, v + half]

/** Cantilevered balconies: a slab tied to the floor of its storey, or, on the ground floor, on that floor and pillars of its own where it stands above the ground and on the ground itself where it does not. */
export function addBalconies(context: BuildContext): void {
  const { builder, construction, system } = context
  for (const room of context.source.rooms.filter((r) => r.type === 'balcony' && r.floor >= 0)) {
    const floor = room.floor
    const box = unionOf(room.parts)
    const base = floor === 0 ? undefined : context.baseOf(floor)
    const deck = builder.add({ id: `slab_${floor}_${room.id}`, role: 'slab', material: construction.frame.slabs, aabb: box, y0: context.level(floor) - system.slabThickness, y1: context.level(floor) }, { floor })
    if (base) {
      builder.rest(deck, base, system.joints.slab)
      continue
    }
    const under = context.level(floor) - system.slabThickness
    if (context.visorSections) {
      // the Visor de casas 3D: one 16 cm pillar at a corner
      const pillar = builder.add({ id: `balcony_column_${room.id}`, role: 'column', material: construction.frame.pillars, aabb: around(box[0], box[1], 0.08), y0: 0, y1: under }, { floor: 0 })
      builder.rest(pillar, GROUND, 'rebar')
      builder.rest(deck, pillar, 'rebar')
      continue
    }
    if (under < SHORTEST_PILLAR) {
      // no room for a pillar under it: cast on the ground, which holds it over all of itself
      deck.y0 = Math.min(deck.y0, 0)
      deck.mass = Math.max(1, Math.round((deck.mass * (deck.y1 - deck.y0)) / system.slabThickness))
      builder.rest(deck, GROUND, 'resting')
      continue
    }
    // tied to the floor of the house along its inner edge, and a 20 cm pillar (NBR 6118) under each corner that floor does not reach
    const house = context.baseOf(floor)
    const isHeld = house !== undefined && house !== GROUND
    if (isHeld) builder.rest(deck, house, system.joints.slab)
    const [u0, v0, u1, v1] = context.houseBox
    const corners = [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]] as const
    corners.forEach(([u, v], k) => {
      if (isHeld && u > u0 - REACH && u < u1 + REACH && v > v0 - REACH && v < v1 + REACH) return
      const inside = [u === box[0] ? u + HALF : u - HALF, v === box[1] ? v + HALF : v - HALF] as const
      const pillar = builder.add({ id: `balcony_column_${room.id}_${k}`, role: 'column', material: construction.frame.pillars, aabb: around(...inside, HALF), y0: 0, y1: under }, { floor: 0 })
      builder.rest(pillar, GROUND, 'rebar')
      builder.rest(deck, pillar, 'rebar')
    })
  }
}
