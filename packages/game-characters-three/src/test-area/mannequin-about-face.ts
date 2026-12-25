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

export type AboutFaceTurn = {
  /** Back is pressed at `now` (seconds); `allowed`: the body and its hands are free to turn. `facing` is where the body faces, `view` where the view looks (radians, the view's convention). True: the turn starts. */
  press(now: number, allowed: boolean, facing: number, view: number): boolean
  /** One step: the view turns, by itself and on top of the hand's. */
  step(dt: number): void
  readonly active: boolean
  /** The weapon is to be in its guard. */
  readonly guarding: boolean
  /** Where the trunk faces with the view at `view`; the body is held there. */
  faces(view: number): number
}

export const createAboutFaceTurn = (options: { readonly avatar: MannequinAvatar; /** Which way it turns: 1 to the left, -1 to the right. */ readonly side: 1 | -1; readonly turnView: (yaw: number) => void; readonly rules?: pure.AboutFaceRules }): AboutFaceTurn => {
  const { avatar, side, turnView, rules = pure.ABOUT_FACE } = options
  const face = pure.createAboutFace(rules)
  const body = pure.createAboutFaceBody(avatar.skeleton, rules)
  const laid = { done: false }
  /** What the body faced away from the view as the turn started (over the shoulder it faces the crosshair's point): gone by the end. */
  let aside = 0
  const lay = (pose: Float64Array): typeof laid => {
    laid.done = !face.active
    if (face.active) body.lay(pose, face, true)
    return laid
  }
  const end = (): void => {
    face.cancel()
    avatar.setStumble(null)
    avatar.holdYaw(null)
  }
  return {
    press(now, allowed, facing, view) {
      if (!face.press(now, allowed, side)) return false
      aside = pure.wrapAngle(facing - view)
      body.begin(avatar.locomotion.id.startsWith('crouch'))
      avatar.setStumble(lay)
      return true
    },
    step(dt) {
      if (!face.active) return
      // felled, or off its feet: the turn is over where it is
      if (avatar.down || avatar.air) return end()
      const by = face.step(dt)
      if (by !== 0) turnView(by)
      if (!face.active) end()
    },
    get active() {
      return face.active
    },
    get guarding() {
      return face.active && face.guarding
    },
    faces(view) {
      const yaw = view - (face.view - face.trunk) + aside * (1 - face.share)
      if (face.active) avatar.holdYaw(yaw + Math.PI)
      return yaw
    },
  }
}
