import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { tubeGeometry } from '@adatechnology/game-shapes-three'
import { createDestructionRenderer } from '../src/renderer'
import { Visuals } from '../src/visual'
import type { MeshVis } from '../src/internal'
import { physicsOption } from './setup-physics'

/**
 * A mark laid on a pole whose tube waits to be drawn (`Visuals.askedAround`) reads that tube once, for all its rays (`decalPose`, `conformed`, `keepOnFace`). The rounds of a
 * burst on a pole laid such marks; they are drawn on its damage mask now and lay none.
 */
const OUTER = 0.2
const WALL = 0.05
const HEIGHT = 1.2
const Y = 0.6

const spec = (): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'stretch', material: 'concrete', anchored: true, structure: { role: 'column' },
    reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
    shape: { kind: 'cylinder', radius: OUTER, height: HEIGHT }, thickness: WALL, fill: 1 - ((OUTER - WALL) / OUTER) ** 2, position: [0, Y, 0], mass: 120,
  }],
})

/** Rounds from the street: where each starts across the pole and above its middle, its energy (J) and its calibre (mm). */
const ROUNDS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0, 1316, 5.45], [0.08, 0.2, 1316, 5.45], [-0.12, -0.2, 1316, 5.45], [0.17, 0.05, 1316, 5.45], [0, 0.1, 2000, 7.62], [-0.05, -0.15, 2000, 7.62], [0.03, 0.3, 1316, 5.45],
  [-0.18, 0.25, 1316, 5.45], [0.12, -0.3, 1316, 5.45], [0, -0.4, 2000, 7.62], [0.19, 0.2, 1316, 5.45], [-0.09, 0.05, 1316, 5.45], [0.06, 0.45, 2000, 7.62], [-0.15, -0.1, 1316, 5.45],
]

const round = (v: number): number => Math.round(v * 1e6)

/** The numbers that place and shape one mark (rounded to a micrometre), as it is when laid. */
function markOf(m: THREE.Mesh): string {
  const p = m.geometry?.getAttribute('position')
  const corners = p ? Array.from(p.array as ArrayLike<number>, round) : []
  let h = 0
  for (const c of corners) h = (Math.imul(h, 31) + c) | 0
  return [m.position, m.quaternion, m.scale].map((v) => v.toArray().map(round).join(',')).join('|') + `|${m.renderOrder}|${corners.length}|${h}`
}

/** The numbers of one crater laid on the pole's damage mask (rounded to a micrometre), as it is laid. */
const craterOf = (c: Record<string, unknown>): string => Object.keys(c).sort().map((k) => `${k}=${typeof c[k] === 'number' ? round(c[k] as number) : String(c[k])}`).join(',')

/** Every mark laid over the pole's face by the rounds, in the order laid, and every crater they laid on its damage mask (`Visuals.markTube`), in the order laid. */
function marksOf(between?: (visuals: Visuals, mv: MeshVis) => void, rounds: typeof ROUNDS = ROUNDS): { laid: string[]; craters: string[] } {
  const world = createDestruction({ seed: 3 })
  world.add(spec(), { id: 'pole' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const geometry = tubeGeometry(THREE, { radiusTop: OUTER, radiusBottom: OUTER, height: HEIGHT, segments: 24, wall: WALL })
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa9a9a1 }))
  mesh.position.y = Y
  mesh.userData.solids = [{ center: [0, 0, OUTER - WALL / 2], half: [0.05, HEIGHT / 2, WALL / 2], rotation: [0, 0, 0, 1], kind: 'box' }]
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  renderer.bind('pole', root, { parts: { stretch: mesh } })
  const laid: string[] = []
  const proto = Visuals.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
  const add = proto.addDecal!
  proto.addDecal = function (this: unknown, mv: unknown, decal: unknown) {
    laid.push(markOf((decal as { obj: THREE.Mesh }).obj))
    return add.call(this, mv, decal)
  }
  const markTube = proto.markTube!
  const craters: string[] = []
  proto.markTube = function (this: Visuals, ...a: unknown[]) {
    // (a ray met on the same pole between two craters of a batch, as a round's hole is: `drawnExit` of another shot, while the tube still waits)
    between?.(this, a[0] as MeshVis)
    craters.push(craterOf(a[1] as Record<string, unknown>))
    return markTube.apply(this, a)
  }
  try {
    for (const [x, dy, energy, caliber] of rounds) {
      world.shoot([x, Y + dy, 6], [0, 0, -1], energy, caliber, 'test')
      for (let k = 0; k < 3; k++) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
  } finally {
    proto.addDecal = add
    proto.markTube = markTube
  }
  return { laid, craters }
}

const hashOf = (text: string): number => {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 131) + text.charCodeAt(i)) | 0
  return h
}

/**
 * The rounds' craters on a pole were laid as marks over its curved face (20 of them for `ROUNDS`: spall, gap shadow and hole of each round that left one), each reading
 * the tube asked: 224 reads of it reading a ray each, 44 once the rays of a mark shared one. They are drawn on the pole's damage mask now (`TubeMask`, tube-mask.test.ts):
 * no mark, no read. What a mark laid on a tube asked reads is kept by tube-workers.test.ts ("a mark laid on a pole whose tube is asked and not drawn yet").
 */
describe('the rounds on a pole lay no mark over its face: their craters are on its damage mask', () => {
  it('lays no mark and reads no tube for the rounds that laid 20 marks and read the tube 44 times', () => {
    const calls = { around: 0, ray: 0 }
    const proto = Visuals.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
    const around = proto.askedAround!
    const ray = proto.raycastTubeAsked!
    proto.askedAround = function (this: unknown, ...a: unknown[]) { calls.around++; return around.apply(this, a) }
    proto.raycastTubeAsked = function (this: unknown, ...a: unknown[]) { calls.ray++; return ray.apply(this, a) }
    let got: number[]
    try {
      got = marksOf().laid.map(hashOf)
    } finally {
      proto.askedAround = around
      proto.raycastTubeAsked = ray
    }
    expect(got, 'marks laid on the pole').toEqual([])
    expect(calls.around + calls.ray, 'reads of the tube asked').toBe(0)
  }, 120_000)

  /**
   * What the old second test kept (marks laid the same when a ray on the same pole is met between two of them, the tube waiting in a worker, CLAUDE.md §12): the rounds' marks
   * are the craters on the mask now, so it is those that a ray met between two of them must leave as they are (`LAID`, the hashes of the marks laid over the face, could not
   * stay: the mask leaves none). A block worn through by the rounds asks the tube (`pendingTube`) and the ray is met while it waits.
   */
  it('lays the craters on the mask the same when a ray on the same pole is met between two of them, the tube waiting (CLAUDE.md §12)', () => {
    // three rounds a centimetre apart wear a block through (a gun's round takes only its crater: the rounds of `ROUNDS`, spread over the pole, wear none), then the rest
    const worn: typeof ROUNDS = [[0, 0, 2000, 7.62], [0.01, 0, 2000, 7.62], [-0.01, 0, 2000, 7.62], ...ROUNDS]
    const plain = marksOf(undefined, worn).craters
    expect(plain.length, 'craters laid on the mask').toBeGreaterThan(worn.length)
    let traced = 0
    const got = marksOf((visuals, mv) => {
      // the tube asked is waiting (`tubeJobs`, `tubeBuilds`): `traceMeshes` reads it on its own stand-in and empties it, and must not empty the one a later round is held on
      const lists = visuals as unknown as { tubeJobs: Map<MeshVis, unknown>; tubeBuilds: Map<MeshVis, unknown> }
      if (!mv.pendingTube || (lists.tubeJobs.size === 0 && lists.tubeBuilds.size === 0)) return
      traced++
      // (the ray may pass through a breach the rounds made: it answers null there, as a shot does)
      visuals.traceMeshes([mv], { origin: [0, Y, 6], direction: [0, 0, -1], near: 0, far: 20 }, true)
    }, worn)
    expect(traced, 'rays met between the craters').toBeGreaterThan(0)
    expect(got.laid, 'marks laid over the face').toEqual([])
    expect(got.craters.map(hashOf)).toEqual(plain.map(hashOf))
  }, 120_000)
})
