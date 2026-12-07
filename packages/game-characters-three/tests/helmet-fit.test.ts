import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'
import { WEAR_CLIP_SLOTS, wearSlotsOf } from '@adatechnology/game-items'

import { createPlayerAvatar, type OutfitSlot } from '../src'

/**
 * A closed helmet (an item whose `protection.fit` is `helmet`) is a shell around the whole head with no brim: the hair under it, of any style, is inside the shell. Worn the way
 * the room puts it on: the item's own model, the slots of its wear clip joined to those of the item, the fit the item declares.
 */

type Avatar = ReturnType<typeof createPlayerAvatar>

const HAIR = 0x2a1e16
const HAIR_STYLES = ['short', 'bun', 'long', 'buzz', 'bald', 'afro'] as const
const HEADS = [{ seed: 1 }, { seed: 4242 }, { seed: 7, fem: true }, { seed: 91 }] as const
const TOLERANCE = 0.0005
/** How far past the head the shell of a helmet may reach (m): the ease it is drawn with plus what holding the nose and ears pushes it. */
const MOST_PAST_HEAD = 0.1

const helmets = GOODS_ITEMS.filter((item) => item.protection?.fit === 'helmet')
/** Every head with every hair style: the cases the hair and head sweeps run, one `it` each. */
const HEAD_STYLES = HEADS.flatMap((head) => HAIR_STYLES.map((style) => ({ head, style })))

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
  return meshes
}
const trianglesOf = (mesh: THREE.Mesh, space: THREE.Object3D): THREE.Triangle[] => {
  const matrix = space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index
  const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
  const count = index ? index.count : positions.count
  const triangles: THREE.Triangle[] = []
  for (let corner = 0; corner + 2 < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  return triangles
}
const samplesOf = (triangles: readonly THREE.Triangle[]): THREE.Vector3[] =>
  triangles.flatMap(({ a, b, c }) => [a, b, c, a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5), a.clone().add(b).add(c).divideScalar(3)])
const farthestCrossing = (origin: THREE.Vector3, direction: THREE.Vector3, triangles: readonly THREE.Triangle[]): number | undefined => {
  const cast = (along: THREE.Vector3): number[] => {
    const ray = new THREE.Ray(origin, along.clone().normalize())
    const hit = new THREE.Vector3()
    return triangles.flatMap((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? [hit.distanceTo(origin)] : [])).sort((a, b) => a - b)
  }
  const straight = cast(direction).at(-1)
  const nudged = cast(direction.clone().normalize().add(new THREE.Vector3(1e-4, 1e-4, 1e-4))).at(-1)
  return Math.max(straight ?? -Infinity, nudged ?? -Infinity) === -Infinity ? undefined : Math.max(straight ?? -Infinity, nudged ?? -Infinity)
}

const headOf = (avatar: Avatar): THREE.Object3D => (avatar.rig.headG as unknown as THREE.Object3D).children[0]!
const body = (spec: Record<string, unknown>): Avatar => {
  const avatar = createPlayerAvatar(THREE, { spec: { hair: HAIR.toString(16), ...spec } })
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const wearAsTheRoom = (avatar: Avatar, item: (typeof helmets)[number]): void => {
  const slots = [...new Set([...WEAR_CLIP_SLOTS.wear_head, ...wearSlotsOf(item as never)])] as OutfitSlot[]
  avatar.outfit.wear({ id: `${item.id}_1`, slots, color: 0x808080, model: buildItem(THREE, item as never).root, fit: item.protection?.fit })
  avatar.root.updateMatrixWorld(true)
}

describe('a closed helmet holds the whole head, the way the room wears it', () => {
  it('the catalogue declares at least one closed helmet by data', () => {
    expect(helmets.length).toBeGreaterThan(0)
  })

  // one case per head and hair style (every helmet in each): a case of the whole sweep held the worker past vitest's 60 s RPC timeout
  it.each(HEAD_STYLES)('no hair of any style is outside the solid shell (not only under the visor pane), on any head: $style on seed $head.seed', ({ head, style }) => {
    const through: string[] = []
    let measured = 0
    for (const item of helmets) {
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const hair = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === HAIR && mesh.geometry.type !== 'BoxGeometry')
      const skull = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === 0xb07a52).reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      wearAsTheRoom(avatar, item)
      const shell = avatar.outfit.partsOf(`${item.id}_1`).filter((part) => part.slot === 'head').flatMap((part) => meshesUnder(part.object)).filter((mesh) => (mesh.material as THREE.Material).userData.tag !== 'glass').flatMap((mesh) => trianglesOf(mesh, space))
      expect(shell.length).toBeGreaterThan(0)
      const samples = hair.flatMap((mesh) => samplesOf(trianglesOf(mesh, space)))
      measured += 1
      let outside = 0
      let deepest = 0
      for (const sample of samples) {
        const out = sample.clone().sub(centre)
        const outer = farthestCrossing(centre, out, shell)
        if (outer === undefined || out.length() <= outer + TOLERANCE) continue
        outside += 1
        deepest = Math.max(deepest, out.length() - outer)
      }
      if (outside > 0) through.push(`${style} under ${item.id} (seed ${head.seed}): ${outside}/${samples.length}, ${(deepest * 1000).toFixed(1)} mm`)
    }
    expect(measured).toBe(helmets.length)
    expect(through.join('\n'), 'hair samples outside the helmet').toBe('')
  }, 600_000)

  it('covers every head and hair style with the cases above and below', () => {
    expect(HEAD_STYLES).toHaveLength(HEADS.length * HAIR_STYLES.length)
  })

  it.each(HEAD_STYLES)('every part of the head, hair or skin or face, stays inside the shell, and the decals lie on it: $style on seed $head.seed', ({ head, style }) => {
    const out: string[] = []
    for (const item of helmets) {
      const avatar = body({ ...head, hs: style })
      const space = headOf(avatar)
      const before = new Set<THREE.Object3D>()
      space.traverse((object) => before.add(object))
      const skull = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === 0xb07a52).reduce((largest, mesh) => ((mesh.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) > ((largest.geometry as THREE.SphereGeometry).parameters?.radius ?? 0) ? mesh : largest)
      const centre = skull.position.clone()
      wearAsTheRoom(avatar, item)
      const worn = avatar.outfit.partsOf(`${item.id}_1`).flatMap((part) => meshesUnder(part.object))
      const solid = worn.filter((mesh) => (mesh.material as THREE.Material).userData.tag !== 'glass')
      const shell = solid.reduce((largest, mesh) => (new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).lengthSq() > new THREE.Box3().setFromObject(largest).getSize(new THREE.Vector3()).lengthSq() ? mesh : largest))
      const shellTriangles = trianglesOf(shell, space)
      const check = (mesh: THREE.Mesh, label: string, direction: 'inside' | 'outside'): void => {
        let wrong = 0
        let deepest = 0
        for (const sample of samplesOf(trianglesOf(mesh, space))) {
          const offset = sample.clone().sub(centre)
          const outer = farthestCrossing(centre, offset, shellTriangles)
          if (outer === undefined) continue
          const past = direction === 'inside' ? offset.length() - outer : outer - offset.length()
          if (past <= TOLERANCE) continue
          wrong += 1
          deepest = Math.max(deepest, past)
        }
        if (wrong > 0) out.push(`${label} of ${style} under ${item.id} (seed ${head.seed}): ${wrong} samples, ${(deepest * 1000).toFixed(1)} mm ${direction === 'inside' ? 'outside' : 'inside'} the shell`)
      }
      for (const mesh of meshesUnder(space).filter((candidate) => before.has(candidate))) check(mesh, `head part ${mesh.geometry.type} #${(mesh.material as THREE.MeshLambertMaterial).color?.getHexString()}`, 'inside')
      const shellVolume = new THREE.Box3().setFromObject(shell).getSize(new THREE.Vector3())
      for (const mesh of solid.filter((candidate) => candidate !== shell)) {
        const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3())
        if (size.x * size.y * size.z < shellVolume.x * shellVolume.y * shellVolume.z * 0.05) check(mesh, `decal #${(mesh.material as THREE.MeshLambertMaterial).color?.getHexString()}`, 'outside')
      }
    }
    expect(out.join('\n')).toBe('')
  }, 600_000)

  it('has no brim and its visor faces the gaze: nothing of the shell stands out past the head by more than the ease and the push', () => {
    const wide: string[] = []
    for (const head of HEADS) {
      for (const item of helmets) {
        const avatar = body({ ...head, hs: 'bald' })
        const space = headOf(avatar)
        const skin = new THREE.Box3().setFromObject(avatar.rig.headG as unknown as THREE.Object3D)
        wearAsTheRoom(avatar, item)
        const box = new THREE.Box3()
        for (const part of avatar.outfit.partsOf(`${item.id}_1`)) box.expandByObject(part.object)
        const past = Math.max(skin.min.x - box.min.x, box.max.x - skin.max.x, skin.min.z - box.min.z, box.max.z - skin.max.z)
        if (past > MOST_PAST_HEAD) wide.push(`${item.id} (seed ${head.seed}): ${(past * 1000).toFixed(0)} mm past the head`)
        const visor = avatar.outfit.partsOf(`${item.id}_1`).flatMap((part) => meshesUnder(part.object)).find((mesh) => (mesh.material as THREE.Material).userData.tag === 'glass')
        const visorAt = new THREE.Box3().setFromObject(visor!).applyMatrix4(space.matrixWorld.clone().invert()).getCenter(new THREE.Vector3())
        const headAt = new THREE.Box3().setFromObject(avatar.rig.headG as unknown as THREE.Object3D).applyMatrix4(space.matrixWorld.clone().invert()).getCenter(new THREE.Vector3())
        if (visorAt.z - headAt.z < 0.05 || Math.abs(visorAt.x - headAt.x) > 0.03) wide.push(`${item.id} (seed ${head.seed}): visor not at the face, at ${visorAt.toArray().map((n) => n.toFixed(3)).join(',')}`)
      }
    }
    expect(wide.join('\n')).toBe('')
  }, 120_000)
})
