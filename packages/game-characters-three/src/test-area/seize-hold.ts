import type { HeldAnchor, HeldTool } from '../mannequin/held-tool'
import type { Three } from '../three'

/** How far back from the muzzle the middle of the palm lies, half a palm and a little (metres), and how thick the palm is over what it lies on. */
const BEHIND_MUZZLE = 0.05
const PALM = 0.017
/** The fingers slant from straight across the gun toward the hands that hold it, and the palm lies this far round from its top to the side the arm comes from, radians: straight over the top the wrist was 60 degrees short of it. */
const SLANT = 0.6, ROLL = 1

/** A barrel past this far from the gun's origin is out of the reach of whoever has it by the grip too: a long gun is seized here, ahead of the forend. */
const SEIZED_MOST = 0.62
/** The front end a gun is seized by: its muzzle, or as far along a long one. */
export const seizedTo = (muzzle: number): number => Math.min(muzzle, SEIZED_MOST)

/** Another's hand over the front of a gun that someone holds out toward him: the palm on the upper side of the barrel or the slide, the fingers over the top of it. */
export type SeizeHold = HeldTool & {
  /** Where the gun is, in the space of the body that seizes it. */
  readonly placed: HeldAnchor
  /** How far the hand is off it, 0 on it to 1 the body's own. */
  off: number
}

export const createSeizeHold = (THREE: Three, side: 'R' | 'L', gun: { readonly id: string; readonly solids?: HeldTool['solids']; readonly muzzle: { readonly x: number; readonly y: number } }): SeizeHold => {
  const solids = gun.solids ?? []
  const along = seizedTo(gun.muzzle.x) - BEHIND_MUZZLE
  /** The top of the gun where the palm lies: the highest of its blocks there. */
  const top = solids.reduce((high, { center, half, axes }) => {
    const reach = (axis: number): number => axes.reduce((sum, way, i) => sum + Math.abs(way[axis]!) * half[i]!, 0)
    return Math.abs(center[0] - along) < reach(0) ? Math.max(high, center[1] + reach(1)) : high
  }, gun.muzzle.y)
  const low = solids.reduce((least, { center, half, axes }) => {
    const reach = (axis: number): number => axes.reduce((sum, way, i) => sum + Math.abs(way[axis]!) * half[i]!, 0)
    return Math.abs(center[0] - along) < reach(0) ? Math.min(least, center[1] - reach(1)) : least
  }, top)
  // he faces the muzzle: his right hand comes from the gun's left (-z) and reaches across to its right
  const out = side === 'R' ? 1 : -1
  const across = new THREE.Vector3(-Math.sin(SLANT), 0, out * Math.cos(SLANT)), up = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), -out * ROLL)
  across.addScaledVector(up, -across.dot(up)).normalize()
  const middle = new THREE.Vector3(along, (top + low) / 2, 0)
  const deep = (top - low) / 2 * Math.cos(ROLL) + 0.013 * Math.sin(ROLL)
  const working: HeldAnchor = {
    offset: middle.addScaledVector(up, deep + PALM).addScaledVector(across, -0.012),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, new THREE.Vector3().crossVectors(across, up))),
  }
  const placed = { offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const at = new THREE.Vector3(), turn = new THREE.Quaternion()
  const pose = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
  const targets = { [side]: pose, working: side } as ReturnType<HeldTool['place']>
  const model = new THREE.Group()
  const released = { working: 1, support: 1 }
  let off = 1
  return {
    id: `seized:${gun.id}`,
    side,
    hands: 1,
    model,
    working,
    workingNow: working,
    support: null,
    ...(solids.length > 0 ? { solids } : {}),
    hafts: { working: { along: 0.026, depth: 0.033, half: 0.013 }, support: null },
    placed,
    get released() {
      released.working = off
      return released
    },
    get off() {
      return off
    },
    set off(share) {
      off = share
    },
    motionOf: () => undefined,
    place() {
      at.copy(working.offset).applyQuaternion(placed.quaternion).add(placed.offset).toArray(pose.position)
      turn.multiplyQuaternions(placed.quaternion, working.quaternion).toArray(pose.quaternion)
      return targets
    },
    dispose() {
      // eslint-disable-next-line kit/no-bare-remove -- a frame the hand is laid on, nothing drawn is in it
      model.removeFromParent()
    },
  }
}
