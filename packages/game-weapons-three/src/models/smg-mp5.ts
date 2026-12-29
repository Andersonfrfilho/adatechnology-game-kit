import type * as THREE_NS from 'three'

import { captured, recordFitting } from './capture'
import { peep } from './details'
import { drawnSolidsOf, movedSolids } from './drawn-solids'
import { extrudedProfile } from './extruded-profile'
import { sharedGeometry } from './geometry-cache'
import { APERTURE_GEOMETRIES, heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid, type Section } from './loft'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { control, sharp } from './shotgun-parts'
import { sidePlate, type Outline } from './side-plate'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The MP5 family, traced from Commons photos; metres, x from the rearmost point to the muzzle, y up, z to the right. No marks and no lettering.
// MP5A3: File:MP5A3.jpg, User:Mattes, public domain, https://commons.wikimedia.org/wiki/File:MP5A3.jpg
// MP5SD3: File:MP5SD.JPG, author not given, public domain, https://commons.wikimedia.org/wiki/File:MP5SD.JPG
// MP5K: File:HK MP5K (6109885573).jpg, Andre Gustavo Stumpf Filho, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0),
// https://commons.wikimedia.org/wiki/File:HK_MP5K_(6109885573).jpg
// Lengths and barrels are the operator's manual's (https://archive.org/download/gunmanual_Hk_Mp5/Hk%20Mp5.pdf).

type Variant = 'a3' | 'sd' | 'k'

const PI = Math.PI
/** The axis of the barrel, of the cocking tube over it, and the line of the sights. */
const BORE_Y = 0.002
const TUBE_Y = 0.031
const TUBE_RADIUS = 0.0112
const SIGHT_Y = 0.06
const BARREL_RADIUS = 0.008
/** The receiver, measured on the A3 with its stock out: rear of the end cap, rear and front of the stamped walls. */
const CAP = 0.207
const REAR = 0.255
const FRONT = 0.475
const HALF = 0.016
/** How much shorter the K is behind the trigger: its rear cap is its rearmost point. */
const K_SHIFT = 0.228
/** The ejection port: rear, front, bottom, top. */
const PORT = [0.378, 0.42, 0.001, 0.02] as const
const STROKE = 0.045
/** The cocking handle: how far back it is pulled, and the turn about the tube up into the rear notch. */
const HANDLE = { travel: 0.09, kTravel: 0.06, turn: 0.55, lean: PI / 4 } as const
/** The selector's swing from semi: up to safe, down to automatic. */
const SELECTOR_STEP = 0.65
const SUPPRESSOR = { radius: 0.0205, guard: 0.03, guardY: 0.006, guardEnd: 0.66 } as const

interface Build {
  readonly kit: ModelKit
  readonly group: THREE_NS.Group
  readonly parts: ModelParts
  readonly variant: Variant
  readonly length: number
  readonly barrel: number
  readonly caliber: string
  /** An x measured on the A3 in this variant's frame. */
  readonly at: (x: number) => number
}

const moved = ({ at }: Build, points: Outline): Outline => points.map(([x, y]) => [at(x), y] as const)

type Point = readonly [number, number]

/** `count` points of the quadratic curve from `a` to `b` that leans to `c`. */
const curve = (a: Point, c: Point, b: Point, count: number): Point[] =>
  Array.from({ length: count }, (_, i): Point => {
    const t = i / (count - 1), u = 1 - t
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
  })

/** x of the polyline (ascending y) at `y`. */
const across = (line: readonly Point[], y: number): number => {
  const found = line.findIndex(([, at]) => at >= y)
  const next = found < 0 ? line.length - 1 : Math.max(1, found)
  const [a, b] = [line[next - 1]!, line[next]!]
  return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1)
}

/**
 * A rounded solid cut in slices up `parent`'s y, each from the rear line to the front line (both as [x, y], y ascending) and `width` across: a grip, a butt plate.
 */
export function standing(kit: ModelKit, parent: Parent, rear: readonly Point[], front: readonly Point[], widths: readonly Point[], material: THREE_NS.Material, owner: string): void {
  // a slice's `low` is its front and `high` its rear: the loft's y turned a quarter is -x
  const sections = widths.map(([y, width]): Section => [y, -across(front, y), -across(rear, y), width])
  const mesh = solid(kit, parent, sections, material, 0.65, owner)
  // the turns of the loft (up) and of the parent's rake are baked into the vertices, so the mesh stands square to the gun: its box is then only as long as it is
  const { THREE } = kit
  const turn = new THREE.Matrix4().makeRotationZ(parent.rotation.z + PI / 2)
  mesh.userData.solids = movedSolids(THREE, drawnSolidsOf(THREE, mesh), turn)
  const slices = mesh.geometry
  mesh.geometry = sharedGeometry(kit, `standing:${owner}:${parent.rotation.z}:${sections.join(';')}`, () => slices.clone().applyMatrix4(turn))
  mesh.rotation.z = -parent.rotation.z
}

/** The stamped receiver, hollow behind the port: walls, roof and floor, the bolt seen through the port and the chamber ahead of it. */
function buildReceiver(build: Build, front: number): void {
  const { kit, group, parts, caliber, at } = build
  const { M, box, cylinderX, cylinderZ } = kit
  const window = [at(PORT[0]), at(PORT[1]), PORT[2], PORT[3]] as const
  const walls = moved(build, [[REAR, -0.012], [front, -0.012], [front, 0.031], [REAR, 0.031]])
  sidePlate(kit, group, walls, -HALF, -HALF + 0.004, M.metal)
  sidePlate(kit, group, walls, HALF - 0.004, HALF, M.metal, window)
  const span = front - REAR
  box(group, span - 0.004, 0.004, 0.0238, M.metal, at(REAR + span / 2), -0.0092, 0)
  box(group, at(PORT[0]) - at(REAR), 0.004, 0.0238, M.metal, at((REAR + PORT[0]) / 2), 0.0285, 0)
  // the dark of the inside, behind the bolt
  box(group, PORT[1] - PORT[0] + 0.006, PORT[3] - PORT[2] + 0.004, 0.0016, M.hole, at((PORT[0] + PORT[1]) / 2), (PORT[2] + PORT[3]) / 2, 0.0022)
  // the stamped rib over the channel of the stock's rods, and the pins
  for (const side of [-1, 1]) box(group, span - 0.012, 0.002, 0.002, M.metal, at(REAR + span / 2), -0.0019, side * (HALF + 0.0004))
  for (const [x, y] of [[front - 0.012, -0.001], [front - 0.035, 0.024]] as const) cylinderZ(group, 0.0028, HALF * 2 + 0.0024, M.dark, at(x), y, 0, 10)
  // the trunnion that closes the front of the receiver round the barrel
  extrudedProfile(kit, group, moved(build, [[front - 0.02, -0.0078], [front - 0.002, -0.0078], [front - 0.002, 0.0285], [front - 0.02, 0.0285]]), HALF * 2 - 0.006, M.metal)

  // the beads pressed into the stamping: along the top of the walls, and the two round the well
  for (const side of [-1, 1]) {
    box(group, span - 0.03, 0.0024, 0.0016, M.metal, at(REAR + span / 2), 0.025, side * (HALF + 0.0004))
    box(group, 0.05, 0.0018, 0.0016, M.metal, at(0.45), 0.0075, side * (HALF + 0.0004))
  }

  const bolt = kit.pivot(group)
  bolt.name = 'bolt'
  parts.bolt = bolt
  parts.stroke = STROKE
  cylinderX(bolt, 0.0076, PORT[1] - PORT[0] - 0.01, M.steelL, at((PORT[0] + PORT[1]) / 2 - 0.004), 0.0105, 0.0045, 14)
  box(bolt, 0.012, 0.004, 0.0024, M.dark, at(PORT[0] + 0.012), 0.0105, 0.0121)
  // the barrel extension with the chamber in it, at the front of the port
  boredX(kit, group, { radius: 0.0095, bore: boreIn(caliber, BARREL_RADIUS), length: 0.022, material: M.steel, x: at(0.428), y: BORE_Y })
  // a round drawn out of it comes with the bolt, at the height and the depth the bolt is drawn at behind the port, not at the bore's
  parts.chamber = kit.mark(group, at(0.416), 0.0105, 0.0045)

}

/** The arched top of the receiver, from the cap to `to`: the cocking tube comes out of it. */
function buildRoof({ kit, group, at }: Build, to: number): void {
  const { THREE, M } = kit
  const half: readonly Point[] = [[0.0147, 0.0295], [0.0147, 0.0335], [0.013, 0.0389], [0.0083, 0.0423], [0, 0.0437]]
  const outline = [...half, ...[...half].reverse().slice(1).map(([z, y]): Point => [-z, y])]
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), { depth: to - at(REAR), bevelEnabled: false })
  geometry.rotateY(PI / 2)
  geometry.translate(at(REAR), 0, 0)
  kit.torus(group, geometry as unknown as THREE_NS.TorusGeometry, M.metal, 0, 0, 0)
}

/** The rear end: the cap with the lug of the rear sling eye under it. */
function buildCap(build: Build): void {
  const { kit, group, variant, at } = build
  const { M, cylinderZ, torus, THREE } = kit
  const rear = variant === 'k' ? K_SHIFT : CAP
  const top: Outline = variant === 'k'
    ? [[rear, -0.008], [REAR + 0.003, -0.008], [REAR + 0.003, 0.0445], [rear + 0.012, 0.0445], [rear + 0.004, 0.039], [rear, 0.027]]
    : [[rear, -0.008], [REAR + 0.003, -0.008], [REAR + 0.003, 0.0455], [0.224, 0.0455], [0.2185, 0.041], [rear, 0.015]]
  sidePlate(kit, group, moved(build, top), -0.0185, 0.0185, M.dark)
  sidePlate(kit, group, moved(build, [[rear + 0.004, -0.02], [rear + 0.012, -0.028], [REAR - 0.006, -0.028], [REAR + 0.002, -0.009], [rear + 0.004, -0.009]]), -0.0145, 0.0145, M.dark)
  cylinderZ(group, 0.0055, 0.0314, M.metal, at(REAR - 0.012), -0.019, 0, 10)
  const eye = torus(group, new THREE.TorusGeometry(0.0062, 0.0017, 6, 12), M.metal, at(REAR - 0.012), -0.032, -0.012)
  eye.name = 'sling-eye-rear'
}

/** The polymer trigger group with its grip, guard and trigger. */
function buildLower(build: Build): void {
  const { kit, group, parts, at } = build
  const { M, cylinderZ } = kit
  sidePlate(kit, group, moved(build, [[0.251, -0.011], [0.4, -0.011], [0.4, -0.052], [0.388, -0.06], [0.3, -0.06], [0.284, -0.066], [0.263, -0.054], [0.251, -0.038]]), -0.0172, 0.0172, M.rubber)
  for (const [x, y] of [[0.266, -0.022], [0.386, -0.022], [0.388, -0.045]] as const) cylinderZ(group, 0.0032, 0.036, M.metal, at(x), y, 0, 10)

  // the grip on its own tilted pivot, its top leaning ahead: slices across its own axis, round as a real grip is
  const centre = [at(0.278), -0.098] as const
  const tilt = -0.45
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  grip.rotation.z = tilt
  parts.grip = grip
  const local = ([x, y]: Point): Point => {
    const dx = at(x) - centre[0], dy = y - centre[1]
    return [dx * Math.cos(tilt) + dy * Math.sin(tilt), -dx * Math.sin(tilt) + dy * Math.cos(tilt)]
  }
  const rear = ([[0.214, -0.152], [0.237, -0.125], [0.253, -0.103], [0.261, -0.082], [0.26, -0.068], [0.255, -0.05], [0.25, -0.03]] as const).map(local)
  const front = ([[0.287, -0.172], [0.292, -0.135], [0.298, -0.11], [0.303, -0.09], [0.312, -0.072], [0.32, -0.056], [0.325, -0.04]] as const).map(local)
  const heights = [-0.043, -0.037, -0.028, -0.014, 0, 0.014, 0.027, 0.038, 0.048]
  const widths = [0.03, 0.031, 0.029, 0.0285, 0.0295, 0.0305, 0.0285, 0.027, 0.027]
  standing(kit, grip, rear, front, heights.map((y, i): Point => [y, widths[i]!]), M.rubber, 'mp5-grip')

  // the guard: one thin curved band, open into the group over it
  const bend: Outline = [
    [0.306, -0.057], [0.307, -0.084], [0.311, -0.092], [0.32, -0.096], [0.358, -0.096], [0.372, -0.093], [0.383, -0.083], [0.388, -0.072], [0.39, -0.057],
    [0.386, -0.057], [0.3842, -0.071], [0.3798, -0.0808], [0.3705, -0.0893], [0.3575, -0.0922], [0.3208, -0.0922], [0.3138, -0.0893], [0.3105, -0.0828], [0.3098, -0.057],
  ]
  sidePlate(kit, group, moved(build, bend), -0.004, 0.004, M.rubber)
  parts.trigger = buildCurvedTrigger(kit, group, M.dark, at(0.337), -0.0695)
}

/** The selector on the left (safe up, semi level, automatic down), the paddle behind the well and the button on its right. */
function buildControls(build: Build): void {
  const { kit, group, parts, at } = build
  const { M, box, cylinderZ } = kit
  const lever = control(kit, group, 'selector', at(0.322), -0.031, -0.0182)
  // the hands look for the thumb's lever as `safety`; it is the same one
  parts.selector = lever
  parts.safety = lever
  parts.selectorStep = SELECTOR_STEP
  cylinderZ(lever, 0.0078, 0.0036, M.dark, 0, 0, 0, 14)
  box(lever, 0.024, 0.0072, 0.003, M.dark, -0.014, 0, -0.0006)
  box(lever, 0.009, 0.0105, 0.005, M.dark, -0.027, 0, -0.0012)
  box(lever, 0.0075, 0.0018, 0.0008, M.white, 0.001, 0, -0.0021)
  cylinderZ(group, 0.0055, 0.0022, M.metal, at(0.322), -0.031, 0.0174, 12)

  const paddle = control(kit, group, 'mag-release', at(0.3955), -0.06, 0)
  parts.magRelease = paddle
  box(paddle, 0.0042, 0.022, 0.014, M.metal, 0, -0.01, 0)
  box(paddle, 0.0075, 0.004, 0.016, M.metal, 0.0005, -0.0215, 0)
  cylinderZ(group, 0.0026, 0.022, M.dark, at(0.3955), -0.06, 0, 8)

  const button = control(kit, group, 'mag-release-button', at(0.3925), -0.035, 0.0178)
  parts.magReleaseButton = button
  cylinderZ(button, 0.0048, 0.005, M.metal, 0, 0, 0, 12)
}

/** The well and the curved magazine in it. */
function buildMagazine(build: Build): void {
  const { kit, group, parts, at } = build
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, moved(build, [[0.399, -0.0105], [0.443, -0.0105], [0.448, -0.054], [0.401, -0.068]]), -0.0162, 0.0162, M.metal)
  extrudedProfile(kit, group, moved(build, [[0.409, -0.026], [0.433, -0.026], [0.436, -0.044], [0.41, -0.052]]), 0.0335, M.metal)
  const x = at(0.42), y = -0.03
  const magazine = kit.pivot(group, x, y, 0)
  magazine.name = 'mag'
  parts.mag = magazine
  parts.magDrop = 0.17
  const local = (points: Outline): Outline => points.map(([px, py]) => [at(px) - x, py - y] as const)
  // one curve from the well to the floor plate, and the two ribs pressed along each side
  const rear = curve([0.404, -0.014], [0.404, -0.112], [0.448, -0.194], 16)
  const front = curve([0.437, -0.014], [0.4365, -0.105], [0.478, -0.177], 16)
  sidePlate(kit, magazine, local([...front, ...[...rear].reverse()]), -0.0112, 0.0112, M.dark)
  const lane = (share: number): Point[] => rear.slice(4).map(([x, y], i): Point => [x + (front[i + 4]![0] - x) * share, y + (front[i + 4]![1] - y) * share])
  for (const [from, to] of [[0.17, 0.33], [0.64, 0.8]] as const) sidePlate(kit, magazine, local([...lane(to), ...lane(from).reverse()]), -0.0124, 0.0124, M.metal)
  box(magazine, 0.039, 0.008, 0.026, M.metal, at(0.464) - x, -0.1873 - y, 0, 0.52)
  cylinderZ(magazine, 0.0022, 0.0252, M.hole, at(0.4685) - x, -0.1845 - y, 0, 8)
}

/** The cocking tube with its slot and notch on the upper left, and the handle that stays put when the gun fires. */
function buildHandle(build: Build, tubeFront: number, x: number): void {
  const { kit, group, parts, variant } = build
  const { M, box, cylinderX, cylinderY } = kit
  const travel = variant === 'k' ? HANDLE.kTravel : HANDLE.travel
  const roof = x - travel - 0.008
  buildRoof(build, roof)
  cylinderX(group, TUBE_RADIUS, tubeFront - roof + 0.002, M.metal, (tubeFront + roof - 0.002) / 2, TUBE_Y, 0, 16)
  const on = (radius: number, lean: number): readonly [number, number] => [TUBE_Y + Math.cos(lean) * radius, -Math.sin(lean) * radius]
  const [slotY, slotZ] = on(TUBE_RADIUS - 0.0001, HANDLE.lean)
  box(group, travel + 0.012, 0.0016, 0.0062, M.hole, x - travel / 2, slotY, slotZ, 0, 0, -HANDLE.lean)
  const notch = HANDLE.lean - HANDLE.turn
  const [notchY, notchZ] = on(TUBE_RADIUS, notch + HANDLE.turn / 2)
  box(group, 0.007, 0.0016, TUBE_RADIUS * HANDLE.turn, M.hole, x - travel, notchY, notchZ, 0, 0, -(notch + HANDLE.turn / 2))

  const handle = control(kit, group, 'bolt-handle', x, TUBE_Y, 0)
  parts.boltHandle = handle
  parts.boltHandleRest = x
  parts.boltHandlePull = { travel, turn: HANDLE.turn }
  const lean = -HANDLE.lean
  const out = (radius: number): readonly [number, number] => [Math.cos(HANDLE.lean) * radius, -Math.sin(HANDLE.lean) * radius]
  const reach = variant === 'sd' ? 0.027 : 0.0185
  const [stemY, stemZ] = out((TUBE_RADIUS + reach) / 2)
  box(handle, 0.0065, reach - TUBE_RADIUS + 0.006, 0.0065, M.metal, 0, stemY, stemZ, 0, 0, lean)
  const [knobY, knobZ] = out(reach + 0.005)
  cylinderY(handle, 0.0082, 0.012, M.dark, 0, knobY, knobZ, 12).rotation.x = lean
}

/** The rear drum (a hole through it, which the eye looks through) with its openings on its base, and the front sight in its ring on a collar at `front`. */
function buildSights(build: Build, front: number, towerFrom: number): void {
  const { kit, group, parts, at } = build
  const { M, box, cylinderX, cylinderY, cylinderZ, tubeX, torus, THREE } = kit
  const x = at(0.278)
  sidePlate(kit, group, moved(build, [[0.259, 0.04], [0.309, 0.04], [0.305, 0.0515], [0.297, 0.0535], [0.266, 0.0535], [0.261, 0.05]]), -0.0105, 0.0105, M.dark)
  for (const side of [-1, 1]) sidePlate(kit, group, moved(build, [[0.264, 0.05], [0.301, 0.05], [0.29, 0.0625], [0.276, 0.0625]]), side * 0.0114 - 0.0013, side * 0.0114 + 0.0013, M.metal)
  const drum = boredX(kit, group, { radius: 0.0096, bore: 0.0042, length: 0.015, material: M.metal, x, y: SIGHT_Y, segments: 16 })
  // the four openings round the drum
  const over = cylinderY(group, 0.0029, 0.0022, M.hole, x, SIGHT_Y + 0.0096, 0, 10)
  for (const side of [-1, 1]) cylinderZ(group, 0.0029, 0.0022, M.hole, x, SIGHT_Y, side * 0.0096, 10)
  cylinderY(group, 0.0029, 0.0022, M.hole, x, SIGHT_Y - 0.0096, 0, 10)
  parts.aperture = peep(kit, group, x - 0.0087, SIGHT_Y, 0, 0.0018)

  // the tower, wider than the cocking tube so that it wraps it
  sidePlate(kit, group, [[towerFrom, -0.012], [front + 0.015, -0.012], [front + 0.015, 0.034], [front + 0.009, 0.05], [front - 0.009, 0.05], [front - 0.013, 0.041], [towerFrom, 0.035]], -0.0128, 0.0128, M.metal)
  const post = box(group, 0.0026, 0.015, 0.0024, M.dark, front, SIGHT_Y - 0.0075, 0)
  const hood = tubeX(group, 0.0118, 0.013, M.metal, front, SIGHT_Y, 0, 20)
  // the eye looks through the drum and through the ring, onto the end of the post: it does not rest the line on the top of either
  parts.sightRings = [drum, over, hood]
  for (const { geometry } of [drum, over, hood]) APERTURE_GEOMETRIES.add(geometry)
  // the plug of the cocking tube at the front
  cylinderX(group, 0.0075, 0.004, M.dark, front + 0.016, TUBE_Y, 0, 12)
  parts.sights = [drum, post]
  const eye = torus(group, new THREE.TorusGeometry(0.0062, 0.0017, 6, 12), M.metal, front, 0.008, -0.0172)
  eye.name = 'sling-eye-front'
  cylinderX(group, 0.0026, 0.009, M.metal, front, 0.008, -0.0128, 8)
}

/** The barrel from the breech, `end` its front face, open at the mouth. */
function buildBarrelTube(build: Build, end: number): void {
  const { kit, group, parts, caliber, length, barrel } = build
  const from = length - (build.variant === 'sd' ? length - build.at(0.435) - barrel : 0) - barrel
  const rear = Math.min(from, build.at(0.435))
  const bore = boreIn(caliber, BARREL_RADIUS)
  heatify(parts.glow, boredX(kit, group, { radius: BARREL_RADIUS, bore, length: end - rear, material: kit.M.metal, x: (rear + end) / 2, y: BORE_Y, segments: 16 }))
}

/** The three lugs and the collar of a plain muzzle. */
function buildMuzzle(build: Build): void {
  const { kit, group, parts, caliber, length } = build
  const { M, box } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  buildBarrelTube(build, length - 0.003)
  heatify(parts.glow, boredX(kit, group, { radius: 0.0094, bore: bore + BORE_CLEARANCE / 2, length: 0.009, material: M.dark, x: length - 0.0045, y: BORE_Y, segments: 16 }))
  for (let i = 0; i < 3; i++) {
    const angle = (i * 2 * PI) / 3
    box(group, 0.006, 0.0034, 0.0046, M.metal, length - 0.02, BORE_Y + Math.cos(angle) * 0.0088, Math.sin(angle) * 0.0088, 0, 0, angle)
  }
  boreBottom(kit, group, { muzzle: length, bore, y: BORE_Y })
}

/** The integral suppressor: the ribbed guard round its rear half, the tube ahead of it, on the ported barrel. */
function buildSuppressor(build: Build): void {
  const { kit, group, parts, caliber, length, at } = build
  const { M, cylinderX, THREE } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  const from = at(FRONT) - 0.002, to = at(SUPPRESSOR.guardEnd)
  const ribs = 26, step = (to - from - 0.012) / ribs
  const section: (readonly [number, number])[] = [[0.012, 0], [SUPPRESSOR.guard, 0], [SUPPRESSOR.guard, 0.006]]
  for (let i = 0; i < ribs; i++) {
    const y = 0.006 + i * step
    section.push([SUPPRESSOR.guard - 0.0014, y + step * 0.3], [SUPPRESSOR.guard - 0.0014, y + step * 0.6], [SUPPRESSOR.guard, y + step * 0.9])
  }
  section.push([SUPPRESSOR.guard, to - from], [0.012, to - from], [0.012, 0])
  const guard = new THREE.Mesh(sharedGeometry(kit, `mp5sd-guard:${section.join(';')}`, () => new THREE.LatheGeometry(section.map(([r, y]) => new THREE.Vector2(r, y)), 20)), M.rubber)
  guard.castShadow = true
  guard.receiveShadow = true
  guard.rotation.z = -PI / 2
  guard.position.set(from, SUPPRESSOR.guardY, 0)
  group.add(guard)
  cylinderX(group, 0.0122, 0.006, M.metal, from + 0.004, SUPPRESSOR.guardY, 0, 12)
  buildBarrelTube(build, at(0.435) + build.barrel)
  recordFitting(parts, 'integral_suppressor', group, () => {
    heatify(parts.glow, boredX(kit, group, { radius: SUPPRESSOR.radius, bore: bore + BORE_CLEARANCE, length: length - to + 0.006, material: M.dark, x: (length + to - 0.006) / 2, y: BORE_Y + 0.001, segments: 20 }))
    boredX(kit, group, { radius: SUPPRESSOR.radius + 0.0008, bore: 0.014, length: 0.008, material: M.metal, x: length - 0.012, y: BORE_Y + 0.001, segments: 20 })
  })
  boreBottom(kit, group, { muzzle: length, bore: bore + BORE_CLEARANCE, y: BORE_Y })
}

/** The wide handguard of the A3: its belly under the barrel and the chequered panel on each side. */
function buildHandguard(build: Build): void {
  const { kit, group, at } = build
  const { M, box } = kit
  solid(kit, group, [[at(0.474), -0.019, 0.02, 0.036], [at(0.481), -0.0215, 0.022, 0.043], [at(0.51), -0.0238, 0.022, 0.0455], [at(0.55), -0.024, 0.022, 0.0455], [at(0.585), -0.021, 0.022, 0.043], [at(0.6), -0.015, 0.019, 0.032]], M.rubber)
  sharp(kit, () => {
    for (const side of [-1, 1]) {
      box(group, 0.098, 0.023, 0.005, M.dark, at(0.536), -0.0035, side * 0.0206)
      // diamonds in a staggered lattice, none touching the next
      for (let row = 0; row < 3; row++) for (let i = 0; i < 17 - (row % 2); i++) {
        box(group, 0.0036, 0.0036, 0.0012, M.rubber, at(0.4912 + i * 0.0056 + (row % 2) * 0.0028), -0.0097 + row * 0.0062, side * 0.0236, PI / 4)
      }
    }
  })
}

/** The K's front: the short handguard, the vertical grip under it and the stop ahead of the hand. */
function buildKForend(build: Build): void {
  const { kit, group, parts, at } = build
  const { M, torus, THREE } = kit
  solid(kit, group, [[at(0.445), -0.031, 0.02, 0.034], [at(0.453), -0.033, 0.022, 0.039], [at(0.517), -0.028, 0.022, 0.037], [at(0.523), -0.022, 0.018, 0.03]], M.rubber)
  sidePlate(kit, group, moved(build, [[0.508, -0.022], [0.522, -0.022], [0.53, -0.05], [0.52, -0.051], [0.515, -0.036], [0.508, -0.034]]), -0.011, 0.011, M.rubber)
  const grip = control(kit, group, 'fore-grip', at(0.486), -0.072, 0)
  grip.rotation.z = 0.1
  parts.foreGrip = grip
  const section: readonly (readonly [number, number])[] = [[0, -0.043], [0.015, -0.043], [0.0185, -0.032], [0.0175, -0.014], [0.0145, 0.008], [0.014, 0.026], [0.016, 0.042], [0, 0.046]]
  const body = new THREE.Mesh(sharedGeometry(kit, 'mp5k-foregrip', () => new THREE.LatheGeometry(section.map(([r, y]) => new THREE.Vector2(r, y)), 16)), M.rubber)
  body.castShadow = true
  body.receiveShadow = true
  grip.add(body)
  for (let i = 0; i < 3; i++) torus(grip, new THREE.TorusGeometry(0.0181 - i * 0.0004, 0.0012, 5, 16), M.dark, 0, -0.03 + i * 0.008, 0).rotation.x = PI / 2
}

/** The retracting stock: the two rods in the channels beside the receiver and the butt plate that joins them. */
function buildStock(build: Build): void {
  const { kit, group } = build
  const { M, box } = kit
  for (const side of [-1, 1]) box(group, 0.29, 0.0128, 0.0054, M.metal, 0.175, -0.0052, side * 0.0191)
  // the butt plate, curved as the shoulder is: hollow ahead of it below the rods
  const rear: readonly Point[] = [[0.006, -0.098], [0.001, -0.08], [0, -0.055], [0.0015, -0.025], [0.004, 0], [0.01, 0.016], [0.018, 0.023]]
  const front: readonly Point[] = [[0.02, -0.098], [0.022, -0.08], [0.019, -0.055], [0.024, -0.032], [0.043, -0.016], [0.05, 0.012], [0.046, 0.023]]
  const slices: readonly Point[] = [[-0.098, 0.03], [-0.09, 0.04], [-0.07, 0.042], [-0.048, 0.043], [-0.03, 0.045], [-0.016, 0.0475], [0, 0.0485], [0.012, 0.0475], [0.019, 0.044], [0.023, 0.034]]
  standing(kit, group, rear, front, slices, M.rubber, 'mp5-butt')
}

/** MP5A3, MP5SD3 and MP5K (`options.mp5`): one receiver, trigger group and magazine; the front and the rear are each one's own. */
export function buildMp5(kit: ModelKit, options: ModelOptions): BuiltModel {
  const variant: Variant = options.mp5 ?? 'a3'
  const group = kit.group()
  const parts: ModelParts = { family: 'rifle', glow: [] }
  const shift = variant === 'k' ? K_SHIFT : 0
  const at = (x: number): number => x - shift
  const length = (options.L ?? 660) / 1000
  const build: Build = { kit, group, parts, variant, length, barrel: (options.B ?? 225) / 1000, caliber: options.cal ?? '9×19', at }
  const front = variant === 'k' ? 0.447 : FRONT
  buildReceiver(build, front)
  buildCap(build)
  buildLower(build)
  buildControls(build)
  buildMagazine(build)
  let sight: number
  if (variant === 'a3') {
    sight = at(0.613)
    buildHandguard(build)
    buildSights(build, sight, at(0.596))
    buildHandle(build, sight + 0.015, at(0.528))
    buildMuzzle(build)
  } else if (variant === 'sd') {
    sight = at(0.643)
    buildSuppressor(build)
    buildSights(build, sight, at(0.628))
    buildHandle(build, sight + 0.015, at(0.505))
  } else {
    sight = at(0.512)
    buildKForend(build)
    buildSights(build, sight, at(0.497))
    buildHandle(build, sight + 0.015, at(0.49))
    buildMuzzle(build)
  }
  if (variant !== 'k') parts.stockMeshes = captured(group, () => buildStock(build))

  parts.muzzle = kit.mark(group, length + 0.01, BORE_Y, 0)
  parts.eject = kit.mark(group, at((PORT[0] + PORT[1]) / 2), 0.011, HALF + 0.006)
  parts.loadPort = kit.mark(group, at(0.42), -0.07, 0)
  parts.topLoad = kit.mark(group, at(0.4), TUBE_Y + TUBE_RADIUS + 0.004, 0)
  parts.places = { sling: { position: [sight, 0.008, -0.022], secondary: [at(REAR - 0.012), -0.038, -0.012] } }
  parts.frames = {
    length,
    barrelY: BORE_Y,
    barrelRadius: BARREL_RADIUS,
    receiverStart: at(REAR),
    receiverEnd: at(front),
    receiverHeight: 0.06,
    receiverWidth: HALF * 2,
    handguardEnd: at(variant === 'k' ? 0.523 : variant === 'sd' ? SUPPRESSOR.guardEnd : 0.598),
    magazineX: at(0.42),
    gripX: at(0.322),
    hasRail: false,
  }
  return { group, parts }
}
