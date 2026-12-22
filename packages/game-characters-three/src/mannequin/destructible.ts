import type { DestructibleImpl, DestructibleSpec, Hit, ObjectState, Vec3 } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import type { Mannequin } from './mannequin'

/** The world material of a living body (`BODY_MATERIAL_DEF`): the host's world has to declare it. */
const BODY_MATERIAL = 'flesh'
/** How far behind the point the world met the skin the mannequin's own ray starts again, and how far it looks, metres. */
const BEHIND = 0.05
const REACH = 0.2

/**
 * A standing mannequin as a body of a destruction world (`world.register`): the world's rounds meet the drawn skin (`body.shot`) and leave the entry and exit holes on it.
 * For a mannequin that does not move: the part boxes are read once, where it stands now. A round stops in the body it meets. No solid is handed to the physics engine.
 */
export const createMannequinDestructible = (THREE: Three, body: Mannequin, { id, name }: { readonly id: string; readonly name: string }): DestructibleImpl => {
  body.root.updateMatrixWorld(true)
  const boxes = new Map<string, THREE_NS.Box3>()
  body.nodes.forEach((node, part) => {
    const box = new THREE.Box3()
    for (const child of node.children) if ((child as THREE_NS.Mesh).isMesh) box.expandByObject(child)
    // a node with nothing of its own to draw (the head's meshes hang from its groups) is read with all that hangs from it
    if (box.isEmpty()) box.setFromObject(node)
    if (!box.isEmpty()) boxes.set(part, box)
  })
  const spec: DestructibleSpec = {
    name,
    parts: [...boxes].map(([part, box]) => ({
      id: part,
      material: BODY_MATERIAL,
      shape: { kind: 'box', size: box.getSize(new THREE.Vector3()).toArray() as Vec3 },
      position: box.getCenter(new THREE.Vector3()).toArray() as Vec3,
    })),
  }
  const state: ObjectState = {
    id,
    name,
    position: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    parts: spec.parts.map((part) => ({ id: part.id, material: part.material, status: 'intact', hp: 100, maxHp: 100, mass: 1, temperature: 20, burning: false, fuel: 0, char: 0, melt: 0, dents: [], holes: [], cracks: [], group: 0 })),
    joints: [],
    groups: [spec.parts.map((part) => part.id)],
    destroyed: false,
  }
  return {
    id,
    name,
    describe: () => spec,
    state: () => state,
    colliders: () => [],
    surfaceRay: (ray) => body.shot.ray(ray),
    hit(hit: Hit) {
      if (hit.type !== 'ballistic' || !hit.direction) return []
      const [x, y, z] = hit.direction
      const length = Math.hypot(x, y, z) || 1
      const direction: Vec3 = [x / length, y / length, z / length]
      const origin: Vec3 = [hit.point[0] - direction[0] * BEHIND, hit.point[1] - direction[1] * BEHIND, hit.point[2] - direction[2] * BEHIND]
      const through = body.shot.ray({ origin, direction, maxDistance: REACH })
      // `caliber` is the bullet's diameter in millimetres
      if (through) body.holes.addShot({ hit: through, calibre: hit.caliber! / 1000 })
      return []
    },
    reset: () => body.holes.clear(),
  }
}
