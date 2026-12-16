/**
 * Swimming, as a body does it in water deeper than its chest (a pool, a pond): it leaves the floor and floats with the head out, strokes where it is told (a crawl
 * when it moves, floating when it does not), dives when it is told to go down and comes back up when let go (the air in the lungs lifts it). Under water the
 * breath runs out, and then the body drowns a little every second until the head is out again. The floating is the physics world's: while it swims the body is a
 * dynamic sphere of its own volume in the host's world, the water's buoyancy and drag hold it (`applyBuoyancy` each fixed step) and the strokes, the dive and the
 * kick up set its speed; the host hands in the water under the body (its level and its floor, as the terrain's `waterAt` gives them) and places the drawn body
 * where each step says. Climbing out (the pool ladder, the edge) is another mechanic that starts from where this one leaves the body.
 */
import type { Vec3 } from '@adatechnology/game-contracts'
import type { BodyId, FluidDesc, PhysicsServices, Quat } from '@adatechnology/game-physics'

import { PLAYER_MASS_KG } from './physics-controller'

/** `wade` the feet are on the floor (no water, or not deep enough to swim); `surface` it floats with the head out; `under` the head is under water. */
export type SwimMode = 'wade' | 'surface' | 'under'

export interface SwimRules {
  /** Water this deep over the feet, as a share of the eye height, lifts the body off the floor (the chest). */
  readonly chestShare: number
  /** How high the eyes float over the water at rest. */
  readonly eyeAbove: number
  /** How far under the eyes a swimming body reaches: it lies in the water, so the floor stops it this far under the eyes, not at the feet of a body standing. */
  readonly reachUnderEyes: number
  /** Metres a second stroking at the surface (a crawl), and under water. */
  readonly surfaceSpeed: number
  readonly underSpeed: number
  /** Metres a second going down when told to (kicking down), and up when told to. */
  readonly diveSpeed: number
  readonly climbSpeed: number
  /** Seconds of breath a body holds under water, and seconds to fill it again with the head out. */
  readonly breathSeconds: number
  readonly refillSeconds: number
  /** Health lost each second a body is under water with no breath left. */
  readonly drownPerSecond: number
  /** Metres swum by one stroke of the arms (the arms and legs move by it). */
  readonly strokeLength: number
  /** The body's mass (kg): with `bodyDensity` it is the volume of the sphere that floats in its place. */
  readonly mass: number
  /** The body's density with the lungs full (kg/m^3), and the water's: their ratio is the share of the body under the water at rest. */
  readonly bodyDensity: number
  readonly waterDensity: number
  /** The water's drag on the body (the drag coefficient of a sphere): what slows the body that rises let go under water. */
  readonly dragCoefficient: number
  /** How a body treading water holds its height at the surface: the damping ratio of its bobbing (1, critical: it comes to rest at the floating height without bobbing). */
  readonly treadDampingRatio: number
}

/**
 * A grown body in still water: it floats with the eyes a hand out of the water (the mouth at it), crawls at about a metre a second and holds its breath half a minute.
 * A body is about 985 kg/m^3 with the lungs full (hydrostatic weighing: about 1010 at residual volume, under fresh water's 1000 once the lungs fill), so it floats
 * with almost all of it under; the water drags it as a smooth sphere does (C_d 0.47 at Re 10^4-10^5).
 */
export const SWIM_DEFAULTS: SwimRules = {
  chestShare: 0.72,
  eyeAbove: 0.15,
  reachUnderEyes: 0.45,
  surfaceSpeed: 1.1,
  underSpeed: 0.9,
  diveSpeed: 0.9,
  climbSpeed: 1.1,
  breathSeconds: 30,
  refillSeconds: 4,
  drownPerSecond: 8,
  strokeLength: 1.3,
  mass: PLAYER_MASS_KG,
  bodyDensity: 985,
  waterDensity: 1000,
  dragCoefficient: 0.47,
  treadDampingRatio: 1,
}

/** The water under the body: the height of its top and of its floor there. */
export interface SwimWater {
  readonly level: number
  readonly floor: number
}

export interface SwimInput {
  /** Where the host has the feet now: a wading body is walked by the host and swimming starts from there; swimming, the world moves it, and feet put elsewhere across the water than the last step left them (a teleport) take the float body there. */
  readonly feet: Vec3
  /** Where to swim on the water, a vector of length 0 to 1 in world `[x, z]`. */
  readonly wish: readonly [number, number]
  /** Go up (a jump key), go down (a crouch key). */
  readonly up: boolean
  readonly down: boolean
}

export interface SwimStep {
  readonly mode: SwimMode
  /** Where the body's feet point is now: the eyes are `eyeHeight` over it, as on land (the body is placed by it), though the swimming body lies in the water. */
  readonly feet: Vec3
  /** The body's speed: across the water and up or down (metres a second). */
  readonly velocity: Vec3
  /** The eyes are under the water's top. */
  readonly eyesUnder: boolean
  /** The breath left, 0 to 1. */
  readonly breath: number
  /** Health lost in this step (drowning), 0 while there is breath or the head is out. */
  readonly drowning: number
  /** Strokes swum so far, with the fraction of the next: the arms and legs move by it; it stays put while the body floats still. */
  readonly stroke: number
}

export interface SwimParams {
  /** Where the feet are when the body comes to the water. */
  readonly from: Vec3
  /** The height of the eyes over the feet. */
  readonly eyeHeight: number
  readonly rules?: Partial<SwimRules>
}

export interface Swim {
  /** Once a frame, `dt` seconds after the last: reads the body the world moved in the frame's fixed steps and hands it the water and the input for the next ones. */
  step(dt: number, water: SwimWater | null, input: SwimInput): SwimStep
  readonly state: SwimStep
  /** The body floats or is under water (the host's walk and gravity hold off while it does). */
  readonly swimming: boolean
  /** The float body in the world while the body swims, null on the feet: a body the player owns, which its own queries leave out. */
  readonly body: BodyId | null
  /** Takes the body out of the world and stops following the loop. */
  dispose(): void
}

/** The physics a swimmer floats in: the host's loop and its world. */
export type SwimServices = Pick<PhysicsServices, 'loop' | 'world'>

/** Standard gravity (m/s^2): the bobbing's frequency only, the world's own gravity pulls the body. */
const STANDARD_GRAVITY = 9.81
const UP: Vec3 = [0, 1, 0]
const STILL: Vec3 = [0, 0, 0]
const UPRIGHT: Quat = [0, 0, 0, 1]

/** The sphere that floats in the body's place, and where it sits on the body. */
interface FloatBody {
  readonly radius: number
  /** Its centre over the feet: placed so that at rest, its share under the water, the eyes are `eyeAbove` over the water. */
  readonly centreOverFeet: number
  /** `FluidDesc.buoyancy`: the water's density over the body's. */
  readonly buoyancy: number
  /** `FluidDesc.linearDrag`: the engine takes the area the body's bounding box shows the flow, (2R)^2 for a sphere, so the sphere's C_d on its own disc (pi R^2) is scaled by pi / 4. */
  readonly drag: number
  /** The damping rate (1/s) of a body treading water: `treadDampingRatio` times critical for the bobbing on the sphere's waterline at rest. */
  readonly treadDamping: number
}

/** The depth (m) a sphere of `radius` sinks to with this share of its volume under: the spherical cap h^2 (3R - h) / (4R^3) = share, by halving. */
const capDepth = (radius: number, share: number): number => {
  let low = 0
  let high = 2
  for (let i = 0; i < 48; i++) {
    const x = (low + high) / 2
    if ((x * x * (3 - x)) / 4 < share) low = x
    else high = x
  }
  return ((low + high) / 2) * radius
}

const floatBodyOf = (eyeHeight: number, r: SwimRules): FloatBody => {
  const radius = Math.cbrt((3 * r.mass) / (4 * Math.PI * r.bodyDensity))
  const depth = capDepth(radius, Math.min(1, r.bodyDensity / r.waterDensity))
  // at rest the centre is (depth - radius) under the water and the eyes eyeAbove over it
  const centreUnderEyes = r.eyeAbove + depth - radius
  const waterline = Math.PI * (radius * radius - (depth - radius) * (depth - radius))
  const bob = Math.sqrt((r.waterDensity * STANDARD_GRAVITY * waterline) / r.mass)
  return { radius, centreOverFeet: eyeHeight - centreUnderEyes, buoyancy: r.waterDensity / r.bodyDensity, drag: (r.dragCoefficient * Math.PI) / 4, treadDamping: 2 * r.treadDampingRatio * bob }
}

/** Whether water this deep over the floor lifts a body of these eyes off it. Pure. */
export function deepEnoughToSwim(water: SwimWater | null, eyeHeight: number, rules?: Partial<SwimRules>): boolean {
  const r = { ...SWIM_DEFAULTS, ...rules }
  return water !== null && water.level - water.floor >= eyeHeight * r.chestShare
}

/** A body that may swim: it wades on its feet until the water is deep enough, and swims from then on as a float body in `physics`' world. */
export function createSwim(physics: SwimServices, { from, eyeHeight, rules }: SwimParams): Swim {
  const { loop, world } = physics
  const r = { ...SWIM_DEFAULTS, ...rules }
  const float = floatBodyOf(eyeHeight, r)
  const feet: [number, number, number] = [from[0], from[1], from[2]]
  const velocity: [number, number, number] = [0, 0, 0]
  const pose = new Float64Array(7)
  const speed = new Float64Array(6)
  const place: [number, number, number] = [0, 0, 0]
  const surface: [number, number, number] = [0, 0, 0]
  const tread: [number, number, number] = [0, 0, 0]
  const fluid: FluidDesc = { surface, normal: UP, buoyancy: float.buoyancy, linearDrag: float.drag, angularDrag: float.drag }
  let body: BodyId | null = null
  let mode: SwimMode = 'wade'
  let wishX = 0
  let wishZ = 0
  let up = false
  let down = false
  let breath = r.breathSeconds
  let stroke = 0
  let state: SwimStep = { mode, feet: [...feet], velocity: [0, 0, 0], eyesUnder: false, breath: 1, drowning: 0, stroke }

  // each fixed step: the water holds the body (its buoyancy and drag), and the strokes, the dive and the kick up set its speed
  const stopPhase = loop.add(
    {
      beforeStep: (h) => {
        if (body === null) return
        world.readPose(body, pose, 0)
        surface[0] = pose[0] as number
        surface[2] = pose[2] as number
        // the body's rise or fall before this step's lift (gravity takes the lift's share of the weight back in the step itself)
        world.readVelocity(body, speed, 0)
        const heave = speed[1] as number
        const wet = world.applyBuoyancy(body, fluid)
        world.readVelocity(body, speed, 0)
        const across = mode === 'under' ? r.underSpeed : r.surfaceSpeed
        place[0] = wishX * across
        place[2] = wishZ * across
        // at the surface the water holds the body, but one gone under (it fell in) swims back up to it; diving it goes down or up as told, let go the water lifts it
        const eyesUnder = (pose[1] as number) + eyeHeight - float.centreOverFeet < surface[1]
        if (mode === 'surface') place[1] = eyesUnder ? r.climbSpeed : (speed[1] as number)
        else place[1] = down && !up ? -r.diveSpeed : up && !down ? r.climbSpeed : (speed[1] as number)
        world.setVelocity(body, place, STILL)
        // treading water with the body through the water's top, the legs hold the height: a force against its rise and fall, for this step; let go under water only
        // the water's drag slows it
        if (wet && mode === 'surface' && Math.abs((pose[1] as number) - surface[1]) < float.radius) {
          tread[1] = -r.mass * float.treadDamping * heave * h
          world.addImpulse(body, tread)
        }
      },
    },
    'actors',
  )

  const enter = (): void => {
    place[0] = feet[0]
    place[1] = feet[1] + float.centreOverFeet
    place[2] = feet[2]
    body = world.createBody({ shape: { kind: 'sphere', radius: float.radius }, motion: 'dynamic', mass: r.mass, position: place, layer: 'character', allowSleep: false, linearDamping: 0, angularDamping: 0, user: -1 })
  }
  const leave = (): void => {
    if (body !== null) world.removeBody(body)
    body = null
  }

  const step = (dt: number, water: SwimWater | null, input: SwimInput): SwimStep => {
    const wishLength = Math.min(1, Math.hypot(input.wish[0], input.wish[1]))
    wishX = wishLength > 0 ? (input.wish[0] / Math.hypot(input.wish[0], input.wish[1])) * wishLength : 0
    wishZ = wishLength > 0 ? (input.wish[1] / Math.hypot(input.wish[0], input.wish[1])) * wishLength : 0
    up = input.up
    down = input.down
    let lastX = feet[0]
    let lastZ = feet[2]
    if (body !== null) {
      // swimming, the world moved the body in the frame's fixed steps
      world.readPose(body, pose, 0)
      if (input.feet[0] !== feet[0] || input.feet[2] !== feet[2]) {
        // the host put the body somewhere else across the water (a teleport, the start of a scenario): the float body goes there at its height, no stroke swum
        place[0] = lastX = pose[0] = input.feet[0]
        place[1] = pose[1] as number
        place[2] = lastZ = pose[2] = input.feet[2]
        world.setPose(body, place, UPRIGHT, true)
      }
      world.readVelocity(body, speed, 0)
      feet[0] = pose[0] as number
      feet[1] = (pose[1] as number) - float.centreOverFeet
      feet[2] = pose[2] as number
      velocity[0] = speed[0] as number
      velocity[1] = speed[1] as number
      velocity[2] = speed[2] as number
    } else {
      // on its feet the host walks the body
      feet[0] = input.feet[0]
      feet[1] = input.feet[1]
      feet[2] = input.feet[2]
    }
    if (!water || !deepEnoughToSwim(water, eyeHeight, r)) {
      // the floor is in reach again (or there is no water): the body stands and the host walks it
      mode = 'wade'
      leave()
      velocity[0] = velocity[1] = velocity[2] = 0
    } else {
      surface[1] = water.level
      if (mode === 'wade') {
        mode = 'surface'
        enter()
      }
      // told to go down the body leaves the surface; let go under water, the air lifts it until the eyes are out and it floats again
      if (input.down && !input.up) mode = 'under'
      else if (mode === 'under' && feet[1] + eyeHeight > water.level) mode = 'surface'
      // never through the floor (the body lies in the water: the floor stops it under the eyes)
      const lowest = water.floor + r.reachUnderEyes - eyeHeight
      if (feet[1] < lowest && body !== null) {
        feet[1] = lowest
        if (velocity[1] < 0) velocity[1] = 0
        place[0] = feet[0]
        place[1] = lowest + float.centreOverFeet
        place[2] = feet[2]
        world.setPose(body, place, UPRIGHT, true)
        world.setVelocity(body, velocity, STILL)
      }
      // the strokes count with the distance the body went across the water
      stroke += Math.hypot(feet[0] - lastX, feet[2] - lastZ) / r.strokeLength
    }
    const eyesUnder = water !== null && mode !== 'wade' && feet[1] + eyeHeight < water.level
    let drowning = 0
    if (eyesUnder) {
      const held = Math.min(breath, dt)
      breath -= held
      drowning = (dt - held) * r.drownPerSecond
    } else {
      breath = Math.min(r.breathSeconds, breath + (dt * r.breathSeconds) / r.refillSeconds)
    }
    state = { mode, feet: [feet[0], feet[1], feet[2]], velocity: [velocity[0], velocity[1], velocity[2]], eyesUnder, breath: breath / r.breathSeconds, drowning, stroke }
    return state
  }

  return {
    step,
    get state() {
      return state
    },
    get swimming() {
      return mode !== 'wade'
    },
    get body() {
      return body
    },
    dispose() {
      stopPhase()
      leave()
    },
  }
}
