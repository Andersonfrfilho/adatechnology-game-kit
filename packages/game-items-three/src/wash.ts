import type * as THREE_NS from 'three'

/** Name of the group `setItemDirt` and `setItemFoam` hang on the item's root. */
export const WASH_NAME = 'item_wash'

/** How far a stain sits off the face it lies on, in metres: closer, the two z-fight (CLAUDE.md §13). */
const STAIN_LIFT = 0.0015
/** Where the spots fall on the item's footprint, as shares of its half sides: one in the middle and a ring far enough out that no two stains overlap. */
const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.5, 0],
  [0.155, 0.476],
  [-0.405, 0.294],
  [-0.405, -0.294],
  [0.155, -0.476],
]
/** Radius of a stain as a share of the smaller half side: under half the gap between two spots, so the stains never overlap. */
const STAIN_RADIUS = 0.12
/** Radius of a foam bubble as a share of the smaller half side. */
const BUBBLE_RADIUS = 0.1
/** Extra bubbles around each spot, as offsets in bubble radii on the face, so the foam reads as a heap and not as a row of balls. */
const BUBBLE_CLUSTER: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 1],
  [1.1, 0.3, 0.7],
  [-0.6, 0.9, 0.6],
]
const STAIN_COLORS = [0x7a4a22, 0xa65e1e, 0x5e3a1c, 0xb8742a, 0x8a5a2a, 0x9c4f1a] as const
const FOAM_COLOR = 0xf4f6f8

interface Layer {
  readonly mesh: THREE_NS.InstancedMesh
  readonly bases: readonly THREE_NS.Matrix4[]
  value: number
}

interface WashOverlay {
  readonly dirt: Layer | undefined
  readonly foam: Layer | undefined
  readonly scratch: { readonly matrix: THREE_NS.Matrix4; readonly scale: THREE_NS.Matrix4 }
}

// the overlay dies with the root it was hung on: no list to forget
const overlays = new WeakMap<THREE_NS.Object3D, WashOverlay>()

interface Spot {
  /** On the face plus the lift, in the root's frame. */
  readonly point: THREE_NS.Vector3
  readonly normal: THREE_NS.Vector3
}

const isOwnMesh = (mesh: THREE_NS.Mesh): boolean => !mesh.userData.destructionDebris && mesh.parent?.name !== WASH_NAME

/** Box of the drawn meshes in the root's own space, overlays and debris left out. */
function localBox(T: typeof THREE_NS, root: THREE_NS.Object3D): THREE_NS.Box3 {
  root.updateMatrixWorld(true)
  const toRoot = new T.Matrix4().copy(root.matrixWorld).invert()
  const box = new T.Box3()
  const part = new T.Box3()
  const m = new T.Matrix4()
  root.traverse((o) => {
    const mesh = o as THREE_NS.Mesh
    if (!mesh.isMesh || !isOwnMesh(mesh)) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const bounds = mesh.geometry.boundingBox
    if (!bounds) return
    part.copy(bounds).applyMatrix4(m.multiplyMatrices(toRoot, mesh.matrixWorld))
    box.union(part)
  })
  return box
}

/** The face each spot falls on, cast straight down onto the item: the floor of a cup, the top of a plate, the blade of a knife. A spot that misses is left out. */
function spotsOn(T: typeof THREE_NS, root: THREE_NS.Object3D, box: THREE_NS.Box3): Spot[] {
  const meshes: THREE_NS.Mesh[] = []
  root.traverse((o) => {
    const mesh = o as THREE_NS.Mesh
    if (mesh.isMesh && isOwnMesh(mesh)) meshes.push(mesh)
  })
  const toRoot = new T.Matrix4().copy(root.matrixWorld).invert()
  const down = new T.Vector3(0, -1, 0).transformDirection(root.matrixWorld)
  const ray = new T.Raycaster()
  const centre = box.getCenter(new T.Vector3())
  const half = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  const above = box.max.y + half.y + 0.01
  const spots: Spot[] = []
  for (const [x, z] of SPOTS) {
    const origin = new T.Vector3(centre.x + x * half.x, above, centre.z + z * half.z).applyMatrix4(root.matrixWorld)
    ray.set(origin, down)
    const hit = ray.intersectObjects(meshes, false)[0]
    if (!hit?.face) continue
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    if (normal.dot(down) > 0) normal.negate()
    const point = hit.point.clone().addScaledVector(normal, STAIN_LIFT).applyMatrix4(toRoot)
    spots.push({ point, normal: normal.transformDirection(toRoot) })
  }
  return spots
}

function layerOf(T: typeof THREE_NS, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, bases: THREE_NS.Matrix4[], name: string): Layer {
  const mesh = new T.InstancedMesh(geometry, material, bases.length)
  mesh.name = name
  bases.forEach((base, i) => mesh.setMatrixAt(i, base))
  // the bounds of the fullest look, kept as the layer shrinks
  mesh.computeBoundingSphere()
  mesh.visible = false
  // a look on the item, never a part of it: the destruction and a shot skip it
  mesh.userData.destructionDebris = true
  mesh.raycast = () => {}
  return { mesh, bases, value: 0 }
}

/** An irregular flat blot facing +y: a disc whose rim goes in and out. */
function blotGeometry(T: typeof THREE_NS): THREE_NS.BufferGeometry {
  const geometry = new T.CircleGeometry(1, 9)
  const position = geometry.getAttribute('position')
  for (let i = 1; i < position.count; i++) {
    const wobble = 0.75 + 0.25 * Math.abs(Math.sin(i * 2.3))
    position.setXY(i, position.getX(i) * wobble, position.getY(i) * wobble)
  }
  return geometry.rotateX(-Math.PI / 2)
}

function createOverlay(T: typeof THREE_NS, root: THREE_NS.Object3D): WashOverlay {
  const scratch = { matrix: new T.Matrix4(), scale: new T.Matrix4() }
  const box = localBox(T, root)
  const spots = box.isEmpty() ? [] : spotsOn(T, root, box)
  if (spots.length === 0) return { dirt: undefined, foam: undefined, scratch }
  const size = box.getSize(new T.Vector3())
  const small = Math.min(size.x, size.z) / 2
  const up = new T.Vector3(0, 1, 0)
  const turn = (normal: THREE_NS.Vector3, spin: number): THREE_NS.Quaternion =>
    new T.Quaternion().setFromUnitVectors(up, normal).multiply(new T.Quaternion().setFromAxisAngle(up, spin))
  const stains = spots.map((spot, i) => {
    const r = small * STAIN_RADIUS
    return new T.Matrix4().compose(spot.point, turn(spot.normal, i * 1.7), new T.Vector3(r, 1, r * (0.65 + 0.35 * ((i * 0.37) % 1))))
  })
  const bubbleRadius = small * BUBBLE_RADIUS
  const bubbles = spots.flatMap((spot, i) => {
    const q = turn(spot.normal, i * 1.1)
    return BUBBLE_CLUSTER.map(([along, across, share]) => {
      const r = bubbleRadius * share
      // half sunk into the face: a heap of foam, not balls resting on it
      const at = new T.Vector3(along * bubbleRadius, r * 0.4 - STAIN_LIFT, across * bubbleRadius).applyQuaternion(q).add(spot.point)
      return new T.Matrix4().compose(at, q, new T.Vector3(r, r, r))
    })
  })
  const group = new T.Group()
  group.name = WASH_NAME
  // the destruction reads the item's parts without the look of its washing
  group.userData.destructionIgnore = true
  const dirt = layerOf(T, blotGeometry(T), new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), stains, 'item_dirt')
  stains.forEach((_, i) => dirt.mesh.setColorAt(i, new T.Color(STAIN_COLORS[i % STAIN_COLORS.length])))
  const foam = layerOf(T, new T.SphereGeometry(1, 8, 6), new T.MeshStandardMaterial({ color: FOAM_COLOR, roughness: 0.55, metalness: 0 }), bubbles, 'item_foam')
  group.add(dirt.mesh, foam.mesh)
  root.add(group)
  return { dirt, foam, scratch }
}

function overlayOf(T: typeof THREE_NS, root: THREE_NS.Object3D): WashOverlay {
  const found = overlays.get(root)
  if (found) return found
  const created = createOverlay(T, root)
  overlays.set(root, created)
  return created
}

/** Shows the layer at `value` (0 hidden, 1 full): every mark grows from a little under half its size; the same value again does nothing. */
function showLayer(layer: Layer | undefined, value: number, scratch: WashOverlay['scratch']): void {
  if (!layer) return
  const share = Math.max(0, Math.min(1, value))
  if (share === layer.value) return
  layer.value = share
  layer.mesh.visible = share > 0
  if (share === 0) return
  const grow = 0.45 + 0.55 * share
  scratch.scale.makeScale(grow, grow, grow)
  layer.bases.forEach((base, i) => {
    // scaled after its own rotation and size: it grows about its own centre
    scratch.matrix.copy(base).multiply(scratch.scale)
    layer.mesh.setMatrixAt(i, scratch.matrix)
  })
  layer.mesh.instanceMatrix.needsUpdate = true
}

/**
 * Draws the food left on an item (`ModuleItemWash.dirt` of the test room): brown and orange blots on the face its top shows (the floor of a cup, the top of a
 * plate), `dirt` 0 clean (hidden) to 1 caked. Made once on the first call from the item's drawn box, then only resized; it hangs on `root`, so releasing the item
 * (`discardObject3D`) frees it.
 */
export function setItemDirt(T: typeof THREE_NS, root: THREE_NS.Object3D, dirt: number): void {
  const overlay = overlayOf(T, root)
  showLayer(overlay.dirt, dirt, overlay.scratch)
}

/** Draws the foam scrubbed onto an item (`ModuleItemWash.foam`): heaps of white bubbles where the food was, `amount` 0 none (hidden) to 1 covered. Like `setItemDirt`. */
export function setItemFoam(T: typeof THREE_NS, root: THREE_NS.Object3D, amount: number): void {
  const overlay = overlayOf(T, root)
  showLayer(overlay.foam, amount, overlay.scratch)
}
