import type { PistolWhip } from '@adatechnology/game-weapons'

import { RELOAD_SAMPLE_HITS } from '../audio/samples'
import { FITS, PRESS } from './sidearm-accessories'
import { CYLINDER_SWAP } from './sidearm-cylinder'
import { HAMMERS } from './sidearm-hammer'
import { LEVERS } from './sidearm-levers'
import { RACKS, TAP } from './sidearm-slide'
import type { SidearmAction } from './sidearm-action'
import type { OnSidearmSound, SidearmSound } from './sidearm-sound'

type Cue = readonly [at: number, id: SidearmSound]

export interface SidearmMoments { readonly dropped: number; readonly on: number; readonly under: number; readonly home: number; readonly rackBack: number; readonly slideHome: number }
export interface HolsterMoments { readonly over: number; readonly home: number; readonly end: number }

const racked = ({ back, home }: { readonly back: number; readonly home: number }): readonly Cue[] => [[back, 'charging_handle_pull'], [home, 'slide_release']]

/** The sounds of every action, by their moments. An `inspect` makes none; the rule that turns a safety or a selector sounds it itself. */
export const cuesOf = (at: SidearmMoments, put: HolsterMoments, whip: Pick<PistolWhip, 'lands'> | null = null): Readonly<Record<SidearmAction, readonly Cue[]>> => {
  const change: readonly Cue[] = [[at.dropped, 'mag_release'], [at.dropped + 0.05, 'mag_out'], [at.under + 0.06, 'mag_insert'], [at.home, 'mag_seat']]
  return {
    reload: change,
    reload_empty: [...change, [at.rackBack, 'charging_handle_pull'], [at.slideHome, 'slide_release']],
    holster: [[put.home, 'weapon_holster']],
    draw: [[put.end - put.home + 0.02, 'weapon_holster']],
    rack: racked(RACKS.rack),
    clear: [[TAP.hit, 'mag_seat'], ...racked(RACKS.clear)],
    check: racked(RACKS.check),
    inspect: [],
    // of a gun fed by magazines, whose hands sound them themselves (`createMagazineGunActions`)
    hold_open: [],
    let_go: [],
    cock: [[HAMMERS.cock.to - 0.03, 'hammer_cock']],
    decock: [[HAMMERS.decock.to, 'hammer_down']],
    safety_on: [],
    safety_off: [],
    lower: [[LEVERS.to, 'hammer_down']],
    burst: [],
    single_shots: [],
    fit: [[FITS.home, 'attach']],
    remove: [[FITS.end - FITS.home, 'attach']],
    press: [[PRESS.clicks, 'light_click']],
    whip: whip ? [[whip.lands, 'pistol_swing']] : [],
  }
}

/** The sounds of a revolver's reload (`CYLINDER_SWAP`). */
export const CYLINDER_CUES: readonly Cue[] = [[CYLINDER_SWAP.open, 'cylinder_open'], [CYLINDER_SWAP.pushed, 'cylinder_eject'], [CYLINDER_SWAP.home, 'speedloader'], [CYLINDER_SWAP.closed, 'cylinder_close']]

/** Plays the cues of `cues` whose time comes between `before` and `now` (action seconds, `pace` of them to a second). */
export const playCues = (cues: readonly Cue[], before: number, now: number, pace: number, play: OnSidearmSound): void => {
  for (const [at, id] of cues) {
    const early = Math.min(at, (RELOAD_SAMPLE_HITS[id] ?? 0) * pace)
    const starts = at - early
    if (starts >= before && starts < now) play(id, { lead: early / pace })
  }
}
