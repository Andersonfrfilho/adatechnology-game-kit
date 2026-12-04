import * as THREE from 'three'

/** A slot one can look through the closed body: an uncovered patch of a view, walled in by the vehicle, whose line of sight runs under the skin. */
export type SeeThroughHole = {
  readonly view: string
  /** Pixels of the patch (`PIXEL` m a side). */
  readonly px: number
  /** Centre of the patch, on the nearest surface round it, in the vehicle's frame (+x to the front). */
  readonly at: readonly [number, number, number]
  /** The meshes round it, most pixels first. */
  readonly near: readonly string[]
}

/** Side of a pixel of the views, metres: a slot of 1 cm seen at a slant still shows. */
const PIXEL = 0.004
/** A patch smaller than this is the seam between two triangles, not a slot. */
const MIN_PIXELS = 4
/** Side of a pixel of the three axis maps that say whether a point is inside the body. */
const AXIS_PIXEL = 0.01
/** The views: elevations and headings round the vehicle, degrees. */
const ELEVATIONS = [-45, -20, 0, 20, 45]
const HEADINGS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
/** Steps along a slot's line of sight, metres, and how many of them must be under the skin. */
const LINE_STEP = 0.04
const LINE_UNDER = 2

type Triangles = { readonly xyz: Float64Array; readonly owner: Int32Array }

function trianglesOf(node: THREE.Object3D, meshes: readonly THREE.Mesh[]): Triangles {
  node.updateMatrixWorld(true)
  const inverse = new THREE.Matrix4().copy(node.matrixWorld).invert()
  const relative = new THREE.Matrix4()
  const point = new THREE.Vector3()
  const xyz: number[] = []
  const owner: number[] = []
  meshes.forEach((mesh, meshIndex) => {
    const position = mesh.geometry.getAttribute('position')
    if (!position) return
    relative.multiplyMatrices(inverse, mesh.matrixWorld)
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let k = 0; k + 2 < count; k += 3) {
      for (let j = 0; j < 3; j++) {
        point.fromBufferAttribute(position, index ? index.getX(k + j) : k + j).applyMatrix4(relative)
        xyz.push(point.x, point.y, point.z)
      }
      owner.push(meshIndex)
    }
  })
  return { xyz: Float64Array.from(xyz), owner: Int32Array.from(owner) }
}

type Raster = {
  readonly u0: number
  readonly w0: number
  readonly nu: number
  readonly nw: number
  readonly nearest: Int32Array
  readonly near: Float32Array
  readonly far: Float32Array
  /** Depth of the nearest and farthest vertex along `d`. */
  readonly z0: number
  readonly z1: number
}

/** Every triangle drawn on a grid of `pixel` m across the plane of `e1` and `e2`: per pixel, the nearest triangle's owner and the depth span along `d`. */
function rasterOf(tris: Triangles, axes: { e1: THREE.Vector3; e2: THREE.Vector3; d: THREE.Vector3 }, pixel: number): Raster {
  const { xyz, owner } = tris
  const n = owner.length * 3
  const U = new Float64Array(n)
  const W = new Float64Array(n)
  const Z = new Float64Array(n)
  let u0 = Infinity
  let u1 = -Infinity
  let w0 = Infinity
  let w1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  for (let i = 0; i < n; i++) {
    const x = xyz[i * 3]!
    const y = xyz[i * 3 + 1]!
    const z = xyz[i * 3 + 2]!
    U[i] = x * axes.e1.x + y * axes.e1.y + z * axes.e1.z
    W[i] = x * axes.e2.x + y * axes.e2.y + z * axes.e2.z
    Z[i] = x * axes.d.x + y * axes.d.y + z * axes.d.z
    u0 = Math.min(u0, U[i]!)
    u1 = Math.max(u1, U[i]!)
    w0 = Math.min(w0, W[i]!)
    w1 = Math.max(w1, W[i]!)
    z0 = Math.min(z0, Z[i]!)
    z1 = Math.max(z1, Z[i]!)
  }
  u0 -= 2 * pixel
  w0 -= 2 * pixel
  const nu = Math.ceil((u1 - u0) / pixel) + 3
  const nw = Math.ceil((w1 - w0) / pixel) + 3
  const nearest = new Int32Array(nu * nw).fill(-1)
  const near = new Float32Array(nu * nw).fill(Infinity)
  const far = new Float32Array(nu * nw).fill(-Infinity)
  for (let t = 0; t < owner.length; t++) {
    const i = t * 3
    const ax = (U[i]! - u0) / pixel
    const ay = (W[i]! - w0) / pixel
    const bx = (U[i + 1]! - u0) / pixel
    const by = (W[i + 1]! - w0) / pixel
    const cx = (U[i + 2]! - u0) / pixel
    const cy = (W[i + 2]! - w0) / pixel
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (Math.abs(area) < 1e-12) continue
    const zNear = Math.min(Z[i]!, Z[i + 1]!, Z[i + 2]!)
    const zFar = Math.max(Z[i]!, Z[i + 1]!, Z[i + 2]!)
    const xMin = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
    const xMax = Math.min(nu - 1, Math.ceil(Math.max(ax, bx, cx)))
    const yMin = Math.max(0, Math.floor(Math.min(ay, by, cy)))
    const yMax = Math.min(nw - 1, Math.ceil(Math.max(ay, by, cy)))
    for (let y = yMin; y <= yMax; y++)
      for (let x = xMin; x <= xMax; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area
        const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area
        if (wa < 0 || wb < 0 || wa + wb > 1) continue
        const k = y * nu + x
        if (zFar > far[k]!) far[k] = zFar
        if (zNear < near[k]!) {
          near[k] = zNear
          nearest[k] = owner[t]!
        }
      }
  }
  return { u0, w0, nu, nw, nearest, near, far, z0, z1 }
}

function axesOf(d: THREE.Vector3): { e1: THREE.Vector3; e2: THREE.Vector3; d: THREE.Vector3 } {
  const up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
  const e1 = new THREE.Vector3().crossVectors(d, up).normalize()
  const e2 = new THREE.Vector3().crossVectors(e1, d).normalize()
  return { e1, e2, d }
}

/** Whether a point of the vehicle's frame is under its skin: something above it and on all four sides. */
function insideTestOf(tris: Triangles): (p: THREE.Vector3) => boolean {
  const maps = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)].map((d) => {
    const axes = axesOf(d)
    return { axes, raster: rasterOf(tris, axes, AXIS_PIXEL) }
  })
  const spanAt = (m: (typeof maps)[number], p: THREE.Vector3): [number, number] | null => {
    const x = Math.floor((p.dot(m.axes.e1) - m.raster.u0) / AXIS_PIXEL)
    const y = Math.floor((p.dot(m.axes.e2) - m.raster.w0) / AXIS_PIXEL)
    if (x < 0 || y < 0 || x >= m.raster.nu || y >= m.raster.nw) return null
    const k = y * m.raster.nu + x
    return m.raster.nearest[k]! < 0 ? null : [m.raster.near[k]!, m.raster.far[k]!]
  }
  return (p) => {
    const vertical = spanAt(maps[0]!, p)
    if (!vertical || vertical[1] <= p.y) return false
    let sides = 0
    for (const m of [maps[1]!, maps[2]!]) {
      const span = spanAt(m, p)
      if (!span) continue
      const depth = p.dot(m.axes.d)
      if (span[1] > depth) sides++
      if (span[0] < depth) sides++
    }
    return sides >= 4
  }
}

/**
 * The slots one sees the world through, across the closed body of a vehicle. Each view draws every visible triangle; a patch left
 * uncovered that the background cannot reach from the edge of the view is walled in by the vehicle, and it is a slot when its line of
 * sight runs under the skin (so a window without glass on an open cab, or a spoked wheel, is not one: nothing is over them on three sides).
 */
export function seeThroughHolesOf(node: THREE.Object3D, label: (mesh: THREE.Mesh) => string): SeeThroughHole[] {
  const meshes: THREE.Mesh[] = []
  node.traverseVisible((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && mesh.geometry.getAttribute('position')) meshes.push(mesh)
  })
  const tris = trianglesOf(node, meshes)
  const inside = insideTestOf(tris)
  const holes: SeeThroughHole[] = []
  for (const elevation of ELEVATIONS)
    for (const heading of HEADINGS) {
      const e = (elevation * Math.PI) / 180
      const a = (heading * Math.PI) / 180
      const axes = axesOf(new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)))
      const r = rasterOf(tris, axes, PIXEL)
      const { nu, nw, nearest } = r
      const seen = new Uint8Array(nu * nw)
      const stack: number[] = []
      for (let x = 0; x < nu; x++) stack.push(x, (nw - 1) * nu + x)
      for (let y = 0; y < nw; y++) stack.push(y * nu, y * nu + nu - 1)
      while (stack.length) {
        const k = stack.pop()!
        if (seen[k] || nearest[k]! >= 0) continue
        seen[k] = 1
        const x = k % nu
        if (x > 0) stack.push(k - 1)
        if (x < nu - 1) stack.push(k + 1)
        if (k >= nu) stack.push(k - nu)
        if (k < nu * (nw - 1)) stack.push(k + nu)
      }
      for (let k0 = 0; k0 < nu * nw; k0++) {
        if (seen[k0] || nearest[k0]! >= 0) continue
        const patch: number[] = []
        const queue = [k0]
        seen[k0] = 2
        const round = new Map<number, number>()
        while (queue.length) {
          const k = queue.pop()!
          patch.push(k)
          const x = k % nu
          for (const n of [x > 0 ? k - 1 : -1, x < nu - 1 ? k + 1 : -1, k >= nu ? k - nu : -1, k < nu * (nw - 1) ? k + nu : -1]) {
            if (n < 0) continue
            if (nearest[n]! >= 0) {
              round.set(nearest[n]!, (round.get(nearest[n]!) ?? 0) + 1)
              continue
            }
            if (!seen[n]) {
              seen[n] = 2
              queue.push(n)
            }
          }
        }
        if (patch.length < MIN_PIXELS) continue
        const mid = patch[patch.length >> 1]!
        const origin = axes.e1
          .clone()
          .multiplyScalar(r.u0 + ((mid % nu) + 0.5) * PIXEL)
          .addScaledVector(axes.e2, r.w0 + (Math.floor(mid / nu) + 0.5) * PIXEL)
        let under = 0
        for (let s = r.z0; s <= r.z1 && under < LINE_UNDER; s += LINE_STEP) if (inside(origin.clone().addScaledVector(axes.d, s))) under++
        if (under < LINE_UNDER) continue
        let depth = 0
        let count = 0
        for (const k of patch)
          for (const n of [k - 1, k + 1, k - nu, k + nu])
            if (n >= 0 && n < nu * nw && nearest[n]! >= 0) {
              depth += r.near[n]!
              count++
            }
        const at = origin.clone().addScaledVector(axes.d, count ? depth / count : 0)
        holes.push({
          view: `el${elevation}az${heading}`,
          px: patch.length,
          at: [Number(at.x.toFixed(3)), Number(at.y.toFixed(3)), Number(at.z.toFixed(3))],
          near: [...round]
            .sort((p, q) => q[1] - p[1])
            .slice(0, 3)
            .map(([owner]) => label(meshes[owner]!)),
        })
      }
    }
  return holes
}
