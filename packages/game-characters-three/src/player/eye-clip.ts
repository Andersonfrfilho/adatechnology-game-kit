import type { Three, THREE_NS } from '../three'
import type { AvatarViewMode } from './head-hiding'

export type EyeClip = {
  setView(mode: AvatarViewMode, camera: THREE_NS.Object3D | null): void
}

export type EyeClipOptions = {
  /** What is cut: the whole body below the head (trunk, arms, hips and legs), each part only where the cuts take it. */
  readonly roots: readonly THREE_NS.Object3D[]
  /**
   * The joint the head turns on (the top of the neck). With the camera it bounds what a real head hides from its own eyes: what lies behind the line from the eye
   * down to this joint (the tops of the shoulders, the collar, the back) is not drawn; what lies ahead of it and below (the chest, the belly, the hips, the legs)
   * is. Its +x is the head's side to side, its +z the way the face looks.
   */
  readonly neck: THREE_NS.Object3D
  /** Metres past the camera's near plane the lens cut stands (default `LENS_MARGIN`). */
  readonly nearMargin?: number
}

/** The lens cut stands this far past the near plane, metres: a part that close is a blur of colour at best, a sliver at worst. */
export const LENS_MARGIN = 0.025

type Drawable = THREE_NS.Object3D & { material?: THREE_NS.Material | THREE_NS.Material[] }
type Saved = { material: THREE_NS.Material; planes: THREE_NS.Plane[] | null }

const isDrawable = (object: THREE_NS.Object3D): boolean => {
  const flagged = object as THREE_NS.Object3D & { isMesh?: boolean; isSprite?: boolean; isPoints?: boolean }
  return Boolean(flagged.isMesh || flagged.isSprite || flagged.isPoints)
}

/**
 * Cuts the body for one camera, the first-person one, so its own eyes see it whole: what a real head hides from them (the tops of the shoulders, the collar, the
 * back) is not drawn, the chest, the belly, the hips, the legs and the feet are. The head cut is a plane through the camera itself and the neck joint: a plane
 * that holds the camera is seen edge-on from it, so no line of sight ever enters a part through the cut and the body never shows its inside (an open trunk, the
 * tops of the thighs as discs, a crust of shirt). A second cut, at the lens, keeps every part out of the camera's near plane: a leg the eye stands right over
 * never shows as a sliver across the view. The planes go on the materials only while that camera draws them (`clippingPlanes`, world space) and come off after,
 * so shadows, mirrors and the third person keep the whole body. The renderer's `localClippingEnabled` is switched on the first time: it takes effect from the
 * next frame.
 */
export const createEyeClip = (THREE: Three, options: EyeClipOptions): EyeClip => {
  let isCutting = false
  let viewCamera: THREE_NS.Object3D | null = null
  const head = new THREE.Plane()
  const lens = new THREE.Plane()
  const planes = [head, lens]
  const cameraAt = new THREE.Vector3()
  const neckAt = new THREE.Vector3()
  const down = new THREE.Vector3()
  const side = new THREE.Vector3()
  const face = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const margin = options.nearMargin ?? LENS_MARGIN
  const place = (camera: THREE_NS.Object3D): void => {
    camera.getWorldPosition(cameraAt)
    options.neck.getWorldPosition(neckAt)
    side.set(1, 0, 0).transformDirection(options.neck.matrixWorld)
    face.set(0, 0, 1).transformDirection(options.neck.matrixWorld)
    // the line from the eye down to the neck joint; a camera standing on the joint itself takes the head's own down
    down.subVectors(neckAt, cameraAt)
    if (down.lengthSq() < 1e-8) down.set(0, -1, 0).transformDirection(options.neck.matrixWorld)
    normal.crossVectors(down, side).normalize()
    if (normal.dot(face) < 0) normal.negate()
    head.setFromNormalAndCoplanarPoint(normal, cameraAt)
    // the lens cut: what lies nearer the camera than its near plane and the margin, along where it looks
    camera.getWorldDirection(forward)
    const near = (camera as THREE_NS.Object3D & { near?: number }).near ?? 0
    lens.setFromNormalAndCoplanarPoint(forward, cameraAt.addScaledVector(forward, near + margin))
  }
  const drawables: Drawable[] = []
  for (const root of options.roots) root.traverse((object) => isDrawable(object) && drawables.push(object))
  for (const drawable of drawables) {
    const previousBefore = drawable.onBeforeRender
    const previousAfter = drawable.onAfterRender
    let saved: Saved[] = []
    drawable.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      previousBefore.call(drawable, renderer, scene, camera, geometry, material, group)
      if (!isCutting || camera !== viewCamera) return
      renderer.localClippingEnabled = true
      place(camera)
      const drawn = Array.isArray(drawable.material) ? drawable.material : [material]
      saved = drawn.map((entry) => ({ material: entry, planes: entry.clippingPlanes }))
      for (const entry of drawn) entry.clippingPlanes = planes
    }
    drawable.onAfterRender = (renderer, scene, camera, geometry, material, group) => {
      previousAfter.call(drawable, renderer, scene, camera, geometry, material, group)
      for (const entry of saved) entry.material.clippingPlanes = entry.planes
      saved = []
    }
  }

  return {
    setView(mode, camera) {
      isCutting = mode === 'first' && camera !== null
      viewCamera = camera
    },
  }
}
