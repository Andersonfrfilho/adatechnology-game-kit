import { bulletWoundOf } from '@adatechnology/game-characters'
import type { BoneStrike, BulletWound } from '@adatechnology/game-characters'
import type { DestructibleImpl, DestructibleSpec, Hit, ObjectState, Vec3 } from '@adatechnology/game-contracts'

import type { THREE_NS, Three } from '../three'
import type { Mannequin } from './mannequin'
import type { OrganPass } from './organ-shots'
import type { MannequinShotHit } from './shot-ray'

/** The world material of a living body (`BODY_MATERIAL_DEF`): the host's world has to declare it. */
const BODY_MATERIAL = 'flesh'
/** How far behind the point the world met the skin the mannequin's own ray starts again, and how far it looks, metres. */
const BEHIND = 0.05
const REACH = 0.2
/** The box a body that moves is met in, about its root: standing, falling or lying any way, metres. */
const MOVES_IN: Vec3 = [4.4, 2.6, 4.4]
const MOVES_PART = 'body'

/** A round that struck the body: where, the way it went (unit) and what it did (`bulletWoundOf`). */
export type MannequinStruck = { readonly hit: MannequinShotHit; readonly direction: Vec3; readonly wound: BulletWound; /** The limb's bone it met, and what that did to it. */ readonly bone: BoneStrike | null; /** The organs on its way, in order. */ readonly organs: readonly OrganPass[] }

/**
 * A standing mannequin as a body of a destruction world (`world.register`): the world's rounds meet the drawn skin (`body.shot`) and leave the entry and exit holes on it.
 * The part boxes are read once, where it stands now: a body that moves says so (`moves`) and is met anywhere about its root. The holes are as large as the round's energy, mass and kind make
 * them (`bulletWoundOf`), and `onStruck` hears of each. A round stops in the body it meets. No solid is handed to the physics engine.
 */
export const createMannequinDestructible = (THREE: Three, body: Mannequin, { id, name, moves = false, onStruck }: { readonly id: string; readonly name: string; readonly moves?: boolean; readonly onStruck?: (struck: MannequinStruck) => void }): DestructibleImpl => {
  body.root.updateMatrixWorld(true)
  const boxes = new Map<string, THREE_NS.Box3>()
  body.nodes.forEach((node, part) => {
    const box = new THREE.Box3()
    for (const child of node.children) if ((child as THREE_NS.Mesh).isMesh) box.expandByObject(child)
    // a node with nothing of its own to draw (the head's meshes hang from its groups) is read with all that hangs from it
    if (box.isEmpty()) box.setFromObject(node)
    if (!box.isEmpty()) boxes.set(part, box)
  })
  if (moves) boxes.set(MOVES_PART, new THREE.Box3().setFromCenterAndSize(body.root.position.clone().setY(body.root.position.y + MOVES_IN[1] / 2), new THREE.Vector3(...MOVES_IN)))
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
      if (!through) return []
      const calibre = hit.caliber! / 1000
      const out = through.exit?.point
      const path = out ? Math.hypot(out[0] - through.point[0], out[1] - through.point[1], out[2] - through.point[2]) : null
      const round = { calibre, energy: hit.energy ?? 0, ...(hit.mass === undefined ? {} : { grams: hit.mass }), ...(hit.ammo === undefined ? {} : { ammo: hit.ammo }) }
      const struck = bulletWoundOf(round, path)
      const bone = body.fractures.strike(through, round)
      // the ends of a shattered bone tear the way out open
      const torn = bone?.grade === 'open' && struck.exit !== null ? body.fractures.open(through, bone) : 0
      const wound = torn > 0 ? { ...struck, exit: Math.max(struck.exit!, torn) } : struck
      body.holes.addShot({ hit: through, calibre, wound })
      onStruck?.({ hit: through, direction, wound, bone, organs: body.organs.pass(through, struck.exit === null ? struck.depth : undefined) })
      return []
    },
    reset() {
      body.holes.clear()
      body.fractures.clear()
    },
  }
}
