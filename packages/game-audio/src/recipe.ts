/**
 * Sound recipes are data. A recipe says which nodes a sound has and which numbers drive them; ranges are drawn when the sound is planned, in
 * the order the fields are written (see `planSound`), so a recipe ported from a team routine draws its random numbers in the routine's order.
 */

export const BUS_IDS = ['weapons', 'voices', 'world', 'ambience', 'weather', 'ui'] as const
export type BusId = (typeof BUS_IDS)[number]

/** A named number: from `PlayOptions.params` or the recipe's `vars`, times `scale`, plus `add`. */
export type ParamRef = { readonly param: string; readonly scale?: number; readonly add?: number }

/** A number, a `[min, max]` drawn uniformly (`min + random × (max − min)`), or a named number. */
export type Range = number | readonly [min: number, max: number] | ParamRef

/** Seconds from the layer start: a range, the layer `'duration'`, or `'0.6d'` (0.6 × the layer duration). */
export type Time = Range | 'duration' | `${number}d`

export type Curve = 'linear' | 'exp'

/**
 * How an AudioParam moves:
 * - `{ set }` assigns `.value`;
 * - `{ set, to, curve, over }` assigns `.value`, then ramps to `to` at `over`;
 * - `{ from }` calls `setValueAtTime(from)` at the start; with `to`, `curve` and `over` it then ramps to `to` (`'from'` is the value drawn for `from`: the art scene ramps a tone back to its own start when it gives no end).
 */
export type Automation =
  | { readonly set: Range; readonly to?: Range | 'from'; readonly curve?: Curve; readonly over?: Time }
  | { readonly from: Range; readonly to?: Range | 'from'; readonly curve?: Curve; readonly over?: Time }

/**
 * One gain point: time (seconds, or `'0.6d'`), value and how it is reached (`set` = `setValueAtTime`, or a ramp). The value is multiplied by the
 * layer level (volume, distance and layer gain) except when the fourth item is `'fixed'` (the floor a ramp falls to, such as 0.001).
 */
export type EnvelopePoint =
  | readonly [time: number | `${number}d`, value: number, curve: 'set' | Curve]
  | readonly [time: number | `${number}d`, value: number, curve: 'set' | Curve, fixed: 'fixed']
export type Envelope = readonly EnvelopePoint[]

export type FilterSpec = {
  readonly type: BiquadFilterType
  readonly frequency: Automation
  readonly q?: Range
  /** The BiquadFilter gain (shelf and peaking types). */
  readonly gain?: Range
  /** A gain node after the filter, for a parallel bank where each band has its own level (the game's scream formants). */
  readonly level?: Range
}

export type FilterBank = { readonly mode: 'serial' | 'parallel'; readonly bank: readonly FilterSpec[] }

/** An LFO. `depth` is absolute, or a factor of the source start frequency. With `base`, gain modulation goes through its own gain stage (the game rotor). */
export type Modulator = {
  readonly target: 'gain' | 'frequency'
  /** Left out, the oscillator keeps its default (sine) and no type is set. */
  readonly wave?: OscillatorType
  readonly rate: Range
  readonly depth: Range | { readonly scaleOf: 'frequency'; readonly factor: number }
  readonly base?: number
}

/**
 * Noise from the engine's seeded buffer. `offset` is where playback starts in it: `'random'` (random × `offsetScale`, default 1), `'fit'`
 * (random × (buffer length − duration)) or seconds. `loop` sets the source to loop (the art scene sets it on every noise source).
 */
export type NoiseSource = {
  readonly kind: 'noise'
  readonly offset?: 'random' | 'fit' | number
  readonly offsetScale?: number
  readonly loop?: boolean
}

export type OscSource = { readonly kind: 'osc'; readonly wave: OscillatorType; readonly frequency: Automation }

/** The art scene's `voice`: an oscillator with vibrato through formant bands, plus a band of breath noise, summed and boosted. */
export type FormantVoiceSource = {
  readonly kind: 'formant_voice'
  readonly wave: OscillatorType
  readonly frequency: Automation
  /** Vibrato rate, and depth as a factor of the start frequency. */
  readonly vibrato: { readonly rate: Range; readonly depth: number }
  readonly formants: readonly { readonly frequency: Range; readonly q: number }[]
  readonly breath: { readonly frequency: Range; readonly q: number; readonly gain: Range }
  readonly mix: number
}

export type LayerSource = NoiseSource | OscSource | FormantVoiceSource

export type Layer = {
  /** Start, seconds after the sound starts. */
  readonly at?: Range
  /** Overrides the recipe duration for this layer. */
  readonly duration?: Range
  /** Seconds the source keeps running after the duration (the `+ 0.05` of the team routines). Default: the recipe's, else 0.05. */
  readonly tail?: number
  /** The layer played `count` times, `spacing` seconds apart (the game's animal calls). */
  readonly repeat?: { readonly count: number; readonly spacing: number }
  /** Layer level before distance. Default 1. */
  readonly gain?: Range
  /** Send to the reverb, 0..1 or more (the art scene uses up to 1.2). */
  readonly wet?: number
  readonly source: LayerSource
  readonly filters?: FilterBank
  readonly modulators?: readonly Modulator[]
  readonly envelope: Envelope
}

/**
 * Distance falloff of a sound's level:
 * - `inverse_square`: `volume / (1 + d² × k)`; `cutoffK` also divides every lowpass cutoff by `1 + d × cutoffK` (the game's muffling);
 * - `linear`: `max(0, 1 − d / range)`, silent at or below `minGain`;
 * - `none`: no distance.
 * `scale` multiplies the level (the game's boom is 1.4 at the source), and below `minGain` the sound is not played.
 */
export type Falloff =
  | { readonly model: 'inverse_square'; readonly k: number; readonly minGain?: number; readonly cutoffK?: number; readonly scale?: number }
  | { readonly model: 'linear'; readonly range: number; readonly minGain?: number; readonly scale?: number }
  | { readonly model: 'none' }

/**
 * The order the realizer creates and wires the nodes in. Each one is the order of the team routine it reproduces, so the trace of the SDK
 * matches the trace of the team code node for node:
 * - `layered` (default): the art scene's `sNoise`, `sTone` and `voice`; every layer has its own output stage (distance gain, pan, reverb send);
 * - `burst`: the game's `sfx` (jogo L62089);
 * - `scream`: the game's `grito` (L62128);
 * - `groan`: the game's `voz` (L62143);
 * - `boom`: the game's `boom` (L68278);
 * - `static`: the game's `chiado` (L69998);
 * - `chord`: the game's `buzina` (L70272);
 * - `calls`: the game's `bichoSom` (L66625);
 * - `siren`: the art scene's `siren` (L1369);
 * - `weapon`: the weapon audio of the kit (`weapons-three`): per layer a filtered noise burst or an oscillator, then its own gain, chained to the bus.
 * Every order but `layered` puts the level into the envelope and connects straight to the bus.
 */
export const BUILD_ORDERS = ['layered', 'burst', 'scream', 'groan', 'boom', 'static', 'chord', 'calls', 'siren', 'weapon'] as const
export type BuildOrder = (typeof BUILD_ORDERS)[number]

export type SoundRecipe = {
  readonly id: string
  readonly bus: BusId
  readonly order?: BuildOrder
  /** Named numbers drawn first, in the order written; layers read them with `{ param }`. */
  readonly vars?: Readonly<Record<string, Range>>
  readonly duration?: Range
  readonly tail?: number
  readonly layers: readonly Layer[]
  readonly falloff?: Falloff
  /** Stereo pan from the listener (the art scene's `panFor`). Only the `layered` order has an output stage to pan. */
  readonly pan?: boolean
  /** Voice group for the limiter (`undead_voice`...). */
  readonly group?: string
  /** Limiter priority; default from the bus (weapons > voices > world > ambience). */
  readonly priority?: number
  /**
   * The team routine creates nodes before it checks the level (the game's `bichoSom` creates its gain and filter first): a silent sound is kept as
   * a plan with `silent: true` so the realizer repeats those nodes. Off by default.
   */
  readonly keepSilent?: boolean
  /** Where the numbers come from: `"jogo:L62128"`, `"cena:L1342"`, or `"sdk"` for values the kit chose. */
  readonly sources: readonly string[]
}

/**
 * The order the loop realizer creates the nodes in:
 * - `game_loop`: the game's `loopSet` (L62109): gain and filter first, nodes created the first time the volume passes `startAbove`, gain from 0;
 * - `chain_loop`: the art scene's loops in `initAudio` (L1314–1316): source, filters, gain at its starting volume, created when the loop opens.
 */
export type LoopOrder = 'game_loop' | 'chain_loop'

export type LoopRecipe = {
  readonly id: string
  readonly bus: BusId
  readonly order?: LoopOrder
  /** An oscillator loop may leave the frequency out: it starts at the default and `set({ frequency })` glides it (the game's motor). */
  readonly source: (NoiseSource & { readonly loop: true }) | { readonly kind: 'osc'; readonly wave: OscillatorType; readonly frequency?: Automation; readonly loop: true }
  readonly filters?: FilterBank
  readonly modulators?: readonly Modulator[]
  /** `setTargetAtTime` time constants (jogo L62125–62126: 0.15 for the volume, 0.08 for the frequency). */
  readonly smoothing?: { readonly volume: number; readonly frequency: number }
  /** Nodes are created the first time the volume reaches this (jogo L62112: 0.002). */
  readonly startAbove?: number
  /** Volume the gain starts at when the loop opens (`chain_loop`). */
  readonly volume?: number
  /**
   * Distance falloff of the loop, applied each time `set` gives a `position` (an engine, a fire, a skid heard from where it is). Left out, the loop is
   * heard at the listener, as the team loops are. `cutoffK` also lowers the first filter's cutoff with the distance, as it does for one-shots.
   */
  readonly falloff?: Falloff
  /** Stereo pan from the listener, from the `position` of each `set` (a panner after the gain). Off by default. */
  readonly pan?: boolean
  readonly sources: readonly string[]
}

/**
 * One id that plays one of several recipes (the takes of a footstep, of a punch): `play(id)` draws a variant, never the one it played last time (unless
 * `repeat`), and plays it at a rate drawn from `rate` (1.04 is 4% higher and 4% shorter; see `retunePlan`), so ten footsteps never sound like one.
 */
export type SoundSet = {
  readonly id: string
  /** Recipe ids, at least one. */
  readonly variants: readonly string[]
  /** `[min, max]` of the playback rate (pitch and speed together). Default `[1, 1]`. */
  readonly rate?: readonly [min: number, max: number]
  /** Allow the same variant twice in a row (default false). */
  readonly repeat?: boolean
}

export type SoundBank = {
  readonly id: string
  readonly sounds?: readonly SoundRecipe[]
  readonly loops?: readonly LoopRecipe[]
  readonly sets?: readonly SoundSet[]
  /** Sounds played from recorded files (see `sample.ts`). A sample and a recipe may share an id: the sample plays once its files are loaded. */
  readonly samples?: readonly SampleSound[]
  /**
   * Ids of this bank that play the takes of a sample sound registered by another bank (a manifest's file id), resolved when the id is looked up, so
   * the order the banks register in does not matter. A sample of the alias's own id, when one is registered, wins.
   */
  readonly sampleAliases?: readonly SampleAlias[]
}

/**
 * One id answered by the takes of another sample sound (`file`): `engine_car_low` by `engine_loop_car_idle`. The other numbers replace the file's;
 * `offset` and `duration` trim every take (one recording holding the start, the run and the stop gives each its own id). The recipe or loop of `id`
 * stays as the fallback while the files load or where they are missing.
 */
export type SampleAlias = {
  readonly id: string
  readonly file: string
  /**
   * Keep only the takes whose url contains this (`_01.`): a trim measured on one recording must not land on another take of the same file id,
   * which may be longer and hold something else at that time.
   */
  readonly only?: string
  readonly offset?: number
  readonly duration?: number
  readonly loop?: SampleSound['loop']
  readonly baseFrequency?: number
  readonly gain?: number
  readonly pitch?: number
  readonly falloff?: Falloff
}

// ----- sounds from recorded files (planned by `planSample` in sample.ts; the types live here so the bank has them without an import cycle)

/** One take: a file and its own trim (linear gain, default 1). */
export type SampleRef = {
  readonly url: string
  readonly gain?: number
  /** Seconds into the file the take starts at (default 0). A looping take starts there the first time round. */
  readonly offset?: number
  /** Seconds of the file the take plays (default to its end); a trimmed one-shot fades out over its last 40 ms, so the cut does not click. */
  readonly duration?: number
}

/** Where a sound happens: a closed room rings short and dense, the open field long and thin. */
export type SampleEnvironment = 'indoor' | 'outdoor'

/** Where the near take hands over to the far one: all near up to `from` metres, all far from `to`, an equal-power crossfade between. */
export type SampleCrossover = { readonly from: number; readonly to: number }

export type SampleTail = {
  readonly indoor?: readonly SampleRef[]
  readonly outdoor?: readonly SampleRef[]
  /** Level of the tail against the dry take (default 0.6). */
  readonly gain?: number
  /** Seconds after the start (default 0: the tail file carries its own pre-delay). */
  readonly at?: number
}

/**
 * A set of takes for a strength of the action (criterion C7: a light blow, a heavy one, a car at 10 or 60 km/h): from `from` (0..1) up, these takes
 * replace `close` and `far`. The tier played is the last one whose `from` is at or below `PlayOptions.intensity`.
 */
export type SampleTier = {
  readonly name: string
  readonly from: number
  readonly close: readonly SampleRef[]
  readonly far?: readonly SampleRef[]
}

/**
 * What a sound does to the others while it rings: the buses it names dip by `depth` (0 to 1, the share of their level it takes away at full level; a
 * quieter play takes less) at once, stay there for `hold` seconds and come back in `release`. A gunshot is heard over a horde because the horde gives way.
 */
export type SampleDuck = { readonly buses: readonly BusId[]; readonly depth: number; readonly hold: number; readonly release: number }

export type SampleSound = {
  readonly id: string
  readonly bus: BusId
  /** The takes heard near; at least one (the criteria ask four for a sound heard all the time). */
  readonly close: readonly SampleRef[]
  /** The takes heard far; without them the near take plays at every distance (muffled by the lowpass). */
  readonly far?: readonly SampleRef[]
  /** Takes by strength (light, medium, heavy), in rising `from`; without `intensity` the near takes above play. */
  readonly tiers?: readonly SampleTier[]
  /** Default `{ from: 30, to: 80 }`. */
  readonly crossover?: SampleCrossover
  readonly tail?: SampleTail
  /** ± fraction of the playback rate drawn per play (default 0.04: ±4 %, inside the 3–5 % of the criteria). 0 plays every take at its pitch. */
  readonly pitch?: number
  /** Level of the sound (default 1). */
  readonly gain?: number
  /** Default `{ model: 'inverse_square', k: 0.002, minGain: 0.002 }`: a recorded take already sounds near or far, so the curve is gentler than a recipe's. */
  readonly falloff?: Falloff
  /** The lowpass cutoff is `20000 / (1 + d × cutoffK)` Hz (default 0.01: 10 kHz at 100 m). 0 turns the distance lowpass off. */
  readonly cutoffK?: number
  /** Stereo pan from the listener (default true). */
  readonly pan?: boolean
  readonly group?: string
  readonly priority?: number
  /**
   * At most `voices` plays of this sound ring at once: a new one fades the oldest out in `fade` seconds (default 0.03) at its own start. Rapid fire
   * then stays shot by shot instead of a wall of overlapping takes (criterion C9). Without it every play rings to its end.
   */
  readonly choke?: { readonly voices: number; readonly fade?: number }
  /**
   * A continuous sound (fire, rain, an engine idling) that `engine.loop(id)` plays: the near takes chained without a seam, each crossed into the next
   * in `crossfade` seconds (default 0.25, equal power), never the same take twice in a row. While the files load, the recipe loop of `fallback`
   * (or of the same id) plays. `play(id)` still plays one take as a one-shot.
   */
  readonly loop?: boolean | { readonly crossfade?: number }
  /**
   * The frequency the recording of a loop sounds at (an engine's firing frequency at the RPM it was recorded at): `set({ frequency })` then plays
   * the takes at `frequency / baseFrequency`, gliding, as an oscillator loop follows it. Without it the loop keeps the pitch of its files.
   */
  readonly baseFrequency?: number
  /** A recipe id the engine plays while the files are not loaded yet (or failed): the synthesized sound stays as the fallback. */
  readonly fallback?: string
  /** Nothing plays while the files load, in place of the recipe: for a sound whose recipe is so unlike the recording that the change is heard. */
  readonly silentWhileLoading?: boolean
  readonly ducks?: SampleDuck
  /** Where each file came from: `"freesound:123456 autor CC0"`, or `"sdk"` for files the kit made. */
  readonly sources: readonly string[]
  /** The licence of the files when one is declared (a local pack's entry); the sound panel lists those that are not CC0 / CC-BY. */
  readonly license?: string
}
