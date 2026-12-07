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
  it('shows the pressed hair below the rim and keeps what was there, for every style under every open covering', () => {
    const low: string[] = []
    let measured = 0
    for (const head of HEADS) {
      for (const style of STYLES) {
        for (const item of openCoverings) {
          const bare = body({ ...head, hs: style })
          const worn = body({ ...head, hs: style })
          const slots = wearSlotsOf(item as never) as readonly OutfitSlot[]
          worn.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, ...(slots.length === 1 ? { model: buildItem(THREE, item as never).root } : {}) })
          worn.root.updateMatrixWorld(true)
          const parts = worn.outfit.partsOf(`${item.id}_1`).filter((part) => part.slot === 'head')
          const space = headOf(worn)
          const rim = Math.min(...parts.flatMap((part) => { const box = new THREE.Box3().setFromObject(part.object).applyMatrix4(space.matrixWorld.clone().invert()); return [box.min.y] }))
          measured += 1
          const bareBelow = areaBelow(hairTriangles(bare), rim)
          const bareTotal = areaBelow(hairTriangles(bare), Infinity)
          const wornBelow = areaBelow(hairTriangles(worn), rim)
          if (wornBelow < bareBelow * LEAST_KEPT_SHARE) low.push(`${style} under ${item.id} (seed ${head.seed}): kept ${((wornBelow / bareBelow) * 100).toFixed(1)}% of what was below the rim`)
          if (style === 'afro' && wornBelow < bareTotal * LEAST_PUSHED_SHARE) low.push(`${style} under ${item.id} (seed ${head.seed}): ${((wornBelow / bareTotal) * 100).toFixed(1)}% of the hair below the rim`)
        }
      }
    }
    expect(measured).toBe(HEADS.length * STYLES.length * openCoverings.length)
    expect(low.join('\n'), 'hair below the rim, share kept').toBe('')
  }, 600_000)
})
