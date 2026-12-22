import { describe, expect, it } from 'vitest'

import { AppearancePalette, createCharacters, createConditionTimeline, createCorpseLedger, createRng, drawAppearance, drawBodyVariance, variantCountFor, variantDecay, variantSeed } from '../src'
import infection from '../../game-characters-undead/src/data/infection.json'

describe('ConditionTimeline', () => {
  const phases = infection.stages.map((stage, index) => ({
    id: String(index),
    startsAt: index === 0 ? 0 : (stage.fromHours ?? 48),
    effects: { skin: stage.skin, hunch: stage.hunch, arms: stage.arms },
  }))

  it('walks the Elenco stages on an hours clock', () => {
    const timeline = createConditionTimeline({ phases, unitsPerSecond: 1 / 3600 })
    expect(timeline.sample().phase.id).toBe('0')
    expect(timeline.advance(3 * 3600).phase.id).toBe('1')
    expect(timeline.advance(10 * 3600).effects.skin).toBe(0.42)
    expect(timeline.seek(31).effects.arms).toBe(0.25)
    const last = timeline.seek(49)
    expect(last.isFinal).toBe(true)
    expect(last.effects.skin).toBe(1)
  })

  it('an accelerated clock is just another unit rate', () => {
    const { accelerated } = infection
    const timeline = createConditionTimeline({
      unitsPerSecond: 1,
      phases: [
        { id: 'well', startsAt: 0 },
        { id: 'fever', startsAt: accelerated.feverSeconds },
        { id: 'delirium', startsAt: accelerated.deliriumSeconds },
        { id: 'dead', startsAt: accelerated.deathSeconds },
        { id: 'turned', startsAt: accelerated.deathSeconds + accelerated.reanimateSeconds },
      ],
    })
    expect(timeline.advance(29.9).phase.id).toBe('well')
    expect(timeline.advance(0.1).phase.id).toBe('fever')
    expect(timeline.advance(100).phase.id).toBe('turned')
    timeline.reset()
    expect(timeline.sample().index).toBe(0)
  })

  it('blends effects toward the next phase when asked', () => {
    const timeline = createConditionTimeline({ blend: true, phases: [{ id: 'a', startsAt: 0, effects: { skin: 0 } }, { id: 'b', startsAt: 10, effects: { skin: 1 } }] })
    expect(timeline.seek(5).effects.skin).toBe(0.5)
  })

  it('needs a phase', () => {
    expect(() => createConditionTimeline({ phases: [] })).toThrow()
  })
})

describe('corpses', () => {
  it('over the cap the oldest corpse out of view sinks and goes; the ones in view stay (it never pops in view)', () => {
    const ledger = createCorpseLedger<string>({ max: 3, seconds: 100, sinkSeconds: 2 })
    ledger.add('a')
    ledger.update(4)
    ledger.add('b')
    ledger.update(4)
    ledger.add('c')
    ledger.add('d')
    // a is the oldest but in view: b (the next oldest, out of view) sinks instead; a is untouched
    const inView = (data: string): boolean => data === 'a'
    expect(ledger.update(0.1, inView)).toEqual([])
    expect(ledger.entries.map((entry) => [entry.data, entry.sinking])).toEqual([['a', false], ['b', true], ['c', false], ['d', false]])
    expect(ledger.entries[1]?.sink).toBe(0)
    ledger.update(1, inView)
    expect(ledger.entries[1]?.sink).toBeCloseTo(0.5, 6)
    expect(ledger.count).toBe(4)
    expect(ledger.update(1, inView)).toEqual(['b'])
    expect(ledger.entries.map((entry) => entry.data)).toEqual(['a', 'd', 'c'])
  })

  it('with every corpse in view nothing is taken away: the ledger overflows and waits, then sinks one only while it is out of view', () => {
    const ledger = createCorpseLedger<number>({ max: 5, seconds: 1000, sinkSeconds: 1 })
    for (let index = 0; index < 9; index++) ledger.add(index)
    for (let step = 0; step < 50; step++) expect(ledger.update(0.1, () => true)).toEqual([])
    expect(ledger.count).toBe(9)
    expect(ledger.entries.every((entry) => !entry.sinking && entry.sink === 0)).toBe(true)
    ledger.update(0.1, (n) => n !== 3)
    expect(ledger.entries.filter((entry) => entry.sinking).map((entry) => entry.data)).toEqual([3])
    // back in view half way down: it stays where it is, and no other one is taken in its place
    ledger.update(0.5, (n) => n !== 3)
    for (let step = 0; step < 50; step++) expect(ledger.update(0.1, () => true)).toEqual([])
    expect(ledger.count).toBe(9)
    expect(ledger.entries.filter((entry) => entry.sinking).map((entry) => [entry.data, entry.sink])).toEqual([[3, 0.5]])
    // out of view again: it goes on from there and leaves
    expect(ledger.update(0.4, (n) => n !== 3)).toEqual([])
    expect(ledger.update(0.2, (n) => n !== 3)).toEqual([3])
    expect(ledger.count).toBe(8)
  })

  it('respects the cap out of view: the corpses over it are the oldest, one sinking each, none removed before its sink is done', () => {
    const ledger = createCorpseLedger<number>({ max: 4, seconds: 1000, sinkSeconds: 2 })
    for (let index = 0; index < 4; index++) {
      ledger.add(index)
      ledger.update(1)
    }
    for (let index = 4; index < 7; index++) ledger.add(index)
    ledger.update(0.5, () => false)
    expect(ledger.entries.filter((entry) => entry.sinking).map((entry) => entry.data).sort()).toEqual([0, 1, 2])
    expect(ledger.count).toBe(7)
    const gone: number[] = []
    for (let step = 0; step < 6; step++) gone.push(...ledger.update(0.5, () => false))
    expect(gone.sort()).toEqual([0, 1, 2])
    expect(ledger.entries.map((entry) => entry.data).sort()).toEqual([3, 4, 5, 6])
  })

  it('corpses past their life follow the same rule: they sink only out of view', () => {
    const ledger = createCorpseLedger<string>({ max: 10, seconds: 10, sinkSeconds: 1 })
    ledger.add('seen')
    ledger.add('hidden')
    ledger.update(11, (data) => data === 'seen')
    expect(ledger.entries.map((entry) => entry.sinking)).toEqual([false, true])
    expect(ledger.update(1, (data) => data === 'seen')).toEqual(['hidden'])
    expect(ledger.update(5, () => true)).toEqual([])
    expect(ledger.count).toBe(1)
    ledger.update(1, () => false)
    expect(ledger.update(1, () => false)).toEqual(['seen'])
  })

  it('is deterministic and allocates nothing in a step', () => {
    const run = (): string[] => {
      const ledger = createCorpseLedger<number>({ max: 20, seconds: 50, sinkSeconds: 2 })
      const log: string[] = []
      ledger.subscribe({ removed: (entry, reason) => log.push(`${entry.data}:${reason}`) })
      for (let step = 0; step < 300; step++) {
        if (step % 2 === 0) ledger.add(step)
        ledger.update(0.25, (n) => n % 3 === 0)
      }
      return log
    }
    expect(run()).toEqual(run())
    const ledger = createCorpseLedger<number>({ max: 3, seconds: 5, sinkSeconds: 1 })
    for (let index = 0; index < 8; index++) ledger.add(index)
    const visible = (n: number): boolean => n === 0
    ledger.update(0.1, visible)
    const first = ledger.update(0.1, visible)
    expect(ledger.update(0.1, visible)).toBe(first)
  })

  it('every corpse has an id that outlives the swaps and is never reused, and a listener hears each add and removal with its reason', () => {
    const ledger = createCorpseLedger<string>({ max: 3, seconds: 10, sinkSeconds: 1 })
    const heard: string[] = []
    const stop = ledger.subscribe({
      added: (entry) => heard.push(`+${entry.data}#${entry.id}`),
      removed: (entry, reason) => heard.push(`-${entry.data}#${entry.id}:${reason}`),
    })
    ledger.add('a')
    ledger.update(4)
    ledger.add('b')
    ledger.update(4)
    ledger.add('c')
    ledger.add('d')
    ledger.remove(1)
    ledger.update(11)
    ledger.update(1)
    ledger.add('x')
    ledger.clear()
    expect(heard).toEqual(['+a#1', '+b#2', '+c#3', '+d#4', '-b#2:taken', '-a#1:sunk', '-c#3:sunk', '-d#4:sunk', '+x#5', '-x#5:cleared'])
    stop()
    ledger.add('e')
    expect(heard).toHaveLength(10)
    expect(ledger.entries[0]?.id).toBe(6)
  })

  it('replace puts new data on a corpse by id and keeps its id, age and place', () => {
    const ledger = createCorpseLedger<string>({ max: 3, seconds: 10 })
    ledger.add('a')
    ledger.add('b')
    ledger.update(4)
    const id = ledger.entries[1]?.id as number
    expect(ledger.replace(id, 'b-moved')).toBe(true)
    expect(ledger.entries.map((entry) => entry.data)).toEqual(['a', 'b-moved'])
    expect(ledger.entries[1]).toMatchObject({ id, age: 4 })
    expect(ledger.replace(99, 'nobody')).toBe(false)
  })

  it('the kit makes a ledger with its own cap and lifetime (400 bodies, 900 s)', () => {
    const kit = createCharacters()
    const ledger = kit.createCorpses<number>()
    for (let index = 0; index < 401; index++) ledger.add(index)
    expect(ledger.count).toBe(401)
    ledger.update(0.1)
    ledger.update(10)
    expect(ledger.count).toBe(400)
    expect(createCharacters({ corpses: { max: 2 } }).createCorpses<number>().add(1)).toBeUndefined()
  })
})

describe('appearance', () => {
  it('draws the body variance in the order of zSpawn: three height draws, the band, the build, the speed and the wander speed', () => {
    const draws: number[] = []
    const random = createRng(7)
    const recording = (): number => {
      const value = random()
      draws.push(value)
      return value
    }
    const variance = drawBodyVariance(recording, { height: 1.42 })
    expect(draws).toHaveLength(7)
    const [h1, h2, h3, band, inside, speed, wander] = draws as [number, number, number, number, number, number, number]
    expect(variance.height).toBe(Math.min(1.1, Math.max(0.9, 1 + (h1 + h2 + h3 - 1.5) * 0.09)) * 1.42)
    const lean = band < 0.3
    const heavy = band >= 0.8
    expect(variance.buildClass).toBe(lean ? 'lean' : heavy ? 'heavy' : 'average')
    expect(variance.build).toBe(lean ? 0.85 + inside * 0.1 : heavy ? 1.08 + inside * 0.17 : 0.95 + inside * 0.13)
    expect(variance.speedFactor).toBe((lean ? 1.05 : heavy ? 0.9 : 1) * (0.92 + speed * 0.16))
    expect(variance.wanderFactor).toBe(0.8 + wander * 0.4)
  })

  it('the ZVAR rule: variant counts, seeds and decay', () => {
    expect(['walker', 'runner', 'crawler', 'brute', 'screamer'].map(variantCountFor)).toEqual([4, 3, 2, 2, 1])
    expect(variantSeed(2, 1)).toBe(7000 + 202 + 13)
    expect([0, 1, 2, 3, 4].map(variantDecay)).toEqual([1, 2, 1, 2, 1])
  })

  it('the v17 look draws in the builder order and hands the stream on', () => {
    const { traits, random } = drawAppearance({ seed: 5 })
    const mirror = createRng(5)
    const female = mirror() < 0.42
    expect(traits.female).toBe(female)
    expect(traits.tone).toBe(AppearancePalette.SKIN_TONES[Math.floor(mirror() * 6)])
    expect(traits.topColor).toBe(AppearancePalette.TOP_COLORS[Math.floor(mirror() * 16)])
    expect(traits.pantsColor).toBe(AppearancePalette.PANTS_COLORS[Math.floor(mirror() * 7)])
    expect(traits.sleeve).toBe(AppearancePalette.SLEEVES[Math.floor(mirror() * 4)])
    expect(random).toBeTypeOf('function')
    expect(drawAppearance({ seed: 5 }).traits).toEqual(traits)
  })

  it('a woman skips the beard roll, an outfit with a hat skips the cap roll, and a brute never rolls its sex', () => {
    const woman = drawAppearance({ seed: 1, female: true })
    const man = drawAppearance({ seed: 1, female: false })
    expect(woman.traits.beard).toBe(false)
    expect(woman.random()).not.toBe(man.random())
    const hatted = drawAppearance({ seed: 3, outfit: { cloth: 0x123456, pants: 0x654321, hat: 'cap' } })
    expect(hatted.traits.cap).toBe(false)
    expect(hatted.traits.topColor).toBe(0x123456)
    expect(drawAppearance({ seed: 3, allowFemale: false }).traits.female).toBe(false)
  })

  it('a baked crowd variant has the fixed look', () => {
    const { traits } = drawAppearance({ seed: 7000, uniform: true, typeIndex: 2 })
    expect(traits).toMatchObject({ female: false, hair: 'short', headWidth: 1, bag: false, topColor: 0x5d4a3a })
  })
})
