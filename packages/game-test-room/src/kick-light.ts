/**
 * Light pieces at the player's feet (a can, a bottle, books, boards) are kicked along. The foot meets one as two bodies colliding, the player's mass against its own along the
 * line from the player to it: an impulse (1 + e) m M / (m + M) times the speed they close in at (`KICK_RESTITUTION`), so a can leaves at about 1.5 times the walk and rolls on,
 * a 5 kg box at about 1.4 times; what is already moving away faster is left alone. It does not stop the walk.
 */
import type * as THREE_NS from 'three'
import type { DestructionRenderer, Piece } from '@adatechnology/game-destruction-three'

import { PLAYER_RADIUS } from './locomotion'
import { KICK_HEIGHT, KICK_MASS, KICK_RESTITUTION } from './walk-limits'

export type KickLightOptions = {
  readonly THREE: typeof THREE_NS
  readonly renderer: Pick<DestructionRenderer, 'solidsNear' | 'impulse'>
  /** The feet now: x, z on the floor and their height. */
  feet(): { readonly x: number; readonly z: number; readonly feet: number }
  /** The player's mass (kg). */
  mass(): number
  onKick(piece: Piece, impulse: number): void
}

/** Once a frame with the frame's `dt`: what the feet walked into since the last frame is kicked. */
export function createKickLight(o: KickLightOptions): (dt: number) => void {
  const from = { x: 0, z: 0 }
  const centreOf = new o.THREE.Vector3()
  return (dt) => {
    const { x, z, feet } = o.feet()
    // walked by the keys or by a scripted walk: the distance since the last frame
    const vx = dt > 0 ? (x - from.x) / dt : 0
    const vz = dt > 0 ? (z - from.z) / dt : 0
    const speed = Math.hypot(vx, vz)
    from.x = x
    from.z = z
    if (speed < 0.2 || speed > 20) return
    const kicked = new Set<object>()
    const playerMass = o.mass()
    for (const s of o.renderer.solidsNear(x, z, PLAYER_RADIUS)) {
      const pc = s.piece
      const body = pc ?? s.loose
      if (!body || body.mass >= KICK_MASS || kicked.has(body) || s.min[1] > feet + KICK_HEIGHT) continue
      kicked.add(body)
      const cx = (s.min[0] + s.max[0]) / 2 - x
      const cz = (s.min[2] + s.max[2]) / 2 - z
      const d = Math.hypot(cx, cz) || 1
      if (!pc) {
        const v = speed * 1.2
        s.loose?.push((cx / d) * v, (cz / d) * v)
        continue
      }
      // from the player to its centre of mass (the box found may be one of its meshes: a can's lid), and through it: the foot is as wide as the thing and meets it square
      const centre = centreOf.set(pc.localCenter[0], pc.localCenter[1], pc.localCenter[2]).applyQuaternion(pc.root.quaternion).add(pc.root.position)
      const md = Math.hypot(centre.x - x, centre.z - z) || 1
      const nx = (centre.x - x) / md
      const nz = (centre.z - z) / md
      const closing = vx * nx + vz * nz - (pc.velocity[0] * nx + pc.velocity[2] * nz)
      if (closing <= 0) continue
      const impulse = ((1 + KICK_RESTITUTION) * pc.mass * playerMass * closing) / (pc.mass + playerMass)
      o.renderer.impulse(pc.objectId, [nx * impulse, 0, nz * impulse])
      o.onKick(pc, impulse)
    }
  }
}
