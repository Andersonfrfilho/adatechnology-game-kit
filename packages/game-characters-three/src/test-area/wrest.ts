import type { THREE_NS, Three } from '../three'

/** A gun wrested out of the hands that hold it, whoever does it: how it is pulled, and how it comes from the hand on its barrel into the one on its grip. */

/** From his axis to the gun: an arm not quite stretched, and a fist's. */
export const ARM = { seize: 0.46, knock: 0.6 } as const
/** The hand goes to the gun, and the gun out of the hands that had it, seconds; the share of the latter at which they open. */
export const REACHES = 0.32, WRESTS = 0.42, OPENS = 0.55
/** His other hand takes the grip, and the first one leaves the barrel, seconds. */
export const TAKES = 1.4, LEAVES = 0.25
/** Meanwhile the first one brings it in before him, in this long: its place in his space (metres; `across` toward that hand, for a gun with its `muzzle` this far from its origin) and the muzzle turned out to that side and this far back to him, radians. */
export const NEAR = { across: 0.02, muzzle: 0.13, up: 1.32, ahead: 0.42, yaw: 0.2, seconds: 0.36 } as const
/** He stands with the gun this far to the side of the hand he seizes it by, metres. */
export const ASIDE = 0.12
/** The stature `NEAR` is given for, metres. */
export const STATURE = 1.75
/** The share of it after which the other hand has the grip. */
export const GRIPS = 0.35
/**
 * Where a seized gun is brought, in the space of the body that holds it (+z its front, +x its left): `held` while they pull at it, `wrested` as the hands open: turned out of the wrist and up,
 * against the index in its guard. Metres and radians.
 */
export const PULL = {
  held: { by: [-0.04, 0.015, 0.05], yaw: 0.1, pitch: 0.05 },
  wrested: { by: [-0.1, 0.05, 0.15], yaw: -0.65, pitch: 0.3 },
  shake: 0.014,
  /** A gun that stays in a hand that was hit. */
  jolt: { by: [0.1, -0.12, -0.03], yaw: 0.5, pitch: -0.25, seconds: 0.45 },
} as const
/** A gun knocked out of a hand: off to the side, up a little, and turning. */
export const FLIES = { across: 1.7, up: 1.1, back: 0.5, spin: [3, 9, 5] } as const
/** The fastest a gun is brought in, m/s, and how much faster than the mean an eased move goes at its middle. */
const BROUGHT_AT = 2.5, EASE_PEAK = 1.5
export const eased = (x: number): number => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
type Pull = { readonly by: readonly [number, number, number]; readonly yaw: number; readonly pitch: number }

/** What the pulls do to the gun in the hands that hold it (`GunnerGun.tool.strain`), in the space of their body. */
export const createStrain = (THREE: Three) => {
  const strain = { by: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0), tip = new THREE.Quaternion()
  return {
    strain,
    /** `mirror`: the pulls are for a gun in the right hand (1); in the left they are the mirror of it (-1). `t`: the clock of the shaking. */
    pull(from: Pull | null, to: Pull | null, share: number, { mirror, t, shake = 0 }: { readonly mirror: number; readonly t: number; readonly shake?: number }): void {
      const mix = (pick: (pull: Pull) => number): number => (from ? pick(from) : 0) * (1 - share) + (to ? pick(to) : 0) * share
      strain.by.set(mix(({ by }) => by[0]), mix(({ by }) => by[1]), mix(({ by }) => by[2]))
      strain.by.x = mirror * strain.by.x + shake * Math.sin(t * 23)
      strain.by.z += shake * Math.sin(t * 17 + 1)
      strain.turn.setFromAxisAngle(yAxis, mirror * mix(({ yaw }) => yaw) + shake * 3 * Math.sin(t * 19)).multiply(tip.setFromAxisAngle(xAxis, -mix(({ pitch }) => pitch)))
    },
  }
}

/** The gun on its way from where it was wrested to before the body that has it now, in that body's space; `at` is the frame `GunnerGun.tool.regain` follows. */
export const createBringingIn = (THREE: Three) => {
  const at = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const from = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, near = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const local = new THREE.Matrix4(), unit = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0)
  /** What stands at `world`, in the space of `root`. */
  const into = (root: THREE_NS.Object3D, world: THREE_NS.Matrix4, position: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion): void => {
    root.updateWorldMatrix(true, false)
    local.copy(root.matrixWorld).invert().multiply(world).decompose(position, quaternion, unit)
  }
  /** How long it takes: longer for what has farther to go (a long gun turned about in the hands). */
  let seconds: number = NEAR.seconds
  return {
    at,
    into,
    /** `side`: the hand on its barrel. */
    start(root: THREE_NS.Object3D, model: THREE_NS.Object3D, side: 'R' | 'L', muzzle: number, stature: number): void {
      into(root, model.matrixWorld, from.position, from.quaternion)
      const seizes = side === 'L' ? 1 : -1
      // to the side of the hand on the barrel the muzzle points, the grip to the other; half of what a barrel is longer goes to each hand
      near.position.set(seizes * (NEAR.across - (muzzle - NEAR.muzzle) / 2), NEAR.up * (stature / STATURE), NEAR.ahead)
      near.quaternion.setFromAxisAngle(yAxis, (seizes > 0 ? 0 : Math.PI) + seizes * NEAR.yaw)
      seconds = Math.max(NEAR.seconds, (from.position.distanceTo(near.position) * EASE_PEAK) / BROUGHT_AT)
      at.position.copy(from.position)
      at.quaternion.copy(from.quaternion)
    },
    update(t: number): void {
      const share = eased(t / seconds)
      at.position.lerpVectors(from.position, near.position, share)
      at.quaternion.slerpQuaternions(from.quaternion, near.quaternion, share)
    },
  }
}
