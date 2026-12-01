// Literal port of the Retratos do Vale hand (palm, four fingers of two joints each, thumb), the part of the survivor that only reads close up: the builder draws
// it at the highest level of detail only.
import { HAND_PALM } from '@adatechnology/game-contracts'
import type { THREE_NS } from '../../three'
import type { PersonKit } from '../person-kit'

export type HandParams = { THREE: PersonKit['THREE']; add: PersonKit['add']; hg: THREE_NS.Object3D; handM: THREE_NS.Material; s: number; detailed: boolean }

/**
 * The hand round its wrist, metres, from the wrist joint down the hand (the hand group's origin, on the forearm's axis). A wrist turns through its whole range (a held tool's reach, a
 * grab), so the hand stays inside the sleeve's cuff it comes out of across that range: the palm starts just under the joint (`palmMiddle` down, `palmHalfLength` either way, the reach of
 * a body measures to its middle), it is as thick as a palm (`palmHalfThickness`, the port's ball was twice that and swept out through the cuff as the wrist bent) and as wide
 * (`palmHalfWidth`), the thumb's root `thumbRoot` down the hand, and the joint itself a ball of `wrist` radius (as thick as the palm), narrower than any cuff, the hand turns on inside the sleeve.
 */
export const HAND_SHAPE = { palmMiddle: HAND_PALM.fromWrist, palmHalfLength: 0.04, palmHalfThickness: HAND_PALM.halfThickness, palmHalfWidth: 0.048, thumbRoot: 0.04, wrist: 0.024 } as const

/** Two geometries as one (positions, normals, uvs and the faces of both), so the palm and its wrist are one mesh, one node of the body. */
const joined = (THREE: HandParams['THREE'], a: THREE_NS.BufferGeometry, b: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry => {
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv'] as const) {
    const first = a.getAttribute(name)
    const second = b.getAttribute(name)
    const values = new Float32Array(first.array.length + second.array.length)
    values.set(first.array as ArrayLike<number>, 0)
    values.set(second.array as ArrayLike<number>, first.array.length)
    out.setAttribute(name, new THREE.BufferAttribute(values, first.itemSize))
  }
  const offset = a.getAttribute('position').count
  out.setIndex([...Array.from(a.getIndex()!.array), ...Array.from(b.getIndex()!.array, (index) => index + offset)])
  a.dispose()
  b.dispose()
  return out
}

/** The palm of a hand (`HAND_SHAPE`) and the wrist ball it turns on, one mesh in the hand group `hg` (its origin on the joint); answers it. */
export const buildPalm = ({ THREE, add, hg, handM }: Pick<HandParams, 'THREE' | 'add' | 'hg' | 'handM'>): THREE_NS.Mesh => {
  const palm = new THREE.SphereGeometry(HAND_SHAPE.palmHalfWidth, 14, 10)
  palm.scale(HAND_SHAPE.palmHalfThickness / HAND_SHAPE.palmHalfWidth, HAND_SHAPE.palmHalfLength / HAND_SHAPE.palmHalfWidth, 1)
  palm.translate(0, -HAND_SHAPE.palmMiddle, 0)
  // the wrist is as thick as the palm and as wide as the joint: a round ball wider than the palm stood out of its back and front
  const wrist = new THREE.SphereGeometry(HAND_SHAPE.wrist, 12, 8)
  wrist.scale(HAND_SHAPE.palmHalfThickness / HAND_SHAPE.wrist, 1, 1)
  return add(hg, joined(THREE, palm, wrist), handM, 0, 0, 0)
}

export const buildHand = ({ THREE, add, hg, handM, s, detailed }: HandParams) => {
  const fingers: THREE_NS.Group[] = []
  if (!detailed) return { fingers, th: null }
  for(let f=0;f<4;f++){const fg=new THREE.Group();fg.position.set(0,-.078,.027-f*.018);hg.add(fg);const len=[.034,.038,.036,.03][f]!;
    add(fg,new THREE.CylinderGeometry(.0105,.0105,len,8).translate(0,-len/2,0),handM,0,0,0);const f2=new THREE.Group();f2.position.y=-len;fg.add(f2);
    add(f2,new THREE.CylinderGeometry(.0105,.009,len*.85,8).translate(0,-len*.42,0),handM,0,0,0);add(f2,new THREE.SphereGeometry(.0095,8,6),handM,0,-len*.85,0);fingers.push(fg,f2);}
  const th=new THREE.Group();th.position.set(-s*.018,-HAND_SHAPE.thumbRoot,.034);th.rotation.set(-.5,0,-s*.45);hg.add(th);add(th,new THREE.CylinderGeometry(.012,.01,.045,8).translate(0,-.022,0),handM,0,0,0);add(th,new THREE.SphereGeometry(.01,8,6),handM,0,-.045,0);
  return { fingers, th }
}
