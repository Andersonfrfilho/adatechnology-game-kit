// The recorded shots and reload steps (game-audio's assets/sfx/armas): the bank, the shot and the cue playing the files once they are loaded,
// the synthesized sound until then, and the reload clips starting each recorded step early by the time its takes take to reach the hit.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createToolClipPlayer } from '@adatechnology/game-contracts'
import { KIT_SAMPLE_CUTS, createSoundRegistry, kitSampleBank } from '@adatechnology/game-audio'
import type { AudioEngine, PlayOptions, SampleStatus, SfxManifest, SoundBank } from '@adatechnology/game-audio'
import { registerFittedSounds } from '@adatechnology/game-audio/fitted'
import { createArsenal } from '@adatechnology/game-weapons'
import type { CaliberDef } from '@adatechnology/game-weapons'

import { buildWeaponModelById, createWeaponFx } from '../src'
import { CUES_IN_SAMPLE, GUNSHOT_SAMPLE_IDS, LAUNCH_SOUND_IDS, RELOAD_CUE_IDS, RELOAD_SAMPLE_HITS, ROCKET_BLAST_SAMPLE, ROCKET_TAIL_SAMPLE, SPEED_OF_SOUND, computeRocketLaunch, createWeaponAudio, weaponSampleBank } from '../src/audio'
import type { RocketLaunchLayer } from '../src/audio'
import { GUNSHOT_IDS } from '../src/audio/recipes'
import { buildToolClips } from '../src/animation/clip-set'

const manifest = JSON.parse(readFileSync(join(__dirname, '../../game-audio/assets/sfx/manifest.json'), 'utf8')) as SfxManifest
const arsenal = createArsenal()
const caliber = (id: string): CaliberDef => {
  const found = arsenal.calibers.get(id)
  if (!found) throw new Error(`no calibre ${id}`)
  return found
}
const armas = manifest.sounds.filter((sound) => sound.category === 'armas')

/** An engine that records what is asked of it; `ready` says which sample sounds have their files. */
const fakeEngine = (ready: ReadonlySet<string>) => {
  const plays: Array<{ id: string; options: PlayOptions }> = []
  const banks: SoundBank[] = []
  let loads = 0
  const asked: string[] = []
  let calls = 0
  const random = () => ((calls = (calls * 9301 + 49297) % 233280), calls / 233280)
  const registry = createSoundRegistry()
  const engine = {
    registry,
    register: (bank: SoundBank) => void (banks.push(bank), registry.register(bank)),
    channel: () => ({ random, play: (id: string, options: PlayOptions = {}) => (plays.push({ id, options }), null), plan: () => null }),
    sampleStatus: (id: string): SampleStatus => (ready.has(id) ? 'ready' : 'none'),
    loadSamples: async (ids: readonly string[] = []) => {
      asked.push(...ids)
      loads++
      return { loaded: [], failed: [] }
    },
    setBus: () => undefined,
    dispose: () => undefined,
  } as unknown as AudioEngine
  return { engine, plays, banks, asked, loads: () => loads }
}

describe('the recorded files of the firearms', () => {
  it('cover every calibre profile with near and far takes, and only reload cues the clips play', () => {
    const ids = new Set(armas.map((sound) => sound.id))
    for (const id of GUNSHOT_SAMPLE_IDS.filter((id) => !['revolver_44_50ae', 'antimateriel_50bmg'].includes(id))) {
      const sound = armas.find((entry) => entry.id === id)
      expect(sound, id).toBeDefined()
      expect(sound!.layers.close!.length, `${id} close`).toBeGreaterThanOrEqual(2)
      expect(sound!.layers.far!.length, `${id} far`).toBeGreaterThanOrEqual(2)
    }
    for (const surface of ['concreto', 'terra', 'metal']) expect(ids.has(`casing_drop_${surface}`), surface).toBe(true)
    for (const id of ids) {
      if (GUNSHOT_SAMPLE_IDS.includes(id) || id.startsWith('casing_drop_') || id.startsWith('mag_drop_') || Object.values(LAUNCH_SOUND_IDS).includes(id)) continue
      const cue = id.replace(/_(light|medium|heavy)$/, '')
      expect(RELOAD_CUE_IDS as readonly string[], id).toContain(cue)
      expect(RELOAD_SAMPLE_HITS[cue], `hit of ${cue}`).toBeGreaterThan(0)
      expect(RELOAD_SAMPLE_HITS[cue]).toBeLessThan(0.5)
    }
  })

  it('give the launchers several takes of their own: the 40 mm thunk, the rocket leaving the tube, the break-open reload (the hinged barrels of the M79, and the breech of a rocket launcher) and the rocket loading', () => {
    const takes = (id: string): number => armas.filter((sound) => sound.id.replace(/_(light|medium|heavy)$/, '') === id).reduce((sum, sound) => sum + (sound.layers.close?.length ?? 0), 0)
    expect(takes('launcher_40mm')).toBeGreaterThanOrEqual(5)
    expect(takes('rocket_launch')).toBeGreaterThanOrEqual(5)
    for (const cue of ['barrels_open', 'barrels_close', 'breech_open', 'breech_close', 'grenade_load', 'rocket_load', 'rocket_seat']) expect(takes(cue), cue).toBeGreaterThanOrEqual(2)
  })

  it('are CC0 or CC-BY, 48 kHz mono, peak near −1 dBFS, with their source', () => {
    for (const sound of armas) {
      for (const entry of Object.values(sound.layers).flat()) {
        expect(['CC0', 'CC-BY']).toContain(entry!.license)
        expect(entry!.sampleRate).toBe(48000)
        expect(entry!.channels).toBe(1)
        expect(entry!.peak).toBeLessThanOrEqual(-0.5)
        expect(entry!.source).toMatch(/^https:\/\//)
      }
    }
  })

  it('make a bank on the weapons bus: shots with far takes and a choke of three voices, reload steps in tiers by weight, every url mapped', () => {
    const bank = weaponSampleBank({ manifest, url: (file) => `data:${file}` })
    const pistol = bank.samples!.find((sample) => sample.id === 'pistol_9mm')!
    expect(pistol.bus).toBe('weapons')
    expect(pistol.far!.length).toBeGreaterThan(0)
    expect(pistol.choke).toEqual({ voices: 3, fade: 0.06 })
    expect(pistol.close[0]!.url).toMatch(/^data:armas\/pistol_9mm_close_/)
    const seat = bank.samples!.find((sample) => sample.id === 'mag_seat')!
    expect(seat.tiers!.map((tier) => tier.name)).toEqual(['light', 'medium', 'heavy'])
    expect(seat.gain).toBeLessThan(pistol.gain!)
    expect(seat.choke).toBeUndefined()
    expect(seat.tiers![0]!.close[0]!.url).toMatch(/^data:armas\/mag_seat_light_/)
  })
})

describe('createWeaponAudio with samples', () => {
  it('plays the synthesized shot until the files are loaded, and starts loading them once', () => {
    const fake = fakeEngine(new Set())
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest } })
    audio.shot(500, 'pistol', { caliber: caliber('9x19') })
    audio.shot(500, 'pistol', { caliber: caliber('9x19') })
    expect(fake.plays.some((play) => play.id === 'pistol_9mm')).toBe(false)
    expect(fake.plays.some((play) => (Object.values(GUNSHOT_IDS) as string[]).includes(play.id))).toBe(true)
    expect(fake.loads()).toBe(1)
  })

  it('plays the recording of the calibre once loaded: the speed of sound delay, the space, a room tail indoors, and says so', () => {
    const fake = fakeEngine(new Set(['pistol_9mm', 'rifle_5_56']))
    const heard: string[] = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest }, onGunshot: (_shot, _input, played) => void heard.push(played.kind) })
    audio.shot(500, 'pistol', { caliber: caliber('9x19'), distance: 170, position: [0, 0, -170] })
    const shot = fake.plays.find((play) => play.id === 'pistol_9mm')!
    expect(shot.options.delay).toBeCloseTo(170 / SPEED_OF_SOUND, 6)
    expect(shot.options.environment).toBe('outdoor')
    expect(shot.options.distance).toBe(170)
    expect(fake.plays.filter((play) => play.id !== 'pistol_9mm')).toEqual([])
    fake.plays.length = 0
    audio.shot(1700, 'rifle', { caliber: caliber('5_56x45'), space: 'indoor' })
    expect(fake.plays[0]!.id).toBe('rifle_5_56')
    expect(fake.plays[0]!.options.environment).toBe('indoor')
    expect(fake.plays.length).toBeGreaterThan(1)
    expect(heard).toEqual(['sample', 'sample'])
  })

  it('plays a reload cue from the takes of the weapon weight, silences the steps the recording carries, and delays the synthesized steps by the lead', () => {
    const fake = fakeEngine(new Set(['mag_seat', 'mag_out']))
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest } })
    audio.cue('mag_seat', { weight: 'light', material: 'polymer' }, 0.094)
    expect(fake.plays).toEqual([{ id: 'mag_seat', options: { intensity: 0.1 } }])
    fake.plays.length = 0
    for (const [cue] of Object.entries(CUES_IN_SAMPLE)) audio.cue(cue, { weight: 'heavy', material: 'steel' })
    expect(fake.plays).toEqual([])
    audio.cue('pump_back', { weight: 'heavy', material: 'steel' }, 0.094)
    expect(fake.plays.length).toBeGreaterThan(0)
    for (const play of fake.plays) expect(play.options.delay ?? 0).toBeGreaterThanOrEqual(0.094 - 1e-9)
  })
})

describe('the fitted copies of the recordings', () => {
  it('play under the recorded id while the files load, instead of the synthesized layers, and say so', () => {
    const fake = fakeEngine(new Set())
    const shots: string[] = []
    const cases: string[] = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest }, onGunshot: (_shot, _input, played) => void shots.push(played.kind), onCasing: (_sound, played) => void cases.push(played) })
    registerFittedSounds(fake.engine)
    audio.shot(500, 'pistol', { caliber: caliber('9x19') })
    expect(fake.plays.map((play) => play.id)).toEqual(['pistol_9mm'])
    expect(shots).toEqual(['fitted'])
    fake.plays.length = 0
    expect(audio.cue('mag_seat', { weight: 'light', material: 'polymer' })).toBe('fitted')
    expect(fake.plays.map((play) => play.id)).toEqual(['mag_seat'])
    fake.plays.length = 0
    audio.casing({ caseType: 'pistol', surface: 'concrete', bounce: 0 })
    expect(fake.plays.map((play) => play.id)).toEqual(['casing_drop_concreto'])
    expect(cases).toEqual(['fitted'])
    expect(fake.loads()).toBe(1)
  })
})

describe('the sounds the weapon files do not carry', () => {
  it('play the host recording or fitted copy of the bullet passing and of the magazine on its floor, else the synthesized ones', () => {
    const fake = fakeEngine(new Set())
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest } })
    audio.flyby({ miss: 1, speed: 300 })
    audio.thud({ surface: 'concrete', speed: 2, bounce: 0 })
    expect(fake.plays.some((play) => play.id === 'bullet_whiz' || play.id.startsWith('mag_drop_'))).toBe(false)
    fake.plays.length = 0
    registerFittedSounds(fake.engine)
    fake.engine.register({ id: 'game', sets: [{ id: 'mag_drop_madeira', variants: ['bullet_whiz~1'] }] })
    audio.flyby({ miss: 1, speed: 300, position: [1, 0, 0] })
    audio.thud({ surface: 'wood_hard', speed: 2, bounce: 0 })
    audio.thud({ surface: 'wood_hard', speed: 1, bounce: 1 })
    expect(fake.plays.map((play) => play.id)).toEqual(['bullet_whiz', 'mag_drop_madeira'])
    expect(fake.plays[0]?.options.position).toEqual([1, 0, 0])
  })
})

describe('a launcher firing', () => {
  it('plays the recording of a 40 mm grenade or a rocket leaving the tube once it is there, a synthesized thump until then, never the blast class', () => {
    const fake = fakeEngine(new Set())
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest } })
    audio.launch('grenade', 0.6, 0)
    audio.launch('rocket', 0.6, 0)
    expect(fake.plays.length).toBeGreaterThan(0)
    expect(fake.plays.some((play) => play.id === 'weapon_class_burst' || Object.values(LAUNCH_SOUND_IDS).includes(play.id))).toBe(false)
    fake.plays.length = 0
    fake.engine.register({ id: 'game', sets: [{ id: 'launcher_40mm', variants: ['bullet_whiz~1'] }, { id: 'rocket_launch', variants: ['bullet_whiz~1'] }] })
    audio.launch('grenade', 0.6, 0)
    audio.launch('rocket', 0.6, 40)
    // the weapon bank cuts the burst, so the host's whole take (motor hiss included) never stands in for it while the cut loads
    const recorded = fake.plays.filter((play) => ['launcher_40mm', 'rocket_launch', ROCKET_BLAST_SAMPLE].includes(play.id))
    expect(recorded.map((play) => play.id)).toEqual(['launcher_40mm'])
  })

  it("plays the host's own rocket take, beside the synthesized layers, when no bank cuts a burst out of it", () => {
    const fake = fakeEngine(new Set())
    const audio = createWeaponAudio(0.6, { engine: fake.engine })
    fake.engine.register({ id: 'game', sets: [{ id: 'rocket_launch', variants: ['bullet_whiz~1'] }] })
    audio.launch('rocket', 0.6, 40)
    const recorded = fake.plays.filter((play) => ['rocket_launch', ROCKET_BLAST_SAMPLE].includes(play.id))
    expect(recorded.map((play) => play.id)).toEqual(['rocket_launch'])
    expect(recorded[0]!.options.volume).toBeCloseTo(0.3)
  })
})

// a rocket launch is built as layers the engine mixes (tube thump, crack, the recorded burst, the field's echo); the motor in flight rides the round
describe('a rocket launch in layers', () => {
  it("times every layer by the sound's travel, the echo after it, darker and a larger share the farther the listener is", () => {
    const near = computeRocketLaunch({ distance: 0, volume: 1 })
    const far = computeRocketLaunch({ distance: 343, volume: 1 })
    const of = (layers: readonly RocketLaunchLayer[], name: RocketLaunchLayer['layer']) => layers.find((layer) => layer.layer === name)!
    expect(near.map((layer) => layer.layer)).toEqual(['thump', 'crack', 'blast', 'tail'])
    for (const name of ['thump', 'crack', 'blast'] as const) {
      expect(of(near, name).at).toBe(0)
      expect(of(far, name).at).toBeCloseTo(343 / SPEED_OF_SOUND, 9)
    }
    expect(of(near, 'tail').at).toBeCloseTo(0.12, 9)
    expect(of(far, 'tail').at).toBeGreaterThan(of(far, 'blast').at)
    // the echo's share of what arrives grows with the distance, the crack falls faster than the thump
    expect(of(far, 'tail').gain / of(far, 'blast').gain).toBeGreaterThan(of(near, 'tail').gain / of(near, 'blast').gain)
    expect(of(far, 'crack').gain / of(far, 'thump').gain).toBeLessThan(of(near, 'crack').gain / of(near, 'thump').gain)
    const tailFar = of(far, 'tail')
    const tailNear = of(near, 'tail')
    if (tailFar.layer !== 'tail' || tailNear.layer !== 'tail') throw new Error('no tail')
    expect(tailFar.frequency).toBeLessThan(tailNear.frequency)
  })

  it("cuts the tube's burst out of the launch takes, without the motor's hiss after it, in the weapon bank and the kit's", () => {
    const cut = KIT_SAMPLE_CUTS[ROCKET_BLAST_SAMPLE]!
    for (const bank of [weaponSampleBank({ manifest }), kitSampleBank(manifest)]) {
      const blast = bank.samples?.find((sample) => sample.id === ROCKET_BLAST_SAMPLE)
      expect(blast, bank.id).toBeDefined()
      expect(blast!.close).toHaveLength(Object.keys(cut.starts).length)
      for (const ref of blast!.close) {
        const take = Object.keys(cut.starts).find((key) => ref.url.includes(key))
        expect(take, ref.url).toBeDefined()
        expect(ref.offset).toBe(cut.starts[take!])
        expect(ref.duration).toBe(cut.seconds)
      }
      expect(blast!.close.some((ref) => ref.url.includes('_05.'))).toBe(false)
    }
  })

  it("plays the burst's recording with the synthesized layers and tells the host each layer", () => {
    const fake = fakeEngine(new Set([ROCKET_BLAST_SAMPLE]))
    const told: Array<{ layers: readonly RocketLaunchLayer[]; played: { blast: string; tail: string } }> = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest }, onLaunch: (layers, played) => void told.push({ layers, played }) })
    audio.launch('rocket', 0.6, 0)
    const ids = fake.plays.map((play) => play.id)
    expect(ids).toContain(ROCKET_BLAST_SAMPLE)
    expect(ids).not.toContain('rocket_launch')
    expect(ids).toContain(GUNSHOT_IDS.lowpass_wet)
    expect(told).toHaveLength(1)
    expect(told[0]!.played).toEqual({ blast: ROCKET_BLAST_SAMPLE, tail: 'synth' })
    expect(told[0]!.layers.map((layer) => layer.layer)).toEqual(['thump', 'crack', 'blast', 'tail'])
  })

  it('plays a recording of the echo the host registers (rocket_launch_tail) in place of the synthesized one', () => {
    const fake = fakeEngine(new Set([ROCKET_BLAST_SAMPLE, ROCKET_TAIL_SAMPLE]))
    fake.engine.register({ id: 'host_pack', samples: [{ id: ROCKET_TAIL_SAMPLE, bus: 'weapons', close: [{ url: 'tail.ogg' }], sources: [] }] })
    const told: Array<{ blast: string; tail: string }> = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest }, onLaunch: (_layers, played) => void told.push(played) })
    audio.launch('rocket', 0.6, 100)
    const tail = fake.plays.find((play) => play.id === ROCKET_TAIL_SAMPLE)
    expect(tail?.options.delay).toBeCloseTo(100 / SPEED_OF_SOUND + 0.12, 9)
    expect(fake.plays.some((play) => play.id === GUNSHOT_IDS.lowpass_wet)).toBe(false)
    expect(told).toEqual([{ blast: ROCKET_BLAST_SAMPLE, tail: ROCKET_TAIL_SAMPLE }])
  })
})

describe('a rocket launch on a host engine', () => {
  it("plays the burst the host's kit bank cuts, asking for its files on the first launch, without a weapon bank of its own", () => {
    const ready = new Set<string>()
    const fake = fakeEngine(ready)
    fake.engine.register(kitSampleBank(manifest))
    const told: Array<{ blast: string; tail: string }> = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, onLaunch: (_layers, played) => void told.push(played) })
    audio.launch('rocket', 0.6, 0)
    audio.launch('rocket', 0.6, 0)
    expect(fake.asked.filter((id) => id === ROCKET_BLAST_SAMPLE)).toHaveLength(1)
    expect(fake.plays.some((play) => play.id === ROCKET_BLAST_SAMPLE)).toBe(false)
    ready.add(ROCKET_BLAST_SAMPLE)
    audio.launch('rocket', 0.6, 0)
    expect(fake.plays.filter((play) => play.id === ROCKET_BLAST_SAMPLE)).toHaveLength(1)
    expect(told.map((played) => played.blast)).toEqual(['synth', 'synth', ROCKET_BLAST_SAMPLE])
  })

  it('never stands the whole take (or its fitted copy, motor hiss included) in for the burst while the cut loads', () => {
    const ready = new Set<string>()
    const fake = fakeEngine(ready)
    fake.engine.register(kitSampleBank(manifest))
    fake.engine.register({ id: 'fitted', sounds: [{ id: 'rocket_launch_fit_0', bus: 'weapons', layers: [] }], sets: [{ id: 'rocket_launch', variants: ['rocket_launch_fit_0'] }] } as unknown as SoundBank)
    const told: Array<{ blast: string; tail: string }> = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, onLaunch: (_layers, played) => void told.push(played) })
    audio.launch('rocket', 0.6, 0)
    ready.add('rocket_launch')
    audio.launch('rocket', 0.6, 0)
    expect(fake.plays.some((play) => play.id === 'rocket_launch')).toBe(false)
    expect(told.map((played) => played.blast)).toEqual(['synth', 'synth'])
    ready.add(ROCKET_BLAST_SAMPLE)
    audio.launch('rocket', 0.6, 0)
    expect(told.at(-1)!.blast).toBe(ROCKET_BLAST_SAMPLE)
  })
})

describe('a case landing with samples', () => {
  it('plays the bounces of its floor once, on the first hit; wood and a shell hull stay synthesized', () => {
    const fake = fakeEngine(new Set(['casing_drop_concreto', 'casing_drop_metal']))
    const heard: string[] = []
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest }, onCasing: (_sound, played) => void heard.push(played) })
    audio.casing({ caseType: 'pistol', surface: 'concrete', bounce: 0 })
    audio.casing({ caseType: 'pistol', surface: 'concrete', bounce: 1 })
    expect(fake.plays.map((play) => play.id)).toEqual(['casing_drop_concreto'])
    fake.plays.length = 0
    audio.casing({ caseType: 'shell', surface: 'steel' })
    audio.casing({ caseType: 'rifle', surface: 'wood_hard' })
    expect(fake.plays.some((play) => play.id.startsWith('casing_drop_'))).toBe(false)
    expect(heard).toEqual(['sample', 'sample', 'synth', 'synth'])
  })
})

describe('the reload clips follow the recordings', () => {
  it('start each recorded step its hit early, in real time, so the click lands where the part stops', () => {
    const model = buildWeaponModelById(THREE, 'colt_m4a1')!
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'rifle', reloadFamily: 'magazine' })
    const written = (clips.reload_empty ?? clips.reload)!.events!.filter((event) => event.type === 'sound')
    const seat = written.find((event) => event.data?.id === 'mag_seat')!
    expect(seat.lead).toBe(RELOAD_SAMPLE_HITS.mag_seat)
    for (const duration of [2.5, 5]) {
      const player = createToolClipPlayer({ clips, rig: { setPartPose: () => undefined } })
      player.apply({ type: 'play', clip: 'reload', variant: 'empty', duration })
      const clip = player.running[0]!.clip
      const played = clip.events!.find((event) => event.data?.id === 'mag_seat')!
      const factor = duration / (clips.reload_empty ?? clips.reload)!.duration
      expect(played.t + Number(played.data!.lead)).toBeCloseTo(seat.t * factor, 6)
      expect(played.data!.lead).toBeCloseTo(RELOAD_SAMPLE_HITS.mag_seat!, 6)
      const times = clip.events!.map((event) => event.t)
      expect(times).toEqual([...times].sort((a, b) => a - b))
    }
  })

  it('loads the recordings as the weapon comes to the hands, before the first shot', () => {
    const fake = fakeEngine(new Set())
    const audio = createWeaponAudio(0.6, { engine: fake.engine, samples: { manifest } })
    const weapon = 'glock_17'
    const tool = { weapon, category: 'handgun', ammo: 10, capacity: 17, reserve: 40, reloading: false }
    const fx = createWeaponFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, audio, tool: () => tool })
    expect(fake.loads()).toBe(0)
    fx.handle({ type: 'tool', weapon }, tool)
    expect(fake.loads()).toBe(1)
    fx.dispose()
  })
})

describe('a host that has the recordings on its engine', () => {
  const armed = (ready: ReadonlySet<string>) => {
    const fake = fakeEngine(ready)
    fake.engine.register(kitSampleBank(manifest))
    return { ...fake, audio: createWeaponAudio(0.6, { engine: fake.engine }) }
  }
  const shoot = (audio: ReturnType<typeof createWeaponAudio>) => audio.shot(500, 'pistol', { caliber: caliber('9x19') } as Parameters<typeof audio.shot>[2])

  it('fires them though nobody handed it their files, at the numbers of a shot', () => {
    const { audio, plays, engine } = armed(new Set(GUNSHOT_SAMPLE_IDS))
    shoot(audio)
    expect(plays.map(({ id }) => id)).toHaveLength(1)
    const shot = engine.registry.sample(plays[0]!.id)!
    expect(GUNSHOT_SAMPLE_IDS).toContain(shot.id)
    expect(shot.choke?.voices).toBe(3)
    expect(shot.ducks?.buses).toContain('voices')
  })

  it('asks for them as the weapon comes to the hands', async () => {
    const { audio, asked } = armed(new Set())
    await audio.loadSamples()
    expect(asked).toEqual(expect.arrayContaining(['pistol_9mm', 'shotgun_12']))
  })
})
