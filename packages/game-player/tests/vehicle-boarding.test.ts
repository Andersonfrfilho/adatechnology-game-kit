import { describe, expect, it } from 'vitest'
import { createVehicleBoarding } from '../src'
import type { VehicleBoardingEvent, VehicleBoardingPorts, VehicleHandleReach } from '../src'

/** A car door and a seat as a host would hold them: the door swings in `SWING` seconds, the body sits and gets up in `SIT` seconds, the hand grips when told to. */
const SWING = 1.2
const SIT = 0.8
const STEP = 1 / 60

function car(o: { door?: boolean; locked?: boolean; exitBlocked?: boolean; seatRefuses?: boolean } = {}) {
  const state = { openness: 0, target: 0, seated: 0, seatTarget: 0, locked: !!o.locked, reach: null as VehicleHandleReach | null, calls: [] as string[] }
  const ports: VehicleBoardingPorts = {
    hasDoor: o.door !== false,
    doorLocked: () => state.locked,
    doorOpenness: () => state.openness,
    swingDoor: (open) => {
      state.calls.push(open ? 'open' : 'shut')
      state.target = open ? 1 : 0
    },
    reachHandle: (reach) => {
      state.calls.push(reach.pull ? 'reach_pull' : 'reach_push')
      state.reach = reach
    },
    sit: () => {
      if (o.seatRefuses) return false
      state.calls.push('sit')
      state.seatTarget = 1
      return true
    },
    stand: () => {
      if (o.exitBlocked) return false
      state.calls.push('stand')
      state.seatTarget = 0
      return true
    },
    seated: () => state.seated,
  }
  const boarding = createVehicleBoarding(ports)
  const events: VehicleBoardingEvent[] = []
  const phases: string[] = [boarding.phase]
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      state.openness = Math.max(0, Math.min(1, state.openness + Math.sign(state.target - state.openness) * (STEP / SWING)))
      if (Math.abs(state.target - state.openness) < STEP / SWING) state.openness = state.target
      state.seated = Math.max(0, Math.min(1, state.seated + Math.sign(state.seatTarget - state.seated) * (STEP / SIT)))
      if (Math.abs(state.seatTarget - state.seated) < STEP / SIT) state.seated = state.seatTarget
      events.push(...boarding.update(STEP))
      if (phases[phases.length - 1] !== boarding.phase) phases.push(boarding.phase)
    }
  }
  const grip = (): void => {
    const reach = state.reach
    state.reach = null
    reach?.onGrip()
    if (phases[phases.length - 1] !== boarding.phase) phases.push(boarding.phase)
  }
  return { state, boarding, events, phases, run, grip }
}

describe('getting into a vehicle and out of it', () => {
  it('in by the door: the hand on the handle, the door open, the body seated, the door pulled shut, and only then the driver drives', () => {
    const c = car()
    expect(c.boarding.enter()).toBe(true)
    expect(c.state.calls).toEqual(['reach_pull'])
    // nothing moves before the hand is on the handle
    c.run(1)
    expect(c.state.openness).toBe(0)
    expect(c.boarding.driving).toBe(false)
    c.grip()
    c.run(SWING + SIT + SWING + 0.5)
    expect(c.phases).toEqual(['out', 'reach', 'open', 'sit', 'shut', 'in'])
    expect(c.state.calls).toEqual(['reach_pull', 'open', 'sit', 'shut'])
    expect(c.boarding.driving).toBe(true)
    expect(c.state.openness).toBe(0)
    expect(c.events).toEqual([{ type: 'in' }])
  })

  it('the body does not sit before the door is open, nor drive before it is shut', () => {
    const c = car()
    c.boarding.enter()
    c.grip()
    c.run(SWING * 0.5)
    expect(c.boarding.phase).toBe('open')
    expect(c.state.calls).not.toContain('sit')
    c.run(SWING * 0.6 + SIT + SWING * 0.5)
    expect(c.boarding.phase).toBe('shut')
    expect(c.boarding.handOnDoor).toBe(true)
    expect(c.boarding.driving).toBe(false)
  })

  it('a locked door is only shaken: it stays shut, nobody sits, and the refusal is told once the hand gives up', () => {
    const c = car({ locked: true })
    c.boarding.enter()
    expect(c.state.reach?.locked).toBe(true)
    c.grip()
    expect(c.boarding.phase).toBe('refused')
    c.run(2)
    expect(c.boarding.phase).toBe('out')
    expect(c.state.calls).toEqual(['reach_pull'])
    expect(c.state.openness).toBe(0)
    expect(c.events).toEqual([{ type: 'refused', reason: 'locked' }])
  })

  it('out by the door: opened from the seat, the body up, the door shut from outside', () => {
    const c = car()
    c.boarding.enter()
    c.grip()
    c.run(SWING + SIT + SWING + 0.5)
    c.state.calls.length = 0
    c.events.length = 0
    expect(c.boarding.leave()).toBe(true)
    expect(c.boarding.handOnDoor).toBe(true)
    c.run(SWING + SIT + 0.5)
    expect(c.boarding.phase).toBe('close')
    expect(c.state.calls).toEqual(['open', 'stand', 'reach_push'])
    c.grip()
    c.run(SWING + 0.5)
    expect(c.boarding.phase).toBe('out')
    expect(c.state.openness).toBe(0)
    expect(c.events).toEqual([{ type: 'out' }])
  })

  it('with nowhere to stand at the sill the door comes back shut and the driver stays in', () => {
    const c = car({ exitBlocked: true })
    c.boarding.enter()
    c.grip()
    c.run(SWING + SIT + SWING + 0.5)
    c.events.length = 0
    c.boarding.leave()
    c.run(SWING * 2 + 0.5)
    expect(c.boarding.driving).toBe(true)
    expect(c.state.openness).toBe(0)
    expect(c.events).toEqual([{ type: 'refused', reason: 'blocked' }, { type: 'in' }])
  })

  it('a hand that cannot get to the handle grips nothing', () => {
    const c = car()
    c.boarding.enter()
    c.state.reach?.onMiss()
    c.run(0.5)
    expect(c.boarding.phase).toBe('out')
    expect(c.state.calls).toEqual(['reach_pull'])
    expect(c.events).toEqual([{ type: 'refused', reason: 'blocked' }])
  })

  it('a vehicle without a door is sat on and got off', () => {
    const c = car({ door: false })
    expect(c.boarding.enter()).toBe(true)
    c.run(SIT + 0.2)
    expect(c.boarding.driving).toBe(true)
    c.boarding.leave()
    c.run(SIT + 0.2)
    expect(c.phases).toEqual(['out', 'sit', 'in', 'stand', 'out'])
    expect(c.state.calls).toEqual(['sit', 'stand'])
  })

  it('put at the seat, the body sits behind the shut door and drives; a seat that refuses leaves it out', () => {
    const c = car()
    expect(c.boarding.takeSeat()).toBe(true)
    c.run(SIT + 0.2)
    expect(c.boarding.driving).toBe(true)
    expect(c.state.calls).toEqual(['sit'])
    expect(car({ seatRefuses: true }).boarding.takeSeat()).toBe(false)
  })

  it('refuses what does not follow: getting out while getting in, getting in while in', () => {
    const c = car()
    expect(c.boarding.leave()).toBe(false)
    c.boarding.enter()
    expect(c.boarding.enter()).toBe(false)
    expect(c.boarding.leave()).toBe(false)
  })
})
