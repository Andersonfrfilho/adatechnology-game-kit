// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

import { makeWorld } from './world-helpers'

describe('the weather of the world', () => {
  it('is in a minimal host with no extra code: the sky is drawn, the system runs in the frame and the sun follows the hour', async () => {
    const world = await makeWorld()
    expect(world.weather).not.toBeNull()
    expect(world.view.scene.getObjectByName('weather')).toBeDefined()
    expect(world.frame.systems().some((system) => system.id === 'kit.weather')).toBe(true)
    const noon = world.sun.intensity
    world.weather!.restart({ state: 'clear', hour: 0 })
    world.frame.scheduler.advance(world.frame.tick)
    expect(world.sun.intensity).toBeLessThan(noon)
  })

  it('advances once per frame and takes the state a game asks for', async () => {
    const world = await makeWorld({ weather: { state: 'heavy_rain', hour: 14, seed: 3 } })
    expect(world.weather!.weather.state()).toBe('heavy_rain')
    const before = world.weather!.weather.sample().hour
    world.frame.scheduler.advance(world.frame.tick)
    expect(world.weather!.weather.sample().hour).toBeGreaterThan(before)
    expect(world.weather!.weather.sample().hour - before).toBeLessThan(0.01)
  })

  it('leaves the sky and the light to the game on `weather: false`', async () => {
    const world = await makeWorld({ weather: false })
    expect(world.weather).toBeNull()
    expect(world.view.scene.getObjectByName('weather')).toBeUndefined()
    expect(world.frame.systems().some((system) => system.id === 'kit.weather')).toBe(false)
  })
})
