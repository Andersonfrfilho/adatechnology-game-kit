import type * as THREE_NS from 'three'
import type { AttachmentModelBuilder } from './types'
import type { Parent, ModelKit } from '../kit'

/** Folded legs lie along the barrel, this far off it, radians: the feet clear what is over them. */
const CLEAR = 0.06
type Turn = readonly [x: number, y: number, z: number]
const LEG = 'bipod-leg'

/** A leg of a bipod, on its hinge: drawn folded; `setLegs` puts it out and in. `toward` is the way it folds: 1 to the muzzle, -1 to the butt. */
export const bipodLeg = (leg: THREE_NS.Object3D, out: Turn, toward: 1 | -1): void => {
  leg.name = LEG
  leg.userData.turns = { out, folded: [0, 0, toward * (Math.PI / 2 - CLEAR)] satisfies Turn }
  setLegs(leg, false)
}

/** Puts out or folds every leg under `object` (the bipod a gun ships with, or a fitted one). */
export const setLegs = (object: THREE_NS.Object3D, out: boolean): void => {
  object.traverse((node) => {
    if (node.name !== LEG) return
    const turns = node.userData.turns as { readonly out: Turn; readonly folded: Turn }
    node.rotation.set(...(out ? turns.out : turns.folded))
  })
}

/** The bipod of the gallery's rifles: the hinge block and the two legs with rubber feet, hinged at (`x`, `y`) of `parent`; folded until they are put out. */
export function buildBipod(kit: ModelKit, parent: Parent, x: number, y: number): void {
  const { M, box, cylinderX } = kit
  cylinderX(parent, 0.008, 0.02, M.dark, x, y, 0, 12)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(parent, x, y, side * 0.012)
    bipodLeg(leg, [side * -0.15, 0, -0.35], 1)
    box(leg, 0.006, 0.2, 0.006, M.dark, 0, -0.1, 0)
    box(leg, 0.01, 0.006, 0.01, M.rubber, 0, -0.2, 0)
  }
}

export const buildBipodModel: AttachmentModelBuilder = ({ kit }) => {
  const group = kit.group()
  buildBipod(kit, group, 0, 0)
  return { object: group, setOn: (on) => setLegs(group, on) }
}
