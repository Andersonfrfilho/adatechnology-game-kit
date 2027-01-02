import { doubleActionSecondsOf } from '@adatechnology/game-weapons'
import type { HandgunContract } from '@adatechnology/game-weapons'

import { lockedSlideOf, strokeOf } from '../animation/context'
import { BLOWBACK_STROKE } from '../animation/shot-clips'
import type { ModelParts } from '../models'
import { cylinderAngleOf, cylinderWayOf } from '../models/cylinder-turn'
import { revolverView, showStruck } from './revolver-cylinder'

/** How far back a cocked hammer lies, radians, and how much of the slide's stroke has pushed it there. */
const COCKED = 0.85
const COCKED_BY = 0.5
/** A revolver's hammer goes back less: it stands against the frame. */
const COCKED_REVOLVER = 0.6
/** How far back this gun's hammer lies when cocked, radians. */
export const cockedOf = (parts: ModelParts): number => parts.hammerBack ?? (parts.slide ? COCKED : COCKED_REVOLVER)
/** Seconds: the hammer falls, and the slide starts back once it has struck. */
const FALL = 0.016
/** A dry click is told from a pull that was lost by how far it had gone when it ended. */
export const DRY_FROM = 0.5

export interface SidearmFire {
  /** The hammer is back. */
  readonly cocked: boolean
  /** A revolver's: how many of its chambers have no live round. */
  readonly spent: number
  /** The rounds the weapon has in it, as its rule says; a gun nobody tells takes its own shots off a full cylinder. */
  loaded(rounds: number): void
  /** Turns a revolver's cylinder and shows its rounds as they are now. */
  draw(): void
  /** A step of `dt` s after the hands' own action has written the slide: `fired` rounds, `last` the one that emptied the gun (the slide stays open), `handled` while an action has the slide, `thumbed` how far back a thumb has the hammer (0..1; absent: no thumb on it), `reloading` while the hands have the cylinder out (its rounds and its turn are theirs), `pulling` how far the rule's double-action pull has gone (0..1; absent: none on its way). */
  update(dt: number, motion: { readonly fired: number; readonly last: boolean; readonly handled: boolean; readonly thumbed?: number | undefined; readonly reloading?: boolean; readonly pulling?: number | undefined }): void
}

/** Where a double-action pull has the cylinder and the hammer, `pulling` of the way to the shot: both are round and back `FALL` before it, and the hammer falls to strike as it fires. */
export const pullShape = (contract: HandgunContract | null, pulling: number): { readonly turn: number; readonly hammer: number } => {
  const seconds = doubleActionSecondsOf(contract)
  const at = pulling * seconds
  const turn = Math.min(1, at / (seconds - FALL))
  return { turn, hammer: turn * Math.min(1, Math.max(0, (seconds - at) / FALL)) }
}

/**
 * What a handgun's own mechanism does as it fires: the hammer falls, the slide runs back and home, and going back it cocks the hammer again, whether the shot or a hand sent it. A
 * revolver's is raised by the trigger before the shot (`pulling`) and stays down after it, unless a thumb had cocked it: then the pull only lets it go, and the chamber had come round with the thumb.
 */
export const createSidearmFire = (parts: ModelParts, contract: HandgunContract | null, /** Taken up with nothing left in it: its slide stands open, as the last shot left it. */ empty = false, /** A revolver's rounds as it is taken up; absent: full, or none with `empty`. */ rounds?: number): SidearmFire => {
  const { slide, hammer, hood, cylinder } = parts
  const slideRest = slide?.position.x ?? 0
  const hammerRest = hammer?.rotation.z ?? 0
  const back = cockedOf(parts)
  const chambers = parts.chambers?.length ?? 6
  const raised = !slide
  const end = FALL + (slide ? BLOWBACK_STROKE.back + BLOWBACK_STROKE.return : 0)
  let cocked = contract?.ready === 'cocked'
  let time = Infinity
  let locked = empty && Boolean(slide)
  let from = 0
  /** How far the rule's pull had gone at the last step; absent: none on its way. */
  let pulling: number | undefined
  /** Chambers the cylinder went round on dry clicks, which no round tells. */
  let dry = 0
  /** How far a thumb has the hammer now; absent: no thumb on it. */
  let thumb: number | undefined
  let ammo = rounds ?? (empty ? 0 : chambers)
  /** The weapon's rule tells its rounds. */
  let ruled = false
  let view = revolverView({ chambers, ammo, cocked: false })
  const viewNow = (): typeof view => {
    if (chambers - view.fired !== Math.max(0, Math.min(chambers, ammo))) view = revolverView({ chambers, ammo, cocked: false })
    return view
  }
  /** The chambers fired, one more with the hammer back: the thumb brings the next one round as it goes, the trigger while it raises the hammer. */
  const draw = (): void => {
    if (!cylinder || !raised) return
    const { step, fired, loaded } = viewNow()
    const next = thumb ?? (cocked ? 1 : pulling === undefined ? 0 : pullShape(contract, pulling).turn)
    cylinder.rotation.x = cylinderAngleOf(chambers, step + dry + next, parts.cylinderWay ?? cylinderWayOf(undefined))
    const heads = parts.rounds
    if (heads) for (let i = 0; i < heads.length; i++) heads[i]!.visible = loaded[i] === true
    showStruck(parts, fired)
  }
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
    get spent() {
      return viewNow().fired
    },
    loaded(count) {
      ammo = count
      ruled = true
    },
    draw,
    update(dt, motion) {
      if (!ruled && motion.fired > 0) {
        // with no rule a gun is never out: past its last chamber it has been loaded again, unseen
        while (ammo < motion.fired) ammo += chambers
        ammo -= motion.fired
      }
      if (!ruled && motion.reloading) ammo = chambers
      if (raised && pulling !== undefined && pulling >= DRY_FROM && motion.pulling === undefined && motion.fired === 0 && ammo === 0) dry += 1
      if (motion.reloading) dry = 0
      // a pull that ends in a shot has had the hammer down already
      const isStruck = pulling !== undefined
      pulling = raised ? motion.pulling : undefined
      thumb = motion.thumbed
      if (motion.handled) {
        locked = false
        time = Infinity
      } else {
        if (motion.fired > 0) {
          time = 0
          from = cocked && !isStruck ? back : 0
          cocked = false
          locked = motion.last
        } else time += dt
        if (slide && (time <= end || locked)) slide.position.x = slideRest + slideAt(time - FALL)
        else if (slide) slide.position.x = slideRest
      }
      const open = slide ? (slide.position.x - slideRest) / strokeOf(parts) : 0
      if (hood) hood.visible = open < 0.02
      if (open >= COCKED_BY && contract?.hammer !== 'none') cocked = true
      if (motion.thumbed !== undefined) {
        time = Infinity
        pulling = undefined
        if (motion.thumbed <= 0) cocked = false
        else if (motion.thumbed >= 1) cocked = true
      }
      if (!motion.reloading) draw()
      if (!hammer) return
      let angle = motion.thumbed !== undefined ? back * motion.thumbed : cocked ? back : 0
      if (!cocked && motion.thumbed === undefined && time < FALL) angle = from * (1 - time / FALL)
      if (!cocked && motion.thumbed === undefined && pulling !== undefined) angle = back * pullShape(contract, pulling).hammer
      // the slide going back pushes it down ahead of itself
      hammer.rotation.z = hammerRest + Math.max(angle, back * Math.min(1, open / COCKED_BY))
    },
  }
}
