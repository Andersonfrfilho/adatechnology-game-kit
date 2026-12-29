import type { AnimationClipSpec } from '@adatechnology/game-contracts'
import { ROOT, composeClip, cue, move, turn } from './clip-builder'
import type { Tween } from './clip-builder'
import { BLOWBACK, REVOLVING, blowbackPart, kickOf, lockedSlideOf, strokeOf } from './context'
import type { ClipContext } from './context'
import { SELECTOR_MODES, selectorAngle } from './selector'

// how far the slide stays back for each fault, as a fraction of its travel: the page's `k` (stovepipe .35, double feed .6)
const FAULT_SLIDE_BACK: Record<string, number> = { stovepipe: 0.35, double_feed: 0.6 }

// the blowback stroke of the shot (the page's times): the slide or bolt is all the way back in this long, the case leaves the open port then, and it returns in this long
export const BLOWBACK_STROKE = { back: 0.025, return: 0.045 } as const

/** The trigger finger: the trigger turns back 0.35 rad and returns (the page's `pull`). */
const pullTrigger = (context: ClipContext): Tween[] => (context.parts.trigger ? [turn('trigger', 'z', 0, 0.04, 0, 0.35), turn('trigger', 'z', 0.06, 0.08, 0.35, 0)] : [])

/** The whole weapon kicks back and tilts up, then settles (the page's `recoil`). */
const recoil = (context: ClipContext): Tween[] => {
  const kick = kickOf(context)
  return [
    move(ROOT, 'x', 0, 0.03, 0, -0.014 * kick),
    turn(ROOT, 'z', 0, 0.03, 0, 0.045 * kick),
    move(ROOT, 'x', 0.03, 0.18, -0.014 * kick, 0),
    turn(ROOT, 'z', 0.03, 0.18, 0.045 * kick, 0),
  ]
}

/** A rotary gun turns its barrels a sixth of a turn with each shot; six barrels look the same every sixth, so the next shot starts over from rest. */
const spinBarrels = (context: ClipContext): Tween[] => (context.parts.barrels && context.family === 'belt' ? [turn('barrels', 'x', 0, 0.03, 0, Math.PI / 3)] : [])

const hammerFall = (context: ClipContext): Tween[] => (context.parts.hammer && !REVOLVING.has(context.family) ? [turn('hammer', 'z', 0, 0.02, 0, -0.5), turn('hammer', 'z', 0.05, 0.06, -0.5, 0)] : [])

// the hammer of a revolver: how far it goes back when cocked and the turn it falls through (the cylinder's own turn is the viewmodel's, `fx/revolver-cylinder.ts`)
export const HAMMER_COCKED = 0.5
const HAMMER_FALL = -0.5

/** A revolver's cylinder is turned by the viewmodel, which keeps its angle between shots; only the launcher that shares the family turns it in the clip. */
const turnsInClip = (context: ClipContext): boolean => context.family !== 'revolver'

/** What every shot does, then what the mechanism does by family. `locked` leaves the pistol slide back, as after the last round; `cocked` is a revolver fired from a hammer that was already back. */
function shotClip(id: string, context: ClipContext, locked: boolean, cocked = false): AnimationClipSpec {
  const { parts, family } = context
  const tweens = [...pullTrigger(context), ...recoil(context), ...hammerFall(context), ...spinBarrels(context)]
  // a bow throws no flash and no smoke: the string snapping forward is the shot (the viewmodel releases it)
  const events = family === 'bow' ? [] : [cue(0, 'muzzle_flash')]
  if (BLOWBACK.has(family)) {
    const part = blowbackPart(context)
    const travel = strokeOf(parts)
    if (parts[part]) {
      tweens.push(move(part, 'x', 0, BLOWBACK_STROKE.back, 0, travel))
      // after the last round the slide comes forward only onto the slide stop, which holds it open
      const rest = locked ? lockedSlideOf(parts) : 0
      tweens.push(move(part, 'x', BLOWBACK_STROKE.back, locked ? BLOWBACK_STROKE.return * (1 - rest / travel) : BLOWBACK_STROKE.return, travel, rest))
    }
    // the ejector throws the case out as the slide reaches the back of its stroke, the port wide open
    events.push(cue(BLOWBACK_STROKE.back, 'eject_casing'))
  } else if (REVOLVING.has(family) && parts.cylinder && parts.hammer) {
    if (turnsInClip(context)) tweens.push(turn('cylinder', 'x', 0, 0.05, 0, Math.PI / 3))
    // the trigger of a double action cocks the hammer and lets it go; a hammer thumbed back first only falls
    tweens.push(turn('hammer', 'z', 0, 0.05, cocked ? HAMMER_COCKED : 0, HAMMER_COCKED))
    tweens.push(turn('hammer', 'z', 0.05, 0.03, HAMMER_COCKED, HAMMER_FALL), turn('hammer', 'z', 0.12, 0.08, HAMMER_FALL, 0))
  }
  return composeClip(id, tweens, events)
}

/** A weapon with a mechanism that moves between shots (pump, bolt, lever) leaves that to the `cycle` clip, which the rule times. */
export function shotClips(context: ClipContext): AnimationClipSpec[] {
  const clips = [shotClip('shot', context, false)]
  if (context.family === 'pistol') clips.push(shotClip('shot_last', context, true))
  if (context.family === 'revolver' && context.parts.hammer) clips.push(shotClip('shot_cocked', context, false, true))
  return clips
}

/** The thumb takes the hammer of a revolver back to full cock (`cock`) and lowers it with the trigger held (`uncock`): the hammer stays where the clip leaves it. */
export function hammerClips(context: ClipContext): AnimationClipSpec[] {
  if (!context.parts.hammer) return []
  return [composeClip('cock', [turn('hammer', 'z', 0, 0.14, 0, HAMMER_COCKED)]), composeClip('uncock', [turn('hammer', 'z', 0, 0.22, HAMMER_COCKED, 0)])]
}

/** The trigger pulls and the hammer falls on a round that does not fire. */
const dudTweens = (context: ClipContext): Tween[] => [...pullTrigger(context), ...(context.parts.hammer ? [turn('hammer', 'z', 0, 0.03, 0, -0.5)] : [])]

/** A dud that does not stop the weapon (revolver, break action): the cylinder of a revolver still turns. */
export function misfireClip(context: ClipContext): AnimationClipSpec {
  const tweens = dudTweens(context)
  if (REVOLVING.has(context.family) && turnsInClip(context) && context.parts.cylinder) tweens.push(turn('cylinder', 'x', 0, 0.07, 0, Math.PI / 3))
  return composeClip('misfire', tweens)
}

export const emptyClip = (context: ClipContext): AnimationClipSpec => composeClip('empty', pullTrigger(context))

/**
 * A jam after the shot: the slide is stopped part of the way back (`FAULT_SLIDE_BACK`) and the case sticks in the port of a stovepipe. The clip lasts as long
 * as the shot's, so that it holds the slide where the shot would have returned it.
 */
export function faultClips(context: ClipContext): AnimationClipSpec[] {
  const { parts, family } = context
  const misfire = composeClip('fault_misfire', dudTweens(context))
  const part = blowbackPart(context)
  if (!BLOWBACK.has(family) || !parts[part]) return [misfire]
  const travel = strokeOf(parts)
  const stopped = Object.entries(FAULT_SLIDE_BACK).map(([fault, back]) =>
    composeClip(`fault_${fault}`, [move(part, 'x', 0, 0.025, 0, travel), move(part, 'x', 0.025, 0.04, travel, travel * back)], fault === 'stovepipe' ? [cue(0.03, 'stuck_case')] : [], 0.25),
  )
  return [misfire, ...stopped]
}

// the safety (`safety_on`, `safety_off`): the weapon cants to the right so its left side comes up to the eye, the thumb of the shooting hand
// (`data/hand-work.json`) goes to the lever and flicks it, and the weapon comes back level. Seconds and radians of the motion, not of any weapon.
export const SAFETY_MOTION = { cant: 0.22, lift: 0.012, in: 0.14, flickAt: 0.16, flick: 0.1, outAt: 0.32, out: 0.16, lever: 0.6 } as const

/**
 * Putting the safety on or taking it off (destravar): the weapon cants and rises a little toward the eye, the lever (the model's `safety`, when it
 * draws one) flicks down for on and back for off while the thumb is on it, and the weapon settles. Every model has it, so B always shows the move.
 */
export function safetyClips(context: ClipContext): AnimationClipSpec[] {
  const { cant, lift, in: rise, flickAt, flick, outAt, out, lever } = SAFETY_MOTION
  const carry = (): Tween[] => [turn(ROOT, 'x', 0, rise, 0, cant), move(ROOT, 'y', 0, rise, 0, lift), turn(ROOT, 'x', outAt, out, cant, 0), move(ROOT, 'y', outAt, out, lift, 0)]
  const flickTo = (from: number, to: number): Tween[] => (context.parts.safety ? [turn('safety', 'z', flickAt, flick, from, to)] : [])
  const clips = [composeClip('safety_on', [...carry(), ...flickTo(0, -lever)]), composeClip('safety_off', [...carry(), ...flickTo(-lever, 0)])]
  if (context.parts.selectorStep !== undefined) {
    // a lever of three positions stays where the mode is, and goes to safe and back from there
    const safe = selectorAngle(context.parts, undefined, true) ?? 0
    const other = selectorAngle(context.parts, 'auto') ?? 0
    for (const mode of SELECTOR_MODES) {
      const at = selectorAngle(context.parts, mode) ?? 0
      clips.push(composeClip(`mode_${mode}`, [turn('safety', 'z', 0, 0.12, at === 0 ? other : 0, at)]))
      clips.push(composeClip(`safety_on_${mode}`, [...carry(), ...flickTo(at, safe)]), composeClip(`safety_off_${mode}`, [...carry(), ...flickTo(safe, at)]))
    }
  }
  if (context.parts.safety) clips.push(composeClip('mode', [turn('safety', 'z', 0, 0.07, 0, 0.4), turn('safety', 'z', 0.07, 0.07, 0.4, 0)]))
  return clips
}

/** Raising the weapon: it comes up from low with the muzzle down. The gallery shows no hands, so this is the SDK's own motion. */
export const drawClip = (): AnimationClipSpec => composeClip('draw', [move(ROOT, 'y', 0, 0.35, -0.1, 0), turn(ROOT, 'z', 0, 0.35, -0.6, 0)])
