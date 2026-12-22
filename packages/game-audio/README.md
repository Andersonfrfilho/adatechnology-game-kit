# @adatechnology/game-audio

Sound as data for games. A **recipe** says which nodes a sound has (seeded noise, oscillators, the art scene's formant voice, serial or parallel
filters, LFOs, an envelope) and which numbers drive them; `planSound` turns it into a **`SoundPlan`** with every number decided by a seeded stream,
and the WebAudio layer builds the plan. Nothing here knows any game: the sounds live in each subject's bank (weapons, materials, voices, animals,
weather), and this package holds the machinery plus the two team mixing chains.

- **Recipes are data**, with `sources` for every number (`"jogo:L62128"`, `"cena:L1342"`, `"sdk"`).
- **Plans are pure** and run in Node: the same seed gives the same plan, which is what goldens and the bench sheet read.
- **Distance curves of the teams** (`DISTANCE_CURVES`): the game's `vol / (1 + d² × k)` with k 0.004, 0.006, 0.01, 0.002 and its cutoff muffling
  `/ (1 + d × 0.01)`; the art scene's 0.008; the animals' linear 70 m.
- **Pan** like the art scene (right ear from the listener yaw, ±0.85, at least 2 m), distance on the ground or in 3D.
- **Occlusion** only when the host passes a callback: gain × (1 − 0.5 × o), lowpass cutoffs × (1 − 0.6 × o).
- **Voice limiter**: groups with `maxConcurrent`, `cooldown`, `maxDistance` and `steal`; a global cap of 32 that drops the lowest `priority × gain`
  (weapons > voices > world > ambience).
- **Burst cap**: a group with `maxPerBurst` builds only its N loudest sounds of a burst (a blast with fragments asks for hundreds in one frame); the rest
  never create a node. Needs `deferredStart` (an engine given such a group without it throws). See "Burst cap" below.
- **Loops**: nodes only once the volume reaches 0.002, then `setTargetAtTime` with 0.15 s (volume) and 0.08 s (frequency), as in the game.

## Install

```sh
pnpm add @adatechnology/game-audio
```

Browser without a bundler (the global is `GameAudio`):

```html
<script src="https://unpkg.com/@adatechnology/game-audio/dist/index.global.js"></script>
```

## Recipes

```ts
import { planSound, createRng } from '@adatechnology/game-audio'
import type { SoundRecipe } from '@adatechnology/game-audio'

const scream: SoundRecipe = {
  id: 'scream_hoarse',
  bus: 'voices',
  order: 'scream',
  duration: [1, 1.4], // drawn first
  layers: [
    {
      source: { kind: 'noise', offset: 'random' }, // the start point is drawn last in its layer
      filters: { mode: 'parallel', bank: [{ type: 'bandpass', q: 6, level: 1, frequency: { from: 805, to: 560, curve: 'linear', over: 'duration' } }] },
      modulators: [{ target: 'gain', wave: 'square', rate: [31, 40], depth: 0.35 }],
      envelope: [[0, 0, 'set'], [0.06, 0.9, 'linear'], ['0.6d', 0.9, 'set'], ['1d', 0.001, 'exp', 'fixed']],
    },
  ],
  falloff: { model: 'inverse_square', k: 0.006, minGain: 0.02 },
  group: 'undead_voice',
  sources: ['jogo:L62128'],
}

const plan = planSound(scream, { random: createRng(7), distance: 12 }) // null when too far to hear
```

- `Range` is a number, `[min, max]` (drawn as `min + random × (max − min)`) or `{ param, scale?, add? }`.
- **Draw order** (so a recipe draws exactly what the team routine drew): `vars` in the order written, then `duration`, then each layer in the order
  its fields are written, the noise start point last in its layer. A sound below `minGain` draws nothing.
- Envelope points are `[time, value, 'set' | 'linear' | 'exp']`; `'0.6d'` is 0.6 × the layer duration; values are multiplied by the level unless
  the fourth item is `'fixed'`.
- `order` names the node-creation order the realizer uses, each taken from the team routine it reproduces (`layered` is the art scene's and the
  default; `burst`, `scream`, `groan`, `boom`, `static`, `chord`, `calls` are the game's; `siren` is the art scene's siren).

## Engine

`createAudioEngine({ seed, mix, banks, maxVoices, distance, occlusion, createContext })` plans a recipe, admits it through the voice limiter and builds it
on a lazily created `AudioContext` through one of the team chains (`game` or `art_scene`). Without a context (Node, workers) every call but `plan` does
nothing. `channel({ seed })` gives a subject its own random stream; `createAudioSink(engine)` lends the engine as a host's `audio` (`@adatechnology/game-contracts`).
`weapons-three` plays on it (`createWeaponAudio(volume, { engine })`) with the `weapon` build order.

### Occlusion (`occlusion` option)

A sound behind a wall is quieter and muffled. Give the engine a query for what lies between the sound and the ears and it does the rest:

```ts
const engine = createAudioEngine({
  occlusion: {
    query: (from, to) => host.thingsBetween(from, to), // [{ material: 'brick', thickness: 0.12 }, { material: 'open' }, { lossDb: 18 }]
    materials: { moss_wall: { lossDb: 18, thickness: 0.1 } }, // patches TRANSMISSION_LOSS
    maxLossDb: 50, interval: 0.15, budget: 3, budgetMs: 1, smoothing: 0.08,
  },
})
engine.play('door_slam', { position: [4, 1, -9] })
engine.occludedVoices() // [{ id, lossDb: 42, gain: 0.008, cutoff: 800 }]
```

- **Loss.** Each hit takes `lossDb` (or the table's value for its `material`, moved by the mass law, 6 dB per doubling of `thickness`). The shipped
  `TRANSMISSION_LOSS` holds field values: 12 cm brick 42 dB, concrete 10 cm 48, drywall 33, wooden door 22, glass 4 mm 27, `open` 0. Hits add, up to
  `maxLossDb` (default 50): sound that gets around an edge or through a door never drops to silence. For a partial path, return the hits of the best open
  path (an open doorway returns none).
- **Gain and lowpass.** `gain = 10^(-dB/20)`; the lowpass closes by one decade per `cutoffDbPerDecade` (default 30), from `openCutoff` (20 kHz) down to
  `minCutoff` (250 Hz): highs lose more, so 42 dB sounds like 800 Hz.
- **Per voice, smooth.** A voice with a `position` plays through its own lowpass and gain, which start at the first query and glide (`setTargetAtTime`,
  `smoothing` seconds) when it changes. `setListener` re-queries the due voices: each at most every `interval` seconds, only if the listener moved, only
  while the voice is above `audibleLevel`, and at most `budget` queries per call.
- The first query of a new voice counts against the same `budget` and against `budgetMs` (default 1 ms of queries per frame, timed by `clock`); it runs
  on `play` only when the running cost of a query fits in what the frame has left, so a slow one (a vehicle on the path) never runs there. A burst
  past either starts the extra voices at a guess (the nearest measured voice within 2 m, else the last result for that spot, else clear) without querying,
  and the next `setListener`s measure them first, oldest first, within the same budgets (at least one per call), gliding to the exact measure. A stopped or ended voice keeps its nodes for 0.1 s so a fade is not cut. The reverb send goes through the same lowpass and gain.
  A recipe with `falloff.model: 'none'` (interface, own steps) is never occluded.
- **Moving loops.** A recorded loop placed with `set({ position, velocity })` plays its takes at the Doppler rate against the listener
  (`dopplerRate`: `(c + v_listener·u) / (c + v_source·u)`, kept within `DOPPLER_RANGE`; `Listener.velocity` is optional, still by default), higher
  coming closer and lower going away, and a placed recorded loop is muffled with the distance like a one-shot of the sound (`cutoffK`). A rocket's
  motor rides its round this way. Recipe loops keep their pitch.
- Sounds without a `position` and loops are not occluded. The older `occlusion: (point) => 0..1` callback still works (one value when the sound plays).
- Pure parts: `hitLossDb`, `totalLossDb`, `occlusionState`, `createOcclusionTracker`.
- `createRaycastOcclusion(world, { maxHits, step, minObjectRadius })` builds the query from any world that answers rays and names a part's material (a
  `game-destruction` world is one; the filter of the ray is a structural type, so this package depends on no other core). Loose pieces and objects under
  `OCCLUDER_MIN_RADIUS` (0.25 m) are left out; from inside a part the next layer is found with that part ignored.

## Burst cap

`VoiceGroup.maxPerBurst` (with `burstBoost`) and `PlayOptions.group` (used when the sound names no group of its own). The destruction package ships a ready one:
`DESTRUCTION_VOICE_GROUPS` (`impact_burst`: 16, x1.4), which a host passes as the engine's `groups`.

- **Held, then settled.** A play of a capped group builds nothing and returns `null`: no handle, so a loop or a sound the caller stops must not use a capped group.
  The engine keeps the `maxPerBurst` loudest per group as they come (a bounded list; a request that cannot win is counted in `stats().capped` at once).
  The first held request puts a settle job in the start queue. When the queue reaches it (the host's audio stage of the frame, or its own task), the kept
  sounds go in front of the queue, one job each, so none waits behind a later sound and each is charged to the queue's budget. No clock, no extra frame.
- **Late.** The cap reads the queue's own clock (the one its latency check uses) and makes none. If the queue does not reach the settle job within its
  `maxLatencyMs`, the held requests that are themselves past the limit are dropped as late (the queue's policy for any voice), counted in `stats().dropped`
  and not in `capped`; the rest get a new settle job, stamped when it is re-armed. A kept voice inherits the age of the settle job that built it, which is the
  age of the FIRST request of the burst, not its own; one whose turn comes past the limit is dropped as late, once. So in the worst case a surviving
  request can wait about twice `maxLatencyMs` (once for the old settle, once for the re-armed one). Closing the engine drops what is held without counting it.
- **Loudest** = volume x sound gain x distance curve, no occlusion rays. Ties keep the order asked. `urgent` plays are never held.
- **Random draws.** The plan's draws (pitch, takes, noise start) happen at settle, loudest first; the set variant and the rate are drawn when asked.
- **`burstBoost`** (default 1: none): the kept voices are `1 + (burstBoost - 1) x share dropped` louder, so 200 impacts cut to 16 are not thin. Recorded sounds go
  through their bus limiter; recipes rely on the mix chain (the kit chain has a compressor and a −1 dBFS limiter; the `game` mix has neither, so keep the boost low there).

## Shipped data

| Data | What it is | Source |
|---|---|---|
| `GAME_SFX_CLASSES`, `GAME_SFX_FALLBACK`, `noiseClassRecipe`, `GAME_SFX_BANK` (`src/data/game-sfx.json`) | The game's 12 noise classes (pistol to explosion) and its fallback, as rows and as `burst` recipes `sfx_<id>` | jogo L62089–62107 |
| `MIX_PROFILES` (`src/data/mix-profiles.json`), `DEFAULT_MIX` | `game` (master 0.5, noise 1.5 s made on demand) and `art_scene` (compressor −12 dB ratio 5, master 0.85, reverb 2.2 s with decay 3.4 and wet 0.4, noise 2 s made with the chain). The kit default is `art_scene` (Q1) | jogo L62077–62088, cena L1305–1313 |
| `VOICE_GROUPS` (`src/data/voice-groups.json`) | `undead_voice`: five at once, one every 0.25 s, nearer than 40 m; `body_blow` (six) and `body_swing` (three): the hits and the swings of fights between others, the newest first, none past 30 m | cena L1342, jogo L66986, L70472; sdk |
| `LIBRARY_BANK` (`src/library/*.json`) | Sounds whose subject has no package yet (Q12): loops `engine_saw`, `rotor_blades`, `crowd_rumble`; sounds `horn`, `radio_static`, `siren` | jogo L62109–62127, L69998–70004, L70272–70276; cena L1369 |

The subject banks (weapons, destruction, characters, animals, weather) live in their own packages.

## Português

Som como dados: a receita diz quais nós o som tem e quais números o movem; `planSound` sorteia tudo com semente na ordem em que a receita está
escrita e devolve o plano que a camada WebAudio constrói. Curvas de distância dos times, pan da Cena de Arte, limite de vozes, laços e as cadeias de
mixagem do jogo e da Cena. Os sons em si ficam no banco de cada assunto (armas, materiais, vozes, bichos, clima).

## Sounds from files (`SampleSound`)

A bank can carry `samples`: sounds made of recorded takes. The engine plays the files once they are loaded and the `fallback` recipe until then.

```ts
import { createAudioEngine, sampleBankFromManifest } from '@adatechnology/game-audio'
import manifest from '@adatechnology/game-audio/assets/sfx/manifest.json'

const engine = createAudioEngine({ banks: [sampleBankFromManifest(manifest, { id: 'sfx', baseUrl: '/sfx/', sounds: { pistol_9mm: { bus: 'weapons', fallback: 'sfx_pistol' } } })] })
await engine.loadSamples()
engine.play('pistol_9mm', { position: [10, 0, -40], environment: 'indoor', delay: 40 / 343 })
```

- Layers: `close` (≥ 4 takes for a P1 sound), `far` (crossfades in between `crossover.from` and `to`, default 30–80 m, equal power), `tiers` (light/medium/heavy by `PlayOptions.intensity`), `tail.indoor` / `tail.outdoor` (by `PlayOptions.environment` or `engine.setEnvironment`).
- Each play: a take drawn among all but the last one (round-robin, never twice in a row), the rate ± `pitch` (default 4 %), the level by `falloff`, a lowpass by distance (`cutoffK`) and behind a wall (`occlusion`), the pan.
- Sample voices of a bus go through a zero-delay limiter (ceiling −1 dBFS); `choke: { voices }` fades the oldest plays of a sound for rapid fire.
- `onVoiceStart` reports every voice (recipe or sample, the files and takes, `requestedAt` / `startAt`): the event log the criteria measure.
- **The kit's default sounds ship with it**: `assets/sfx/<categoria>/<nome>.ogg` (1050 takes, CC0 and CC-BY only), with `assets/sfx/manifest.json`
  (sound id → path, with source, author and licence) and `assets/sfx/CREDITOS.md` (who to credit for a CC-BY sound). A game serves that folder and
  passes it as `baseUrl`; a take whose file is missing plays its fitted copy (or the recipe of its id). The originals the converter reads stay
  outside the kit (ZombiAdA `assets/sfx-originais/`).
- **A game plays its own files for any id**: `pointSamples(engine, { pistol_9mm: ['armas/tiro_1.ogg', 'armas/tiro_2.ogg'] }, { baseUrl: './sfx/' })`
  after `loadKitSamples` keeps the kit's numbers for the id (bus, level, falloff) and plays the game's takes; an id the kit lacks is added. A whole
  folder laid out like the kit's, with its own `manifest.json`: `loadKitSamples(engine, { baseUrl: './game-sfx/', id: 'game_samples' })` after the
  kit's. Nothing in the kit changes.
- **A piece of a take as a sound of its own**: `KIT_SAMPLE_CUTS` (cut id → source id, the second each take starts at, how long it plays), added by
  `kitSampleBank` and by `withCuts(samples, cuts)` for any bank. `rocket_launch_blast` is the tube's burst of each `rocket_launch` take, without the
  motor's hiss after it (the motor rides the round while it burns). `kitSampleBank(manifest, { cuts: {} })` adds none.
- On this machine, `scripts/sfx-dir.mjs` says where the files are: the kit's own folder, or `KIT_SFX_DIR` / `KIT_SFX_INBOX`, or `.sfx-local.json` at
  the repo root (ignored by git) `{ "kit": "../zombiada/assets/sfx", "inbox": "../zombiada/assets/sfx-originais" }` to try a game's set in the
  kit's pages. The test room links them into `dist/sfx/`. Git (CI and pre-commit, `tools/local-audio/local-audio.mjs guard-git`) takes only the
  manifest's CC0 and CC-BY files under `assets/sfx/`, no other audio.
- New files: the original in `<inbox>/<categoria>/` with a line in its `CREDITOS.md`, then `pnpm --filter @adatechnology/game-audio sfx:convert`
  (ffmpeg): Ogg Vorbis mono 48 kHz, −1 dBFS peak, attack on the first ms, written to the game's folder, with the manifest and credits updated here.
  Only CC0 and CC-BY (the kit and the game are public).
- Measuring: `measureCriteria({ sound, banks, loader })` renders C1–C9 through the real engine on an `OfflineAudioContext`; the test room's `?area=sound_check_area` (`createSoundCheckModule`) runs it on a button and records 3 s for C10. `CALIBRATION_SOUND` is a kit-made sample sound (no file) with every layer, for checking the path end to end.

## Fitted copies of the recordings (`@adatechnology/game-audio/fitted`)

Where the files are not on the machine (CI, the published site, a clean clone) or have not loaded yet, a recorded id plays its **fitted copy**:
numbers measured from each take by `tools/sfx-sources/fit.mjs`, not audio. Each take becomes a recipe of white noise through fourteen bandpass bands
(35 Hz to 17 kHz, two biquads in series each), each band with its own gain curve down to -80 dB, plus the ringing partials as sines; the
takes of an id form a set, and a loop keeps its average band gains. Through the real engine, over the 136 one-shot sounds measured, they land a
median 2.3 dB from the recording (mean band error over time; the pistol 1.7, a punch 1.5) where the hand-made recipes were 26 dB away.

```ts
import { registerFittedSounds } from '@adatechnology/game-audio/fitted'

registerFittedSounds(engine) // after the game's own banks: the fitted set replaces the older recipe of the same id, its recorded takes stay
```

- `KIT_SAMPLE_ALIASES` are answered too (`shut_wood` plays the fitted `door_wood_shut`), and the bare id of tiered recordings plays the medium tier.
- `FITTED_KEEPS_RECIPE` (`fire_extinguish`, `gas_leak`) keep their recipes, which read params; `{ replace: false }` keeps every older recipe.
- Vehicles are not fitted: their loops follow the engine's RPM.
- After new recordings: `node tools/sfx-sources/fit.mjs` (ffmpeg, the files where `scripts/sfx-dir.mjs` finds them) rewrites `src/data/fitted-sfx.json`.

## Local sound pack (your own files, by config)

A project can answer any SDK sound id with its own files, kept in its own folders and never in the SDK. A JSON config maps each id to its takes:

```json
{
  "version": 1,
  "baseUrl": "audio/",
  "sounds": {
    "pistol_9mm": { "files": ["weapons/pistol_01.ogg", "weapons/pistol_02.ogg"], "license": "CC0" },
    "door_wood_close": { "files": ["doors/close.ogg"], "license": "CC-BY", "score": 7 }
  }
}
```

```ts
import { applyLocalSoundPack, parseLocalSoundPack } from '@adatechnology/game-audio'

const pack = applyLocalSoundPack(engine, parseLocalSoundPack(await (await fetch('audio/pack.json')).json()), { baseUrl: 'audio/' })
await pack.done // { file: ids now playing your files, fallback: ids whose files failed }
pack.unlicensed() // ids playing a file whose licence is not CC0 / CC-BY
pack.dispose() // every id gets its previous sound back
```

- Urls are `baseUrl + file`: a folder served next to the page or any url (`https://cdn.example/sfx/`). `options.baseUrl` overrides the config's.
- Nothing runs in the frame a sound plays: each id's files are fetched and decoded in idle time (`requestIdleCallback`, one id per slot), once per
  url and shared by every voice. Until they decode the id plays what it played before (the SDK recording, else the synthesized recipe); a file that
  fails leaves the id on the SDK sound for good, decided once at load.
- `license` is `CC0`, `CC-BY`, `unknown` or `proprietary`. The sound panel (`createSoundCheckModule`, metric "File without licence") lists the ids
  playing a file that is not CC0 / CC-BY: those may be tried locally but cannot ship.
- `parseLocalSoundPack` validates at the boundary and throws `LocalSoundPackError` with every problem at once.
- In this repo the test room reads `audio.local.json` at the root (git-ignored; see `examples/test-room/audio.local.example.json`, with `root` the
  folder of the files): `tools/local-audio/local-audio.mjs link` symlinks it into `dist/local-audio/`, and `guard` / `guard-git` (build, site build,
  pre-commit and CI) fail if a local file reaches a build or git.
