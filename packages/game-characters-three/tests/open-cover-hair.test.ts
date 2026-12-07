import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import { wearSlotsOf } from '@adatechnology/game-items'

import { createPlayerAvatar, type OutfitSlot } from '../src'

/**
 * An open covering (cap, hard hat, hat) presses the hair its crown meets down and out: the hair that comes out under its rim is still seen. Measured as the area of hair
 * below the rim, as a share of the area the same hair has below that height with nothing on the head, and never through the crown nor the brim.
 */

const HAIR = 0x2a1e16
const STYLES = ['afro', 'bun', 'long', 'short'] as const
const HEADS = [{ seed: 1 }, { seed: 4242 }, { seed: 7, fem: true }] as const
/** Every head with every hair style: the cases of the hair-below-the-rim sweep, one `it` each. */
const HEAD_STYLES = HEADS.flatMap((head) => STYLES.map((style) => ({ head, style })))
/** How much of the hair is seen below the rim, as a share of the bare hair's whole area, for hair wider than the crown (the afro lies wholly above the rim, so none was seen before). */
const LEAST_PUSHED_SHARE = 0.05
/** What every style keeps of the area it already had below the rim. */
const LEAST_KEPT_SHARE = 0.95

const openCoverings = GOODS_ITEMS.filter((item) => (wearSlotsOf(item as never) as readonly string[]).includes('head') && item.protection?.fit !== 'helmet')
const headOf = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Object3D => (avatar.rig.headG as unknown as THREE.Object3D).children[0]!
const body = (spec: Record<string, unknown>): ReturnType<typeof createPlayerAvatar> => {
  const avatar = createPlayerAvatar(THREE, { spec: { hair: HAIR.toString(16), ...spec } })
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const hairTriangles = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Triangle[] => {
  const space = headOf(avatar)
  const inverse = space.matrixWorld.clone().invert()
  const triangles: THREE.Triangle[] = []
  space.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || mesh.parent !== space || (mesh.material as THREE.MeshLambertMaterial).color?.getHex() !== HAIR || mesh.geometry.type === 'BoxGeometry') return
    const matrix = inverse.clone().multiply(mesh.matrixWorld)
    const positions = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const count = index ? index.count : positions.count
    const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
    for (let corner = 0; corner + 2 < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  })
  return triangles
}
const areaBelow = (triangles: readonly THREE.Triangle[], height: number): number =>
  triangles.filter((triangle) => Math.max(triangle.a.y, triangle.b.y, triangle.c.y) < height).reduce((sum, triangle) => sum + triangle.getArea(), 0)

describe('every head covering of the catalogue is drawn on the head', () => {
  it('has a finite box at least as wide as a head', () => {
    const wrong: string[] = []
    for (const item of GOODS_ITEMS.filter((candidate) => (wearSlotsOf(candidate as never) as readonly string[]).includes('head'))) {
      const avatar = body({ seed: 4242, hs: 'short' })
      const space = headOf(avatar)
      const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
      avatar.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, ...(slots.length === 1 ? { model: buildItem(THREE, item as never).root } : {}) })
      avatar.root.updateMatrixWorld(true)
      const box = new THREE.Box3()
      for (const part of avatar.outfit.partsOf(`${item.id}_1`).filter((candidate) => candidate.slot === 'head')) box.expandByObject(part.object)
      const local = box.clone().applyMatrix4(space.matrixWorld.clone().invert())
      const size = local.getSize(new THREE.Vector3())
      if (![...local.min.toArray(), ...local.max.toArray()].every(Number.isFinite) || size.x < 0.15) wrong.push(`${item.id}: box ${local.min.toArray().map((n) => n.toFixed(3))} .. ${local.max.toArray().map((n) => n.toFixed(3))}`)
    }
    expect(wrong.join('\n')).toBe('')
  })
})

/**
 * How much wider a covering may be drawn on an afro than on short hair (m): a hat is sized to the head and the hair layer its crown holds (a short cap's), the rest of the hair is
 * pressed under it. As drawn before, the afro made every open covering 13-16 cm wider.
 */
const MOST_WIDER_ON_AFRO = 0.03

describe('a head covering is sized to the head, not to the hair (10.19a)', () => {
  it('is as wide on an afro as on short hair, for every head covering of the catalogue', () => {
    const wide: string[] = []
    const widthOn = (item: (typeof GOODS_ITEMS)[number], style: string): number => {
      const avatar = body({ seed: 4242, hs: style })
      const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
      avatar.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, ...(slots.length === 1 ? { model: buildItem(THREE, item as never).root } : {}), ...(item.protection?.fit ? { fit: item.protection.fit } : {}) })
      avatar.root.updateMatrixWorld(true)
      const inverse = headOf(avatar).matrixWorld.clone().invert()
      const box = new THREE.Box3()
      for (const part of avatar.outfit.partsOf(`${item.id}_1`).filter((candidate) => candidate.slot === 'head')) {
        part.object.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const positions = mesh.geometry.getAttribute('position')
          const matrix = inverse.clone().multiply(mesh.matrixWorld)
          for (let index = 0; index < positions.count; index++) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(matrix))
        })
      }
      return box.max.x - box.min.x
    }
    for (const item of GOODS_ITEMS.filter((candidate) => (wearSlotsOf(candidate as never) as readonly string[]).includes('head'))) {
      const short = widthOn(item, 'short')
      const afro = widthOn(item, 'afro')
      if (afro - short > MOST_WIDER_ON_AFRO) wide.push(`${item.id}: ${(short * 100).toFixed(1)} cm on short hair, ${(afro * 100).toFixed(1)} cm on an afro`)
    }
    expect(wide.join('\n')).toBe('')
  })
})

describe('the hair under an open covering comes out below its rim (10.19a)', () => {
  // one case per head and hair style (every open covering in each): the whole sweep in one case held the worker past vitest's 60 s RPC timeout
  it.each(HEAD_STYLES)('shows the pressed hair below the rim and keeps what was there, for every style under every open covering: $style on seed $head.seed', ({ head, style }) => {
    const low: string[] = []
    let measured = 0
    for (const item of openCoverings) {
      const bare = body({ ...head, hs: style })
      const worn = body({ ...head, hs: style })
      const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
      worn.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, ...(slots.length === 1 ? { model: buildItem(THREE, item as never).root } : {}) })
      worn.root.updateMatrixWorld(true)
      // the rim is the covering's lowest vertex in the head's space (a box of the covering turned with the head would sit 2 cm under it)
      const rim = Math.min(...coverTriangles(worn, `${item.id}_1`).flatMap((triangle) => [triangle.a.y, triangle.b.y, triangle.c.y]))
      measured += 1
      const bareBelow = areaBelow(hairTriangles(bare), rim)
      const bareTotal = areaBelow(hairTriangles(bare), Infinity)
      const wornBelow = areaBelow(hairTriangles(worn), rim)
      if (wornBelow < bareBelow * LEAST_KEPT_SHARE) low.push(`${style} under ${item.id} (seed ${head.seed}): kept ${((wornBelow / bareBelow) * 100).toFixed(1)}% of what was below the rim`)
      if (style === 'afro' && wornBelow < bareTotal * LEAST_PUSHED_SHARE) low.push(`${style} under ${item.id} (seed ${head.seed}): ${((wornBelow / bareTotal) * 100).toFixed(1)}% of the hair below the rim`)
    }
    expect(measured).toBe(openCoverings.length)
    expect(low.join('\n'), 'hair below the rim, share kept').toBe('')
  }, 600_000)

  it('runs on every head and hair style', () => {
    expect(HEAD_STYLES).toHaveLength(HEADS.length * STYLES.length)
  })
})

/**
 * Hair the covering lets down (the afro, drawn wholly above the rim) is gathered against the head below the rim, never spread out as a plate: every point more than `UNDER_RIM` below
 * the rim (under a brim too) stands no farther off the skin than `GATHERED_SHARE` of what the bare afro stands at its thickest, and past the covering (no part of it above the hair) the faces
 * looking straight down add up to no more than `MOST_FLAT_UNDERSIDE`. Before, the cap left the afro's lower band 14 cm out behind the neck and the hard hat spread it 14 cm along
 * its brim.
 */
const GATHERED_SHARE = 0.3
const MOST_FLAT_UNDERSIDE = 0.001
const FLAT = 0.9
/** Below the rim by this much (m): the hair at the rim's own height is what the crown holds at its edge. */
const UNDER_RIM = 0.005

const skinTriangles = (avatar: ReturnType<typeof createPlayerAvatar>): THREE.Triangle[] => {
  const space = headOf(avatar)
  const inverse = space.matrixWorld.clone().invert()
  return space.children.filter((object) => (object as THREE.Mesh).isMesh && ((object as THREE.Mesh).material as THREE.MeshLambertMaterial).color?.getHex() === 0xb07a52).flatMap((object) => {
    const mesh = object as THREE.Mesh
    const matrix = inverse.clone().multiply(mesh.matrixWorld)
    const positions = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.index
    const count = index ? index.count : positions.count
    const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
    return Array.from({ length: Math.floor(count / 3) }, (_, triangle) => new THREE.Triangle(at(triangle * 3), at(triangle * 3 + 1), at(triangle * 3 + 2)))
  })
}
const offSkin = (point: THREE.Vector3, skin: readonly THREE.Triangle[]): number => {
  const nearest = new THREE.Vector3()
  return Math.min(...skin.map((triangle) => triangle.closestPointToPoint(point, nearest).distanceTo(point)))
}
/** The covering's triangles in the head's space, every vertex as drawn (the lowest of them is the real rim, not a box turned with the head). */
const coverTriangles = (avatar: ReturnType<typeof createPlayerAvatar>, id: string): THREE.Triangle[] => {
  const inverse = headOf(avatar).matrixWorld.clone().invert()
  const triangles: THREE.Triangle[] = []
  for (const part of avatar.outfit.partsOf(id).filter((candidate) => candidate.slot === 'head')) {
    part.object.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const matrix = inverse.clone().multiply(mesh.matrixWorld)
      const positions = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.index
      const count = index ? index.count : positions.count
      const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
      for (let corner = 0; corner + 2 < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
    })
  }
  return triangles
}
const isUnder = (point: THREE.Vector3, cover: readonly THREE.Triangle[]): boolean => {
  const ray = new THREE.Ray(point, new THREE.Vector3(0, 1, 0))
  const hit = new THREE.Vector3()
  return cover.some((triangle) => ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, hit) !== null)
}

describe('an afro let down under an open covering is gathered against the head (10.19a)', () => {
  it('stands close to the head below the rim, under a brim too, with no flat underside past the covering', () => {
    const wrong: string[] = []
    for (const head of HEADS) {
      const bare = body({ ...head, hs: 'afro' })
      const bareSkin = skinTriangles(bare)
      const thickest = Math.max(...hairTriangles(bare).flatMap((triangle) => [triangle.a, triangle.b, triangle.c]).map((point) => offSkin(point, bareSkin)))
      for (const item of openCoverings) {
        const worn = body({ ...head, hs: 'afro' })
        const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
        worn.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, ...(slots.length === 1 ? { model: buildItem(THREE, item as never).root } : {}) })
        worn.root.updateMatrixWorld(true)
        const cover = coverTriangles(worn, `${item.id}_1`)
        const rim = Math.min(...cover.flatMap((triangle) => [triangle.a.y, triangle.b.y, triangle.c.y]))
        const skin = skinTriangles(worn)
        const below = hairTriangles(worn).filter((triangle) => Math.max(triangle.a.y, triangle.b.y, triangle.c.y) < rim - UNDER_RIM)
        const past = below.filter((triangle) => !isUnder(triangle.getMidpoint(new THREE.Vector3()), cover))
        const farthest = Math.max(0, ...below.flatMap((triangle) => [triangle.a, triangle.b, triangle.c]).map((point) => offSkin(point, skin)))
        const flat = past.filter((triangle) => Math.abs(triangle.getNormal(new THREE.Vector3()).y) > FLAT).reduce((sum, triangle) => sum + triangle.getArea(), 0)
        const name = `afro under ${item.id} (seed ${head.seed})`
        if (farthest > thickest * GATHERED_SHARE) wrong.push(`${name}: ${(farthest * 100).toFixed(1)} cm off the skin below the rim, most ${(thickest * GATHERED_SHARE * 100).toFixed(1)} cm`)
        if (flat > MOST_FLAT_UNDERSIDE) wrong.push(`${name}: ${(flat * 1e4).toFixed(0)} cm2 of flat hair below the rim`)
      }
    }
    expect(wrong.join('\n')).toBe('')
  }, 600_000)
})
