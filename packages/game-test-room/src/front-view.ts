/**
 * The player's body seen from its front: the camera goes round it with the mouse while the body keeps facing, aiming and doing what it did (the walk, the shots and every key stay its
 * own). Only the drawing's camera moves, as over the shoulder.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'

/** Radians a pixel of the mouse turns the camera round the body. */
const TURN = 0.0042
/** How far the camera is and the height it looks at, as shares of the height of the eyes. */
const FAR = 1.35, LOOKS_AT = 0.8
const LOWEST = -0.35, HIGHEST = 1.2
/** Off the middle of the body at first, so a gun held out does not hide the face, radians. */
const ASIDE = 0.45
const NEAREST = 0.5, MARGIN = 0.15

export type FrontView = {
  on: boolean
  /** Takes a move of the mouse; false when the view is not this one. */
  turn(dx: number, dy: number): boolean
  /** The next view of the key: the eyes, over the shoulder, from the front. */
  next(mode: 'first' | 'third', set: (mode: 'first' | 'third') => void, crosshair: (share: number) => void): void
  /** Puts the camera where it looks at the body from: the feet, the height of the eyes over them and the way the body faces. */
  place(camera: THREE_NS.Object3D, feet: Vec3, eyes: number, yaw: number): void
}

export const createFrontView = (THREE: typeof THREE_NS, ray: (origin: Vec3, direction: Vec3, max: number) => { readonly distance: number } | null): FrontView => {
  const middle = new THREE.Vector3(), way = new THREE.Vector3()
  let on = false, around = ASIDE, up = 0.1
  const view: FrontView = {
    get on() {
      return on
    },
    set on(next) {
      if (next && !on) {
        around = ASIDE
        up = 0.1
      }
      on = next
    },
    turn(dx, dy) {
      if (!on) return false
      around -= dx * TURN
      up = Math.max(LOWEST, Math.min(HIGHEST, up + dy * TURN))
      return true
    },
    next(mode, set, crosshair) {
      if (mode === 'first') return set('third')
      view.on = !on
      crosshair(on ? 0 : 1)
      if (!on) set('first')
    },
    place(camera, feet, eyes, yaw) {
      middle.set(feet[0], feet[1] + eyes * LOOKS_AT, feet[2])
      const at = yaw + around
      way.set(-Math.sin(at) * Math.cos(up), Math.sin(up), -Math.cos(at) * Math.cos(up))
      const wall = ray([middle.x, middle.y, middle.z], [way.x, way.y, way.z], eyes * FAR + MARGIN)
      camera.position.copy(middle).addScaledVector(way, Math.max(NEAREST, Math.min(eyes * FAR, (wall?.distance ?? Infinity) - MARGIN)))
      camera.position.y = Math.max(feet[1] + MARGIN, camera.position.y)
      camera.lookAt(middle)
      camera.updateMatrixWorld(true)
    },
  }
  return view
}

export type DrawnViewOptions<TBlocked> = {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.Object3D
  readonly player: { readonly drawnX: number; readonly drawnFeet: number; readonly drawnZ: number; readonly yaw: number }
  readonly front: FrontView
  /** The body is seen from outside. */
  active(): boolean
  /** Where the camera over the shoulder is. */
  shoulder(): Vec3
  /** How far down the camera looks along its boom at a seated or fallen body; null, as the player does. */
  boom(): number | null
  /** What stands between the gun and the aim, seen from the eyes at `home`. */
  blocked(home: THREE_NS.Vector3): TBlocked | null
  tell(blocked: TBlocked | null): void
}

/** Moves the camera to where the frame is drawn from (the eyes, over the shoulder, from the front), and answers the function that puts it back at the eyes. */
export const createDrawnView = <TBlocked>({ THREE, camera, player, front, active, shoulder, boom, blocked, tell }: DrawnViewOptions<TBlocked>): (() => () => void) => {
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), home = new THREE.Vector3(), turn = new THREE.Quaternion()
  const stay = (): void => undefined
  const back = (): void => {
    camera.position.copy(home)
    camera.quaternion.copy(turn)
    camera.updateMatrixWorld(true)
  }
  return () => {
    if (!active()) {
      tell(null)
      return stay
    }
    home.copy(camera.position)
    turn.copy(camera.quaternion)
    if (front.on) {
      front.place(camera, [player.drawnX, player.drawnFeet, player.drawnZ], home.y - player.drawnFeet, player.yaw)
      tell(null)
      return back
    }
    const at = shoulder(), down = boom()
    camera.position.set(at[0], at[1], at[2])
    if (down !== null) camera.quaternion.setFromEuler(euler.set(down, player.yaw, 0, 'YXZ'))
    camera.updateMatrixWorld(true)
    tell(blocked(home))
    return back
  }
}
