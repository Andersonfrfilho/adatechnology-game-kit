import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { holdOfModel, poseOf } from '../src/fx/hand-hold'
import type { HandAnchor } from '../src/fx/hand-hold'
import { handWorkOf } from '../src/fx/hand-work'
import { feedSourceOf } from '../src/fx/reload-feed'
import { HAND_CLEARANCE, handSolidsOf, isDetail, seatOnModel } from '../src/fx/hand-clearance'
import { anchorsOf } from '../src/fx/hand-work'
import { palmDepth } from './support/palm-clearance'

// Where a hand takes the gun is on its surface, from the model: the palm of every grip and every place a hand works (the pistol grip, the forend, the pump, the magazine, the bolt handle,
// the charging handle) touches the solids of the gun at rest and does not sink into them. A palm placed by a constant of the hand inside a gun of another size sank 2 to 20 mm and was pushed
// out again every frame (owner, 2026-11-30: the left palm through the stock of a Remington 700).

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const TOLERANCE = HAND_CLEARANCE.tolerance
const ids = [...arsenal.weapons.values()].filter((def) => hasWeaponModel(def.id)).map((def) => def.id)

describe('every grip of the hands sits on the surface of the gun', () => {
  it.each(ids)('%s: no palm of a grip or of a work deeper than 2 mm in a solid of the gun at rest', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    const made = holdOfModel(THREE, model, 1)
    const source = feedSourceOf(model, id)
    const receiverAnchor = source && source.receiver.anchor !== 'base' ? anchorsOf(THREE, model, made.right)(source.receiver.anchor, source.receiver.part) : null
    // the hold as the viewmodel takes it: the grips and the works of the model, seated on its surface
    const hold = seatOnModel(THREE, model, { ...made, works: handWorkOf(THREE, model, id, made.right), feed: source ? { source, receiver: receiverAnchor } : null })
    const works = hold.works ?? []
    const rootQuaternion = model.root.getWorldQuaternion(new THREE.Quaternion())
    // the solids of each hand: all but what its fingers close on and the details it may rest on (a pin, a sight blade)
    const solidsOfHand = handSolidsOf(model, hold)
    const bodies = (hand: 'R' | 'L'): THREE.Mesh[] => solidsOfHand[hand].filter((solid) => !isDetail(THREE, solid)).map((solid) => solid.mesh)
    const solids = { R: bodies('R'), L: bodies('L') }
    const anchors: Array<[string, 'R' | 'L', HandAnchor | null]> = [
      ['grip', 'R', hold.right],
      ['support', 'L', hold.left],
      ['magazine', 'L', hold.leftMagazine],
      ...works.map((work): [string, 'R' | 'L', HandAnchor] => [`work ${work.id}`, work.hand, work.anchor]),
      ...(source && hold.feed?.receiver ? [[`load at ${source.receiver.anchor}`, source.hand, hold.feed.receiver] as [string, 'R' | 'L', HandAnchor]] : []),
    ]
    const sunk = anchors.flatMap(([name, hand, anchor]) => {
      if (!anchor) return []
      const { depth, mesh } = palmDepth(poseOf(anchor, rootQuaternion), solids[hand])
      return depth > TOLERANCE ? [`${hand} ${name} ${(depth * 1000).toFixed(0)} mm into ${mesh?.parent?.name || mesh?.name || '?'}`] : []
    })
    expect(sunk).toEqual([])
  })
})
