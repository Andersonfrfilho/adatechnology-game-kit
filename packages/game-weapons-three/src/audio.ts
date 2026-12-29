// Weapon sounds: synthesized with WebAudio, and with `samples` the recorded shots and reload steps of game-audio's sfx (the synthesized sound stays
// as the fallback until the files are loaded). Every call is a no-op where there is no AudioContext (tests, workers), and the context is only
// created on the first sound, which comes from a click or a key (browsers allow it).
// The numbers live in ./audio/*: `computeShotSound` is pure and this file only turns its result into nodes.
import { warnOnce } from '@adatechnology/game-contracts'
import { MIX_PROFILES, createAudioEngine } from '@adatechnology/game-audio'
import type { AudioEngine } from '@adatechnology/game-audio'
import type { WeaponEvent } from '@adatechnology/game-weapons'

import { HAND_SOUNDS, MECHANICAL_SOUNDS, mechanicalSoundOf } from './audio/mechanical-sounds'
import { BURST_IDS, GUNSHOT_IDS, SCENE_NOISE_IDS, SCENE_TONE_IDS, TONE_IDS, classBurstId, weaponRecipes } from './audio/recipes'
import { computeGunshot, pickTake } from './audio/gunshot'
import { computeCasingSound, magazineDropId } from './audio/casing-sound'
import { computeFlyby } from './audio/flyby'
import { LAUNCH_HALF_AT, ROCKET_BLAST_SAMPLE, ROCKET_TAIL_SAMPLE, TAIL_SYNTH_GAIN, computeRocketLaunch } from './audio/rocket-launch'
import type { RocketLaunchLayer } from './audio/rocket-launch'
import type { FlybyInput, FlybyVoice } from './audio/flyby'
import type { CasingInput, CasingSound, CasingVoice, MagazineDropInput } from './audio/casing-sound'
import type { Gunshot, GunshotInput, GunshotOptions, GunshotSpace, GunshotVoice } from './audio/gunshot'
import type { MechanicalSoundId, SoundStep } from './audio/mechanical-sounds'
import { DEFAULT_SOUND_PROFILE, RELOAD_CUES, reloadCueSteps } from './audio/reload-sounds'
import { CUES_IN_SAMPLE, GUNSHOT_SAMPLE_IDS, WEIGHT_INTENSITY, casingSampleId, weaponNumbersOf, weaponSampleBank } from './audio/samples'
import type { WeaponSampleOptions } from './audio/samples'
import type { SoundProfile } from './audio/reload-sounds'
import { computeShotSound, FALLBACK_SOUND_CLASS, GAME_DISTANCE_CURVE, GAME_SOUND_CLASSES } from './audio/shot-sound'
import type { ShotSound, ShotSoundInput, ShotSoundOptions, SoundClassDef } from './audio/shot-sound'

export { computeShotSound, GAME_SOUND_CLASSES, GAME_DISTANCE_CURVE, DEFAULT_ENERGY_CURVE, CLASS_REFERENCE_ENERGY } from './audio/shot-sound'
export type { ShotSound, ShotSoundInput, ShotSoundOptions, ShotSoundClass, SoundClassDef, DistanceCurve, EnergyCurve } from './audio/shot-sound'
export { computeGunshot, gunshotProfileOf, pickTake, energyOfGunshot, GUNSHOT_PROFILES, GUNSHOT_CALIBER_PROFILES, GUNSHOT_TAKES, SPEED_OF_SOUND } from './audio/gunshot'
export type { Gunshot, GunshotInput, GunshotOptions, GunshotProfile, GunshotProfileId, GunshotFarClass, GunshotSpace, GunshotGroup, GunshotVoice } from './audio/gunshot'
export { computeFlyby } from './audio/flyby'
export { LAUNCH_HALF_AT, ROCKET_BLAST_SAMPLE, ROCKET_TAIL_SAMPLE, TAIL_SYNTH_GAIN, computeRocketLaunch } from './audio/rocket-launch'
export type { RocketLaunchInput, RocketLaunchLayer } from './audio/rocket-launch'
export type { FlybyInput, FlybySound, FlybyVoice } from './audio/flyby'
export { computeCasingSound, casingSurfaceOf, casingKindOf, magazineDropId } from './audio/casing-sound'
export type { CasingInput, CasingSound, CasingVoice, CasingSurface, CasingKind, MagazineDropInput } from './audio/casing-sound'
export { MECHANICAL_SOUNDS, mechanicalSoundOf } from './audio/mechanical-sounds'
export type { MechanicalSoundId, SoundStep } from './audio/mechanical-sounds'
export { RELOAD_CUES, RELOAD_CUE_IDS, DEFAULT_SOUND_PROFILE, reloadCueSteps, soundProfileOf } from './audio/reload-sounds'
export type { ReloadCueId, SoundProfile } from './audio/reload-sounds'
export { CASING_SAMPLE, casingSampleId, CUES_IN_SAMPLE, GUNSHOT_SAMPLE, GUNSHOT_SAMPLE_IDS, LAUNCH_SAMPLE, RELOAD_SAMPLE, RELOAD_SAMPLE_HITS, WEIGHT_INTENSITY, weaponSampleBank, weaponSampleDefaults } from './audio/samples'
export type { WeaponSampleOptions } from './audio/samples'

/** What a reload cue played: its recording, the recording's fitted copy (game-audio/fitted, while the files load or where they are missing), nothing (another cue's recording carries it), or the synthesized steps. */
export type CuePlayed = 'sample' | 'fitted' | 'carried' | 'synth'

/** What sounded for a shot: the recorded takes (`sample`, with the take of each layer) or the synthesized layers (`synth`). */
export type GunshotPlayed = { readonly kind: 'synth' } | { readonly kind: 'fitted'; readonly id: string } | { readonly kind: 'sample'; readonly id: string; readonly layers: readonly { readonly role: string; readonly take: number; readonly rate: number }[] }

/** What a shot adds to the energy and the category: where the listener is and how the weapon is set. */
export type ShotExtras = Pick<ShotSoundInput, 'caliber' | 'distance' | 'volume' | 'suppressed' | 'indoors'> & {
  /** Where the shot is, for the stereo side (the engine's listener is the other end). Left out, the shot is in front (the player's own weapon). */
  readonly position?: readonly [number, number, number]
  /** 0..1, a wall between the shot and the listener (the host's occlusion test): quieter and duller. */
  readonly occlusion?: number
  /** Open field or a room; `indoors: true` means `'indoor'`. Default outdoor. */
  readonly space?: GunshotSpace
}

/** `gunshot` (default): the layered shot of `computeGunshot`. `game`: the game's single class burst (`computeShotSound`), kept for the golden traces. */
export type ShotModel = 'gunshot' | 'game'

export interface WeaponAudioOptions extends ShotSoundOptions {
  /** How a shot is built; default `gunshot`. */
  readonly shotModel?: ShotModel
  /** Tunes the layered gunshot (profiles, calibre links, distance law). */
  readonly gunshot?: GunshotOptions
  /** Pitch spread of a shot, ± this fraction (default 0.04, C5). */
  readonly pitchSpread?: number
  /** Told each gunshot played (profile, take, pitch, space, distance), so a host can log what sounded. */
  readonly onGunshot?: (shot: Gunshot, input: GunshotInput, played: GunshotPlayed) => void
  /** Told each rocket launch: its layers (`computeRocketLaunch`) and what played the burst and the echo (a recording, or synthesized; a burst without a recording is carried by the thump and crack). */
  readonly onLaunch?: (layers: readonly RocketLaunchLayer[], played: RocketLaunchPlayed) => void
  /** Told each case that lands (floor, case type, sample id). */
  readonly onCasing?: (sound: CasingSound, played: 'sample' | 'fitted' | 'synth') => void
  /** Seed of the noise buffer, of the start point in it and of the casing pitch: same seed, same sound. Default 1. */
  readonly seed?: number
  /** Replaces or adds mechanical sounds by id. */
  readonly mechanical?: Readonly<Partial<Record<MechanicalSoundId, readonly SoundStep[]>>>
  /** Replaces or adds the sounds of the reload clip cues by id (`reload-sounds.json` has the ones the kit ships). */
  readonly reloadCues?: Readonly<Record<string, readonly SoundStep[]>>
  /** Where the AudioContext comes from (default: the global one); lets a host or a test lend its own. Not used with `engine`. */
  readonly createContext?: () => AudioContext
  /**
   * A sound engine the host already has (one shared engine mixes, limits and pans every module the same way). The weapon sounds are registered in it
   * and play on its `weapons` bus; `seed` gives them their own random stream, the master volume and the context stay the engine's. Without it the
   * weapon audio makes its own engine with the game mix, no voice limit, and the master at `volume`.
   */
  readonly engine?: AudioEngine
  /**
   * The recorded shots and reload steps (game-audio's `assets/sfx/manifest.json` and where its files are served). A shot of a profile with files
   * plays its takes, a reload cue the takes of the weapon's weight; until they are loaded, and for anything without files, the synthesized sound.
   */
  readonly samples?: WeaponSampleOptions
}

/** Sounds the weapon presentation plays. */
export interface WeaponAudio {
  /** A shot: the layered gunshot of its calibre (close, action, room or field, far) at its distance, or the game's class burst with `shotModel: 'game'`. */
  shot(energyJ: number, category: string, extras?: ShotExtras): void
  /** The parameters `shot` would play with the `game` model (pure). */
  shotSound(input: ShotSoundInput): ShotSound
  /** The voices `shot` plays with the `gunshot` model (pure; give `take` and `pitch` to fix them). */
  gunshot(input: GunshotInput): Gunshot
  /** Dry click of an empty weapon. */
  click(): void
  /** A mechanical sound by id: a reload stage, `dry_fire`, `jam`, `safety_on`... */
  mechanical(id: MechanicalSoundId): void
  /**
   * A cue of a reload clip (`mag_seat`, `charging_handle_pull`, `pump_back`...) for a weapon's profile (the weight of its metal and what it is made
   * of), where the clip says. `lead` is how early the clip started it (seconds before the part reaches its stop): a recording plays at once, its hit
   * that much later; the synthesized steps, whose hit is at their start, wait `lead`.
   */
  cue(id: string, profile?: SoundProfile, lead?: number): CuePlayed
  /** Loads the recorded files now (they load on the first sound otherwise, and the synthesized sound plays meanwhile). */
  loadSamples(): Promise<void>
  /** The mechanical sound of a weapon event, if it has one (reload stages, empty, misfire, fault, clear, safety, mode, feed). */
  event(event: WeaponEvent): void
  /** A sound class of the game by name (`impact`, `flesh`, `glass`...), with the game's distance muffling. */
  play(soundClass: string, volume?: number, distance?: number): void
  /** Magazine out, or the first shell in. */
  reloadStart(category: string): void
  /** Magazine seated and the action racked. */
  reloadEnd(category: string): void
  /** The pump or lever cycling after a shot. */
  cycle(): void
  /** A casing bouncing on the floor (the art scene's single ring; with the `gunshot` model, a pistol case on concrete). */
  clink(): void
  /** A case hitting the floor: its type (pistol, rifle, shell), the floor material, the speed and which bounce. */
  casing(input: CasingInput): void
  /** A bullet passing the listener (shot by someone else): crack when supersonic, whiz when not; `position` is where it passes, for the side. */
  flyby(input: FlybyInput & { readonly position?: readonly [number, number, number] }): void
  /** A magazine landing on the floor: the floor material, the speed and which bounce (all optional). */
  thud(input?: MagazineDropInput): void
  /**
   * A launcher firing at `distance` metres: the "thoomp" of a 40 mm grenade leaving the tube (`grenade`: the host's recording, `LAUNCH_SOUND_IDS`, or a
   * synthesized thump until it loads), or a rocket (`rocket`) as the layers of `computeRocketLaunch`: tube thump, crack, the recorded burst
   * (`ROCKET_BLAST_SAMPLE`, else the host's `rocket_launch`) and the field's echo. Never the blast of an explosion; the motor in flight is the round's.
   */
  launch(kind: LaunchKind, volume?: number, distance?: number): void
  /** Master volume, 0 to 1. */
  setVolume(volume: number): void
  dispose(): void
}

/** What sounded for the burst and the echo of a rocket launch: the id of the recording, or `synth`. */
export type RocketLaunchPlayed = { readonly blast: string; readonly tail: string }

/** What leaves a launcher: a 40 mm grenade (M79, M32, M203) or a rocket (RPG-7, AT4, Carl Gustaf). */
export type LaunchKind = 'grenade' | 'rocket'
/** The recorded sound of each launch (game-audio's sfx manifest, category armas). */
export const LAUNCH_SOUND_IDS: Readonly<Record<LaunchKind, string>> = { grenade: 'launcher_40mm', rocket: 'rocket_launch' }

const NOISE_SECONDS = 1.5
const DEFAULT_SEED = 1

type Tone = { at?: number; seconds: number; gain: number; frequency: number; to?: number; type?: OscillatorType }
type Burst = { at?: number; seconds: number; gain: number; filter: BiquadFilterType; frequency: number; q?: number }

export function createWeaponAudio(volume = 0.6, options: WeaponAudioOptions = {}): WeaponAudio {
  const seed = options.seed ?? DEFAULT_SEED
  const classes: Readonly<Record<string, SoundClassDef>> = { ...GAME_SOUND_CLASSES, ...options.classes }
  const distanceCurve = { ...GAME_DISTANCE_CURVE, ...options.distance }
  const mechanicalTable = { ...MECHANICAL_SOUNDS, ...options.mechanical }
  const cueTable = { ...RELOAD_CUES, ...options.reloadCues }
  const shared = options.engine
  if (!shared) warnOnce('game-weapons-three.own-audio-engine', 'game-weapons-three made an audio engine of its own because the host lent none (options.engine); pass the host engine so the sounds share one mix and one voice limit')
  // own engine: the game mix at the given volume, noise made with the chain, and no voice limit (these sounds are short and the old audio had none)
  const engine: AudioEngine =
    shared ??
    createAudioEngine({
      seed,
      mix: { ...MIX_PROFILES.game!, master: volume, noise: { seconds: NOISE_SECONDS, create: 'eager' } },
      maxVoices: Number.POSITIVE_INFINITY,
      ...(options.createContext ? { createContext: options.createContext } : {}),
    })
  // an own engine draws everything from its one stream (noise first, then the start points), as the old audio did; a shared one gets a stream per module
  const channel = shared && options.seed !== undefined ? shared.channel({ seed }) : engine.channel({})
  engine.register({ id: `weapons_three@${classBurstId(distanceCurve)}`, sounds: weaponRecipes(distanceCurve) })
  const classBurst = classBurstId(distanceCurve)

  // the recorded shots and reload steps: registered now, loaded on the first sound (or `loadSamples`), the synthesized sound until then
  const sampleBank = options.samples ? weaponSampleBank(options.samples) : null
  if (sampleBank) engine.register(sampleBank)
  const sampleIds = new Set((sampleBank?.samples ?? []).map((sample) => sample.id))
  let sampleLoad: Promise<void> | null = null
  const loadSamples = (): Promise<void> => {
    if (sampleIds.size > 0) return (sampleLoad ??= engine.loadSamples([...sampleIds]).then(() => undefined, () => undefined))
    // the host's: asked for by id, so they load too when its bank comes in after this
    return shared ? (sampleLoad ??= shared.loadSamples([...GUNSHOT_SAMPLE_IDS]).then(() => undefined, () => undefined)) : Promise.resolve()
  }
  // recordings the host has on its engine (the kit's files, the owner's) and nobody handed here: they are the weapon's too, at the weapon's numbers.
  // A bank that comes in later replaces them, so what is registered now is looked at each time
  const isWeaponSound = (id: string): boolean => GUNSHOT_SAMPLE_IDS.includes(id) || id in cueTable || id.startsWith('casing_drop_')
  const adopted = new Map<string, unknown>()
  const adopt = (id: string): boolean => {
    const known = shared?.registry.sample(id)
    if (!shared || !known || !isWeaponSound(id)) return false
    if (adopted.get(id) !== known) {
      shared.register({ id: shared.registry.bankOf(id) ?? 'weapons_three_host', samples: [weaponNumbersOf(known)] })
      adopted.set(id, shared.registry.sample(id))
    }
    return true
  }
  const loading = new Set<string>()
  const sampleReady = (id: string): boolean => {
    if (!sampleIds.has(id)) {
      if (!adopt(id)) return false
      if (engine.sampleStatus(id) === 'ready') return true
      if (!loading.has(id)) {
        loading.add(id)
        void engine.loadSamples([id]).catch(() => undefined).then(() => loading.delete(id))
      }
      return false
    }
    if (engine.sampleStatus(id) === 'ready') return true
    void loadSamples()
    return false
  }
  // the fitted copy of a recording (`registerFittedSounds` of game-audio/fitted on the host engine): a set under the sample's id, played while the
  // files load or where they are not on the machine, closer to the recording than the synthesized layers
  const fittedReady = (id: string): boolean => (sampleIds.has(id) || adopt(id)) && engine.registry.sound(id) === undefined && engine.registry.set(id) !== undefined
  // a sound the weapon files do not carry (the bullet passing, the magazine landing): the host's recording, or its set (a fitted copy) with no recipe
  const hostReady = (id: string): boolean => sampleReady(id) || (engine.registry.sound(id) === undefined && engine.registry.set(id) !== undefined)

  // a filtered noise burst with a fast attack and an exponential tail
  const burst = (config: Burst): void => {
    const id = config.filter === 'highpass' ? BURST_IDS.highpass : BURST_IDS.lowpass
    const params = { frequency: config.frequency, q: config.q ?? 0.8, gain: Math.max(config.gain, 0.0002), seconds: config.seconds }
    channel.play(id, { params, ...(config.at ? { delay: config.at } : {}) })
  }

  // the game `sfx`: lowpass noise, gain set at once and an exponential fall to 0.001 (jogo.js L62097-L62110)
  const classBurstAt = (at: number, cutoff: number, gain: number, seconds: number): void => {
    channel.play(classBurst, { params: { cutoff, gain, seconds }, ...(at ? { delay: at } : {}) })
  }

  const tone = (config: Tone): void => {
    const id = config.to ? TONE_IDS.sine_sweep : config.type === 'square' ? TONE_IDS.square : TONE_IDS.sine
    const params = { frequency: config.frequency, gain: Math.max(config.gain, 0.0002), seconds: config.seconds, ...(config.to ? { to: config.to } : {}) }
    channel.play(id, { params, ...(config.at ? { delay: config.at } : {}) })
  }

  const metal = (at: number, frequency: number, gain: number): void => {
    burst({ at, seconds: 0.05, gain, filter: 'highpass', frequency, q: 2 })
    tone({ at, seconds: 0.04, gain: gain * 0.6, frequency: frequency * 0.6, type: 'square' })
  }

  const play = (soundClass: string, classVolume = 1, distance = 0, at = 0): void => {
    const [cutoff, gain, seconds] = classes[soundClass] ?? FALLBACK_SOUND_CLASS
    // the distance goes through the engine's curve (gain / (1 + d² k), cutoff / (1 + d c), silent below minGain)
    channel.play(classBurst, { volume: classVolume, distance, params: { cutoff, gain, seconds }, ...(at ? { delay: at } : {}) })
  }

  // the art scene's sTone and sNoise, heard at the listener
  const sceneTone = (entry: Extract<SoundStep, { layer: 'scene_tone' }>): void => {
    channel.play(SCENE_TONE_IDS[entry.wave], { params: { f: entry.f, f2: entry.f2 ?? entry.f, d: entry.d, vol: entry.vol }, ...(entry.at ? { delay: entry.at } : {}) })
  }
  const sceneNoise = (entry: Extract<SoundStep, { layer: 'scene_noise' }>): void => {
    const slide = entry.f2 !== undefined
    const id = slide ? `${SCENE_NOISE_IDS[entry.type]}_slide` : SCENE_NOISE_IDS[entry.type]
    channel.play(id, { params: { f: entry.f, ...(slide ? { f2: entry.f2 } : {}), q: entry.q, d: entry.d, vol: entry.vol }, ...(entry.at ? { delay: entry.at } : {}) })
  }

  const step = (entry: SoundStep): void => {
    if (entry.layer === 'metal') metal(entry.at, entry.frequency, entry.gain)
    else if (entry.layer === 'scene_tone') sceneTone(entry)
    else if (entry.layer === 'scene_noise') sceneNoise(entry)
    else if (entry.layer === 'class') play(entry.soundClass, entry.volume, 0, entry.at)
    else burst({ at: entry.at, seconds: 0.09, gain: entry.gain, filter: 'lowpass', frequency: entry.frequency })
  }

  const mechanical = (id: MechanicalSoundId): void => {
    for (const entry of mechanicalTable[id] ?? []) step(entry)
  }

  const shotSound = (input: ShotSoundInput): ShotSound => computeShotSound(input, options)
  const gunshot = (input: GunshotInput): Gunshot => computeGunshot(input, options.gunshot)
  const playCasingVoice = (voice: CasingVoice | FlybyVoice, position?: readonly [number, number, number]): void => {
    const id = voice.kind === 'tone' ? GUNSHOT_IDS.tone : GUNSHOT_IDS[voice.filter ?? 'lowpass']
    const params: Record<string, number> = voice.kind === 'tone' ? { frequency: voice.frequency, to: voice.to ?? voice.frequency, gain: voice.gain, seconds: voice.seconds } : { frequency: voice.frequency, q: voice.q ?? 0.7, gain: voice.gain, seconds: voice.seconds }
    channel.play(id, { params, ...(position ? { position: [position[0], position[1], position[2]] as [number, number, number] } : {}) })
  }
  const casing = (input: CasingInput): void => {
    const sound = computeCasingSound({ ...input, pitch: input.pitch ?? 1 + (channel.random() * 2 - 1) * 0.06 })
    // a recording holds every bounce of the case: it plays on the first hit, and the later hits add nothing
    const recorded = sound.kind === 'shell' ? '' : casingSampleId(sound.sample)
    if (recorded && sampleReady(recorded)) {
      if ((input.bounce ?? 0) === 0) channel.play(recorded, { volume: Math.min(1, Math.max(0.2, (input.speed ?? 1.5) / 2.5)) })
      options.onCasing?.(sound, 'sample')
      return
    }
    if (recorded && fittedReady(recorded)) {
      if ((input.bounce ?? 0) === 0) channel.play(recorded, { volume: Math.min(1, Math.max(0.2, (input.speed ?? 1.5) / 2.5)) })
      options.onCasing?.(sound, 'fitted')
      return
    }
    for (const voice of sound.voices) playCasingVoice(voice)
    options.onCasing?.(sound, 'synth')
  }
  const lastTake = new Map<string, number>()
  const pitchSpread = options.pitchSpread ?? 0.04
  const playGunshotVoice = (voice: GunshotVoice, extras: ShotExtras): void => {
    const id = voice.kind === 'tone' ? GUNSHOT_IDS.tone : voice.wet ? GUNSHOT_IDS.lowpass_wet : GUNSHOT_IDS[voice.filter ?? 'lowpass']
    const params: Record<string, number> = voice.kind === 'tone' ? { frequency: voice.frequency, to: voice.to ?? voice.frequency, gain: voice.gain, seconds: voice.seconds } : { frequency: voice.frequency, q: voice.q ?? 0.7, gain: voice.gain, seconds: voice.seconds }
    channel.play(id, {
      params,
      ...(voice.at > 0 ? { delay: voice.at } : {}),
      ...(extras.position ? { position: [extras.position[0], extras.position[1], extras.position[2]] as [number, number, number] } : {}),
    })
  }

  // a launch layer's recording: in the weapon bank, or registered by the host on its engine (the kit's bank, a local pack), loaded on first ask
  const hostSamplesAsked = new Set<string>()
  const layerReady = (id: string): boolean => {
    if (hostReady(id)) return true
    if (sampleIds.has(id) || !engine.registry.sample(id)) return false
    if (engine.sampleStatus(id) === 'ready') return true
    if (!hostSamplesAsked.has(id)) {
      hostSamplesAsked.add(id)
      void engine.loadSamples([id]).catch(() => undefined)
    }
    return false
  }

  // the rocket's layers: the synthesized thump, crack and echo always, the burst from its recording when it is there
  const launchRocket = (volume: number, distance: number): void => {
    const layers = computeRocketLaunch({ volume, distance })
    let blast = 'synth'
    let tail = 'synth'
    for (const layer of layers) {
      if (layer.layer === 'thump') {
        tone({ at: layer.at, seconds: layer.seconds, gain: layer.gain, frequency: layer.frequency, to: layer.to })
        burst({ at: layer.at, seconds: layer.seconds * 0.6, gain: layer.gain * 0.6, filter: 'lowpass', frequency: 140 })
      } else if (layer.layer === 'crack') burst({ at: layer.at, seconds: layer.seconds, gain: layer.gain, filter: 'highpass', frequency: layer.frequency })
      else if (layer.layer === 'tail') {
        if (layerReady(ROCKET_TAIL_SAMPLE)) {
          channel.play(ROCKET_TAIL_SAMPLE, { volume: layer.gain, delay: layer.at })
          tail = ROCKET_TAIL_SAMPLE
        } else channel.play(GUNSHOT_IDS.lowpass_wet, { params: { frequency: layer.frequency, q: 0.7, gain: Math.max(TAIL_SYNTH_GAIN * layer.gain, 0.0002), seconds: layer.seconds }, delay: layer.at })
      } else {
        // with the burst cut registered the whole take never stands in for it, not even its fitted copy: the take goes on into the motor's hiss
        const cut = engine.registry.sample(ROCKET_BLAST_SAMPLE) !== undefined
        const id = layerReady(ROCKET_BLAST_SAMPLE) ? ROCKET_BLAST_SAMPLE : !cut && layerReady(LAUNCH_SOUND_IDS.rocket) ? LAUNCH_SOUND_IDS.rocket : undefined
        if (!id) continue
        channel.play(id, { volume: layer.gain, ...(layer.at > 0 ? { delay: layer.at } : {}) })
        blast = id
      }
    }
    options.onLaunch?.(layers, { blast, tail })
  }

  return {
    shot(energyJ, category, extras = {}) {
      if (options.shotModel !== 'game') {
        const base: GunshotInput = { energyJ, category, ...extras, space: extras.space ?? (extras.indoors ? 'indoor' : 'outdoor') }
        const profile = computeGunshot(base, options.gunshot).profile
        const take = pickTake(lastTake.get(profile), channel.random)
        lastTake.set(profile, take)
        const pitch = 1 + (channel.random() * 2 - 1) * pitchSpread
        const shot = computeGunshot({ ...base, take, pitch }, options.gunshot)
        const recorded = shot.samples.close
        const sample = shot.audible && sampleReady(recorded)
        const fitted = shot.audible && !sample && fittedReady(recorded)
        if (sample || fitted) {
          // the recording carries the crack, the body, the action and the field's echo; a room still adds its own tail
          const occlusion = Math.min(1, Math.max(0, extras.occlusion ?? 0))
          const handle = channel.play(recorded, {
            volume: (extras.volume ?? 1) * (1 - 0.5 * occlusion),
            environment: base.space === 'indoor' ? 'indoor' : 'outdoor',
            ...(extras.position ? { position: [extras.position[0], extras.position[1], extras.position[2]] as [number, number, number] } : {}),
            ...(extras.distance === undefined ? {} : { distance: extras.distance }),
            ...(shot.delay > 0 ? { delay: shot.delay } : {}),
          })
          if (base.space === 'indoor') for (const voice of shot.voices) if (voice.group === 'tail') playGunshotVoice(voice, extras)
          const layers = handle?.kind === 'sample' ? handle.plan.layers.map((layer) => ({ role: layer.role, take: layer.take, rate: layer.rate })) : []
          options.onGunshot?.(shot, { ...base, take, pitch }, fitted ? { kind: 'fitted', id: recorded } : { kind: 'sample', id: recorded, layers })
          return
        }
        for (const voice of shot.voices) playGunshotVoice(voice, extras)
        if (shot.audible) options.onGunshot?.(shot, { ...base, take, pitch }, { kind: 'synth' })
        return
      }
      const sound = shotSound({ ...extras, energyJ, category })
      if (!sound.audible) return
      classBurstAt(0, sound.cutoff, sound.gain, sound.duration)
      if (sound.crack.gain > 0) burst({ seconds: sound.crack.duration, gain: sound.crack.gain, filter: 'highpass', frequency: sound.crack.cutoff })
      tone({ seconds: sound.body.duration, gain: sound.body.gain, frequency: sound.body.frequency, to: sound.body.to })
    },
    shotSound,
    gunshot,
    click() {
      mechanical('dry_fire')
    },
    mechanical,
    cue(id, profile, lead = 0) {
      // a step the recording of another cue already carries (the release button, the magazine sliding in) stays silent
      const carriedBy = CUES_IN_SAMPLE[id]
      if (carriedBy && (sampleReady(carriedBy) || fittedReady(carriedBy))) return 'carried'
      const recorded = sampleReady(id)
      if (recorded || fittedReady(id)) {
        channel.play(id, { intensity: WEIGHT_INTENSITY[(profile ?? DEFAULT_SOUND_PROFILE).weight] })
        return recorded ? 'sample' : 'fitted'
      }
      // the synthesized steps hit at their start: they wait the lead the clip gave the recording
      const steps = reloadCueSteps(id, profile, cueTable)
      // what the hands do with a gun besides a reload (its hammer, its holster, a piece put on) is a sound of the rule's
      for (const entry of steps.length > 0 ? steps : (HAND_SOUNDS[id] ?? [])) step(lead > 0 ? { ...entry, at: entry.at + lead } : entry)
      return 'synth'
    },
    loadSamples,
    event(event) {
      const id = mechanicalSoundOf(event)
      if (id) mechanical(id)
    },
    play(soundClass, classVolume, distance) {
      play(soundClass, classVolume, distance)
    },
    reloadStart(category) {
      metal(0, 1500, 0.35)
      if (category !== 'shotgun' && category !== 'revolver') metal(0.12, 900, 0.2)
    },
    reloadEnd(category) {
      metal(0, 1100, 0.45)
      if (category !== 'revolver') metal(0.18, 1900, 0.4)
    },
    cycle() {
      mechanical('cycle')
    },
    casing,
    flyby(input) {
      const sound = computeFlyby({ ...input, pitch: input.pitch ?? 1 + (channel.random() * 2 - 1) * 0.05 })
      if (!sound) return
      if (hostReady(sound.sample)) {
        channel.play(sound.sample, { volume: Math.min(1, 1 / (1 + input.miss / 1.5)), ...(input.position ? { position: [input.position[0], input.position[1], input.position[2]] as [number, number, number] } : {}) })
        return
      }
      for (const voice of sound.voices) playCasingVoice(voice, input.position)
    },
    clink() {
      if (options.shotModel !== 'game') {
        casing({})
        return
      }
      // the art scene's `casing` (cena L1344): one ring at 4200-5700 Hz sliding to 3800, 0.25-0.45 s after the case leaves
      const f = 4200 + channel.random() * 1500
      const at = 0.25 + channel.random() * 0.2
      sceneTone({ layer: 'scene_tone', at, wave: 'sine', f, f2: 3800, d: 0.06, vol: 0.06 })
    },
    thud(input = {}) {
      // the recording of a magazine on that floor (`mag_drop_<concreto|madeira|terra|metal>`) holds its bounces: it plays on the first hit
      const id = magazineDropId(input.surface)
      if (hostReady(id)) {
        if ((input.bounce ?? 0) === 0) channel.play(id, { volume: Math.min(1, Math.max(0.2, (input.speed ?? 1.5) / 2.5)) })
        return
      }
      burst({ seconds: 0.09, gain: 0.35 * (input.speed === undefined ? 1 : Math.min(1, Math.max(0.3, input.speed / 2.5))) * ((input.bounce ?? 0) === 0 ? 1 : 0.5), filter: 'lowpass', frequency: 380 })
    },
    launch(kind, volume = 1, distance = 0) {
      if (kind === 'rocket') {
        launchRocket(volume, distance)
        return
      }
      const level = Math.min(1, volume / (1 + distance / LAUNCH_HALF_AT))
      const id = LAUNCH_SOUND_IDS[kind]
      if (hostReady(id)) {
        channel.play(id, { volume: level })
        return
      }
      // a 40 mm grenade: a hollow low pop out of the tube
      burst({ seconds: 0.16, gain: 0.7 * level, filter: 'lowpass', frequency: 170 })
      burst({ seconds: 0.035, gain: 0.25 * level, filter: 'highpass', frequency: 1800 })
    },
    setVolume(next) {
      const level = Math.max(0, Math.min(1, next))
      // a shared engine keeps its master: the weapons bus takes the volume
      if (shared) shared.setBus('weapons', { gain: level })
      else engine.setMaster(level)
    },
    dispose() {
      if (!shared) engine.dispose()
    },
  }
}
