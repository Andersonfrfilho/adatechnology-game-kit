import type { THREE_NS } from '../three'

export type AvatarViewMode = 'first' | 'third'

export type HeadHider = {
  /** Hides the drawables under `root` too, for what is added to the hidden parts later (a garment). */
  track(root: THREE_NS.Object3D): void
  setView(mode: AvatarViewMode, camera: THREE_NS.Object3D | null): void
}

type Drawable = THREE_NS.Object3D & { material?: THREE_NS.Material | THREE_NS.Material[] }
type Flags = { material: THREE_NS.Material; colorWrite: boolean; depthWrite: boolean }

const isDrawable = (object: THREE_NS.Object3D): boolean => {
  const flagged = object as THREE_NS.Object3D & { isMesh?: boolean; isSprite?: boolean; isPoints?: boolean }
  return Boolean(flagged.isMesh || flagged.isSprite || flagged.isPoints)
}

/**
 * Draws nothing of the given objects for one camera: while that camera renders, the materials write neither colour nor depth. The materials stay visible
 * and untouched for every other pass (shadow, mirror, third person), and are restored after each draw, so a material shared with the hands comes back intact.
 * With `when` they are hidden only in the draws it answers true for (asked as each is drawn by that camera).
 */
export const createHeadHider = (roots: readonly THREE_NS.Object3D[], when?: (camera: THREE_NS.Camera) => boolean): HeadHider => {
  let isHiding = false
  let viewCamera: THREE_NS.Object3D | null = null
  const hook = (drawable: Drawable): void => {
    const previousBefore = drawable.onBeforeRender
    const previousAfter = drawable.onAfterRender
    // one entry per material of the drawable, kept from draw to draw: nothing is allocated per frame
    const saved: Flags[] = []
    let hidden = 0
    const hide = (material: THREE_NS.Material): void => {
      const flags = (saved[hidden] ??= { material, colorWrite: true, depthWrite: true })
      hidden++
      flags.material = material
      flags.colorWrite = material.colorWrite
      flags.depthWrite = material.depthWrite
      material.colorWrite = false
      material.depthWrite = false
    }
    drawable.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      previousBefore.call(drawable, renderer, scene, camera, geometry, material, group)
      if (!isHiding || camera !== viewCamera || (when && !when(camera))) return
      if (Array.isArray(drawable.material)) for (const entry of drawable.material) hide(entry)
      else hide(material)
    }
    drawable.onAfterRender = (renderer, scene, camera, geometry, material, group) => {
      previousAfter.call(drawable, renderer, scene, camera, geometry, material, group)
      // backwards: a material listed twice was saved the second time already hidden
      while (hidden > 0) {
        const flags = saved[--hidden]!
        flags.material.colorWrite = flags.colorWrite
        flags.material.depthWrite = flags.depthWrite
      }
    }
  }
  const trackRoot = (root: THREE_NS.Object3D): void => root.traverse((object) => isDrawable(object) && hook(object))
  for (const root of roots) trackRoot(root)

  return {
    track: trackRoot,
    setView(mode, camera) {
      isHiding = mode === 'first' && camera !== null
      viewCamera = camera
    },
  }
}
