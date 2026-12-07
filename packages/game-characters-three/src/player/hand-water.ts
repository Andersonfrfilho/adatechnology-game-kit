/**
 * Water held in the cupped hands (drinking from the hands under a tap): a shallow pool on each palm, filled as the hands catch the stream and gone as the mouth drinks it.
 * One piece of the body for both views: the body draws it on its hands (`createPlayerAvatar`) and the first-person arms on theirs, each on a frame at the middle of the palm
 * turned as `HandPose` (x to the knuckles, y the back of the hand), so the water sits on the palm's side. The host says how full the hands are (`HandTargets.water`).
 * The pools hang on the hands only while there is water: empty hands carry nothing that a measure of the hand (its size, its fingers' turns) would take for part of it.
 * The water is the fluid SDK's water (`liquidBodyMaterial` of `game-render-three`, the one `game-fluids-three` draws a glass or a sink with): see-through, glossy, reflecting the scene.
 */
import { LIQUIDS } from '@adatechnology/game-fluids'
import type { LiquidDef } from '@adatechnology/game-fluids'
import { liquidBodyMaterial } from '@adatechnology/game-render-three'

import type { THREE_NS } from '../three'

import { HAND_GROUP_BASIS } from './arm-reach'

/** A frame at the middle of a palm turned as `HandPose`, in the frame of the object that carries it (`HandWaterAnchor.hand`). */
export type PalmFrame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

/** The object the water of one hand hangs on, and where the palm is in it (left out: the object is the palm's frame itself). */
export type HandWaterAnchor = { readonly hand: THREE_NS.Object3D; readonly palm?: PalmFrame }

/** The anchors of the right and the left hands. */
export type HandWaterAnchors = Readonly<Record<'R' | 'L', HandWaterAnchor>>

export interface HandWater {
  /** How full the cupped hands are now, 0..1 (`HandTargets.water`); 0 hides the water. */
  update(amount: number | undefined): void
  /** How full the water drawn now is, 0..1 (for the room's measures and the tests). */
  shown(): number
  /** The pools drawn, on the hands or not yet: a view that hides the hands hides these with them (`HeadHider.track`). */
  readonly pools: readonly THREE_NS.Object3D[]
  dispose(): void
}

/** A full handful on one palm (m): across the palm, its depth over the palm, along the fingers. Two palms side by side hold some 30 ml. */
const POOL = { across: 0.042, depth: 0.012, along: 0.048 } as const
/** The pool's middle over the palm's middle, toward the palm's side (the hand's -y), metres: the hollow of a cupped hand. */
const OVER_PALM = 0.016
/** The smallest share drawn: below it the hands are empty. */
const EMPTY = 0.02
/** The liquid the hands catch from a tap. */
const WATER_ID = 'water'

function waterDef(): LiquidDef {
  const water = LIQUIDS.find((liquid) => liquid.id === WATER_ID)
  if (!water) throw new Error(`game-fluids has no liquid '${WATER_ID}'`)
  return water
}

/** The water on the palms of `anchors`. */
export function createHandWater(T: typeof THREE_NS, anchors: HandWaterAnchors): HandWater {
  const geometry = new T.SphereGeometry(1, 16, 8)
  const material = liquidBodyMaterial(T, waterDef())
  const lift = new T.Vector3()
  const pools = (['R', 'L'] as const).map((side) => {
    const pool = new T.Mesh(geometry, material)
    pool.name = `hand_water_${side}`
    pool.castShadow = false
    pool.frustumCulled = false
    const { hand, palm } = anchors[side]
    if (palm) pool.quaternion.copy(palm.quaternion)
    return { pool, hand, palm }
  })
  let shown = 0
  return {
    update(amount) {
      const share = Math.min(1, Math.max(0, amount ?? 0))
      shown = share < EMPTY ? 0 : share
      for (const { pool, hand, palm } of pools) {
        if (shown === 0) {
          // eslint-disable-next-line kit/no-bare-remove -- the pool comes back with the next handful; its geometry and material go in dispose
          pool.removeFromParent()
          continue
        }
        if (pool.parent !== hand) hand.add(pool)
        // a little water lies flat in the hollow; more of it spreads and rises toward the palm's rim
        const spread = 0.55 + 0.45 * Math.sqrt(shown)
        pool.scale.set(POOL.along * spread, POOL.depth * shown, POOL.across * spread)
        lift.set(0, -OVER_PALM + POOL.depth * (1 - shown), 0)
        if (palm) lift.applyQuaternion(palm.quaternion).add(palm.position)
        pool.position.copy(lift)
      }
    },
    shown: () => shown,
    pools: pools.map(({ pool }) => pool),
    dispose() {
      for (const { pool } of pools) pool.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}

/**
 * The frame at the middle of the palm in a body's hand group, turned as `HandPose`: the group's `HAND_GROUP_BASIS`, `palm` metres from the wrist down the fingers (the
 * group's -y), as `createArmReach` reads a hand.
 */
export function palmFrameOf(T: typeof THREE_NS, side: 'R' | 'L', palm: number): PalmFrame {
  const { x, y, z } = HAND_GROUP_BASIS[side]
  return {
    position: new T.Vector3(0, -palm, 0),
    quaternion: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(...x), new T.Vector3(...y), new T.Vector3(...z))),
  }
}
