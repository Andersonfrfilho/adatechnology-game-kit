import * as THREE from 'three'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import { describe, expect, it } from 'vitest'
import { makeRoom } from './helpers'
import { fakeDocument } from './support/fake-document'

const STEP = 1 / 60
const AT: [number, number, number] = [-8, 0, 3]

/**
 * The room's test table (`gourmet_table_small`, six boards on four legs screwed under the corners) with `load` on its top (item id and where along the table, from its
 * middle), one leg shot off: how far it leant at most and how it ended, in degrees.
 */
/** The lowest drawn point of the table's top (above half its height) within `reach` of the corner over `at` (world x, z): where the corner of the top is drawn. */
const drawnCorner = (root: THREE.Object3D, at: readonly [number, number], reach: number): number => {
  let low = Infinity
  const v = new THREE.Vector3()
  root.updateWorldMatrix(true, true)
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh && mesh.visible ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      if (v.y > 0.5 && Math.hypot(v.x - at[0], v.z - at[1]) < reach) low = Math.min(low, v.y)
    }
  })
  return low
}

/**
 * How the boards of the top are drawn at the end of the table on the side `sign` of `x`: the largest step between two boards at an edge they share, and how far the
 * lowest corner there is below the highest (metres).
 */
const drawnEdges = (root: THREE.Object3D, x: number, sign: number): { step: number; twist: number } => {
  const edges = new Map<number, number[]>()
  const v = new THREE.Vector3()
  root.updateWorldMatrix(true, true)
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible || !/^wood_0_b\d+$/.test(mesh.name)) return
    const position = mesh.geometry.getAttribute('position')
    const tops = new Map<number, number>()
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      if ((v.x - x) * sign <= 0) continue
      const z = Math.round(v.z * 1000)
      tops.set(z, Math.max(tops.get(z) ?? -Infinity, v.y))
    }
    for (const [z, y] of tops) edges.set(z, [...(edges.get(z) ?? []), y])
  })
  let step = 0
  let low = Infinity
  let high = -Infinity
  for (const heights of edges.values()) {
    step = Math.max(step, Math.max(...heights) - Math.min(...heights))
    low = Math.min(low, ...heights)
    high = Math.max(high, ...heights)
  }
  return { step, twist: high - low }
}

const shootLeg = (leg: string, size: { w: number; d: number }, load: ReadonlyArray<readonly [string, number, number?]>, type = 'gourmet_table_small'): { peak: number; end: number; isPiece: boolean; sag: number; step: number; twist: number } => {
  const table = furnitureSpec(THREE, type, { ...size, h: 0.78, options: { chairs: false }, document: fakeDocument })
  const room = makeRoom({ scenery: { target_wall: null, table: null, shelf: null, test_table: { spec: table.spec, position: AT, build: table.build, top: table.top ?? undefined } } as never })
  for (const [item, x, up] of load) room.spawn(item, [AT[0] + x, 0.78 + (up ?? 0), AT[2]])
  for (let t = 0; t < 1; t += STEP) room.update(STEP)
  const part = table.spec.parts.find((p) => p.id === leg)!
  const aim: [number, number, number] = [AT[0] + part.position[0], 0.35, AT[2] + part.position[2]]
  const scene = room.scene
  const corner: [number, number] = [AT[0] + part.position[0], AT[2] + part.position[2]]
  const before = drawnCorner(scene, corner, 0.15)
  room.equip('pistol_9mm')
  for (let shots = 0; shots < 20 && room.world.part('test_table', leg)?.status !== 'broken'; shots++) {
    room.look([aim[0] + 0.3, 1.5, aim[2] + 2.5], aim)
    for (let k = 0; k < 30 && room.use() !== 'ok'; k++) room.update(STEP)
    room.update(STEP)
  }
  expect(room.world.part('test_table', leg)?.status).toBe('broken')
  const lean = (): number => {
    const q = room.renderer.pieces().find((p) => p.objectId === 'test_table')?.root.quaternion
    return q ? (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI : 0
  }
  let peak = 0
  for (let t = 0; t < 6; t += STEP) {
    room.update(STEP)
    peak = Math.max(peak, lean())
  }
  return { peak, end: lean(), isPiece: room.renderer.pieces().some((p) => p.objectId === 'test_table'), sag: before - drawnCorner(scene, corner, 0.15), ...drawnEdges(scene, AT[0], Math.sign(part.position[0])) }
}

const LONG = { w: 4.4, d: 0.9 }
const SHORT = { w: 1.6, d: 0.8 }

describe('a table that loses a leg settles as its frame gives (spec 023)', () => {
  it('the long table goes over toward the corner that went: its top twists, and the weight goes past the line between two legs', () => {
    const empty = shootLeg('wood_4', LONG, [])
    expect(empty.isPiece).toBe(true)
    expect(empty.end).toBeGreaterThan(30)
    // down on its corner, not thrown: it does not roll over
    expect(empty.peak).toBeLessThan(60)
  })

  it('with a crate beside the leg that went it goes over too, though it starts slowly', () => {
    expect(shootLeg('wood_4', LONG, [['wooden_crate', 1.5]]).end).toBeGreaterThan(30)
  })

  it('the same table 1.6 m long hardly twists: it rocks on its three legs and stands', () => {
    const short = shootLeg('wood_4', SHORT, [])
    expect(short.isPiece).toBe(true)
    expect(short.peak).toBeLessThan(2)
    expect(short.end).toBeLessThan(0.5)
    // short as it is, its corner hangs by millimetres (3.7 measured), not by the centimetres of the long one
    expect(Math.abs(short.sag)).toBeLessThan(0.01)
  })

  it('so does the room\'s dining table of 1.6 m, with its cloth tied over the top: the cloth is carried, it does not keep the frame from being told', () => {
    const dining = shootLeg('wood_4', SHORT, [], 'dining_table')
    expect(dining.isPiece).toBe(true)
    expect(dining.peak).toBeLessThan(2)
    expect(dining.end).toBeLessThan(0.5)
  })

  it('one crate on the far end: the long table rocks on two legs and comes back down on the third, level, drawn as it stands', () => {
    // 11.7 kg is about where the frame's count and the engine part ways on whether it goes over: the engine has it rock 1.6 degrees and come back. Slow at its middle
    // all the way (0.19 rad/s, though 40 cm/s at its end), it was put to sleep half-way back, 0.49 degrees over with a leg in the air
    const rocked = shootLeg('wood_4', LONG, [['wooden_crate', -1.9]])
    expect(rocked.peak).toBeGreaterThan(1)
    expect(rocked.peak).toBeLessThan(5)
    expect(rocked.end).toBeLessThan(0.05)
    // standing in the end, its corner hangs as its frame gave, though the frame had said the release would take it over
    expect(rocked.sag).toBeGreaterThan(0.03)
    expect(rocked.sag).toBeLessThan(0.06)
  })

  it('two crates on the far end hold the long table on three legs: their weight keeps its centre of mass inside the legs left, and the corner without a leg hangs', () => {
    const held = shootLeg('wood_4', LONG, [['wooden_crate', -1.9], ['wooden_crate', -1.5]])
    expect(held.peak).toBeLessThan(2)
    expect(held.end).toBeLessThan(0.5)
    // and it is drawn as it stands: the corner that lost its leg hangs by what the frame gives there (4.1 cm by the frame's own count, spec 023)
    expect(held.sag).toBeGreaterThan(0.03)
    expect(held.sag).toBeLessThan(0.05)
    // the top twists as one surface: across the end that lost its leg one corner is centimetres below the other, and each board is drawn turned with it, its edge
    // where the edge of the next one is (flat at the height of its own middle, every board was a step of 8 mm below the one before)
    console.info(`[table-loses-a-leg] end of the top without a leg: ${(held.twist * 1000).toFixed(1)} mm from corner to corner, largest step between boards ${(held.step * 1000).toFixed(2)} mm`)
    expect(held.twist).toBeGreaterThan(0.03)
    expect(held.step).toBeLessThan(0.0005)
  })

  it('what is piled on what stands on the table weighs on it too: a second crate on the first sags the corner as much again', () => {
    const bare = shootLeg('wood_4', SHORT, [])
    const one = shootLeg('wood_4', SHORT, [['wooden_crate', 0]])
    const two = shootLeg('wood_4', SHORT, [['wooden_crate', 0], ['wooden_crate', 0, 0.45]])
    for (const run of [bare, one, two]) expect(run.end).toBeLessThan(0.05)
    const first = one.sag - bare.sag
    const second = two.sag - one.sag
    console.info(`[table-loses-a-leg] corner sag: bare ${(bare.sag * 1000).toFixed(2)} mm, one crate ${(one.sag * 1000).toFixed(2)} mm, two piled ${(two.sag * 1000).toFixed(2)} mm`)
    // 11.7 kg in the middle of the top brings the corner without a leg a millimetre further down
    expect(first).toBeGreaterThan(0.0008)
    // and the same weight on top of it as much again (it gave a third of that while only what touched the top was counted). The frame is linear in the weight and
    // blind to how high it is (double the mass, or the same mass 45 cm up: twice the sag), but 5 cm toward the corner is a fifth more: the crate on top comes to
    // rest a few centimetres off the one under it
    expect(second).toBeGreaterThan(0.8 * first)
    expect(second).toBeLessThan(1.5 * first)
  })
})
