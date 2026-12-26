import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../avatar/mannequin-avatar'

/**
 * The about-face (`pure.createAboutFace`, `pure.createAboutFaceBody`) tied to the player's body and view: it turns the view, holds the body's yaw behind it and lays the pose over the walk.
 * What is in the hands is the caller's: it asks `guarding` and keeps its weapon in its own guard meanwhile.
 */

/** The moves of the body itself that a key of the player's starts (`tools/kit-audit/actions.mjs`, CLAUDE.md §18). */
export const BODY_MOVES = ['about_face'] as const
/** The keys the room walks backwards by. */
export const BACK_KEYS: ReadonlySet<string> = new Set(['KeyS', 'ArrowDown'])

/** The arms' share of the way from the trunk to the eyes: all of it takes the working wrist to the end of its range. */
const ARMS_LEAD = 0.35
/** No body walks faster than this, metres a second. */
const FASTEST = 4

export type AboutFaceTurn = {
  /** Back is pressed at `now` (seconds); `allowed`: the body and its hands are free to turn. `facing` is where the body faces, `view` where the view looks (radians, the view's convention). `isShielded`: there is a shield before the eyes. True: the turn starts. */
  press(now: number, allowed: boolean, facing: number, view: number, isShielded: boolean): boolean
  /** One step: the view turns, by itself and on top of the hand's. */
  step(dt: number): void
  readonly active: boolean
  /** The weapon is to be in its guard. */
  readonly guarding: boolean
  /** How far the arms in their guard are ahead of the trunk, radians to the left: part of the way to where the eyes are. Null: it is not turning. */
  readonly lead: number | null
  /** Where the trunk faces with the view at `view`; the body is held there. */
  faces(view: number): number
}

export const createAboutFaceTurn = (options: { readonly avatar: MannequinAvatar; /** Which way it turns: 1 to the left, -1 to the right. */ readonly side: 1 | -1; readonly turnView: (yaw: number) => void; readonly rules?: pure.AboutFaceRules }): AboutFaceTurn => {
  const { avatar, side, turnView, rules = pure.ABOUT_FACE } = options
  const face = pure.createAboutFace(rules)
  const body = pure.createAboutFaceBody(avatar.skeleton, rules)
  const laid = { done: false, stands: true }
  /** How the body goes over the floor, metres a second (world): what it still has as the turn stops it. */
  const going = { x: 0, z: 0 }, was = { x: avatar.root.position.x, z: avatar.root.position.z }
  /** What the body faced away from the view as the turn started (over the shoulder it faces the crosshair's point): gone by the end. */
  let aside = 0
  /** What the view is still to be turned by, radians: the body of this step is drawn in the next one, and a view that turned at once would be a frame ahead of it (9 degrees at the fastest). */
  let due = 0
  /** The step before the turn started, seconds. */
  let frame = 0
  const lay = (pose: Float64Array): typeof laid => {
    laid.done = !face.active
    laid.stands = face.active
    if (face.active) body.lay(pose, face)
    return laid
  }
  const end = (): void => {
    if (due !== 0) turnView(due)
    due = 0
    face.cancel()
    avatar.setStumble(null)
    avatar.holdYaw(null)
  }
  return {
    press(now, allowed, facing, view, isShielded) {
      if (!face.press(now, allowed, side, isShielded ? pure.VIEW_BEHIND_SHIELD : undefined)) return false
      aside = pure.wrapAngle(facing - view)
      const cos = Math.cos(avatar.root.rotation.y), sin = Math.sin(avatar.root.rotation.y)
      const isLow = avatar.kneeling !== null || avatar.locomotion.id.startsWith('crouch')
      face.gather(body.begin(avatar.drawn.angles, side, isLow, { x: going.x * cos - going.z * sin, z: going.x * sin + going.z * cos }))
      avatar.setStumble(lay)
      // the body is drawn before the next step: from the pose it already has, a body that walked would stop dead for that frame
      due = face.step(frame)
      return true
    },
    step(dt) {
      frame = dt
      const { x, z } = avatar.root.position
      // carried somewhere at once, it was not walking
      const isWalked = dt > 0 && Math.hypot(x - was.x, z - was.z) < FASTEST * dt
      going.x = isWalked ? (x - was.x) / dt : 0
      going.z = isWalked ? (z - was.z) / dt : 0
      was.x = x
      was.z = z
      if (!face.active) return
      // felled, or off its feet: the turn is over where it is
      if (avatar.down || avatar.air) return end()
      const by = face.step(dt)
      if (due !== 0) turnView(due)
      due = by
      if (!face.active) end()
    },
    get active() {
      return face.active
    },
    get guarding() {
      return face.active && face.guarding
    },
    get lead() {
      return face.active ? (face.view - face.trunk) * ARMS_LEAD : null
    },
    faces(view) {
      const yaw = view + due - (face.view - face.trunk) + aside * (1 - face.share)
      if (face.active) avatar.holdYaw(yaw + Math.PI)
      return yaw
    },
  }
}
