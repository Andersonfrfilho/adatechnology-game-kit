import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { BodyLevel } from '../bones'
import type { AnatomyLayer } from './asset-types'
import { buildAnatomy } from './build'
import type { AnatomyBuilt } from './build'
import type { LoadedAnatomy } from './build'
import { loadAnatomy, loadedAnatomy } from './load'

/** The layers of the asset each flag of a level shows: the skeleton is the bones and their cartilages (intervertebral discs, costal cartilages). */
const LAYERS_OF = { bones: ['bone', 'cartilage'] } as const satisfies Readonly<Record<string, readonly AnatomyLayer[]>>

export type AnatomyLevels = {
  /** Shows what `level` shows: builds it the first time (after the asset loads), hides the rest. */
  show(level: BodyLevel): void
  /** Resolves when what the current level shows is built and shown. */
  ready(): Promise<void>
  follow(posed: pure.PosedSkeleton): void
  /** Stops a build that has not landed yet (the meshes already built go with the mannequin's root). */
  dispose(): void
}

/**
 * The anatomy layers of a mannequin (spec 027, niveis-musculos-orgaos.md): nothing is loaded or built until a level shows it, then the asset is loaded once for the page and the
 * body's pieces once for the body.
 */
export const createAnatomyLevels = (THREE: Three, skeleton: pure.Skeleton, nodes: ReadonlyMap<string, THREE_NS.Object3D>, material: (layer: AnatomyLayer) => THREE_NS.Material): AnatomyLevels => {
  let current: BodyLevel | undefined
  let bones: AnatomyBuilt | undefined
  let pending: Promise<void> = Promise.resolve()
  let disposed = false
  const apply = (): void => bones?.setVisible(current?.bones ?? false)
  return {
    show(level) {
      current = level
      apply()
      if (level.bones && !bones) {
        const build = (loaded: LoadedAnatomy): void => {
          if (disposed || bones) return
          bones = buildAnatomy(THREE, skeleton, nodes, { bone: material('bone'), cartilage: material('cartilage') }, loaded, LAYERS_OF.bones)
          apply()
        }
        const now = loadedAnatomy()
        if (now) build(now)
        else pending = loadAnatomy().then(build)
      }
    },
    ready: () => pending,
    follow(posed) {
      if (bones) bones.follow(posed)
    },
    dispose() {
      disposed = true
    },
  }
}
