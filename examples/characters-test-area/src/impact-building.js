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

import { createResidents } from './impact-residents.js'

const TEMPLATE = 'low_apartment_block'
/** The tower's own numbers, but for how many storeys and how wide: what fits the room. The one on top is its plant floor, with no windows. */
const BLOCK = { ...RESIDENTIAL_TOWER_DEFAULTS, storeys: 5, range: /** @type {[number, number]} */ ([2, 8]), bays: /** @type {[number, number]} */ ([3, 3]), bay: /** @type {[number, number]} */ ([5, 5]) }
const WIDE = 15.8
/** Where its front is (m), towards the player. */
export const FRONT = -2
const LAST_FLOOR = 3
/** Windows, by storey and from the left of its plan: the ones with nothing left in them. */
const BROKEN = [[0, 1], [1, 0], [2, 3]]
/** Who is there: the storey, the window they are at, how far along it and how far from it into the room (m). The last floor has most of them. */
const POSTS = [[1, 2, 0.3, 0.55], [1, 0, -0.3, 0.6], [2, 0, 0.3, 0.6], [2, 1, -0.5, 0.55], [3, 0, 0.5, 0.6], [3, 1, -0.5, 0.55], [3, 1, 0.55, 0.75], [3, 3, 0.3, 0.6]]
/** A round of a rifle at each pane, from this far outside (m), as many as it takes up to these. */
const ROUND = { energy: 3300, caliber: 7.62, from: 1.5, most: 12 }
/** The windows they make their towers to: the storey and which of it, how far along the front it may spread to each side (m), and the share of them it is for. */
/** The great pile, and a climb up the wall itself by the windows of the floors it passes. */
const SIEGED = [{ floor: LAST_FLOOR, at: 1, half: 4, share: 0.8 }, { floor: LAST_FLOOR, at: 3, half: 1.2, share: 0.2, numbers: { slope: 0 } }]
/** What they have against a pane: a blow of their hands (J, m), one every so often (s), at so many places of it. */
const BLOW = { energy: 420, radius: 0.35, every: 0.28, at: 3 }
/** In over the sill and on: how fast they go over it and through the rooms (m/s), how far to a side of the middle of the window, where its bar is, and how far down the corridor they are out of sight (m). */
const IN = { over: 1.9, runs: 3.2, aside: 0.55, far: 4 }

/** @typedef {[number, number, number]} Point */
/** A window they go for, and the way from it out of the rooms. @typedef {{ room: string, x: number, y: number, floor: number, width: number, high: number, way: Point[], isOpen: boolean, isBroken: boolean, blowIn: number, side: number }} Sieged */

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

/** @param {{ room: import('@adatechnology/game-test-room').TestRoom, area: ReturnType<typeof loadBuilding>, host: import('@adatechnology/game-contracts').ModuleHost, skeletonOf: Parameters<typeof createResidents>[0]['skeletonOf'] }} options */
export function createBuilding({ room, area, host, skeletonOf }) {
  /** @type {ReturnType<typeof createResidents> | null} */
  let residents = null
  /** @type {{ sync(): void, dispose(): void } | null} */
  let route = null
  /** Who got through the rooms and out of sight. @type {number[]} */
  const gone = []
  /** @type {(() => void) | null} */
  let stopsSwarm = null
  let entered = 0
  /** @type {Sieged[]} */
  let sieged = []
  /** Those and the ones they pass on the way up. @type {Sieged[]} */
  let ways = []
  /** @type {import('@adatechnology/game-crowd').Crowd | null} */
  let besieged = null
  const planOf = () => area.houses[0].plan
  const windowsOf = (/** @type {number} */ floor) => planOf().windows.filter((opening) => opening.floor === floor && opening.side === 'front')
  const acrossOf = (/** @type {number} */ u) => WIDE / 2 - u
  /** The glass at `count` places over the whole of a window, the halves and the transom lights: what each is met by from outside, where it is glass. */
  const glassOf = (/** @type {{ x: number, width: number, low: number, high: number }} */ { x, width, low, high }, /** @type {number} */ n) => {
    const from = /** @type {Point} */ ([x + width * (((n % 4) + 0.5) / 4 - 0.5), low + (high - low) * ((Math.floor(n / 4) + 0.5) / 3), FRONT + ROUND.from])
    const met = room.world.raycast(from, [0, 0, -1], ROUND.from + 0.4)
    return met?.part?.startsWith('window:') ? met : null
  }
  const breakPanes = () => {
    for (const [floor, at] of BROKEN) {
      const opening = windowsOf(floor)[at]
      const y0 = area.houses[0].house.y0(floor)
      for (let n = 0; n < ROUND.most; n++) {
        const met = glassOf({ x: acrossOf(opening.u), width: opening.width, low: y0 + opening.y0, high: y0 + opening.y1 }, n)
        if (met) room.world.hitPart(met.object, /** @type {string} */ (met.part), { type: 'ballistic', point: met.point, direction: [0, 0, -1], energy: ROUND.energy, caliber: ROUND.caliber })
      }
    }
  }
  /** From the room behind a window to where nobody sees them: its door, the hall's, and down the corridor. The doors are open from then on. */
  const wayOut = (/** @type {number} */ floor, /** @type {string} */ from) => {
    const { doors } = planOf()
    const y = area.houses[0].house.y0(floor)
    /** @type {Point[]} */
    const way = []
    let inside = from
    for (let n = 0; n < 2; n++) {
      const door = doors.find((each) => each.floor === floor && each.axis === 'u' && !way.some(([x]) => x === acrossOf(each.at)) && (n === 0 ? each.a === inside || each.b === inside : (each.a === inside && each.b.startsWith('corridor')) || (each.b === inside && each.a.startsWith('corridor'))))
      if (!door) break
      const [x, z] = [acrossOf(door.at), FRONT - door.pos]
      way.push([x, y, z + 0.4], [x, y, z - 0.4])
      area.houses[0].house.parts[door.id]?.opens(1)
      inside = door.a === inside ? door.b : door.a
    }
    const [x, , z] = way[way.length - 1] ?? [0, y, FRONT]
    way.push([x + (x > 0 ? -IN.far : IN.far), y, z - 0.5])
    return way
  }
  const roomOf = (/** @type {number} */ floor, /** @type {number} */ u) => planOf().rooms.filter((each) => each.floor === floor && each.v0 < 1 && u > each.u0 && u < each.u1)[0]
  /** One at the sill: nothing in its way, or it beats at the glass until there is not. */
  const mayGoIn = (/** @type {Sieged} */ window) => {
    window.isBroken = true
    if (window.isOpen) return true
    if (window.blowIn > 0) return false
    window.blowIn = BLOW.every
    const opening = { x: window.x, width: window.width, low: window.y, high: window.high }
    const left = Array.from({ length: ROUND.most }, (_, n) => n).filter((n) => glassOf(opening, n))
    if (left.length === 0) return (window.isOpen = true)
    for (let k = 0; k < BLOW.at; k++) {
      const met = glassOf(opening, left[Math.floor(Math.random() * left.length)])
      if (met) room.world.hitPart(met.object, /** @type {string} */ (met.part), { type: 'blunt', point: met.point, direction: [0, 0, -1], energy: BLOW.energy, radius: BLOW.radius })
    }
    return false
  }
  /** Over the sill, down to the floor and after them. */
  const goesIn = (/** @type {number} */ agent, /** @type {Sieged} */ window) => {
    const { led } = /** @type {import('@adatechnology/game-crowd').Crowd} */ (besieged)
    // one to each side of the bar
    window.side *= -1
    const x = window.x + window.side * IN.aside
    const on = window.way.map(([px, y, z], n) => ({ x: px + (n > 3 ? (Math.random() - 0.5) * 0.5 : 0), y, z }))
    led.lead(agent, [{ x, y: window.y - 0.25, z: FRONT + 0.3, over: true }, { x, y: window.y - 0.1, z: FRONT - 0.35, over: true }, { x, y: window.floor, z: FRONT - 0.95, over: true }], IN.over, (i) => led.lead(i, on, IN.runs * (0.85 + Math.random() * 0.3), (last) => gone.push(last)))
    entered++
  }

  return {
    /** Lays it and puts the people in; the room is clear. `count`: how many come for them. */
    open(/** @type {import('@adatechnology/game-crowd').Crowd} */ crowd, /** @type {number} */ count) {
      area.build()
      const { house } = area.houses[0]
      breakPanes()
      residents = createResidents({
        posts: POSTS.map(([floor, at, aside, inside]) => {
          const { u } = windowsOf(floor)[at]
          const own = roomOf(floor, u)
          return { room: own.id, x: acrossOf(u) + aside, y: house.y0(floor), z: FRONT - inside, back: FRONT - own.v1 + 0.1, way: wayOut(floor, own.id) }
        }),
        skeletonOf,
        scream(position, isLoud, isWoman) {
          host.audio?.play({ sound: `person_${isLoud ? 'scream' : 'call'}_${isWoman ? 'female' : 'male'}`, position, volume: 0.9 })
        },
      })
      const obstacles = createHouseNavObstacles([house])
      const binding = bindNavObstacles(crowd, obstacles)
      besieged = crowd
      entered = 0
      sieged = SIEGED.map(({ floor, at }) => {
        const window = windowsOf(floor)[at]
        const own = roomOf(floor, window.u)
        const y = house.y0(floor)
        return { room: own.id, x: acrossOf(window.u), y: y + window.y0, high: y + window.y1, floor: y, width: window.width, way: wayOut(floor, own.id), isOpen: false, isBroken: false, blowIn: 0, side: 1 }
      })
      // every window under the top one of a tower is a way in for whoever goes by it
      const sill = (/** @type {number} */ floor, /** @type {number} */ at) => {
        const window = windowsOf(floor)[at]
        const y = house.y0(floor)
        return { room: roomOf(floor, window.u).id, x: acrossOf(window.u), y: y + window.y0, high: y + window.y1, floor: y, width: window.width, way: wayOut(floor, roomOf(floor, window.u).id), isOpen: false, isBroken: false, blowIn: 0, side: 1 }
      }
      const passed = SIEGED.map(({ floor, at }) => Array.from({ length: floor }, (_, below) => below).filter((below) => windowsOf(below)[at] && roomOf(below, windowsOf(below)[at].u)).map((below) => sill(below, at)))
      ways = [...sieged, ...passed.flat()]
      sieged.forEach((window, k) => crowd.swarms.open({ x: window.x, z: FRONT, nx: 0, nz: 1, y: 0, top: window.y, half: SIEGED[k].half }, {
        bodies: count * SIEGED[k].share,
        numbers: 'numbers' in SIEGED[k] ? SIEGED[k].numbers : undefined,
        wayIn: () => mayGoIn(window),
        holes: passed[k].map((each) => ({ u0: each.x - window.x - each.width / 2, u1: each.x - window.x + each.width / 2, y0: each.y, y1: each.high })),
        through: (_, hole) => mayGoIn(passed[k][hole]),
      }))
      stopsSwarm = crowd.on('swarm', ({ agent, why, x, y }) => {
        if (why !== 'top' && why !== 'window') return
        const farOf = (/** @type {Sieged} */ each) => Math.abs(each.x - x) + Math.abs(each.y - y)
        goesIn(agent, (why === 'top' ? sieged : ways).reduce((best, each) => (farOf(each) < farOf(best) ? each : best)))
      })
      route = { sync: () => binding.sync(), dispose: () => { binding.dispose(); obstacles.dispose() } }
    },
    get people() { return residents?.people ?? [] },
    get isOpen() { return residents !== null },
    /** How many of them got in. */
    get entered() { return entered },
    /** Where the dead want to go: to those at the window over the tower they make. */
    get lure() { return { x: sieged[0].x, y: sieged[0].y, z: FRONT - 1.5 } },
    /** The front, for what is drawn of a body against it. */
    get boxes() {
      return residents ? [{ rect: /** @type {[number, number, number, number]} */ ([-WIDE / 2, FRONT - 0.2, WIDE / 2, FRONT]), height: area.houses[0].house.y0(LAST_FLOOR) + 3 }] : []
    },
    update(/** @type {number} */ delta) {
      route?.sync()
      for (const window of ways) window.blowIn -= delta
      if (!residents || !besieged) return
      const { store, swarms } = besieged
      const highestAt = (/** @type {number} */ x) => {
        let high = 0
        for (let i = 0; i < store.n; i++) if (swarms.phase[i] > 0 && Math.abs(store.x[i] - x) < 2.4) high = Math.max(high, store.y[i])
        return high
      }
      residents.update(delta, highestAt, (id) => sieged.some((window) => window.isBroken && window.room === id))
    },
    /** After the crowd's step: whoever is out of sight in there is gone; how many. */
    settle() {
      const many = gone.length
      for (const agent of gone.splice(0).sort((a, b) => b - a)) besieged?.remove(agent)
      return many
    },
    close() {
      stopsSwarm?.()
      stopsSwarm = null
      for (const tower of [...(besieged?.swarms.list ?? [])]) besieged?.swarms.close(tower)
      besieged = null
      gone.length = 0
      sieged = []
      route?.dispose()
      route = null
      residents = null
    },
  }
}
