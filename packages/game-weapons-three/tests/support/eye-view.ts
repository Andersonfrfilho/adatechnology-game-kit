/**
 * What an eye sees of the things under `roots`, drawn on a small raster as the graphics card does (perspective, the near plane's cut, the nearest surface): what covers the view and where
 * the near plane has cut something open, so that its inside shows.
 */
import * as THREE from 'three'

/** `nothing`, the outside of a surface under the root of that index, or the inside of one. */
export type EyeView = {
  readonly width: number
  readonly height: number
  /** Per pixel, from the top left: -1 nothing, else the index in `roots` of the nearest surface. */
  readonly root: Int8Array
  /** 1 where the nearest surface is seen from its back: the inside of something cut open. */
  readonly inside: Uint8Array
  readonly depth: Float32Array
}

/** The share of a triangle a pixel's middle may be off its edge and still be on it: the rounding of the sums. */
const ON_EDGE = 1e-9

export const eyeViewOf = ({ camera, roots, hidden = () => false, height = 160 }: { readonly camera: THREE.PerspectiveCamera; readonly roots: readonly THREE.Object3D[]; readonly hidden?: (node: THREE.Object3D) => boolean; readonly height?: number }): EyeView => {
  const width = Math.round(height * camera.aspect)
  const root = new Int8Array(width * height).fill(-1), inside = new Uint8Array(width * height), depth = new Float32Array(width * height).fill(Infinity)
  const tan = Math.tan((camera.fov * Math.PI) / 360), scale = height / 2 / tan
  const toEye = new THREE.Matrix4(), corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  camera.updateMatrixWorld(true)
  const inverse = camera.matrixWorld.clone().invert()
  const { near } = camera
  const fill = (a: readonly number[], b: readonly number[], c: readonly number[], index: number, twoSided: boolean): void => {
    // x right, y down in pixels, the third 1/depth (linear on the screen)
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!)
    if (Math.abs(area) < 1e-9) return
    const back = area > 0 && !twoSided ? 1 : 0
    const x0 = Math.max(0, Math.ceil(Math.min(a[0]!, b[0]!, c[0]!) - 0.5)), x1 = Math.min(width - 1, Math.floor(Math.max(a[0]!, b[0]!, c[0]!) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(a[1]!, b[1]!, c[1]!) - 0.5)), y1 = Math.min(height - 1, Math.floor(Math.max(a[1]!, b[1]!, c[1]!) - 0.5))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5
      const u = ((c[0]! - b[0]!) * (py - b[1]!) - (c[1]! - b[1]!) * (px - b[0]!)) / area
      const v = ((a[0]! - c[0]!) * (py - c[1]!) - (a[1]! - c[1]!) * (px - c[0]!)) / area
      const w = 1 - u - v
      // a pixel's middle right on the edge two faces share is in both: rounding would leave it out of each, a hole no graphics card draws
      if (u < -ON_EDGE || v < -ON_EDGE || w < -ON_EDGE) continue
      const z = 1 / (u * a[2]! + v * b[2]! + w * c[2]!), at = y * width + x
      if (z >= depth[at]!) continue
      depth[at] = z
      root[at] = index
      inside[at] = back
    }
  }
  const project = (p: THREE.Vector3): number[] => [width / 2 + (p.x / -p.z) * scale, height / 2 - (p.y / -p.z) * scale, 1 / -p.z]
  const draw = (node: THREE.Object3D, index: number): void => {
    if (!node.visible || hidden(node)) return
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) {
      const position = mesh.geometry.getAttribute('position'), order = mesh.geometry.getIndex()
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const twoSided = materials.some((material) => material.side !== THREE.FrontSide), mirrored = mesh.matrixWorld.determinant() < 0
      toEye.multiplyMatrices(inverse, mesh.matrixWorld)
      const count = order?.count ?? position.count
      if (materials.some((material) => material.visible)) for (let i = 0; i + 2 < count; i += 3) {
        for (let k = 0; k < 3; k++) corner[k]!.fromBufferAttribute(position, order ? order.getX(i + k) : i + k).applyMatrix4(toEye)
        // the near plane's cut
        const kept: THREE.Vector3[] = []
        for (let k = 0; k < 3; k++) {
          const from = corner[k]!, to = corner[(k + 1) % 3]!
          if (-from.z >= near) kept.push(from)
          if ((-from.z >= near) !== (-to.z >= near)) kept.push(from.clone().lerp(to, (from.z + near) / (from.z - to.z)))
        }
        if (kept.length < 3) continue
        const points = kept.map(project)
        for (let k = 1; k + 1 < points.length; k++) fill(points[0]!, points[mirrored ? k + 1 : k]!, points[mirrored ? k : k + 1]!, index, twoSided)
      }
    }
    for (const child of node.children) draw(child, index)
  }
  roots.forEach((each, index) => {
    each.updateWorldMatrix(true, true)
    draw(each, index)
  })
  return { width, height, root, inside, depth }
}
