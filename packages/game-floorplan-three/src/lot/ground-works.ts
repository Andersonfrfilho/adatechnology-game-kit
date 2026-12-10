// The pits and ladders of the pieces laid on a house's lot (a swimming pool), in the world: what the host's terrain digs and what the player climbs. The pieces'
// own answer (`furnitureGroundWorks`, CLAUDE.md §17) turned with each piece and with the house.
import type * as THREE_NS from 'three'
import type { GroundExcavation, HostSolid, ItemLadder, Vec3 } from '@adatechnology/game-contracts'

import { furnitureGroundWorks } from '../furniture/ground-works.js'

/** A piece of the plan as the lot lays it: its type, the middle of its footprint in the plan, its turn and its size. */
export interface LotPiece {
  readonly type: string
  readonly x: number
  readonly z: number
  readonly ry?: number
  readonly w?: number
  readonly d?: number
  readonly outdoor?: boolean
  readonly floor: number
}

export interface LotGroundWorksParams {
  readonly THREE: { readonly Vector3: typeof THREE_NS.Vector3; readonly Quaternion: typeof THREE_NS.Quaternion }
  /** The group the lot's pieces are drawn in (its frame is the plan's): nothing while it is hidden, as nothing of it is drawn. */
  readonly lot: THREE_NS.Object3D | undefined
  readonly pieces: readonly LotPiece[]
}

const shown = (object: THREE_NS.Object3D): boolean => {
  for (let o: THREE_NS.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
  return true
}

/** The pits, ladders and solids of the lot's pieces in world space; none while the lot is hidden. */
export function lotGroundWorks({ THREE, lot, pieces }: LotGroundWorksParams): { pits: GroundExcavation[]; ladders: ItemLadder[]; solids: HostSolid[] } {
  const pits: GroundExcavation[] = []
  const ladders: ItemLadder[] = []
  const solids: HostSolid[] = []
  if (!lot || !shown(lot)) return { pits, ladders, solids }
  lot.updateWorldMatrix(true, false)
  const v = new THREE.Vector3()
  const lotTurn = lot.getWorldQuaternion(new THREE.Quaternion())
  const up = new THREE.Vector3(0, 1, 0)
  for (const piece of pieces) {
    if (!(piece.outdoor || piece.floor < 0) || piece.w === undefined || piece.d === undefined) continue
    const works = furnitureGroundWorks(piece.type, { w: piece.w, d: piece.d })
    if (works.pits.length === 0 && works.ladders.length === 0 && works.solids.length === 0) continue
    const c = Math.cos(piece.ry ?? 0)
    const s = Math.sin(piece.ry ?? 0)
    const toWorld = (p: readonly number[]): Vec3 => {
      v.set(piece.x + p[0]! * c + p[2]! * s, p[1]!, piece.z - p[0]! * s + p[2]! * c).applyMatrix4(lot.matrixWorld)
      return [v.x, v.y, v.z]
    }
    for (const pit of works.pits) {
      const corners = [toWorld([pit.rect[0], 0, pit.rect[1]]), toWorld([pit.rect[2], 0, pit.rect[3]]), toWorld([pit.rect[0], 0, pit.rect[3]]), toWorld([pit.rect[2], 0, pit.rect[1]])]
      const xs = corners.map((p) => p[0])
      const zs = corners.map((p) => p[2])
      pits.push({ ...pit, rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] })
    }
    // the piece's shell, held by its boxes: the lot draws it in its merged meshes, which hold nothing (the body would stand on the dug ground under its floor)
    const turn = lotTurn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, piece.ry ?? 0))
    for (const solid of works.solids) solids.push({ ...solid, center: toWorld(solid.center), rotation: [turn.x, turn.y, turn.z, turn.w], key: `${piece.type}@${piece.x},${piece.z}:${solid.key ?? ''}` })
    for (const ladder of works.ladders) ladders.push({ ...ladder, id: `${piece.type}@${piece.x},${piece.z}:${ladder.id}`, foot: toWorld(ladder.foot), rungs: ladder.rungs.map(toWorld), grip: toWorld(ladder.grip), exit: toWorld(ladder.exit) })
  }
  return { pits, ladders, solids }
}
