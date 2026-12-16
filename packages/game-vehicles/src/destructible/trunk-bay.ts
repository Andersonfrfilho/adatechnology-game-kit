/** The luggage space under a lid that opens: a tub lined in carpet and the rubber seal along its rim, so the opening never shows the dark inside of the body. */
import type { BufferGeometry, Material, Mesh } from '../three-types'
import type { Three } from '../types'
import type { LidBay, TrunkLip } from './lid-opening'

/** The seal's section, metres. */
const TRUNK_SEAL = 0.025
/** How far the seal sits down into the sill or the floor under it, so its underside never lies in their plane, metres. */
const SEAL_INTO_SILL = 0.002

/** The carpet of the trunk: a lit dark grey, never black. */
export const TRUNK_CARPET_COLOR = '#3a3c3f'
export const TRUNK_CARPET_ROUGHNESS = 0.95

/**
 * A carpet as the tub draws it (lit, seen from inside: `BackSide`), for a host's warm-up to draw once. Its program is the one of the first trunk
 * a blast or a hand opens in play, which would link in that frame otherwise.
 */
export function trunkCarpetMaterial(THREE: Three): Material {
  return new THREE.MeshStandardMaterial({ color: TRUNK_CARPET_COLOR, roughness: TRUNK_CARPET_ROUGHNESS, metalness: 0, flatShading: false, side: THREE.BackSide })
}

export type TrunkBayParams = {
  /** The tub, already held inside the body's skin (`lidOpeningOf`): the tub is never sized by the lid's damage zone, which reaches past the body. */
  readonly bay: LidBay
  /** The carpet (seen from inside the tub) and the seal's rubber: lit materials, never black. */
  readonly carpet: Material
  readonly seal: Material
}

/** The tub and the seal, in the vehicle's coordinates, for the caller to add to the vehicle. */
export function buildTrunkBay(THREE: Three, params: TrunkBayParams): Mesh[] {
  const { x0, x1, floor, top, halfWidth, lip } = params.bay
  const length = x1 - x0
  const width = 2 * halfWidth
  if (length <= 0 || width <= 0 || top <= floor) return []
  params.carpet.side = THREE.BackSide
  // the box is seen from inside, through its open top: the top face is not drawn, nor its rear panel where a lip takes it (`lipOf`)
  const open = new THREE.MeshBasicMaterial({ visible: false })
  const tub = new THREE.Mesh(new THREE.BoxGeometry(length, top - floor, width), [params.carpet, lip ? open : params.carpet, open, params.carpet, params.carpet, params.carpet])
  tub.position.set((x0 + x1) / 2, (floor + top) / 2, 0)
  const meshes = [tub, ...(lip ? lipMeshes(THREE, { bay: params.bay, lip, carpet: params.carpet, seal: params.seal }) : [rimSeal(THREE, { x: x0, y: top, width, seal: params.seal })])]
  for (const mesh of meshes) {
    mesh.castShadow = false
    mesh.userData.noFollow = true
    mesh.userData.trunkBay = true
  }
  return meshes
}

type RimSealParams = { readonly x: number; readonly y: number; readonly width: number; readonly seal: Material }

/** The rubber along the rear edge of the opening, under it. */
function rimSeal(THREE: Three, { x, y, width, seal }: RimSealParams): Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(TRUNK_SEAL, TRUNK_SEAL, width - TRUNK_SEAL), seal)
  mesh.position.set(x + TRUNK_SEAL / 2, y - TRUNK_SEAL / 2, 0)
  return mesh
}

type LipMeshesParams = { readonly bay: LidBay; readonly lip: TrunkLip; readonly carpet: Material; readonly seal: Material }

/**
 * The rear of the tub under a lip: the back panel stands to the tub's top only outside the opening's uprights, and between them it stops at the lip,
 * where a sill reaches back to the rear skin; the seal runs along the sill's rear edge.
 */
function lipMeshes(THREE: Three, { bay, lip, carpet, seal }: LipMeshesParams): Mesh[] {
  const lining = carpet.clone()
  lining.side = THREE.DoubleSide
  const { x0, floor, top, halfWidth } = bay
  const half = lip.halfWidth
  const sillBack = lip.back
  const plane = (geometry: BufferGeometry): Mesh => new THREE.Mesh(geometry, lining)
  const meshes: Mesh[] = []
  if (lip.y > floor) {
    // the panel under the lip, between the uprights, and the sill from it back to the skin
    const low = plane(new THREE.PlaneGeometry(2 * half, lip.y - floor).rotateY(Math.PI / 2))
    low.position.set(x0, (floor + lip.y) / 2, 0)
    const sill = plane(new THREE.PlaneGeometry(x0 - sillBack, 2 * half).rotateX(-Math.PI / 2))
    sill.position.set((x0 + sillBack) / 2, lip.y, 0)
    meshes.push(low, sill)
  }
  for (const side of [-1, 1]) {
    // the panel to the top outside the uprights, behind the lamps
    if (halfWidth > half) {
      const sidePanel = plane(new THREE.PlaneGeometry(halfWidth - half, top - floor).rotateY(Math.PI / 2))
      sidePanel.position.set(x0, (floor + top) / 2, side * (half + halfWidth) / 2)
      meshes.push(sidePanel)
    }
  }
  meshes.push(rimSeal(THREE, { x: sillBack, y: lip.y + TRUNK_SEAL - SEAL_INTO_SILL, width: 2 * half, seal }))
  return meshes
}
