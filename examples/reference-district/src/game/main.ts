import type * as THREE_NS from 'three'

import { createFixedFootprintRainCover } from '@adatechnology/game-contracts'
import { CELL } from '@adatechnology/game-crowd'
import { createKitWorkers } from '@adatechnology/game-kit-defaults'
import { createKitWorld, createLoading } from '@adatechnology/game-kit-defaults/world'
import { sourceSpawn } from '@adatechnology/game-workers'

import { VEHICLE_HEIGHT, createDistrictGrid, createHorde } from './assemble/horde'
import { createHouses, planLots } from './assemble/houses'
import { createDistrictHud } from './assemble/hud'
import { createPlayerRig } from './assemble/player'
import { createProps } from './assemble/props'
import { streetSpecsOf } from './assemble/street-specs'
import { DOWNTOWN_UNDERGROUND, buildNetworks, drawDistrictNetworks, isUndergroundLot } from './assemble/networks'
import { drawStreets } from './assemble/streets'
import { attachPowerNetworks, attachStreet, attachWeather } from '@adatechnology/game-kit-scene'
import { groundLayoutOf, terrainBoundsOf } from './ground'
import { DISTRICT_LOADING_TEXT, startDistrictProgress } from './loading'
import type { DistrictStep } from './loading'
import { createMissingBoxes } from './missing'
import type { District, DistrictOptions } from './options'
import { createReferenceUrban, referencePlan } from './plan'
import { referenceSite } from './reference'
import { POLE_MIN_GAP } from './roads'
import { keepOutOf } from './service'

const DEFAULT_START = { x: 30, z: 0, yaw: -Math.PI / 2 } as const
const NIGHT_FROM_HOUR = 18
const NIGHT_UNTIL_HOUR = 6
const DEFAULT_LOCALE = 'pt-BR'

/** The kit's worker source the page's build embeds (`__KIT_WORKER_SOURCE__`): a one-file page starts its workers from it, with no request. */
const embeddedWorkerSource = (): string | undefined => {
  const source = (globalThis as { __KIT_WORKER_SOURCE__?: unknown }).__KIT_WORKER_SOURCE__
  return typeof source === 'string' ? source : undefined
}

/**
 * The reference district: the example a game copies. One call makes the world (`createKitWorld`: renderer, sun, terrain, destruction, physics, sound, workers, the loop) and
 * puts the district in it through the packages that own each piece, reading only the three data files: the streets and blocks of the plan (`game-urban`), a house on every lot of the site
 * (`game-floorplan`), the parked vehicles and props, the horde, the weather, the player and its camera, and a warning box where a piece is still missing.
 * The kit's loading card covers the container from the first line until the world is assembled and warmed up, one notch per step (`loading: false` shows none).
 */
export async function startDistrict(THREE: typeof THREE_NS, options: DistrictOptions): Promise<District> {
  const text = options.loading || DISTRICT_LOADING_TEXT
  const loading = options.loading === false ? undefined : createLoading({ container: options.container, working: text.working })
  const progress = startDistrictProgress(loading, text)
  let district: District
  try {
    district = await assembleDistrict(THREE, options, progress.step)
  } catch (error) {
    progress.fail(error)
    throw error
  }
  progress.end()
  return {
    ...district,
    dispose() {
      district.dispose()
      loading?.dispose()
    },
  }
}

async function assembleDistrict(THREE: typeof THREE_NS, options: DistrictOptions, step: (name: DistrictStep) => Promise<void>): Promise<District> {
  const site = referenceSite
  const plan = referencePlan
  const source = embeddedWorkerSource()
  await step('world')
  const workers = options.workers === 0 ? 0 : createKitWorkers({ spawn: source !== undefined && typeof Worker !== 'undefined' ? sourceSpawn(source, { type: 'classic', name: 'kit-worker' }) : null, workers: options.workers ?? 'auto' })
  const world = await createKitWorld(THREE, {
    container: options.container,
    bounds: terrainBoundsOf(plan),
    ground: groundLayoutOf(plan),
    workers,
    audio: options.sounds === false ? false : { samplesBaseUrl: options.sounds === undefined ? './sfx/' : options.sounds, userSamplesBaseUrl: null },
  })
  const scene = world.view.scene
  const isNight = options.hour >= NIGHT_FROM_HOUR || options.hour < NIGHT_UNTIL_HOUR

  await step('streets')
  const power = options.power === 'underground' ? DOWNTOWN_UNDERGROUND : undefined
  const lots = planLots(site, { underground: (lot) => isUndergroundLot({ plan, power, rect: lot.rect }) })
  const avoid = keepOutOf(lots, POLE_MIN_GAP)
  const networks = buildNetworks({ plan, site, lots, avoid, ...(power === undefined ? {} : { power }) })
  const urban = createReferenceUrban({ hostLights: true })
  const streets = drawStreets({ THREE, urban, plan, site, lights: world.lights, seed: site.seed })
  scene.add(streets.drawn.root)
  const removeStreetCovers = world.rainCover.add(createFixedFootprintRainCover(streets.covers))
  const lines = drawDistrictNetworks({ THREE, urban, generated: networks, lights: world.lights, isNight, ...(options.lights === undefined ? {} : { lamps: options.lights }) })
  scene.add(lines.drawn.root)
  await step('houses')
  const houses = createHouses({ THREE, world, scene, lots, isNight })
  const props = createProps({ THREE, world, scene, site: options.extraProps === undefined ? site : { ...site, props: [...site.props, ...options.extraProps] } })
  const missing = options.warnings === false ? undefined : createMissingBoxes(THREE, site.missing)
  if (missing) scene.add(missing.group)

  await step('horde')
  const grid = createDistrictGrid({ buildings: streets.buildings, vehicles: props.footprints })
  const player = createPlayerRig({ THREE, world, grid, start: options.start ?? DEFAULT_START, mode: options.camera, seed: site.seed })
  const zones = options.hordeZones ?? site.hordes.map((zone) => zone.id)
  const horde = createHorde({ THREE, world, site, zombies: options.zombies, reserve: options.hordeReserve ?? 0, ...(options.hordeRunSpeed === undefined ? {} : { runSpeed: options.hordeRunSpeed }), zones, grid, obstacles: houses.obstacles, keepOut: houses.list.map((placed) => placed.footprint), target: player.player, ...(options.civilians === undefined ? {} : { civilians: { scene: options.civilians, hour: options.hour } }) })
  player.bindCrowd(horde.crowd.asPlayerCrowd())
  const hud = createDistrictHud({
    container: options.container,
    rig: player,
    locale: options.locale ?? DEFAULT_LOCALE,
    ...(options.title === undefined ? {} : { title: options.title }),
    onRestart: options.onRestart ?? (() => location.reload()),
    ...(world.view.domElement ? { canvas: world.view.domElement } : {}),
  })
  // the weather of the world (game-kit-scene): the sky, the rain, the fog, the light following the hour, held at the scenario's state
  const weather = attachWeather(THREE, world, { state: options.weather, hour: options.hour, seed: site.seed, ...(options.fog === undefined ? {} : { fog: options.fog }) })

  // the power of the map (game-kit-scene): the poles promoted into the world when a blow reaches them, the signals, cameras and houses following the grid
  const mapPower = attachPowerNetworks(world, { THREE, generated: networks, drawn: lines.drawn, houses, lamps: lines.drawn, modularPoles: new Map(urban.modularPoles.list().map((spec) => [spec.id, spec])), scene, ...(options.standPoles === true ? { standPoles: true } : {}) })
  // the street of the preset: the networks' underground answering the blows (cut in the same grid), the rain running along each street, the parking (game-kit-defaults)
  const street = attachStreet(world, { THREE, generated: networks, streets: streetSpecsOf({ plan, generated: networks, lots }), houses, lamps: lines.drawn, power: mapPower.grid, weather: () => weather.weather.sample(), seed: site.seed, scene })
  for (const [x0, z0, x1, z1] of street.footprints) grid.fillRect(x0, z0, x1, z1, CELL.SOLID, VEHICLE_HEIGHT)
  const { sewers, leaks } = street as typeof street & { readonly sewers: NonNullable<typeof street.sewers>; readonly leaks: NonNullable<typeof street.leaks> }

  const nightFactor = isNight ? 1 : 0
  const stops = [
    world.frame.add(
      (context) => {
        player.step(context.dt)
        hud.step(context.dt)
      },
      { phase: 'fixedSimulate', order: 500, id: 'district.player' },
    ),
    world.frame.add((context) => horde.step(context.dt, { nightFactor, viewYaw: player.view.yaw }), { phase: 'fixedSimulate', order: 1500, id: 'district.horde' }),
    // one system per owner, in the order they always ran: a measure reads each one's time (`scheduler.systemProbe`)
    world.frame.add((context) => player.pose(context.dt, context.alpha), { phase: 'lateSimulate', order: 100, id: 'district.player-pose' }),
    world.frame.add(
      (context) => {
        houses.update(context.dt, context.simTime, world.view.camera.position)
        weather.update(context.dt)
      },
      { phase: 'lateSimulate', order: 101, id: 'district.houses-weather' },
    ),
    world.frame.add(
      (context) => {
        streets.drawn.animate(context.simTime)
        lines.update(context.simTime, world.view.camera.position)
      },
      { phase: 'lateSimulate', order: 102, id: 'district.streets' },
    ),
    world.frame.add((context) => horde.draw(context.dt, player.view.yaw), { phase: 'lateSimulate', order: 103, id: 'district.horde-draw' }),
    world.frame.add(() => hud.frame(), { phase: 'lateSimulate', order: 104, id: 'district.hud' }),
  ]
  await step('warmUp')
  world.warmUp()
  const stopLoop = world.start()
  return {
    THREE,
    world,
    site,
    networks: networks.networks,
    sewers,
    leaks,
    runoff: street.runoff,
    parking: street.parking,
    power: mapPower,
    weather,
    houses,
    props,
    horde,
    player,
    hud,
    dispose() {
      stopLoop()
      stops.forEach((stop) => stop())
      weather.dispose()
      street.dispose()
      mapPower.dispose()
      hud.dispose()
      horde.dispose()
      player.dispose()
      missing?.dispose()
      props.dispose()
      houses.dispose()
      removeStreetCovers()
      streets.drawn.dispose()
      lines.drawn.dispose()
      world.dispose()
    },
  }
}
