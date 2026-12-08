/**
 * The stroke of a melee blow (specs/golpe-na-mira-design.md §2.4): a rigid swing about the pivot (the working shoulder, or the middle of both for a tool in both hands) in a frame
 * anchored at the decided impact point. At the impact the striking part is on the point, the tool lies along the radius from the pivot (turned by the tilt a near blow needs) and
 * its edge (+z of the model) faces the sweep; before it the tool is turned back by the swing angle (`windUpTurn`, the tool's whole turn) and the grip by that less the wrist lag
 * (the share the wrist gives, `wristLag`) on the circle the body's trial accepted; the lag is gone by the impact with no speed, so the striking part's velocity at the impact
 * is the swing's own: the edge leads by construction. A thrust drives the striking part straight along the aim. No eased offset is added anywhere; nothing is allocated after `createStrikeStroke`.
 */
import type * as THREE_NS from 'three'

type V3 = THREE_NS.Vector3

/** What the stroke is built from, all in the world but `strikeLocal` and `gripLocal` (the model's striking point and working grip, in its own space). */
export interface StrikeAim {
  readonly pivot: V3
  readonly point: V3
  /** The aim's direction (a thrust drives along it). */
  readonly aim: V3
  /** The way the weapon sweeps across the target (`sweepInto`); made square to the radius here. */
  readonly sweep: V3
  readonly path: 'arc' | 'thrust'
  /** Radians the tool is turned up from the radius in the swing's plane (a near blow, §2.7). */
  readonly tilt: number
  /** An arc: radians at the strike's start. A thrust: metres drawn back. */
  readonly windUp: number
  /** The same after the impact. */
  readonly follow: number
  /** Radians of the swing at the strike's start the grip does not sweep about the pivot (the wrist's share of the tool's turn, `StrokeShape.wristLag`). */
  readonly wristLag: number
  readonly strikeLocal: V3
  readonly gripLocal: V3
  /** How the tool's frame (x along it toward what strikes, z its edge) sits in the model (default: the model's own axes); the poses are the model's. */
  readonly toolBasis?: THREE_NS.Quaternion
  /**
   * The turn (world) the working arm gives the tool at the impact beyond the stroke's own: what its wrist and forearm make of the asked orientation (the body's trial). The tool
   * takes it about the striking point, which stays on `point`, and the swing's axis is then laid so the turned edge leads: across the radius and the edge.
   */
  readonly armTurn?: THREE_NS.Quaternion
}

/** A tool pose: where its working grip is and how the model is turned, in the world. */
export interface ToolPose {
  readonly grip: V3
  readonly quaternion: THREE_NS.Quaternion
}

export interface StrikeStroke {
  /** Freezes (or, through the windup, follows) the frame of the stroke. */
  aimAt(aim: StrikeAim): void
  /** The tool's pose at swing angle `theta` (an arc: radians, > 0 before the impact, 0 at it, < 0 after; a thrust: metres drawn back) into `out`. */
  at<T extends ToolPose>(theta: number, out: T): T
}

/** The swing angle through a window of the blow: `strike` from the strike's start (`share` 0, at rest) to the impact (1, fastest), `follow` from the impact to the recovery. */
export const swingAngle = (windUp: number, follow: number, window: 'strike' | 'follow', share: number): number => {
  const k = Math.max(0, Math.min(1, share))
  return window === 'strike' ? windUp * (1 - k * k) : -follow * (1 - (1 - k) * (1 - k))
}

/**
 * The world direction a blow sweeps for an aim along `forward`: `right` and `up` shares of the striker's view (the level right, and the up the aim's pitch tilts), mirrored for a
 * left hand. Into `out`.
 */
export const sweepInto = (share: { readonly right: number; readonly up: number }, forward: V3, mirrored: boolean, out: V3): V3 => {
  const flat = Math.hypot(forward.x, forward.z)
  if (flat < 1e-6) return out.set(0, 0, 0)
  // the level right of the aim, then the view's up: right × forward
  const rx = -forward.z / flat, rz = forward.x / flat
  const ux = -rz * forward.y, uy = rz * forward.x - rx * forward.z, uz = rx * forward.y
  const right = mirrored ? -share.right : share.right
  return out.set(rx * right + ux * share.up, uy * share.up, rz * right + uz * share.up).normalize()
}

export const createStrikeStroke = (THREE: typeof THREE_NS): StrikeStroke => {
  const frame = {
    path: 'arc' as 'arc' | 'thrust',
    pivot: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    gripAtImpact: new THREE.Vector3(),
    toolAtImpact: new THREE.Quaternion(),
    aim: new THREE.Vector3(),
    windUp: 0,
    wristLag: 0,
  }
  const v = { radial: new THREE.Vector3(), across: new THREE.Vector3(), along: new THREE.Vector3(), up: new THREE.Vector3(), lever: new THREE.Vector3() }
  const basis = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  return {
    aimAt(aim) {
      frame.path = aim.path
      frame.pivot.copy(aim.pivot)
      frame.aim.copy(aim.aim).normalize()
      frame.windUp = aim.windUp
      frame.wristLag = aim.wristLag
      v.radial.copy(aim.point).sub(aim.pivot).normalize()
      if (aim.path === 'thrust') {
        v.along.copy(frame.aim)
        // the edge up, or along the sweep when the aim is straight up or down
        v.up.set(0, 1, 0).addScaledVector(v.along, -v.along.y)
        if (v.up.lengthSq() < 1e-8) v.up.copy(aim.sweep).addScaledVector(v.along, -aim.sweep.dot(v.along))
        v.across.copy(v.up).normalize()
      } else {
        v.across.copy(aim.sweep).addScaledVector(v.radial, -aim.sweep.dot(v.radial)).normalize()
        // turning about across × radial by a positive angle carries the radius back against the sweep
        frame.axis.crossVectors(v.across, v.radial).normalize()
        v.along.copy(v.radial).applyAxisAngle(frame.axis, aim.tilt)
        v.across.addScaledVector(v.along, -v.across.dot(v.along)).normalize()
      }
      v.up.crossVectors(v.across, v.along)
      frame.toolAtImpact.setFromRotationMatrix(basis.makeBasis(v.along, v.up, v.across))
      if (aim.toolBasis) frame.toolAtImpact.multiply(turn.copy(aim.toolBasis).invert())
      if (aim.armTurn) {
        frame.toolAtImpact.premultiply(aim.armTurn)
        // the edge as the arm gives it, square to the radius: the swing about radius × edge moves the striking part along it
        v.across.applyQuaternion(aim.armTurn)
        v.up.crossVectors(v.across, v.radial)
        if (aim.path === 'arc' && v.up.lengthSq() > 1e-8) frame.axis.copy(v.up).normalize()
      }
      v.lever.copy(aim.strikeLocal).sub(aim.gripLocal).applyQuaternion(frame.toolAtImpact)
      frame.gripAtImpact.copy(aim.point).sub(v.lever)
    },
    at(theta, out) {
      if (frame.path === 'thrust') {
        out.grip.copy(frame.gripAtImpact).addScaledVector(frame.aim, -theta)
        out.quaternion.copy(frame.toolAtImpact)
        return out
      }
      // the tool turns through the whole swing angle; the grip sweeps about the pivot all of it but the wrist lag, which the wrist gives back by the impact
      const share = frame.windUp > 0 ? Math.max(0, theta) / frame.windUp : 0
      out.grip.copy(frame.gripAtImpact).sub(frame.pivot).applyAxisAngle(frame.axis, theta - frame.wristLag * share * share).add(frame.pivot)
      out.quaternion.copy(frame.toolAtImpact).premultiply(turn.setFromAxisAngle(frame.axis, theta))
      return out
    },
  }
}
