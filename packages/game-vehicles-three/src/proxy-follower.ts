import type { ProxyBox } from '@adatechnology/game-contracts'
import type { BodyId, PhysicsLoop, SeamWorld, ShapeDesc, Vec3 } from '@adatechnology/game-physics'

/**
 * The stand-in boxes of a vehicle the engine moves (`DestructibleImpl.proxy`), as a body of layer `vehicleProxy` that follows the hull: what flies off a blast and the parts
 * that came off meet these few boxes, never the hull's hundreds of pieces (`LAYER_PAIRS`). The hull is left as it is. The body weighs what the hull weighs and is driven by
 * velocity, not moved as a kinematic one: a kinematic body gives way to nothing, so a piece caught between it and the ground was thrown out at 10 m/s as the car settled.
 */
export interface ProxyFollower {
  /** The body, once the vehicle has a proxy. */
  id(): BodyId | undefined
  /** Takes the body out of the world and stops following the loop. */
  dispose(): void
}

export interface ProxyFollowerOptions {
  readonly world: SeamWorld
  readonly loop: PhysicsLoop
  /** The hull the boxes follow: its frame is the one the boxes are in. */
  readonly chassis: BodyId
  /** The boxes in the hull's frame: the same array while they stand as before in it (`DestructibleImpl.proxy`). */
  readonly boxes: () => readonly ProxyBox[] | undefined
}

const STILL: Vec3 = [0, 0, 0]
/** How near (m) the boxes stand to where the hull has them for it to count as the same pose. */
const ON = 1e-4

/**
 * How fast (m/s, rad/s) the boxes make up for being held back by a piece they could not push, on top of the hull's own speed: about what gravity gives in one step (g h),
 * so a piece under them takes no more than the hull's weight; the turn no faster than that at the end of a car (0.15 m/s at 2.5 m).
 */
const CATCH_UP = 0.15
const CATCH_UP_TURN = 0.06
/** How much (m/s) a step may change the velocity the boxes were given before it counts as something holding them back. */
const HELD = 0.05
/** How far (m) off the hull a free step leaves the boxes at most (the guess of a turning hull's path): further, something held them. */
const DRIFT = 0.02

const addCapped = (to: [number, number, number], add: readonly number[], cap: number): void => {
  const length = Math.hypot(add[0]!, add[1]!, add[2]!)
  const scale = length > cap ? cap / length : 1
  to[0] += add[0]! * scale
  to[1] += add[1]! * scale
  to[2] += add[2]! * scale
}

const isSame = (a: Float64Array, b: Float64Array): boolean => {
  for (let k = 0; k < 7; k++) if (a[k] !== b[k]) return false
  return true
}

const isOn = (a: Float64Array, b: Float64Array): boolean =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < ON && Math.abs(a[3]! * b[3]! + a[4]! * b[4]! + a[5]! * b[5]! + a[6]! * b[6]!) > 1 - 1e-6

const shapeOf = (boxes: readonly ProxyBox[]): ShapeDesc => ({
  kind: 'compound',
  children: boxes.map((box) => ({ shape: { kind: 'box', half: box.half }, position: box.center, rotation: box.rotation })),
})

/**
 * Where the hull will be after one more step like the last, written into `next`: its origin moved as it moved in the last step, its rotation turned by the last step's turn
 * (q_next = q_now q_last^-1 q_now). From the poses alone, so it is the origin's own motion, wherever the centre of mass is.
 */
const extrapolate = (last: Float64Array, now: Float64Array, next: Float64Array): void => {
  next[0] = 2 * now[0]! - last[0]!
  next[1] = 2 * now[1]! - last[1]!
  next[2] = 2 * now[2]! - last[2]!
  // the turn of the last step, d = q_now conj(q_last), then applied again: d q_now
  const ax = now[3]!, ay = now[4]!, az = now[5]!, aw = now[6]!
  const bx = -last[3]!, by = -last[4]!, bz = -last[5]!, bw = last[6]!
  const dx = aw * bx + ax * bw + ay * bz - az * by
  const dy = aw * by - ax * bz + ay * bw + az * bx
  const dz = aw * bz + ax * by - ay * bx + az * bw
  const dw = aw * bw - ax * bx - ay * by - az * bz
  const nx = dw * ax + dx * aw + dy * az - dz * ay
  const ny = dw * ay - dx * az + dy * aw + dz * ax
  const nz = dw * az + dx * ay - dy * ax + dz * aw
  const nw = dw * aw - dx * ax - dy * ay - dz * az
  const length = Math.hypot(nx, ny, nz, nw) || 1
  next[3] = nx / length
  next[4] = ny / length
  next[5] = nz / length
  next[6] = nw / length
}

/**
 * The velocity that takes a body from `from` to `to` in `h` seconds (its origin is its centre of mass), written into `linear` and `angular`.
 */
const velocityBetween = (from: Float64Array, to: Float64Array, h: number, linear: [number, number, number], angular: [number, number, number]): void => {
  linear[0] = (to[0]! - from[0]!) / h
  linear[1] = (to[1]! - from[1]!) / h
  linear[2] = (to[2]! - from[2]!) / h
  // the turn from one to the other, d = q_to conj(q_from), the short way round, as an axis times its angle
  const ax = to[3]!, ay = to[4]!, az = to[5]!, aw = to[6]!
  const bx = -from[3]!, by = -from[4]!, bz = -from[5]!, bw = from[6]!
  let dx = aw * bx + ax * bw + ay * bz - az * by
  let dy = aw * by - ax * bz + ay * bw + az * bx
  let dz = aw * bz + ax * by - ay * bx + az * bw
  let dw = aw * bw - ax * bx - ay * by - az * bz
  if (dw < 0) {
    dx = -dx
    dy = -dy
    dz = -dz
    dw = -dw
  }
  const sine = Math.hypot(dx, dy, dz)
  const rate = sine < 1e-12 ? 2 / h : (2 * Math.atan2(sine, dw)) / (sine * h)
  angular[0] = dx * rate
  angular[1] = dy * rate
  angular[2] = dz * rate
}

/**
 * The boxes follow the hull step by step: before each fixed step the body is given the velocity that takes it where the hull will be at the step's end (one more step like
 * the last), so it meets what it meets with the hull's own speed and mass; a piece it cannot push holds it back for that step, and the next one takes it to the hull again.
 * While the hull sleeps the boxes stand still on it. New boxes (a rollover, a lost wheel) give the body a new shape.
 */
export const createProxyFollower = ({ world, loop, chassis, boxes }: ProxyFollowerOptions): ProxyFollower => {
  const pose = new Float64Array(7)
  /** The hull's pose at the start of the last step, and at which step: a pose from further back is no measure of its speed. */
  const last = new Float64Array(7)
  let lastStep = -2
  let step = 0
  const next = new Float64Array(7)
  const current = new Float64Array(7)
  const linear: [number, number, number] = [0, 0, 0]
  const angular: [number, number, number] = [0, 0, 0]
  const lag: [number, number, number] = [0, 0, 0]
  const lagTurn: [number, number, number] = [0, 0, 0]
  /** The velocity the boxes were given for the last step, and what it came out as: a contact that held them back changed it. */
  const commanded = new Float64Array(6)
  const moved = new Float64Array(6)
  const wasHeld = (id: BodyId): boolean => {
    world.readVelocity(id, moved, 0)
    return Math.hypot(moved[0]! - commanded[0]!, moved[1]! - commanded[1]!, moved[2]! - commanded[2]!) > HELD
  }
  const drive = (id: BodyId): void => {
    commanded[0] = linear[0]
    commanded[1] = linear[1]
    commanded[2] = linear[2]
    world.setVelocity(id, linear, angular)
  }
  let body: BodyId | undefined
  let shaped: readonly ProxyBox[] | undefined
  let isResting = false
  let wasFresh = true

  const reshape = (): void => {
    const now = boxes()
    if (now === shaped) return
    shaped = now
    if (!now || now.length === 0) {
      if (body !== undefined) world.removeBody(body)
      body = undefined
      return
    }
    if (body !== undefined) return world.setShape(body, shapeOf(now))
    world.readPose(chassis, pose, 0)
    body = world.createBody({
      shape: shapeOf(now), motion: 'dynamic', mass: world.massOf(chassis), centreAtOrigin: true, gravityFactor: 0, linearDamping: 0, angularDamping: 0, layer: 'vehicleProxy', user: 0,
      position: [pose[0]!, pose[1]!, pose[2]!], rotation: [pose[3]!, pose[4]!, pose[5]!, pose[6]!],
    })
  }

  const stop = loop.add({
    beforeStep: (h) => {
      step++
      if (!world.has(chassis)) return
      reshape()
      if (body === undefined) return
      world.readPose(chassis, pose, 0)
      if (world.isSleeping(chassis)) {
        lastStep = -2
        // a hull put somewhere else while it sleeps (a reset) takes its boxes along at once, and so does one that stops with nothing holding its boxes back; boxes held off it by a
        // piece go back to it slowly, never snapped into the piece
        const isSamePose = isSame(pose, last)
        if (isResting && isSamePose && world.isSleeping(body)) return
        const isTeleported = isResting && !isSamePose
        isResting = true
        last.set(pose)
        world.readPose(body, current, 0)
        if (isTeleported || isOn(current, pose) || !wasHeld(body)) {
          world.setPose(body, [pose[0]!, pose[1]!, pose[2]!], [pose[3]!, pose[4]!, pose[5]!, pose[6]!], false)
          world.setVelocity(body, STILL, STILL)
          commanded.fill(0)
          world.sleep(body)
          return
        }
        velocityBetween(current, pose, h, lag, lagTurn)
        linear.fill(0)
        angular.fill(0)
        addCapped(linear, lag, CATCH_UP)
        addCapped(angular, lagTurn, CATCH_UP_TURN)
        drive(body)
        return
      }
      isResting = false
      // one step like the last: the first step after a rest (or a new body) has no last step, so the boxes go where the hull is
      const isFresh = lastStep !== step - 1
      if (isFresh) next.set(pose)
      else extrapolate(last, pose, next)
      last.set(pose)
      lastStep = step
      // the hull's own step, and the way back to it from where the boxes are: all of it when nothing held them in the last step (the step guessed a turning hull's path a little
      // wrong), no faster than `CATCH_UP` when something did (a piece the boxes could not push is not hit harder later)
      velocityBetween(pose, next, h, linear, angular)
      world.readPose(body, current, 0)
      velocityBetween(current, pose, h, lag, lagTurn)
      // held in the last step, or further off the hull than a step's guess leaves them (past the step after a fresh start, which had no guess): a piece is holding
      // them, even one that gives way slowly
      const isHeld = wasHeld(body) || (!wasFresh && Math.hypot(lag[0], lag[1], lag[2]) * h > DRIFT)
      wasFresh = isFresh
      addCapped(linear, lag, isHeld ? CATCH_UP : Infinity)
      addCapped(angular, lagTurn, isHeld ? CATCH_UP_TURN : Infinity)
      if (world.isSleeping(body)) world.wake(body)
      drive(body)
    },
  }, 'actors')

  return {
    id: () => body,
    dispose: () => {
      stop()
      if (body !== undefined && world.has(body)) world.removeBody(body)
      body = undefined
    },
  }
}
