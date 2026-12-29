// Where the dead come in: doorways in the hall's walls with a dark passage behind each. A body only appears in a passage the camera cannot see into.

export const HALF = 8
export const WALL_HEIGHT = 3.6
export const DOOR_HEIGHT = 2.4
export const DOOR_WIDTH = 2
export const PASSAGE_DEPTH = 2.6

// each side: the wall's middle, the way it faces (into the hall) and the doorways along it
export const SIDES = [
  { x: 0, z: -HALF, yaw: 0, doors: [-4, 4] },
  { x: -HALF, z: 0, yaw: Math.PI / 2, doors: [-2.5] },
  { x: 0, z: HALF, yaw: Math.PI, doors: [0] },
  { x: HALF, z: 0, yaw: -Math.PI / 2, doors: [2.5] },
]

/** @typedef {(typeof SIDES)[number]} Side */
/** @typedef {{ side: Side, along: number }} Doorway */

/** A point of a side's own frame (`along` the wall, `depth` into the hall, negative behind it) in the world. */
export function worldOf(/** @type {Side} */ side, /** @type {number} */ along, /** @type {number} */ depth) {
  return { x: side.x + along * Math.cos(side.yaw) + depth * Math.sin(side.yaw), z: side.z - along * Math.sin(side.yaw) + depth * Math.cos(side.yaw) }
}

/** The stretches of a wall between its doorways, as [from, to] along it. */
export function stretchesOf(/** @type {Side} */ side) {
  const edges = [-HALF, ...side.doors.flatMap((door) => [door - DOOR_WIDTH / 2, door + DOOR_WIDTH / 2]), HALF]
  return Array.from({ length: edges.length / 2 }, (_, i) => [edges[i * 2], edges[i * 2 + 1]])
}

/** Marks the walls and the passages' own walls solid in the crowd's grid. */
export function blockWalls(/** @type {import('@adatechnology/game-crowd').NavGrid} */ grid) {
  const fill = (/** @type {Side} */ side, /** @type {number} */ fromAlong, /** @type {number} */ toAlong, /** @type {number} */ fromDepth, /** @type {number} */ toDepth) => {
    const a = worldOf(side, fromAlong, fromDepth)
    const b = worldOf(side, toAlong, toDepth)
    grid.fillRect(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), 1, WALL_HEIGHT)
  }
  for (const side of SIDES) {
    for (const [from, to] of stretchesOf(side)) fill(side, from, to, -0.25, 0.25)
  }
}

export const DOORWAYS = SIDES.flatMap((side) => side.doors.map((along) => ({ side, along })))

/**
 * @param {{ frustum: import('three').Frustum, point: import('three').Vector3 }} sight
 * @param {import('three').Camera} camera
 * @param {Doorway} doorway
 * @param {number} along
 * @param {number} height
 */
function isPointSeen({ frustum, point }, camera, doorway, along, height) {
  const { side } = doorway
  const place = worldOf(side, along, -PASSAGE_DEPTH + 0.8)
  point.set(place.x, height, place.z)
  if (!frustum.containsPoint(point)) return false
  const depthOf = (/** @type {number} */ x, /** @type {number} */ z) => (x - side.x) * Math.sin(side.yaw) + (z - side.z) * Math.cos(side.yaw)
  const eye = depthOf(camera.position.x, camera.position.z)
  // from behind the wall it is not drawn, so it hides nothing
  if (eye <= 0) return true
  const share = eye / (eye - depthOf(point.x, point.z))
  const crossing = point.clone().sub(camera.position).multiplyScalar(share).add(camera.position)
  const crossingAlong = (crossing.x - side.x) * Math.cos(side.yaw) - (crossing.z - side.z) * Math.sin(side.yaw)
  if (crossing.y > WALL_HEIGHT || Math.abs(crossingAlong) > HALF) return true
  return crossing.y < DOOR_HEIGHT && side.doors.some((door) => Math.abs(crossingAlong - door) < DOOR_WIDTH / 2)
}

/** The doorways whose spawn spot no line from the camera reaches. */
export function hiddenDoorways(/** @type {typeof import('three')} */ THREE, /** @type {import('three').Camera} */ camera) {
  camera.updateMatrixWorld()
  const sight = { frustum: new THREE.Frustum(), point: new THREE.Vector3() }
  sight.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  return DOORWAYS.filter((doorway) => ![-0.4, 0, 0.4].some((offset) => [0.1, 1, 1.9].some((height) => isPointSeen(sight, camera, doorway, doorway.along + offset, height))))
}

export function spawnPointOf(/** @type {Doorway} */ doorway) {
  return worldOf(doorway.side, doorway.along, -PASSAGE_DEPTH + 0.8)
}
