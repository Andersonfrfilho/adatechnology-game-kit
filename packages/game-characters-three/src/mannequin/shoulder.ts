import type { THREE_NS, Three } from '../three'
import { ringPoint } from './loft'
import type { Ring } from './loft'

/**
 * The shoulder of the mannequin as one surface with the trunk (spec 027, owner's print 45: "o braço separado do tronco"). The thoracic piece is a loft of rings around the trunk;
 * each side of it has an armhole cut out of its grid (the armscye): the quads between the ring at the armpit (`axillaHeight`, cited) and the first ring above the acromion (on the
 * slope of the trapezius), across the side of the trunk as far front and back as the upper arm is deep. The upper arm's piece starts on the armhole's border, vertex for vertex
 * (the same positions, the same normals: one surface, as the waist's seam), and runs down to the elbow:
 * - from the border to the arm's ring at the armpit's height (`A`) it is the sleeve, a cubic Bézier per column (Hermite in Bézier form): it leaves the trunk along the trunk's own
 *   surface (the tangent across the border: down the trapezius slope at the top, round the chest at the front, up the side at the bottom) and reaches `A` along the arm's axis, so
 *   there is no crease at either end. The top columns, which carry the trapezius slope over the humeral head and down the arm's outside, are the deltoid; the front and back ones
 *   the folds of the armpit (pectoralis major and latissimus dorsi), the bottom ones the armpit's vault;
 * - from `A` down the piece is the arm's own section stack (rigid with the humerus).
 * The sleeve is rebuilt every frame from the posed border (rigid with the thorax) and the arm's ring `A` (rigid with the humerus, which carries the clavicle's motion too): the
 * shoulder's whole range (the arm overhead, across the chest, behind the back) is a bend of the sleeve, never a tube pushed into the trunk.
 * Per frame there is no allocation and no call with numbers in the per-vertex loops (CLAUDE.md §15; tests/mannequin-alloc*.test.ts): every loop is written out on typed arrays.
 */
export type ShoulderSide = {
  /** The shoulder joint's node (its matrix, local to the mannequin's root, is the humerus's pose). */
  readonly node: THREE_NS.Object3D
  /** +1 left (+x), -1 right. */
  readonly sign: 1 | -1
  /** The humeral head's radius: the sleeve's rows keep at least this far from the joint (the deltoid over the head). */
  readonly head: number
  /** The joint in the thoracic node's rest frame. */
  readonly joint: readonly [number, number, number]
  /** The upper arm's rings in the shoulder node's frame, from the joint (y = 0) down to the elbow's gap (y < 0). */
  readonly rings: readonly Ring[]
}
export type ShoulderInput = {
  readonly THREE: Three
  readonly material: THREE_NS.Material
  /** The thoracic piece (a loft with `segments` vertices per ring, its rings in `userData.rings`, open at the bottom and capped at the top) and its node. */
  readonly thoracic: THREE_NS.Mesh
  readonly thoracicNode: THREE_NS.Object3D
  readonly segments: number
  /** The armpit's height in the thoracic node's frame. */
  readonly axillaY: number
  readonly sides: readonly ShoulderSide[]
}
export type Shoulders = {
  /** The upper arm pieces (`skin:upperArm`), one per side, each under its shoulder node. */
  readonly meshes: readonly THREE_NS.Mesh[]
  /** Rebuilds both sleeves for the nodes' current transforms (call after the nodes are posed). */
  apply(): void
}

/** Rows of the sleeve between the border (row 0) and the arm's ring at the armpit (row SLEEVE_ROWS). */
export const SLEEVE_ROWS = 10
/** The armhole reaches front and back this share of the upper arm's depth (at the joint) from the side of the trunk. */
const HOLE_OF_ARM_DEPTH = 1.1
/** How far the Bézier's inner control points stand off its ends, as a share of the chord (0.55 is about a circular quarter for a right-angled turn). */
const LEAVE = 0.5
/** The least of the leaving standoff, when the trunk's tangent turns from the chord: the sleeve still leaves the trunk along the trunk, with no crease at the border. */
const LEAVE_LEAST = 0.2
/** The armhole's top edge, as a share of the way from the acromion's ring up to the neck base's. */
const TOP_OF_SLOPE = 0.33
const ARRIVE = 0.5
/** The least of the arrival's standoff when the arm's axis turns away from the chord (the arm raised over the border): the column still arrives along the arm. */
const ARRIVE_LEAST = 0.15
/**
 * The least of either standoff, as a share of the border vertex's distance from the joint: where the border lies beside the ring A (the armpit, the arm hanging against the trunk's
 * side) the chord is a few millimetres and a standoff that shares it leaves no vault, the column a crumple the next columns cross; the skin goes up into the armpit's vault and down
 * the arm's inside.
 */
const VAULT = 0.25
/** The relaxation of the sleeve's inner rows: Jacobi steps and the share of the way to the neighbours' mean each takes. */
/** The width of the smooth maximum that keeps the sleeve off the humeral head, as a share of the head's radius. */
const HEAD_SOFT = 0.5
const RELAX_STEPS = 3
const RELAX = 0.5
/** The sleeve's ring `A` lies between these shares of the upper arm's length below the joint. */
const A_LEAST = 0.25
const A_MOST = 0.6

type Side = {
  readonly mesh: THREE_NS.Mesh
  readonly node: THREE_NS.Object3D
  readonly head: number
  /** Per column, the least arriving standoff: on the arm's outside the column arrives from over the humeral head (the deltoid), on its inside from no higher than the chord says. */
  readonly deltoid: Float64Array
  /** Vertices around a row of the piece (the border's length). */
  readonly around: number
  /** The border's vertices in the thoracic piece, in the order of the piece's columns. */
  readonly border: Uint32Array
  /** The border's rest positions and the tangents across it into the hole (thoracic frame), and the thoracic piece's one-sided normals there (rest). */
  readonly borderRest: Float64Array
  readonly tangent: Float64Array
  readonly borderNormal: Float64Array
  /** The arm's direction down its axis at `A` (shoulder frame). */
  readonly axis: Float64Array
  /** The posed border and its tangents in the shoulder frame (this frame's). */
  readonly p0: Float64Array
  readonly t0: Float64Array
  /** Vertices of the rows whose normals the sleeve changes (rows 0 to SLEEVE_ROWS), the triangles round them (rows 0 to SLEEVE_ROWS + 1), and a mask of the first. */
  readonly affected: Uint32Array
  readonly triangles: Uint32Array
  readonly mask: Uint8Array
  /** The relaxed rows of one step (rows 2 to SLEEVE_ROWS - 2). */
  readonly scratch: Float64Array
}

/** The Bernstein weights of each sleeve row (t = row / SLEEVE_ROWS), four per row. */
const BERNSTEIN = ((): Float64Array => {
  const w = new Float64Array((SLEEVE_ROWS + 1) * 4)
  for (let r = 0; r <= SLEEVE_ROWS; r++) {
    const t = r / SLEEVE_ROWS
    const s = 1 - t
    w[r * 4] = s * s * s
    w[r * 4 + 1] = 3 * s * s * t
    w[r * 4 + 2] = 3 * s * t * t
    w[r * 4 + 3] = t * t * t
  }
  return w
})()

/** The ring at distance `d` down the arm (`rings` from the joint down, y = -d), linear between the two rings round it. */
const ringAt = (rings: readonly Ring[], d: number): Ring => {
  let k = 0
  while (k < rings.length - 2 && -rings[k + 1]!.y < d) k++
  const a = rings[k]!
  const b = rings[k + 1]!
  const u = Math.min(1, Math.max(0, (d + a.y) / (a.y - b.y)))
  const lerp = (p: number, q: number): number => p + (q - p) * u
  return { y: -d, breadth: lerp(a.breadth, b.breadth), depth: lerp(a.depth, b.depth), shape: lerp(a.shape ?? 2, b.shape ?? 2), cx: lerp(a.cx ?? 0, b.cx ?? 0), cz: lerp(a.cz ?? 0, b.cz ?? 0) }
}

export const createShoulders = (input: ShoulderInput): Shoulders => {
  const { THREE, thoracic, segments: n } = input
  const geometry = thoracic.geometry
  const rings = thoracic.userData.rings as readonly Ring[]
  const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
  const P = position.array as Float32Array
  const at = (i: number, k: number): number => i * n + (((k % n) + n) % n)
  const station = rings.findIndex((ring) => ring.station === 'torso.shoulders')
  if (station < 2 || station + 1 >= rings.length) throw new Error('the thoracic piece has no ring above the acromion for the armhole')
  // the top edge: the ring nearest a third of the way from the acromion up to the neck base, on the trapezius slope
  const neckBase = rings.findIndex((ring) => ring.station === 'torso.neckBase')
  const slopeAt = rings[station]!.y + (rings[neckBase < 0 ? station + 1 : neckBase]!.y - rings[station]!.y) * TOP_OF_SLOPE
  let top = station + 1
  for (let i = station + 1; i < rings.length - 1; i++) if (Math.abs(rings[i]!.y - slopeAt) < Math.abs(rings[top]!.y - slopeAt)) top = i
  // and over the humeral head: on a narrow slope (a child's) the ring a third of the way up lies a few millimetres over the joint, the clavicle's end above it
  const overHead = Math.max(...input.sides.map((side) => side.joint[1] + side.head))
  while (top < rings.length - 2 && rings[top]!.y < overHead) top++
  let bottom = 1
  for (let i = 1; i < station - 1; i++) if (Math.abs(rings[i]!.y - input.axillaY) < Math.abs(rings[bottom]!.y - input.axillaY)) bottom = i
  // an even count of rows up the hole, so the front and back edges have a middle vertex (the arm's front and back): the top edge moves one ring, to the nearer of the two
  if ((top - bottom) % 2 === 1) top = top + 1 < rings.length - 1 && (top - 1 <= station || Math.abs(rings[top + 1]!.y - slopeAt) < Math.abs(rings[top - 1]!.y - slopeAt)) ? top + 1 : top - 1
  const H = top - bottom

  // ---- the holes: the quads of each armhole come out of the thoracic piece's index (the loft's side quads are 6 indices each, ring by ring)
  const removed = new Uint8Array(rings.length * n)
  const plans = input.sides.map((side) => {
    const k0 = side.sign > 0 ? n / 4 : (3 * n) / 4
    const half = (HOLE_OF_ARM_DEPTH * side.rings[0]!.depth) / 2
    // the columns reach as far front and back as the arm's depth on every ring of the hole: on the armpit's ring (narrow and deep) a column lies further forward than on the acromion's
    const within = (k: number): boolean => {
      for (let i = bottom; i <= top; i++) if (Math.abs(P[at(i, k) * 3 + 2]!) > half) return false
      return true
    }
    let w = 1
    while (w < n / 4 - 1 && within(k0 - w - 1) && within(k0 + w + 1)) w++
    const front = k0 - side.sign * w
    const back = k0 + side.sign * w
    for (let i = bottom; i < top; i++) for (let k = Math.min(front, back); k < Math.max(front, back); k++) removed[i * n + k] = 1
    return { side, front, back, dk: side.sign }
  })
  const source = geometry.getIndex()!.array
  const sideCount = (rings.length - 1) * n * 6
  const kept: number[] = []
  for (let t = 0; t < source.length; t += 3) {
    if (t < sideCount && removed[Math.floor(t / 6)]) continue
    kept.push(source[t]!, source[t + 1]!, source[t + 2]!)
  }
  const cut = source.length - kept.length
  geometry.setIndex(kept)
  // the side's vertex count per ring, which the index no longer gives (the side's group is short of the armholes' quads)
  thoracic.userData.segments = n
  const groups = geometry.groups.map((g, k) => (k === 0 ? { ...g, count: g.count - cut } : { ...g, start: g.start - cut }))
  geometry.clearGroups()
  for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex)
  geometry.computeVertexNormals()
  const thoracicNormals = (geometry.getAttribute('normal') as THREE_NS.BufferAttribute).array as Float32Array

  const sides: Side[] = plans.map(({ side, front, back, dk }) => {
    // ---- the border, in the order of the arm's columns: up the front edge, along the top (over the shoulder), down the back edge, back along the bottom (the armpit)
    const border: number[] = []
    const into: [number, number][] = []
    for (let i = bottom; i <= top; i++) border.push(at(i, front))
    for (let k = front + dk; k !== back + dk; k += dk) border.push(at(top, k))
    for (let i = top - 1; i >= bottom; i--) border.push(at(i, back))
    for (let k = back - dk; k !== front; k -= dk) border.push(at(bottom, k))
    const around = border.length
    // the tangent across the border into the hole, from the neighbour on the grid (the two edges' at a corner)
    const vertexOf = (v: number): [number, number] => [Math.floor(v / n), v % n]
    border.forEach((v) => {
      const [i, k] = vertexOf(v)
      const list: [number, number][] = []
      const isFront = k === ((front % n) + n) % n
      const isBack = k === ((back % n) + n) % n
      if (isFront && i > bottom - 1) list.push([at(i, k + dk), v])
      if (isBack) list.push([at(i, k - dk), v])
      if (i === top) list.push([at(top - 1, k), v])
      if (i === bottom) list.push([at(bottom + 1, k), v])
      into.push(...list.map(([a, b]): [number, number] => [a, b]))
      into.push([-1, -1])
    })
    const tangent = new Float64Array(around * 3)
    let j = 0
    let sx = 0
    let sy = 0
    let sz = 0
    for (const [a, b] of into) {
      if (a < 0) {
        const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1
        tangent[j * 3] = sx / l
        tangent[j * 3 + 1] = sy / l
        tangent[j * 3 + 2] = sz / l
        j++
        sx = sy = sz = 0
        continue
      }
      const x = P[a * 3]! - P[b * 3]!
      const y = P[a * 3 + 1]! - P[b * 3 + 1]!
      const z = P[a * 3 + 2]! - P[b * 3 + 2]!
      const l = Math.sqrt(x * x + y * y + z * z) || 1
      sx += x / l
      sy += y / l
      sz += z / l
    }
    const borderRest = new Float64Array(around * 3)
    const borderNormal = new Float64Array(around * 3)
    border.forEach((v, q) => {
      for (let c = 0; c < 3; c++) {
        borderRest[q * 3 + c] = P[v * 3 + c]!
        borderNormal[q * 3 + c] = thoracicNormals[v * 3 + c]!
      }
    })

    // ---- the arm: the ring A at the armpit's height (a share of the arm's length below the joint) and the rings under it, each with the border's count of vertices. Each edge of
    // the border takes a quarter of the arm, its corners on the diagonals: the front edge the arm's front, the top its outside, the back its back, the bottom its inside (the
    // armpit); the edges' middles, vertices (H and the top's 2w steps are even), are the arm's extremes, so every ring's bounding box is its breadth x depth
    const length = -side.rings[side.rings.length - 1]!.y
    const dA = Math.min(A_MOST * length, Math.max(A_LEAST * length, side.joint[1] - rings[bottom]!.y))
    const armRings = [ringAt(side.rings, dA), ...side.rings.filter((ring) => -ring.y > dA + 1e-6)]
    const steps = [H, around / 2 - H, H, around / 2 - H]
    const angles = Float64Array.from({ length: around }, (_, q) => {
      let edge = 0
      let from = 0
      while (q >= from + steps[edge]!) from += steps[edge++]!
      return side.sign * (Math.PI / 2) * (edge - 0.5 + (q - from) / steps[edge]!)
    })
    const rows = SLEEVE_ROWS + armRings.length
    const vertices = new Float32Array((rows * around + 1 + around) * 3)
    armRings.forEach((ring, r) => {
      for (let q = 0; q < around; q++) {
        const [x, z] = ringPoint(ring, angles[q]!)
        const v = ((SLEEVE_ROWS + r) * around + q) * 3
        vertices[v] = x
        vertices[v + 1] = ring.y
        vertices[v + 2] = z
      }
    })
    // the end cap at the elbow: a centre and the last ring again (its own normals, flat)
    const last = armRings[armRings.length - 1]!
    const capCentre = rows * around
    vertices[capCentre * 3] = last.cx ?? 0
    vertices[capCentre * 3 + 1] = last.y
    vertices[capCentre * 3 + 2] = last.cz ?? 0
    vertices.copyWithin((capCentre + 1) * 3, (rows - 1) * around * 3, rows * around * 3)
    const axis = new Float64Array(3)
    {
      const a = armRings[0]!
      const b = armRings[armRings.length - 1]!
      const x = (b.cx ?? 0) - (a.cx ?? 0)
      const y = b.y - a.y
      const z = (b.cz ?? 0) - (a.cz ?? 0)
      const l = Math.sqrt(x * x + y * y + z * z)
      axis[0] = x / l
      axis[1] = y / l
      axis[2] = z / l
    }
    const indices: number[] = []
    for (let r = 0; r < rows - 1; r++) {
      for (let q = 0; q < around; q++) {
        const a = r * around + q
        const b = r * around + ((q + 1) % around)
        const c = (r + 1) * around + q
        const d = (r + 1) * around + ((q + 1) % around)
        indices.push(a, c, b, b, c, d)
      }
    }
    // the winding that faces out of the arm (the right side's columns turn the other way round): the first quad of the ring A against the way out from its centre
    {
      const a = SLEEVE_ROWS * around
      const v = (k: number, c: number): number => vertices[k * 3 + c]!
      const [ia, ic, ib] = [indices[a * 6]!, indices[a * 6 + 1]!, indices[a * 6 + 2]!]
      const e1 = [0, 1, 2].map((c) => v(ic, c) - v(ia, c))
      const e2 = [0, 1, 2].map((c) => v(ib, c) - v(ia, c))
      const normal = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
      const ring = armRings[0]!
      const out = [v(ia, 0) - (ring.cx ?? 0), 0, v(ia, 2) - (ring.cz ?? 0)]
      // three.js faces a triangle (a, b, c) towards (b - a) x (c - a): for (a, c, b) that is (c - a) x (b - a), which must point out of the arm
      if (normal[0]! * out[0]! + normal[2]! * out[2]! < 0) for (let t = 0; t < indices.length; t += 3) [indices[t + 1], indices[t + 2]] = [indices[t + 2]!, indices[t + 1]!]
    }
    const sideTriangles = indices.length
    // the cap faces down the arm, wound the way the side's quads are (seen from below the arm the columns turn the same way as the side's first triangle shows)
    const flipped = indices[1] !== around
    for (let q = 0; q < around; q++) {
      const a = capCentre + 1 + q
      const b = capCentre + 1 + ((q + 1) % around)
      if (flipped) indices.push(capCentre, a, b)
      else indices.push(capCentre, b, a)
    }
    const made = new THREE.BufferGeometry()
    made.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    made.setIndex(indices)
    made.addGroup(0, sideTriangles, 0)
    made.addGroup(sideTriangles, indices.length - sideTriangles, 0)
    const mesh = new THREE.Mesh(made, input.material)
    mesh.name = 'skin:upperArm'
    mesh.userData.rings = side.rings
    // the stations drawn as rings: those from the ring A down (a station above it, the upper arm's proximal one, lies in the sleeve, which blends the trunk into the arm there)
    mesh.userData.stations = armRings.filter((ring) => ring.station).map((ring) => ({ id: ring.station!, y: ring.y }))
    mesh.userData.armhole = { border: Uint32Array.from(border), rows: SLEEVE_ROWS, around }
    side.node.add(mesh)

    // ---- the normals the sleeve changes: rows 0 to SLEEVE_ROWS, from the triangles of rows 0 to SLEEVE_ROWS + 1
    const affected = Uint32Array.from({ length: (SLEEVE_ROWS + 1) * around }, (_, v) => v)
    const triangles = Uint32Array.from(indices.slice(0, (SLEEVE_ROWS + 1) * around * 6))
    const mask = new Uint8Array(capCentre + 1 + around)
    mask.fill(1, 0, (SLEEVE_ROWS + 1) * around)
    // the outside's columns (the top edge's, round to the corners) arrive from over the head: the ring A's depth under the joint and the head's radius, by how far out the column faces
    const deltoid = Float64Array.from(angles, (angle) => Math.max(0, side.sign * Math.sin(angle)) * (dA + side.head))
    return { mesh, node: side.node, head: side.head, deltoid, around, border: Uint32Array.from(border), borderRest, tangent, borderNormal, axis, p0: new Float64Array(around * 3), t0: new Float64Array(around * 3), affected, triangles, mask, scratch: new Float64Array((SLEEVE_ROWS - 3) * around * 3) }
  })

  // every transform the sleeves read each frame is made here, once
  const relative = new Float64Array(16)
  const thoracicNormalAttribute = geometry.getAttribute('normal') as THREE_NS.BufferAttribute

  /** The sleeve of one side for the nodes' current matrices: the border posed into the shoulder's frame, a Bézier per column down to the ring A, the normals of the rows it moves. */
  const sleeve = (side: Side): void => {
    // thoracic frame to shoulder frame: S^-1 T (both local to the root), written out by hand into a typed array: S^-1 = diag(1/s) R^T [I | -t] from the shoulder's position,
    // quaternion and scale, T the thoracic node's matrix (column-major, as three.js keeps it)
    const { position, quaternion, scale } = side.node
    const qx = quaternion.x
    const qy = quaternion.y
    const qz = quaternion.z
    const qw = quaternion.w
    const sx = 1 / scale.x
    const sy = 1 / scale.y
    const sz = 1 / scale.z
    // rows of R^T (the columns of R), each over its scale
    const r00 = (1 - 2 * (qy * qy + qz * qz)) * sx
    const r01 = 2 * (qx * qy + qz * qw) * sx
    const r02 = 2 * (qx * qz - qy * qw) * sx
    const r10 = 2 * (qx * qy - qz * qw) * sy
    const r11 = (1 - 2 * (qx * qx + qz * qz)) * sy
    const r12 = 2 * (qy * qz + qx * qw) * sy
    const r20 = 2 * (qx * qz + qy * qw) * sz
    const r21 = 2 * (qy * qz - qx * qw) * sz
    const r22 = (1 - 2 * (qx * qx + qy * qy)) * sz
    const t = input.thoracicNode.matrix.elements
    const e = relative
    for (let c = 0; c < 4; c++) {
      const w = c === 3 ? 1 : 0
      const x = t[c * 4]! - position.x * w
      const y = t[c * 4 + 1]! - position.y * w
      const z = t[c * 4 + 2]! - position.z * w
      e[c * 4] = r00 * x + r01 * y + r02 * z
      e[c * 4 + 1] = r10 * x + r11 * y + r12 * z
      e[c * 4 + 2] = r20 * x + r21 * y + r22 * z
      e[c * 4 + 3] = w
    }
    const { around, borderRest, tangent, p0, t0, axis } = side
    const attribute = side.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const out = attribute.array as Float32Array
    const ux = axis[0]!
    const uy = axis[1]!
    const uz = axis[2]!
    for (let q = 0; q < around; q++) {
      const x = borderRest[q * 3]!
      const y = borderRest[q * 3 + 1]!
      const z = borderRest[q * 3 + 2]!
      p0[q * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!
      p0[q * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!
      p0[q * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!
      const tx = tangent[q * 3]!
      const ty = tangent[q * 3 + 1]!
      const tz = tangent[q * 3 + 2]!
      t0[q * 3] = e[0]! * tx + e[4]! * ty + e[8]! * tz
      t0[q * 3 + 1] = e[1]! * tx + e[5]! * ty + e[9]! * tz
      t0[q * 3 + 2] = e[2]! * tx + e[6]! * ty + e[10]! * tz
      // the ring A's vertex of this column (fixed in the shoulder's frame)
      const a = (SLEEVE_ROWS * around + q) * 3
      const ax = out[a]!
      const ay = out[a + 1]!
      const az = out[a + 2]!
      const px = p0[q * 3]!
      const py = p0[q * 3 + 1]!
      const pz = p0[q * 3 + 2]!
      const cx = ax - px
      const cy = ay - py
      const cz = az - pz
      const chord = Math.sqrt(cx * cx + cy * cy + cz * cz)
      const inv = chord > 0 ? 1 / chord : 0
      // leave along the trunk only as far as the trunk's tangent heads towards the arm, arrive along the arm's axis (less when the axis turns from the chord)
      const leaving = (t0[q * 3]! * cx + t0[q * 3 + 1]! * cy + t0[q * 3 + 2]! * cz) * inv
      const arriving = (ux * cx + uy * cy + uz * cz) * inv
      // clamped with Math.min/max: a ternary that joins a double with the literal 1 (a small integer) leaves V8 a tagged value, a heap number per column
      const vault = VAULT * Math.sqrt(px * px + py * py + pz * pz)
      const lead = Math.max(vault, LEAVE * chord * Math.min(1, Math.max(LEAVE_LEAST, leaving)))
      const trail = Math.max(vault, side.deltoid[q]!, ARRIVE * chord * Math.min(1, Math.max(ARRIVE_LEAST, arriving)))
      const b1x = px + t0[q * 3]! * lead
      const b1y = py + t0[q * 3 + 1]! * lead
      const b1z = pz + t0[q * 3 + 2]! * lead
      const b2x = ax - ux * trail
      const b2y = ay - uy * trail
      const b2z = az - uz * trail
      for (let r = 0; r < SLEEVE_ROWS; r++) {
        const w0 = BERNSTEIN[r * 4]!
        const w1 = BERNSTEIN[r * 4 + 1]!
        const w2 = BERNSTEIN[r * 4 + 2]!
        const w3 = BERNSTEIN[r * 4 + 3]!
        const v = (r * around + q) * 3
        out[v] = w0 * px + w1 * b1x + w2 * b2x + w3 * ax
        out[v + 1] = w0 * py + w1 * b1y + w2 * b2y + w3 * ay
        out[v + 2] = w0 * pz + w1 * b1z + w2 * b2z + w3 * az
      }
    }
    relax(side, out)
    clear(side, out)
    attribute.needsUpdate = true
    normals(side, out)
    shareBorderNormals(side, e)
  }

  /**
   * The sleeve's inner rows relaxed towards the mean of their four neighbours (row and column), RELAX_STEPS Jacobi steps: where the arm swings far from the trunk (overhead, across
   * the chest) neighbouring columns head off along different tangents and a row could crease; the mean irons the crease out. The border, its first row and the arm's last two rows
   * do not move, so the sleeve still leaves the trunk and reaches the arm along the same tangents.
   */
  const relax = (side: Side, out: Float32Array): void => {
    const { around, scratch } = side
    for (let step = 0; step < RELAX_STEPS; step++) {
      for (let r = 2; r < SLEEVE_ROWS - 1; r++) {
        for (let q = 0; q < around; q++) {
          const v = (r * around + q) * 3
          const left = (r * around + (q === 0 ? around - 1 : q - 1)) * 3
          const right = (r * around + (q === around - 1 ? 0 : q + 1)) * 3
          const up = v - around * 3
          const down = v + around * 3
          const s = ((r - 2) * around + q) * 3
          for (let c = 0; c < 3; c++) scratch[s + c] = out[v + c]! + RELAX * ((out[left + c]! + out[right + c]! + out[up + c]! + out[down + c]!) * 0.25 - out[v + c]!)
        }
      }
      for (let r = 2; r < SLEEVE_ROWS - 1; r++) {
        for (let q = 0; q < around; q++) {
          const v = (r * around + q) * 3
          const s = ((r - 2) * around + q) * 3
          out[v] = scratch[s]!
          out[v + 1] = scratch[s + 1]!
          out[v + 2] = scratch[s + 2]!
        }
      }
    }
  }

  /**
   * The sleeve's inner rows kept off the humeral head: a row closer to the joint (the shoulder frame's origin) than the head's radius is taken out to it, by a smooth maximum over
   * HEAD_SOFT of the radius so the deltoid rounds over the head with no ridge. Where the trunk's top edge lies over the joint (a child's narrow slope) the columns would otherwise run
   * from the border straight down through the head to the arm.
   */
  const clear = (side: Side, out: Float32Array): void => {
    const { around, head } = side
    const soft = HEAD_SOFT * head
    for (let v = around * 3; v < SLEEVE_ROWS * around * 3; v += 3) {
      const x = out[v]!
      const y = out[v + 1]!
      const z = out[v + 2]!
      const d = Math.sqrt(x * x + y * y + z * z)
      // Math.max, not a ternary with the literal 0: that joins a small integer with a double and V8 boxes the result (a heap number per vertex)
      const h = Math.max(0, soft - Math.abs(d - head)) / soft
      const to = Math.max(d, head) + (h * h * soft) / 4
      if (to === d || d === 0) continue
      const scale = to / d
      out[v] = x * scale
      out[v + 1] = y * scale
      out[v + 2] = z * scale
    }
  }

  /** The normals of the sleeve's rows, as BufferGeometry.computeVertexNormals does them (the same sums in the same order), over the triangles round them only. */
  const normals = (side: Side, p: Float32Array): void => {
    const attribute = side.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute
    const nrm = attribute.array as Float32Array
    const { affected, triangles, mask } = side
    for (let i = 0; i < affected.length; i++) {
      const v = affected[i]! * 3
      nrm[v] = 0
      nrm[v + 1] = 0
      nrm[v + 2] = 0
    }
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t]!
      const b = triangles[t + 1]!
      const c = triangles[t + 2]!
      const cbx = p[c * 3]! - p[b * 3]!
      const cby = p[c * 3 + 1]! - p[b * 3 + 1]!
      const cbz = p[c * 3 + 2]! - p[b * 3 + 2]!
      const abx = p[a * 3]! - p[b * 3]!
      const aby = p[a * 3 + 1]! - p[b * 3 + 1]!
      const abz = p[a * 3 + 2]! - p[b * 3 + 2]!
      const x = cby * abz - cbz * aby
      const y = cbz * abx - cbx * abz
      const z = cbx * aby - cby * abx
      if (mask[a]) {
        nrm[a * 3] = nrm[a * 3]! + x
        nrm[a * 3 + 1] = nrm[a * 3 + 1]! + y
        nrm[a * 3 + 2] = nrm[a * 3 + 2]! + z
      }
      if (mask[b]) {
        nrm[b * 3] = nrm[b * 3]! + x
        nrm[b * 3 + 1] = nrm[b * 3 + 1]! + y
        nrm[b * 3 + 2] = nrm[b * 3 + 2]! + z
      }
      if (mask[c]) {
        nrm[c * 3] = nrm[c * 3]! + x
        nrm[c * 3 + 1] = nrm[c * 3 + 1]! + y
        nrm[c * 3 + 2] = nrm[c * 3 + 2]! + z
      }
    }
    for (let i = 0; i < affected.length; i++) {
      const v = affected[i]! * 3
      const scale = 1 / (Math.sqrt(nrm[v]! * nrm[v]! + nrm[v + 1]! * nrm[v + 1]! + nrm[v + 2]! * nrm[v + 2]!) || 1)
      nrm[v] = nrm[v]! * scale
      nrm[v + 1] = nrm[v + 1]! * scale
      nrm[v + 2] = nrm[v + 2]! * scale
    }
    attribute.needsUpdate = true
  }

  /**
   * The border is one ring of vertices in two pieces, each of which smooths its normals over its own triangles: both take the joined surface's one normal there, the mean of the
   * thoracic piece's (rest, its frame) and the sleeve's (this frame, the shoulder's), each written in its own piece's frame. `e` is the thoracic-to-shoulder matrix.
   */
  const shareBorderNormals = (side: Side, e: Float64Array): void => {
    const nrm = (side.mesh.geometry.getAttribute('normal') as THREE_NS.BufferAttribute).array as Float32Array
    const { around, border, borderNormal } = side
    for (let q = 0; q < around; q++) {
      const sx = nrm[q * 3]!
      const sy = nrm[q * 3 + 1]!
      const sz = nrm[q * 3 + 2]!
      // the sleeve's normal into the thoracic frame: the transpose of the rotation
      let x = borderNormal[q * 3]! + (e[0]! * sx + e[1]! * sy + e[2]! * sz)
      let y = borderNormal[q * 3 + 1]! + (e[4]! * sx + e[5]! * sy + e[6]! * sz)
      let z = borderNormal[q * 3 + 2]! + (e[8]! * sx + e[9]! * sy + e[10]! * sz)
      const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
      x = x * scale
      y = y * scale
      z = z * scale
      const v = border[q]! * 3
      thoracicNormals[v] = x
      thoracicNormals[v + 1] = y
      thoracicNormals[v + 2] = z
      nrm[q * 3] = e[0]! * x + e[4]! * y + e[8]! * z
      nrm[q * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z
      nrm[q * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z
    }
    thoracicNormalAttribute.needsUpdate = true
  }

  // the rest pose (the nodes at their reference transforms): the sleeves' rows, every normal of the arm pieces, then the bounds, which hold the sleeve in any pose (it lies in the
  // hull of the border, the ring A and the two control points, all within the chord's reach of the joint)
  input.thoracicNode.updateMatrix()
  for (const side of sides) {
    const made = side.mesh.geometry
    made.computeVertexNormals()
    sleeve(side)
    made.computeBoundingBox()
    made.computeBoundingSphere()
    let reach = 0
    for (let q = 0; q < side.around; q++) {
      const x = side.p0[q * 3]!
      const y = side.p0[q * 3 + 1]!
      const z = side.p0[q * 3 + 2]!
      reach = Math.max(reach, Math.sqrt(x * x + y * y + z * z))
    }
    made.boundingBox!.expandByScalar(reach)
    made.boundingSphere!.radius += reach
  }

  return {
    meshes: sides.map((side) => side.mesh),
    apply() {
      input.thoracicNode.updateMatrix()
      for (let s = 0; s < sides.length; s++) sleeve(sides[s]!)
    },
  }
}
