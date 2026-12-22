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
 * A mark laid on a pole whose tube waits to be drawn (`Visuals.askedAround`) reads that tube once, for all its rays (`decalPose`, `conformed`, `keepOnFace`): the marks
 * must lie where, and turn as, they did when each ray read the tube on its own. The digests below were taken from that code (one read a ray), shot by shot.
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

/** Every mark laid on the pole by the rounds, in the order laid. */
function marksOf(between?: (visuals: Visuals, mv: MeshVis) => void): string[] {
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
  const conformed = proto.conformed!
  if (between) {
    // (a ray met on the same pole between two marks of a batch, as a round's hole is: `drawnExit` of another shot, while the tube still waits)
    proto.conformed = function (this: Visuals, ...a: unknown[]) {
      between(this, a[0] as MeshVis)
      return conformed.apply(this, a)
    }
  }
  try {
    for (const [x, dy, energy, caliber] of ROUNDS) {
      world.shoot([x, Y + dy, 6], [0, 0, -1], energy, caliber, 'test')
      for (let k = 0; k < 3; k++) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
  } finally {
    proto.addDecal = add
    proto.conformed = conformed
  }
  return laid
}

const hashOf = (text: string): number => {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 131) + text.charCodeAt(i)) | 0
  return h
}

/**
 * The hash of each mark laid by `ROUNDS`, taken from the code that read the tube a ray (20 marks: spall, gap shadow and hole of the rounds that left a mark). Recorded
 * again (22 marks) when a gun's round on reinforced concrete came to take only its crater, its tunnel and its scab, breaking no block out at the first round
 * (`game-destruction` `ROUND_CRATER_CALIBRES`): more rounds meet the wall instead of passing through a block gone.
 */
const LAID: readonly number[] = [
  -361079602, -1700953528, 23465719, 929187127, 1312886445, -663374221, 592589066, 1481742870, 173199236, 1534225551, -1918114862, 512639994, 1970752917, 1263366995,
  1948359918, -1491684988, 2013452520, -1386937312, -1357707586, 1483539870, 1741092090, -295773745,
]

describe('a mark on a pole reads the tube once for all its rays', () => {
  it('lays every mark where and as it was laid reading the tube a ray, with a fraction of the reads', () => {
    const calls = { around: 0, ray: 0 }
    const proto = Visuals.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
    const around = proto.askedAround!
    const ray = proto.raycastTubeAsked!
    proto.askedAround = function (this: unknown, ...a: unknown[]) { calls.around++; return around.apply(this, a) }
    proto.raycastTubeAsked = function (this: unknown, ...a: unknown[]) { calls.ray++; return ray.apply(this, a) }
    let got: number[]
    try {
      got = marksOf().map(hashOf)
    } finally {
      proto.askedAround = around
      proto.raycastTubeAsked = ray
    }
    // (the poses: where each mark lies, how it turns and the corners it is bent to over the face; a change of one is a mark that moved)
    expect(got).toEqual(LAID)
    // a read of the tube is one `askedAround` (the ball round a mark) or one `raycastTubeAsked` (a ray on its own): 224 reading a ray each, 44 reading it once for the rays of a mark
    expect(calls.around + calls.ray, 'reads of the tube asked').toBeLessThan(LAID.length * 4)
  }, 120_000)

  it('lays the marks the same when a ray on the same pole is met between two of them, the tube waiting in a worker (CLAUDE.md §12)', () => {
    let traced = 0
    const got = marksOf((visuals, mv) => {
      // the tube asked is in a worker (`tubeJobs`): `traceMeshes` reads it on its own stand-in and empties it, and must not empty the one a mark's read is held on
      const lists = visuals as unknown as { tubeJobs: Map<MeshVis, unknown>; tubeBuilds: Map<MeshVis, unknown> }
      if (!mv.pendingTube || (lists.tubeJobs.size === 0 && lists.tubeBuilds.size === 0)) return
      traced++
      expect(visuals.traceMeshes([mv], { origin: [0, Y, 6], direction: [0, 0, -1], near: 0, far: 20 }, true)).not.toBeNull()
    }).map(hashOf)
    expect(traced, 'rays met between the marks').toBeGreaterThan(0)
    expect(got).toEqual(LAID)
  }, 120_000)
})
