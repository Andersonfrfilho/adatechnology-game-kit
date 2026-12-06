/**
 * The room's side of climbing an edge: the edge in front of the player measured in the room's physics world (`findLedge` of game-player, the world the walker
 * walks in), what it belongs to read from the room's pieces (mass, held or free, the material under the hands, `climbable: false` on the piece's root) and what
 * an edge the body cannot bear does: a free piece gets the body's weight and tips, a fragile one takes it as a blow and breaks by its material.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'
import { MATERIALS } from '@adatechnology/game-destruction'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'
import { climbVerdict, findLedge, hangImpulseOf } from '@adatechnology/game-player'
import type { Ledge, LedgeSupport, LedgeWorld } from '@adatechnology/game-player'

import type { LedgeClimbing } from './ladder-climbing'
import { ledgeWorldOf } from './ledge-world'
import type { Player } from './player'

/** The energy (J) of the body dropping its weight on what gave way under its hands: 75 kg falling 0.3 m. */
const DROP_ENERGY = 75 * 9.81 * 0.3
const FAILURE_OF = new Map(MATERIALS.map((material) => [material.id, (material as { failureMPa?: number }).failureMPa ?? null]))

export type LedgeProbeOptions = {
  readonly THREE: typeof THREE_NS
  readonly player: Player
  /** The physics world the walker walks in, null in a room without one: the drawn pieces are felt either way (`ledgeWorldOf`). */
  physics(): LedgeWorld | null
  readonly world: Pick<DestructionWorld, 'raycast' | 'state' | 'hit' | 'has'>
  readonly renderer: Pick<DestructionRenderer, 'piece' | 'impulse' | 'solidsNear'>
  /** The root drawn of a piece of the room, undefined for what is not one (the ground, a house). */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  /** The log: a climb, a refusal and its reason, the piece that tipped or broke. */
  log(type: 'ledge_climb' | 'ledge_top' | 'ledge_refused', data: Record<string, unknown>): void
}

export function createLedgeProbe(o: LedgeProbeOptions): LedgeClimbing {
  const { THREE, player, world, renderer } = o
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  /** What each edge found belongs to (the piece the ray into its face met). */
  const owners = new WeakMap<Ledge, string>()
  let lastOwner: string | null = null
  const supportOf = (point: Vec3, direction: Vec3): LedgeSupport | null => {
    lastOwner = null
    const hit = world.raycast([point[0] - direction[0] * 0.1, point[1], point[2] - direction[2] * 0.1], direction, 0.3)
    const root = hit ? o.rootOf(hit.object) : undefined
    if (!hit || !root) return null
    lastOwner = hit.object
    const piece = renderer.piece(hit.object)
    const material = world.state(hit.object)?.parts.find((part) => part.id === hit.part)?.material
    box.setFromObject(root).getSize(size)
    return {
      fixed: !piece,
      massKg: piece?.mass ?? Infinity,
      depth: Math.abs(size.x * direction[0]) + Math.abs(size.z * direction[2]),
      failureMPa: material ? (FAILURE_OF.get(material) ?? null) : null,
      closed: root.userData.climbable === false,
    }
  }
  const ownerOf = (ledge: Ledge): string | null => owners.get(ledge) ?? null
  return {
    find() {
      const physics = ledgeWorldOf({ physics: o.physics(), world, renderer })
      const yaw = player.yaw
      const ledge = findLedge({ world: physics, feet: player.position, facing: [-Math.sin(yaw), -Math.cos(yaw)], ...(player.shadowBody() !== undefined ? { ignore: [player.shadowBody()!] } : {}), supportOf })
      if (!ledge) return null
      if (lastOwner) owners.set(ledge, lastOwner)
      return { ledge, verdict: climbVerdict(ledge) }
    },
    refused(ledge, verdict) {
      const objectId = ownerOf(ledge)
      o.log('ledge_refused', { reason: verdict.ok ? null : verdict.reason, rise: Math.round(verdict.rise * 100) / 100, objectId })
      if (verdict.ok || verdict.reason !== 'too_light' || !objectId || !ledge.edge || !world.has(objectId)) return
      // what cannot bear the body gives way: a free piece tips toward it, a fragile one takes the weight as a blow
      if (renderer.piece(objectId)) renderer.impulse(objectId, hangImpulseOf(ledge), ledge.edge)
      if (!ledge.support?.failureMPa) world.hit(objectId, { type: 'blunt', point: ledge.edge, direction: [0, -1, 0], energy: DROP_ENERGY, radius: 0.1, source: 'player' })
    },
    onClimb: (ledge) => o.log('ledge_climb', { rise: ledge.edge ? Math.round((ledge.edge[1] - ledge.feet[1]) * 100) / 100 : null, objectId: ownerOf(ledge) }),
    onTop: (ledge) => o.log('ledge_top', { objectId: ownerOf(ledge) }),
  }
}
