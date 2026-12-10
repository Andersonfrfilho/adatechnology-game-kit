// A rocket leaving its tube, as layers the engine mixes: the low thump of the tube, the dry crack of the charge, the recorded burst, and the
// field's echo that grows with the distance. The motor in flight is not here: it rides the round (a loop placed on it, `LoopSet.velocity` of
// game-audio for the Doppler) only while its sustainer burns (`ExplosiveBody.motorBurning` of game-weapons).
import type { KIT_SAMPLE_CUTS } from '@adatechnology/game-audio'

import { SPEED_OF_SOUND } from './gunshot'

/** Metres at which a launch is heard at half its level. */
export const LAUNCH_HALF_AT = 40
/** Metres at which the crack is at half the rest of the launch: the air takes the highs first. */
const CRACK_HALF_AT = 60
/** Metres at which the echo of the field is half of what arrives: near, the direct sound is most of it; far, the echo is. */
const TAIL_HALF_AT = 100
/** The least share of the echo, beside the tube. */
const TAIL_MIN_SHARE = 0.2
/** Seconds the first reflections of the field come after the direct sound. */
const ECHO_GAP = 0.12

/** The recorded burst of the tube: the start of each `rocket_launch` take, without the motor's hiss after it (a cut of game-audio's kit bank, `KIT_SAMPLE_CUTS`). */
export const ROCKET_BLAST_SAMPLE = 'rocket_launch_blast' satisfies keyof typeof KIT_SAMPLE_CUTS
/** A recording of the field's echo a host may register (the kit ships none): played for the `tail` layer, from its start, instead of the synthesized one. */
export const ROCKET_TAIL_SAMPLE = 'rocket_launch_tail'
/** The level of the synthesized echo for a `tail` layer of level 1 (a recording of it plays at the layer's level). */
export const TAIL_SYNTH_GAIN = 0.45

export type RocketLaunchLayer =
  /** The tube's low boom: a sine falling `frequency` → `to` over `seconds`, with a lowpass noise body. */
  | { readonly layer: 'thump'; readonly at: number; readonly gain: number; readonly frequency: number; readonly to: number; readonly seconds: number }
  /** The charge's short dry transient: highpass noise. */
  | { readonly layer: 'crack'; readonly at: number; readonly gain: number; readonly frequency: number; readonly seconds: number }
  /** The recorded burst (`ROCKET_BLAST_SAMPLE`). */
  | { readonly layer: 'blast'; readonly at: number; readonly gain: number; readonly sample: string }
  /** The field's echo: a long dark tail sent to the reverb, later, darker and a larger share of the sound the farther the listener is (`gain` 0..1; the synthesized one at `TAIL_SYNTH_GAIN` of it). */
  | { readonly layer: 'tail'; readonly at: number; readonly gain: number; readonly frequency: number; readonly seconds: number }

export type RocketLaunchInput = {
  /** Metres from the listener (0: the shooter's own launch). */
  readonly distance?: number
  readonly volume?: number
}

/** The layers of a rocket launch heard at `distance` (pure): every layer arrives `distance / c` late, the echo `ECHO_GAP` after it. */
export function computeRocketLaunch(input: RocketLaunchInput = {}): readonly RocketLaunchLayer[] {
  const distance = Math.max(0, input.distance ?? 0)
  const volume = Math.max(0, input.volume ?? 1)
  const direct = Math.min(1, volume / (1 + distance / LAUNCH_HALF_AT))
  const arrival = distance / SPEED_OF_SOUND
  const share = Math.max(TAIL_MIN_SHARE, distance / (distance + TAIL_HALF_AT))
  return [
    { layer: 'thump', at: arrival, gain: 0.8 * direct, frequency: 90, to: 35, seconds: 0.5 },
    { layer: 'crack', at: arrival, gain: (0.4 * direct) / (1 + distance / CRACK_HALF_AT), frequency: 2500, seconds: 0.03 },
    { layer: 'blast', at: arrival, gain: direct, sample: ROCKET_BLAST_SAMPLE },
    { layer: 'tail', at: arrival + ECHO_GAP, gain: (Math.min(1, volume) * share) / (1 + distance / (4 * LAUNCH_HALF_AT)), frequency: 1200 / (1 + distance / 150), seconds: 1.4 + Math.min(1.2, distance / 250) },
  ]
}
