import type * as THREE_NS from 'three'
import { lodgedRelease } from '@adatechnology/game-destruction'
import type { DestructionEvent, LodgedHold } from '@adatechnology/game-destruction'
import { releaseObject3D } from '@adatechnology/game-shapes-three'
import { ArrowFlight } from '@adatechnology/game-weapons'
import type { ArrowStrike, ArrowWorld, Shot } from '@adatechnology/game-weapons'

import type { ProjectileQuery, Vec3 } from './types'

/**
 * The arrows and bolts in the air (`Shot.flies`): each flies its arc (game-weapons `ArrowFlight`), drawn by the host's model of it (`projectileModel`, kind `arrow`) along its path, and
 * where the arc meets something the round strikes there as any shot does (`strike`: the damage and the push of the material it meets, at the point it meets it). The arrow is left in
 * what it struck, its point a little into the surface, held by the part it is in (game-destruction `lodgedRelease`): when that stuff goes (the brick round it knocked out, the
 * part broken or fallen) it falls, an arc of its own with the push of what went, and lies where it lands. The oldest ones are taken away past `ARROW_FLIGHTS.kept`. An arrow in the air
 * goes into the ground (`groundAt`) where the world's probe has none (past the arena, where the ground's solid ends and the drawn ground goes on), and one that leaves the world (past
 * the drawn ground, `ground`) is taken away: no clock ends a flight.
 */
export const ARROW_FLIGHTS = {
  /** How far the point goes into what it struck, metres. */
  embed: 0.05,
  /** How many struck arrows stay in the world. */
  kept: 48,
  /** How far back along its path the shot of a struck arrow starts. */
  backOff: 0.05,
  /** How far the aim is looked along for what it is on, metres; past it the arrow is loosed at the point this far along the aim. */
  aimReach: 80,
} as const

export interface ArrowFlightsContext {
  readonly THREE: typeof THREE_NS
  readonly scene: THREE_NS.Object3D
  readonly projectileModel?: ((query: ProjectileQuery) => { readonly model: THREE_NS.Object3D; readonly axis?: readonly [number, number, number] } | null | undefined) | undefined
  /** The first thing solid between two points of the path, how far along it, and the object and part it is (what holds an arrow left in it). */
  readonly probe: (origin: Vec3, direction: Vec3, maxDistance: number) => { readonly distance: number; readonly object?: string | undefined; readonly part?: string | undefined } | null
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
}

export interface ArrowFlights {
  /** Looses a round that flies from `from` (the string, the muzzle) along the shot's aim; answers false when the host has no model to fly. */
  launch(shot: Shot, from: Vec3): boolean
  update(seconds: number): void
  clear(): void
  readonly flying: number
  readonly struck: number
}

type InFlight = { readonly shot: Shot; readonly flight: ArrowFlight; readonly model: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3 }
/** An arrow left in something: `hold` while a part holds it, none once it lies loose. */
type Struck = { readonly model: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3; readonly hold?: LodgedHold | undefined }
/** An arrow let go by what held it, falling: it strikes nothing on its way down. */
type Falling = { readonly flight: ArrowFlight; readonly model: THREE_NS.Object3D; readonly axis: THREE_NS.Vector3 }

export const createArrowFlights = (context: ArrowFlightsContext): ArrowFlights => {
  const { THREE, scene } = context
  const flying: InFlight[] = []
  const struck: Struck[] = []
  const falling: Falling[] = []
  let lastHit: { readonly object?: string | undefined; readonly part?: string | undefined } | null = null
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

  const keep = (item: Struck): void => {
    struck.push(item)
    while (struck.length > ARROW_FLIGHTS.kept) releaseObject3D(struck.shift()!.model)
  }

  const leave = (item: InFlight, strike: ArrowStrike): void => {
    const [dx, dy, dz] = strike.direction
    const tip: Vec3 = [strike.point[0] + dx * ARROW_FLIGHTS.embed, strike.point[1] + dy * ARROW_FLIGHTS.embed, strike.point[2] + dz * ARROW_FLIGHTS.embed]
    pose(item, tip, strike.direction)
    const hold = lastHit?.object && lastHit.part ? { object: lastHit.object, part: lastHit.part, point: tip } : undefined
    keep({ model: item.model, axis: item.axis, hold })
  }

  /** A loose arrow lies where it landed, along the ground's way of its fall. */
  const lie = (item: Falling, at: Vec3): void => {
    const [dx, , dz] = item.flight.direction
    const run = Math.hypot(dx, dz)
    pose(item, at, run > 1e-6 ? [dx / run, 0, dz / run] : [1, 0, 0])
    keep({ model: item.model, axis: item.axis })
  }

  context.events?.((event) => {
    for (let index = struck.length - 1; index >= 0; index--) {
      const item = struck[index]!
      const velocity = item.hold ? lodgedRelease(item.hold, event) : null
      if (!velocity) continue
      struck.splice(index, 1)
      const speed = Math.hypot(velocity[0], velocity[1], velocity[2])
      const at = item.model.position
      falling.push({ model: item.model, axis: item.axis, flight: new ArrowFlight({ origin: [at.x, at.y, at.z], direction: [velocity[0] / speed, velocity[1] / speed, velocity[2] / speed], speed }) })
    }
  })

  const fall = (seconds: number): void => {
    for (let index = falling.length - 1; index >= 0; index--) {
      const item = falling[index]!
      const landed = item.flight.step(seconds, probe, world)
      if (landed) lie(item, landed.point)
      else {
        pose(item, item.flight.position, item.flight.direction)
        if (!item.flight.done) continue
        releaseObject3D(item.model)
      }
      falling.splice(index, 1)
    }
  }

  return {
    launch(shot, from) {
      const custom = context.projectileModel?.({ weapon: shot.weapon, kind: 'arrow' })
      if (!custom) return false
      const axis = custom.axis ? new THREE.Vector3(custom.axis[0], custom.axis[1], custom.axis[2]).normalize() : new THREE.Vector3(1, 0, 0)
      const drag = context.dragOf(shot.caliberId)
      measureWorld()
      // the eye aims and the arrow leaves the string: it is loosed from the string at what the aim is on
      const [ox, oy, oz] = shot.origin
      const [ax, ay, az] = shot.direction
      const reach = context.probe(shot.origin, shot.direction, ARROW_FLIGHTS.aimReach)?.distance ?? ARROW_FLIGHTS.aimReach
      along.set(ox + ax * reach - from[0], oy + ay * reach - from[1], oz + az * reach - from[2]).normalize()
      const direction: Vec3 = [along.x, along.y, along.z]
      const flight = new ArrowFlight({ origin: from, direction, speed: shot.speed, ...(drag === undefined ? {} : { dragPer100m: drag }) })
      const item: InFlight = { shot, flight, model: custom.model, axis }
      pose(item, from, direction)
      scene.add(custom.model)
      flying.push(item)
      return true
    },
    update(seconds) {
      fall(seconds)
      for (let index = flying.length - 1; index >= 0; index--) {
        const item = flying[index]!
        const strike = item.flight.step(seconds, probe, world)
        if (strike) {
          const [dx, dy, dz] = strike.direction
          context.strike(item.shot, { ...strike, from: [strike.point[0] - dx * ARROW_FLIGHTS.backOff, strike.point[1] - dy * ARROW_FLIGHTS.backOff, strike.point[2] - dz * ARROW_FLIGHTS.backOff] })
          leave(item, strike)
        } else pose(item, item.flight.position, item.flight.direction)
        if (!item.flight.done) continue
        flying.splice(index, 1)
        if (!strike) releaseObject3D(item.model)
      }
    },
    clear() {
      for (const item of flying.splice(0)) releaseObject3D(item.model)
      for (const item of struck.splice(0)) releaseObject3D(item.model)
      for (const item of falling.splice(0)) releaseObject3D(item.model)
    },
    get flying() {
      return flying.length
    },
    get struck() {
      return struck.length
    },
  }
}
