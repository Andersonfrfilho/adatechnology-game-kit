import { describe, expect, it } from 'vitest'

import { createArsenal, DOUBLE_ACTION_SECONDS, HANDGUNS } from '../src'
import type { WeaponState } from '../src'

/** A revolver's double-action pull: the shot leaves `DOUBLE_ACTION_SECONDS` after the trigger is pulled, on the weapon's own clock; a hammer thumbed back fires at once. */
const calm = createArsenal({ seed: 1, rules: { faults: false, startSafe: false } })
const ORIGIN: [number, number, number] = [0, 0, 0]
const AIM: [number, number, number] = [0, 0, -1]
const LATE: [number, number, number] = [1, 0, 0]
const revolvers = Object.keys(HANDGUNS).filter((id) => HANDGUNS[id]!.cylinder !== null)
const STEP = 1 / 120

const pull = (gun: WeaponState, held = false) => gun.trigger(ORIGIN, AIM, 0, held)
/** The steps a host runs until the pull gives its result or `seconds` pass: the result and when. */
const follow = (gun: WeaponState, seconds = 1, aim = AIM) => {
  for (let at = STEP; at <= seconds; at += STEP) {
    gun.followPull(ORIGIN, aim)
    gun.update(STEP)
    const done = gun.followPull(ORIGIN, aim)
    if (done) return { done, at }
  }
  return null
}

describe.each(revolvers)('%s in double action', (id) => {
  it('turns first and fires after the pull: shot, noise, recoil and ammunition at that instant', () => {
    const gun = calm.create(id)
    const clicked = pull(gun)
    expect(clicked).toMatchObject({ status: 'pulling', rounds: 0, noise: 0, recoil: [0, 0] })
    gun.release()
    gun.update(DOUBLE_ACTION_SECONDS - 0.01)
    expect(gun.followPull(ORIGIN, AIM)).toBeNull()
    expect(gun.ammo).toBe(gun.capacity)
    expect(gun.drain().filter((event) => event.type === 'shot')).toEqual([])
    expect(gun.pulling).toBeGreaterThan(0.9)
    gun.update(0.011)
    const done = gun.followPull(ORIGIN, AIM)!
    expect(done.status).toBe('ok')
    expect(done.shots.length).toBeGreaterThan(0)
    expect(done.noise).toBeGreaterThan(0)
    expect(gun.ammo).toBe(gun.capacity - 1)
    expect(gun.pulling).toBeNull()
    expect(gun.drain().find((event) => event.type === 'shot')!.at).toBeCloseTo(DOUBLE_ACTION_SECONDS, 9)
  })

  it('a hammer thumbed back fires at once', () => {
    const gun = calm.create(id)
    expect(gun.setHammer(true)).toBe(true)
    expect(pull(gun).status).toBe('ok')
    expect(gun.pulling).toBeNull()
  })

  it('leaves along the aim of the moment it fires, not of the click', () => {
    const gun = calm.create(id)
    pull(gun)
    expect(follow(gun, 1, LATE)!.done.shots[0]!.direction[0]).toBeGreaterThan(0.9)
  })

  it('takes one pull however often it is clicked, and letting go does not stop it', () => {
    const gun = calm.create(id)
    pull(gun)
    for (let i = 0; i < 5; i++) {
      gun.release()
      gun.update(0.02)
      expect(pull(gun).status).toBe('pulling')
    }
    expect(follow(gun)).not.toBeNull()
    expect(follow(gun)).toBeNull()
    expect(gun.ammo).toBe(gun.capacity - 1)
  })

  it('held down after the shot does not pull again', () => {
    const gun = calm.create(id)
    pull(gun)
    follow(gun)
    gun.update(1)
    expect(pull(gun, true).status).toBe('cooldown')
  })

  it('keeps the cadence: no sooner than its own between shots', () => {
    const gun = calm.create(id)
    const times: number[] = []
    for (let step = 0; step < 240; step++) {
      gun.release()
      pull(gun)
      gun.update(STEP)
      gun.followPull(ORIGIN, AIM)
      for (const event of gun.drain()) if (event.type === 'shot') times.push(event.at)
    }
    const rpm = (gun.def.action as { rpm: number }).rpm
    const least = Math.max(60 / rpm, DOUBLE_ACTION_SECONDS)
    expect(times.length).toBeGreaterThan(2)
    for (let i = 1; i < times.length; i++) {
      expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(least - 1e-9)
      expect(times[i]! - times[i - 1]!).toBeLessThan(least + 3 * STEP)
    }
  })

  it('a dry chamber takes the same pull before it clicks', () => {
    const gun = calm.create(id, { reserve: 0 })
    for (let i = 0; i < gun.capacity; i++) {
      gun.release()
      pull(gun)
      follow(gun)
      gun.update(1)
    }
    gun.drain()
    gun.release()
    expect(pull(gun).status).toBe('pulling')
    expect(gun.drain()).toEqual([])
    const { done, at } = follow(gun)!
    expect(done.status).toBe('empty')
    expect(at).toBeGreaterThanOrEqual(DOUBLE_ACTION_SECONDS - STEP)
    expect(gun.drain().map((event) => event.type)).toEqual(['empty'])
  })

  it.each([
    ['taken in hand again', (gun: WeaponState) => gun.draw()],
    ['dropped, stowed or disarmed', (gun: WeaponState) => gun.dropPull()],
    ['reloaded', (gun: WeaponState) => expect(gun.reload()).toBe(true)],
    ['refilled', (gun: WeaponState) => gun.refill()],
  ])('%s halfway, the pull is lost and nothing fires', (_, stop) => {
    const gun = calm.create(id)
    gun.setHammer(true)
    pull(gun)
    gun.release()
    gun.update(1)
    pull(gun)
    gun.update(DOUBLE_ACTION_SECONDS / 2)
    stop(gun)
    expect(gun.pulling).toBeNull()
    gun.drain()
    expect(follow(gun)).toBeNull()
    expect(gun.drain().filter((event) => event.type === 'shot' || event.type === 'empty')).toEqual([])
  })

  it('does not take the thumb while the trigger has the hammer', () => {
    const gun = calm.create(id)
    pull(gun)
    expect(gun.setHammer(true)).toBe(false)
  })

  it('is the same fight step by step whatever the step', () => {
    const run = (step: number): string => {
      const gun = calm.create(id, { seed: 9 })
      pull(gun)
      for (let t = 0; t < 0.5; t += step) gun.update(step)
      return JSON.stringify([gun.followPull(), gun.drain()])
    }
    expect(run(0.01)).toBe(run(0.25))
  })
})

describe('the pistols', () => {
  it.each(Object.keys(HANDGUNS).filter((id) => HANDGUNS[id]!.cylinder === null))('%s fires at the pull', (id) => {
    const gun = calm.create(id)
    expect(pull(gun).status).toBe('ok')
    expect(gun.pulling).toBeNull()
  })
})
