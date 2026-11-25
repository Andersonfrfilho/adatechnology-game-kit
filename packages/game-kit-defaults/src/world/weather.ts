import type * as THREE_NS from 'three'

import type { LightBudget } from '@adatechnology/game-render-three'
import type { Terrain } from '@adatechnology/game-terrain'
import { TERRAIN_WET, isPuddleSpot } from '@adatechnology/game-terrain-three'
import { createWeather } from '@adatechnology/game-weather'
import type { Weather } from '@adatechnology/game-weather'
import { createWeatherRenderer } from '@adatechnology/game-weather-three'
import type { WeatherRenderer, ZoneFog } from '@adatechnology/game-weather-three'
import type { VfxWorld } from '@adatechnology/game-vfx'

import type { ThreeNamespace } from './view'

/** The light of an overcast sky and of the night, as a share of the clear day's (the host's lights are the clear day's). */
export const MIN_SUN_SHARE = 0.08
/** Game seconds per real second when the weather and the hour are held: the clock only creeps. */
const HELD_TIME_SCALE = 1
/** The patterns of hard paving, where water stands in the low spots (the ground's material says it). */
const HARD_PATTERNS: ReadonlySet<string> = new Set(['asphalt', 'concrete', 'tile', 'stone', 'cobble', 'paver'])
const DEFAULT_STATE = 'clear'
const DEFAULT_HOUR = 12
const DEFAULT_SEED = 1

export type KitWeatherOptions = {
  /** The state of `game-weather` held (`clear`, `overcast`, `heavy_rain`...). Default `clear`. */
  readonly state?: string
  /** The hour of the day the world starts at. Default 12. */
  readonly hour?: number
  readonly seed?: number
  readonly fog?: ZoneFog
  /** Game seconds per real second (default: held, the clock only creeps). */
  readonly timeScale?: number
  /** `false`: the world's sun and ambient fill are left as they are (a game that dims them itself). */
  readonly dimLights?: boolean
}

export type KitWeather = {
  /** The live weather (replaced by `restart`, so read it again instead of keeping it). */
  readonly weather: Weather
  readonly renderer: WeatherRenderer
  /** One frame: advances the weather, draws it (the sky, the rain, the fog) and dims the host's light to the hour. The host's frame calls it; a world made with `weather: false` leaves the call to the game. */
  update(dt: number): void
  /** The same world again from a state, an hour and a seed (what the weather bench does when it changes the hour or the seed); the picture follows. */
  restart(options: Pick<KitWeatherOptions, 'state' | 'hour' | 'seed' | 'timeScale'>): Weather
  dispose(): void
}

export type KitWeatherParams = {
  readonly THREE: ThreeNamespace
  readonly scene: THREE_NS.Scene
  readonly camera: THREE_NS.Camera
  readonly vfx: VfxWorld
  readonly lights: LightBudget
  readonly sun: THREE_NS.DirectionalLight
  readonly ambient: THREE_NS.HemisphereLight
  readonly terrain: Terrain
  readonly random: () => number
}

/**
 * The weather of a world: `game-weather` decides what the sky does and `game-weather-three` draws the sky dome with the sun at the host sun's direction, the clouds, the moon, the rain and the fog. The host's
 * sun and ambient fill follow the daylight the weather reports, so a night is dark and an overcast day flat; the rain wets the ground (`TERRAIN_WET`) and rings in the puddles of the paving.
 */
export function createKitWeather(params: KitWeatherParams, options: KitWeatherOptions = {}): KitWeather {
  const { THREE, terrain, sun, ambient } = params
  const { state = DEFAULT_STATE, hour = DEFAULT_HOUR, seed = DEFAULT_SEED, fog, timeScale = HELD_TIME_SCALE, dimLights = true } = options
  const build = (from: Pick<KitWeatherOptions, 'state' | 'hour' | 'seed' | 'timeScale'>): Weather =>
    createWeather({ seed: from.seed ?? seed, start: from.state ?? state, startHour: from.hour ?? hour, timeScale: from.timeScale ?? timeScale, autoSchedule: false })
  let weather = build({})
  const renderer = createWeatherRenderer(THREE, {
    scene: params.scene,
    camera: params.camera,
    weather: { sample: () => weather.sample() },
    vfx: params.vfx,
    lights: params.lights,
    sun,
    random: params.random,
    puddleAt: (x, z) => isPuddleSpot(x, z, TERRAIN_WET.value) && HARD_PATTERNS.has(terrain.material(terrain.columnAt(x, z).material).pattern ?? 'plain'),
    ...(fog === undefined ? {} : { zone: fog }),
  })
  const [sunDay, ambientDay] = [sun.intensity, ambient.intensity]
  return {
    get weather() {
      return weather
    },
    renderer,
    update(dt) {
      weather.advance(dt)
      renderer.update(dt)
      if (!dimLights) return
      const daylight = Math.max(MIN_SUN_SHARE, weather.sample().sun)
      sun.intensity = sunDay * daylight
      ambient.intensity = ambientDay * daylight
    },
    restart(next) {
      weather = build(next)
      return weather
    },
    dispose() {
      renderer.dispose()
    },
  }
}
