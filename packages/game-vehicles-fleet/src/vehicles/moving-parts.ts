/**
 * The small moving parts the car builders share: a wiper arm turned on its own spindle and a sliding sunroof (a tinted pane over a dark opening,
 * sliding back over the roof as a spoiler sunroof does). The pieces stay where the builder drew them (the vehicle is the same, byte for byte, parked);
 * the context lists what moves them, and `createVehicleBody` of `game-vehicles-three` turns a wiper about its spindle while it sweeps.
 */
import { markFinishDetail } from '@adatechnology/game-vehicles'

type Vector = { x: number; y: number; z: number }
type Node = { userData: Record<string, unknown>; name: string }

/** Angle a wiper sweeps from rest to the top of its arc, radians. */
export const WIPER_SWEEP = 1.5

/** A parked wiper: from its spindle this far up the glass from the pane's foot, this high over the glass, reaching this far across and climbing this much up the glass on the way (m). */
export const WIPER_FOOT = 0.03
export const WIPER_LIFT = 0.012
export const WIPER_REACH = 0.38
export const WIPER_RISE = 0.05
/** Kept between a parked wiper's tip and the side of its windshield (m): the arm's radius and the glass's side trim. */
export const WIPER_EDGE = 0.05

/**
 * How far an arm parked at `start` (z) reaches towards -z on the windshield `quad` (its half widths at the foot and the top, `hb` and `ht`, and its
 * length `L`): `reach`, or less on a pane too narrow for it, so its tip never passes the side of the glass onto the pillar.
 */
export function wiperReachOn(quad: { readonly hb: number; readonly ht: number; readonly L: number }, start: number, reach: number): number {
  const half = quad.hb + (quad.ht - quad.hb) * ((WIPER_FOOT + WIPER_RISE) / quad.L)
  return Math.max(0, Math.min(reach, start + half - WIPER_EDGE))
}

/** What a wiper piece carries: its arm, the spindle it turns about and the axis (the windshield's normal), in the vehicle's frame. */
export type WiperTag = { readonly arm: number; readonly sweep: number; readonly spindle: readonly [number, number, number]; readonly axis: readonly [number, number, number] }

/** Lists the wiper pieces on the vehicle's context (`c.wipers`). A wiper is a finish of the glass, a rod a few millimetres over it: the colliders
 * leave it out and the windshield under it carries the collision. */
export function tagWiper(params: { context: { wipers?: Array<{ part: Node; tag: WiperTag }> }; parts: readonly Node[]; spindle: Vector; normal: Vector; index: number }): void {
  const tag: WiperTag = { arm: params.index, sweep: WIPER_SWEEP, spindle: [params.spindle.x, params.spindle.y, params.spindle.z], axis: [params.normal.x, params.normal.y, params.normal.z] }
  params.context.wipers ??= []
  for (const part of params.parts) params.context.wipers.push({ part: markFinishDetail(part), tag })
}

/**
 * Moves each wiper's spindle as `warp` moved the pieces drawn round it (the soft deformation a car builder runs over the assembled body): the
 * arm turns about the spindle where it is drawn, not where it was before the warp, or the nut orbits and the blade sweeps off its foot.
 */
export function warpWiperSpindles(params: { context: { wipers?: Array<{ part: Node; tag: WiperTag }> }; warp: (x: number, y: number, z: number) => readonly number[] }): void {
  const moved = new Map<WiperTag, WiperTag>()
  for (const wiper of params.context.wipers ?? []) {
    let tag = moved.get(wiper.tag)
    if (!tag) {
      const [x, y, z] = params.warp(...wiper.tag.spindle)
      tag = { ...wiper.tag, spindle: [x!, y!, z!] }
      moved.set(wiper.tag, tag)
    }
    wiper.tag = tag
  }
}

/** Marks a sliding sunroof pane: it slides `slide` metres back (−x of the kit frame) when opened. */
export function markSunroof(pane: Node, slide: number): Node {
  pane.name = 'sunroof'
  pane.userData.sunroof = { slide }
  return pane
}
