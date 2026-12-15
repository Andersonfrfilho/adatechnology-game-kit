/**
 * The groin of the lower trunk (pelvis.ts): who holds the midline of the crotch, and the contact of the two inner thighs.
 *
 * - `shareGroin`: the crotch's midline follows both hips, half each, blending out sideways over GROIN_WIDTH_OF_HIP of the hip's x and up and down over GROIN_RISE_OF_DROP and
 *   GROIN_DEPTH_OF_DROP hips-to-crotch drops. Held by the pelvis (the share pelvis.ts gives the saddle) the saddle stayed put under an adducted thigh and the junction folded over it
 *   (151 to 201 triangles turned inside out in the legs sequence, virilha-pr0b). Reaching down the rigid thigh's inner side matters as much: the two crotch rings' inner vertices are a few
 *   millimetres apart at the midline, each rigid with its own hip, and with the blend starting at the ring the hips' whole difference fell in the strip's first row (the hip sway turned
 *   it inside out, virilha-pr0c).
 * - `pressThighs`: a thigh vertex inside the other thigh's posed rings (the interpenetration harness's volume) goes back out along the ring's elliptic radius, to half the overlap and no
 *   deeper than the light-touch press: both thighs give way alike, so the two faces meet. It replaces the fixed midplane (x = +-0.1 mm in the pelvis frame), which flattened an adducted
 *   thigh down to the knee even with the other leg far away (the "lâmina", up to 473 mm of section perimeter lost).
 *
 * `pressThighs` runs every frame on every thigh vertex: it reads only typed arrays made once and calls nothing with a number (CLAUDE.md §15). `Math.hypot` there, a builtin the optimiser
 * never inlines, boxed its two arguments and its result per vertex: ~106 kB a frame (tests/mannequin-alloc.test.ts).
 */
import { smooth } from './loft'
import type { Ring } from './loft'
import type { THREE_NS, Three } from '../three'

/** The blend's half width, in the hip joint's distance from the midline. */
export const GROIN_WIDTH_OF_HIP = 0.5
/** How far above the crotch the blend reaches, in hips-to-crotch drops. */
export const GROIN_RISE_OF_DROP = 1
/** How far down the rigid thigh's inner side it reaches, in drops (two drops reach the middle of the thigh and flatten its section again). */
export const GROIN_DEPTH_OF_DROP = 1
/** Under the light-touch press, so the float32 position does not round past it. */
const CONTACT_EPSILON = 1e-5

/** What the groin reads of the lower trunk: rest positions (pelvis node frame), its shares (left, right per vertex, changed in place), the thigh side and rigid flags, the caps' copies. */
export type GroinPiece = {
  readonly rest: Float32Array
  readonly share: Float32Array
  readonly thighSide: Int8Array
  readonly rigid: Uint8Array
  readonly copies: readonly number[]
  readonly crotchY: number
  readonly drop: number
}

/** The midline of the crotch to both hips (see above); `hipX` is the hip joint's x in the pelvis frame. Made once, at construction. */
export const shareGroin = (piece: GroinPiece, hipX: number): void => {
  const { rest, share, thighSide, rigid, crotchY } = piece
  const count = rest.length / 3
  const W = GROIN_WIDTH_OF_HIP * Math.abs(hipX)
  const rise = GROIN_RISE_OF_DROP * piece.drop
  const depth = GROIN_DEPTH_OF_DROP * piece.drop
  // a cap's copy follows its ring vertex, whatever its own share
  const isCopy = new Uint8Array(count)
  for (let k = 0; k < piece.copies.length; k += 2) isCopy[piece.copies[k]!] = 1
  for (let v = 0; v < count; v++) {
    const x = rest[v * 3]!
    const y = rest[v * 3 + 1]!
    if (isCopy[v] || Math.abs(x) >= W || y > crotchY + rise || y < crotchY - depth) continue
    // below the crotch ring only the rigid thigh is blended (the rest of the trunk does not reach there)
    if (!(rigid[v] && thighSide[v] !== 0) && (rigid[v] || y < crotchY - 1e-9)) continue
    const g = (1 - smooth(Math.abs(x) / W)) * (1 - smooth(y >= crotchY ? (y - crotchY) / rise : (crotchY - y) / depth))
    const left = smooth((x / W + 1) / 2)
    share[v * 2] = (1 - g) * share[v * 2]! + g * left
    share[v * 2 + 1] = (1 - g) * share[v * 2 + 1]! + g * (1 - left)
  }
}

/**
 * The contact's state, made once: the thigh's rings ascending in y, five numbers each (y, breadth, depth, cx, cz, in the hip's frame, the left thigh's: the right one's cx is mirrored), the
 * press, and each hip's frames, which `pressThighs` writes each frame (`hipFrames`: hip to pelvis; `toHips`: pelvis to hip).
 */
export type ThighContact = {
  readonly rings: Float64Array
  readonly count: number
  readonly press: number
  readonly hipFrames: readonly [THREE_NS.Matrix4, THREE_NS.Matrix4]
  readonly toHips: readonly [THREE_NS.Matrix4, THREE_NS.Matrix4]
}

export const thighContactOf = (THREE: Three, rings: readonly Ring[], press: number): ThighContact => {
  const sorted = [...rings].sort((a, b) => a.y - b.y)
  const packed = new Float64Array(sorted.length * 5)
  sorted.forEach((r, k) => packed.set([r.y, r.breadth, r.depth, r.cx ?? 0, r.cz ?? 0], k * 5))
  return { rings: packed, count: sorted.length, press, hipFrames: [new THREE.Matrix4(), new THREE.Matrix4()], toHips: [new THREE.Matrix4(), new THREE.Matrix4()] }
}

/**
 * Each thigh vertex of `out` (pelvis frame) out of the other thigh's rings, to half the overlap and at most the press (see above). `pelvisInverse` is the pelvis node's inverse matrix and
 * `hipL`, `hipR` the hip nodes' matrices this frame; each hip's frames are made here, once a frame.
 */
export const pressThighs = (contact: ThighContact, thighSide: Int8Array, out: Float32Array, pelvisInverse: THREE_NS.Matrix4, hipL: THREE_NS.Matrix4, hipR: THREE_NS.Matrix4): void => {
  const frameL = contact.hipFrames[0]
  const frameR = contact.hipFrames[1]
  const toL = contact.toHips[0]
  const toR = contact.toHips[1]
  frameL.copy(pelvisInverse).multiply(hipL)
  toL.copy(frameL).invert()
  frameR.copy(pelvisInverse).multiply(hipR)
  toR.copy(frameR).invert()
  const rings = contact.rings
  const last = contact.count - 1
  const toLeft = toL.elements
  const toRight = toR.elements
  const fromLeft = frameL.elements
  const fromRight = frameR.elements
  const press = contact.press - CONTACT_EPSILON
  for (let v = 0; v < thighSide.length; v++) {
    const side = thighSide[v]!
    if (side === 0) continue
    // the other hip's frames: a left vertex (side +1) against the right thigh, whose rings are mirrored
    const e = side > 0 ? toRight : toLeft
    const f = side > 0 ? fromRight : fromLeft
    const mirror = side > 0 ? -1 : 1
    const ox = out[v * 3]!
    const oy = out[v * 3 + 1]!
    const oz = out[v * 3 + 2]!
    const w0 = 1 / (e[3]! * ox + e[7]! * oy + e[11]! * oz + e[15]!)
    const px = (e[0]! * ox + e[4]! * oy + e[8]! * oz + e[12]!) * w0
    const py = (e[1]! * ox + e[5]! * oy + e[9]! * oz + e[13]!) * w0
    const pz = (e[2]! * ox + e[6]! * oy + e[10]! * oz + e[14]!) * w0
    if (py < rings[0]! || py > rings[last * 5]!) continue
    let k = 0
    while (k < last - 1 && py > rings[(k + 1) * 5]!) k++
    const a = k * 5
    const b = a + 5
    const ay = rings[a]!
    const by = rings[b]!
    const t = by > ay ? (py - ay) / (by - ay) : 0
    const breadth = rings[a + 1]! + (rings[b + 1]! - rings[a + 1]!) * t
    const depth = rings[a + 2]! + (rings[b + 2]! - rings[a + 2]!) * t
    const cx = mirror * (rings[a + 3]! + (rings[b + 3]! - rings[a + 3]!) * t)
    const cz = rings[a + 4]! + (rings[b + 4]! - rings[a + 4]!) * t
    const dx = px - cx
    const dz = pz - cz
    const ux = dx / (breadth / 2)
    const uz = dz / (depth / 2)
    const u = Math.sqrt(ux * ux + uz * uz)
    if (u >= 1 || u < 1e-9) continue
    const semi = Math.min(breadth, depth) / 2
    const deep = (1 - u) * semi
    const keep = Math.min(deep / 2, press)
    if (deep <= keep) continue
    const scale = (1 - keep / semi) / u
    const qx = cx + dx * scale
    const qz = cz + dz * scale
    const w1 = 1 / (f[3]! * qx + f[7]! * py + f[11]! * qz + f[15]!)
    out[v * 3] = (f[0]! * qx + f[4]! * py + f[8]! * qz + f[12]!) * w1
    out[v * 3 + 1] = (f[1]! * qx + f[5]! * py + f[9]! * qz + f[13]!) * w1
    out[v * 3 + 2] = (f[2]! * qx + f[6]! * py + f[10]! * qz + f[14]!) * w1
  }
}
