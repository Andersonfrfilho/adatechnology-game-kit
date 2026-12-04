import type { ProxyBox } from '@adatechnology/game-contracts'
import type { BodyId, PhysicsLoop, SeamWorld, ShapeDesc, Vec3 } from '@adatechnology/game-physics'

/**
 * The stand-in boxes of a vehicle the engine moves (`DestructibleImpl.proxy`), as a kinematic body of layer `vehicleProxy` that follows the hull: what flies off a blast and
 * the parts that came off meet these few boxes, never the hull's hundreds of pieces (`LAYER_PAIRS`). The hull is left as it is.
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
 * The boxes follow the hull step by step: before each fixed step the body is sent where the hull will be at its end (one more step like the last), so it pushes what it
 * meets with the hull's own speed. While the hull sleeps the boxes stand still on it. New boxes (a rollover, a lost wheel) give the body a new shape.
 */
export const createProxyFollower = ({ world, loop, chassis, boxes }: ProxyFollowerOptions): ProxyFollower => {
  const pose = new Float64Array(7)
  /** The hull's pose at the start of the last step, and at which step: a pose from further back is no measure of its speed. */
  const last = new Float64Array(7)
  let lastStep = -2
  let step = 0
  const next = new Float64Array(7)
  let body: BodyId | undefined
  let shaped: readonly ProxyBox[] | undefined
  let isResting = false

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
    body = world.createBody({ shape: shapeOf(now), motion: 'kinematic', layer: 'vehicleProxy', user: 0, position: [pose[0]!, pose[1]!, pose[2]!], rotation: [pose[3]!, pose[4]!, pose[5]!, pose[6]!] })
  }

  const stop = loop.add({
    beforeStep: (h) => {
      step++
      if (!world.has(chassis)) return
      reshape()
      if (body === undefined) return
      world.readPose(chassis, pose, 0)
      if (world.isSleeping(chassis)) {
        // a hull put somewhere else while it sleeps (a reset) takes its boxes along
        if (isResting && pose.every((value, k) => value === last[k])) return
        isResting = true
        last.set(pose)
        lastStep = -2
        world.setPose(body, [pose[0]!, pose[1]!, pose[2]!], [pose[3]!, pose[4]!, pose[5]!, pose[6]!], false)
        world.setVelocity(body, STILL, STILL)
        return
      }
      isResting = false
      // one step like the last: the first step after a rest (or a new body) has no last step, so the boxes go where the hull is
      if (lastStep === step - 1) extrapolate(last, pose, next)
      else next.set(pose)
      last.set(pose)
      lastStep = step
      world.moveKinematic(body, [next[0]!, next[1]!, next[2]!], [next[3]!, next[4]!, next[5]!, next[6]!], h)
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
