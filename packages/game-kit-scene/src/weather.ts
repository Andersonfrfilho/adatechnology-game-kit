import type * as THREE_NS from 'three'

import { TERRAIN_WET, isPuddleSpot } from '@adatechnology/game-terrain-three'
import { createWeather } from '@adatechnology/game-weather'
import type { Weather } from '@adatechnology/game-weather'
import { createWeatherRenderer } from '@adatechnology/game-weather-three'
import type { WeatherRenderer, ZoneFog } from '@adatechnology/game-weather-three'

import { MIN_SUN_SHARE } from './daylight'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'

/** Game seconds per real second when the weather and the hour are held: the clock only creeps. */
const HELD_TIME_SCALE = 1
/** The patterns of hard paving, where water stands in the low spots (the ground's material says it). */
const HARD_PATTERNS: ReadonlySet<string> = new Set(['asphalt', 'concrete', 'tile', 'stone', 'cobble', 'paver'])
const SUN_INTENSITY_DAY = 2.1

export type KitWeatherOptions = {
  /** The state of `game-weather` held (`clear`, `overcast`, `heavy_rain`...) and the hour of the day. */
  readonly state: string
  readonly hour: number
  readonly seed: number
  readonly fog?: ZoneFog
  /** Game seconds per real second (default: held, the clock only creeps). */
  readonly timeScale?: number
  /** `false`: the world's sun and ambient fill are left as they are (a game that dims them itself). */
  readonly dimLights?: boolean
}

export type KitWeather = {
  readonly weather: Weather
  readonly renderer: WeatherRenderer
  /** One frame: advances the weather, draws it (the sky, the rain, the fog) and dims the host's light to the hour. */
  update(dt: number): void
  dispose(): void
}

/**
 * The default weather of a world: `game-weather` decides what the sky does and `game-weather-three` draws the sky dome with the sun at the host sun's direction, the clouds, the moon, the rain and the fog. The host's
 * sun and ambient fill follow the daylight the weather reports, so a night is dark and an overcast day flat; the rain wets the ground (`TERRAIN_WET`) and rings in the puddles of the paving.
 * A camera under the terrain's water (a pool, a pond) sees the water, not the sky (`WeatherRendererOptions.waterAt`).
 */
export function attachWeather(THREE: typeof THREE_NS, world: KitWorld, { state, hour, seed, fog, timeScale = HELD_TIME_SCALE, dimLights = true }: KitWeatherOptions): KitWeather {
  const weather = createWeather({ seed, start: state, startHour: hour, timeScale, autoSchedule: false })
  const terrain = world.ground.terrain
  const renderer = createWeatherRenderer(THREE, {
    scene: world.view.scene,
    camera: world.view.camera,
    weather,
    cover: world.rainCover,
    vfx: world.effects.world,
    lights: world.lights,
    sun: world.sun,
    random: world.random,
    waterAt: (x, z) => terrain.waterAt(x, z),
    puddleAt: (x, z) => isPuddleSpot(x, z, TERRAIN_WET.value) && HARD_PATTERNS.has(terrain.material(terrain.columnAt(x, z).material).pattern ?? 'plain'),
    ...(fog === undefined ? {} : { zone: fog }),
  })
  const ambientDay = world.ambient.intensity
  return {
    weather,
    renderer,
    update(dt) {
      weather.advance(dt)
      renderer.update(dt)
      if (!dimLights) return
      const daylight = Math.max(MIN_SUN_SHARE, weather.sample().sun)
      world.sun.intensity = SUN_INTENSITY_DAY * daylight
      world.ambient.intensity = ambientDay * daylight
    },
    dispose() {
      renderer.dispose()
    },
  }
}
