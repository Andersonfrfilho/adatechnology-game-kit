import { normalize } from './rng'
import type { ExplosiveFlight } from './explosive-types'
import type { ExplosiveDef, ExplosiveId, ExplosiveTrigger, Use, Vec3, WeaponRules } from './types'
import { distance, dot, length } from './vec'

const EPS = 1e-9
/** Steps in a row a launched round must stay still (moving under 5% of `restSpeed`) to count as at rest: one is not enough, a round shot straight up stops for an instant at the top. */
const STILL_STEPS = 2
const STILL_SHARE = 0.05
/** kg/m³ of air at sea level: what slows a round in flight (`ExplosiveFlight`). */
const AIR_DENSITY = 1.225

/** Everything a host needs to apply a blast: where, how big, in which direction, and what else it does. */
export interface Detonation {
  readonly explosive: ExplosiveId
  readonly cause: ExplosiveTrigger
  readonly point: Vec3
  /** The way a directional charge faces; for everything else the direction the body was moving (or facing when placed). */
  readonly direction: Vec3
  /** Seconds on the clock of the body. */
  readonly at: number
  readonly energy: number
  /** Kilograms of TNT equivalent of the charge (`ExplosiveDef.tnt`), when it says. */
  readonly tnt?: number
  /** The case that breaks into fragments (`ExplosiveDef.casing`), when the explosive has one. */
  readonly casing?: ExplosiveDef['casing']
  readonly lethalRadius: number
  readonly injuryRadius: number
  readonly noise: number
  readonly destructionLevel: ExplosiveDef['destructionLevel']
  readonly cone?: ExplosiveDef['cone']
  readonly stunSeconds?: number
  readonly fire?: ExplosiveDef['fire']
  readonly smoke?: ExplosiveDef['smoke']
}

export type ExplosiveEvent =
  | { type: 'armed'; at: number; distance: number }
  | { type: 'impact'; at: number; point: Vec3; armed: boolean }
  /** Hit something before it was armed and `rules.explosives.unarmedImpact` is `dud`: it does not explode. */
  | { type: 'dud'; at: number; point: Vec3 }
  | { type: 'detonate'; at: number; detonation: Detonation }
  /** The sustainer motor lit (`ExplosiveMotor.ignition`): from here the round smokes and roars. */
  | { type: 'ignite'; at: number }
  /** The sustainer motor burnt out (`ignition + burn`): the round flies on silent and clean. */
  | { type: 'burnout'; at: number }
  /** The tracer, lit with the launch (`ExplosiveTracer`, `tracerBurning` from the first instant), burnt out `burn` seconds later: the round flies on dark. */
  | { type: 'tracer_out'; at: number }

/** Whether the sustainer motor of a round burns `age` seconds after the launch: from its ignition until it burns out. A round without one (it burns out in the tube, or is recoilless) never does. */
export function isMotorBurning(flight: ExplosiveFlight | undefined, age: number): boolean {
  const motor = flight?.motor
  return motor !== undefined && age >= motor.ignition && age < motor.ignition + motor.burn
}

/** Whether the tracer of a round burns `age` seconds after the launch: from the launch until its `burn` is over. A round without one never does. */
export function isTracerBurning(flight: ExplosiveFlight | undefined, age: number): boolean {
  const tracer = flight?.tracer
  return tracer !== undefined && age >= 0 && age < tracer.burn
}

/** The first surface the segment `from` to `to` crosses: where, its normal and whether it is ground (default: normal pointing up). */
export type SurfaceProbe = (from: Vec3, to: Vec3) => { point: Vec3; normal: Vec3; ground?: boolean } | null

export interface ExplosiveBodyInit {
  readonly explosive: ExplosiveDef
  readonly origin: Vec3
  /** Initial velocity in m/s; absent for something set down. */
  readonly velocity?: Vec3
  /** Facing of a placed charge (the cone of a mine). */
  readonly direction?: Vec3
  /** `timer`: explodes `fuse` seconds after it leaves the hand; `impact`: explodes on the first hit once armed; `wire`/`remote`: waits for `trigger()`. */
  readonly triggers: readonly ExplosiveTrigger[]
  readonly fuse?: number
  /** Metres to fly before an impact sets it off (rockets); 0 arms it at once. */
  readonly armDistance?: number
  readonly rules: WeaponRules['explosives']
}

const bounce = (velocity: Vec3, normal: Vec3, ground: boolean, rules: WeaponRules['explosives']): Vec3 => {
  const along = dot(velocity, normal)
  if (along >= 0) return velocity
  const restitution = ground ? rules.groundRestitution : rules.wallRestitution
  const friction = ground ? rules.groundFriction : 1
  const normalPart: Vec3 = [normal[0] * along, normal[1] * along, normal[2] * along]
  return [
    (velocity[0] - normalPart[0]) * friction - normalPart[0] * restitution,
    (velocity[1] - normalPart[1]) * friction - normalPart[1] * restitution,
    (velocity[2] - normalPart[2]) * friction - normalPart[2] * restitution,
  ]
}

/**
 * One explosive in flight or set down. `step` flies it (gravity, bounces off what `probe` finds) and counts the fuse; `trigger` sets off what waits
 * for a wire, a remote detonator, a bullet, fire or a nearby blast. Same inputs, same events: there is no randomness.
 */
export class ExplosiveBody {
  position: Vec3
  velocity: Vec3
  readonly explosive: ExplosiveDef
  private readonly triggers: ReadonlySet<ExplosiveTrigger>
  private readonly armDistance: number
  private readonly rules: WeaponRules['explosives']
  private facing: Vec3
  private clock = 0
  private flown = 0
  private fuseLeft: number | undefined
  private isArmed: boolean
  private isDone = false
  private isDud = false
  /** Fired with a speed and an impact fuze (a rocket, a 40 mm grenade): it must end in a blast, never lie live on what it hit. */
  private readonly isLaunched: boolean
  private stillSteps = 0
  /** Seconds of flight at which a launched round goes off by itself: its own self-destruct, none when its flight says it has none, or the rule for a round without flight data. */
  private readonly selfDestructAt: number
  /** Drag per kilogram (½ ρ Cd A / m), so the air takes `dragPerMass × speed²` m/s² off it; 0 without flight data. */
  private readonly dragPerMass: number

  constructor(init: ExplosiveBodyInit) {
    this.explosive = init.explosive
    this.position = [init.origin[0], init.origin[1], init.origin[2]]
    this.velocity = init.velocity ? [init.velocity[0], init.velocity[1], init.velocity[2]] : [0, 0, 0]
    this.facing = normalize(init.direction ?? (init.velocity ? init.velocity : [0, 0, -1]))
    this.triggers = new Set(init.triggers)
    this.armDistance = init.armDistance ?? 0
    this.isArmed = this.armDistance <= 0
    this.fuseLeft = this.triggers.has('timer') ? init.fuse : undefined
    this.rules = init.rules
    this.isLaunched = this.triggers.has('impact') && this.moves()
    const flight = init.explosive.flight
    this.selfDestructAt = flight ? (flight.selfDestruct ?? Number.POSITIVE_INFINITY) : this.rules.selfDestructSeconds
    this.dragPerMass = flight ? (0.5 * AIR_DENSITY * flight.drag * Math.PI * (flight.diameter / 2) ** 2) / flight.mass : 0
  }

  get age(): number {
    return this.clock
  }
  /** Metres flown so far. */
  get travelled(): number {
    return this.flown
  }
  get armed(): boolean {
    return this.isArmed
  }
  /** Exploded or turned out a dud: nothing more happens. */
  get done(): boolean {
    return this.isDone
  }
  get dud(): boolean {
    return this.isDud
  }
  /** The sustainer motor burns now (`isMotorBurning`), and the round has not gone off. */
  get motorBurning(): boolean {
    return !this.isDone && isMotorBurning(this.explosive.flight, this.clock)
  }
  /** The tracer burns now (`isTracerBurning`), and the round has not gone off. */
  get tracerBurning(): boolean {
    return !this.isDone && isTracerBurning(this.explosive.flight, this.clock)
  }
  /** Seconds until the timer sets it off, or undefined without one. */
  get fuseRemaining(): number | undefined {
    return this.fuseLeft
  }

  /** Whether this trigger sets it off (`impact` for a rocket or a 40 mm grenade, `timer` for a hand grenade). */
  isTriggeredBy(trigger: ExplosiveTrigger): boolean {
    return this.triggers.has(trigger)
  }

  step(dt: number, probe?: SurfaceProbe): ExplosiveEvent[] {
    const events: ExplosiveEvent[] = []
    if (this.isDone) return events
    const seconds = Math.max(0, dt)
    const fused = this.fuseLeft === undefined ? seconds : Math.min(seconds, this.fuseLeft)
    const slice = this.isLaunched ? Math.min(fused, Math.max(0, this.selfDestructAt - this.clock)) : fused
    const before = this.clock
    this.fly(slice, probe, events)
    if (this.isDone) return events
    this.motorEvents(before, events)
    if (this.isLaunched && this.isSpent()) {
      events.push(this.detonate(this.clock >= this.selfDestructAt - EPS ? 'timer' : 'impact'))
      return events
    }
    if (this.fuseLeft !== undefined) {
      this.fuseLeft -= slice
      if (this.fuseLeft <= EPS) events.push(this.detonate('timer'))
    }
    return events
  }

  /** Sets it off from outside; undefined when this explosive does not answer to `cause` or is already done. */
  trigger(cause: ExplosiveTrigger): ExplosiveEvent | undefined {
    if (this.isDone || !this.triggers.has(cause)) return undefined
    if (cause === 'impact' && !this.isArmed) return undefined
    return this.detonate(cause)
  }

  /** The motor's ignition and burnout, and the tracer's burnout, the step from `before` to now crossed, in order (a long step may cross both). */
  private motorEvents(before: number, events: ExplosiveEvent[]): void {
    const tracer = this.explosive.flight?.tracer
    if (tracer && before < tracer.burn && this.clock >= tracer.burn) events.push({ type: 'tracer_out', at: tracer.burn })
    const motor = this.explosive.flight?.motor
    if (!motor) return
    const out = motor.ignition + motor.burn
    if (before < motor.ignition && this.clock >= motor.ignition) events.push({ type: 'ignite', at: motor.ignition })
    if (before < out && this.clock >= out) events.push({ type: 'burnout', at: out })
  }

  private moves(): boolean {
    return length(this.velocity) > EPS
  }

  /** A launched round that came to rest (stopped, or still for `STILL_STEPS` steps) or flew past its self-destruct time. */
  private isSpent(): boolean {
    if (this.clock >= this.selfDestructAt - EPS) return true
    return !this.moves() || this.stillSteps >= STILL_STEPS
  }

  private fly(seconds: number, probe: SurfaceProbe | undefined, events: ExplosiveEvent[]): void {
    if (seconds <= 0 || !this.moves()) {
      this.clock += Math.max(0, seconds)
      return
    }
    const start = this.position
    const push = this.airAndMotor(seconds)
    this.velocity = [this.velocity[0] + push[0], this.velocity[1] + push[1] - this.rules.gravity * seconds, this.velocity[2] + push[2]]
    const next: Vec3 = [this.position[0] + this.velocity[0] * seconds, this.position[1] + this.velocity[1] * seconds, this.position[2] + this.velocity[2] * seconds]
    const hit = probe?.(this.position, next) ?? null
    const target = hit ? hit.point : next
    const moved = distance(this.position, target)
    const planned = distance(this.position, next)
    this.flown += moved
    this.position = [target[0], target[1], target[2]]
    const hitAt = this.clock + (hit && planned > EPS ? seconds * Math.min(1, moved / planned) : seconds)
    this.clock += seconds
    if (length(this.velocity) > EPS) this.facing = normalize(this.velocity)
    this.stillSteps = distance(start, this.position) < this.rules.restSpeed * STILL_SHARE * seconds ? this.stillSteps + 1 : 0
    this.checkArmed(events)
    if (hit) this.onImpact(hit, hitAt, events)
  }

  /** What the air and a burning sustainer motor change of the velocity over the next `seconds`: drag against the flight, thrust along it for the part of the step it burns. */
  private airAndMotor(seconds: number): Vec3 {
    const speed = length(this.velocity)
    const flight = this.explosive.flight
    const motor = flight?.motor
    const burning = motor ? Math.max(0, Math.min(this.clock + seconds, motor.ignition + motor.burn) - Math.max(this.clock, motor.ignition)) : 0
    const thrust = flight && motor ? (motor.thrust / flight.mass) * burning : 0
    const change = thrust - this.dragPerMass * speed * speed * seconds
    // the air never turns a round back on itself within one step: at most it stops it
    const along = Math.max(-speed, change) / speed
    return [this.velocity[0] * along, this.velocity[1] * along, this.velocity[2] * along]
  }

  private checkArmed(events: ExplosiveEvent[]): void {
    if (this.isArmed || this.flown < this.armDistance) return
    this.isArmed = true
    events.push({ type: 'armed', at: this.clock, distance: this.flown })
  }

  private onImpact(hit: NonNullable<ReturnType<SurfaceProbe>>, at: number, events: ExplosiveEvent[]): void {
    events.push({ type: 'impact', at, point: hit.point, armed: this.isArmed })
    if (this.triggers.has('impact')) {
      if (this.isArmed || this.rules.unarmedImpact !== 'dud') events.push(this.detonate('impact', at))
      else {
        this.isDone = true
        this.isDud = true
        events.push({ type: 'dud', at, point: hit.point })
      }
      return
    }
    this.velocity = bounce(this.velocity, hit.normal, hit.ground ?? hit.normal[1] > 0.7, this.rules)
  }

  private detonate(cause: ExplosiveTrigger, at = this.clock): ExplosiveEvent {
    this.isDone = true
    const def = this.explosive
    const detonation: Detonation = {
      explosive: def.id,
      cause,
      point: [this.position[0], this.position[1], this.position[2]],
      direction: this.facing,
      at,
      energy: def.energy,
      ...(def.tnt !== undefined ? { tnt: def.tnt } : {}),
      ...(def.casing ? { casing: def.casing } : {}),
      lethalRadius: def.lethalRadius,
      injuryRadius: def.injuryRadius,
      noise: def.noise,
      destructionLevel: def.destructionLevel,
      ...(def.cone ? { cone: def.cone } : {}),
      ...(def.stunSeconds !== undefined ? { stunSeconds: def.stunSeconds } : {}),
      ...(def.fire ? { fire: def.fire } : {}),
      ...(def.smoke ? { smoke: def.smoke } : {}),
    }
    return { type: 'detonate', at, detonation }
  }
}

/** The body of the explosive a `throw` or `place` use carries; undefined for any other use or an unknown explosive id. */
export const createExplosiveBody = (use: Use, explosives: ReadonlyMap<ExplosiveId, ExplosiveDef>, rules: WeaponRules['explosives']): ExplosiveBody | undefined => {
  if (use.kind === 'throw' && use.explosive !== undefined) {
    const explosive = explosives.get(use.explosive)
    if (!explosive) return undefined
    return new ExplosiveBody({
      explosive,
      origin: use.origin,
      velocity: use.velocity,
      triggers: [use.trigger ?? (use.fuse > 0 ? 'timer' : 'impact')],
      fuse: use.fuse,
      ...(use.armDistance !== undefined ? { armDistance: use.armDistance } : {}),
      rules,
    })
  }
  if (use.kind !== 'place') return undefined
  const explosive = explosives.get(use.explosive)
  if (!explosive) return undefined
  return new ExplosiveBody({ explosive, origin: use.origin, direction: use.direction, triggers: use.triggers, ...(use.fuse !== undefined ? { fuse: use.fuse } : {}), rules })
}
