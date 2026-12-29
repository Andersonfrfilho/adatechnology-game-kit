import type { AnimationClipSpec, AnimationEventSpec } from '@adatechnology/game-contracts'
import { RELOAD_STAGES } from '@adatechnology/game-weapons'
import type { ReloadKind } from '@adatechnology/game-weapons'
import { ROOT, composeClip, cue, feedTrip, heldTrip, move, renamed, sound, stage, turn } from './clip-builder'
import type { Tween } from './clip-builder'
import { BOLT_TRAVEL, BOLT_TURN, LEVER_TURN, PUMP_TRAVEL, REVOLVING, lockedSlideOf, strokeOf } from './context'
import type { ClipContext } from './context'
import { boltStroke } from './cycle-clips'
import { magazineSwap } from './magazine-clips'

const KINDS: readonly Exclude<ReloadKind, 'in_hand'>[] = ['tactical', 'empty', 'one_by_one']

/** Charging handle pulled and released (the page's `charge`): the bolt goes back 0.12 s, then forward 0.06 s, from `start`. */
const chargeSounds = (start: number): AnimationEventSpec[] => [sound(start, 'charging_handle_pull'), sound(start + 0.2, 'charging_handle_release')]
const charge = (context: ClipContext, start: number): Tween[] => {
  const travel = strokeOf(context.parts)
  const pulled = (part: 'bolt' | 'boltHandle'): Tween[] => [move(part, 'x', start, 0.12, 0, travel), move(part, 'x', start + 0.18, 0.06, travel, 0)]
  // the handle of a belt gun that stays forward while it fires is pulled with the bolt here
  return context.family === 'belt' && context.parts.boltHandle ? [...pulled('bolt'), ...pulled('boltHandle')] : pulled('bolt')
}

interface Draft {
  tweens: Tween[]
  events: AnimationEventSpec[]
  end: number
}

/** The bolt of a bolt action worked from `start` (the cycle of `boltStroke`): the handle up, back, forward and down. */
const boltSounds = (start: number): AnimationEventSpec[] => [sound(start, 'bolt_lift'), sound(start + 0.1, 'bolt_pull'), sound(start + 0.26, 'bolt_push'), sound(start + 0.45, 'bolt_lock')]

const cycleWithoutEject = (start: number): Draft => ({ tweens: boltStroke(start), events: [], end: start + 0.55 })

// the pistol's reload as the hands do it: the gun cants and rises to let the magazine fall, comes level for the new one, is pushed home with the heel of the support hand and, empty,
// the slide that the last round left on the slide stop is racked: pulled to the rear of its stroke (`pull`) and let go (`release`). Seconds and radians of the motion, not of any weapon.
export const PISTOL_RELOAD = { cant: 0.42, pitch: 0.24, cantHeld: 0.16, tilt: 0.22, straightenAt: 0.34, straighten: 0.22, levelAt: 0.7, level: 0.14, pitchBackAt: 0.6, pitchBack: 0.3, pushAt: 0.7, push: 0.012, pushIn: 0.05, pushOut: 0.07, rackAt: 0.94, pull: 0.1, release: 0.06 } as const

/** The cant, the rise and the push of a pistol reload (`PISTOL_RELOAD`), the part that does not depend on the slide. */
function pistolArc(): Tween[] {
  const arc = PISTOL_RELOAD
  return [
    turn(ROOT, 'x', 0, arc.tilt, 0, arc.cant),
    turn(ROOT, 'z', 0, arc.tilt + 0.04, 0, arc.pitch),
    turn(ROOT, 'x', arc.straightenAt, arc.straighten, arc.cant, arc.cantHeld),
    turn(ROOT, 'x', arc.levelAt, arc.level, arc.cantHeld, 0),
    turn(ROOT, 'z', arc.pitchBackAt, arc.pitchBack, arc.pitch, 0),
    move(ROOT, 'y', arc.pushAt, arc.pushIn, 0, -arc.push),
    move(ROOT, 'y', arc.pushAt + arc.pushIn, arc.pushOut, -arc.push, 0),
  ]
}

/** Reloads that take a magazine: swap it (0.82 s), then what the mechanism needs. `kind` `empty` also works the action. */
function magazineReload(context: ClipContext, kind: ReloadKind): Draft {
  const { parts, family } = context
  const swap = magazineSwap(parts, 0)
  const draft: Draft = { tweens: [...swap.tweens], events: [...swap.events], end: swap.end }
  if (family === 'pistol') {
    draft.tweens.push(...pistolArc())
    draft.end = PISTOL_RELOAD.pitchBackAt + PISTOL_RELOAD.pitchBack
    if (kind === 'empty' && parts.slide) {
      // the slide is on the slide stop, where the last round left it: it waits there through the swap, the support hand takes its rear, pulls it off the stop to
      // the back of its stroke and lets go, and the spring runs it home
      const travel = strokeOf(parts)
      const locked = lockedSlideOf(parts)
      const { rackAt, pull, release } = PISTOL_RELOAD
      draft.tweens.push(move('slide', 'x', 0, 0.01, locked, locked), move('slide', 'x', rackAt, pull, locked, travel), move('slide', 'x', rackAt + pull, release, travel, 0))
      draft.events.push(sound(rackAt + pull + 0.02, 'slide_release'))
      draft.end = rackAt + pull + release + 0.08
    }
  } else if (family === 'boltmag') {
    const stroke = cycleWithoutEject(swap.end)
    draft.tweens.push(...stroke.tweens)
    draft.events.push(...boltSounds(swap.end))
    draft.end = stroke.end
  } else if (kind === 'empty' && parts.bolt) {
    draft.tweens.push(...charge(context, swap.end))
    draft.events.push(...chargeSounds(swap.end))
    draft.end += 0.35
  }
  return draft
}

// loading round by round has no fixed length (the rule sets it by the rounds), so those clips are written over one unit and stretched to the rule's duration
const UNIT = 1

// the revolver's reload: radians the muzzle goes up and down
export const REVOLVER_RELOAD = { up: 0.5, down: 0.05 } as const

/** Revolver: crane opens, spent cases fall, rounds go in (all at once with a speed loader), crane closes: 1.3 s. Round by round (the `feed` clip brings each) it is written over one unit, stretched to the rule's seconds, and stays open until the last is in. */
function revolverReload(kind: ReloadKind): Draft {
  const oneByOne = kind === 'one_by_one'
  const end = oneByOne ? UNIT : 1.3
  // where the cases leave, where the cylinder begins to close and how long it takes
  const at = oneByOne ? { eject: 0.12, close: 0.9, closing: 0.08, shut: 0.97, swing: 0.08 } : { eject: 0.32, close: 1.05, closing: 0.2, shut: 1.2, swing: 0.22 }
  const events = [sound(0, 'cylinder_open'), cue(at.eject, 'eject_casing', { from: 'chambers' }), sound(at.eject, 'cylinder_eject'), sound(at.shut, 'cylinder_close')]
  if (!oneByOne) events.push(cue(0.7, 'move_in', { from: 'chambers' }), sound(0.7, 'speedloader'), ...feedTrip(0.34, 0.5, 0.7, 1.0))
  // the shooting hand keeps the grip while the support hand works the cylinder: the muzzle rises for the cases to fall, then dips only a hair for the rounds (a deeper dip carried the weapon arm's elbow in front of the near plane)
  const dip = oneByOne ? { rise: 0.1, fall: 0.13, long: 0.08, back: 0.9, home: 0.1 } : { rise: 0.28, fall: 0.38, long: 0.22, back: 1.0, home: 0.24 }
  const tilt = [turn(ROOT, 'z', 0, dip.rise, 0, REVOLVER_RELOAD.up), turn(ROOT, 'z', dip.fall, dip.long, REVOLVER_RELOAD.up, -REVOLVER_RELOAD.down), turn(ROOT, 'z', dip.back, dip.home, -REVOLVER_RELOAD.down, 0)]
  return { tweens: [turn('crane', 'x', 0, at.swing, 0, -1.25), turn('crane', 'x', at.close, at.closing, -1.25, 0), ...tilt], events, end }
}

/** Break action: the barrels fold down, the cases drop, a shell goes in each chamber (two on a double barrel, one on a single tube) and the barrels close: 1.2 s. */
const breakReload = (chambers: number): Draft => ({
  tweens: [turn('barrels', 'z', 0, 0.2, 0, -0.5), turn('barrels', 'z', 1.0, 0.15, -0.5, 0)],
  events: [
    sound(0, 'barrels_open'),
    cue(0.25, 'eject_casing', { from: 'breech' }),
    sound(0.25, 'casings_eject'),
    cue(0.65, 'move_in', { from: 'breech' }),
    sound(0.65, 'shell_insert'),
    ...(chambers > 1 ? [sound(0.8, 'shell_insert')] : []),
    sound(1.13, 'barrels_close'),
    ...feedTrip(0.3, 0.42, 0.65, 1.0),
  ],
  end: 1.2,
})

/** Belt: the cover lifts, the belt box swaps, the cover closes and the bolt is charged: 1.55 s. */
const beltReload = (context: ClipContext): Draft => ({
  tweens: [turn('cover', 'z', 0, 0.2, 0, 0.9), move('belt', 'z', 0.2, 0.25, 0, -0.3), move('belt', 'z', 0.55, 0.3, -0.3, 0), turn('cover', 'z', 0.9, 0.18, 0.9, 0), ...charge(context, 1.15)],
  events: [sound(0, 'belt_cover_open'), sound(0.8, 'belt_insert'), sound(1.05, 'belt_cover_close'), ...chargeSounds(1.15), ...feedTrip(0.3, 0.42, 0.55, 1.0)],
  end: 1.55,
})


function tubeReload(context: ClipContext, kind: ReloadKind): Draft {
  const { parts, family } = context
  const draft: Draft = { tweens: [], events: [], end: UNIT }
  if (kind !== 'empty') return draft
  // the shells go into the tube one by one, each as the rule feeds it (the `feed` clip: the hand to the loading port, one sound a shell); this clip is the action worked after the last one,
  // which the rule's closing stage (`pump_cycle`, `lever_cycle`, `charge`) brings to its marker
  if (family === 'pump' && parts.pump) {
    draft.tweens.push(move('pump', 'x', 0.88, 0.05, 0, PUMP_TRAVEL), move('pump', 'x', 0.94, 0.05, PUMP_TRAVEL, 0))
    draft.events.push(sound(0.88, 'pump_back'), sound(0.94, 'pump_forward'))
  } else if (family === 'lever' && parts.lever) {
    draft.tweens.push(turn('lever', 'z', 0.87, 0.06, 0, LEVER_TURN), turn('lever', 'z', 0.94, 0.06, LEVER_TURN, 0))
    draft.events.push(sound(0.87, 'lever_open'), sound(0.94, 'lever_close'))
  } else if (parts.bolt) {
    draft.tweens.push(move('bolt', 'x', 0.88, 0.07, 0, strokeOf(parts)), move('bolt', 'x', 0.95, 0.04, strokeOf(parts), 0))
    draft.events.push(sound(0.88, 'charging_handle_pull'), sound(0.95, 'charging_handle_release'))
  }
  return draft
}

/** Bolt action loaded from the top: the bolt opens, rounds go in one by one, the bolt closes. */
function boltReload(context: ClipContext): Draft {
  if (!context.parts.boltHandle || !context.parts.bolt) return { tweens: [], events: [], end: UNIT }
  return {
    tweens: [
      turn('boltHandle', 'x', 0, 0.05, 0, BOLT_TURN),
      move('boltHandle', 'x', 0.05, 0.07, 0, BOLT_TRAVEL),
      move('bolt', 'x', 0.05, 0.07, 0, BOLT_TRAVEL),
      move('boltHandle', 'x', 0.86, 0.07, BOLT_TRAVEL, 0),
      move('bolt', 'x', 0.86, 0.07, BOLT_TRAVEL, 0),
      turn('boltHandle', 'x', 0.93, 0.05, BOLT_TURN, 0),
    ],
    events: [sound(0, 'bolt_lift'), sound(0.05, 'bolt_pull'), sound(0.86, 'bolt_push'), sound(0.95, 'bolt_lock'), ...feedTrip(0.14, 0.3, 0.55, 0.84)],
    end: UNIT,
  }
}

/** A semi-automatic with an internal magazine: the bolt back, rounds in from the top, the bolt forward. */
function internalMagazineReload(context: ClipContext): Draft {
  const travel = strokeOf(context.parts)
  return { tweens: context.parts.bolt ? [move('bolt', 'x', 0, 0.04, 0, travel), move('bolt', 'x', 0.89, 0.04, travel, 0)] : [], events: [...(context.parts.bolt ? [sound(0.04, 'charging_handle_pull'), sound(0.89, 'charging_handle_release')] : []), ...feedTrip(0.12, 0.3, 0.55, 0.84)], end: UNIT }
}

/** The rocket launchers and flamethrowers: a round slid in, a disposable tube dropped and a new one seated, a hinged breech, or a tank swapped (needle sweeps). */
function heavyReload(context: ClipContext): Draft {
  const { parts, family } = context
  if (family === 'flame') return { tweens: parts.gauge ? [turn('gauge', 'z', 0, 1, -2.4, 0)] : [], events: feedTrip(0.1, 0.35, 0.7, 1.05), end: 1.1 }
  if (parts.disposable) {
    return {
      tweens: [move(ROOT, 'y', 0.6, 0, 0, -0.6), move(ROOT, 'y', 0.6, 0.5, -0.6, 0)],
      events: [cue(0, 'drop_tube'), sound(0, 'tube_drop'), cue(0.6, 'seat_tube'), sound(1.08, 'tube_seat'), ...feedTrip(0.05, 0.3, 0.6, 1.05)],
      end: 1.15,
    }
  }
  if (parts.round) {
    return {
      // the rocket comes out of the bag and is slid into the tube from the front
      tweens: [move('round', 'x', 0.45, 0, 0, 0.45), move('round', 'y', 0.45, 0, 0, 0.12), move('round', 'x', 0.45, 0.55, 0.45, 0), move('round', 'y', 0.45, 0.55, 0.12, 0)],
      events: [cue(0.45, 'show_round'), sound(0.45, 'rocket_load'), sound(1.0, 'rocket_seat'), ...feedTrip(0.05, 0.22, 0.45, 1.05)],
      end: 1.1,
    }
  }
  return {
    tweens: [turn('breech_0', 'y', 0, 0.25, 0, -1.6), turn('breech_0', 'y', 0.76, 0.22, -1.6, 0)],
    events: [sound(0, 'breech_open'), cue(0.3, 'breech_round'), sound(0.3, 'grenade_load'), sound(0.96, 'breech_close'), ...feedTrip(0.08, 0.18, 0.3, 0.96)],
    end: 1.05,
  }
}

/** A bow: the drawing hand takes a new arrow from the quiver at the hip and nocks it (the viewmodel draws it on the string once the reload ends). */
const nockReload = (): Draft => ({ tweens: [], events: [sound(0.75, 'shell_insert'), ...feedTrip(0.05, 0.35, 0.75, 1)], end: 1 })

/**
 * A bow nocked with the arrow the hand already holds (`in_hand`: one picked up while the bow was empty, carried by the host to the string): the drawing hand is at the nock from the start,
 * fits the arrow on the string (on it from the first frame, `FeedHand.seated`) and settles back on the string; mirrored with the hold for a left-handed archer.
 */
const nockFromHand = (): Draft => ({ tweens: [], events: [sound(0.3, 'shell_insert'), ...heldTrip(1)], end: 1 })

/**
 * A crossbow (`ModelParts.drawn` `loaded`): the right hand takes the string at the front and pulls it back to its latch (the viewmodel moves the string with the hand while it works it,
 * up to `fetch`), then fetches a bolt from the quiver and lays it on the rail.
 */
const cockReload = (): Draft => ({ tweens: [], events: [sound(0.45, 'bolt_lock'), sound(0.85, 'shell_insert'), ...feedTrip(0.45, 0.62, 0.85, 1)], end: 1 })

const isTube = (context: ClipContext): boolean => ['pump', 'semi12', 'lever'].includes(context.family)

function draftFor(context: ClipContext, kind: Exclude<ReloadKind, 'in_hand'>): Draft | undefined {
  const { parts, family } = context
  if (family === 'rocket' || family === 'flame') return heavyReload(context)
  if (family === 'bow') return context.parts.drawn === 'loaded' ? cockReload() : nockReload()
  if (parts.mag) return magazineReload(context, kind)
  if (REVOLVING.has(family) && parts.crane) return revolverReload(kind)
  if (family === 'break' && parts.barrels) return breakReload(parts.breech?.length ?? 2)
  if (family === 'belt' && parts.cover && parts.belt) return beltReload(context)
  if (isTube(context)) return tubeReload(context, kind)
  if (family === 'bolt') return boltReload(context)
  if (family === 'semiint') return internalMagazineReload(context)
  return undefined
}

/** The stages of the rule's reload as markers of the clip, at the fractions the rule puts them. */
const markers = (context: ClipContext, kind: Exclude<ReloadKind, 'in_hand'>, duration: number): AnimationEventSpec[] =>
  context.reloadFamily ? RELOAD_STAGES[context.reloadFamily][kind].map((entry) => stage(entry.stage, entry.at * duration)) : []

/** The reload of a round already in the hand (`reload_in_hand`), for the weapons whose hand puts one in where it is (a bow's string); none for the rest, which play `reload`. */
const heldDraftFor = (context: ClipContext): Draft | undefined => (context.family === 'bow' && context.parts.drawn !== 'loaded' ? nockFromHand() : undefined)

/** `reload` (a magazine swap or the like), `reload_empty`, `reload_one_by_one` and `reload_in_hand`, each only when it differs from the first. */
export function reloadClips(context: ClipContext): AnimationClipSpec[] {
  const clips = loadClips(context)
  const held = clips.length > 0 ? heldDraftFor(context) : undefined
  return held ? [...clips, composeClip('reload_in_hand', held.tweens, held.events, held.end)] : clips
}

function loadClips(context: ClipContext): AnimationClipSpec[] {
  const clips: AnimationClipSpec[] = []
  let first: AnimationClipSpec | undefined
  for (const kind of KINDS) {
    const draft = draftFor(context, kind)
    if (!draft) return []
    const clip = composeClip(kind === 'tactical' ? 'reload' : `reload_${kind}`, draft.tweens, [...draft.events, ...markers(context, kind, draft.end)], draft.end)
    if (!first) first = clip
    else if (JSON.stringify({ ...clip, id: first.id }) === JSON.stringify(first)) continue
    clips.push(clip)
  }
  return clips.length > 0 ? clips : first ? [renamed(first, 'reload')] : []
}

/** How long the hand takes to put one round in: the shooting hand goes to the port, drops it in and comes back (the rule's seconds per round are longer, the hand waits on the grip between two). */
export const FEED_SECONDS = 0.4

/** One more round goes in while a tube, a top-loaded or a revolver loads round by round. */
export function feedClip(context: ClipContext): AnimationClipSpec | undefined {
  const { family } = context
  if (REVOLVING.has(family)) return composeClip('feed', [], [cue(0.16, 'move_in', { from: 'chambers', next: true }), sound(0.16, 'shell_insert'), ...feedTrip(0, 0.08, 0.16, 0.24)], 0.24)
  if (family === 'bolt' || family === 'semiint') return composeClip('feed', [], [cue(0.26, 'move_in', { from: 'topLoad' }), sound(0.26, 'shell_insert'), ...feedTrip(0, 0.12, 0.26, FEED_SECONDS)], FEED_SECONDS)
  if (isTube(context)) return composeClip('feed', [], [cue(0.26, 'move_in', { from: 'loadPort' }), sound(0.26, 'shell_insert'), ...feedTrip(0, 0.12, 0.26, FEED_SECONDS)], FEED_SECONDS)
  return undefined
}
