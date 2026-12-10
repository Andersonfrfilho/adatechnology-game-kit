import { WASH_SURFACES } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { aimHandUse, createHandUse, HAND_USE_ARM, HAND_USE_SHOULDER, HAND_USES, handUseOf } from '../src'

describe('hand uses', () => {
  it('starts and ends every use at the hand rest, with keys in order inside the duration', () => {
    for (const def of HAND_USES) {
      const first = def.keys[0]!
      const last = def.keys[def.keys.length - 1]!
      expect(first.t, def.id).toBe(0)
      expect(last.t, def.id).toBe(def.duration)
      expect(last.position, def.id).toEqual(first.position)
      for (let i = 1; i < def.keys.length; i++) expect(def.keys[i]!.t, def.id).toBeGreaterThan(def.keys[i - 1]!.t)
      expect(def.keys.some((key) => key.action), def.id).toBe(true)
    }
  })

  it('eats in three bites, the food at the mouth on each', () => {
    const player = createHandUse(handUseOf('eat_food')!)
    const bites: number[] = []
    let atMouth = 0
    while (!player.done) {
      for (const event of player.update(1 / 60)) {
        bites.push(event.share)
        const { position } = player.pose()
        atMouth = Math.max(atMouth, position[1])
      }
    }
    expect(bites.map((share) => Math.round(share * 100))).toEqual([33, 67, 100])
    expect(atMouth).toBeGreaterThan(-0.02)
    expect(player.pose().position).toEqual([0.22, -0.2, -0.4])
  })

  it('takes medicine to the mouth, keeps both hands together for soap and winds a dressing round the other forearm', () => {
    expect(handUseOf('take_medicine')?.body).toBe('mouth')
    expect(handUseOf('apply_dressing')?.body).toBe('body')
    expect(handUseOf('use_hygiene')?.body).toBe('two_hands')
  })

  it('washes the dishes with both hands low at the sink, scrubbing three times, and holds a cup still under the tap to fill it', () => {
    const lowest = (id: string): number => Math.min(...handUseOf(id)!.keys.map((key) => key.position[1]))
    expect(handUseOf('wash_dishes')?.body).toBe('two_hands')
    expect(handUseOf('fill_cup')?.body).toBe('hand')
    expect(lowest('wash_dishes')).toBeLessThan(-0.5)
    expect(lowest('fill_cup')).toBeLessThan(-0.5)
    expect(handUseOf('wash_dishes')!.keys.filter((key) => key.action === 'scrub')).toHaveLength(3)
    expect(handUseOf('drink')?.body).toBe('mouth')
  })

  it('switches a flashlight, lights a lighter, talks on a radio and turns a key, each at its own action', () => {
    const actionsOf = (id: string): string[] => {
      const player = createHandUse(handUseOf(id)!)
      const seen: string[] = []
      while (!player.done) for (const event of player.update(1 / 60)) seen.push(event.action)
      return seen
    }
    expect(actionsOf('toggle_flashlight')).toEqual(['switch'])
    expect(actionsOf('light_lighter')).toEqual(['ignite'])
    expect(actionsOf('use_radio')).toEqual(['tune', 'talk'])
    expect(actionsOf('turn_key')).toEqual(['turn'])
    expect(handUseOf('use_radio')?.body).toBe('mouth')
    expect(handUseOf('turn_key')?.body).toBe('reach')
  })

  it('takes a key to the lock it is aimed at, no farther than an arm reaches, and leaves the other keys where they were', () => {
    const def = handUseOf('turn_key')!
    const lock = [0.05, -0.3, -0.5] as const
    const aimed = aimHandUse(def, lock)
    const firstReach = aimed.keys.find((key) => key.reach)!
    expect(firstReach.position.map((n) => +n.toFixed(6))).toEqual([...lock])
    expect(aimed.keys[0]!.position).toEqual(def.keys[0]!.position)
    const far = aimHandUse(def, [0, 0, -3]).keys.find((key) => key.reach)!
    // the reach is the arm's, from the shoulder: farther forward and down than the old arm's length from the eye
    const [sx, sy, sz] = HAND_USE_SHOULDER
    expect(Math.hypot(far.position[0] - sx, far.position[1] - sy, far.position[2] - sz)).toBeCloseTo(HAND_USE_ARM, 6)
    const sink = aimHandUse(def, [0.05, -0.55, -0.45]).keys.find((key) => key.reach)!
    expect(sink.position).toEqual([0.05, -0.55, -0.45])
    expect(aimHandUse(handUseOf('eat_food')!, lock)).toBe(handUseOf('eat_food'))
  })

  it('stops when cancelled', () => {
    const player = createHandUse(handUseOf('use_hygiene')!)
    player.update(0.5)
    player.cancel()
    expect(player.done).toBe(true)
    expect(player.update(1)).toEqual([])
  })

  describe('washing', () => {
    const played = (id: string): Array<{ action: string; surface?: string; y: number; x: number }> => {
      const player = createHandUse(handUseOf(id)!)
      const seen: Array<{ action: string; surface?: string; y: number; x: number }> = []
      while (!player.done) {
        for (const event of player.update(1 / 60)) {
          const { position } = player.pose()
          seen.push({ action: event.action, ...(event.surface ? { surface: event.surface } : {}), y: position[1], x: position[0] })
        }
      }
      return seen
    }
    const surfacesOf = (id: string, action: string): string[] => [...new Set(played(id).filter((event) => event.action === action).map((event) => event.surface ?? ''))]

    it('takes one dose before any foam, and every foam, rinse, spit and drying names its surface', () => {
      for (const id of ['lather_body', 'shampoo_hair', 'brush_teeth', 'wash_hands']) {
        const events = played(id)
        expect(events.filter((event) => event.action === 'dose'), id).toHaveLength(1)
        const dose = events.findIndex((event) => event.action === 'dose')
        expect(events.findIndex((event) => event.action === 'lather'), id).toBeGreaterThan(dose)
        for (const event of events) if (['lather', 'rinse', 'spit', 'dry'].includes(event.action)) expect(event.surface, `${id} ${event.action}`).toBeDefined()
      }
    })

    it('soaps the hands, the other forearm and the chest and belly in the shower', () => {
      expect(handUseOf('lather_body')?.body).toBe('body')
      expect(surfacesOf('lather_body', 'lather')).toEqual(['hands', 'arms', 'torso'])
      const torso = played('lather_body').filter((event) => event.surface === 'torso')
      expect(Math.min(...torso.map((event) => event.y))).toBeLessThan(-0.45)
    })

    it('pours shampoo in the palm and rubs it into the hair above the eyes', () => {
      expect(handUseOf('shampoo_hair')?.body).toBe('scalp')
      const hair = played('shampoo_hair').filter((event) => event.action === 'lather')
      expect(hair.length).toBeGreaterThanOrEqual(3)
      for (const event of hair) expect(event.y).toBeGreaterThan(0)
      expect(surfacesOf('shampoo_hair', 'lather')).toEqual(['hair'])
    })

    it('brushes side to side at the mouth, spits and rinses the brush low over the basin', () => {
      const events = played('brush_teeth')
      const mouth = events.filter((event) => event.action === 'lather')
      expect(mouth.length).toBeGreaterThanOrEqual(3)
      for (const event of mouth) expect(event.y).toBeGreaterThan(-0.1)
      expect(events.map((event) => event.action).slice(-2)).toEqual(['spit', 'rinse'])
      expect(events.at(-1)?.surface).toBe('brush')
      expect(events.at(-1)!.y).toBeLessThan(-0.3)
    })

    it('wets the hands, soaps them, rinses them under the tap and shakes them dry, in that order', () => {
      const actions = played('wash_hands').map((event) => event.action)
      expect(actions[0]).toBe('rinse')
      expect(actions.at(-1)).toBe('dry')
      expect(actions.lastIndexOf('rinse')).toBeGreaterThan(actions.lastIndexOf('lather'))
      expect(surfacesOf('wash_hands', 'lather')).toEqual(['hands'])
    })
  })

  it('names every surface of a key from the washing vocabulary of game-contracts', () => {
    for (const def of HAND_USES) for (const key of def.keys) if (key.surface !== undefined) expect(WASH_SURFACES, `${def.id} ${key.t}`).toContain(key.surface)
  })
})

describe('eating with cutlery (the owner\'s two hands of 2026-12-01)', () => {
  it('the fork goes to the food the other hand holds before the chest and to the mouth, three times', async () => {
    const { HAND_USES } = await import('../src')
    const use = HAND_USES.find((one) => one.id === 'eat_with_cutlery')
    expect(use?.body).toBe('mouth')
    const bites = use?.keys.filter((key) => key.action === 'bite') ?? []
    expect(bites).toHaveLength(3)
    // before each bite (and the stay at the lips that leads into it) the fork is over the plate: left of the working hand's rest and low before the chest
    for (const bite of bites) {
      const earlier = use?.keys.slice(0, use.keys.indexOf(bite)) ?? []
      const before = earlier.filter((key) => key.position.some((value, axis) => value !== bite.position[axis])).at(-1)
      expect(before?.position[0]).toBeLessThan(0)
      expect(before?.position[1]).toBeLessThan(-0.2)
    }
  })
})
