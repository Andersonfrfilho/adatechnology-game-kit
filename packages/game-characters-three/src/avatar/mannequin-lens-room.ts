import type { THREE_NS, Three } from '../three'
import type { ArmsAround } from './arms-around'

/**
 * The lens's room in the first person (owner: nothing cut open): the fist of a blow that lands on the face comes to the eye, nearer than the near plane, and showed hollow. While a hand, forearm or foot of another body
 * is about to enter the near pyramid, the view goes back along the look, inside the own head (hidden to these eyes): only the camera moves, the eyes the rules read stay, and the aim's ray is the same one.
 */
export const LENS_ROOM = {
  /** How deep from the lens no part of another body is wanted, metres (the near plane of the room is 0.05). */
  clear: 0.06,
  /** The farthest the view goes back, metres: still inside the head. */
  most: 0.16,
  /** The most it goes back and forth, metres a second. */
  in: 1.2,
  out: 0.3,
  /** Seconds it stays back after the last part that asked for it (or a blow of its own: `step`'s `stays`), and those it takes to gather speed then: the hands of who is hit come and go by the lens, and the view went back and forth with each. */
  stays: 0.2,
  gathers: 0.2,
  /** How far ahead of now, seconds, each part is looked for along the way it goes: the view is there before the fist. */
  lead: 0.1,
  /** In somebody's arms the other's shoulder is against the face all along: the view stands this far back, coming and going this slowly (metres, metres a second), and answers to no hand that goes by. */
  held: 0.13,
  heldRate: 0.3,
} as const

/** Past the side of the near pyramid, or behind the eye, a part asks for less and less over this far, metres. */
const SOFT = 0.08
const BEHIND = 0.06
/** The most a part is taken along its way, metres (a jump is no way). */
const REACH = 0.25
/** What a part's ball is from: a joint (`to` null), or the point `share` of the way from a joint to another; `radius` its flesh about it, metres. */
type Probe = readonly [from: string, to: string | null, share: number, radius: number]
const SIDE: readonly Probe[] = [
  ['elbow', null, 0, 0.04],
  ['elbow', 'wrist', 0.34, 0.035],
  ['elbow', 'wrist', 0.67, 0.03],
  ['wrist', null, 0, 0.045],
  ['middleMCP', null, 0, 0.04],
  ['middlePIP', null, 0, 0.03],
  ['middleDIP', null, 0, 0.012],
  ['thumbCMC', null, 0, 0.045],
  ['thumbIP', null, 0, 0.025],
  ['ankle', null, 0, 0.06],
  ['toe', null, 0, 0.045],
]
const PROBES: readonly Probe[] = (['L', 'R'] as const).flatMap((side) => SIDE.map(([from, to, share, radius]): Probe => [from + side, to === null ? null : to + side, share, radius]))
/** Bodies whose parts are followed for the way they go (the others are read where they are). */
const FOLLOWED = 8

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

export type LensRoom = {
  /**
   * A frame: `eye` (world) the body's eyes, `camera` the view (null: not the first person, it lets go at once), `around` the other bodies near; `held`: in somebody's arms;
   * `stays`: it goes back but not forth (a blow of its own is on).
   */
  step(eye: THREE_NS.Vector3, camera: THREE_NS.Object3D | null, around: ArmsAround | null, dt: number, held?: boolean, stays?: boolean): void
  /** `eye` taken back along the look by what the last `step` came to. */
  pull(eye: THREE_NS.Vector3): THREE_NS.Vector3
}

export const createLensRoom = (THREE: Three): LensRoom => {
  const ahead = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const way = new THREE.Vector3()
  /** Each followed part in the view last frame: across, up, deep; `known` how many bodies it holds. */
  const last = new Float64Array(FOLLOWED * PROBES.length * 3)
  const at = new Float64Array(3)
  const to = new Float64Array(3)
  let known = 0
  let back = 0
  /** Seconds since anything asked for the view to be as far back as it is. */
  let unasked = 0
  /** What the parts on their way asked for last frame: in a blow of its own and already back, the view does not go for one asked for in one frame alone (a hand in guard that starts and stops). */
  let cameLast = 0
  /** How far back the view has to be for a ball of `radius` at (`x`, `y`, `z`) of the view. */
  const asks = (x: number, y: number, z: number, radius: number, halfAcross: number, halfUp: number): number => {
    const deep = LENS_ROOM.clear - (z - radius)
    if (deep <= 0) return 0
    const past = Math.max(Math.abs(x) - radius - halfAcross, Math.abs(y) - radius - halfUp, 0)
    return Math.min(LENS_ROOM.most, deep) * (1 - smooth(past / SOFT)) * (1 - smooth((-z - radius) / BEHIND))
  }
  return {
    step(eye, camera, around, dt, held = false, stays = false) {
      if (!camera || !around) {
        back = 0
        known = 0
        return
      }
      camera.getWorldDirection(ahead)
      if (held) {
        known = 0
        unasked = cameLast = 0
        back = back < LENS_ROOM.held ? Math.min(LENS_ROOM.held, back + LENS_ROOM.heldRate * dt) : Math.max(LENS_ROOM.held, back - LENS_ROOM.out * dt)
        return
      }
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      up.setFromMatrixColumn(camera.matrixWorld, 1)
      const lens = camera as THREE_NS.PerspectiveCamera
      const halfUp = LENS_ROOM.clear * Math.tan(((lens.fov ?? 72) * Math.PI) / 360)
      const halfAcross = halfUp * (lens.aspect ?? 16 / 9)
      let wanted = 0
      let comes = 0
      const count = around.count()
      for (let b = 0; b < count; b++) {
        const body = around.bodies[b]!
        const { skeleton, posed } = body
        const sin = Math.sin(body.yaw), cos = Math.cos(body.yaw)
        for (let k = 0; k < PROBES.length; k++) {
          const probe = PROBES[k]!
          const a = skeleton.index.get(probe[0])
          if (a === undefined) continue
          const z = probe[1] === null ? undefined : skeleton.index.get(probe[1])
          for (let c = 0; c < 3; c++) {
            const from = posed.position[a * 3 + c]!
            at[c] = z === undefined ? from : from + (posed.position[z * 3 + c]! - from) * probe[2]
          }
          way.set(body.x + at[0]! * cos + at[2]! * sin, body.y + at[1]!, body.z - at[0]! * sin + at[2]! * cos).sub(eye)
          to[0] = way.dot(right)
          to[1] = way.dot(up)
          to[2] = way.dot(ahead)
          wanted = Math.max(wanted, asks(to[0]!, to[1]!, to[2]!, probe[3], halfAcross, halfUp))
          if (b >= FOLLOWED) continue
          const o = (b * PROBES.length + k) * 3
          if (b < known && dt > 0) {
            const gone = Math.hypot(to[0]! - last[o]!, to[1]! - last[o + 1]!, to[2]! - last[o + 2]!)
            // (the view goes as fast as a slow part comes: it needs no lead on it)
            const on = gone > 0 ? Math.min(LENS_ROOM.lead / dt, REACH / gone) * smooth(gone / dt / LENS_ROOM.in - 1) : 0
            // half way there and all the way: a fist that passes by is not read only past the eye
            for (let share = 0.5; share <= 1; share += 0.5) {
              const s = on * share
              comes = Math.max(comes, asks(to[0]! + (to[0]! - last[o]!) * s, to[1]! + (to[1]! - last[o + 1]!) * s, to[2]! + (to[2]! - last[o + 2]!) * s, probe[3], halfAcross, halfUp))
            }
          }
          last[o] = to[0]!
          last[o + 1] = to[1]!
          last[o + 2] = to[2]!
        }
      }
      known = Math.min(count, FOLLOWED)
      wanted = Math.max(wanted, stays && back > 0 ? Math.min(comes, cameLast) : comes)
      cameLast = comes
      unasked = stays || wanted >= back ? 0 : unasked + dt
      back = wanted > back ? Math.min(wanted, back + LENS_ROOM.in * dt) : Math.max(wanted, back - LENS_ROOM.out * smooth((unasked - LENS_ROOM.stays) / LENS_ROOM.gathers) * dt)
    },
    pull(eye) {
      return back > 0 ? eye.addScaledVector(ahead, -back) : eye
    },
  }
}
