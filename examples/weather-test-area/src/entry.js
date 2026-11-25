// Bundle entry (IIFE global `WeatherArea`): the weather bench module of @adatechnology/game-weather, ready for any room page:
// `WeatherArea.loadInto(room)` loads it with `room.loadModule` and opens its area. The module is written against the generic contracts only; it
// writes the weather into the room's environment bus (`host.environment`) and the scene fog, and pushes it through the weather bridges to the room's
// fluid film (rain, drying, wash), the effects world (wind) and the room's sound (rain and wind loops, thunder).
// The picture comes from @adatechnology/game-weather-three: the rain curtain, the near rain with splashes, mist and ash, fog, sky, lightning, headlights (a lamp rig in front of the camera, on a car of the fleet built by the vehicles SDK) and heat haze.
// Bench: weather, transition (at once or 10 s), hour of the day, automatic schedule (x600), seed. Layers: environment, fog, rain curtain, near rain, mist and ash, sky, lightning, headlights, heat haze.
// Metrics: weather, hour, blend, rain, visibility, sight and hearing scale, wind, temperature, heat index, wet ground, strikes.
import { CLIMATES, WEATHER_STATES, createWeather } from '@adatechnology/game-weather'
import { createWeatherTestModule } from '@adatechnology/game-weather/testing'
import { createWeatherVisual } from '@adatechnology/game-weather-three/testing'
import { defaultVehicleFleet } from '@adatechnology/game-kit-defaults'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { installFleet } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'

export { CLIMATES, WEATHER_STATES, createWeather, createWeatherTestModule, createWeatherVisual }

/**
 * The vehicles of the fleet for the lamp rig: one kit for the room's three.js, the fleet installed.
 * @param {unknown} THREE the room's three.js (the module hands it on untyped)
 * @param {string} [locale]
 */
export function createRigVehicles(THREE, locale = 'pt-BR') {
  const three = /** @type {typeof import('three')} */ (THREE)
  const kit = createVehicleKit({ THREE: three, locale })
  installFleet(kit)
  return createVehiclesThree(three, { kit, fleet: defaultVehicleFleet() })
}

/** Creates the module for the room's locale (`?lang=en` or pt-BR), loads it and opens the weather area. Returns the room's module report. */
/**
 * @param {import('@adatechnology/game-test-room').TestRoom} room
 * @param {Partial<Parameters<typeof createWeatherTestModule>[0]>} [options]
 */
export function loadInto(room, options = {}) {
  const locale = options.locale ?? (new URLSearchParams(globalThis.location?.search ?? '').get('lang') === 'en' ? 'en' : 'pt-BR')
  const report = room.loadModule(createWeatherTestModule({ adopt: room.weather, targets: { film: room.film, vfx: room.vfx }, visual: createWeatherVisual({ ...(room.weather ? { adopt: room.weather } : {}), vfx: room.vfx, vehicles: (THREE) => createRigVehicles(THREE, locale) }), ...options, locale }))
  room.openArea('weather_area')
  return report
}
