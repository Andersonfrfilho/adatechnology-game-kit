/**
 * A survivor's hat worn as any covering of the kit is worn: drawn at the page's size, it is then carried out to hold the skin of the head (`encloseHead`) and the hair under it
 * is pressed under it (`tuckHair`), or a cloth hat lies over it, so neither the scalp nor the hair comes out through the crown.
 */
import { encloseHead } from '../../player/outfit-enclose'
import { radialCrossings } from '../../player/outfit-radial'
import { smoothNormals, subdivided, trianglesIn } from '../../player/outfit-surface'
import { tuckHair } from '../../player/outfit-tuck'
import { markShared } from '@adatechnology/game-shapes-three'

import type { Three, THREE_NS } from '../../three'

/** Cloth hats lie over the hair (a beret over a bun, a bandana over an afro); a stiff shell presses the hair under it instead. */
const CLOTH_KINDS: ReadonlySet<string> = new Set(['beret', 'bandana'])
/**
 * The longest edge of a cloth hat that the fit of the hat as drawn does not hold (m, in its own space): cloth bends anywhere, so it is drawn fine enough to follow what it lies
 * over. A cloth hat the fit as drawn already holds (a beret over a bald or short crown) keeps the triangles it was drawn with: drawing it fine there only multiplies them.
 */
const CLOTH_STEP = 0.02

const meshesUnder = (root: THREE_NS.Object3D): THREE_NS.Mesh[] => {
  const meshes: THREE_NS.Mesh[] = []
  root.traverse((object) => (object as THREE_NS.Mesh).isMesh && meshes.push(object as THREE_NS.Mesh))
  return meshes
}
const drapeable = (THREE: Three, mesh: THREE_NS.Mesh): void => {
  const fine = subdivided(THREE, mesh.geometry, CLOTH_STEP)
  smoothNormals(THREE, fine)
  mesh.geometry.dispose()
  mesh.geometry = fine
}

export type HatOnHeadParams = {
  /** The group the head is drawn in (the page's `Hd`): the hat, the skin and the hair are its children. */
  readonly space: THREE_NS.Object3D
  /** The middle of the head, in `space`. */
  readonly centre: THREE_NS.Vector3
  readonly hat: readonly THREE_NS.Object3D[]
  readonly skin: readonly THREE_NS.Mesh[]
  readonly hair: readonly THREE_NS.Mesh[]
  readonly kind: string
  /** What else decides the drawn head under the hat (hair style, face features, the hat's extras): two heads with the same key are drawn the same. */
  readonly key: string
}

/** Whether no point of what lies under the hat (skin and hair, in `space`) comes out past the hat's outer face along its direction from the middle of the head. */
const holds = (THREE: Three, hat: readonly THREE_NS.Object3D[], under: readonly (readonly THREE_NS.Triangle[])[], space: THREE_NS.Object3D, centre: THREE_NS.Vector3): boolean => {
  space.updateWorldMatrix(true, true)
  const shell = radialCrossings(THREE, centre, hat.flatMap((part) => trianglesIn(THREE, part, space)))
  const isOut = (point: THREE_NS.Vector3): boolean => {
    const out = point.clone().sub(centre)
    const outer = shell(out).at(-1)
    return outer !== undefined && out.length() > outer
  }
  return !under.some((triangles) => triangles.some((triangle) => isOut(triangle.a) || isOut(triangle.b) || isOut(triangle.c)))
}

const fitHatOnHead = (THREE: Three, params: HatOnHeadParams): void => {
  const { space, centre, hat, hair, kind } = params
  if (hat.length === 0) return
  space.updateWorldMatrix(true, true)
  const skin = params.skin.map((mesh) => trianglesIn(THREE, mesh, space))
  if (CLOTH_KINDS.has(kind)) {
    const under = [...skin, ...hair.map((mesh) => trianglesIn(THREE, mesh, space))]
    const asDrawn = hat.map((part) => encloseHead(THREE, part, { skin: under, space, centre }))
    if (holds(THREE, hat, under, space, centre)) return
    for (const putBack of asDrawn) putBack()
    for (const mesh of hat.flatMap(meshesUnder)) drapeable(THREE, mesh)
    for (const part of hat) encloseHead(THREE, part, { skin: under, space, centre })
    return
  }
  for (const part of hat) encloseHead(THREE, part, { skin, space, centre })
  // every survivor hat is open below, the motorcycle helmet too: hair the shell does not hold comes out under its rim
  tuckHair(THREE, { hair, cover: hat, space, centre, isOpen: true, skin: skin.flat() })
}

/** The meshes a fitted hat changes, in a fixed order: the hat's own and the hair's. */
const fittedMeshesOf = (params: HatOnHeadParams): THREE_NS.Mesh[] => [...params.hat.flatMap(meshesUnder), ...params.hair]

/**
 * The fits made, per three namespace: the head under a hat is drawn the same by every person builder (nothing of the builder's options reaches it), so a fit is made once for the
 * whole program, not once per builder. A fit takes hundreds of milliseconds (`tuckHair` casts rays from every point of the hair); made per builder it was made again for every
 * cast, crowd and room that makes its own builder. The keys are the hat kinds times the hair styles and faces: a bounded set.
 */
const fitsByThree = new WeakMap<Three, Map<string, readonly THREE_NS.BufferGeometry[]>>()

/**
 * A survivor's head is drawn the same for the same hat, hair and face (the builder scales the body around it), so the fit is made once per such head and its geometry shared,
 * marked so releasing one survivor does not free what the others draw.
 */
export const createHatFitter = (THREE: Three): ((params: HatOnHeadParams) => void) => {
  const fitted = fitsByThree.get(THREE) ?? new Map<string, readonly THREE_NS.BufferGeometry[]>()
  fitsByThree.set(THREE, fitted)
  return (params) => {
    if (params.hat.length === 0) return
    const meshes = fittedMeshesOf(params)
    const key = `${params.kind}|${meshes.length}|${params.key}`
    const known = fitted.get(key)
    if (known) {
      meshes.forEach((mesh, index) => {
        mesh.geometry.dispose()
        mesh.geometry = known[index] as THREE_NS.BufferGeometry
      })
      return
    }
    // the fit is made in the head's own space, cut off from the body it is drawn on: through the body's scale the head's triangles come out a rounding apart from one body
    // to another, and a fit shared by every body must be the same whichever body made it first
    const { space } = params
    const body = space.parent
    space.parent = null
    try {
      fitHatOnHead(THREE, params)
    } finally {
      space.parent = body
      space.updateWorldMatrix(true, true)
    }
    const geometries = fittedMeshesOf(params).map((mesh) => mesh.geometry)
    markShared(...geometries)
    fitted.set(key, geometries)
  }
}
