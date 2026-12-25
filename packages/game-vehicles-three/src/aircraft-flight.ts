/**
 * An aircraft of the fleet flying a scripted fly-by (`createFlyBy` of `game-vehicles-driving`): the sampled pose is applied to the vehicle's group with
 * interpolation between fixed steps, the rotors and propellers the kit drew (`context.spin`) turn at the flight's rotor speed through the kit's own tick,
 * and when the aircraft leaves it is hidden (to fly again with `restart`) or freed for good (`discardObject3D`, spec section 8). The aircraft is not a
 * standing prop: it has no footprint, no collider and no navigation cell, so the host registers none for it.
 *
 * Rotors and propellers exist only in full detail (`quality: 'high'`): the lite fusion welds them into the body, so a lite aircraft flies without turning.
 * Do not tick the same context yourself: `step` does it.
 */
import type { Group } from 'three'
import type { VehicleKit } from '@adatechnology/game-vehicles'
import type { FlyBy, FlightPose } from '@adatechnology/game-vehicles-driving'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import type { BuiltVehicle } from './build'

/** What the flight needs of the kit: the tick that turns the spinning parts. */
export type AircraftKit = Pick<VehicleKit, 'tick' | 'spinners'>

export interface AircraftFlightOptions {
  /** What to do when the aircraft leaves: `hide` keeps it for `restart` (default), `dispose` frees it for good. */
  onLeave?: 'hide' | 'dispose'
  /** Called once when the aircraft leaves the flight (after it was hidden or freed). */
  leave?: () => void
}

export interface AircraftFlight {
  /** What goes into the scene: a holder of the vehicle, turned about its middle so it pitches and banks about the centre of mass. */
  readonly root: Group
  /** The aircraft is in flight (not yet left, not freed). */
  readonly active: boolean
  /** Rotor and propeller parts that turn (0 for a lite aircraft). */
  readonly rotors: number
  /** One fixed step: advances the flight and the rotors. Returns false once the aircraft has left. */
  step(dt: number): boolean
  /** Poses the aircraft between the last two steps; `alpha` 0 is the earlier one and 1 the later. */
  render(alpha: number): void
  /** The same aircraft flies another fly-by (a new pass of a reused aircraft). */
  restart(flyBy: FlyBy): void
  /** Takes the aircraft out of the scene and frees it. */
  dispose(): void
}

type Euler = { set(x: number, y: number, z: number, order: string): unknown }

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

export function createAircraftFlight(
  THREE: { Group: new () => Group },
  kit: AircraftKit,
  built: BuiltVehicle,
  initial: FlyBy,
  options: AircraftFlightOptions = {},
): AircraftFlight {
  let flyBy = initial
  const root = new THREE.Group()
  root.name = `flight:${built.key}`
  // the vehicle's group stands on y = 0; hang it from its middle so the attitude turns it about its centre
  built.group.position.y -= built.height / 2
  root.add(built.group)
  // each rotor keeps the angle of the last step and the one before, so `render` can show it between them instead of at the step's
  const spinners = (built.context ? kit.spinners(built.context) : []).map((spin) => ({ spin, nominal: spin.v, before: spin.o.rotation[spin.axis], now: spin.o.rotation[spin.axis] }))
  let active = true
  let freed = false

  const place = (from: Readonly<FlightPose>, to: Readonly<FlightPose>, t: number): void => {
    root.position.set(lerp(from.x, to.x, t), lerp(from.y, to.y, t), lerp(from.z, to.z, t))
    // the shortest way round for the heading, so a turn through +-pi does not spin the aircraft
    const dyaw = to.yaw - from.yaw - Math.PI * 2 * Math.round((to.yaw - from.yaw) / (Math.PI * 2))
    // front on +z: nose up is a negative turn about x; roll is positive banking to the right (-x side down)
    ;(root.rotation as unknown as Euler).set(-lerp(from.pitch, to.pitch, t), from.yaw + dyaw * t, lerp(from.roll, to.roll, t), 'YXZ')
  }
  place(flyBy.pose, flyBy.pose, 1)

  const leave = (): void => {
    active = false
    if (options.onLeave === 'dispose') self.dispose()
    else root.visible = false
    options.leave?.()
  }

  const self: AircraftFlight = {
    root,
    get active() {
      return active
    },
    rotors: spinners.length,
    step(dt) {
      if (!active) return false
      const pose = flyBy.step(dt)
      for (const s of spinners) {
        s.spin.v = s.nominal * pose.rotor
        s.spin.o.rotation[s.spin.axis] = s.now
      }
      const context = built.context
      if (context) kit.tick(context, dt)
      for (const s of spinners) {
        s.before = s.now
        s.now = s.spin.o.rotation[s.spin.axis]
      }
      if (pose.done) {
        leave()
        return false
      }
      return true
    },
    render(alpha) {
      if (freed) return
      const t = Math.min(1, Math.max(0, alpha))
      place(flyBy.previous, flyBy.pose, t)
      for (const s of spinners) s.spin.o.rotation[s.spin.axis] = lerp(s.before, s.now, t)
    },
    restart(next) {
      if (freed) throw new Error('the aircraft was freed')
      flyBy = next
      next.reset()
      active = true
      root.visible = true
      place(next.pose, next.pose, 1)
    },
    dispose() {
      if (freed) return
      freed = true
      active = false
      discardObject3D(root)
    },
  }
  return self
}
