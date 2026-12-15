// Every doorway of every typology, its door open, lets a person standing walk through it: there is a straight lane across the wall, wide enough for the body,
// with nothing drawn (frame, open leaf, handle, pillar, furniture) and no collider in it. A lane is free both ways, so it covers going in and coming out.
import { engine } from '@adatechnology/game-floorplan'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { describe, expect, it } from 'vitest'

import type { House, HouseFurnitureCollider } from '../src'
import { THREE, houseOf, planOf } from './helpers/houses'

/** The walking body of the test room (`PLAYER_RADIUS` 0.3 m) with the 2 cm skin the physics engine keeps round its capsule. */
const BODY_RADIUS = 0.3 + 0.02
/** Over what a foot steps on (a threshold, a rug) and up to the top of a 1.8 m person with headroom (m). */
const BODY = { from: 0.12, to: 1.8 }
/** Gone through crouched: a tent's zip flap (its roof comes down to 1.5 m) and a door in a wall too low to stand a door in (a loft's knee wall, 1.8 m). */
const CROUCHED_TO = 1.2
const DOOR_WALL_HEIGHT = 2.2

/**
 * What stands in front of a door and is not the door's: each is a fault of what places it, to be fixed there. This list only shrinks.
 */
const KNOWN: Readonly<Record<string, readonly string[]>> = {
  // the block's translucent corridor wall (`house/building.ts`) is drawn across the flat's entry door
  apartment_modern: ['seed 1: d0_0', 'seed 2: d0_0', 'seed 3: d0_0'],
  // a stray run of 1 cm section drawn diagonally across the upper storey, through the doorway
  townhouse: ['seed 1: d1_1', 'seed 3: d1_1'],
  // seed 2: a sewer stack stands before the door to the stairs, and the barbecue counter fills the double door to the yard
  mid_modern_townhouse: ['seed 2: d0_1', 'seed 2: d0_6'],
  // a post of the attic water tank comes down to the floor before the door
  farm: ['seed 2: d0_1'],
  wood_frame_house: ['seed 2: d1_1'],
}
/** How far to each side of the wall's middle the lane runs (m): half a wall and the body, so it stands clear of the wall at both ends. */
const REACH = 0.4
/** Step between the lanes tried across the doorway, and between the places of the body along a lane (m). */
const ACROSS = 0.005
const ALONG = 0.05

type Plan = ReturnType<typeof planOf>
type Door = Plan['doors'][number]
type Doorway = { readonly door: Door; readonly y0: number; readonly height: number; readonly region: THREE.Box3; readonly drawn: THREE.Triangle[]; readonly colliders: Collider[] }
type Collider = House['colliders'][number]

/** A point of the doorway's own frame (`along` the wall from its middle, `through` across it) in the house's. */
const at = (door: Door, along: number, through: number): [number, number] => (door.axis === 'u' ? [door.at + along, door.pos + through] : [door.pos + through, door.at + along])

function heightOf(plan: Plan, door: Door): number {
  const line = plan.walls.filter((w) => w.floor === door.floor && w.axis === door.axis && w.type !== 'railing' && Math.abs((door.axis === 'u' ? w.v0 : w.u0) - door.pos) < 1e-3)
  return door.model === 'zip' || line.some((w) => w.h < DOOR_WALL_HEIGHT) ? CROUCHED_TO : BODY.to
}
/** A part of a door's leaf or handle, and whose. */
const LEAF = /^(?:dyn|ix:mac):(.+):\d+\//

function openDoors(house: House): void {
  for (const leaf of house.doors) if (!leaf.open) house.toggleDoor(leaf.id)
  for (let i = 0; i < 4; i++) house.update(1, 1000 * (i + 1))
}

/** The side of a cell of the grid the doorways are looked up by (m): a tower has hundreds of doors and millions of triangles. */
const CELL = 2

/** The keys of the grid cells a box touches. */
function cellsOf({ min, max }: THREE.Box3): string[] {
  const out: string[] = []
  for (let x = Math.floor(min.x / CELL); x <= Math.floor(max.x / CELL); x++)
    for (let y = Math.floor(min.y / CELL); y <= Math.floor(max.y / CELL); y++)
      for (let z = Math.floor(min.z / CELL); z <= Math.floor(max.z / CELL); z++) out.push(`${x},${y},${z}`)
  return out
}

/** A collider's box in the house's plane (a turned piece by the circle round it), with `radius` kept off each side. */
function reachOf(collider: Collider, radius: number): { readonly x0: number; readonly z0: number; readonly x1: number; readonly z1: number } {
  if ('x0' in collider) return { x0: collider.x0 - radius, z0: collider.z0 - radius, x1: collider.x1 + radius, z1: collider.z1 + radius }
  const { cx, cz, hw, hd } = (collider as HouseFurnitureCollider).obb
  const out = Math.hypot(hw, hd) + radius
  return { x0: cx - out, z0: cz - out, x1: cx + out, z1: cz + out }
}

/** Whether a collider can stop a body in this doorway: of its storey (the lot's, on the ground) and near it. */
function touches(collider: Collider, floor: number, { min, max }: THREE.Box3): boolean {
  if (collider.f !== floor && !(collider.f === -1 && floor === 0)) return false
  const box = reachOf(collider, BODY_RADIUS)
  return box.x0 < max.x && box.x1 > min.x && box.z0 < max.z && box.z1 > min.z
}

/** Whether a body at (x, z) meets a collider: a disc against its box, a turned one in its own frame (as `House.collide`, over this doorway's colliders alone). */
function meets(collider: Collider, x: number, z: number): boolean {
  if ('x0' in collider) return Math.hypot(x - Math.max(collider.x0, Math.min(x, collider.x1)), z - Math.max(collider.z0, Math.min(z, collider.z1))) < BODY_RADIUS
  const { cx, cz, hw, hd, c, s } = (collider as HouseFurnitureCollider).obb
  const along = (x - cx) * c - (z - cz) * s
  const across = (x - cx) * s + (z - cz) * c
  return Math.hypot(Math.max(0, Math.abs(along) - hw), Math.max(0, Math.abs(across) - hd)) < BODY_RADIUS
}

/** The doorways of a house with the triangles drawn inside each, gathered in one pass over what is drawn. */
function doorwaysOf(plan: Plan, house: House): Doorway[] {
  // a lift's landing doors are the lift's to open (its car has to be there), not the doorway's leaf
  const lifts = new Set(plan.rooms.filter((room) => room.type === 'elevator').map((room) => room.id))
  const doorways = plan.doors.filter((door) => !door.blocked && !lifts.has(door.a) && !lifts.has(door.b)).map((door): Doorway => {
    const y0 = house.y0(door.floor)
    const [x0, z0] = at(door, -door.width / 2, -REACH - BODY_RADIUS)
    const [x1, z1] = at(door, door.width / 2, REACH + BODY_RADIUS)
    const height = heightOf(plan, door)
    const region = new THREE.Box3().setFromPoints([new THREE.Vector3(x0, y0 + BODY.from, z0), new THREE.Vector3(x1, y0 + height, z1)])
    return { door, y0, height, region, drawn: [], colliders: house.colliders.filter((collider) => !collider.off && touches(collider, door.floor, region)) }
  })
  const grid = new Map<string, Doorway[]>()
  for (const doorway of doorways) for (const cell of cellsOf(doorway.region)) grid.set(cell, [...(grid.get(cell) ?? []), doorway])
  const bounds = new THREE.Box3()
  const triangle = new THREE.Triangle()
  house.group.updateMatrixWorld(true)
  house.group.traverse((node) => {
    const mesh = node as THREE.Mesh
    // the merged shadow casters are drawn only into the shadow map, and keep the leaf shut until the sun's shadow is laid again
    if (!mesh.isMesh || mesh.name.startsWith('shadow-batch')) return
    for (let n: THREE.Object3D | null = mesh; n; n = n.parent) if (!n.visible) return
    // another door's leaf swung across this doorway is not this doorway's: the player closes it (each door is walked with the others out of its way)
    const owner = LEAF.exec(mesh.name)?.[1]
    const positions = mesh.geometry.attributes.position!
    const index = mesh.geometry.index
    const total = index ? index.count : positions.count
    for (let i = 0; i < total; i += 3) {
      ;[triangle.a, triangle.b, triangle.c].forEach((corner, k) => corner.fromBufferAttribute(positions, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld))
      bounds.setFromPoints([triangle.a, triangle.b, triangle.c])
      for (const doorway of new Set(cellsOf(bounds).flatMap((cell) => grid.get(cell) ?? [])))
        if ((owner === undefined || owner === doorway.door.id) && doorway.region.intersectsBox(bounds) && triangle.getArea() > 1e-8 && doorway.region.intersectsTriangle(triangle)) doorway.drawn.push(triangle.clone())
    }
  })
  return doorways
}

/** Whether the body walks straight through the doorway, `off` metres along the wall from its middle. */
function walks({ door, y0, height, drawn, colliders }: Doorway, off: number): boolean {
  const [x0, z0] = at(door, off - BODY_RADIUS, -REACH)
  const [x1, z1] = at(door, off + BODY_RADIUS, REACH)
  const lane = new THREE.Box3().setFromPoints([new THREE.Vector3(x0, y0 + BODY.from, z0), new THREE.Vector3(x1, y0 + height, z1)])
  if (drawn.some((triangle) => lane.intersectsTriangle(triangle))) return false
  for (let through = -REACH; through <= REACH + 1e-9; through += ALONG) {
    const [x, z] = at(door, off, through)
    if (colliders.some((collider) => meets(collider, x, z))) return false
  }
  return true
}

function laneOf(doorway: Doorway): number | null {
  const reach = doorway.door.width / 2 - BODY_RADIUS
  for (let off = 0; off <= reach + 1e-9; off += ACROSS) for (const side of [off, -off]) if (walks(doorway, side)) return side
  return null
}

function faultsOf(label: string, plan: Plan): string[] {
  const { house } = houseOf(plan)
  openDoors(house)
  return doorwaysOf(plan, house)
    .filter((doorway) => laneOf(doorway) === null)
    .map(({ door }) => `${label}: ${door.id}`)
}

planOf('single_storey_a', 1)
registerRural(engine)
registerPostApocalyptic(engine)
/** A tower takes minutes to build whole: its storeys repeat, so a low one (the ground floor and the typical storeys) has every kind of doorway. */
const TOWERS = new Set(['residential_tower', 'office_tower'])
/** The towers are presets of 20 storeys and up: the same one, asked low. */
const LOW_TOWER = { tower: { storeys: 4, range: [4, 4] } }

describe('the open doorways of every typology', () => {
  it.each(engine.listTemplates().map((template) => template.id))('%s: a person standing walks through every one', (template) => {
    const [seeds, options] = TOWERS.has(template) ? [[1], LOW_TOWER] : [[1, 2, 3], {}]
    expect(seeds.flatMap((seed) => faultsOf(`seed ${seed}`, planOf(template, seed, 'normal', options)))).toEqual(KNOWN[template] ?? [])
  }, 240_000)
})

describe('a way through a guardrail', () => {
  it("has no frame and no leaf, though a wall further along its line (a garage's) would give it one", () => {
    const plan = planOf('wood_frame_house', 1)
    const way = plan.doors.find((door) => door.model === 'opening')!
    expect(plan.walls.some((wall) => wall.floor === way.floor && wall.axis === way.axis && wall.type !== 'railing' && Math.abs(wall.v0 - way.pos) < 1e-3)).toBe(true)
    expect(houseOf(plan).house.doors.map((leaf) => leaf.id)).not.toContain(way.id)
  })
})
