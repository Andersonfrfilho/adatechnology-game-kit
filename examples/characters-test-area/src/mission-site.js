// Where the mission happens: the kit's police station and emergency room on the two sides of a street, at night in a storm. The buildings are the houses area of
// game-floorplan-three (walls that take a round by their material, doors the player opens and the dead break), the cars are the fleet's.
import { engine } from '@adatechnology/game-floorplan'
import { register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import { createHouseNavObstacles, wallPiece } from '@adatechnology/game-floorplan-three'
import { createFloorplanTestModule } from '@adatechnology/game-floorplan-three/testing'
import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { bindNavObstacles } from '@adatechnology/game-crowd'
import { defaultParkedVehicles, standVehicle } from '@adatechnology/game-kit-scene'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'
import { createWeatherTestModule } from '@adatechnology/game-weather/testing'
import { createWeatherVisual } from '@adatechnology/game-weather-three/testing'

export const STATION = 'station'
export const HOSPITAL = 'hospital'
/** Half the length of the street that is played. */
export const STREET_HALF = 26
const STREET_HALF_WIDTH = 4.5
const PAVEMENT = 1.8
const PLOTS = [
  { name: STATION, template: 'police_station', seed: 4, state: 'abandoned', x: 8, z: -15, turn: Math.PI },
  { name: HOSPITAL, template: 'emergency_room', seed: 4, state: 'abandoned', x: -9, z: 7.5, turn: 0 },
]
// what closes the street at its ends, and the wrecks to go round on it
const CARS = [
  { key: 'city_bus', x: -STREET_HALF + 1, z: 0.5, turn: 0.25 },
  { key: 'box_truck', x: STREET_HALF - 1, z: -3.6, turn: 0.1 },
  { key: 'compact_hatch', x: STREET_HALF - 1, z: 4.6, turn: 1.7 },
  { key: 'police_sedan', x: -9, z: -1.6, turn: 1.25 },
  { key: 'midsize_pickup', x: 11.5, z: 2, turn: 1.9 },
  { key: 'ambulance', x: 1.5, z: 3.4, turn: 1.45 },
]
// comes in from the dark beyond the east end and stops short of the wrecks
const TRUCK = { from: 62, to: 21, z: 0.4, half: 3.6, seconds: 7 }
const HEADLIGHTS = { color: 0xfff4dc, intensity: 140, distance: 34, angle: 0.6, penumbra: 0.7, decay: 1.5 }
const SOLID = 1
/** @typedef {{ type: string, off?: boolean, f: number, h?: number, obb: { cx: number, cz: number, hw: number, hd: number, c: number, s: number } }} HouseCollider */
// the closed lots beside the two buildings, by the middle of their wall
const WALL = { id: 'closed_lot_wall', length: 18, height: 2.7 }
const WALLS = [[-17.1, -6.4], [17.1, -6.4], [-18.1, 6.4], [18.1, 6.4]]
/** Where the player and the dead may stand: the street, and the lots of the buildings. */
const YARDS = [[-STREET_HALF, -6.2, STREET_HALF, 6.2], [-8.8, -30.4, 8.8, -6], [-9.8, 6, 9.8, 23.4]]
const isInYards = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ radius) => YARDS.some(([x0, z0, x1, z1]) => x > x0 + radius && x < x1 - radius && z > z0 + (z0 === 6 ? -radius : radius) && z < z1 - (z1 === -6 ? -radius : radius))
const FURNITURE_LOW = 0.5

let isRegistered = false
function registerPacks() {
  if (isRegistered) return
  registerResidential(engine, { region: 'br' })
  registerCommercial(engine, { region: 'br' })
  registerStructure(engine)
  registerPostApocalyptic(engine)
  isRegistered = true
}

/** The street between the lots: only its ground (the houses area lays the lots' own). */
/** @type {import('@adatechnology/game-floorplan-three/testing').AreaSite} */
const street = {
  before: [],
  after: [],
  build() {},
  setLevel() {},
  clear() {},
  ground: () => ({
    excavations: [],
    zones: [
      { rect: [-40, -STREET_HALF_WIDTH - PAVEMENT, 40, -STREET_HALF_WIDTH], surface: 'paver_floor' },
      { rect: [-40, STREET_HALF_WIDTH, 40, STREET_HALF_WIDTH + PAVEMENT], surface: 'paver_floor' },
      { rect: [-40, -STREET_HALF_WIDTH, 40, STREET_HALF_WIDTH], surface: 'road' },
    ],
  }),
}

/** Loads the storm and the buildings into the room; `createSite` finishes the place once the room has them. */
/**
 * @param {import('@adatechnology/game-test-room').TestRoom} room
 * @param {{ models: ReturnType<typeof import('@adatechnology/game-items-three').createContainedItemModel> }} options
 */
export function loadSite(room, { models }) {
  registerPacks()
  const weather = createWeatherTestModule({ locale: 'pt-BR', startHour: 1, start: 'heavy_rain', fog: true, targets: { film: room.film, vfx: room.vfx }, visual: createWeatherVisual({ vfx: room.vfx, layers: { headlights: false, haze: false }, rig: false }) })
  room.loadModule(weather)
  const wallOf = (/** @type {typeof import('three')} */ THREE) => wallPiece(THREE, { w: WALL.length, h: WALL.height, finish: 'exposed_block' })
  room.loadModule({
    id: 'street_walls',
    name: 'Muros',
    group: 'street_walls',
    items: () => [{
      id: WALL.id,
      name: 'Muro',
      group: 'street_walls',
      movable: false,
      build: (/** @type {unknown} */ THREE) => {
        const wall = wallOf(/** @type {typeof import('three')} */ (THREE))
        const root = wall.build(/** @type {typeof import('three')} */ (THREE))
        root.userData.wallSpec = wall.spec
        return root
      },
      spec: (/** @type {unknown} */ root) => /** @type {import('three').Object3D} */ (root).userData.wallSpec,
    }],
  })
  /** @type {{ obstacles?: ReturnType<typeof createHouseNavObstacles> }} */
  const route = {}
  const area = createFloorplanTestModule({
    engine,
    locale: 'pt-BR',
    world: room.world,
    renderer: room.renderer,
    arenaSize: 40,
    plots: PLOTS,
    site: street,
    furniture: [],
    specimens: [],
    layers: { night: true, room_lights: true, lot: true },
    house: {
      onCollider: (/** @type {Parameters<ReturnType<typeof createHouseNavObstacles>['colliderChanged']>[0]} */ collider) => route.obstacles?.colliderChanged(collider),
      interactives: { GameInteractables, GameInteractablesHousehold, GameInteractablesThree, itemModel: models },
      vegetation: { GameVegetation: { ...GameVegetation, ...GameVegetationThree }, GameVegetationSpecies },
    },
  })
  room.loadModule(area)
  return { area, route, weather }
}

/**
 * @param {{ THREE: typeof import('three'), room: import('@adatechnology/game-test-room').TestRoom, host: import('@adatechnology/game-contracts').ModuleHost,
 *   group: import('three').Group, loaded: ReturnType<typeof loadSite> }} options
 */
export function createSite({ THREE, room, host, group, loaded }) {
  const { area, route } = loaded
  area.build()
  const houses = Object.fromEntries(PLOTS.map((plot, i) => [plot.name, area.houses[i]]))
  const lent = defaultParkedVehicles(THREE)
  const cars = CARS.flatMap((car, i) => {
    try {
      const { group: drawn, color } = /** @type {{ group: import('three').Group, color?: string | null }} */ (lent.build(car.key, { quality: 'lite', seed: 20 + i }))
      drawn.position.set(car.x, 0, car.z)
      drawn.rotation.y = car.turn
      group.add(drawn)
      return [standVehicle({ destruction: { world: room.world } }, { THREE, scene: group, kit: lent.kit, key: car.key, id: `wreck_${i}`, drawn, color })]
    } catch (error) {
      console.error(`mission car ${car.key}: ${/** @type {Error} */ (error).message}`)
      return []
    }
  })
  for (const [x, z] of WALLS) room.spawn(WALL.id, [x, 0, z], 0)
  const isInCar = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ radius) => cars.some(({ footprint: [x0, z0, x1, z1] }) => x > x0 - radius && x < x1 + radius && z > z0 - radius && z < z1 + radius)
  // the truck that comes for the player: built with the rest, kept out of the street until it is called
  const truck = lent.build('troop_truck', { quality: 'lite', seed: 5 }).group
  truck.rotation.y = -Math.PI / 2
  truck.position.set(TRUCK.from, 0, TRUCK.z)
  group.add(truck)
  /** @type {number | null} */
  let truckTime = null
  /** @type {ReturnType<NonNullable<typeof room.lights>['acquire']> | null} */
  let beam = null
  const isInTruck = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ radius) => truckTime !== null && Math.abs(z - TRUCK.z) < 1.4 + radius && Math.abs(x - truck.position.x) < TRUCK.half + radius
  const stopBlocker = host.addBlocker?.((/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ radius) => !isInYards(x, z, radius) || isInCar(x, z, radius) || isInTruck(x, z, radius))
  const at = new THREE.Vector3()
  /** A point of a building's plan in the world. */
  const pointOf = (/** @type {string} */ house, /** @type {number} */ u, /** @type {number} */ v, y = 0) => houses[house].house.group.localToWorld(at.set(u, y, v)).toArray()

  return {
    houses,
    pointOf,
    isFree: (/** @type {number} */ x, /** @type {number} */ z) => isInYards(x, z, 0.4) && !isInCar(x, z, 0.4),
    /** The power of a building: its lamps, and what is plugged in. */
    setPower(/** @type {string} */ name, /** @type {boolean} */ on) {
      houses[name].house.interactives?.world.power.setGrid(on)
    },
    /** The convoy's truck drives in and waits with its headlights on. */
    callTruck() { truckTime ??= 0 },
    sendTruckBack() {
      truckTime = null
      truck.position.x = TRUCK.from
      beam?.release()
      beam = null
    },
    update(/** @type {number} */ delta) {
      if (truckTime === null) return
      truckTime = Math.min(TRUCK.seconds, truckTime + delta)
      const left = 1 - truckTime / TRUCK.seconds
      truck.position.x = TRUCK.to + (TRUCK.from - TRUCK.to) * left * left
      const nose = truck.position.x - TRUCK.half
      /** @type {{ position: [number, number, number], target: [number, number, number] }} */
      const place = { position: [nose, 1.1, TRUCK.z], target: [nose - 10, 0.4, TRUCK.z] }
      if (beam?.alive) beam.update(place)
      else beam = room.lights?.acquire({ owner: 'convoy_headlights', kind: 'spot', priority: 650, ...HEADLIGHTS, ...place }) ?? null
    },
    /** What stands on the floor for a horde's grid, before its crowd is made. */
    fill(/** @type {import('@adatechnology/game-crowd').NavGrid} */ grid) {
      const { half, cell } = grid
      for (let x = -half; x < half; x += cell) for (let z = -half; z < half; z += cell) if (!isInYards(x + cell / 2, z + cell / 2, 0)) grid.fillRect(x, z, x + cell, z + cell, SOLID, WALL.height)
      for (const { footprint, height } of cars) grid.fillRect(...footprint, SOLID, height)
      for (const { house } of Object.values(houses)) {
        for (const collider of /** @type {HouseCollider[]} */ (house.colliders)) {
          if (collider.type !== 'furniture' || collider.off || collider.f > 0 || (collider.h ?? 1) < FURNITURE_LOW) continue
          const { cx, cz, hw, hd, c, s } = collider.obb
          const [halfX, halfZ] = [Math.abs(hw * c) + Math.abs(hd * s), Math.abs(hw * s) + Math.abs(hd * c)]
          const a = house.group.localToWorld(new THREE.Vector3(cx - halfX, 0, cz - halfZ))
          const b = house.group.localToWorld(new THREE.Vector3(cx + halfX, 0, cz + halfZ))
          grid.fillRect(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), SOLID, collider.h ?? 1)
        }
      }
    },
    /** Puts the walls and the doors in a crowd's grid; the crowd follows them until `dispose`. */
    bind(/** @type {import('@adatechnology/game-crowd').Crowd} */ crowd) {
      route.obstacles?.dispose()
      const obstacles = createHouseNavObstacles(Object.values(houses).map(({ house }) => house))
      route.obstacles = obstacles
      const binding = bindNavObstacles(crowd, obstacles)
      return { sync: () => binding.sync(), dispose: () => { binding.dispose(); obstacles.dispose() } }
    },
    dispose() {
      stopBlocker?.()
      beam?.release()
      for (const car of cars) car.dispose()
      area.clear()
    },
  }
}
