import type { HandgunContract } from '@adatechnology/game-weapons'

import { lockedSlideOf, strokeOf } from '../animation/context'
import { BLOWBACK_STROKE } from '../animation/shot-clips'
import type { ModelParts } from '../models'

/** How far back a cocked hammer lies, radians, and how much of the slide's stroke has pushed it there. */
const COCKED = 0.85
const COCKED_BY = 0.5
/** A revolver's hammer goes back less: it stands against the frame. */
const COCKED_REVOLVER = 0.6
/** How far back this gun's hammer lies when cocked, radians. */
export const cockedOf = (parts: ModelParts): number => parts.hammerBack ?? (parts.slide ? COCKED : COCKED_REVOLVER)
/** Seconds: a double-action pull raises the hammer, the hammer falls, and the slide starts back once it has struck. */
const RAISE = 0.05
const FALL = 0.016

export interface SidearmFire {
  /** The hammer is back. */
  readonly cocked: boolean
  /** A step of `dt` s after the hands' own action has written the slide: `fired` rounds, `last` the one that emptied the gun (the slide stays open), `handled` while an action has the slide, `thumbed` how far back a thumb has the hammer (0..1; absent: no thumb on it). */
  update(dt: number, motion: { readonly fired: number; readonly last: boolean; readonly handled: boolean; readonly thumbed?: number | undefined }): void
}

/**
 * What a handgun's own mechanism does as it fires: the hammer falls, the slide runs back and home, and going back it cocks the hammer again, whether the shot or a hand sent it. A
 * revolver's is raised by the trigger and stays down after the shot, unless a thumb had cocked it: then the pull only lets it go, and the chamber had come round with the thumb.
 */
export const createSidearmFire = (parts: ModelParts, contract: HandgunContract | null, /** Taken up with nothing left in it: its slide stands open, as the last shot left it. */ empty = false): SidearmFire => {
  const { slide, hammer, hood, cylinder } = parts
  const slideRest = slide?.position.x ?? 0
  const hammerRest = hammer?.rotation.z ?? 0
  const back = cockedOf(parts)
  const chambers = parts.chambers?.length ?? 6
  const raised = !slide
  const after = slide ? FALL : RAISE + FALL
  const end = after + (slide ? BLOWBACK_STROKE.back + BLOWBACK_STROKE.return : 0)
  let cocked = contract?.ready === 'cocked'
  let time = Infinity
  let locked = empty && Boolean(slide)
  let from = 0
  let turned = 1
  /** The next chamber is coming round with the trigger. */
  let turning = false
  let drawn = false
  const slideAt = (at: number): number => {
    const stroke = strokeOf(parts)
    if (at < 0) return 0
    if (at < BLOWBACK_STROKE.back) return stroke * (at / BLOWBACK_STROKE.back)
    if (locked) return lockedSlideOf(parts)
    return stroke * Math.max(0, 1 - (at - BLOWBACK_STROKE.back) / BLOWBACK_STROKE.return)
  }
  return {
    get cocked() {
      return cocked
    },
    update(dt, motion) {
      if (motion.handled) {
        locked = false
        time = Infinity
      } else {
        if (motion.fired > 0) {
          time = 0
          from = cocked ? back : 0
          turning = raised && !cocked
          // the pull that raises the hammer brings the next chamber round
          if (turning) turned += 1
          cocked = false
          locked = motion.last
        } else time += dt
        if (slide && (time <= end || locked)) slide.position.x = slideRest + slideAt(time - after)
        else if (slide) slide.position.x = slideRest
      }
      const open = slide ? (slide.position.x - slideRest) / strokeOf(parts) : 0
      if (hood) hood.visible = open < 0.02
      if (open >= COCKED_BY && contract?.hammer !== 'none') cocked = true
      if (motion.thumbed !== undefined) {
        time = Infinity
        turning = false
        if (motion.thumbed <= 0) {
          cocked = false
          drawn = true
        } else if (motion.thumbed >= 1 && !cocked) {
          cocked = true
          if (drawn) turned += 1
          drawn = false
        }
      } else drawn = false
      if (cylinder && raised) {
        // drawn back by a thumb it comes round with it, and stays there when the hammer is let down
        const round = drawn && !cocked ? motion.thumbed ?? 0 : turning ? Math.min(1, time / RAISE) - 1 : 0
        cylinder.rotation.x = ((turned + round) * 2 * Math.PI) / chambers
      }
      if (!hammer) return
      let angle = motion.thumbed !== undefined ? back * motion.thumbed : cocked ? back : 0
      if (!cocked && motion.thumbed === undefined && time < after) {
        const lifted = raised ? Math.max(from, back * Math.min(1, time / RAISE)) : from
        angle = lifted * (raised ? Math.min(1, Math.max(0, (after - time) / FALL)) : 1 - time / FALL)
      }
      // the slide going back pushes it down ahead of itself
      hammer.rotation.z = hammerRest + Math.max(angle, back * Math.min(1, open / COCKED_BY))
    },
  }
}
