import type * as THREE_NS from 'three'

/**
 * The arm drawn back for a throw being charged (owner, 2026-12-08: hold to throw harder, and the body shows it): as the charge grows (`HostTool.charge`, 0..1) the hand goes back and
 * up beside the head and the thing in it leans back over the shoulder, the wind-up of an overarm throw; letting go throws it from there (the `thrown` move of the holster).
 * `body`: in the body's frame (third person: the arm goes behind the shoulder); `view`: in the eye's frame (first person: the hand stays at the edge of the view, up and to the side).
 * Offsets in metres along the frame's x (out to the hand's side), y (up) and z (back); `tilt`, radians the thing leans back about the frame's x.
 */
export const WIND_UP = {
  body: { out: 0.06, up: 0.22, back: 0.3, tilt: 1.2 },
  view: { out: 0.1, up: 0.14, back: 0.1, tilt: 0.9 },
} as const

export type WindUpPlacement = {
  readonly hand: THREE_NS.Object3D
  /** The frame the offsets are in: the eye's (first person) or the body's placement (third person). */
  readonly frame: THREE_NS.Quaternion
  readonly charge: number
  readonly way: keyof typeof WIND_UP
  /** The left hand throws: out is to the left. */
  readonly mirror?: boolean
  /** Radians the thing is leaned across the body at rest, about the frame's z (a two-hand tool carried head toward the other shoulder): undone as the arm winds up, so the throw comes from over the throwing shoulder. */
  readonly lean?: number
  /** Turns the hand about the point where it holds the thing (the grip, not the origin of what it holds); without it the hand turns about its own origin. */
  readonly turnAboutGrip?: (turn: THREE_NS.Quaternion) => void
}

const smooth = (k: number): number => k * k * (3 - 2 * k)

/** Draws the hand back by the charge: nothing at 0, the full wind-up at 1. Its scratch is its own: nothing is made per frame. */
export const createWindUp = (THREE: typeof THREE_NS): ((placement: WindUpPlacement) => void) => {
  const offset = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const turnBy = (hand: THREE_NS.Object3D, turnAboutGrip: WindUpPlacement['turnAboutGrip']): void => {
    if (turnAboutGrip) turnAboutGrip(turn)
    else hand.quaternion.premultiply(turn)
  }
  return ({ hand, frame, charge, way, mirror, turnAboutGrip, lean = 0 }) => {
    const k = smooth(Math.max(0, Math.min(1, charge)))
    if (k <= 0) return
    const rule = WIND_UP[way]
    hand.position.add(offset.set((mirror ? -1 : 1) * rule.out * k, rule.up * k, rule.back * k).applyQuaternion(frame))
    if (lean !== 0) {
      turn.setFromAxisAngle(axis.set(0, 0, 1).applyQuaternion(frame), -lean * k)
      turnBy(hand, turnAboutGrip)
    }
    turn.setFromAxisAngle(axis.set(1, 0, 0).applyQuaternion(frame), rule.tilt * k)
    turnBy(hand, turnAboutGrip)
  }
}
