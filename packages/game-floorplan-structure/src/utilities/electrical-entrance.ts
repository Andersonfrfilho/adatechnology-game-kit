import type { Plan, PlanDoor } from '@adatechnology/game-floorplan'
import type { Layout } from './electrical'
import { heightOf, keyOf } from './electrical'
import { clamp, round2 } from './shared'
import { atDoor, hasWindowAt } from './wall-points'
import type { WallPoint } from './wall-points'
import type { ElectricMeter } from './types'

const METER_SIZE = { w: 0.35, d: 0.2, h: 0.5 }
/** The service pole stands on the sidewalk this far in front of the lot's front edge (metres), never inside the lot nor past the sidewalk onto the road. */
export const SERVICE_POLE_OUTSIDE_LOT = 0.6
/** Without a lot the street is unknown: the pole stands this far in front of the facade. */
const SERVICE_POLE_NO_LOT = 3
/** With the street's own poles, the entrance post stands this far inside the lot's front edge (metres): behind the front wall, never on the sidewalk. */
export const SERVICE_POST_INSIDE_LOT = 0.35
/** The least front yard (metres) that holds the entrance post clear of the facade; a house with less has its meter on the facade and no post. */
export const SERVICE_POST_MIN_YARD = 1.2

export const mainDoorOf = (plan: Plan): PlanDoor | undefined => plan.doors.find((p) => p.floor === 0 && p.exterior && p.side === 'front') || plan.doors.find((p) => p.floor === 0 && p.exterior)

/** Pole, drop, meter and descent: the meter on the gate pillar (or the facade without a gate); an apartment or shop has it on the facade. */
export function placeEntrance(layout: Layout): void {
  const { plan, electrical } = layout
  const gate = plan.gates.find((g) => g.type === 'pedestrian')
  const door = mainDoorOf(plan)
  const lot = plan.lot
  if (lot && plan.style !== 'commercial') {
    const rect = lot.rect
    const poleU = clamp(gate ? gate.u + 3 : plan.w / 2, rect[0] + 0.5, rect[2] - 0.5)
    const poleV = rect[1] - SERVICE_POLE_OUTSIDE_LOT
    let placed: Omit<ElectricMeter, 'id'>
    if (gate) {
      const direction = gate.u - gate.width / 2 - 0.4 >= rect[0] + 0.3 ? -1 : 1
      placed = { place: 'gate_pillar', u: round2(gate.u + direction * (gate.width / 2 + 0.25)), v: round2(gate.v), y: 1.4, side: 'front', ...METER_SIZE }
    } else placed = { place: 'facade', u: round2(door ? door.at + 1.2 : plan.w / 2), v: -0.1, y: 1.4, side: 'front', ...METER_SIZE }
    const meter: ElectricMeter = Object.assign(placed, { id: 'meter' })
    if (layout.streetPoles) return void (electrical.serviceEntrance = streetEntrance({ plan, meter, poleU: round2(poleU), door }))
    electrical.serviceEntrance = { pole: { u: round2(poleU), v: round2(poleV), h: 7.5 }, drop: [[round2(poleU), round2(poleV), 6.5], [meter.u, meter.v, 2.6]], meter, descent: [[meter.u, meter.v, 2.6], [meter.u, meter.v, 1.65]], internalRun: null }
  } else if (lot === null || plan.style === 'commercial') {
    const front = door ? { u: round2(door.at + 1.0), v: -0.1 } : { u: round2(plan.w / 2), v: -0.1 }
    // a shop on a lot has the pole where a house has it, in front of the lot's edge: 3 m from the facade put it on the road when the lot starts at the facade (the Visor's golden keeps the 3 m)
    if (lot && layout.streetPoles) return void (electrical.serviceEntrance = streetEntrance({ plan, meter: { id: 'meter', place: 'facade', u: front.u, v: front.v, y: 1.4, side: 'front', ...METER_SIZE }, poleU: round2(front.u + 2), door }))
    const poleV = lot && !layout.visor ? round2(lot.rect[1] - SERVICE_POLE_OUTSIDE_LOT) : -SERVICE_POLE_NO_LOT
    electrical.serviceEntrance = {
      pole: { u: round2(front.u + 2), v: poleV, h: 7.5 }, drop: [[round2(front.u + 2), poleV, 6.5], [front.u, front.v, 3.2]],
      meter: { id: 'meter', place: 'facade', u: front.u, v: front.v, y: 1.4, side: 'front', ...METER_SIZE }, descent: [[front.u, front.v, 3.2], [front.u, front.v, 1.65]], internalRun: null,
    }
  }
}

/** With the street's own poles, the entrance post (poste padrão) stands this tall out of the ground (metres): a slim concrete post, not a utility pole. */
export const SERVICE_POST_HEIGHT = 6
/** The drop's anchor on the entrance post (metres): a spool on its street face, high enough that a drop crossing the street clears the road by 5.5 m and the sidewalk by 4.5 m. */
export const SERVICE_POST_ANCHOR = 5.7
/** The spool the drop is tied to stands this far in front of the post's axis, toward the street (metres). */
export const SERVICE_POST_SPOOL_OUT = 0.2
/** The conduit runs down the post's street face this far in front of its axis (metres). */
const SERVICE_POST_CONDUIT_OUT = 0.15
/** A building with no front yard takes the drop on a steel mast up its facade (pontalete), anchored this high (metres) for the same clearances. */
export const SERVICE_FACADE_ANCHOR = 5.6
/** The conduit from the post meets the meter box this far over its top (metres), then drops into it. */
const METER_ENTRY = 0.25

/**
 * The entrance of a house on a street that brings its own poles (`street: true`): the post (padrão) stands inside the lot, `SERVICE_POST_INSIDE_LOT` behind its front edge and right
 * behind the meter when the meter is on the gate pillar; the drop from the street is tied at `SERVICE_POST_ANCHOR` on its street face (`drop[0]`, the only point of the drop) and the
 * conduit runs from there down the post into the meter box (or into the ground, to a meter on the facade further back). A house whose front yard is too shallow for a post has none: the
 * drop is tied to a mast up the facade over its meter (`SERVICE_FACADE_ANCHOR`) and the conduit runs down it.
 */
function streetEntrance({ plan, meter, poleU, door }: { readonly plan: Plan; readonly meter: ElectricMeter; readonly poleU: number; readonly door: PlanDoor | undefined }): NonNullable<Layout['electrical']['serviceEntrance']> {
  const front = plan.lot?.rect[1] ?? 0
  if (-front < SERVICE_POST_MIN_YARD) {
    const facade: ElectricMeter = meter.place === 'facade' ? meter : { ...meter, place: 'facade', u: round2(door ? door.at + 1.2 : plan.w / 2), v: -0.1 }
    const top: [number, number, number] = [facade.u, facade.v, SERVICE_FACADE_ANCHOR]
    return { pole: null, drop: [top], meter: facade, descent: [top, [facade.u, facade.v, round2(facade.y + facade.h / 2)]], internalRun: null, street: true }
  }
  const besideMeter = meter.place === 'gate_pillar'
  const post = { u: besideMeter ? meter.u : poleU, v: round2(front + SERVICE_POST_INSIDE_LOT), h: SERVICE_POST_HEIGHT }
  const face = round2(post.v - SERVICE_POST_CONDUIT_OUT)
  const meterTop = round2(meter.y + meter.h / 2)
  const descent: [number, number, number][] = besideMeter
    ? [[post.u, face, SERVICE_POST_ANCHOR], [post.u, face, round2(meterTop + METER_ENTRY)], [meter.u, meter.v, round2(meterTop + METER_ENTRY)], [meter.u, meter.v, meterTop]]
    : [[post.u, face, SERVICE_POST_ANCHOR], [post.u, face, 0]]
  return { pole: post, drop: [[post.u, round2(post.v - SERVICE_POST_SPOOL_OUT), SERVICE_POST_ANCHOR]], meter, descent, internalRun: null, street: true }
}

/** The distribution panel in the room of the main door, on the wall nearest the meter, clear of doors and windows and of tall furniture. */
export function placePanel(layout: Layout): void {
  const { plan, rooms, electrical, pointsOf } = layout
  const door = mainDoorOf(plan)
  const room = (door && rooms.find((c) => c.id === door.a && c.floor === 0)) || rooms.find((c) => c.floor === 0) || rooms[0]
  if (!room) return
  const meter = electrical.serviceEntrance?.meter
  const targetU = meter ? meter.u : plan.w / 2
  const targetV = meter ? Math.max(0, meter.v) : 0
  let best: { point: WallPoint | undefined; score: number } | null = null
  for (const point of pointsOf.get(keyOf(room)) ?? []) {
    if (point.blocked(1.5) || hasWindowAt(point, 1.5, 0.3) || atDoor(plan, room, point, 0.8)) continue
    const score = Math.hypot(point.u - targetU, point.v - targetV) + (point.exterior ? 0 : 3)
    if (!best || score < best.score) best = { point, score }
  }
  if (!best) best = { point: (pointsOf.get(keyOf(room)) ?? [])[0], score: 0 }
  if (best.point) {
    const p = best.point
    electrical.panel = { id: 'panel', room: room.id, floor: room.floor, u: p.u, v: p.v, y: 1.5, c: p.c, axis: p.axis, pos: p.pos, frontU: p.nu, frontV: p.nv, w: 0.3, h: 0.4, breakers: 0 }
  }
  if (electrical.serviceEntrance && electrical.panel) {
    const entrance = electrical.serviceEntrance
    const meterOf = entrance.meter as ElectricMeter // placeEntrance always sets the meter; only the tap pass clears it, later
    entrance.internalRun = [[meterOf.u, meterOf.v, 0.1], [electrical.panel.u, electrical.panel.v, heightOf(plan, electrical.panel.floor, electrical.panel.y)]]
  }
}
