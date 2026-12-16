import { createDestruction } from '@adatechnology/game-destruction'
import { engine } from '@adatechnology/game-floorplan'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { describe, expect, it } from 'vitest'
import type * as THREE_NS from 'three'

import type { House } from '../src'
import { houseSolids } from '../src/test-area/blocker-solids'
import { houseOf, planOf, THREE } from './helpers/houses'

const shown = (object: THREE_NS.Object3D): boolean => {
  for (let node: THREE_NS.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
  return true
}

/** A house of the catalogue in a world of its own, with the view set before it enters it. */
function standing(template: string, view: { floor?: number; cut?: boolean; lot?: boolean }) {
  const { house } = houseOf(planOf(template, 1), {}, { quality: 'game', terrain: false })
  const world = createDestruction({ seed: 1 })
  house.group.updateMatrixWorld(true)
  house.show(view)
  house.destruction.activate(world)
  return { house, world }
}

/** Whether something shown draws the part: a mesh of its own, or the meshes of what draws a part that has none (a pillar in the plaster). */
function drawn(house: House, id: string): boolean {
  const own = house.structure.meshesOf(id)
  if (own.length > 0) return own.some((item) => shown((item.obj ?? item.mesh)!))
  const hosts = house.destruction.breach.hosts(id)
  // buried or cast in (a footing, a pipe in a wall): no ray above the ground meets it before what covers it
  return hosts.length === 0 || hosts.some((host) => drawn(house, host))
}

/** The parts that rays level with the ground, from every side of the house, meet first. */
function partsMet(house: House, world: ReturnType<typeof createDestruction>): Set<string> {
  const box = new THREE.Box3().setFromObject(house.group)
  const [x0, x1, z0, z1] = [box.min.x - 30, box.max.x + 30, box.min.z - 30, box.max.z + 30]
  const met = new Set<string>()
  const cast = (from: [number, number, number], to: [number, number, number]): void => {
    const hit = world.raycast(from, to, 200)
    if (hit) met.add(hit.part)
  }
  for (const y of [0.6, 1.4, 2.5, 3.5, 6, 7]) {
    for (let x = x0; x <= x1; x += 0.7) {
      cast([x, y, z0], [0, 0, 1])
      cast([x, y, z1], [0, 0, -1])
    }
    for (let z = z0; z <= z1; z += 0.7) {
      cast([x0, y, z], [1, 0, 0])
      cast([x1, y, z], [-1, 0, 0])
    }
  }
  return met
}

const VIEWS = { 'lot off': { lot: false }, 'roof off': { cut: true, lot: false }, 'ground floor only': { floor: 0, lot: false }, 'all shown': { lot: true } } as const

/**
 * Known debt, it only shrinks: water pipes laid where no wall stands (`utilities/water.ts`, the `run_wall_*` runs). Their meshes stay hidden until a hole reaches them,
 * but nothing covers them, so a ray meets them in the open air.
 */
const BARE_PIPES_UPSTAIRS = ['mid_modern_townhouse pipe:run_wall_powder_room_0:5', 'townhouse pipe:run_wall_laundry_0:2', 'townhouse pipe:run_wall_powder_room_0:5']
const BARE_PIPES_OUTSIDE = ['townhouse pipe:run_wall_backyard_outside:4', 'townhouse pipe:run_wall_backyard_outside:5']
const KNOWN_DEBT: Record<keyof typeof VIEWS, readonly string[]> = {
  'lot off': BARE_PIPES_OUTSIDE,
  'roof off': BARE_PIPES_OUTSIDE,
  'ground floor only': [...BARE_PIPES_UPSTAIRS, ...BARE_PIPES_OUTSIDE].sort(),
  'all shown': BARE_PIPES_OUTSIDE,
}

// registered while the file is collected: there is one case for each template
planOf('single_storey_a', 1)
registerRural(engine)
registerPostApocalyptic(engine)

// a tower (5 floors and up) is the same storey again: left out for the time it takes
const templates = (): string[] => {
  return engine.listTemplates().filter((t) => (t.floorRange?.[0] ?? 1) < 5).map((t) => t.id)
}

describe('nothing invisible collides: what a ray hits is drawn, in every house of the catalogue', () => {
  // one case per view and house: a whole view in one case held the worker's event loop past its 60 s RPC timeout
  for (const [name, view] of Object.entries(VIEWS)) {
    it.each(templates())(`${name}: %s`, (template) => {
      const { house, world } = standing(template, view)
      const unseen = [...partsMet(house, world)].filter((id) => !drawn(house, id)).map((id) => `${template} ${id}`)
      house.dispose()
      expect(unseen.sort()).toEqual(KNOWN_DEBT[name as keyof typeof VIEWS].filter((entry) => entry.startsWith(`${template} `)))
    }, 600000)
  }

  it('every known debt names a house that is checked', () => {
    const checked = new Set(templates())
    expect(Object.values(KNOWN_DEBT).flat().filter((entry) => !checked.has(entry.split(' ')[0]!))).toEqual([])
  })

  it('what is left out leaves nothing hanging: the house with the lot off stands as built', () => {
    for (const template of ['single_storey_a', 'townhouse']) {
      const { house, world } = standing(template, { lot: false })
      const events: string[] = []
      world.on('*', (event) => events.push(event.type))
      for (let k = 0; k < 90; k++) world.update(1 / 30)
      expect(events.filter((type) => type === 'detach' || type === 'collapse' || type === 'fracture'), template).toEqual([])
      house.dispose()
    }
  })

  it('the lot comes back with its parts when it is shown again', () => {
    const { house, world } = standing('single_storey_a', { lot: false })
    const poles = (): number => world.state(house.destruction.id!)!.parts.filter((part) => part.id.startsWith('pole:')).length
    expect(poles()).toBe(0)
    house.show({ lot: true })
    expect(poles()).toBeGreaterThan(0)
    house.show({ lot: false })
    expect(poles()).toBe(0)
    house.dispose()
  })
})

describe('the walking body is stopped only by what is shown', () => {
  it('a floor the view hides stops nobody', () => {
    const { house } = standing('townhouse', { floor: 0, lot: false })
    const upstairs = houseSolids(THREE, house, false).filter((solid) => /^(wall|furniture):/.test(solid.key ?? '') && house.colliders[Number(solid.key!.split(':')[1])]!.f > 0)
    expect(upstairs).toEqual([])
    house.show({ floor: -1 })
    expect(houseSolids(THREE, house, false).some((solid) => house.colliders[Number(solid.key!.split(':')[1])]?.f === 1)).toBe(true)
    house.dispose()
  })
})

describe('a wall the destruction cut lets the walking body through its hole', () => {
  /** The solids of walls that cross the span `from`..`to` along the wall of `piece`, at the height of a walking body. */
  const across = (house: House, piece: string, from: number, to: number): string[] => {
    const collider = house.colliders.find((c) => 'piece' in c && c.piece === piece) as unknown as { x0: number; z0: number; x1: number; z1: number }
    const alongX = collider.x1 - collider.x0 > collider.z1 - collider.z0
    const at = house.colliders.indexOf(collider as unknown as House['colliders'][number])
    const box = new THREE.Box3()
    const [a, b] = alongX ? [collider.x0 + from, collider.x0 + to] : [collider.z0 + from, collider.z0 + to]
    const gap = alongX ? new THREE.Box3(new THREE.Vector3(a, 0.5, collider.z0), new THREE.Vector3(b, 1.7, collider.z1)) : new THREE.Box3(new THREE.Vector3(collider.x0, 0.5, a), new THREE.Vector3(collider.x1, 1.7, b))
    gap.applyMatrix4(house.group.matrixWorld)
    return houseSolids(THREE, house, false)
      .filter((solid) => solid.key === `wall:${at}` || solid.key!.startsWith(`wall:${at}:`))
      .filter((solid) => box.setFromCenterAndSize(new THREE.Vector3(...solid.center), new THREE.Vector3(...solid.half).multiplyScalar(2)).intersectsBox(gap))
      .map((solid) => solid.key!)
  }

  it('the whole wall stops it; after the wall is breached to the floor no box crosses the hole', () => {
    const { house, world } = standing('single_storey_a', { lot: false })
    const side = house.colliders.find((c) => 'piece' in c && c.piece === 'wall_0_7') as unknown as { x0: number; z0: number; x1: number; z1: number }
    expect(across(house, 'wall_0_7', 1.6, 2.2).length).toBeGreaterThan(0)
    // laid again by a change of what is shown, the house still takes damage and cuts its walls
    house.show({ lot: true })
    house.show({ lot: false })
    const outward = side.x1 - side.x0 > side.z1 - side.z0
    for (const along of [1.5, 1.9, 2.3]) for (const y of [0.3, 1, 1.7]) {
      const local = outward ? new THREE.Vector3(side.x0 + along, y, side.z0 - 0.05) : new THREE.Vector3(side.x0 - 0.05, y, side.z0 + along)
      const at = house.group.localToWorld(local)
      world.explode([at.x, at.y, at.z], 400000, 3, 'test')
    }
    for (let k = 0; k < 30; k++) world.update(1 / 30)
    expect(across(house, 'wall_0_7', 1.6, 2.2)).toEqual([])
    house.dispose()
  })
})
