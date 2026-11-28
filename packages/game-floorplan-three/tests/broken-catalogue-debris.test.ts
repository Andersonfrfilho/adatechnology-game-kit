import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { HANGING, watchDebris } from './helpers/debris-watch'
import type { DebrisFindings } from './helpers/debris-watch'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
/** Speed (m/s) the push gives the piece at its top, forward: a bookcase pushed this way goes over on its face. */
const PUSH = 0.7
/** Seconds between one part broken and the next, while it goes over, and seconds watched after the last. */
const BETWEEN = 0.15
const AFTER = 4
/** The sizes of `broken-catalogue-spin`: a rule written for a metre misbehaves at 30 cm and at three times as long. */
const SIZES: ReadonlyArray<readonly [string, number, number, number]> = [
  ['as the catalogue has it', 1, 1, 1],
  ['three times as long', 3, 1, 1],
  ['three times as deep', 1, 3, 1],
  ['three times as tall', 1, 1, 3],
  ['a third of its size', 0.3, 0.3, 0.3],
]

/**
 * Debt of another cause than this guard's, found when it was written, by size and piece, with what was measured: a part drawn other than it is shaped, so the light debris
 * lies on a face where nothing is drawn, or passes where something is drawn and nothing is shaped (a draped cloth, a rail, the box of a crumbled lump around a rounder
 * drawing; `hollow-catalogue` counts the same kind of debt by piece). It only goes down: a piece fixed leaves the list, a new piece never enters it.
 */
const UNSHAPED: Readonly<Record<string, Readonly<Record<string, string>>>> = {}

/**
 * Debt of another cause, found when this guard was written, by size and piece, with the fragments measured: debris going into a part that stood still in that update (the
 * light model sweeps its own way against what stands, not a piece moving into it). It only goes down.
 */
const STILL: Readonly<Record<string, Readonly<Record<string, string>>>> = {}

const catalog = defaultFurnitureCatalog()
const types = [...new Set(catalog.map((entry) => entry.type))].filter((type) => !process.env.DEBRIS_TYPES || process.env.DEBRIS_TYPES.split(',').includes(type))

/** The piece laid loose as the room lays it, pushed over on its face and broken part by part from the floor up while it goes, then watched. */
function toppledAndBroken(type: string, wide: number, deep: number, tall: number): DebrisFindings | null {
  const entry = catalog.find((one) => one.type === type)
  let made: ReturnType<typeof furnitureSpec>
  try {
    made = furnitureSpec(THREE, type, { catalog, document: fakeDocument, options: { chairs: false }, w: (entry?.w ?? 1) * wide, d: (entry?.d ?? 1) * deep, h: (entry?.h ?? 1) * tall })
  } catch {
    return null
  }
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const watch = watchDebris(scene, world, () => [root, ...renderer.pieces().map((piece) => piece.root as THREE.Object3D)])
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
      watch.afterUpdate(STEP)
    }
  }
  run(1)
  const piece = renderer.pieces().find((one) => one.objectId === id)
  if (piece) renderer.impulse(id, [0, 0, piece.mass * PUSH], [0, new THREE.Box3().setFromObject(root).max.y, 0])
  const parts = [...made.spec.parts].sort((a, b) => (a.position?.[1] ?? 0) - (b.position?.[1] ?? 0))
  for (const part of parts) {
    for (let i = 0; i < 12; i++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      // the part is where it is drawn now (the piece is going over): the blow lands on its drawn middle
      const shown = renderer.shownBoxes(id, part.id)[0] ?? renderer.pieces().flatMap((one) => renderer.shownBoxes(one.objectId, part.id))[0]
      const at: [number, number, number] = shown ? [(shown[0] + shown[3]) / 2, (shown[1] + shown[4]) / 2, (shown[2] + shown[5]) / 2] : [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
      world.hitPart(id, part.id, { type: 'blunt', point: at, direction: [0, 0, -1], energy: 20000, radius: 0.05, source: 'test' })
    }
    run(BETWEEN)
  }
  run(AFTER)
  return watch.findings()
}

describe('every piece of furniture of the catalogue, pushed over and broken while it goes', () => {
  it.each(SIZES)('%s: no light debris hangs still in the air or goes through a part still showing', (size, wide, deep, tall) => {
    const found: Record<string, string> = {}
    const unshaped: Record<string, string> = {}
    const still: Record<string, string> = {}
    const seen: string[] = []
    for (const type of types) {
      const findings = toppledAndBroken(type, wide, deep, tall)
      if (!findings) continue
      const faults: string[] = []
      if (findings.longestHanging > HANGING) faults.push(`still in the air ${findings.longestHanging.toFixed(2)} s at ${findings.hangingAt}`)
      if (findings.crossed > 0) faults.push(`${findings.crossed} through a part moving (first: ${findings.firstCrossing})`)
      if (faults.length > 0) found[type] = faults.join('; ')
      if (findings.crossedStill > 0) faults.push(`${findings.crossedStill} through a part standing still (first: ${findings.firstCrossingStill})`)
      if (findings.crossedStill > 0) still[type] = String(findings.crossedStill)
      const odd: string[] = []
      if (findings.longestOnUnshaped > HANGING) odd.push(`still on what is not drawn ${findings.longestOnUnshaped.toFixed(2)} s at ${findings.onUnshapedAt}`)
      if (findings.unshaped > 0) odd.push(`${findings.unshaped} through a part not shaped as drawn (first: ${findings.firstUnshaped})`)
      if (odd.length > 0) unshaped[type] = odd.join('; ')
      seen.push(`${type}: ${findings.fragments} fragments; ${faults.join('; ') || 'ok'}; ${odd.join('; ') || 'shaped as drawn'}`)
    }
    if (process.env.DEBRIS_REPORT) console.log(`${size}\n${seen.join('\n')}`)
    expect({ found: Object.keys(found).sort(), still: Object.keys(still).sort(), unshaped: Object.keys(unshaped).sort() }).toEqual({
      found: [],
      still: Object.keys(STILL[size] ?? {}).sort(),
      unshaped: Object.keys(UNSHAPED[size] ?? {}).sort(),
    })
  })
})
