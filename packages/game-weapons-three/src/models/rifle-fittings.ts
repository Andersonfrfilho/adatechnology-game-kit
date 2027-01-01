import type * as THREE_NS from 'three'
import { buildBipod } from './attachments/bipod'
import { captured, recordFitting } from './capture'
import { scope } from './details'
import { sharedGeometry } from './geometry-cache'
import type { RifleContext } from './rifle-context'

/** Where a bolt's handle closes (m): at least this far into the receiver from its rear, and over the trigger, this far ahead of the pistol grip's pivot. */
const BOLT_HANDLE = { fromRear: 0.045, overTrigger: 0.05 } as const

/** The radius of the magazine tube and how far under the barrel's line its axis is, metres. */
export const TUBE_RADIUS = 0.0105
export const TUBE_DROP = 0.023
/** How far ahead of a pump's forend (or back from a tube's cap) the front swivel is, and ahead of the forend the tube clamp of a light, metres. */
export const SLING_AHEAD = 0.02
export const CLAMP_AHEAD = 0.005
/** The pump's forend: its length, height and how far ahead of the receiver its middle is, metres. */
/** `ribsDrop`: how far under the barrel the underside of the forend's ribs is. */
export const PUMP = { length: 0.17, height: 0.042, ahead: 0.14, ribsDrop: 0.044 } as const

/** A pump's forend: its length and place (`PUMP`, or the gun's own), its first rib ahead of the receiver and how many there are, 20 mm apart. */
export const forendOf = ({ forend }: RifleContext['options']): { readonly length: number; readonly ahead: number; readonly ribsDrop: number; readonly rib: number; readonly ribs: number } =>
  forend ? { ...PUMP, ...forend, rib: forend.ahead - forend.length / 2 + 0.015, ribs: Math.floor((forend.length - 0.03) / 0.02 + 1e-6) + 1 } : { ...PUMP, rib: 0.07, ribs: 8 }

/** The accessory each `scope` option of the page stands for. */
const SCOPE_IDS: Readonly<Record<number, string>> = { 1: 'red_dot', 2: 'acog_4x', 3: 'scope_3_9x', 4: 'scope_6_24x' }

/** What is bolted on after the stock: optic, carry handle, bipod, bolt handle, lever, magazine tube, pump, heat shield, bayonet lug and cleaning rod. Answers what of it goes along the barrel. */
export function buildFittings(context: RifleContext, gripX: number): THREE_NS.Object3D[] {
  const { kit, group, parts, options: o, furniture: furn, length: L, receiverStart: x0, receiverEnd: x1, receiverHeight: hR, receiverWidth: wR, barrelY: by } = context
  const { M, box, cylinderX, cylinderZ, sphere } = kit
  const middle = (x0 + x1) / 2
  if (o.scope) recordFitting(parts, SCOPE_IDS[o.scope] ?? 'scope', group, () => scope(kit, group, o.scope as number, middle + 0.03, hR / 2 + (o.rail ? 0.006 : 0), o.scope === 4 ? -0.02 : 0))
  if (o.carry && !o.g36) {
    box(group, 0.15, 0.026, 0.014, M.metal, middle, hR / 2 + 0.03, 0)
    box(group, 0.012, 0.03, 0.014, M.metal, middle + 0.07, hR / 2 + 0.014, 0)
    box(group, 0.012, 0.03, 0.014, M.metal, middle - 0.07, hR / 2 + 0.014, 0)
  }
  if (o.bipod) recordFitting(parts, 'bipod', group, () => buildBipod(kit, group, x1 + (L - x1) * 0.45 + 0.04, by - 0.012))
  if (o.bolt) {
    // the handle of a bolt action closes at the rear of the receiver, over the trigger just ahead of the grip, where the shooting hand works it without leaving the stock; at the
    // front end of the receiver it was 13 to 31 cm ahead of the grip on the long actions (CheyTac M200, MRAD), out of the arm's reach on the body
    const handle = kit.pivot(group, Math.min(x1, Math.max(x0 + BOLT_HANDLE.fromRear, gripX + BOLT_HANDLE.overTrigger)), by, 0)
    parts.boltHandle = handle
    parts.boltHandleRest = handle.position.x
    cylinderZ(handle, 0.0042, 0.05, M.steelL, 0, 0, wR / 2 + 0.022, 12)
    sphere(handle, 0.0095, M.dark, 0, -0.004, wR / 2 + 0.048, 1)
    cylinderX(group, hR * 0.3, 0.03, M.steel, x0 + 0.005, by, 0, 16)
  }
  if (o.lever) {
    const lever = kit.pivot(group, gripX - 0.02, -hR / 2 - 0.01, 0)
    parts.lever = lever
    box(lever, 0.11, 0.006, 0.012, M.metal, 0.055, -0.052, 0)
    box(lever, 0.006, 0.05, 0.012, M.metal, 0.003, -0.028, 0)
    box(lever, 0.006, 0.05, 0.012, M.metal, 0.108, -0.028, 0)
    box(lever, 0.04, 0.006, 0.012, M.metal, 0.08, -0.002, 0)
    box(group, 0.03, 0.012, 0.003, M.dark, x1 - 0.04, by, wR / 2 + 0.001)
  }
  const tube = captured(group, () => buildTube(context))
  if (o.pump) {
    const pump = kit.pivot(group), forend = forendOf(o)
    parts.pump = pump
    box(pump, forend.length, PUMP.height, 0.046, furn, x1 + forend.ahead, by - 0.022, 0)
    for (let i = 0; i < forend.ribs; i++) box(pump, 0.006, 0.044, 0.048, M.dark, x1 + forend.rib + i * 0.02, by - 0.022, 0)
    parts.forend = { meshes: [...pump.children], rear: x1 + forend.ahead - forend.length / 2, receiverEnd: x1, barrelY: by, tube: { y: by - TUBE_DROP, radius: TUBE_RADIUS }, swivelAhead: SLING_AHEAD, clampAhead: CLAMP_AHEAD }
  }
  return [...tube, ...captured(group, () => buildBarrelTrim(context))]
}

/** The magazine tube under the barrel and its cap; never past `end` (a short barrel has a shorter tube, its cap behind the muzzle). */
export function buildTube({ kit, group, options: o, length: L, receiverEnd: x1, barrelY: by }: RifleContext, end = Infinity): void {
  if (!o.tube) return
  const { M, cylinderX } = kit
  const tubeLength = Math.min((L - x1) * (o.tubeLen || 0.8), end - x1)
  cylinderX(group, TUBE_RADIUS, tubeLength, M.metal, x1 + tubeLength / 2, by - TUBE_DROP, 0, 16)
  cylinderX(group, 0.0125, 0.02, M.dark, x1 + tubeLength + 0.006, by - TUBE_DROP, 0, 16)
}

/**
 * A pump gun's heat shield: a sheet bent over the top half of the barrel, clear of the forend that slides under it. Its outer and inner radius (shares of the barrel's), how high over the middle of the barrel its edges
 * end, the clips that hold it on the barrel (how long, how wide, how far from its ends) and the slots down each side: how far round from its edge, how long, how tall, how far apart. Metres and radians.
 */
const SHIELD = { outer: 1.75, inner: 1.63, over: 0.0025, clip: { long: 0.012, wide: 0.008, in: 0.02 }, slot: { round: 0.62, long: 0.022, tall: 0.006, apart: 0.034, proud: 0.0004 } } as const
function buildHalfShield({ kit, group, barrelRadius: r, barrelY: by }: RifleContext, from: number, to: number): void {
  const { M, THREE, box } = kit
  const outer = r * SHIELD.outer, inner = r * SHIELD.inner, edge = Math.asin(SHIELD.over / inner)
  const geometry = sharedGeometry(kit, `half-shield:${outer}:${inner}:${to - from}`, () => {
    const sheet = new THREE.Shape()
    sheet.absarc(0, 0, outer, edge, Math.PI - edge, false)
    sheet.absarc(0, 0, inner, Math.PI - edge, edge, true)
    // drawn across the gun, it goes along the barrel
    return new THREE.ExtrudeGeometry(sheet, { depth: to - from, bevelEnabled: false, curveSegments: 10 }).rotateY(Math.PI / 2)
  })
  kit.torus(group, geometry as unknown as THREE_NS.TorusGeometry, M.dark, from, by, 0)
  const { clip, slot } = SHIELD, gap = [r - 0.001, (inner + outer) / 2] as const
  for (const x of [from + clip.in, to - clip.in]) box(group, clip.long, gap[1] - gap[0], clip.wide, M.dark, x, by + (gap[0] + gap[1]) / 2, 0)
  const count = Math.floor((to - from - clip.in * 2) / slot.apart)
  for (let i = 0; i < count; i++) for (const side of [-1, 1]) {
    const at = (inner + outer) / 2, thick = outer - inner + slot.proud * 2
    const hole = box(group, slot.long, slot.tall, thick, M.hole, (from + to) / 2 + (i - (count - 1) / 2) * slot.apart, by + Math.sin(slot.round) * at, side * Math.cos(slot.round) * at)
    hole.rotation.x = -side * slot.round
  }
}

/** Heat shield, bayonet lug and cleaning rod. */
export function buildBarrelTrim(context: RifleContext): void {
  const { kit, group, options: o, length: L, receiverEnd: x1, barrelRadius: r, barrelY: by } = context
  const { M, box, cylinderX } = kit
  if (o.heat && o.pump) buildHalfShield(context, x1 + (L - x1) * 0.05, x1 + (L - x1) * 0.75)
  else if (o.heat) {
    cylinderX(group, r * 1.75, (L - x1) * 0.7, M.dark, x1 + (L - x1) * 0.4, by, 0, 12)
    for (let i = 0; i < 10; i++) box(group, 0.008, r * 1.5, 0.004, M.hole, x1 + (L - x1) * (0.1 + i * 0.06), by + r * 0.8, r * 1.5)
  }
  if (o.bayo) box(group, 0.025, 0.008, 0.01, M.metal, L - 0.07, by - (o.pump ? r + 0.003 : 0.016), 0)
  if (o.rod) cylinderX(group, 0.003, (L - x1) * 0.85, M.steel, x1 + (L - x1) * 0.45, by - 0.014, 0, 8)
}
