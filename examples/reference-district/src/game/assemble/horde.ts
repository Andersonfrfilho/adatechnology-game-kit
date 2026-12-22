import type * as THREE_NS from 'three'

import { createMannequinHorde, createOffFrame } from '@adatechnology/game-characters-three'
import type { MannequinHorde } from '@adatechnology/game-characters-three'
import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { NavObstacleSource } from '@adatechnology/game-contracts'
import { CELL, CROWD_PHYSICS_DEFAULTS, bindNavObstacles, createCivilians, createCrowd, createNavGrid } from '@adatechnology/game-crowd'
import type { Civilians, Crowd, NavGrid } from '@adatechnology/game-crowd'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import type { Player } from '@adatechnology/game-player'
import type { PlanRect } from '@adatechnology/game-urban'

import type { CivilianScene } from '../options'
import { pointsIn, zoneCounts } from '../horde-plan'
import type { Site } from '../site'

/** The nav grid is as big as the district: a cell is half a metre, and the horde's physics copies its occupancy every step. */
const NAV_GRID_SIZE = 480
const CROWD_CAPACITY_MARGIN = 64
/** How high a parked vehicle stands in the walk grid, metres. */
export const VEHICLE_HEIGHT = 1.6
/** The least speed the horde chases at (m/s): it runs at the player (owner, 2026-12-21), the mannequin's run clip. Design value of the scene, no source (a jog). */
const HORDE_RUN_SPEED = 3
/** Radius of the sphere a dead body is tested with against the camera's frustum (m): its length lying down, so one half in view counts as in view. */
const CORPSE_BOUNDS_RADIUS = 1.2

export type Horde = {
  readonly crowd: Crowd
  /** The civilians among the horde (`?teste=fuga`), or none. */
  readonly civilians: Civilians | undefined
  /** The bodies: the mannequin of `game-characters-three` on the GPU, the undead look of `game-characters-undead`. */
  readonly renderer: MannequinHorde
  readonly grid: NavGrid
  /** Brings `count` more agents into a zone of the site, from the crowd's own stream. */
  release(zoneId: string, count: number): number
  /** One fixed step of the crowd: who sees, hears and chases whom. */
  step(dt: number, context: { readonly nightFactor: number; readonly viewYaw: number }): void
  /** One frame of the drawing: the bodies, the corpses, the people among them. */
  draw(dt: number, viewYaw: number): void
  dispose(): void
}

export type HordeParams = {
  readonly THREE: typeof THREE_NS
  readonly world: KitWorld
  readonly site: Site
  readonly zombies: number
  readonly zones: readonly string[]
  /** Room for agents released after the start (default none). */
  readonly reserve?: number
  /** The least speed the horde chases at, m/s (default `HORDE_RUN_SPEED`). */
  readonly runSpeed?: number
  readonly grid: NavGrid
  /** The houses' walls, lot walls, doors and gates (`createHouseNavObstacles`): written into the grid and followed as doors open and walls are cut. */
  readonly obstacles: NavObstacleSource
  /** Where no zombie is born (the houses' footprints: none starts shut in a room). */
  readonly keepOut: readonly PlanRect[]
  /** What the horde hunts: the player's body. */
  readonly target: Player
  /** Civilians the agents hunt too, with the hour their routines read. */
  readonly civilians?: { readonly scene: CivilianScene; readonly hour: number }
}

/**
 * The nav grid of the district: the buildings the city placed (each at its own footprint, so the gaps between them are open) and the vehicles as solid cells, the same grid the player walks on.
 * The houses are not rectangles here: the horde binds their own walls, lot walls, doors and gates (`createHouseNavObstacles` of `game-floorplan-three`) when it is made.
 */
export type DistrictSolids = { readonly buildings: ReadonlyArray<{ readonly rect: PlanRect; readonly height: number }>; readonly vehicles: readonly PlanRect[] }

export function createDistrictGrid(solids: DistrictSolids): NavGrid {
  const grid = createNavGrid({ size: NAV_GRID_SIZE })
  for (const { rect, height } of solids.buildings) grid.fillRect(rect[0], rect[1], rect[2], rect[3], CELL.SOLID, height)
  for (const rect of solids.vehicles) grid.fillRect(rect[0], rect[1], rect[2], rect[3], CELL.SOLID, VEHICLE_HEIGHT)
  return grid
}

const isInside = (rects: readonly PlanRect[], x: number, z: number): boolean => rects.some((rect) => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3])

/**
 * The horde of the district: the crowd of `game-crowd` with the undead pack of `game-characters-undead` on the district's grid, hunting the player wherever it is and running at it
 * (`hunt`), its bodies the mannequin of `game-characters-three` drawn on the GPU in a few draw calls (`createMannequinHorde`, the undead look `UNDEAD_MANNEQUIN_LOOKS`). Each zone of the site
 * gets its share of the zombies, from the crowd's own seeded stream: same seed, same horde.
 */
export function createHorde({ THREE, world, site, zombies, zones, grid, obstacles, keepOut, target, reserve = 0, runSpeed = HORDE_RUN_SPEED, civilians: civilianParams }: HordeParams): Horde {
  const crowd = createCrowd({
    pack: undeadCrowdPack(),
    seed: site.seed,
    grid,
    capacity: zombies + reserve + CROWD_CAPACITY_MARGIN,
    water: (x, z) => world.ground.terrain.waterAt(x, z) !== null,
    physics: { ...CROWD_PHYSICS_DEFAULTS, ...(world.workers.coordinator ? { workers: world.workers.coordinator } : { worker: 'off' as const }) },
    hunt: { always: true, minChaseSpeed: runSpeed },
    // the player is a body the horde presses on, not a place it walks into: the reach at which `game-player` pushes the bodies apart (the horde no longer shoves it down the street;
    // its weight passes through the crowd's pressure)
    numbers: { targetBody: target.numbers.pushApartRadius },
  })
  crowd.target = target
  // the houses stand in the grid as their walls and doors: a zombie walks round a wall, comes in through an open door or gate, and hits a closed one until it breaks
  const houseObstacles = bindNavObstacles(crowd, obstacles)
  const civilians = civilianParams ? createCivilians(crowd, { people: civilianParams.scene.people, buildings: civilianParams.scene.buildings, waypoints: civilianParams.scene.waypoints, hour: () => civilianParams.hour }) : undefined
  // the bake of the bodies and the fall's keys off the frame, in the page's worker coordinator (CLAUDE.md §14)
  const offFrame = createOffFrame(() => world.workers.coordinator ?? undefined, 'district horde')
  const renderer = createMannequinHorde({
    THREE,
    scene: world.view.scene,
    crowd,
    solve: offFrame.solve,
    looks: UNDEAD_MANNEQUIN_LOOKS,
    groundAt: (x, z) => world.ground.at(x, z),
    ...(civilians ? { civilians: () => civilians.list } : {}),
  })
  void renderer.warm()
  // what the player sees of the ground: a dead body in the camera's frustum is never taken away; out of it, over the cap, the oldest one sinks (`crowd.updateCorpses`). Made once, nothing allocated per step.
  const viewMatrix = new THREE.Matrix4()
  const viewFrustum = new THREE.Frustum()
  const bodyBounds = new THREE.Sphere(new THREE.Vector3(), CORPSE_BOUNDS_RADIUS)
  const corpseInView = (x: number, z: number): boolean => {
    bodyBounds.center.set(x, world.ground.at(x, z) + CORPSE_BOUNDS_RADIUS, z)
    return viewFrustum.intersectsSphere(bodyBounds)
  }
  const zoneOf = new Map(site.hordes.map((zone) => [zone.id, zone]))
  const release = (zoneId: string, count: number): number => {
    const zone = zoneOf.get(zoneId)
    if (!zone) throw new Error(`the site has no horde zone "${zoneId}"`)
    const isFree = (x: number, z: number): boolean => !grid.blocked(x, z) && !isInside(keepOut, x, z)
    const points = pointsIn({ rect: zone.rect, count, random: crowd.random, isFree })
    for (const point of points) crowd.spawn(point.x, point.z)
    return points.length
  }
  const chosen = site.hordes.filter((zone) => zones.includes(zone.id))
  for (const [zoneId, count] of zoneCounts(chosen, zombies)) release(zoneId, count)
  for (const [x, z] of civilianParams?.scene.agents ?? []) crowd.spawn(x, z)
  return {
    crowd,
    civilians,
    renderer,
    grid,
    release,
    step(dt, context) {
      houseObstacles.sync()
      crowd.updateTrail(dt)
      crowd.update(dt, { nightFactor: context.nightFactor, viewYaw: context.viewYaw })
      civilians?.update(dt)
      const camera = world.view.camera
      viewFrustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      crowd.updateCorpses(dt, corpseInView)
    },
    draw(dt, viewYaw) {
      renderer.update(dt, { camera: { x: world.view.camera.position.x, z: world.view.camera.position.z }, viewYaw, target: { x: target.state.x, z: target.state.z, alive: target.state.alive } })
    },
    dispose() {
      houseObstacles.dispose()
      renderer.dispose()
      crowd.dispose()
    },
  }
}
