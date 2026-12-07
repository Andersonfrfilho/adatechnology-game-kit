import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { KIT_SAMPLE_ALIASES, KIT_SAMPLE_CUTS, createSoundRegistry, kitSampleBank, loadKitSamples, withCuts } from '../src'
import type { SfxManifest, SoundBank } from '../src'

const manifest = JSON.parse(readFileSync(join(__dirname, '../assets/sfx/manifest.json'), 'utf8')) as SfxManifest

describe('kit samples', () => {
  it('every file of the kit has an SDK licence and a source', () => {
    const files = manifest.sounds.flatMap((sound) => Object.values(sound.layers).flatMap((entries) => entries ?? []))
    expect(files.length).toBeGreaterThan(500)
    for (const file of files) {
      expect(['CC0', 'CC-BY']).toContain(file.license)
      expect(file.source).toMatch(/^https:\/\//)
    }
  })

  it('a cut plays the piece of each named take of its source, and nothing when the source or its takes are missing', () => {
    const bank = kitSampleBank(manifest, { baseUrl: './sfx/' })
    const byId = new Map((bank.samples ?? []).map((sound) => [sound.id, sound]))
    for (const [id, cut] of Object.entries(KIT_SAMPLE_CUTS)) {
      const sound = byId.get(id)
      const source = byId.get(cut.from)
      expect(sound, id).toBeDefined()
      expect(sound!.bus).toBe(source!.bus)
      expect(sound!.far).toBeUndefined()
      expect(sound!.close.map((ref) => [ref.offset, ref.duration])).toEqual(
        source!.close.flatMap((ref) => Object.entries(cut.starts).filter(([take]) => ref.url.includes(take)).map(([, start]) => [start, cut.seconds])),
      )
    }
    const one = { id: 'a', bus: 'world', close: [{ url: 'a_01.ogg' }], sources: [] } as const
    expect(withCuts([one], { b: { from: 'missing', seconds: 1, starts: { '_01.': 0 } } }).map((s) => s.id)).toEqual(['a'])
    expect(withCuts([one], { b: { from: 'a', seconds: 1, starts: { '_02.': 0 } } }).map((s) => s.id)).toEqual(['a'])
    expect(kitSampleBank(manifest, { cuts: {} }).samples?.some((s) => s.id in KIT_SAMPLE_CUTS)).toBe(false)
  })

  it('a recipe id named in the aliases plays the takes of its file id', () => {
    const bank = kitSampleBank(manifest, { baseUrl: './sfx/' })
    const byId = new Map((bank.samples ?? []).map((sound) => [sound.id, sound]))
    for (const [alias, target] of Object.entries(KIT_SAMPLE_ALIASES)) {
      const sound = byId.get(alias)
      expect(sound, alias).toBeDefined()
      expect(sound?.close.map((ref) => ref.url)).toEqual(byId.get(target)?.close.map((ref) => ref.url))
      expect(sound?.close[0]?.url.startsWith('./sfx/')).toBe(true)
    }
  })

  it('voices go on the voices bus, ambience on ambience, the rest in the world', () => {
    const bank = kitSampleBank(manifest)
    const bus = (id: string) => bank.samples?.find((sound) => sound.id === id)?.bus
    expect(bus('player_hurt_male')).toBe('voices')
    expect(bus('ambience_city_day')).toBe('ambience')
    expect(bus('door_wood_shut')).toBe('world')
  })

  it('registers the bank from the fetched manifest, and gives up quietly when there is none', async () => {
    const banks: SoundBank[] = []
    const engine = { register: (bank: SoundBank) => void banks.push(bank) }
    const bank = await loadKitSamples(engine, { baseUrl: '/s/', fetchManifest: async (url) => (expect(url).toBe('/s/manifest.json'), manifest) })
    expect(bank && createSoundRegistry([bank]).sample('shut_wood')).toBeTruthy()
    expect(await loadKitSamples(engine, { fetchManifest: async () => Promise.reject(new Error('file://')) })).toBeNull()
    expect(banks).toHaveLength(1)
  })

  it('does not even ask for the manifest from a page opened from disk (the refused fetch would log a console error)', async () => {
    const fetched: string[] = []
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (url: string) => (fetched.push(String(url)), new Response('{}'))) as typeof fetch
    try {
      expect(await loadKitSamples({ register: () => undefined }, { baseUrl: 'file:///room/sfx/' })).toBeNull()
      expect(fetched).toEqual([])
    } finally {
      globalThis.fetch = realFetch
    }
  })
})

describe('a game pointing ids at its own files', () => {
  it('keeps the kit numbers of the id, plays the game takes in place of every kit file, and adds the ids the kit lacks', async () => {
    const { createSoundRegistry, kitSampleBank, pointSamples } = await import('../src')
    const registry = createSoundRegistry([kitSampleBank(manifest as never, { baseUrl: '/kit/' })])
    const kit = registry.sample('pistol_9mm')!
    pointSamples({ registry, register: (bank) => registry.register(bank) }, { pistol_9mm: ['armas/tiro_1.ogg', 'armas/tiro_2.ogg'], radio_static: 'ui/radio.ogg' }, { baseUrl: '/game/' })
    const game = registry.sample('pistol_9mm')!
    expect(game.close.map((take) => take.url)).toEqual(['/game/armas/tiro_1.ogg', '/game/armas/tiro_2.ogg'])
    expect(game.bus).toBe(kit.bus)
    expect(game.far).toBeUndefined()
    expect(game.tiers).toBeUndefined()
    expect(registry.sample('radio_static')).toMatchObject({ id: 'radio_static', bus: 'world', close: [{ url: '/game/ui/radio.ogg' }] })
    expect(registry.sample('wood_hit')!.close[0]!.url).toMatch(/^\/kit\//)
  })
})
