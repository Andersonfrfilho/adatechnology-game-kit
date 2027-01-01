// The building of the impact room's scene of that name: the kit's residential tower with few storeys, people at its windows and on its last floor, some panes gone and the others there to be
// broken. Laid as any house of the kit is (the houses area of game-floorplan-three): its walls and glass take rounds and blasts.
import { bindNavObstacles } from '@adatechnology/game-crowd'
import { engine } from '@adatechnology/game-floorplan'
import { RESIDENTIAL_TOWER_DEFAULTS, register as registerResidential, residentialTowerTemplate } from '@adatechnology/game-floorplan-residential'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import { createHouseNavObstacles } from '@adatechnology/game-floorplan-three'
import { createFloorplanTestModule } from '@adatechnology/game-floorplan-three/testing'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'

const TEMPLATE = 'low_apartment_block'
/** The tower's own numbers, but for how many storeys and how wide: what fits the room. The one on top is its plant floor, with no windows. */
const BLOCK = { ...RESIDENTIAL_TOWER_DEFAULTS, storeys: 5, range: /** @type {[number, number]} */ ([2, 8]), bays: /** @type {[number, number]} */ ([3, 3]), bay: /** @type {[number, number]} */ ([5, 5]) }
const WIDE = 15.8
/** Where its front is (m), towards the player. */
export const FRONT = -2
const LAST_FLOOR = 3
/** Windows, by storey and from the left of its plan: the ones with nothing left in them. */
const BROKEN = [[0, 1], [1, 0], [1, 2], [2, 1], [3, 3]]
/** Who is there: the storey, the window they are at, and how far from it into the room (m). The last floor has most of them. */
const POSTS = [[1, 1, 0.55], [2, 0, 0.6], [2, 3, 0.55], [3, 0, 0.6], [3, 1, 0.55], [3, 1, 1.1], [3, 2, 0.6], [3, 3, 0.7]]
/** A round of a rifle at each pane, from this far outside (m), as many as it takes up to these. */
const ROUND = { energy: 3300, caliber: 7.62, from: 1.5, most: 12 }
/** The windows they make their towers to: the storey and which of it, and how far along the front it may spread to each side (m). Who is at one of them stands by the first. */
const SIEGED = [{ floor: 2, at: 1, half: 4 }, { floor: 1, at: 0, half: 2.5 }]
/** They go along their window and back (m), this fast (m/s), and stand there for so many seconds in between. */
const PACES = { far: 0.7, speed: 0.55, stands: [1.5, 5] }

/** @typedef {import('@adatechnology/game-characters-three').HordeCivilian & { x: number, yaw: number, vx: number, home: number, way: number, waits: number }} Posted */

let isRegistered = false
function registerPacks() {
  if (isRegistered) return
  registerResidential(engine, { region: 'br' })
  registerStructure(engine)
  engine.registerTemplate({ ...residentialTowerTemplate(BLOCK, { entrance: 1.6 }), id: TEMPLATE })
  isRegistered = true
}

/**
 * The plan as the scene wants it: the windows open to whoever gets to them and seen through (no grilles, no curtains), no service pole before the front, and furnished only where the windows
 * show it: what stands in the other rooms is a good part of a minute of the loading.
 */
const openedUp = (/** @type {import('@adatechnology/game-floorplan').FloorplanResult} */ plan) => {
  const shown = new Set(plan.rooms.filter(({ v0 }) => v0 < 1).map(({ id }) => id))
  return {
    ...plan,
    facade: { ...plan.facade, grilles: false },
    items: plan.items.filter((item) => item.category === 'stairs' || (item.room !== null && shown.has(item.room) && item.category !== 'curtain')),
    utilities: null,
  }
}

/** @param {import('@adatechnology/game-test-room').TestRoom} room */
export function loadBuilding(room) {
  registerPacks()
  const area = createFloorplanTestModule({
    engine: { ...engine, generate: (template, options) => /** @type {ReturnType<typeof engine.generate>} */ (openedUp(engine.generate(template, options))) },
    locale: 'pt-BR',
    world: room.world,
    renderer: room.renderer,
    arenaSize: 40,
    plots: [{ template: TEMPLATE, seed: 4, x: WIDE / 2, z: FRONT, turn: Math.PI }],
    furniture: [],
    specimens: [],
    // it stands for what it carries: sized for the loss of each of its pillars too, it takes three times as long to open
    structure: { redundancy: Infinity },
    house: { vegetation: { GameVegetation: { ...GameVegetation, ...GameVegetationThree }, GameVegetationSpecies } },
  })
  room.loadModule(area)
  return area
}

/** @param {{ room: import('@adatechnology/game-test-room').TestRoom, area: ReturnType<typeof loadBuilding> }} options */
export function createBuilding({ room, area }) {
  /** @type {Posted[]} */
  let people = []
  /** @type {{ sync(): void, dispose(): void } | null} */
  let route = null
  /** Who got to the sill this frame: in, and out of sight. @type {number[]} */
  const gotIn = []
  /** @type {(() => void) | null} */
  let stopsSwarm = null
  let [entered, sill] = [0, { x: 0, y: 0 }]
  /** @type {import('@adatechnology/game-crowd').Crowd | null} */
  let besieged = null
  const windowsOf = (/** @type {number} */ floor) => area.houses[0].plan.windows.filter((opening) => opening.floor === floor && opening.side === 'front')
  const acrossOf = (/** @type {number} */ u) => WIDE / 2 - u
  const breakPanes = () => {
    for (const [floor, at] of BROKEN) {
      const opening = windowsOf(floor)[at]
      const y0 = area.houses[0].house.y0(floor)
      // over the whole of it, the halves and the transom lights: what is not glass stays
      for (let n = 0; n < ROUND.most; n++) {
        const x = acrossOf(opening.u) + opening.width * (((n % 4) + 0.5) / 4 - 0.5)
        const y = y0 + opening.y0 + (opening.y1 - opening.y0) * ((Math.floor(n / 4) + 0.5) / 3)
        const met = room.world.raycast([x, y, FRONT + ROUND.from], [0, 0, -1], ROUND.from + 0.4)
        if (met?.part?.startsWith('window:')) room.world.hitPart(met.object, met.part, { type: 'ballistic', point: met.point, direction: [0, 0, -1], energy: ROUND.energy, caliber: ROUND.caliber })
      }
    }
  }

  return {
    /** Lays it and puts the people in; the room is clear. `count`: how many come for them. */
    open(/** @type {import('@adatechnology/game-crowd').Crowd} */ crowd, /** @type {number} */ count) {
      area.build()
      const { house } = area.houses[0]
      breakPanes()
      people = POSTS.map(([floor, at, inside], k) => {
        const x = acrossOf(windowsOf(floor)[at].u)
        return { id: `posted_${k}`, k, x, y: house.y0(floor), z: FRONT - inside, yaw: 0, vx: 0, vz: 0, state: 'roaming', home: x, way: k % 2 ? 1 : -1, waits: 1 + k * 0.4 }
      })
      const obstacles = createHouseNavObstacles([house])
      const binding = bindNavObstacles(crowd, obstacles)
      besieged = crowd
      entered = 0
      const sills = SIEGED.map(({ floor, at, half }) => {
        const window = windowsOf(floor)[at]
        return { x: acrossOf(window.u), y: house.y0(floor) + window.y0, half }
      })
      sill = sills[0]
      for (const { x, y, half } of sills) crowd.swarms.open({ x, z: FRONT, nx: 0, nz: 1, y: 0, top: y, half }, { bodies: count / sills.length })
      stopsSwarm = crowd.on('swarm', ({ agent, why }) => { if (why === 'top') gotIn.push(agent) })
      route = { sync: () => binding.sync(), dispose: () => { binding.dispose(); obstacles.dispose() } }
    },
    get people() { return people },
    get isOpen() { return people.length > 0 },
    /** How many of them got in. */
    get entered() { return entered },
    /** Where the dead want to go: to those at the window over the tower they make. */
    get lure() { return { x: sill.x, y: sill.y, z: FRONT - 1.5 } },
    /** The front, for what is drawn of a body against it. */
    get boxes() {
      return people.length > 0 ? [{ rect: /** @type {[number, number, number, number]} */ ([-WIDE / 2, FRONT - 0.2, WIDE / 2, FRONT]), height: area.houses[0].house.y0(LAST_FLOOR) + 3 }] : []
    },
    update(/** @type {number} */ delta) {
      route?.sync()
      for (const person of people) {
        if ((person.waits -= delta) > 0) {
          // stands at the window and looks down at them
          Object.assign(person, { vx: 0, yaw: person.yaw * Math.exp(-delta * 5) })
          continue
        }
        Object.assign(person, { vx: person.way * PACES.speed, yaw: person.yaw + ((person.way * Math.PI) / 2 - person.yaw) * (1 - Math.exp(-delta * 5)) })
        person.x += person.vx * delta
        if ((person.x - person.home) * person.way < PACES.far) continue
        person.way *= -1
        person.waits = PACES.stands[0] + Math.random() * (PACES.stands[1] - PACES.stands[0])
      }
    },
    /** After the crowd's step: whoever got to the sill is in; how many. */
    settle() {
      const many = gotIn.length
      for (const agent of gotIn.splice(0).sort((a, b) => b - a)) {
        besieged?.remove(agent)
        entered++
      }
      return many
    },
    close() {
      stopsSwarm?.()
      stopsSwarm = null
      for (const tower of [...(besieged?.swarms.list ?? [])]) besieged?.swarms.close(tower)
      besieged = null
      gotIn.length = 0
      route?.dispose()
      route = null
      people = []
    },
  }
}
