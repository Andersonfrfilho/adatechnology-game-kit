import type * as THREE_NS from 'three'
import type { ModelKit, Parent } from './kit'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// Metres in the model's frame: x along the shot (the arrow flies to +x), y up, z to the right. A bow stands on end (its limbs along y, the grip at the origin); the crossbow lies like a gun (its prod across z).

const ARROW_LENGTH = 0.74
const ARROW_RADIUS = 0.004
/** How far the point reaches beyond the shaft. */
const ARROW_POINT = 0.04
const SEGMENTS = 7
const STRING_THICKNESS = 0.003
/** How far behind the grip the string rests (the brace height) and how far the hand draws it (a draw length of 0.7 m from the grip). */
const BRACE = 0.18
const DRAW = 0.52
/** Where the arrow lies on the shelf above the grip. */
const SHELF_Y = 0.03
/**
 * How far (radians) each limb bends back about its root at the riser at a full draw: a recurve's long working limbs bend more than a compound's stiff short ones, whose cams take
 * the rest of the draw.
 */
const LIMB_FLEX = { recurve: 0.22, compound: 0.1 } as const

type Point = readonly [number, number]

/** A limb as a chain of boxes along `points` (a, b of the plane `across` and `up`): the box between two points lies along them. */
const chain = (kit: ModelKit, parent: Parent, points: readonly Point[], thickness: number, width: number, material: THREE_NS.Material, plane: 'side' | 'top'): void => {
  for (let index = 1; index < points.length; index++) {
    const [fromX, fromY] = points[index - 1]!
    const [toX, toY] = points[index]!
    const length = Math.hypot(toX - fromX, toY - fromY)
    const angle = Math.atan2(-(toX - fromX), toY - fromY)
    const middleX = (fromX + toX) / 2
    const middleY = (fromY + toY) / 2
    if (plane === 'side') kit.box(parent, thickness, length, width, material, middleX, middleY, 0, angle)
    else kit.box(parent, thickness, width, length, material, middleX, 0, middleY, 0, -angle)
  }
}

/** The limb from the root to the tip: it sweeps back (and a little forward at the tip, as a recurve does) along a parabola. */
const limbPoints = (rootUp: number, tipUp: number, sweep: number, curl: number, sign: 1 | -1): Point[] => {
  const points: Point[] = []
  for (let index = 0; index <= SEGMENTS; index++) {
    const k = index / SEGMENTS
    points.push([-sweep * k * k + curl * k ** 4, sign * (rootUp + (tipUp - rootUp) * k)])
  }
  return points
}

/** An arrow along +x from the nock at the origin of `parent`: shaft, point and three fletchings. */
const buildArrow = (kit: ModelKit, parent: Parent, length: number): THREE_NS.Object3D => {
  const { M, box, cylinderX } = kit
  const arrow = kit.pivot(parent, 0, 0, 0)
  cylinderX(arrow, ARROW_RADIUS, length, M.steelL, length / 2, 0, 0, 8)
  cylinderX(arrow, ARROW_RADIUS * 1.6, ARROW_POINT, M.steel, length + ARROW_POINT / 2, 0, 0, 8, 0.0004)
  for (const angle of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) box(arrow, 0.07, 0.012, 0.0015, M.rubber, 0.06, Math.sin(angle) * 0.007, Math.cos(angle) * 0.007, 0, 0, angle)
  return arrow
}

/** The string as two thin boxes from each tip to the nock (a slingshot's bands are thicker and of latex: `look`); `set` moves the nock and lays both boxes along it. */
export const buildString = (
  kit: ModelKit,
  parent: Parent,
  tips: readonly [readonly [number, number, number], readonly [number, number, number]],
  rest: readonly [number, number, number],
  look: { readonly thickness?: number; readonly material?: THREE_NS.Material } = {},
): ((nock: THREE_NS.Vector3) => void) => {
  const { M, box } = kit
  const thickness = look.thickness ?? STRING_THICKNESS
  const halves = tips.map(() => box(parent, thickness, 1, thickness, look.material ?? M.dark, 0, 0, 0))
  const along = new kit.THREE.Vector3()
  const up = new kit.THREE.Vector3(0, 1, 0)
  const set = (nock: THREE_NS.Vector3): void => {
    tips.forEach((tip, index) => {
      const half = halves[index]!
      along.set(nock.x - tip[0], nock.y - tip[1], nock.z - tip[2])
      half.scale.y = along.length()
      half.position.set((nock.x + tip[0]) / 2, (nock.y + tip[1]) / 2, (nock.z + tip[2]) / 2)
      half.quaternion.setFromUnitVectors(up, along.normalize())
    })
  }
  set(new kit.THREE.Vector3(...rest))
  return set
}

/** The compound and the recurve bow: the riser held at the origin, limbs up and down, the string with the nocked arrow that the draw pulls back to the face. */
function buildStandingBow(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderZ, cylinderX } = kit
  const compound = options.bow === 'compound'
  const group = kit.group()
  const height = (options.L ?? 850) / 1000
  const half = height / 2
  const parts: ModelParts = { family: 'bow', kick: 0.2, glow: [], drawn: 'aim' }
  const riser = compound ? M.dark : M.wood
  const limb = compound ? M.poly : M.wood
  const riserHalf = compound ? 0.15 : 0.13
  parts.bowGrip = [box(group, 0.034, riserHalf * 2, 0.03, riser, 0, 0, 0), box(group, 0.04, 0.1, 0.034, M.rubber, -0.008, -0.01, 0)]
  box(group, 0.02, 0.012, 0.04, M.steel, 0.012, SHELF_Y - 0.006, 0)
  const sweep = compound ? 0.04 : 0.2
  const curl = compound ? 0 : 0.14
  const tipX = -sweep + curl
  // each limb on a pivot at its root on the riser, so the draw bends it back
  const limbs = ([1, -1] as const).map((sign) => {
    const root = kit.pivot(group, 0, sign * riserHalf, 0)
    chain(kit, root, limbPoints(riserHalf, half, sweep, curl, sign).map(([x, y]) => [x, y - sign * riserHalf] as Point), compound ? 0.016 : 0.012, compound ? 0.035 : 0.03, limb, 'side')
    if (compound) cylinderZ(root, 0.05, 0.012, M.steel, tipX - 0.02, sign * (half - 0.01 - riserHalf), 0, 20)
    return { sign, root }
  })
  if (compound) {
    cylinderX(group, 0.006, 0.22, M.dark, 0.11, -0.04, 0, 8)
    box(group, 0.03, 0.03, 0.03, M.rubber, 0.22, -0.04, 0)
    box(group, 0.05, 0.05, 0.01, M.dark, 0.03, 0.06, 0.03)
  }
  // the tips where the string is tied, off each limb's root: they move with the limb's bend
  const tipOff = half - (compound ? 0.01 : 0) - riserHalf
  const tipTop: [number, number, number] = [tipX, riserHalf + tipOff, 0]
  const tipBottom: [number, number, number] = [tipX, -riserHalf - tipOff, 0]
  const flex = compound ? LIMB_FLEX.compound : LIMB_FLEX.recurve
  const string = kit.pivot(group, -BRACE, SHELF_Y, 0)
  const setString = buildString(kit, group, [tipTop, tipBottom], [-BRACE, SHELF_Y, 0])
  const nock = new kit.THREE.Vector3()
  parts.string = string
  parts.arrow = buildArrow(kit, string, ARROW_LENGTH)
  parts.holdRight = kit.mark(string, 0, -0.012, 0)
  parts.drawHook = true
  parts.holdLeft = kit.mark(group, -0.006, -0.01, 0)
  parts.muzzle = kit.mark(string, ARROW_LENGTH + ARROW_POINT, 0, 0)
  parts.draw = (amount) => {
    for (const { sign, root } of limbs) {
      const turn = sign * flex * amount
      root.rotation.z = turn
      const tip = sign > 0 ? tipTop : tipBottom
      tip[0] = tipX * Math.cos(turn) - sign * tipOff * Math.sin(turn)
      tip[1] = sign * riserHalf + tipX * Math.sin(turn) + sign * tipOff * Math.cos(turn)
    }
    string.position.x = -BRACE - DRAW * amount
    setString(nock.set(string.position.x, string.position.y, 0))
  }
  return { group, parts }
}

/** The crossbow: stock, rail with the bolt, the prod across the front with its string, and the trigger. The string is cocked back while it is loaded. */
function buildCrossbow(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box } = kit
  const group = kit.group()
  const length = (options.L ?? 800) / 1000
  const parts: ModelParts = { family: 'bow', kick: 0.4, glow: [], drawn: 'loaded' }
  const prodX = length - 0.08
  const span = 0.32
  box(group, 0.46, 0.07, 0.045, M.poly, 0.23, 0, 0)
  box(group, 0.1, 0.12, 0.04, M.poly, 0.04, -0.03, 0)
  box(group, length - 0.3, 0.03, 0.04, M.dark, 0.3 + (length - 0.3) / 2, 0.03, 0)
  box(group, 0.26, 0.04, 0.03, M.poly, 0.5, -0.045, 0)
  box(group, 0.06, 0.012, 0.06, M.steel, prodX - 0.02, 0.0, 0)
  for (const sign of [1, -1] as const) chain(kit, group, limbPoints(0.02, span, -0.1, 0, sign).map(([x, z]) => [prodX + x, z] as Point), 0.014, 0.03, M.dark, 'top')
  const tipX = prodX + 0.1
  const string = kit.pivot(group, tipX, 0.05, 0)
  const setString = buildString(kit, group, [[tipX, 0.05, span], [tipX, 0.05, -span]], [tipX, 0.05, 0])
  const nock = new kit.THREE.Vector3()
  parts.string = string
  parts.arrow = buildArrow(kit, string, 0.4)
  parts.grip = kit.pivot(group, 0.06, -0.05, 0)
  parts.grip.rotation.z = -0.3
  parts.trigger = box(group, 0.006, 0.03, 0.008, M.metal, 0.1, -0.05, 0, 0.2)
  parts.muzzle = kit.mark(string, 0.4 + ARROW_POINT, 0, 0)
  parts.draw = (amount) => {
    string.position.x = tipX - 0.38 * amount
    setString(nock.set(string.position.x, string.position.y, 0))
  }
  // a crossbow is built cocked, with its bolt on the rail
  parts.draw(1)
  return { group, parts }
}

/** The three bows of the arsenal, drawn from `options.bow` (`compound`, `recurve`, `crossbow`). */
export function buildBow(kit: ModelKit, options: ModelOptions): BuiltModel {
  return options.bow === 'crossbow' ? buildCrossbow(kit, options) : buildStandingBow(kit, options)
}
