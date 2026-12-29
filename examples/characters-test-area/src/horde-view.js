// Where the horde is seen from: the camera that draws the page and the way it looks. Not the way from the player to it: over the shoulder the two nearly coincide.
/** `view`: the camera that draws. The frame of `createMannequinHorde().update`: forward is `(-sin, -cos)` of `viewYaw`. */
export function horizonOf(THREE) {
  const way = new THREE.Vector3()
  return (view) => {
    view.getWorldDirection(way)
    return { camera: { x: view.position.x, z: view.position.z }, viewYaw: Math.atan2(-way.x, -way.z) }
  }
}
