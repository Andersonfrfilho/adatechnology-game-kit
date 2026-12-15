import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { BodyLevel } from '../bones'
import type { AnatomyLayer } from './asset-types'
import { organBreathing } from './breathing'
import { buildAnatomy } from './build'
import type { AnatomyBuilt } from './build'
import type { LoadedAnatomy } from './build'
import { loadAnatomy, loadedAnatomy, loadOrgans } from './load'
import { buildMuscles } from './muscles'
import type { MusclesBuilt } from './muscles'

/** The layers of the asset each flag of a level shows: the skeleton is the bones and their cartilages (intervertebral discs, costal cartilages). */
const LAYERS_OF = { bones: ['bone', 'cartilage'] } as const satisfies Readonly<Record<string, readonly AnatomyLayer[]>>

export type AnatomyLevels = {
  /** Shows what `level` shows: builds it the first time (after the asset loads), hides the rest. */
  show(level: BodyLevel): void
  /** Resolves when what the current level shows is built and shown. */
  ready(): Promise<void>
  follow(posed: pure.PosedSkeleton, inhale?: number): void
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
  let muscles: MusclesBuilt | undefined
  let organs: AnatomyBuilt | undefined
  let breathe: ((inhale: number) => void) | undefined
  let pending: Promise<void> = Promise.resolve()
  let disposed = false
  const apply = (): void => {
    bones?.setVisible(current?.bones ?? false)
    muscles?.setVisible(current?.muscles ?? false)
    organs?.setVisible(current?.organs ?? false)
  }
  /** The muscles' one mesh goes where the joints' nodes are (they are children of the mannequin's root): its vertices are moved to the posed joints in that frame. */
  const rootOf = (): THREE_NS.Object3D => {
    const parent = nodes.get('pelvis')?.parent
    if (!parent) throw new Error('anatomy: the joints\' nodes have no parent')
    return parent
  }
  const materials = () => ({ bone: material('bone'), cartilage: material('cartilage'), muscle: material('muscle'), organ: material('organ') })
  const build = (loaded: LoadedAnatomy): void => {
    if (disposed || !current) return
    if (current.bones && !bones) bones = buildAnatomy(THREE, skeleton, nodes, materials(), loaded, LAYERS_OF.bones)
    if (current.muscles && !muscles) muscles = buildMuscles(THREE, skeleton, rootOf(), material('muscle'), loaded)
    apply()
  }
  return {
    show(level) {
      current = level
      apply()
      if (level.organs && !organs) {
        pending = loadOrgans().then((loaded) => {
          if (disposed || organs || !current?.organs) return
          const skeletonAsset = loadedAnatomy()
          if (skeletonAsset) build(skeletonAsset)
          organs = buildAnatomy(THREE, skeleton, nodes, materials(), loaded, ['organ'])
          breathe = organBreathing(organs, skeleton.measures.sections.torso.chest.depth)
          apply()
        })
      } else if ((level.bones && !bones) || (level.muscles && !muscles)) {
        const now = loadedAnatomy()
        if (now) build(now)
        else pending = loadAnatomy().then(build)
      }
    },
    ready: () => pending,
    follow(posed, inhale = 0) {
      if (current?.organs) breathe?.(inhale)
      if (bones) bones.follow(posed)
      if (muscles) muscles.follow(posed)
    },
    dispose() {
      disposed = true
    },
  }
}
