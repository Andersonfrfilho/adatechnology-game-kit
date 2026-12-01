// The toilet used the way a real one is: a man pees standing with the lid and the seat raised, a woman pees seated, anyone poos seated; what they leave lands in
// the bowl's water; the flush primes the siphon that takes it down; more than one flush carries clogs the trap, and the next flush goes over the rim onto the
// floor; the plunger in the hand unclogs it. Every step is the toilet's own spec (`build('toilet')`) run by the object controls of game-interactables.
import { describe, expect, it } from 'vitest'
import { CLOGGED, createObjectControls } from '@adatechnology/game-interactables'
import type { BasinDrainState, ObjectControls } from '@adatechnology/game-interactables'

import { build } from './helpers'

type ItemControlsHost = Parameters<ObjectControls['run']>[1]
type ControlledHand = NonNullable<ReturnType<ItemControlsHost['hand']>>
type ControlledBody = NonNullable<ReturnType<NonNullable<ItemControlsHost['body']>>>
type ControlBodyAction = Parameters<ControlledBody['begin']>[0]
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
  /** Every progress the host was told of a thing going down the trap. */
  readonly sinking: number[]
  /** What the body was told: the pose it took, the steps and the end. */
  readonly bodyLog: Array<{ begin: ControlBodyAction } | { step: number } | 'end'>
  /** What the body answers when asked whether it can take a pose (a seat taken). */
  blocked: ReturnType<ControlledBody['blocked']>
  /** The body left the pose on its own (the player got up). */
  left: boolean
  hand: ControlledHand | null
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
    sinking: [],
    bodyLog: [],
    blocked: null,
    left: false,
    hand,
    loose: [],
    host: {
      hand: () => fake.hand,
      placeHand: () => false,
      pourHand: () => 0,
      setPart: (part, open) => {
        parts.set(part, open ? 1 : 0)
        return true
      },
      partOpening: (part) => parts.get(part) ?? 0,
      emptyInside: () => 0,
      say: (text) => void fake.said.push(text),
      body: () => ({
        sex,
        blocked: () => fake.blocked,
        begin: (action) => fake.blocked === null && fake.bodyLog.push({ begin: action }) > 0,
        step: (_time, progress) => !fake.left && fake.bodyLog.push({ step: progress }) > 0,
        end: () => void fake.bodyLog.push('end'),
      }),
      setBasin: (_basin, litres) => void fake.basin.push(litres),
      spill: (_point, litres, liquid) => void fake.spills.push({ litres, liquid }),
      looseInside: () => fake.loose,
      swallow: (id, _point, progress) => {
        fake.sinking.push(progress)
        if (progress < 1) return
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
    const real = fakeHost('male')
    const controls = toilet()
    clogWithThreePoos(real, controls)
    real.hand = PLUNGER
    expect(controls.list(named.host).find((c) => c.id === 'use.plunge')).toMatchObject({ available: false, reason: 'Segure um desentupidor' })
    expect(controls.run('use.plunge', named.host).ok).toBe(false)
    expect(controls.list(real.host).find((c) => c.id === 'use.plunge')).toMatchObject({ available: true })
  })

  it('pumped with the plunger, the trap clears and the high water goes down', () => {
    const controls = toilet()
    const man = fakeHost('male')
    clogWithThreePoos(man, controls)
    man.hand = PLUNGER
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

// A host made here, outside the test room: the toilet runs the body's time, the swallow and the overflow itself, and refuses what the host cannot do.
describe('toilet: what any host gets from it', () => {
  const steps = (body: FakeHost): number[] => body.bodyLog.flatMap((entry) => (typeof entry === 'object' && 'step' in entry ? [entry.step] : []))

  it('takes the body into the pose, tells it the time and lets it go when the seconds end', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    expect(controls.run('use.pee', woman.host).ok).toBe(true)
    expect(woman.bodyLog[0]).toEqual({ begin: { pose: 'relieve_sit', seconds: 8, seat: 'seat' } })
    run(controls, woman.host, 4)
    expect(controls.state().body).toMatchObject({ pose: 'relieve_sit' })
    expect(controls.state().body?.progress).toBeGreaterThan(0.4)
    run(controls, woman.host, 5)
    const told = steps(woman)
    expect(told.every((progress, i) => i === 0 || progress >= (told[i - 1] as number))).toBe(true)
    expect(woman.bodyLog.at(-1)).toBe('end')
    expect(woman.bodyLog.filter((entry) => entry === 'end')).toHaveLength(1)
    expect(controls.state().body).toBeNull()
  })

  it('a body that gets up early is not let go again', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    controls.run('use.poo', woman.host)
    run(controls, woman.host, 1)
    woman.left = true
    run(controls, woman.host, 9)
    expect(woman.bodyLog).not.toContain('end')
    expect(controls.state().body).toBeNull()
  })

  it('a body that cannot sit refuses the use with the reason, and nothing of it happens', () => {
    const controls = toilet()
    const woman = fakeHost('female')
    woman.blocked = 'no_seat'
    expect(controls.list(woman.host).find((c) => c.id === 'use.pee')).toMatchObject({ available: false, reason: expect.stringContaining('assento') })
    const done = controls.run('use.pee', woman.host)
    expect(done.ok).toBe(false)
    expect(done.text).toContain('assento')
    expect(woman.parts.get('lid')).toBeUndefined()
    expect(woman.bodyLog).toEqual([])
    run(controls, woman.host, 9)
    expect(bowl(controls).contents).toHaveLength(0)
  })

  it('relieving oneself needs a free hand', () => {
    const controls = toilet()
    const man = fakeHost('male', PLUNGER)
    expect(controls.list(man.host).find((c) => c.id === 'use.pee')).toMatchObject({ available: false, reason: 'Precisa das mãos livres' })
    expect(controls.run('use.pee', man.host).ok).toBe(false)
    expect(man.bodyLog).toEqual([])
  })

  it('relieving oneself asks the same free hands the sinks ask: a weapon in the hand, with nothing held, refuses it too', () => {
    const controls = toilet()
    const man = fakeHost('male')
    const armed = { ...man.host, handsFree: () => false }
    expect(controls.list(armed).find((c) => c.id === 'use.pee')).toMatchObject({ available: false, reason: 'Precisa das mãos livres' })
    expect(controls.run('use.pee', armed).ok).toBe(false)
    expect(man.bodyLog).toEqual([])
    expect(controls.list({ ...man.host, handsFree: () => true }).find((c) => c.id === 'use.pee')).toMatchObject({ available: true })
  })

  it.each(['setBasin', 'spill', 'looseInside', 'swallow', 'body'] as const)('a host without %s refuses the toilet’s uses instead of answering them as done', (capability) => {
    const controls = toilet()
    const man = fakeHost('male')
    const { [capability]: _left, ...lacking } = man.host
    const host: ItemControlsHost = lacking
    const pee = controls.list(host).find((c) => c.id === 'use.pee')
    expect(pee?.available).toBe(false)
    expect(pee?.reason).toContain(capability === 'body' ? 'corpo' : capability)
    expect(controls.run('use.pee', host).ok).toBe(false)
    expect(man.parts.get('lid')).toBeUndefined()
  })

  it('a thing going down the trap sinks over its seconds, and the toilet taken out of the world meanwhile lets it go at once', () => {
    const controls = toilet()
    const man = fakeHost('male')
    man.loose = [{ id: 'coin', size: [0.025, 0.002, 0.025], kg: 0.007 }]
    controls.run(FLUSH, man.host)
    for (let i = 0; i < 30 * 8 && man.sinking.length < 3; i++) controls.update(1 / 30, man.host)
    expect(man.sinking.length).toBeGreaterThanOrEqual(3)
    expect(man.sinking.every((progress) => progress > 0 && progress < 1)).toBe(true)
    expect(man.swallowed).toEqual([])
    controls.dispose()
    expect(man.sinking.at(-1)).toBe(1)
    expect(man.swallowed).toEqual(['coin'])
  })

  it('the toilet taken out of the world in the middle of a use lets the body go', () => {
    const controls = toilet()
    const man = fakeHost('male')
    controls.run('use.pee', man.host)
    run(controls, man.host, 2)
    controls.dispose()
    expect(man.bodyLog.at(-1)).toBe('end')
  })

  it('gathers what goes over the rim before the host spills it', () => {
    const controls = toilet()
    const man = fakeHost('male')
    for (let i = 0; i < 3; i++) {
      controls.run('use.poo', man.host)
      run(controls, man.host, 12)
    }
    controls.run(FLUSH, man.host)
    run(controls, man.host, 25)
    man.spills.length = 0
    controls.run(FLUSH, man.host)
    run(controls, man.host, 6)
    expect(man.spills.length).toBeGreaterThan(0)
    // one spill a quarter of a second at most, not one a step
    expect(man.spills.length).toBeLessThanOrEqual(6 * 4 + 1)
  })

  it('the plunger moves the body too', () => {
    const controls = toilet()
    const man = fakeHost('male')
    for (let i = 0; i < 3; i++) {
      controls.run('use.poo', man.host)
      run(controls, man.host, 12)
    }
    controls.run(FLUSH, man.host)
    run(controls, man.host, 25)
    man.hand = PLUNGER
    man.bodyLog.length = 0
    expect(controls.run('use.plunge', man.host).ok).toBe(true)
    expect(man.bodyLog[0]).toMatchObject({ begin: { pose: 'plunge', seconds: 4 } })
  })
})
