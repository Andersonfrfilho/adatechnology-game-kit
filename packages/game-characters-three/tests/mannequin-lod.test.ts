import { skeleton as pure, skinning } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FULL_LEVEL_BUDGET, LEVEL_DISTANCES, LEVEL_HYSTERESIS, MANNEQUIN_LEVELS, bakedMannequinOf, createMannequinCrowd, createSkinnedBatch } from '../src/mannequin-gpu'
import type { BakedMannequin } from '../src/mannequin-gpu'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The levels of detail of the mannequins on the GPU and the upload of their bones (the battle, 2026-12-21: 61 thousand triangles a zombie at any distance, 86 M for 1,387 bodies, and the
 * bone textures sent whole every frame, 58 MB): the triangles of each level, that a level bends with the body as the full mesh does, the level each body takes by its distance (with the
 * band that keeps it from flipping), and the bytes a frame sends (the rows written among the drawn ones, nothing when nothing moved).
 */
const { BONE_FLOATS, BONE_TEXELS, ORIGIN, extendPose, packBones, skinVertex } = skinning

const skeletonOf = (id: string): pure.Skeleton => pure.buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((body) => body.id === id)!))
const restOf = (skeleton: pure.Skeleton): pure.PosedSkeleton => {
  const out = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), out)
  return out
}

/** The surface of a level's triangles at rest, and its longest edge once the body is posed over its longest edge at rest. */
const measure = (baked: BakedMannequin, level: number, bones: Float32Array): { area: number; stretch: number } => {
  const { index } = baked.levels[level]!
  const position = baked.geometry.getAttribute('position').array
  const skinIndex = baked.geometry.getAttribute('gSkinIndex').array
  const skinWeight = baked.geometry.getAttribute('gSkinWeight').array
  const posed = new Float64Array(position.length)
  const out = new Float64Array(3)
  for (let v = 0; v < position.length / 3; v++) {
    skinVertex(bones, skinIndex, skinWeight, v, position[v * 3]!, position[v * 3 + 1]!, position[v * 3 + 2]!, out)
    posed.set(out, v * 3)
  }
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  let area = 0
  let restEdge = 0
  let posedEdge = 0
  for (let k = 0; k < index.count; k += 3) {
    const corners = [index.getX(k), index.getX(k + 1), index.getX(k + 2)]
    a.fromArray(position, corners[0]! * 3)
    b.fromArray(position, corners[1]! * 3)
    c.fromArray(position, corners[2]! * 3)
    area += new THREE.Triangle(a, b, c).getArea()
    restEdge = Math.max(restEdge, a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
    a.fromArray(posed, corners[0]! * 3)
    b.fromArray(posed, corners[1]! * 3)
    c.fromArray(posed, corners[2]! * 3)
    posedEdge = Math.max(posedEdge, a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
  }
  return { area, stretch: posedEdge / restEdge }
}

describe('the levels of detail of a baked mannequin', () => {
  const skeleton = skeletonOf('average_m')
  const { baked } = bakedMannequinOf(THREE, skeleton, {})

  it('has the full mesh and three levels: about 8 thousand triangles with the hands and the feet kept, about 1.5 thousand and about 500', () => {
    const triangles = baked.levels.map((level) => level.triangles)
    expect(triangles).toHaveLength(1 + MANNEQUIN_LEVELS.length)
    expect(triangles[0]).toBe(baked.triangles)
    expect(triangles[0]).toBeGreaterThan(50_000)
    expect(triangles[1]).toBeLessThanOrEqual(9_000)
    expect(triangles[1]).toBeGreaterThan(3_000)
    // the eyes are still there from 8 to 20 m (2026-12-28: the dead looked eyeless across the room)
    const rest = baked.geometry.getAttribute('position')
    const drawn = [...(baked.levels[1]!.index.array as Uint32Array)]
    for (const [x, y, z] of baked.landmarks.eyes)
      expect(drawn.filter((v) => Math.hypot(rest.getX(v) - x, rest.getY(v) - y, rest.getZ(v) - z) < 0.014).length).toBeGreaterThan(24)
    expect(triangles[2]).toBeLessThanOrEqual(2_000)
    expect(triangles[2]).toBeGreaterThan(1_000)
    expect(triangles[3]).toBeLessThanOrEqual(700)
    // the same surfaces (a group per signature), every corner a vertex of the bake (the weights the fit gave)
    for (const level of baked.levels) {
      expect(level.groups.map((group) => group.materialIndex)).toEqual(baked.geometry.groups.map((group) => group.materialIndex))
      expect((level.index.array as Uint32Array).reduce((top, v) => Math.max(top, v), 0)).toBeLessThan(baked.vertices)
    }
    // no triangle of no area in a level (the full mesh is the rich mannequin's own); the folds that z-fight are the guard's (tests/z-fighting.test.ts, `mannequin-gpu/*`)
    const position = baked.geometry.getAttribute('position')
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (const level of baked.levels.slice(1)) {
      let flat = 0
      for (let k = 0; k < level.index.count; k += 3) {
        a.fromBufferAttribute(position, level.index.getX(k))
        b.fromBufferAttribute(position, level.index.getX(k + 1))
        c.fromBufferAttribute(position, level.index.getX(k + 2))
        if (new THREE.Triangle(a, b, c).getArea() < 1e-8) flat++
      }
      expect(flat).toBe(0)
    }
  })

  // 2026-12-28: past 8 m the hands were shards and the toes lay apart from the foot
  it('keeps each hand and each foot in one piece at every level when the skin covers the fingers', () => {
    const { baked: covered } = bakedMannequinOf(THREE, skeleton, { coverJoints: 'all' })
    const rest = covered.geometry.getAttribute('position')
    const [wrist] = covered.landmarks.wrists
    const placeOf = (v: number): string => [rest.getX(v), rest.getY(v), rest.getZ(v)].map((value) => value.toFixed(4)).join()
    const isHand = (v: number): boolean => rest.getX(v) >= wrist[0] * 0.8 && rest.getY(v) < wrist[1] && rest.getY(v) > wrist[1] - 0.24
    const isFoot = (v: number): boolean => rest.getX(v) > 0 && rest.getY(v) < covered.landmarks.ankleHeight
    for (const { index } of covered.levels.slice(1)) for (const isIn of [isHand, isFoot]) {
      const joined = new Map<string, string>()
      const rootOf = (place: string): string => {
        let at = place
        while (joined.get(at) !== at) at = joined.get(at)!
        return at
      }
      for (let t = 0; t < index.count; t += 3) {
        const corners = [0, 1, 2].map((k) => index.getX(t + k))
        if (!corners.every(isIn)) continue
        const places = corners.map(placeOf)
        for (const place of places) if (!joined.has(place)) joined.set(place, place)
        for (const place of places) joined.set(rootOf(place), rootOf(places[0]!))
      }
      expect(new Set([...joined.keys()].map(rootOf)).size).toBe(1)
    }
  })

  it('keeps the body: each level covers most of the full surface and bends with the body as the full mesh does (no part torn or stretched in a run)', () => {
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    pure.samplePose(pure.compileSequence(skeleton, pure.DEMO_SEQUENCES.find((s) => s.id === 'run')!), 0.3, pose)
    pure.poseSkeleton(skeleton, pose, posed)
    const extended = { position: new Float64Array(baked.bones * 3), orientation: new Float64Array(baked.bones * 4) }
    extendPose(posed, skeleton.count, baked.helpers, extended)
    const bones = new Float32Array(baked.bones * BONE_FLOATS)
    packBones(baked.bind, extended, ORIGIN, bones)
    const full = measure(baked, 0, bones)
    for (let level = 1; level < baked.levels.length; level++) {
      const { area, stretch } = measure(baked, level, bones)
      // fewer triangles over the same skin: a part collapsed to a line would take its area away
      expect(area / full.area).toBeGreaterThan(0.6)
      expect(stretch).toBeLessThan(Math.max(1.5, full.stretch * 1.25))
    }
  })
})

/** A renderer that records what the batch sends to the GPU (`texSubImage2D`). */
const recorder = () => {
  const sent: { y: number; rows: number; bytes: number }[] = []
  const gl = {
    TEXTURE_2D: 1,
    RGBA: 2,
    FLOAT: 3,
    UNPACK_FLIP_Y_WEBGL: 4,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 5,
    UNPACK_ALIGNMENT: 6,
    UNPACK_ROW_LENGTH: 7,
    UNPACK_SKIP_ROWS: 8,
    UNPACK_SKIP_PIXELS: 9,
    pixelStorei: () => undefined,
    texSubImage2D: (_target: number, _level: number, _x: number, y: number, width: number, rows: number) => sent.push({ y, rows, bytes: width * rows * 4 * 4 }),
  }
  const own = { __webglTexture: {} as object | undefined }
  const renderer = { capabilities: { isWebGL2: true }, properties: { get: () => own }, state: { bindTexture: () => undefined }, getContext: () => gl } as unknown as THREE.WebGLRenderer
  return { sent, own, renderer }
}

const draw = (mesh: THREE.Mesh, renderer: THREE.WebGLRenderer): void => mesh.onBeforeRender(renderer, new THREE.Scene(), new THREE.Camera(), mesh.geometry, (mesh.material as THREE.Material[])[0]!, null as unknown as THREE.Group)

describe('a batch with levels', () => {
  const skeleton = skeletonOf('average_f')
  const posed = restOf(skeleton)
  const { baked } = bakedMannequinOf(THREE, skeleton, {})
  const view = { x: 0, z: 0 }

  it('draws each body at the level of its distance to the view: one call per surface and level with bodies, the triangles of each level', () => {
    const batch = createSkinnedBatch(THREE, baked, 8)
    const distances = [2, 12, 30, 80, 3]
    distances.forEach((x, slot) => batch.set(slot, posed, { x, z: 0, yaw: 0 }))
    batch.commit(distances.length, view)
    expect([...batch.perLevel]).toEqual([2, 1, 1, 1])
    expect(batch.levels.map((level) => (level.geometry as THREE.InstancedBufferGeometry).instanceCount)).toEqual([2, 1, 1, 1])
    expect(batch.drawCalls).toBe(4 * baked.signatures.length)
    const [full, mid, far, farthest] = baked.levels.map((level) => level.triangles)
    expect(batch.triangles).toBe(2 * full! + mid! + far! + farthest!)
    // the rows each level draws (its per-instance `gRow`)
    expect(batch.levels.map((level) => [...(level.geometry.getAttribute('gRow').array as Float32Array).subarray(0, (level.geometry as THREE.InstancedBufferGeometry).instanceCount)])).toEqual([[0, 4], [1], [2], [3]])
    // the levels hang under the full one: hiding the batch hides them
    expect(batch.levels.slice(1).every((level) => level.parent === batch.mesh)).toBe(true)
    // without a view every body is the full mesh (the old drawing)
    batch.commit(distances.length)
    expect([...batch.perLevel]).toEqual([5, 0, 0, 0])
    expect(batch.levels.slice(1).every((level) => !level.visible)).toBe(true)
    batch.dispose()
  })

  it('changes a body\'s level only past a band around the threshold (no flip at the edge)', () => {
    const batch = createSkinnedBatch(THREE, baked, 1)
    const at = (x: number): number => {
      batch.set(0, posed, { x, z: 0, yaw: 0 })
      batch.commit(1, view)
      return batch.perLevel.findIndex((n) => n > 0)
    }
    const edge = LEVEL_DISTANCES[0]!
    expect(at(edge - 1)).toBe(0)
    expect(at(edge * (1 + LEVEL_HYSTERESIS / 2))).toBe(0)
    expect(at(edge * (1 + LEVEL_HYSTERESIS * 1.5))).toBe(1)
    expect(at(edge * (1 - LEVEL_HYSTERESIS / 2))).toBe(1)
    expect(at(edge * (1 - LEVEL_HYSTERESIS * 1.5))).toBe(0)
    // a body new to the batch takes its level at once
    expect(at(100)).toBe(3)
    batch.dispose()
  })

  it('keeps the full level for the nearest `fullBudget` bodies only; one that has it keeps it while among the nearest budget + band (no swap between two at the same distance)', () => {
    const batch = createSkinnedBatch(THREE, baked, 10, { fullBudget: 3 })
    const levelsAt = (xs: readonly number[]): number[] => {
      xs.forEach((x, slot) => batch.set(slot, posed, { x, z: 0, yaw: 0 }))
      batch.commit(xs.length, view)
      return xs.map((_, slot) => batch.levelOf(slot))
    }
    // eight bodies within 8 m: the three nearest full, the others the next level
    expect(levelsAt([1, 2, 3, 4, 5, 6, 7, 7.5])).toEqual([0, 0, 0, 1, 1, 1, 1, 1])
    // the fourth comes nearer than the third: the third keeps it (it is within the band), no swap
    expect(levelsAt([1, 2, 3.6, 3.5, 5, 6, 7, 7.5])).toEqual([0, 0, 0, 1, 1, 1, 1, 1])
    // the third goes past the band (the 6th nearest of a budget of 3 + 2): the nearest without it takes it
    expect(levelsAt([1, 2, 6.5, 3.5, 5, 6, 7, 7.5])).toEqual([0, 0, 1, 0, 1, 1, 1, 1])
    batch.dispose()
  })

  it('draws a still body (a corpse) one level lower, out of the full level\'s budget', () => {
    const batch = createSkinnedBatch(THREE, baked, 3, { fullBudget: 1 })
    ;[2, 3, 30].forEach((x, slot) => batch.set(slot, posed, { x, z: 0, yaw: 0 }))
    batch.setStill(0, true)
    batch.setStill(2, true)
    for (let f = 0; f < 3; f++) batch.commit(3, view)
    // the corpse at 2 m is level 1; the living body at 3 m has the budget of one; the corpse at 30 m is level 3
    expect([0, 1, 2].map((slot) => batch.levelOf(slot))).toEqual([1, 0, 3])
    batch.dispose()
  })

  it('sends only the bone rows written among the bodies drawn, once a frame, and nothing when nothing moved (it sent the whole texture every frame)', () => {
    const rows = 2048
    const batch = createSkinnedBatch(THREE, baked, rows)
    const rowBytes = baked.bones * BONE_TEXELS * 4 * 4
    const { sent, own, renderer } = recorder()
    // the bone texture's calls (the roots' go apart: a texel a row)
    const bonesSent = (): typeof sent => sent.filter((call) => call.bytes === call.rows * rowBytes)
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    ;(batch.mesh.material as THREE.Material[])[0]!.onBeforeCompile(shader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0], renderer)
    const texture = (shader.uniforms.gBones as { value: THREE.DataTexture }).value
    const frame = (count: number, moved: number): void => {
      for (let slot = 0; slot < moved; slot++) batch.set(slot, posed, { x: slot, z: 0, yaw: 0 })
      batch.commit(count, view)
      for (const level of batch.levels) draw(level, renderer)
    }
    // the first frame: three sends the texture whole on its first draw (not ours to send)
    own.__webglTexture = undefined
    frame(10, 10)
    expect(bonesSent()).toHaveLength(0)
    own.__webglTexture = {}
    const version = texture.version
    // 10 bodies moved of a texture of 2048 rows: 10 rows, one call for every level
    frame(10, 10)
    expect(bonesSent()).toEqual([{ y: 0, rows: 10, bytes: 10 * rowBytes }])
    expect(batch.uploadedBytes).toBe(10 * rowBytes)
    // proportional to the bodies drawn, never the texture's size
    sent.length = 0
    frame(100, 100)
    expect(bonesSent().reduce((sum, call) => sum + call.bytes, 0)).toBe(100 * rowBytes)
    expect(batch.uploadedBytes).toBeLessThan((rows * rowBytes) / 10)
    // nothing moved: nothing sent
    sent.length = 0
    frame(100, 0)
    expect(bonesSent()).toHaveLength(0)
    expect(batch.uploadedBytes).toBe(0)
    // a row written past the bodies drawn waits until it is drawn
    batch.set(150, posed, { x: 1, z: 0, yaw: 0 })
    frame(100, 0)
    expect(bonesSent()).toHaveLength(0)
    // rows written past the bodies drawn (added, not drawn yet): each sent once the batch draws it, the farther one kept after the nearer goes up
    batch.set(101, posed, { x: 2, z: 0, yaw: 0 })
    frame(100, 0)
    expect(bonesSent()).toHaveLength(0)
    frame(102, 0)
    expect(bonesSent()).toEqual([{ y: 101, rows: 1, bytes: rowBytes }])
    sent.length = 0
    frame(151, 0)
    // one range, from past the row already sent up to row 150 (the rows between go with it)
    expect(bonesSent()).toEqual([{ y: 102, rows: 49, bytes: 49 * rowBytes }])
    // three never sends the whole texture again
    expect(texture.version).toBe(version)
    batch.dispose()
  })

  it('a body that only moves sends its root, never its bones: N far bodies moving without a new pose send N roots a frame (they sent N bone rows)', () => {
    const n = 50
    const batch = createSkinnedBatch(THREE, baked, n)
    const { sent, renderer } = recorder()
    const rootBytes = 4 * 4
    for (let slot = 0; slot < n; slot++) batch.set(slot, posed, { x: 30 + slot, z: 0, yaw: 0 })
    batch.commit(n, view)
    for (const level of batch.levels) draw(level, renderer)
    for (let f = 1; f <= 3; f++) {
      sent.length = 0
      for (let slot = 0; slot < n; slot++) batch.move(slot, { x: 30 + slot + f * 0.1, z: f * 0.05, yaw: f * 0.02 })
      batch.commit(n, view)
      for (const level of batch.levels) draw(level, renderer)
      expect(sent).toEqual([{ y: 0, rows: n, bytes: n * rootBytes }])
      expect(batch.uploadedBytes).toBe(n * rootBytes)
    }
    batch.dispose()
  })

  it('keeps its buffers from frame to frame (no allocation per frame: the same rows, the same attributes)', () => {
    const batch = createSkinnedBatch(THREE, baked, 64)
    const { renderer } = recorder()
    const before = batch.levels.map((level) => [level.geometry.getAttribute('gRow').array, level.geometry.index, Object.keys(level.geometry.attributes).length] as const)
    for (let f = 0; f < 50; f++) {
      for (let slot = 0; slot < 64; slot++) batch.set(slot, posed, { x: (slot + f) % 90, z: 0, yaw: 0 })
      batch.commit(64, { x: f, z: 0 })
      for (const level of batch.levels) draw(level, renderer)
    }
    expect(batch.levels.map((level) => [level.geometry.getAttribute('gRow').array, level.geometry.index, Object.keys(level.geometry.attributes).length])).toEqual(before)
    batch.levels.forEach((level, n) => expect(level.geometry.getAttribute('gRow').array).toBe(before[n]![0]))
    batch.dispose()
  })
})

describe('the crowd with levels', () => {
  it('draws far bodies at the low levels when it is given the view (every crowd: the street and the horde pass the camera)', () => {
    const skeleton = skeletonOf('average_m')
    const posed = restOf(skeleton)
    bakedMannequinOf(THREE, skeleton, {})
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene)
    for (let n = 0; n < 100; n++) {
      const body = crowd.add(skeleton, {}, 100)!
      crowd.set(body, posed, { x: 4 + n, z: 0, yaw: 0 })
    }
    crowd.commit()
    const full = crowd.triangles
    crowd.commit({ x: 0, z: 0 })
    const kind = crowd.kinds[0]!
    expect(kind.perLevel.reduce((sum, n) => sum + n, 0)).toBe(100)
    expect(kind.perLevel[0]).toBe(5)
    // 100 bodies from 4 to 103 m: about a tenth of the triangles of the full mesh for all
    expect(crowd.triangles).toBeLessThan(full / 8)
    crowd.dispose()
    expect(scene.children).toHaveLength(0)
  })

  it('budgets the full level over every kind and batch together: a press of 60 bodies within 8 m has the default budget at full', () => {
    const kinds = ['average_m', 'average_f'].map(skeletonOf)
    for (const skeleton of kinds) bakedMannequinOf(THREE, skeleton, {})
    const scene = new THREE.Scene()
    const crowd = createMannequinCrowd(THREE, () => scene, { maxRows: 16 })
    for (let n = 0; n < 60; n++) {
      const skeleton = kinds[n % 2]!
      const body = crowd.add(skeleton, {}, 30)!
      const angle = n * 0.7
      crowd.set(body, restOf(skeleton), { x: Math.cos(angle) * (1 + (n % 7)), z: Math.sin(angle) * (1 + (n % 7)), yaw: 0 })
    }
    crowd.commit({ x: 0, z: 0 })
    expect(crowd.kinds.reduce((sum, kind) => sum + kind.perLevel[0]!, 0)).toBe(FULL_LEVEL_BUDGET)
    expect(crowd.kinds.reduce((sum, kind) => sum + kind.perLevel[1]!, 0)).toBe(60 - FULL_LEVEL_BUDGET)
    crowd.dispose()
  })
})
