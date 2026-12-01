// The toilet used the way a real one is: a man pees standing with the lid and the seat raised, a woman pees seated, anyone poos seated; what they leave lands in
// the bowl's water; the flush primes the siphon that takes it down; more than one flush carries clogs the trap, and the next flush goes over the rim onto the
// floor; the plunger in the hand unclogs it. Every step is the toilet's own spec (`build('toilet')`) run by the object controls of game-interactables.
import { describe, expect, it } from 'vitest'
import { CLOGGED, createObjectControls } from '@adatechnology/game-interactables'
import type { BasinDrainState, ObjectControls } from '@adatechnology/game-interactables'

import { build } from './helpers'

type ItemControlsHost = Parameters<ObjectControls['run']>[1]
type ControlledHand = NonNullable<ReturnType<ItemControlsHost['hand']>>
type LooseThing = ReturnType<NonNullable<ItemControlsHost['looseInside']>>[number]

const PLUNGER: ControlledHand = { itemId: 'item_plunger', name: 'Desentupidor', kg: 0.45, size: [0.14, 0.55, 0.14], tools: ['plunger'] }
/** Named like a plunger, but the catalogue does not say it works as one. */
const NAMED_PLUNGER: ControlledHand = { itemId: 'foo_plunger', name: 'Foo', kg: 0.45, size: [0.14, 0.55, 0.14] }
const FLUSH = 'object:use_flush'

interface FakeHost {
  readonly host: ItemControlsHost
  readonly parts: Map<string, number>
  readonly said: string[]
  readonly basin: number[]
  readonly spills: Array<{ litres: number; liquid: string }>
  readonly swallowed: string[]
  loose: LooseThing[]
}

function fakeHost(sex: 'male' | 'female', hand: ControlledHand | null = null): FakeHost {
  const parts = new Map<string, number>()
  const fake: FakeHost = {
    parts,
    said: [],
    basin: [],
    spills: [],
    swallowed: [],
    loose: [],
    host: {
      hand: () => hand,
      placeHand: () => false,
      pourHand: () => 0,
      setPart: (part, open) => {
        parts.set(part, open ? 1 : 0)
        return true
      },
      partOpening: (part) => parts.get(part) ?? 0,
      emptyInside: () => 0,
      say: (text) => void fake.said.push(text),
      body: () => ({ sex }),
      setBasin: (_basin, litres) => void fake.basin.push(litres),
      spill: (_point, litres, liquid) => void fake.spills.push({ litres, liquid }),
      looseInside: () => fake.loose,
      swallow: (id) => {
        fake.swallowed.push(id)
        fake.loose = fake.loose.filter((thing) => thing.id !== id)
      },
    },
  }
  return fake
}

const toilet = (): ObjectControls => createObjectControls({ spec: build('toilet').spec, locale: 'pt-BR' })
const run = (controls: ObjectControls, host: ItemControlsHost, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 30) controls.update(1 / 30, host)
}
const bowl = (controls: ObjectControls): BasinDrainState => {
  const state = controls.state().drains.bowl
  if (!state) throw new Error('the toilet has no trap')
  return state
}

describe('toilet: relieving oneself', () => {
  it('a man pees standing in front of the bowl with the lid and the seat ring raised', () => {
    const controls = toilet()
    const man = fakeHost('male')
    const done = controls.run('use.pee', man.host)
    expect(done.ok).toBe(true)
    expect(done.body).toMatchObject({ pose: 'relieve_stand' })
    expect(done.body?.at?.[2]).toBeGreaterThan(0.4)
    expect(man.parts.get('lid')).toBe(1)
    expect(man.parts.get('seat_ring')).toBe(1)
  })

  it('a woman pees seated on the seat, the lid up and the ring down', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    const done = controls.run('use.pee', woman.host)
    expect(done.body).toEqual({ pose: 'relieve_sit', seconds: 8, seat: 'seat' })
    expect(woman.parts.get('lid')).toBe(1)
    expect(woman.parts.get('seat_ring')).toBe(0)
  })

  it.each(['male', 'female'] as const)('a %s poos seated', (sex) => {
    const controls = toilet()
    const body = fakeHost(sex)
    expect(controls.run('use.poo', body.host).body).toMatchObject({ pose: 'relieve_sit', seat: 'seat' })
  })

  it('what the body leaves lands in the water as it ends, and the flush takes it down', () => {
    const controls = toilet()
    const man = fakeHost('male')
    controls.run('use.poo', man.host)
    expect(bowl(controls).contents).toHaveLength(0)
    run(controls, man.host, 12)
    expect(bowl(controls).contents.map((c) => c.kind).sort()).toEqual(['feces', 'paper', 'paper'])
    expect(controls.state().soil.bowl).toBe('feces')
    controls.run(FLUSH, man.host)
    run(controls, man.host, 4)
    expect(bowl(controls).contents).toHaveLength(0)
    expect(controls.state().soil.bowl).toBe('clean')
    expect(Math.max(...man.basin)).toBeGreaterThan(Math.min(...man.basin) + 1)
  })
})

describe('toilet: the flush', () => {
  it('raises the water, swirls it down under where it stood and the refill brings it back', () => {
    const controls = toilet()
    const man = fakeHost('male')
    run(controls, man.host, 1)
    const still = bowl(controls).litres
    controls.run(FLUSH, man.host)
    const phases = new Set<string>()
    let high = still
    let low = still
    for (let t = 0; t < 30; t += 1 / 30) {
      controls.update(1 / 30, man.host)
      const s = bowl(controls)
      phases.add(s.phase)
      high = Math.max(high, s.litres)
      low = Math.min(low, s.litres)
    }
    expect([...phases]).toEqual(expect.arrayContaining(['filling', 'siphon', 'refill', 'still']))
    expect(high).toBeGreaterThan(still + 0.5)
    expect(low).toBeLessThan(still - 0.5)
    expect(bowl(controls).litres).toBeCloseTo(still, 1)
    expect(man.spills).toHaveLength(0)
  })

  it('takes a small thing dropped in the bowl down the trap, and the host lets it go', () => {
    const controls = toilet()
    const man = fakeHost('male')
    man.loose = [{ id: 'coin', size: [0.025, 0.002, 0.025], kg: 0.007 }]
    controls.run(FLUSH, man.host)
    run(controls, man.host, 8)
    expect(man.swallowed).toEqual(['coin'])
  })
})

describe('toilet: clogged', () => {
  const clogWithThreePoos = (body: FakeHost, controls: ObjectControls): void => {
    for (let i = 0; i < 3; i++) {
      controls.run('use.poo', body.host)
      run(controls, body.host, 12)
    }
    controls.run(FLUSH, body.host)
    run(controls, body.host, 25)
  }

  it('more than one flush carries packs the trap, and the next flush overflows the rim onto the floor as sewage', () => {
    const controls = toilet()
    const man = fakeHost('male')
    clogWithThreePoos(man, controls)
    expect(bowl(controls).clog).toBeGreaterThanOrEqual(CLOGGED)
    expect(bowl(controls).cause).toBe('packed')
    expect(man.said.some((text) => text.endsWith('entupiu'))).toBe(true)
    controls.run(FLUSH, man.host)
    run(controls, man.host, 6)
    const spilled = man.spills.reduce((sum, s) => sum + s.litres, 0)
    expect(spilled).toBeGreaterThan(2)
    expect(man.spills.every((s) => s.liquid === 'sewage')).toBe(true)
    expect(man.said.some((text) => text.endsWith('transbordando'))).toBe(true)
  })

  it('a save keeps the clog: serialized and loaded into a new toilet, the water, the clog and what is in the trap come back', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    clogWithThreePoos(woman, controls)
    woman.loose = [{ id: 'phone_case', size: [0.15, 0.08, 0.07], kg: 0.3 }]
    controls.run(FLUSH, woman.host)
    run(controls, woman.host, 6)
    const before = bowl(controls)
    expect(before.clog).toBeGreaterThanOrEqual(CLOGGED)
    const saved = JSON.parse(JSON.stringify(controls.serialize())) as ReturnType<ObjectControls['serialize']>
    const loaded = toilet()
    loaded.load(saved)
    expect(bowl(loaded)).toEqual(before)
    expect(loaded.state().soil.bowl).toBe(controls.state().soil.bowl)
  })

  it('a thing too wide for the trap lodges in it', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    woman.loose = [{ id: 'phone_case', size: [0.15, 0.08, 0.07], kg: 0.3 }]
    controls.run(FLUSH, woman.host)
    run(controls, woman.host, 25)
    expect(bowl(controls).cause).toBe('object')
    expect(woman.swallowed).toEqual([])
  })

  it('the plunger needs a plunger in the hand', () => {
    const controls = toilet()
    const empty = fakeHost('male')
    expect(controls.list(empty.host).find((c) => c.id === 'use.plunge')).toMatchObject({ available: false, reason: 'Segure um desentupidor' })
  })

  it('an item named like a plunger but without the plunger tool does not work the trap; the real plunger does', () => {
    const named = fakeHost('male', NAMED_PLUNGER)
    const real = fakeHost('male', PLUNGER)
    const controls = toilet()
    clogWithThreePoos(real, controls)
    expect(controls.list(named.host).find((c) => c.id === 'use.plunge')).toMatchObject({ available: false, reason: 'Segure um desentupidor' })
    expect(controls.run('use.plunge', named.host).ok).toBe(false)
    expect(controls.list(real.host).find((c) => c.id === 'use.plunge')).toMatchObject({ available: true })
  })

  it('pumped with the plunger, the trap clears and the high water goes down', () => {
    const controls = toilet()
    const man = fakeHost('male', PLUNGER)
    clogWithThreePoos(man, controls)
    controls.run(FLUSH, man.host)
    run(controls, man.host, 4)
    const high = bowl(controls).level
    const done = controls.run('use.plunge', man.host)
    expect(done.ok).toBe(true)
    expect(done.body).toMatchObject({ pose: 'plunge', seconds: 4 })
    run(controls, man.host, 4.5)
    expect(bowl(controls).clog).toBe(0)
    expect(man.said, JSON.stringify(man.said)).toContainEqual(expect.stringContaining('desentupido'))
    run(controls, man.host, 20)
    expect(bowl(controls).level).toBeLessThan(high - 0.02)
  })
})
