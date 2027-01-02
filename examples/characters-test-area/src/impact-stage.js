// The place of the impact room (dist/sala-impacto.html): an open floor and, by the scene, walls of the houses' own builder that take rounds and blasts, and what of them still stands
// for the dead to walk round.
import { NAV_OBSTACLE_KIND } from '@adatechnology/game-contracts'
import { bindNavObstacles } from '@adatechnology/game-crowd'
import { pavingHeightOf, wallPiece } from '@adatechnology/game-floorplan-three'

const THICKNESS = 0.2
const STEP = 0.5
const LOOK_EVERY = 0.7
/** How far past the end of a wall its slabs still are (m), with room to spare. */
const BESIDE = 1.5
const HALF = 18.5
/** Cosine of how slanted a body may come at a low wall to go over it. */
const SQUARE_TO_WALL = 0.75
/** Metres a wall has to stand to hide somebody. */
const COVERS_FROM = 0.8
/**
 * @typedef {'screen' | 'wall' | 'low'} WallKind
 * @typedef {[kind: WallKind, x: number, z: number, turn: number]} Placed
 * @typedef {{ rect: [number, number, number, number], height: number }} Box
 * @typedef {{ id: string, layout: string, kind: WallKind, x: number, z: number, turn: number, boxes: Box[] }} Wall
 */
/** @type {Record<WallKind, { name: string, length: number, height: number }>} */
const KINDS = {
  screen: { name: 'Muro alto', length: 9, height: 2.7 },
  wall: { name: 'Parede', length: 4, height: 2.6 },
  low: { name: 'Mureta', length: 3, height: 0.95 },
}
/** Kind, middle and turn of each wall. The screen at the far end hides where the dead come from. */
/** @type {Placed[]} */
const SCREENS = [['screen', -6, -14, 0], ['screen', 6, -14, 0]]
/** @type {Record<string, Placed[]>} */
const LAYOUTS = {
  open: [],
  horde: SCREENS,
  moves: [['low', 0, -7, 0]],
  // one long low wall, higher ones closing its ends: the only way to the player is over it
  crush: [['low', -3, 0, 0], ['low', 0, 0, 0], ['low', 3, 0, 0], ['wall', -4.6, -2, Math.PI / 2], ['wall', 4.6, -2, Math.PI / 2], ['screen', -9.2, 0, 0], ['screen', 9.2, 0, 0]],
  // a high one closed at both ends as far back as they come from: the only way is over it, on one another
  climb: [['screen', 0, 0, 0], ['screen', -4.6, -4.5, Math.PI / 2], ['screen', 4.6, -4.5, Math.PI / 2], ['screen', -4.6, -13.5, Math.PI / 2], ['screen', 4.6, -13.5, Math.PI / 2], ['screen', 0, -18, 0]],
  // before a building (impact-building.js): the low walls they fall over, then what stands of a high one, which most go between and some over, closed at the sides and behind as far as they come from
  building: [...[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => /** @type {Placed} */ (['low', x, 9, 0])), ...[-6, 6].map((x) => /** @type {Placed} */ (['wall', x, 4, 0])), ...[-4.5, 4.5].map((x) => /** @type {Placed} */ (['screen', x, 17, 0])), ...[-8.02, 8.02].flatMap((x) => /** @type {Placed[]} */ ([['screen', x, 2.5, Math.PI / 2], ['screen', x, 11.5, Math.PI / 2]]))],
  obstacles: [...SCREENS, ['low', -3.5, 0, 0], ['low', 3, 1.5, 0], ['wall', 0, -5, 0], ['wall', -7, -4, Math.PI / 2], ['wall', 6.5, -5, Math.PI / 2], ['low', -1, -9, 0], ['low', 5, -9.5, 0]],
  living: [...SCREENS, ['low', -5, 2, 0], ['wall', 5, -3, 0], ['wall', -8, -5, Math.PI / 2], ['low', 7, 5, Math.PI / 2]],
  destruction: [['wall', -4.5, -3, 0], ['wall', 0, -4.5, 0], ['wall', 4.5, -3, 0], ['wall', -2.5, -9, 0], ['wall', 2.5, -9, 0]],
}

/** Where the feet of a standing body reach, from its middle. */
const FOOTPRINT = [[0, 0], [0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]

/** @param {import('@adatechnology/game-test-room').TestRoom} room */
export function loadStage(room) {
  room.loadModule({
    id: 'impact_walls',
    name: 'Muros',
    group: 'impact_walls',
    items: () => Object.entries(KINDS).map(([kind, { name, length, height }]) => ({
      id: `impact_${kind}`,
      name,
      group: 'impact_walls',
      movable: false,
      build: (THREE) => {
        const wall = wallPiece(/** @type {Parameters<typeof wallPiece>[0]} */ (THREE), { w: length, h: height, finish: 'plaster', color: 0xb9ab92 })
        const root = wall.build(/** @type {Parameters<typeof wallPiece>[0]} */ (THREE))
        root.userData.wallSpec = wall.spec
        return root
      },
      spec: (root) => /** @type {import('three').Object3D} */ (root).userData.wallSpec,
    })),
  })
}

/** @param {{ room: import('@adatechnology/game-test-room').TestRoom, host: import('@adatechnology/game-contracts').ModuleHost }} options */
export function createStage({ room, host }) {
  /** @type {Wall[]} */
  const walls = Object.entries(LAYOUTS).flatMap(([layout, placed]) => placed.map(([kind, x, z, turn], i) => ({ id: `${layout}_${i}`, layout, kind, x, z, turn, boxes: [] })))
  /** @type {Wall[]} */
  let changed = []
  /** What stands of all of them, made again when one of them changes. */
  /** @type {Box[]} */
  let boxes = []
  const gather = () => { boxes = walls.flatMap((wall) => wall.boxes) }
  /** @type {(() => void)[]} */
  let pavings = []
  /** @type {{ x: number, z: number, reach: number, height: (x: number, z: number) => number }[]} */
  const heights = []
  const liftPavings = () => { for (const stop of pavings.splice(0)) stop(); heights.length = 0 }
  let sinceLook = 0
  let isShaken = false
  const stopBlocker = host.addBlocker?.((x, z, radius) => Math.abs(x) > HALF - radius || Math.abs(z) > HALF - radius)
  const stopEvents = host.on((event) => { if (event.type === 'explosion') isShaken = true })

  /** The stretches of a wall that still stand, each with its height: a ray through it every half metre, at the chest and at the knee. */
  /** @param {Wall} wall */
  const standing = ({ kind, x, z, turn }) => {
    const { length, height } = KINDS[kind]
    const [along, across] = [[Math.cos(turn), -Math.sin(turn)], [Math.sin(turn), Math.cos(turn)]]
    /** @type {Box[]} */
    const boxes = []
    for (let at = -length / 2; at < length / 2; at += STEP) {
      const middle = at + STEP / 2
      const [px, pz] = [x + along[0] * middle, z + along[1] * middle]
      const isUp = (/** @type {number} */ y) => room.world.raycast([px - across[0] * 0.6, y, pz - across[1] * 0.6], [across[0], 0, across[1]], 1.2) !== null
      const top = height > 1.3 && isUp(1.3) ? height : isUp(0.35) ? Math.min(height, 0.95) : 0
      if (top === 0) continue
      const [halfX, halfZ] = [Math.abs(along[0]) * STEP / 2 + Math.abs(across[0]) * THICKNESS / 2, Math.abs(along[1]) * STEP / 2 + Math.abs(across[1]) * THICKNESS / 2]
      boxes.push({ rect: [px - halfX, pz - halfZ, px + halfX, pz + halfZ], height: top })
    }
    return boxes
  }
  /** @param {Wall} wall */
  const asObstacle = (wall) => ({ id: wall.id, kind: NAV_OBSTACLE_KIND.SOLID, boxes: wall.boxes, open: false, boards: 0 })

  return {
    /** Lays the walls of a scene, whole again. The crowd follows by `bind`: the walls of the other scenes are there with nothing standing. */
    /** @param {string} layout */
    lay(layout) {
      room.clear()
      liftPavings()
      for (const wall of walls) {
        const isLaid = wall.layout === layout
        if (isLaid) {
          const { objectId, root } = room.spawn(`impact_${wall.kind}`, [wall.x, 0, wall.z], wall.turn)
          const stands = (/** @type {string} */ part) => !['broken', 'melted', 'ashes', undefined].includes(room.world.part(objectId, part)?.status)
          const height = pavingHeightOf(root.userData.wallSpec, [wall.x, 0, wall.z], wall.turn, stands)
          // a wall is asked only by who is beside it: with a dozen of them, every foot of the horde read all their slabs
          const reach = KINDS[wall.kind].length / 2 + BESIDE
          heights.push({ x: wall.x, z: wall.z, reach, height })
          const paving = host.addPaving?.(height)
          if (paving) pavings.push(paving)
        }
        wall.boxes = isLaid ? standing(wall) : []
      }
      changed = [...walls]
      gather()
    },
    get walls() { return walls },
    get boxes() { return boxes },
    /** Whether there is a low wall to go over within `reach` of (x, z), ahead of a body that looks along (lookX, lookZ). */
    /** @param {number} x @param {number} z @param {number} lookX @param {number} lookZ @param {number} reach */
    isLowAhead(x, z, lookX, lookZ, reach) {
      return walls.some((wall) => {
        if (wall.kind !== 'low' || wall.boxes.length === 0) return false
        const [outX, outZ] = [Math.sin(wall.turn), Math.cos(wall.turn)]
        const off = (x - wall.x) * outX + (z - wall.z) * outZ
        const along = (x - wall.x) * outZ - (z - wall.z) * outX
        const facing = -Math.sign(off) * (lookX * outX + lookZ * outZ)
        return Math.abs(off) < reach && facing > SQUARE_TO_WALL && wall.boxes.some(({ height, rect: [x0, z0, x1, z1] }) => height < 1 && Math.abs(((x0 + x1) / 2 - wall.x) * outZ - ((z0 + z1) / 2 - wall.z) * outX - along) <= STEP / 2)
      })
    },
    /** The low wall within `reach` in front of a body at (x, z) that looks along (lookX, lookZ), with how far its face is (`off`), the way out of it on this side and how high it stands there; null for none. */
    /** @param {number} x @param {number} z @param {number} lookX @param {number} lookZ @param {number} reach */
    lowWallAhead(x, z, lookX, lookZ, reach) {
      /** @type {{ off: number, height: number, away: [number, number] } | null} */
      let nearest = null
      for (const wall of walls) {
        if (wall.kind !== 'low') continue
        const [outX, outZ] = [Math.sin(wall.turn), Math.cos(wall.turn)]
        const off = (x - wall.x) * outX + (z - wall.z) * outZ
        const side = Math.sign(off) || 1
        if (-side * (lookX * outX + lookZ * outZ) < SQUARE_TO_WALL) continue
        const along = (x - wall.x) * outZ - (z - wall.z) * outX
        for (const { height, rect: [x0, z0, x1, z1] } of wall.boxes) {
          const [cx, cz] = [(x0 + x1) / 2 - wall.x, (z0 + z1) / 2 - wall.z]
          const [halfAlong, halfOut] = [Math.abs((x1 - x0) / 2 * outZ) + Math.abs((z1 - z0) / 2 * outX), Math.abs((x1 - x0) / 2 * outX) + Math.abs((z1 - z0) / 2 * outZ)]
          if (Math.abs(cx * outZ - cz * outX - along) > halfAlong || height < COVERS_FROM || height > 1.2) continue
          const far = Math.abs(off) - side * (cx * outX + cz * outZ) - halfOut
          if (far > 0 && far < reach && (!nearest || far < nearest.off)) nearest = { off: far, height, away: [outX * side, outZ * side] }
        }
      }
      return nearest
    },
    /** The height of what a body stands on at (x, z): the slabs at the foot of a wall from the moment a foot reaches them. */
    /** @param {number} x @param {number} z */
    groundAt(x, z) {
      let top = 0
      for (const { x: wx, z: wz, reach, height } of heights) {
        if (Math.abs(x - wx) > reach || Math.abs(z - wz) > reach) continue
        for (const [dx, dz] of FOOTPRINT) top = Math.max(top, height(x + dx, z + dz))
      }
      return top
    },
    /** @param {import('@adatechnology/game-crowd').Crowd} crowd */
    bind(crowd) {
      const binding = bindNavObstacles(crowd, {
        obstacles: () => walls.map(asObstacle),
        changes: () => changed.splice(0).map(asObstacle),
        breakDoor() {},
      })
      return binding
    },
    isFree: (/** @type {number} */ x, /** @type {number} */ z) => Math.abs(x) < HALF - 0.5 && Math.abs(z) < HALF - 0.5 && !walls.some(({ boxes }) => boxes.some(({ rect: [x0, z0, x1, z1] }) => x > x0 - 0.4 && x < x1 + 0.4 && z > z0 - 0.4 && z < z1 + 0.4)),
    /** @param {number} delta */
    update(delta) {
      sinceLook += delta
      if (sinceLook < LOOK_EVERY || !isShaken) return
      sinceLook = 0
      isShaken = false
      for (const wall of walls) {
        if (wall.boxes.length === 0) continue
        const left = standing(wall)
        if (JSON.stringify(left) === JSON.stringify(wall.boxes)) continue
        wall.boxes = left
        changed.push(wall)
        gather()
      }
    },
    dispose() {
      liftPavings()
      stopBlocker?.()
      stopEvents()
    },
  }
}
