import type { ModelKit } from './kit'
import { buildBarrel, swappableBarrel } from './rifle-barrel'
import { captured } from './capture'
import { rail } from './details'
import { CLAMP_AHEAD, SLING_AHEAD, TUBE_DROP, TUBE_RADIUS, buildFittings, forendOf } from './rifle-fittings'
import { buildForend, buildFrontSight, handguardLengthOf } from './rifle-forend'
import { buildG36Lower, buildG36Receiver, buildG36Top, fillG36Magazine } from './rifle-g36'
import { buildGrip, buildMagazine } from './rifle-controls'
import { buildActionRelease, buildCrossSafety, buildTopSafety } from './pump-controls'
import { buildPumpReceiver } from './pump-receiver'
import { factoryStock, pumpStockOf } from './pump-stock'
import { buildKalashnikovReceiver } from './rifle-kalashnikov'
import { buildLeverShotgun } from './lever-shotgun'
import { buildStock, rearSwivel } from './rifle-stock'
import { buildReceiverTail } from './stock-870'
import { swappableStock870 } from './stock-870-swap'
import type { RifleContext } from './rifle-context'
import type { BuiltModel, ModelFamily, ModelOptions, ModelParts } from './types'

/** How far over the receiver's top the screwed-on rail of a sight sits, metres. */
const RAIL_PROUD = 0.003

/** The top of the chassis under a round receiver, a share of the receiver's height: inside the round action and under the ejection port. */
const CHASSIS_TOP = -0.04
/** How far inside the ends of the round action the chassis stops, metres: in one plane with them it flickered (§13). */
const CHASSIS_SHORT = 0.002

/** The chassis a round action is bedded in when no wooden stock runs under it: the trigger, its guard, the grip and the magazine come out of its underside. */
function buildChassis({ kit, group, furniture, receiverStart, receiverLength, receiverHeight, receiverWidth }: RifleContext): void {
  const height = receiverHeight * (0.5 + CHASSIS_TOP)
  kit.box(group, receiverLength - CHASSIS_SHORT * 2, height, receiverWidth, furniture, receiverStart + receiverLength / 2, (height - receiverHeight) / 2, 0)
}

/** Receiver by kind (round, AR, plain), the AK and G3 extras, the ejection port, the bolt and its charging handle. */
function buildReceiver(context: RifleContext): void {
  const { kit, group, parts, options: o, length: L, receiverStart: x0, receiverEnd: x1, receiverHeight: hR, receiverWidth: wR, receiverLength: RL, barrelY: by } = context
  const { M, box, cylinderX, cylinderY, cylinderZ, sphere } = kit
  const receiverMaterial = o.tan ? M.tan : M.metal
  const middle = (x0 + x1) / 2
  if (o.g36) buildG36Receiver(context)
  else if (o.kalashnikov) buildKalashnikovReceiver(context)
  else if (o.round) {
    cylinderX(group, hR * 0.36, RL, M.steel, middle, by, 0, 20)
    cylinderX(group, hR * 0.32, 0.05, M.steel, x0 - 0.01, by, 0, 18)
    if (!context.isTraditional) buildChassis(context)
  } else if (o.ar) {
    box(group, RL, hR * 0.5, wR, receiverMaterial, middle, hR * 0.25, 0)
    box(group, RL * 0.92, hR * 0.52, wR * 0.96, receiverMaterial, middle - RL * 0.02, -hR * 0.24, 0)
    box(group, 0.05, 0.03, wR * 1.15, receiverMaterial, x0 + RL * 0.62, -hR * 0.5 - 0.01, 0)
    cylinderZ(group, 0.006, 0.012, M.metal, x1 - 0.03, hR * 0.28, wR / 2 + 0.006, 12)
    box(group, 0.012, 0.01, 0.012, M.metal, x1 - 0.05, hR * 0.12, wR / 2 + 0.006)
    box(group, 0.03, 0.008, 0.012, M.dark, x0 + 0.02, hR / 2 + 0.004, 0)
    box(group, 0.012, 0.006, 0.004, M.dark, x0 + RL * 0.55, -hR * 0.15, -wR / 2 - 0.002)
  } else if (!o.pump || o.eject) box(group, RL, hR, wR, receiverMaterial, middle, 0, 0)
  if (o.ak && !o.kalashnikov) {
    box(group, RL * 0.86, hR * 0.28, wR * 0.95, M.metal, middle - 0.008, hR / 2 + 0.004, 0)
    for (let i = 0; i < 3; i++) box(group, 0.004, hR * 0.3, wR * 0.97, M.dark, x0 + RL * 0.25 + i * 0.02, hR / 2 + 0.004, 0)
    box(group, RL * 0.5, 0.012, 0.003, M.metal, x0 + RL * 0.55, -hR * 0.02, wR / 2 + 0.0015, -0.05)
    box(group, 0.012, 0.014, 0.003, M.dark, x0 + RL * 0.32, -hR * 0.05, wR / 2 + 0.002)
  }
  if (o.g3) {
    cylinderX(group, 0.009, (L - x1) * 0.6, M.metal, x1 + (L - x1) * 0.28, hR * 0.48, 0, 14)
    box(group, 0.012, 0.024, 0.008, M.dark, x1 + (L - x1) * 0.5, hR * 0.48, -0.012)
    cylinderY(group, 0.012, 0.016, M.dark, x0 + 0.03, hR / 2 + 0.008, 0, 12)
  }
  const ejectX = x1 - (o.ejectBack || 0.07)
  const ejectY = o.ar ? hR * 0.2 : by
  parts.stroke = Math.min(0.1, RL * 0.32)
  const open = o.pump && !o.eject && !o.ar && !o.ak && !o.round && !o.g36 && !o.kalashnikov
  if (open) {
    buildPumpReceiver(context, receiverMaterial, ejectX)
    buildReceiverTail(context, receiverMaterial)
  }
  else box(group, 0.05, hR * 0.36, 0.004, M.hole, ejectX, ejectY, wR / 2 - 0.0004)
  const bolt = parts.bolt ?? kit.pivot(group)
  parts.bolt = bolt
  if (!open) box(bolt, 0.044, hR * 0.26, 0.008, M.steelL, ejectX, ejectY, wR / 2 - 0.0004)
  if (o.charge) {
    box(bolt, 0.012, 0.01, 0.03, M.metal, ejectX + 0.04, ejectY + 0.004, wR / 2 + 0.012)
    sphere(bolt, 0.0065, M.metal, ejectX + 0.04, ejectY + 0.004, wR / 2 + 0.028, 1)
  }
  if (o.ar) box(group, 0.012, 0.016, 0.006, receiverMaterial, ejectX - 0.03, ejectY + 0.004, wR / 2 + 0.004)
  if (o.rail && !o.g36) rail(kit, group, x0 - 0.005, RL + (o.hg === 'rail' ? 0.005 : 0.07), hR / 2 + (o.ar ? 0 : 0.003), 0, wR * 0.68)
}

/** A forend light: how far behind the front of the forend its middle is, and how far over the forend's underside its place is (its body hangs 4 mm under its place: sunk 2 mm in the ribs), metres. On a short forend it goes farther ahead, at least `ofRear` from the rear edge the hand holds by: its switch is at the thumb. */
const FOREND_LIGHT = { back: 0.047, ofRear: 0.123, seat: 0.006 } as const

/**
 * A pump's forend light under the front of the forend, the clamp on the right of the tube just ahead of it, and, on a receiver with no rail of its own, the sight's rail screwed on top
 * of it (a little proud: the optic draws the rail there).
 */
function tubePlaces(context: RifleContext): ModelParts['places'] {
  const { options: o, length: L, receiverStart: x0, receiverEnd: x1, receiverHeight: hR, barrelY: by } = context
  const forend = forendOf(o), front = x1 + forend.ahead + forend.length / 2
  const tubeY = by - TUBE_DROP
  // the sling's front swivel is under the tube: just ahead of a pump's forend, so that a shorter tube still has it, else by its cap
  const slingX = o.pump ? front + SLING_AHEAD : x1 + (L - x1) * (o.tubeLen || 0.8) - SLING_AHEAD
  return {
    ...(o.stock === 'fixed' || o.stock === 'wood' || pumpStockOf(o) ? { sling: { position: [slingX, tubeY - TUBE_RADIUS - 0.006, 0] as [number, number, number], secondary: rearSwivel(context) } } : {}),
    ...(o.rail ? {} : { rail_top: { position: [(x0 + x1) / 2 + 0.03, hR / 2 + RAIL_PROUD, 0] } }),
    rail_right: { position: [o.pump ? front + CLAMP_AHEAD : front, tubeY, TUBE_RADIUS + 0.006], clamp: { radius: TUBE_RADIUS + 0.0018 } },
    ...(o.pump ? { rail_bottom: { position: [front - Math.min(FOREND_LIGHT.back, forend.length - FOREND_LIGHT.ofRear), by - forend.ribsDrop + FOREND_LIGHT.seat, 0], on: 'pump' as const } } : {}),
  }
}

const familyOf = (o: ModelOptions): ModelFamily => {
  if (o.mag === 'belt') return 'belt'
  if (o.pump) return 'pump'
  if (o.lever) return 'lever'
  if (o.tube) return 'semi12'
  if (o.bolt) return o.mag === 'box' ? 'boltmag' : 'bolt'
  return o.mag === 'internal' ? 'semiint' : 'rifle'
}

/** Port of the gallery's `rifle`, the builder of 51 of the weapons: receiver, barrel, forend, grip, magazine, stock and what is fitted on them. */
export function buildRifle(kit: ModelKit, options: ModelOptions): BuiltModel {
  if (options.m1887) return buildLeverShotgun(kit, options)
  const { M } = kit
  const group = kit.group()
  const parts: ModelParts = { family: 'rifle', glow: [] }
  const length = (options.L ?? 0) / 1000
  const barrelLength = (options.B ?? 0) / 1000
  const isTraditional = options.stock === 'trad' || options.stock === 'straight' || options.stock === 'sporter'
  const stockLength = options.stock === 'none' ? 0 : options.stockLen || Math.min(0.36, Math.max(0.2, 0.3 * length))
  const receiverStart = stockLength
  const receiverEnd = Math.max(receiverStart + 0.12, length - barrelLength * 0.92)
  const receiverHeight = options.hR || 0.06
  const context: RifleContext = {
    kit,
    group,
    parts,
    options,
    furniture: options.wood ? M.wood : options.olive ? M.olive : options.tan ? M.tan : M.poly,
    isTraditional,
    length,
    barrelLength,
    stockLength,
    receiverStart,
    receiverEnd,
    receiverHeight,
    receiverWidth: options.wR || 0.034,
    barrelRadius: options.br || 0.0085,
    barrelY: receiverHeight * 0.15,
    receiverLength: receiverEnd - receiverStart,
  }
  buildReceiver(context)
  const barrel = captured(group, () => buildBarrel(context))
  buildForend(context)
  const frontSight = captured(group, () => buildFrontSight(context))
  const gripX = buildGrip(context)
  if (options.crossSafety && parts.trigger) buildCrossSafety(context, parts.trigger.position.x)
  if (options.topSafety) buildTopSafety(context)
  if (options.release && parts.trigger) buildActionRelease(context, parts.trigger.position.x, options.release)
  const magazineX = buildMagazine(context, gripX)
  if (options.g36) {
    buildG36Lower(context, gripX, magazineX)
    buildG36Top(context)
    if (options.magMat === 'smoke') fillG36Magazine(context)
  }
  parts.stockMeshes = context.isTraditional ? [] : captured(group, () => buildStock(context, magazineX))
  if (context.isTraditional) buildStock(context, magazineX)
  const along = buildFittings(context, gripX)
  if (options.stock === 'r870') parts.stockSwap = swappableStock870(context, factoryStock(options), parts.stockMeshes ?? [])
  // barrel swaps are made for 12 gauges only (`attachments.json`)
  if (options.cal === '12 ga') parts.barrelRun = swappableBarrel(context, { barrel, frontSight, along })
  if (options.tube) parts.places = tubePlaces(context)
  const hasHandguard = !context.isTraditional && options.hg !== 'none'
  parts.frames = {
    length,
    barrelY: context.barrelY,
    barrelRadius: context.barrelRadius,
    receiverStart,
    receiverEnd,
    receiverHeight,
    receiverWidth: context.receiverWidth,
    handguardEnd: receiverEnd + handguardLengthOf(receiverEnd, length, hasHandguard ? options.hgFrac || 0.5 : 0.4),
    magazineX,
    gripX,
    hasRail: Boolean(options.rail),
  }
  const ownStock = pumpStockOf(options)
  if (ownStock) parts.frames.stockHold = ownStock.hold(context)
  const { barrelY: by, receiverWidth: wR } = context
  const ejectX = receiverEnd - (options.ejectBack || 0.07)
  const ejectY = options.ar ? receiverHeight * 0.2 : by
  parts.muzzle = kit.mark(group, length + 0.01, by, 0)
  const ejectsDown = options.eject === 'down'
  if (ejectsDown) kit.box(group, 0.05, 0.002, wR * 0.5, M.hole, ejectX, -receiverHeight / 2 - 0.001, 0)
  parts.eject = ejectsDown ? kit.mark(group, ejectX, -receiverHeight / 2 - 0.004, 0) : kit.mark(group, ejectX, ejectY, wR / 2 + 0.006)
  if (options.eject) parts.ejectSide = options.eject
  parts.loadPort = kit.mark(group, receiverEnd - 0.05, -receiverHeight / 2 - 0.004, 0)
  parts.topLoad = kit.mark(group, ejectX, receiverHeight / 2 + 0.004, 0)
  parts.family = familyOf(options)
  return { group, parts }
}
