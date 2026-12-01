import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

const isShown = (node: THREE_NS.Object3D, root: THREE_NS.Object3D): boolean => {
  for (let up: THREE_NS.Object3D | null = node; up; up = up.parent) {
    if (!up.visible) return false
    if (up === root) return true
  }
  return true
}

/**
 * The top of what is drawn of a model, in its root's frame (y up): its vertices, not the boxes of its parts, and only the parts shown. A model is built with
 * every fitting of its factory kit, and the attachments fitted to it then hide the ones it does not carry (a front sight tower under an optic's rail), so the
 * top of the built model is not the top of the gun in the hands. Walks every vertex: measure it when the drawn parts change (equip, attachments), not per frame.
 */
export const drawnTopOf = (THREE: Three, root: THREE_NS.Object3D): number => {
  root.updateWorldMatrix(true, true)
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const toLocal = new THREE.Matrix4()
  const point = new THREE.Vector3()
  let top = -Infinity
  root.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || !isShown(mesh, root)) return
    const position = mesh.geometry.getAttribute('position')
    if (!position) return
    toLocal.multiplyMatrices(toRoot, mesh.matrixWorld)
    for (let index = 0; index < position.count; index++) top = Math.max(top, point.fromBufferAttribute(position, index).applyMatrix4(toLocal).y)
  })
  return Number.isFinite(top) ? top : 0
}
