/**
 * A blade thrown end over end (owner, 2026-12-08: the axe, the hatchet, the knives, the cleaver and the machete thrown with G). It leaves the hand turning with it (`thrownSpinOf`),
 * so how far it flew says whether its edge leads when it meets something; it bites in (it lodges) when the stuff is cut by a blade and its point or edge, the small face it leads with,
 * goes in deep enough (`contactDepthMm` of game-destruction, `thrownBladeBites` of game-weapons), else it turns away and bounces as any thing thrown does (the room's impacts of thrown pieces, which ask `meet` first). Lodged, it is held by the part it is in and by nothing else, as an arrow is (`LodgedHold`,
 * `lodgedRelease` of game-destruction): when that stuff goes, it falls.
 */
import { contactDepthMm, lodgedRelease } from '@adatechnology/game-destruction'
import type { ContactShape, DestructionEvent, LodgedHold, Vec3 } from '@adatechnology/game-destruction'
import { meleeGripOf, thrownBladeBites, thrownSpinOf } from '@adatechnology/game-weapons'

/** What the blade met: the part, the point, the surface's normal there. */
export type BladeHit = { readonly object: string; readonly part: string; readonly point: Vec3; readonly normal: Vec3 }

/** The piece a thrown blade is (the renderer's `Piece`): its speeds, whether the renderer moves it, its mass and where it is. */
export type BladePiece = {
  velocity: Vec3
  angularVelocity: Vec3
  held: boolean
  sleeping: boolean
  readonly mass: number
  readonly root: { readonly position: { readonly x: number; readonly y: number; readonly z: number } }
}

export type ThrownBladesHost = {
  piece(objectId: string): BladePiece | undefined
  /** The stuff of a part: the energy a millimetre of it takes (`MaterialDef.penetration`) and how readily a blade cuts it (`damageScale.slash`). */
  material(object: string, part: string): { readonly penetration: number; readonly slash?: number | undefined } | undefined
  /** The blade bit into what it met with `energy` along `direction`: its edge cuts in. */
  strike(hit: BladeHit, blow: { readonly energy: number; readonly direction: Vec3 }): void
  /** The blade sits still at `point` (it lodged): the host puts the object there. */
  pin(objectId: string, point: Vec3): void
}

export type ThrownBlades = {
  /** The thing `weapon` left the hand along `direction` at `speed`: a throwable blade (`MeleeGrip.throwable`) turns end over end, top forward, and is watched until it meets something. */
  launch(objectId: string, weapon: string, direction: Vec3, speed: number): void
  /** A thrown thing met `hit` on its way: true when it is a blade in flight that bit in (it is lodged there now); false and the thing bounces as any thing thrown. */
  meet(objectId: string, hit: BladeHit): boolean
  /** Forgets the blades that stopped flying (fell, were taken, are gone). */
  update(): void
  /** A world event: a blade whose holding stuff went falls. */
  event(event: DestructionEvent): void
  /** Where a blade is lodged, or undefined while it flies, lies loose or was never thrown. */
  lodged(objectId: string): LodgedHold | undefined
  /** A blade picked up leaves the watch. */
  forget(objectId: string): void
}

export const BLADE_WATCH = { margin: 0.15, restSpeed: 1, sink: 0.02 } as const
// `margin`: how far behind the point of the bite the blade's centre stays (m), its edge ahead of the centre; `restSpeed`: slower than this (m/s) it has stopped flying; `sink`: how far the edge goes into the stuff (m)

type Flight = { readonly objectId: string; readonly from: Vec3; readonly contact: ContactShape }

const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2])

export const createThrownBlades = (host: ThrownBladesHost): ThrownBlades => {
  const flying: Flight[] = []
  const holds = new Map<string, LodgedHold>()
  const at = (piece: BladePiece): Vec3 => [piece.root.position.x, piece.root.position.y, piece.root.position.z]

  const meet = (flight: Flight, piece: BladePiece, hit: BladeHit): boolean => {
    const speed = length(piece.velocity)
    const direction: Vec3 = [piece.velocity[0] / speed, piece.velocity[1] / speed, piece.velocity[2] / speed]
    const energy = 0.5 * piece.mass * speed * speed
    const stuff = host.material(hit.object, hit.part)
    const distance = Math.hypot(hit.point[0] - flight.from[0], hit.point[1] - flight.from[1], hit.point[2] - flight.from[2])
    if (!stuff) return false
    const depthMm = contactDepthMm({ energy, penetration: stuff.penetration, shape: flight.contact, cut: stuff.slash ?? 0 })
    if (!thrownBladeBites({ distance, depthMm, slash: stuff.slash })) return false
    host.strike(hit, { energy, direction })
    // the edge sinks a little into the stuff; the blade's centre stays out of it, behind the point along the way it came
    const point: Vec3 = [hit.point[0] + direction[0] * BLADE_WATCH.sink, hit.point[1] + direction[1] * BLADE_WATCH.sink, hit.point[2] + direction[2] * BLADE_WATCH.sink]
    piece.velocity = [0, 0, 0]
    piece.angularVelocity = [0, 0, 0]
    piece.held = true
    holds.set(flight.objectId, { object: hit.object, part: hit.part, point })
    host.pin(flight.objectId, [hit.point[0] - direction[0] * BLADE_WATCH.margin, hit.point[1] - direction[1] * BLADE_WATCH.margin, hit.point[2] - direction[2] * BLADE_WATCH.margin])
    return true
  }

  return {
    launch(objectId, weapon, direction, speed) {
      const piece = host.piece(objectId)
      const grip = meleeGripOf(weapon)
      const contact = grip?.throwable ? grip.contact : undefined
      if (!piece || !contact) return
      // turning top forward: the axis across the throw, level (up × direction)
      const across: Vec3 = [direction[2], 0, -direction[0]]
      const run = length(across)
      // the hand's speed over the arm's lever (`thrownSpinOf`): the throw turns the blade as fast as the arm turned it
      const leverSpin = thrownSpinOf(speed)
      piece.angularVelocity = run > 1e-6 ? [(across[0] / run) * leverSpin, 0, (across[2] / run) * leverSpin] : [leverSpin, 0, 0]
      holds.delete(objectId)
      flying.push({ objectId, from: at(piece), contact })
    },
    meet(objectId, hit) {
      const index = flying.findIndex((flight) => flight.objectId === objectId)
      const piece = host.piece(objectId)
      if (index < 0 || !piece || length(piece.velocity) < BLADE_WATCH.restSpeed) return false
      const [flight] = flying.splice(index, 1)
      return meet(flight!, piece, hit)
    },
    update() {
      for (let index = flying.length - 1; index >= 0; index--) {
        const piece = host.piece(flying[index]!.objectId)
        if (!piece || piece.held || length(piece.velocity) < BLADE_WATCH.restSpeed) flying.splice(index, 1)
      }
    },
    event(event) {
      for (const [objectId, hold] of holds) {
        const velocity = lodgedRelease(hold, event)
        if (!velocity) continue
        holds.delete(objectId)
        const piece = host.piece(objectId)
        if (!piece) continue
        piece.held = false
        piece.sleeping = false
        piece.velocity = velocity
      }
    },
    lodged: (objectId) => holds.get(objectId),
    forget(objectId) {
      holds.delete(objectId)
      const index = flying.findIndex((flight) => flight.objectId === objectId)
      if (index >= 0) flying.splice(index, 1)
    },
  }
}
