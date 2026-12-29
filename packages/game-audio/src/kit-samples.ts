/**
 * The kit's own recorded sounds: the files in `assets/sfx/` (CC0 / CC-BY, credited in `assets/sfx/CREDITOS.md`) and the numbers each one plays
 * with. `kitSampleBank` turns the converter's manifest into a bank; `KIT_SAMPLE_ALIASES` lets a recipe id the kit already plays (`shut_wood`,
 * `rattle`...) be answered by the takes of a file id (`door_wood_shut`), so a sound that was synthesized becomes the recording with no change where
 * it is played: the recipe of the same id plays while the files load, and wherever they cannot be fetched (`file://`). `loadKitSamples` fetches the
 * manifest from where the folder is served and registers the bank on an engine. `pointSamples` lets a game play its own files for any id instead.
 */
import { sampleBankFromManifest } from './manifest'
import { droppedPartDefaults } from './sample-levels'
import type { SampleDefaults, SfxManifest, SfxManifestSound } from './manifest'
import type { BusId, SampleRef, SampleSound, SoundBank } from './recipe'

/** The bus of a manifest category (the folder the file sits in). */
export const KIT_CATEGORY_BUS: Readonly<Record<string, BusId>> = {
  armas: 'weapons',
  impactos: 'world',
  'explosoes-fogo': 'world',
  personagem: 'world',
  veiculos: 'world',
  'itens-portas': 'world',
  ambiente: 'ambience',
}

/** Voice sounds go on the voices bus whatever folder they are in. */
const VOICE_IDS = /^(player_(hurt|death|effort|breath)|scream|person_|zombie_|groan|runner_groan|undead_)/

/** The voices that share a limit, those of the dead and of the living, by what they are for (`voice-groups.json`), whether recorded or made. */
const GROUPED_VOICES: readonly (readonly [ids: RegExp, group: string, gain?: number])[] = [
  [/^(groan|runner_groan)/, 'undead_voice'],
  [/^undead_(notice|chase|hurt|attack)/, 'undead_call'],
  [/^undead_breath/, 'undead_breath', 0.7],
  [/^person_/, 'person_voice'],
]

/**
 * Recipe id → file id. The recipe keeps playing until the takes of the file id load. Hand-worked leaves (doors, drawers) of `game-destruction-three`
 * and the hand sounds of items.
 */
export const KIT_SAMPLE_ALIASES: Readonly<Record<string, string>> = {
  // a house door: the latch giving, the hinge, the leaf meeting the frame, a locked one shaken; a drawer on its runners
  latch: 'metal_latch',
  creak_wood: 'door_creak',
  shut_wood: 'door_wood_shut',
  rattle: 'door_locked_rattle',
  // a drawer stays on its recipe: the recorded runs (1 to 1.9 s) outlast a drawer's pull
  // an item taken in the hand (game-destruction-three grab_* keys)
  grab_hard: 'item_pickup_generic',
  grab_soft: 'item_pickup_leather',
  // the hand foley of the test room (game-audio FOLEY_BANK) whose id is not a file id: a wooden leaf shut and slammed, an item picked up by material.
  // The metal door stays on its recipe (two of its takes run 10 s), and so do the fridge, the microwave and paper (no file for them).
  door_wood_close: 'door_wood_shut',
  door_wood_slam: 'door_slam_wood',
  item_pickup_metal: 'item_pickup_generic',
  item_pickup_plastic: 'item_pickup_generic',
  item_pickup_glass: 'item_pickup_generic',
  item_pickup_wood: 'item_pickup_generic',
  item_pickup_fabric: 'item_pickup_leather',
}

/** A piece of a recorded sound played as a sound of its own: each take of `from` whose url holds a key of `starts` plays from there for `seconds`. */
export type SampleCut = {
  readonly from: string
  readonly seconds: number
  /** Take name piece (`'_01.'`) → seconds into its file the cut starts at. A take without a key is left out of the cut. */
  readonly starts: Readonly<Record<string, number>>
}

/**
 * Cut id → the piece of a kit sound it plays. `rocket_launch_blast`: the tube's burst at the start of each `rocket_launch` take (the 50 ms RMS onset
 * measured with ffmpeg), without the motor's hiss of 1.5 to 3 s after it, which flies with the round only while its sustainer burns; take 05 is
 * that hiss alone (its lows 30 dB under its highs from the first frame), so it is no burst.
 */
export const KIT_SAMPLE_CUTS: Readonly<Record<string, SampleCut>> = {
  rocket_launch_blast: { from: 'rocket_launch', seconds: 0.5, starts: { '_01.': 0.08, '_02.': 0.42, '_03.': 0.22, '_04.': 0, '_06.': 0 } },
}

/** The samples with each cut as one more sound (its numbers those of its source, its far takes and tiers left out); a cut whose source or takes are missing, or whose id is taken, adds nothing. */
export function withCuts(samples: readonly SampleSound[], cuts: Readonly<Record<string, SampleCut>>): SampleSound[] {
  const byId = new Map(samples.map((sample) => [sample.id, sample]))
  const extra: SampleSound[] = []
  for (const [id, cut] of Object.entries(cuts)) {
    const source = byId.get(cut.from)
    if (!source || byId.has(id)) continue
    const close = source.close.flatMap((ref) => {
      const start = Object.entries(cut.starts).find(([take]) => ref.url.includes(take))?.[1]
      return start === undefined ? [] : [{ ...ref, offset: start, duration: cut.seconds }]
    })
    if (close.length === 0) continue
    const { far: _far, tiers: _tiers, fallback: _fallback, ...rest } = source
    extra.push({ ...rest, id, close, sources: [...source.sources, `cut: ${id} ← ${cut.from}`] })
  }
  return [...samples, ...extra]
}

/** The numbers of a sound the files do not say: the bus of its folder, a little pitch spread. */
export function kitSampleDefaults(sound: { readonly id: string; readonly category: string }): SampleDefaults | undefined {
  const dropped = droppedPartDefaults(sound.id)
  if (dropped && sound.category === 'armas') return dropped
  const bus = VOICE_IDS.test(sound.id) ? 'voices' : KIT_CATEGORY_BUS[sound.category]
  if (!bus) return undefined
  const voice = GROUPED_VOICES.find(([ids]) => ids.test(sound.id))
  if (voice) return { bus, pitch: 0.07, group: voice[1], silentWhileLoading: true, ...(voice[2] === undefined ? {} : { gain: voice[2] }) }
  return { bus, pitch: sound.category === 'ambiente' || /_loop/.test(sound.id) ? 0 : 0.04 }
}

export type KitSampleBankOptions = {
  /** Where the `assets/sfx/` folder is served (`./sfx/`). */
  readonly baseUrl?: string
  /** Recipe id → file id (default `KIT_SAMPLE_ALIASES`); `{}` adds none. */
  readonly aliases?: Readonly<Record<string, string>>
  /** Cut id → piece of a sound (default `KIT_SAMPLE_CUTS`); `{}` adds none. */
  readonly cuts?: Readonly<Record<string, SampleCut>>
  readonly id?: string
}

/** The manifest with each alias as one more sound, holding the takes of its file id. */
export function withAliases(manifest: SfxManifest, aliases: Readonly<Record<string, string>>): SfxManifest {
  const byId = new Map(manifest.sounds.map((sound) => [sound.id, sound]))
  const extra: SfxManifestSound[] = []
  for (const [alias, target] of Object.entries(aliases)) {
    const sound = byId.get(target)
    if (sound && !byId.has(alias)) extra.push({ ...sound, id: alias })
  }
  return { ...manifest, sounds: [...manifest.sounds, ...extra] }
}

/** The bank of the kit's files. */
export function kitSampleBank(manifest: SfxManifest, options: KitSampleBankOptions = {}): SoundBank {
  const bank = sampleBankFromManifest(withAliases(manifest, options.aliases ?? KIT_SAMPLE_ALIASES), {
    id: options.id ?? 'kit_samples',
    baseUrl: options.baseUrl ?? '',
    defaults: kitSampleDefaults,
  })
  return { ...bank, samples: withCuts(bank.samples ?? [], options.cuts ?? KIT_SAMPLE_CUTS) }
}

export type LoadKitSamplesOptions = KitSampleBankOptions & {
  /** Gets the manifest (default `fetch` of `<baseUrl>manifest.json`). */
  readonly fetchManifest?: (url: string) => Promise<SfxManifest>
  /** Ids to load right away instead of on their first play (the sounds of the first seconds, so they are not the recipe). */
  readonly preload?: readonly string[]
}

type Registers = { register(bank: SoundBank): void; loadSamples?(ids?: readonly string[]): Promise<unknown> }

/** True when `url`, read against the page, is a `file://` one: `fetch` refuses that scheme and the browser logs an error for each try. */
const isFileUrl = (url: string): boolean => {
  const page = (globalThis as { location?: { href?: string } }).location?.href
  try {
    return new URL(url, page).protocol === 'file:'
  } catch {
    return false
  }
}

const fetchJson = async (url: string): Promise<SfxManifest> => {
  // a page opened from disk keeps the recipes without asking: the refused fetch would only put an error in the console
  if (isFileUrl(url)) throw new Error(`${url}: file:// is not fetched`)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return (await response.json()) as SfxManifest
}

/**
 * Fetches the manifest and registers the bank on the engine. Resolves to the bank, or `null` when the manifest cannot be had (a page opened from
 * `file://`, the folder not served): the recipes keep playing, so that is not an error.
 */
export async function loadKitSamples(engine: Registers, options: LoadKitSamplesOptions = {}): Promise<SoundBank | null> {
  const baseUrl = options.baseUrl ?? ''
  let manifest: SfxManifest
  try {
    manifest = await (options.fetchManifest ?? fetchJson)(`${baseUrl}manifest.json`)
  } catch {
    return null
  }
  const bank = kitSampleBank(manifest, options)
  engine.register(bank)
  if (options.preload && engine.loadSamples) void engine.loadSamples(options.preload).catch(() => undefined)
  return bank
}

/** A game's own files, by sound id: one url or several takes (relative to `baseUrl`). */
export type SampleFiles = Readonly<Record<string, string | readonly string[]>>

export type PointSamplesOptions = {
  /** Put before every url (the game's folder, `./sfx/` say). */
  readonly baseUrl?: string
  /** The bank id (default `game_samples`). */
  readonly id?: string
  /** Bus of an id the kit has no sound for (default `world`). */
  readonly bus?: BusId
}

type PointsSamples = { register(bank: SoundBank): void; readonly registry: { sample(id: string): SampleSound | undefined } }

/**
 * Points sound ids at a game's own files: each id keeps the kit's numbers (bus, level, pitch spread, falloff, choke) and plays the game's takes in
 * place of the kit's (its far takes, tiers and room tails included, since they are the kit's files); an id the kit has no sound for is added on
 * `bus`. Call it after the kit's bank (`loadKitSamples`): a later bank wins, so the rest of the kit's sounds stay. For a whole folder laid out like
 * the kit's (`<categoria>/<nome>.ogg` and a `manifest.json`), `loadKitSamples(engine, { baseUrl: '<folder>/', id: 'game_samples' })` does the same.
 */
export function pointSamples(engine: PointsSamples, files: SampleFiles, options: PointSamplesOptions = {}): SoundBank {
  const baseUrl = options.baseUrl ?? ''
  const samples = Object.entries(files).map(([id, urls]): SampleSound => {
    const close: SampleRef[] = (typeof urls === 'string' ? [urls] : [...urls]).map((url) => ({ url: `${baseUrl}${url}` }))
    if (close.length === 0) throw new Error(`pointSamples: ${id} has no file`)
    const kit = engine.registry.sample(id)
    if (!kit) return { id, bus: options.bus ?? 'world', close, sources: ['game: pointSamples'] }
    const { far: _far, tiers: _tiers, tail: _tail, ...numbers } = kit
    return { ...numbers, close }
  })
  const bank: SoundBank = { id: options.id ?? 'game_samples', samples }
  engine.register(bank)
  return bank
}
