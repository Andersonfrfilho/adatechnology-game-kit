import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, PartSpec } from '@adatechnology/game-destruction'
import * as THREE from 'three'

import { RebarCages } from '../src/rebar'
import type { RebarLump } from '../src/rebar'

/**
 * The cages of real runs of the world, drawn as the renderer draws them (`RebarCages`: the bars and the lumps of concrete they grip, `lumpFaces`): the guards of faces in
 * the same place (CLAUDE.md §13) check these, not boxes standing for them.
 */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120, steel: 5 } }

type Expose = Extract<DestructionEvent, { type: 'expose' }>

/** The largest grain of the concrete's aggregate (`MaterialDef.aggregate`), as the renderer reads it. */
export const GRAIN = createDestruction().materials.get('concrete')!.aggregate!

const pillar = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id, material: 'concrete', structure: { role: 'column' }, reinforcement: { ...CAGE }, units: { size: [0.1, 0.1, 0.1], bond: 'stack', mortar: 'concrete' }, shape: { kind: 'box', size: [0.3, 1.2, 0.3] }, position: [0, y, 0], ...extra,
})
const stretch = (i: number): PartSpec => ({
  id: `mast${i}`, material: 'concrete', shape: { kind: 'cylinder', radius: 0.208, height: 1.333 }, position: [0, 0.6665 + 1.333 * i, 0], ...(i === 0 ? { anchored: true } : {}),
  thickness: 0.05, fill: 0.4224, reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.05, 0.05, 0.05], bond: 'stack', mortar: 'concrete' }, structure: { role: 'column' },
})

const lastExposes = (events: readonly DestructionEvent[]): Expose[] => {
  const last = new Map<string, Expose>()
  for (const e of events) if (e.type === 'expose') last.set(e.part, e)
  return [...last.values()].filter((e) => e.bars.length > 0)
}

/** A pillar of two stretches under rifle fire across the lower one until it is cut (the members' z-fighting run): the cages of both sides of the cut. */
export const pillarCut = (seed: number): Expose[] => {
  const world = createDestruction({ seed })
  world.add({ name: 'column', fixed: true, parts: [pillar('low', 0.6, { anchored: true }), pillar('high', 1.8)], joints: [{ a: 'high', b: 'low', kind: 'rebar' }] }, { id: 'c' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (let round = 0; round < 600 && !events.some((e) => e.type === 'yield'); round++) world.shoot([-0.12 + (0.24 * ((round * 7) % 25)) / 24, 0.65, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  return lastExposes(events)
}

/** A spun pole of four stretches (the street's riser pole) after the room's 30 rifle rounds at chest height from 1 m. */
export const poleShot = (): Expose[] => {
  const world = createDestruction({ seed: 7 })
  world.add({ name: 'pole', fixed: true, parts: [0, 1, 2, 3].map(stretch), joints: [1, 2, 3].map((i) => ({ a: `mast${i}`, b: `mast${i - 1}`, kind: 'rebar' as const })) }, { id: 'pole' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
  for (let i = 0; i < 30; i++) world.shoot([0.04 * ((i % 5) - 2), 1.5 + 0.01 * (i % 3), -1], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  for (let t = 0; t < 1; t += 1 / 60) world.update(1 / 60)
  return lastExposes(events)
}

/** The cages of `exposes` drawn in one scene, as the renderer draws them: bars and lumps. */
export const drawCages = (exposes: readonly Expose[], lumps: (e: Expose) => readonly RebarLump[] = (e) => e.lumps ?? []): THREE.Scene => {
  const scene = new THREE.Scene()
  const cages = new RebarCages(THREE, scene)
  const look = { material: new THREE.MeshStandardMaterial(), grain: GRAIN }
  for (const e of exposes) cages.set(`${e.object}|${e.part}`, e.bars, undefined, lumps(e), look)
  scene.updateMatrixWorld(true)
  return scene
}
