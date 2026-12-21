import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import { wearSlotsOf } from '@adatechnology/game-items'

import { createPlayerAvatar, type OutfitSlot } from '../src'
import { TUCK_CLEARANCE } from '../src/player/outfit-tuck'
import { sweptOver } from './helpers/full-sweep'

/**
 * What is worn never goes through the body or through what else is worn, for the whole catalogue: the hair stays under every head covering, the arms of every pair of
 * glasses stay off every head, every shoe stays inside every trouser leg. Measured on the drawn triangles: a ray from the middle of the part through each point.
 * Mode: a push (CI) measures ONE head (seed 4242, the man of the middle) with every hair style and every catalogue item; the daily run (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`)
 * measures every head, same assertions (tests/helpers/full-sweep.ts).
 */

type Avatar = ReturnType<typeof createPlayerAvatar>
type Row = (typeof GOODS_ITEMS)[number]

const HAIR = 0x2a1e16
const HAIR_STYLES = ['short', 'bun', 'long', 'buzz', 'bald', 'afro'] as const
/** Bodies with different heads: the drawn head width and height come from the seed, and the woman's head is smaller. */
const ALL_HEADS = [{ seed: 4242 }, { seed: 7, fem: true }, { seed: 91 }] as const
const HEADS = sweptOver(ALL_HEADS, [ALL_HEADS[0]])
/** Every head with every hair style, then with the hair styles the crown is measured under: the cases of the hair sweeps, one `it` each. */
const HEAD_STYLES = HEADS.flatMap((head) => HAIR_STYLES.map((style) => ({ head, style })))
const CROWN_HEAD_STYLES = HEADS.flatMap((head) => (['short', 'bun', 'afro'] as const).map((style) => ({ head, style })))
/** How far past a surface a point may be before it counts (m): the float error of the drawn triangles. */
const TOLERANCE = 0.0005

const covering = (slot: OutfitSlot): Row[] => GOODS_ITEMS.filter((item) => (wearSlotsOf(item as never) as readonly string[]).includes(slot))
const modelOf = (item: Row): THREE.Object3D => buildItem(THREE, item as never).root
/** The item as the room puts it on: its own model when it covers one part, the body's shape in its colour otherwise. */
const wear = (avatar: Avatar, item: Row): void => {
  const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
  avatar.outfit.wear({ id: item.id, slots, color: 0x808080, ...(slots.length === 1 ? { model: modelOf(item) } : {}), ...(item.protection?.fit ? { fit: item.protection.fit } : {}) })
  avatar.root.updateMatrixWorld(true)
}
const body = (spec: Record<string, unknown>): Avatar => {
  const avatar = createPlayerAvatar(THREE, { spec: { hair: HAIR.toString(16), ...spec } })
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const headOf = (avatar: Avatar): THREE.Object3D => (avatar.rig.headG as unknown as THREE.Object3D).children[0]!

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
  return meshes
}
/** The triangles of a mesh in the space of `space`, only those of the geometry group `group` when given. */
const trianglesOf = (mesh: THREE.Mesh, space: THREE.Object3D, group?: number): THREE.Triangle[] => {
  const matrix = space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index
  const range = group === undefined ? { start: 0, count: index ? index.count : positions.count } : mesh.geometry.groups[group]!
  const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
  const triangles: THREE.Triangle[] = []
  for (let corner = range.start; corner + 2 < range.start + range.count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  return triangles
}
/** Every vertex of a mesh, in the space of `space`. */
const verticesOf = (mesh: THREE.Mesh, space: THREE.Object3D): THREE.Vector3[] => {
  const matrix = space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = mesh.geometry.getAttribute('position')
  return Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(matrix))
}
/** Every corner, edge middle and face middle of the triangles. */
const samplesOf = (triangles: readonly THREE.Triangle[]): THREE.Vector3[] =>
  triangles.flatMap(({ a, b, c }) => [a, b, c, a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5), a.clone().add(b).add(c).divideScalar(3)])
/** Where a ray crosses the triangles, nearest first (a ray along a seam is nudged so the seam is not missed). */
const crossings = (origin: THREE.Vector3, direction: THREE.Vector3, triangles: readonly THREE.Triangle[]): number[] => {
  const cast = (along: THREE.Vector3): number[] => {
    const ray = new THREE.Ray(origin, along.clone().normalize())
    const hit = new THREE.Vector3()
    return triangles.flatMap((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? [hit.distanceTo(origin)] : [])).sort((a, b) => a - b)
  }
  // a ray along a seam of the shell (the pole of a turned crown) may slip between its triangles: the nudged ray decides then
  const hits = cast(direction)
  const nudged = cast(direction.clone().normalize().add(new THREE.Vector3(1e-4, 1e-4, 1e-4)))
  return (nudged.at(-1) ?? -Infinity) > (hits.at(-1) ?? -Infinity) ? nudged : hits
}

type Count = { readonly name: string; readonly through: number; readonly of: number; readonly deepest: number }
const report = (counts: readonly Count[]): string =>
  counts.filter((count) => count.through > 0).map((count) => `${count.name}: ${count.through}/${count.of}, ${(count.deepest * 1000).toFixed(1)} mm`).join('\n')

/** The skin of the head (the closed meshes: skull, jaw, ears, nose), not the hair over it nor anything worn. */
const skinOf = (avatar: Avatar): THREE.Mesh[] =>
  meshesUnder(headOf(avatar)).filter((mesh) => mesh.parent === headOf(avatar) && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === 0xb07a52)

describe('hair under a head covering (10.13)', () => {
  // one case per head and hair style (every covering in each): the whole sweep in one case held the worker past vitest's 60 s RPC timeout
  it.each(HEAD_STYLES)('no hair of any style comes out through any covering of the catalogue, on any head: $style on seed $head.seed', ({ head, style }) => {
    const counts: Count[] = []
    for (const item of covering('head')) {
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const hair = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === HAIR && mesh.geometry.type !== 'BoxGeometry')
      const skull = skinOf(avatar).reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      wear(avatar, item)
      const shell = avatar.outfit.partsOf(item.id).filter((part) => part.slot === 'head').flatMap((part) => meshesUnder(part.object)).flatMap((mesh) => trianglesOf(mesh, space))
      let through = 0
      let deepest = 0
      // the hair is measured at its vertices: a pressed hair is split fine enough (3 cm) that between them it follows the covering's curve
      const points = hair.flatMap((mesh) => verticesOf(mesh, space))
      for (const point of points) {
        const out = point.clone().sub(centre)
        const outer = crossings(centre, out, shell).at(-1)
        if (outer === undefined || out.length() <= outer + TOLERANCE) continue
        through++
        deepest = Math.max(deepest, out.length() - outer)
      }
      counts.push({ name: `${style} under ${item.id} (seed ${head.seed})`, through, of: points.length, deepest })
    }
    expect(counts.length).toBe(covering('head').length)
    expect(report(counts), 'hair points outside the covering').toBe('')
  }, 240_000)

  it('runs on every head and hair style', () => {
    expect(HEAD_STYLES).toHaveLength(HEADS.length * HAIR_STYLES.length)
  })
})

/**
 * Hair the crown of an open covering holds stays inside the crown: a ridge or a strap standing on the crown is no room for it. Measured along the ray from the middle of the skull
 * through each hair point against the crown alone (the largest opaque piece of the covering), at its outer face, where that lies out of the skin; hair
 * inside another closed piece of the covering (the thickness of the brim) is hidden by it and does not count. Before, the hair under a hard hat was pressed up to the top of the ridge and stood beside it, above the crown.
 */
describe('hair beside a piece standing on a covering (10.19a)', () => {
  // one test per head, hair and covering (every covering in one test held the worker near the 60 s vitest gives its own RPC on CI)
  const OPEN_COVERINGS = covering('head').filter((candidate) => (wearSlotsOf(candidate as never) as readonly string[]).length === 1 && candidate.protection?.fit !== 'helmet')
  describe.each(CROWN_HEAD_STYLES)('no hair stands out of the crown of an open covering, beside a ridge or a strap on it: $style on seed $head.seed', ({ head, style }) => {
    it.each(OPEN_COVERINGS.map((item) => [item.id, item] as const))('%s', (_id, item) => {
      const counts: Count[] = []
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const hair = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === HAIR && mesh.geometry.type !== 'BoxGeometry')
      const skull = skinOf(avatar).reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      const skin = skinOf(avatar).map((mesh) => trianglesOf(mesh, space))
      wear(avatar, item)
      const opaque = avatar.outfit.partsOf(item.id).filter((part) => part.slot === 'head').flatMap((part) => meshesUnder(part.object)).filter((mesh) => !(mesh.material as THREE.Material).transparent)
      const volumeOf = (mesh: THREE.Mesh): number => new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).toArray().reduce((product, side) => product * side, 1)
      const crownMesh = opaque.reduce((largest, mesh) => (volumeOf(mesh) > volumeOf(largest) ? mesh : largest))
      const crown = trianglesOf(crownMesh, space)
      const others = opaque.filter((mesh) => mesh !== crownMesh).map((mesh) => trianglesOf(mesh, space))
      // hair inside another closed piece (the brim's thickness, the ridge) is hidden by it: what stands out of the crown and is seen counts
      const isHidden = (point: THREE.Vector3): boolean => others.some((piece) => crossings(point, new THREE.Vector3(0.31, 0.83, 0.47), piece).length % 2 === 1)
      let through = 0
      let deepest = 0
      const points = hair.flatMap((mesh) => verticesOf(mesh, space))
      for (const point of points) {
        const out = point.clone().sub(centre)
        const inHead = Math.max(0, ...skin.map((mesh) => crossings(centre, out, mesh).at(-1) ?? 0))
        const face = crossings(centre, out, crown).at(-1)
        if (face === undefined || face <= inHead + TUCK_CLEARANCE || out.length() <= face + TOLERANCE || isHidden(point)) continue
        through++
        deepest = Math.max(deepest, out.length() - face)
      }
      counts.push({ name: `${style} under ${item.id} (seed ${head.seed})`, through, of: points.length, deepest })
      expect(report(counts), 'hair points out of the crown').toBe('')
    }, 240_000)
  })

  it('runs on every head and the short, bun and afro hair', () => {
    expect(CROWN_HEAD_STYLES).toHaveLength(HEADS.length * 3)
  })
})

/** The heads a covering is measured on: the three above and seed 1, whose drawn head is the smallest of the defaults. */
const COVERED_HEADS = sweptOver([{ seed: 1 }, ...ALL_HEADS] as const, [ALL_HEADS[0]])
const COVERED_HEAD_STYLES = COVERED_HEADS.flatMap((head) => HAIR_STYLES.map((style) => ({ head, style })))
const SKIN_HEAD_STYLES = COVERED_HEADS.flatMap((head) => (['short', 'afro'] as const).map((style) => ({ head, style })))

/** How deep a point lies inside the closed skin meshes (skull, jaw, ears, nose; they overlap, so inside any one is inside the head): 0 when outside. */
const depthIn = (point: THREE.Vector3, skin: readonly (readonly THREE.Triangle[])[]): number => {
  const depths = skin.flatMap((mesh) => {
    const ahead = crossings(point, new THREE.Vector3(1, 0, 0), mesh)
    if (ahead.length % 2 === 0) return []
    return [Math.min(ahead[0]!, crossings(point, new THREE.Vector3(-1, 0, 0), mesh)[0] ?? Infinity)]
  })
  return Math.max(0, ...depths)
}

/** How wide the step between pressed and free hair may be (m, twice the 3 mm the cut is split to): across it the hair passes from under the covering to its drawn place, along the surface. */
const STEP_RUN = 0.006
/** How far apart two ends of an edge sit from the middle of the head for the edge to be a step, not a slope (m). */
const STEP_HEIGHT = 0.002

describe('the edge of the hair at a head covering (10.13)', () => {
  it.each(COVERED_HEAD_STYLES)('the hair passes from under any covering of the catalogue to its drawn place along a clean cut, on any hair and head: $style on seed $head.seed', ({ head, style }) => {
    const counts: Count[] = []
    for (const item of covering('head')) {
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const hair = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === HAIR && mesh.geometry.type !== 'BoxGeometry')
      const skull = skinOf(avatar).reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      const skin = skinOf(avatar).map((mesh) => trianglesOf(mesh, space))
      wear(avatar, item)
      const shell = avatar.outfit.partsOf(item.id).filter((part) => part.slot === 'head').flatMap((part) => meshesUnder(part.object)).flatMap((mesh) => trianglesOf(mesh, space))
      const outerOf = (point: THREE.Vector3): number | undefined => crossings(centre, point.clone().sub(centre), shell).at(-1)
      // the step that shows is where hair lying at the clearance under the covering meets hair the covering does not reach
      const isPressed = (point: THREE.Vector3): boolean => Math.abs(point.distanceTo(centre) - ((outerOf(point) ?? Infinity) - TUCK_CLEARANCE)) < 0.0005
      const isFree = (point: THREE.Vector3): boolean => outerOf(point) === undefined
      let steps = 0
      let longest = 0
      let edges = 0
      for (const { a, b, c } of hair.flatMap((mesh) => trianglesOf(mesh, space))) {
        for (const [from, to] of [[a, b], [b, c], [c, a]] as const) {
          edges++
          const height = Math.abs(from.distanceTo(centre) - to.distanceTo(centre))
          const run = Math.sqrt(Math.max(0, from.distanceToSquared(to) - height * height))
          if (run <= STEP_RUN || height <= STEP_HEIGHT) continue
          if (!(isPressed(from) && isFree(to)) && !(isPressed(to) && isFree(from))) continue
          // hair inside the head is never seen
          if (depthIn(from, skin) > 0 || depthIn(to, skin) > 0) continue
          steps++
          longest = Math.max(longest, run)
        }
      }
      counts.push({ name: `${style} at ${item.id} (seed ${head.seed})`, through: steps, of: edges, deepest: longest })
    }
    expect(report(counts), 'steps in the hair wider than 6 mm along the covering (deepest = the widest step)').toBe('')
  }, 240_000)

  it('runs on every covered head and hair style', () => {
    expect(COVERED_HEAD_STYLES).toHaveLength(COVERED_HEADS.length * HAIR_STYLES.length)
  })
})

describe('a head covering on the skin (10.19)', () => {
  it.each(SKIN_HEAD_STYLES)('no skin of any head comes out through any covering of the catalogue, under any hair: $style on seed $head.seed', ({ head, style }) => {
    const counts: Count[] = []
    for (const item of covering('head')) {
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const skin = skinOf(avatar)
      const skull = skin.reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      const points = skin.flatMap((mesh) => verticesOf(mesh, space))
      wear(avatar, item)
      const shell = avatar.outfit.partsOf(item.id).filter((part) => part.slot === 'head').flatMap((part) => meshesUnder(part.object)).flatMap((mesh) => trianglesOf(mesh, space))
      let through = 0
      let deepest = 0
      for (const point of points) {
        const out = point.clone().sub(centre)
        const outer = crossings(centre, out, shell).at(-1)
        if (outer === undefined || out.length() <= outer + TOLERANCE) continue
        through++
        deepest = Math.max(deepest, out.length() - outer)
      }
      counts.push({ name: `${item.id} on ${style} (seed ${head.seed})`, through, of: points.length, deepest })
    }
    expect(counts.length).toBe(covering('head').length)
    expect(report(counts), 'skin points outside the covering').toBe('')
  })

  it('runs on every covered head under short and afro hair', () => {
    expect(SKIN_HEAD_STYLES).toHaveLength(COVERED_HEADS.length * 2)
  })
})

describe('the arms of glasses on the head (10.14)', () => {
  // one test per head (every head in one test held the worker near the 60 s vitest gives its own RPC on CI)
  it.each(HEADS)('no part of any glasses of the catalogue is inside the skin of any head: seed $seed', (head) => {
    const counts: Count[] = []
    for (const item of covering('eyes')) {
      const avatar = body({ ...head })
      const space = headOf(avatar)
      const skin = skinOf(avatar).map((mesh) => trianglesOf(mesh, space))
      wear(avatar, item)
      // measured at the vertices: a fitted piece is split fine enough (8 mm) that between them it follows the head's curve
      const points = avatar.outfit.partsOf(item.id).flatMap((part) => meshesUnder(part.object)).flatMap((mesh) => verticesOf(mesh, space))
      let through = 0
      let deepest = 0
      for (const point of points) {
        // the skin is several closed meshes that overlap (skull, jaw, ears, nose): inside any one of them is inside the head
        const depths = skin.flatMap((mesh) => {
          const ahead = crossings(point, new THREE.Vector3(1, 0, 0), mesh)
          if (ahead.length % 2 === 0) return []
          return [Math.min(ahead[0]!, crossings(point, new THREE.Vector3(-1, 0, 0), mesh)[0] ?? Infinity)]
        })
        const depth = Math.max(0, ...depths)
        if (depth <= TOLERANCE) continue
        through++
        deepest = Math.max(deepest, depth)
      }
      counts.push({ name: `${item.id} (seed ${head.seed})`, through, of: points.length, deepest })
    }
    expect(counts.length).toBeGreaterThanOrEqual(2)
    expect(report(counts), 'glasses points inside the head').toBe('')
  })
})

describe('the shoe inside the trouser leg (10.15)', () => {
  it('no shoe of the catalogue comes out through the leg of any trouser, on either leg', () => {
    const counts: Count[] = []
    const trousers = covering('legs')
    const pairs = covering('feet').flatMap((shoe) => trousers.map((trouser) => ({ shoe, trouser })))
    for (const { shoe, trouser } of pairs) {
      const avatar = body({})
      wear(avatar, trouser)
      if (shoe.id !== trouser.id) wear(avatar, shoe)
      // a shoe that covers the legs too (a suit) takes the trousers off: it is measured against its own legs
      if (!avatar.outfit.worn.includes(trouser.id)) continue
      for (const [index, leg] of avatar.rig.legs.entries()) {
        const shin = leg.kn as unknown as THREE.Object3D
        const shells = avatar.outfit.partsOf(trouser.id).filter((part) => part.slot === 'legs' && part.object.parent === shin && (part.object.userData.source as THREE.Mesh | undefined)?.geometry.type === 'CylinderGeometry')
        const shoes = avatar.outfit.partsOf(shoe.id).filter((part) => part.slot === 'feet' && part.object.parent === shin)
        expect(shells, 'the trouser leg over the shin').toHaveLength(1)
        const shell = shells[0]!.object as THREE.Mesh
        // the side of the leg (the cylinder's first group): its end caps are inside it
        const wall = trianglesOf(shell, shell, 0)
        const top = Math.max(...wall.flatMap((t) => [t.a.y, t.b.y, t.c.y]))
        let through = 0
        let deepest = 0
        let of = 0
        for (const point of shoes.flatMap((part) => meshesUnder(part.object)).flatMap((mesh) => samplesOf(trianglesOf(mesh, shell)))) {
          if (point.y >= top) continue
          const axis = new THREE.Vector3(0, point.y, 0)
          const out = point.clone().sub(axis)
          const outer = crossings(axis, out, wall).at(-1)
          if (outer === undefined) continue
          of++
          if (out.length() <= outer + TOLERANCE) continue
          through++
          deepest = Math.max(deepest, out.length() - outer)
        }
        counts.push({ name: `${shoe.id} in ${trouser.id} (${index === 0 ? 'left' : 'right'})`, through, of, deepest })
      }
    }
    expect(counts.length).toBeGreaterThan(20)
    expect(report(counts), 'shoe points outside the trouser leg').toBe('')
  })
})
