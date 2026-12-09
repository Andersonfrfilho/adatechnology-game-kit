import type * as THREE_NS from 'three'
import type { HostGesture } from '@adatechnology/game-contracts'
import { lodgedRelease } from '@adatechnology/game-destruction'
import type { DestructionEvent, LodgedHold } from '@adatechnology/game-destruction'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { ArrowFlight, ArrowQuiver, arrowImpact, arrowResistance, arrowShaftOfCaliber } from '@adatechnology/game-weapons'
import type { ArrowImpact, ArrowStrike, ArrowTargetMaterial, ArrowWorld, Shot } from '@adatechnology/game-weapons'

import { createArrowRecovery } from './arrow-recovery'
import type { ArrowLeft, NockPoint } from './arrow-recovery'
import type { ProjectileQuery, Vec3 } from './types'

/**
 * The arrows and bolts in the air (`Shot.flies`): each flies its arc (game-weapons `ArrowFlight`), drawn by the host's model of it (`projectileModel`, kind `arrow`) along its path, and
 * where the arc meets something the round strikes there as any shot does (`strike`: the damage and the push of the material it meets, at the point it meets it). What is left of it is
 * decided by the physics of the blow (game-weapons `arrowImpact`: the stuff struck, `materialAt`, against the shaft of the calibre): `lodged`, its point in what it struck as deep as
 * the blow took it, held by the part it is in (game-destruction `lodgedRelease`) and moved with it (`rootOf`); `glanced` off or `bent`, it falls off the face and lies where it lands;
 * `broken`, its pieces (`arrowPieces`) fall and lie, the point among them when it came off. When what holds or bears it goes (the brick round it knocked out, the part broken or
 * fallen) it falls, an arc of its own with the push of what went, and lies where it lands. Whole and bent arrows and loose points are taken back (`arrow-recovery.ts`) into the
 * quiver (`quiver`, game-weapons `ArrowQuiver`), which looses the last one put back first. The oldest of what is left are taken away past `ARROW_FLIGHTS.kept`. An arrow in the air
 * goes into the ground (`groundAt`) where the world's probe has none (past the arena, where the ground's solid ends and the drawn ground goes on), and one that leaves the world (past
 * the drawn ground, `ground`) is taken away: no clock ends a flight.
 */
export const ARROW_FLIGHTS = {
  /** How far the point of a lodged arrow is drawn into what it struck, at most, metres (it went deeper: what shows is the shaft out of the face). */
  embed: 0.05,
  /** How many arrows, points and pieces stay in the world. */
  kept: 48,
  /** How far back along its path the shot of a struck arrow starts. */
  backOff: 0.05,
  /** How far the aim is looked along for what it is on, metres; past it the arrow is loosed at the point this far along the aim. */
  aimReach: 80,
  /** How far off the face a piece that leaves it starts its fall, metres: out of the face's solid. */
  clear: 0.02,
  /** Where a bent shaft kinks, share of its length from the point: the front third, behind the point's seat, takes the blow. */
  bendAt: 0.3,
} as const

export type ArrowPiecesOf = (model: THREE_NS.Object3D, breakAt: number, pointOff: boolean) => {
  readonly front: { readonly model: THREE_NS.Object3D; readonly length: number }
  readonly back: { readonly model: THREE_NS.Object3D; readonly length: number }
  readonly point: { readonly model: THREE_NS.Object3D; readonly length: number } | null
} | null

export interface ArrowFlightsContext {
  readonly THREE: typeof THREE_NS
  readonly scene: THREE_NS.Object3D
  readonly projectileModel?: ((query: ProjectileQuery) => { readonly model: THREE_NS.Object3D; readonly axis?: readonly [number, number, number]; readonly nock?: number | undefined } | null | undefined) | undefined
  /** The first thing solid between two points of the path, how far along it, the object and part it is (what holds an arrow left in it) and the face's normal there. */
  readonly probe: (origin: Vec3, direction: Vec3, maxDistance: number) => { readonly distance: number; readonly object?: string | undefined; readonly part?: string | undefined; readonly normal?: Vec3 | undefined } | null
  /** Hands every event of the destruction world to `listener`: what lets an arrow go. */
  readonly events?: ((listener: (event: DestructionEvent) => void) => void) | undefined
  /** Height of the ground under a point: where an arrow goes in or lies when nothing of the world is under it. */
  readonly groundAt?: ((x: number, z: number) => number) | undefined
  /** The drawn ground: the world ends where it does (an arrow past its sides or under its lowest point is taken away). */
  readonly ground: THREE_NS.Object3D
  /**
   * The round strikes: what it meets at `strike.point` coming along `strike.direction` takes the shot with the energy it has left after `strike.travelled` metres, met from `strike.from`
   * (`ARROW_FLIGHTS.backOff` back along its path, so the shot starts outside what it struck).
   */
  readonly strike: (shot: Shot, strike: ArrowStrike & { readonly from: Vec3 }) => void
  /** The calibre's drag (`CaliberDef.dragPer100m`), by calibre id. */
  readonly dragOf: (caliberId: string) => number | undefined
  /** The stuff struck: the material of the part (`object`, `part`), or of the ground at `point` when there is none. Absent (or unknown stuff), an arrow is left in what it struck. */
  readonly materialAt?: ((object: string | undefined, part: string | undefined, point: Vec3) => ArrowTargetMaterial | undefined) | undefined
  /** The stuff the round's `wood` entry is measured on (`arrowResistance`). */
  readonly softReference?: ArrowTargetMaterial | undefined
  /** The drawn root of an object, which a lodged arrow moves with. */
  readonly rootOf?: ((object: string) => THREE_NS.Object3D | undefined) | undefined
  /** The pieces a broken arrow goes into (game-weapons-three `splitArrowModel`); absent, it lies whole, a piece that is not taken back. */
  readonly arrowPieces?: ArrowPiecesOf | undefined
  /** The body plays a gesture (`ModuleHost.gesture`): false when it does not start. */
  readonly gesture?: ((gesture: HostGesture) => boolean) | undefined
  /** Where the quiver is on the body now, world space. */
  readonly quiverAt?: (() => Vec3 | null) | undefined
  /** The layer the hand is drawn on, for what it carries (`ArrowRecoveryDeps.handLayer`). */
  readonly handLayer?: (() => number) | undefined
  /** Where the string of an empty bow of the calibre is (`ArrowRecoveryDeps.nockAt`). */
  readonly nockAt?: ((caliberId: string) => NockPoint | null) | undefined
  /** An arrow (or a point) of the calibre was taken back: into the quiver, or nocked on the empty bow (`nocked`). */
  readonly recovered?: ((caliberId: string, kind: 'arrow' | 'point', nocked: boolean) => void) | undefined
}

export interface ArrowFlights {
  /** Looses a round that flies from `from` (the string, the muzzle) along the shot's aim; answers false when the host has no model to fly. */
  launch(shot: Shot, from: Vec3): boolean
  update(seconds: number): void
  clear(): void
  /** The body takes back the arrow or point the aim is on within `reach` (picked up off the ground, pulled out of what holds it): false when there is none or the hands do not start. */
  takeAimed(origin: Vec3, direction: Vec3, reach: number): boolean
  /** The arrows taken back. */
  readonly quiver: ArrowQuiver
  readonly flying: number
  /** Everything left in the world: arrows lodged or lying, points and pieces. */
  readonly struck: number
}

type InFlight = { readonly shot: Shot; readonly flight: ArrowFlight; readonly model: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3; readonly length: number; readonly nock: number }
/** A thing let go by what held it, or off the face it struck, falling: it strikes nothing on its way down. */
type Falling = { readonly flight: ArrowFlight; readonly item: ArrowLeft }

const UP: Vec3 = [0, 1, 0]

export const createArrowFlights = (context: ArrowFlightsContext): ArrowFlights => {
  const { THREE, scene } = context
  const flying: InFlight[] = []
  const left: ArrowLeft[] = []
  const falling: Falling[] = []
  const quiver = new ArrowQuiver()
  let lastHit: ReturnType<ArrowFlightsContext['probe']> = null
  const along = new THREE.Vector3()
  const to = new THREE.Vector3()
  const extent = new THREE.Box3()
  const min: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const max: [number, number, number] = [Infinity, Infinity, Infinity]
  const world: ArrowWorld = { bounds: { min, max }, groundAt: context.groundAt }
  /** The world as far as its ground is drawn (measured at each launch: a dug crater deepens it); before any is drawn, only the ground ends a flight. */
  const measureWorld = (): void => {
    extent.setFromObject(context.ground)
    if (extent.isEmpty()) return
    min[0] = extent.min.x
    min[1] = extent.min.y
    min[2] = extent.min.z
    max[0] = extent.max.x
    max[2] = extent.max.z
  }

  const pose = (item: { readonly model: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3 }, at: Vec3, direction: Vec3): void => {
    item.model.position.set(at[0], at[1], at[2])
    item.model.quaternion.setFromUnitVectors(item.axis, along.set(direction[0], direction[1], direction[2]))
  }

  const probe = (from: Vec3, end: Vec3): { point: Vec3; distance: number } | null => {
    to.set(end[0] - from[0], end[1] - from[1], end[2] - from[2])
    const length = to.length()
    if (length < 1e-9) return null
    to.divideScalar(length)
    const hit = context.probe(from, [to.x, to.y, to.z], length)
    lastHit = hit
    return hit ? { point: [from[0] + to.x * hit.distance, from[1] + to.y * hit.distance, from[2] + to.z * hit.distance], distance: hit.distance } : null
  }

  const holdOf = (at: Vec3): LodgedHold | undefined => (lastHit?.object && lastHit.part ? { object: lastHit.object, part: lastHit.part, point: at } : undefined)
  const recovery = createArrowRecovery({ THREE, left, quiver, gesture: context.gesture, quiverAt: context.quiverAt, nockAt: context.nockAt, handLayer: context.handLayer, recovered: context.recovered, embed: ARROW_FLIGHTS.embed })

  const keep = (item: ArrowLeft): void => {
    left.push(item)
    while (left.length > ARROW_FLIGHTS.kept) discardObject3D(left.shift()!.model)
  }

  /** It moves with what it is in: its pose kept in the root's frame. */
  const follow = (item: ArrowLeft): void => {
    const root = item.hold ? context.rootOf?.(item.hold.object) : undefined
    if (!root) return
    root.updateMatrixWorld(true)
    item.model.updateMatrix()
    item.follow = { root, local: new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(item.model.matrix), seen: root.matrixWorld.clone() }
  }

  /** The arrow stays in what it struck, its point as far in as the blow took it (drawn at most `embed` in). */
  const lodge = (item: InFlight, strike: ArrowStrike, depth: number): void => {
    const [dx, dy, dz] = strike.direction
    const into = Math.min(depth, ARROW_FLIGHTS.embed)
    const tip: Vec3 = [strike.point[0] + dx * into, strike.point[1] + dy * into, strike.point[2] + dz * into]
    pose(item, tip, strike.direction)
    const kept: ArrowLeft = { model: item.model, axis: item.axis, length: item.length, nock: item.nock, caliberId: item.shot.caliberId, kind: 'arrow', spreadDeg: 0, hold: holdOf(tip), lying: false, follow: null }
    follow(kept)
    keep(kept)
  }

  /** A thing leaves the face at `velocity` and falls. */
  const drop = (item: ArrowLeft, at: Vec3, velocity: Vec3, normal: Vec3): void => {
    const speed = Math.hypot(velocity[0], velocity[1], velocity[2])
    const direction: Vec3 = speed > 1e-6 ? [velocity[0] / speed, velocity[1] / speed, velocity[2] / speed] : [0, -1, 0]
    const origin: Vec3 = [at[0] + normal[0] * ARROW_FLIGHTS.clear, at[1] + normal[1] * ARROW_FLIGHTS.clear, at[2] + normal[2] * ARROW_FLIGHTS.clear]
    pose(item, origin, direction)
    falling.push({ item, flight: new ArrowFlight({ origin, direction, speed }) })
  }

  /** What is left of the arrow after the blow: the physics of `arrowImpact` with the stuff it met. */
  const settle = (item: InFlight, strike: ArrowStrike): void => {
    const hit = lastHit
    const shaft = arrowShaftOfCaliber(item.shot.caliberId)
    const material = shaft ? context.materialAt?.(hit?.object, hit?.part, strike.point) : undefined
    if (!shaft || !material) return lodge(item, strike, ARROW_FLIGHTS.embed)
    const normal = hit?.normal ?? UP
    const resistance = arrowResistance({ table: item.shot.penetration, energy: item.shot.energy, material, softReference: context.softReference })
    const impact = arrowImpact({ shaft, mass: (item.shot.mass ?? 25) / 1000, speed: strike.speed, direction: strike.direction, normal, resistance })
    if (impact.outcome === 'lodged') return lodge(item, strike, impact.depth)
    const base = { axis: item.axis, caliberId: item.shot.caliberId, hold: undefined, lying: false, follow: null }
    if (impact.outcome === 'bent') return drop({ ...base, ...bent(item, impact.kink), kind: 'arrow', spreadDeg: impact.spreadDeg }, strike.point, impact.rebound, normal)
    if (impact.outcome !== 'broken') return drop({ ...base, model: item.model, length: item.length, nock: item.nock, kind: 'arrow', spreadDeg: impact.spreadDeg }, strike.point, impact.rebound, normal)
    breakUp(item, strike, impact, normal, base)
  }

  /** A bent arrow drawn with its kink: the shaft cut at `bendAt` and its back turned by the kink about the cut (the same cut as a broken one's pieces); drawn straight without pieces. */
  const bent = (item: InFlight, kink: number): { model: THREE_NS.Object3D; length: number; nock: number } => {
    const pieces = context.arrowPieces?.(item.model, ARROW_FLIGHTS.bendAt, false)
    if (!pieces) return { model: item.model, length: item.length, nock: item.nock }
    discardObject3D(item.model)
    const model = new THREE.Group()
    model.name = 'arrow-bent'
    pieces.back.model.position.x = -pieces.front.length
    pieces.back.model.rotation.z = kink
    model.add(pieces.front.model, pieces.back.model)
    scene.add(model)
    return { model, length: pieces.front.length + pieces.back.length * Math.cos(kink), nock: pieces.front.length + (item.nock - pieces.front.length) * Math.cos(kink) }
  }

  /** A broken arrow: its front and back fall off the face, and the point when it came off; without pieces it lies whole, not taken back. */
  const breakUp = (item: InFlight, strike: ArrowStrike, impact: ArrowImpact, normal: Vec3, base: Pick<ArrowLeft, 'axis' | 'caliberId' | 'hold' | 'lying' | 'follow'>): void => {
    const pieces = context.arrowPieces?.(item.model, impact.breakAt, impact.tipOff)
    if (!pieces) return drop({ ...base, model: item.model, length: item.length, kind: 'piece', spreadDeg: 0 }, strike.point, impact.rebound, normal)
    discardObject3D(item.model)
    const [dx, dy, dz] = strike.direction
    const behind = pieces.front.length
    const back: Vec3 = [strike.point[0] - dx * behind, strike.point[1] - dy * behind, strike.point[2] - dz * behind]
    for (const piece of [pieces.front, pieces.back, ...(pieces.point ? [pieces.point] : [])]) scene.add(piece.model)
    drop({ ...base, model: pieces.front.model, length: pieces.front.length, kind: 'piece', spreadDeg: 0 }, strike.point, impact.rebound, normal)
    drop({ ...base, model: pieces.back.model, length: pieces.back.length, kind: 'piece', spreadDeg: 0 }, back, impact.rebound, normal)
    if (pieces.point) drop({ ...base, model: pieces.point.model, length: pieces.point.length, kind: 'point', spreadDeg: 0 }, strike.point, [0, 0, 0], normal)
  }

  /** A loose thing lies where it landed, along the ground's way of its fall, borne by what it landed on (it falls again when that goes). */
  const lie = (falling: Falling, at: Vec3): void => {
    const { item, flight } = falling
    const [dx, , dz] = flight.direction
    const run = Math.hypot(dx, dz)
    pose(item, at, run > 1e-6 ? [dx / run, 0, dz / run] : [1, 0, 0])
    keep({ ...item, hold: holdOf(at), lying: true, follow: null })
  }

  context.events?.((event) => {
    for (let index = left.length - 1; index >= 0; index--) {
      const item = left[index]!
      const velocity = item.hold ? lodgedRelease(item.hold, event) : null
      if (!velocity) continue
      left.splice(index, 1)
      const speed = Math.hypot(velocity[0], velocity[1], velocity[2])
      const at = item.model.position
      falling.push({ item: { ...item, hold: undefined, follow: null }, flight: new ArrowFlight({ origin: [at.x, at.y, at.z], direction: [velocity[0] / speed, velocity[1] / speed, velocity[2] / speed], speed }) })
    }
  })

  const fall = (seconds: number): void => {
    for (let index = falling.length - 1; index >= 0; index--) {
      const item = falling[index]!
      const landed = item.flight.step(seconds, probe, world)
      if (landed) lie(item, landed.point)
      else {
        pose(item.item, item.flight.position, item.flight.direction)
        if (!item.flight.done) continue
        discardObject3D(item.item.model)
      }
      falling.splice(index, 1)
    }
  }

  /** The lodged arrows in something that moved go with it; one whose thing left the world falls. */
  const followAll = (): void => {
    for (let index = left.length - 1; index >= 0; index--) {
      const item = left[index]!
      const followed = item.follow
      if (!followed) continue
      if (!followed.root.parent) {
        left.splice(index, 1)
        const at = item.model.position
        falling.push({ item: { ...item, hold: undefined, follow: null }, flight: new ArrowFlight({ origin: [at.x, at.y, at.z], direction: [0, -1, 0], speed: 0 }) })
        continue
      }
      if (followed.root.matrixWorld.equals(followed.seen)) continue
      followed.seen.copy(followed.root.matrixWorld)
      item.model.matrix.multiplyMatrices(followed.root.matrixWorld, followed.local).decompose(item.model.position, item.model.quaternion, item.model.scale)
    }
  }

  return {
    launch(shot, from) {
      const custom = context.projectileModel?.({ weapon: shot.weapon, kind: 'arrow' })
      if (!custom) return false
      const axis = custom.axis ? new THREE.Vector3(custom.axis[0], custom.axis[1], custom.axis[2]).normalize() : new THREE.Vector3(1, 0, 0)
      const length = new THREE.Box3().setFromObject(custom.model).getSize(new THREE.Vector3()).dot(new THREE.Vector3(Math.abs(axis.x), Math.abs(axis.y), Math.abs(axis.z)))
      const drag = context.dragOf(shot.caliberId)
      measureWorld()
      // the eye aims and the arrow leaves the string: it is loosed from the string at what the aim is on, thrown off by its kink when the one loosed is bent
      const [ox, oy, oz] = shot.origin
      const [ax, ay, az] = shot.direction
      const reach = context.probe(shot.origin, shot.direction, ARROW_FLIGHTS.aimReach)?.distance ?? ARROW_FLIGHTS.aimReach
      along.set(ox + ax * reach - from[0], oy + ay * reach - from[1], oz + az * reach - from[2]).normalize()
      const direction = quiver.loose(shot.caliberId, [along.x, along.y, along.z])
      const flight = new ArrowFlight({ origin: from, direction, speed: shot.speed, ...(drag === undefined ? {} : { dragPer100m: drag }) })
      const item: InFlight = { shot, flight, model: custom.model, axis, length, nock: custom.nock ?? length }
      pose(item, from, direction)
      scene.add(custom.model)
      flying.push(item)
      return true
    },
    update(seconds) {
      fall(seconds)
      followAll()
      for (let index = flying.length - 1; index >= 0; index--) {
        const item = flying[index]!
        const strike = item.flight.step(seconds, probe, world)
        if (strike) {
          const [dx, dy, dz] = strike.direction
          context.strike(item.shot, { ...strike, from: [strike.point[0] - dx * ARROW_FLIGHTS.backOff, strike.point[1] - dy * ARROW_FLIGHTS.backOff, strike.point[2] - dz * ARROW_FLIGHTS.backOff] })
          settle(item, strike)
        } else pose(item, item.flight.position, item.flight.direction)
        if (!item.flight.done) continue
        flying.splice(index, 1)
        if (!strike) discardObject3D(item.model)
      }
    },
    clear() {
      recovery.clear()
      discardObject3D([...flying.splice(0).map((item) => item.model), ...left.splice(0).map((item) => item.model), ...falling.splice(0).map((item) => item.item.model)])
      quiver.clear()
    },
    takeAimed: (origin, direction, reach) => recovery.takeAimed(origin, direction, reach),
    quiver,
    get flying() {
      return flying.length
    },
    get struck() {
      return left.length
    },
  }
}
