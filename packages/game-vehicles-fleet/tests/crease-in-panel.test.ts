import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/** A ray starts this far outside a crease's edge and looks back in at the panel (m). */
const LOOK_FROM = 0.02
/** The panel may lie this little under a crease's edge (m): the edge rises out of the sheet, it does not lie on it. */
const ON_PANEL = 0.0005

const kit = makeFleetKit('pt-BR')

/** The points on a mesh's open border: the edges only one of its triangles uses. */
function borderOf(mesh: THREE.Mesh): THREE.Vector3[] {
  const position = mesh.geometry.attributes.position!
  const key = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(5)).join(',')
  const uses = new Map<string, number>()
  const points = new Map<string, THREE.Vector3>()
  const edge = (a: number, b: number) => {
    const ka = key(a),
      kb = key(b)
    if (ka === kb) return
    const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
    uses.set(k, (uses.get(k) ?? 0) + 1)
    points.set(ka, new THREE.Vector3().fromBufferAttribute(position, a))
    points.set(kb, new THREE.Vector3().fromBufferAttribute(position, b))
  }
  const index = mesh.geometry.index
  const count = index ? index.count : position.count
  const at = (i: number) => (index ? index.getX(i) : i)
  for (let t = 0; t < count; t += 3) {
    edge(at(t), at(t + 1))
    edge(at(t + 1), at(t + 2))
    edge(at(t + 2), at(t))
  }
  const out: THREE.Vector3[] = []
  for (const [k, n] of uses) if (n === 1) for (const end of k.split('|')) out.push(points.get(end)!)
  return out
}

// every character line (crease) of the fleet's cars: the whole border of the fold, its edges and its ends, sits in the panel's sheet, so the fold
// rises out of the body instead of standing on it as a second layer. Mouldings and rub strips, which do stand on the panel, are not creases.
describe('a crease rises out of its panel: no edge of it stands off the body', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const c = kit.build(id, 'intact')
    c.root.updateMatrixWorld(true)
    const folds: THREE.Mesh[] = []
    c.vehicle.traverse((o: THREE.Object3D) => {
      if ((o as THREE.Mesh).isMesh && o.userData.characterLine) folds.push(o as THREE.Mesh)
    })
    const ray = new THREE.Raycaster()
    ray.layers.enableAll()
    const standing: string[] = []
    for (const fold of folds) {
      const toVehicle = new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert().multiply(fold.matrixWorld)
      for (const local of borderOf(fold)) {
        const point = local.clone().applyMatrix4(fold.matrixWorld)
        const side = Math.sign(local.clone().applyMatrix4(toVehicle).z) || 1
        const outward = new THREE.Vector3(0, 0, side).transformDirection(c.vehicle.matrixWorld)
        ray.set(point.clone().addScaledVector(outward, LOOK_FROM), outward.clone().negate())
        ray.far = LOOK_FROM * 2
        const hit = ray.intersectObject(c.vehicle, true).find((h) => !h.object.userData.characterLine && (h.object as THREE.Mesh).visible)
        const under = hit ? hit.distance - LOOK_FROM : Infinity
        if (under > ON_PANEL)
          standing.push(`${(point.clone().applyMatrix4(new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert()).toArray().map((v) => v.toFixed(3))).join(', ')}: ${Number.isFinite(under) ? `${(under * 1000).toFixed(1)} mm` : 'no panel'} off`)
      }
    }
    expect(standing.slice(0, 8).join('\n'), `${id}: ${standing.length} crease border points stand off the panel`).toBe('')
  })
})
