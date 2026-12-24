import { isPhysicsServices } from '@adatechnology/game-physics'

import type { THREE_NS, Three } from '../three'

const GRAVITY = 9.81
/** What a loaded handgun weighs when the host says nothing of it, kg; steel and polymer on concrete. */
const MASS = 1
const MATERIAL = { frictionStatic: 0.55, frictionDynamic: 0.45, restitution: 0.12 } as const
/** Without the host's physics it lies on its side this high off the floor, metres. */
const LIES_AT = 0.018
/** A landing slower than this is not heard, metres a second. */
const LOUD_FROM = 0.6
const DAMPING = { linear: 0.05, angular: 0.6 } as const

export type LooseGun = {
  readonly root: THREE_NS.Object3D
  /** It has stopped. */
  readonly still: boolean
  update(dt: number): void
  dispose(): void
}

/** A gun out of anyone's hands: a body of the host's physics (its own fall, on a level floor, without any), as big as the gun is. `model` is its own and goes with it. */
export const createLooseGun = (options: { readonly THREE: Three; readonly model: THREE_NS.Object3D; readonly parent: THREE_NS.Object3D; readonly physics?: unknown; readonly at: THREE_NS.Vector3; readonly turned: THREE_NS.Quaternion; readonly velocity: THREE_NS.Vector3; readonly spin: THREE_NS.Vector3; readonly mass?: number; /** It hit the ground. */ readonly onLanded?: () => void; readonly groundAt: (x: number, z: number) => number }): LooseGun => {
  const { THREE, model, parent, at, turned, groundAt } = options
  const root = new THREE.Group()
  root.name = 'loose-gun'
  model.position.set(0, 0, 0)
  model.quaternion.identity()
  model.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model)
  const middle = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5)
  // the body turns about its middle, and the model hangs from it there
  model.position.copy(middle).negate()
  root.add(model)
  root.position.copy(middle).applyQuaternion(turned).add(at)
  root.quaternion.copy(turned)
  parent.add(root)
  const world = isPhysicsServices(options.physics) ? options.physics.world : null
  const velocity = options.velocity.clone(), spin = options.spin.clone()
  const body = world?.createBody({
    shape: { kind: 'box', half: half.toArray() as [number, number, number] },
    motion: 'dynamic',
    position: root.position.toArray() as [number, number, number],
    rotation: turned.toArray() as [number, number, number, number],
    mass: options.mass ?? MASS,
    material: MATERIAL,
    linearDamping: DAMPING.linear,
    angularDamping: DAMPING.angular,
    continuous: true,
    user: 0,
    linearVelocity: velocity.toArray() as [number, number, number],
    angularVelocity: spin.toArray() as [number, number, number],
  }) ?? null
  const pose = new Float64Array(7)
  const step = new THREE.Quaternion(), axis = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  let still = false
  /** Down speed of the last step, metres a second. */
  let falling = 0
  const landed = (speed: number): void => {
    if (falling > LOUD_FROM && speed < falling / 2) options.onLanded?.()
    falling = speed
  }
  return {
    root,
    get still() {
      return still
    },
    update(dt) {
      if (world && body !== null) {
        if (!world.has(body)) return
        still = world.isSleeping(body)
        world.readPose(body, pose, 0)
        if (dt > 0) landed((root.position.y - pose[1]!) / dt)
        root.position.fromArray(pose, 0)
        root.quaternion.fromArray(pose, 3)
        return
      }
      if (still) return
      velocity.y -= GRAVITY * dt
      falling = -velocity.y
      root.position.addScaledVector(velocity, dt)
      const rate = spin.length()
      if (rate > 0) root.quaternion.premultiply(step.setFromAxisAngle(axis.copy(spin).divideScalar(rate), rate * dt))
      const floor = groundAt(root.position.x, root.position.z) + LIES_AT
      if (root.position.y > floor) return
      root.position.y = floor
      still = true
      landed(0)
      // on the side it fell on
      side.set(0, 0, 1).applyQuaternion(root.quaternion)
      root.quaternion.premultiply(step.setFromUnitVectors(side, axis.copy(up).multiplyScalar(side.y < 0 ? -1 : 1)))
    },
    dispose() {
      if (world && body !== null && world.has(body)) world.removeBody(body)
      root.removeFromParent()
    },
  }
}
