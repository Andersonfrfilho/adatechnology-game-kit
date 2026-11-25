import type * as THREE_NS from 'three'

import { createKitWeather } from '@adatechnology/game-kit-defaults/world'
import type { KitWeather, KitWeatherOptions, KitWorld } from '@adatechnology/game-kit-defaults/world'

export type { KitWeather, KitWeatherOptions }

/**
 * The weather of a world. A world made by the kit already has one (sky, rain, wet ground, daylight on the sun, advanced by the host's frame): this sets it to the state, hour, seed and fog given and returns it,
 * so a scene never has two. A world made with `weather: false` gets one here, and the game then calls its `update` every frame and `dispose` at the end.
 */
export function attachWeather(THREE: typeof THREE_NS, world: KitWorld, options: KitWeatherOptions = {}): KitWeather {
  if (world.weather) {
    world.weather.restart(options)
    if (options.fog !== undefined) world.weather.renderer.setZoneFog(options.fog)
    return world.weather
  }
  return createKitWeather({ THREE, scene: world.view.scene, camera: world.view.camera, vfx: world.effects.world, lights: world.lights, sun: world.sun, ambient: world.ambient, terrain: world.ground.terrain, random: world.random }, options)
}
