/** The luggage space under a lid that opens: a tub lined in carpet and the rubber seal along its rim, so the opening never shows the dark inside of the body. */
import type { Material, Mesh } from '../three-types'
import type { Three } from '../types'
import type { LidBay } from './lid-opening'

/** The seal's section, metres. */
const TRUNK_SEAL = 0.025

export type TrunkBayParams = {
  /** The tub, already held inside the body's skin (`lidOpeningOf`): the tub is never sized by the lid's damage zone, which reaches past the body. */
  readonly bay: LidBay
  /** The carpet (seen from inside the tub) and the seal's rubber: lit materials, never black. */
  readonly carpet: Material
  readonly seal: Material
}

/** The tub and the seal, in the vehicle's coordinates, for the caller to add to the vehicle. */
export function buildTrunkBay(THREE: Three, params: TrunkBayParams): Mesh[] {
  const { x0, x1, floor, top, halfWidth } = params.bay
  const length = x1 - x0
  const width = 2 * halfWidth
  if (length <= 0 || width <= 0 || top <= floor) return []
  params.carpet.side = THREE.BackSide
  // the box is seen from inside, through its open top: the top face is not drawn
  const open = new THREE.MeshBasicMaterial({ visible: false })
  const tub = new THREE.Mesh(new THREE.BoxGeometry(length, top - floor, width), [params.carpet, params.carpet, open, params.carpet, params.carpet, params.carpet])
  tub.position.set((x0 + x1) / 2, (floor + top) / 2, 0)
  const seal = new THREE.Mesh(new THREE.BoxGeometry(TRUNK_SEAL, TRUNK_SEAL, width - TRUNK_SEAL), params.seal)
  seal.position.set(x0 + TRUNK_SEAL / 2, floor + TRUNK_SEAL / 2, 0)
  for (const mesh of [tub, seal]) {
    mesh.castShadow = false
    mesh.userData.noFollow = true
    mesh.userData.trunkBay = true
  }
  return [tub, seal]
}
