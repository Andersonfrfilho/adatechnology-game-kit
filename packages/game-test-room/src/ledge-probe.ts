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
/**
 * A wall gone over in one move: the floor past it no higher than a step over the near one and no deeper than this under it (m), felt this far past the wall; as thick as this at the most (what is
 * deeper has a top to stand on); how far under its top it is felt (m); how far to the sides, and how slanted to the body its face may be (m over m).
 */
const STEP_UP = 0.25
const DROP_MOST = 0.5
const THICKEST = 0.35
const PAST_WALL = 0.35
const UNDER_TOP = 0.06
const SQUARE_SPAN = 0.15
const SLANT_MOST = 1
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
  log(type: 'ledge_climb' | 'ledge_top' | 'ledge_refused' | 'wall_vault', data: Record<string, unknown>): void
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
      const ledge = findLedge({ world: physics, feet: player.position, facing: [-Math.sin(yaw), -Math.cos(yaw)], ignore: player.ownBodies(), supportOf })
      if (!ledge) return null
      if (lastOwner) owners.set(ledge, lastOwner)
      return { ledge, verdict: climbVerdict(ledge) }
    },
    wallOf(ledge) {
      const { edge, feet, facing } = ledge
      if (!edge) return null
      const physics = ledgeWorldOf({ physics: o.physics(), world, renderer })
      const [fx, fz] = facing
      const height = edge[1] - feet[1]
      const y = edge[1] - UNDER_TOP
      const reach = Math.hypot(edge[0] - feet[0], edge[2] - feet[2]) + THICKEST + 0.4
      const faceAt = (side: number): number | null => physics.rayFirst([feet[0] - fz * side, y, feet[2] + fx * side], [fx, 0, fz], reach, { ignore: player.ownBodies() })?.distance ?? null
      const [middle, right, left] = [faceAt(0), faceAt(SQUARE_SPAN), faceAt(-SQUARE_SPAN)]
      if (middle === null || right === null || left === null) return null
      // square to the face: the way over it, turned from the body's by how much nearer one side of it is
      const slant = (right - left) / (2 * SQUARE_SPAN)
      if (Math.abs(slant) > SLANT_MOST) return null
      const long = Math.hypot(1, slant)
      // the sideways of the rays is (-fz, fx)
      const over: readonly [number, number] = [(fx + fz * slant) / long, (fz - fx * slant) / long]
      const ahead = middle / long
      const face: Vec3 = [feet[0] + over[0] * ahead, edge[1], feet[2] + over[1] * ahead]
      const back = THICKEST + 0.1
      const far = physics.rayFirst([face[0] + over[0] * back, y, face[2] + over[1] * back], [-over[0], 0, -over[1]], back)
      // a deep one has a top to stand on: it is climbed onto
      if (!far || far.distance < 1e-3) return null
      const past = back - far.distance + PAST_WALL
      const under = physics.rayFirst([face[0] + over[0] * past, edge[1], face[2] + over[1] * past], [0, -1, 0], height + DROP_MOST)
      // the floor of the other side: not a pit, and nothing that stands against the wall
      if (!under || under.distance < height - STEP_UP) return null
      return { face, height, depth: Math.max(0.05, back - far.distance), over, floor: edge[1] - under.distance }
    },
    onVault: (ledge) => o.log('wall_vault', { objectId: ownerOf(ledge) }),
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
