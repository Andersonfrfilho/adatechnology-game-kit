import { RELOAD_SAMPLE_HITS } from '../audio/samples'
import { FITS, PRESS } from './sidearm-accessories'
import { CYLINDER_SWAP } from './sidearm-cylinder'
import { HAMMERS } from './sidearm-hammer'
import { LEVERS } from './sidearm-levers'
import { RACKS, TAP } from './sidearm-slide'
import type { SidearmAction } from './sidearm-actions'

/**
 * What a handgun sounds like in the hands, each sound at the instant its part stops: ids of `WeaponAudio.cue` (`mag_seat`, `slide_release`...), `weapon_holster` of the catalogue of
 * game-audio, and what lands on the ground (`casing_lands`, `magazine_lands`), which the host gives to `casing` and `thud` with the floor it knows.
 */
export type SidearmSound = 'mag_release' | 'mag_out' | 'mag_insert' | 'mag_seat' | 'charging_handle_pull' | 'slide_release' | 'weapon_holster' | 'hammer_cock' | 'hammer_down' | 'attach' | 'light_click' | 'casing_lands' | 'magazine_lands' | 'cylinder_open' | 'cylinder_eject' | 'speedloader' | 'cylinder_close'
export type OnSidearmSound = (id: SidearmSound, detail: { /** The seconds until the part stops: a recording begins that much before its hit. */ readonly lead: number; /** Down speed of what lands, metres a second. */ readonly speed?: number }) => void
type Cue = readonly [at: number, id: SidearmSound]

export interface SidearmMoments { readonly dropped: number; readonly on: number; readonly under: number; readonly home: number; readonly rackBack: number; readonly slideHome: number }
export interface HolsterMoments { readonly over: number; readonly home: number; readonly end: number }

const racked = ({ back, home }: { readonly back: number; readonly home: number }): readonly Cue[] => [[back, 'charging_handle_pull'], [home, 'slide_release']]

/** The sounds of every action, by their moments. An `inspect` makes none; the rule that turns a safety or a selector sounds it itself. */
export const cuesOf = (at: SidearmMoments, put: HolsterMoments): Readonly<Record<SidearmAction, readonly Cue[]>> => {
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
