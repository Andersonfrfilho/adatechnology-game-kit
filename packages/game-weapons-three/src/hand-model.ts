/**
 * A hand weapon lies along x (`holdOfProp`: the handle's long axis is x, the head at +x), and the fist closes round that axis. The gallery draws an explosive standing on its base,
 * y up: held as drawn, a bottle or a canister had the fist closed round a line across it. Its parts are turned so the long axis is x, the top (a neck, a fuze) at +x; a model
 * already longest along x or z is as drawn.
 */
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

export const handModelOf = (THREE: Three, model: THREE_NS.Group): THREE_NS.Group => {
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
  if (size.y <= Math.max(size.x, size.z)) return model
  const turn = new THREE.Matrix4().makeRotationZ(-Math.PI / 2)
  for (const part of [...model.children]) part.applyMatrix4(turn)
  model.updateMatrixWorld(true)
  return model
}
