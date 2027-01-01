import type { HostSolid } from '@adatechnology/game-contracts'
import { mergeSpans } from '../destruction/standing-solids.js'
import { standingWall } from '../destruction/standing-wall.js'
import type { BoxCollider, Three } from '../kernel-types.js'
import type { House, HouseFurnitureCollider } from '../types.js'

/** Height of what stands on the lot (a wall of the lot, a gate), m: the colliders carry no height. */
const LOT_HEIGHT = 2
/** Height of the top storey, m (walls are 3 m by default). */
const TOP_STOREY_HEIGHT = 3

const isFurniture = (collider: House['colliders'][number]): collider is HouseFurnitureCollider => collider.type === 'furniture'

const storeyOf = (house: House, floor: number): { readonly base: number; readonly height: number } => {
  if (floor < 0) return { base: house.y0(0), height: LOT_HEIGHT }
  const base = house.y0(floor)
  const next = house.y0(floor + 1)
  return { base, height: Number.isFinite(next) && next > base ? next - base : TOP_STOREY_HEIGHT }
}

/**
 * The colliders the walking player is stopped at in a house, as fixed boxes in the world: its walls, closed doors, lot walls and gates (boxes in the house's plane) and its furniture
 * (turned boxes), each on its own floor, a wall the destruction cut only where it still stands (none where it is gone), and what the lot's pieces set in the ground hold the body by (a pool's floor and walls). An open door has no box, as it has no collider; the walls and gates of the lot only when the lot is drawn (`withLot`): nothing invisible collides.
 */
export function houseSolids(THREE: Three, house: House, withLot: boolean): readonly HostSolid[] {
  house.group.updateWorldMatrix(true, false)
  const matrix = house.group.matrixWorld.elements
  const known = made.get(house)
  // with the kit objects, what its lot's pieces set in the ground stand on (a pool's floor and walls: `House.groundSolids`, none while the lot is hidden)
  const kit = [...kitSolids(THREE, house), ...(withLot ? (house.groundSolids?.() ?? []) : [])]
  const cuts = house.colliders.map((c) => cutOf(house, c))
  if (known && known.withLot === withLot && known.cuts.every((v, k) => v === cuts[k]) && known.matrix.every((v, k) => v === matrix[k]) && known.offs.length === house.colliders.length && house.colliders.every((c, k) => c.off === known.offs[k])) return kit.length ? [...known.list, ...kit] : known.list
  const list = measure(THREE, house, withLot)
  made.set(house, { withLot, cuts, matrix: [...matrix], offs: house.colliders.map((c) => c.off), list })
  return kit.length ? [...list, ...kit] : list
}

/** The kit objects that collide by their own colliders (a shower stall: its glass, its door while shut), where those are now: an open door of the kit is no box. */
function kitSolids(THREE: Three, house: House): HostSolid[] {
  const colliders = house.interactives?.solidColliders() ?? []
  if (colliders.length === 0) return []
  const turn = house.group.getWorldQuaternion(new THREE.Quaternion())
  const at = new THREE.Vector3()
  return colliders.map((k, index) => {
    const q = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.ry))
    house.group.localToWorld(at.set(k.cx, (k.y0 + k.y1) / 2, k.cz))
    return { center: [at.x, at.y, at.z], half: [k.hw, (k.y1 - k.y0) / 2, k.hd], rotation: [q.x, q.y, q.z, q.w], key: `kit:${k.object}:${k.id}:${index}` }
  })
}

/** The group each floor is drawn in, found once: looked for by name through the whole house for every collider, every step, it cost more than all the rest of the boxes. */
const floors = new WeakMap<House, Map<number, ReturnType<House['house']['getObjectByName']>>>()

function floorGroup(house: House, floor: number): ReturnType<House['house']['getObjectByName']> {
  const known = floors.get(house) ?? new Map<number, ReturnType<House['house']['getObjectByName']>>()
  floors.set(house, known)
  const group = known.get(floor) ?? house.house.getObjectByName(`f${floor}`)
  known.set(floor, group)
  return group
}

/** What changed of a collider beyond its `off`: its floor not shown, or what the destruction left of its wall (the same list of units until it is cut again, or gone). */
function cutOf(house: House, collider: House['colliders'][number]): unknown {
  if (collider.f >= 0 && floorGroup(house, collider.f)?.visible === false) return 'unshown'
  if (isFurniture(collider)) return undefined
  const left = standingWall({ house, piece: (collider as BoxCollider).piece })
  return typeof left === 'string' ? left : left.spans
}

/** The boxes last made of a house, with what they were made at: asked every step, they are measured again only when the house moved, a door opened or closed, or a wall was cut. */
const made = new WeakMap<House, { readonly withLot: boolean; readonly cuts: readonly unknown[]; readonly matrix: readonly number[]; readonly offs: ReadonlyArray<boolean | undefined>; readonly list: readonly HostSolid[] }>()

function measure(THREE: Three, house: House, withLot: boolean): HostSolid[] {
  const turn = house.group.getWorldQuaternion(new THREE.Quaternion())
  const at = new THREE.Vector3()
  const out: HostSolid[] = []
  house.colliders.forEach((collider, index) => {
    if (collider.off || (collider.f < 0 && !withLot) || cutOf(house, collider) === 'unshown') return
    const { base, height } = storeyOf(house, collider.f)
    if (isFurniture(collider)) {
      const { cx, cz, hw, hd, s, c } = collider.obb
      const high = Math.min(collider.h ?? height, height)
      const q = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s, c)))
      house.group.localToWorld(at.set(cx, base + high / 2, cz))
      out.push({ center: [at.x, at.y, at.z], half: [hw, high / 2, hd], rotation: [q.x, q.y, q.z, q.w], key: `furniture:${index}` })
      return
    }
    const box = collider as BoxCollider
    const push = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, key: string): void => {
      house.group.localToWorld(at.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
      out.push({ center: [at.x, at.y, at.z], half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rotation: [turn.x, turn.y, turn.z, turn.w], key })
    }
    const left = standingWall({ house, piece: box.piece })
    if (left === 'gone') return
    if (left === 'whole') {
      push(box.x0, box.z0, box.x1, box.z1, base, base + height, `${collider.type}:${index}`)
      return
    }
    // the spans are in the space of the plan, inside `house.house`, which sits in `house.group` as its matrix says
    const [s0, s1] = left.axes.along === 0 ? [box.x0, box.x1] : [box.z0, box.z1]
    mergeSpans(left.spans).forEach((span, part) => {
      const a = Math.max(s0, left.start + span.a)
      const b = Math.min(s1, left.start + span.b)
      if (b <= a) return
      const key = `${collider.type}:${index}:${part}`
      if (left.axes.along === 0) push(a, box.z0, b, box.z1, span.y0, span.y1, key)
      else push(box.x0, a, box.x1, b, span.y0, span.y1, key)
    })
  })
  return out
}
