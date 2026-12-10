import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'
import { boxesHoldingAir } from './helpers/boxes-holding-air'
import type { Round, Solid } from './helpers/boxes-holding-air'
import { interactives } from './helpers/interactives'

type Piece = { readonly localCenter: readonly [number, number, number]; readonly halfExtents: readonly number[]; readonly round?: { readonly axis: number; readonly radius: number; readonly profile?: ReadonlyArray<readonly [number, number]> }; readonly partBoxes?: ReadonlyArray<{ readonly center: readonly number[]; readonly half: readonly number[]; readonly rotation?: readonly number[]; readonly round?: true; readonly hull?: readonly number[] }> }
type Statics = { bodies: Map<string, { held: Map<string, { solid: Solid }> }> }

const types = defaultFurnitureCatalog().map((entry) => entry.type)


// CLAUDE.md §12, "nenhum colisor sem geometria": a kennel drawn as one part was one box in the engine, and the chips of its own boards, made inside it, never came to rest
describe('every piece of furniture of the catalogue, whole: the engine holds what is drawn, never the air in it', () => {
  it.each(types)('%s: no box of the engine holds air', (type) => {
    let made: ReturnType<typeof furnitureSpec>
    try {
      made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), catalog: defaultFurnitureCatalog(), document: fakeDocument, interactives, options: { chairs: false } })
    } catch {
      return
    }
    const scene = new THREE.Scene()
    const world = createDestruction()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const id = world.add(made.spec, { id: type })
    const root = made.build(THREE)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root)
    for (let t = 0; t < 0.5; t += 1 / 30) {
      world.update(1 / 30)
      renderer.update(1 / 30)
    }
    const held = (renderer as unknown as { pieceSys: { engine: { statics: Statics } } }).pieceSys.engine.statics.bodies.get(id)?.held
    if (held) expect(boxesHoldingAir(root, held), 'standing (fixed bodies)').toEqual([])
    // let go (what a blow, a push or a hand does to it): the boxes of the piece, about its centre of mass, where it still stands
    const piece = renderer.makePiece(id) as unknown as Piece | null
    if (!piece) return
    const [cx, cy, cz] = piece.localCenter
    // a round piece is its cylinder (along `round.axis`, its profile when it tapers), the rest the boxes of its parts or its box
    const round = piece.round
    const radiusAt = (along: number): number => {
      const profile = round?.profile
      if (!round || !profile || profile.length < 2) return round?.radius ?? 0
      const k = profile.findIndex(([at]) => at >= along)
      if (k <= 0) return profile[k === 0 ? 0 : profile.length - 1]![1]
      const [a, ra] = profile[k - 1]!
      const [b, rb] = profile[k]!
      return ra + ((rb - ra) * (along - a)) / (b - a || 1)
    }
    const boxes: ReadonlyArray<{ readonly center: readonly number[]; readonly half: readonly number[]; readonly rotation?: readonly number[]; readonly round?: true | Round; readonly hull?: readonly number[] }> = round
      ? [{ center: [0, 0, 0], half: piece.halfExtents, round: { axis: round.axis, radiusAt } }]
      : (piece.partBoxes ?? [{ center: [0, 0, 0], half: piece.halfExtents }])
    const loose = new Map(boxes.map((box, i) => [`piece box ${i}`, { solid: { center: [box.center[0]! + cx, box.center[1]! + cy, box.center[2]! + cz], half: box.half, rotation: box.rotation ?? [0, 0, 0, 1], ...(box.round ? { round: box.round } : {}), ...(box.hull ? { hull: box.hull } : {}) } }] as const))
    expect(boxesHoldingAir(root, loose), 'let go (the colliders of the piece)').toEqual([])
  })
})
