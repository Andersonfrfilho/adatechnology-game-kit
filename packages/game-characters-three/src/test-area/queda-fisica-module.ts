import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import type { ActiveFall, FallMetrics, FallState } from '@adatechnology/game-characters'
import type { ModuleArea, ModuleHost, TestableModule } from '@adatechnology/game-contracts'
import { isPhysicsServices } from '@adatechnology/game-physics'

import { createMannequin } from '../mannequin'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/**
 * The physical-fall prototype (`poc/queda-fisica`, page `?queda=fisica`): one adult mannequin standing on the room's floor, drawn from an active ragdoll in the room's physics
 * (`createActiveFall` of game-characters, over the room's Jolt world and its fixed step). The checks drive it through `quedaFisica`: a shove at the chest or a blast, then it lies,
 * finds the nearest get-up clip and stands. Measurement, not product: the room's other areas do not see it.
 */
export const QUEDA_FISICA_AREA_ID = 'queda_fisica_area'

export type QuedaFisicaApi = {
  /** The room's physics is there and the body stands. */
  readonly ready: boolean
  readonly state: FallState | 'none'
  readonly metrics: FallMetrics | null
  /** Seconds since the last hit (the room's fixed steps). */
  readonly time: number
  /** Puts the body back standing where it was made. */
  reset(): void
  /** A shove of `impulse` N s toward `direction` (x, z) at the chest; `conscious` false: limp. */
  push(direction: readonly [number, number], impulse?: number, conscious?: boolean): void
  /** A blast `distance` metres away along `from` (x, z) of `tnt` kg. */
  blast(from: readonly [number, number], distance?: number, tnt?: number): boolean
}

export type QuedaFisicaModule = TestableModule & { readonly quedaFisica: QuedaFisicaApi }

const SHOVE_IMPULSE = 160
const BLAST_DISTANCE = 2.5
const BLAST_TNT = 2
const BLAST_HEIGHT = 0.3
const BLAST_RADIUS = 12

export const createQuedaFisicaModule = (options: { readonly locale?: string } = {}): QuedaFisicaModule => {
  const en = options.locale === 'en'
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
  const posed = pure.createPosedSkeleton(skeleton)
  let host: ModuleHost | null = null
  let mannequin: Mannequin | null = null
  let fall: ActiveFall | null = null
  let starts: ReturnType<typeof getUpStartsOf> | null = null
  let stopPhase: (() => void) | null = null
  let time = 0

  /** The fall over the room's world, made once its physics is there. */
  const ensure = (): ActiveFall | null => {
    if (fall) return fall
    const services = host?.physics
    if (!isPhysicsServices(services)) return null
    starts ??= getUpStartsOf(skeleton)
    fall = createActiveFall({ world: services.world, skeleton, at: [0, 0], starts })
    stopPhase = services.loop.add(
      {
        beforeStep: (h) => {
          time += h
          fall?.beforeStep(h)
        },
      },
      'actors',
    )
    return fall
  }

  const reset = (): void => {
    stopPhase?.()
    stopPhase = null
    fall?.dispose()
    fall = null
    time = 0
    ensure()
  }

  const api: QuedaFisicaApi = {
    get ready() {
      return ensure() !== null && mannequin !== null
    },
    get state() {
      return fall?.state ?? 'none'
    },
    get metrics() {
      return fall?.metrics ?? null
    },
    get time() {
      return time
    },
    reset,
    push(direction, impulse = SHOVE_IMPULSE, conscious = true) {
      reset()
      const length = Math.hypot(direction[0], direction[1]) || 1
      time = 0
      fall?.push([(direction[0] / length) * impulse, 0, (direction[1] / length) * impulse], conscious)
    },
    blast(from, distance = BLAST_DISTANCE, tnt = BLAST_TNT) {
      reset()
      const length = Math.hypot(from[0], from[1]) || 1
      time = 0
      return fall?.blast({ point: [(from[0] / length) * distance, BLAST_HEIGHT, (from[1] / length) * distance], energy: 0, tnt, radius: BLAST_RADIUS }) ?? false
    },
  }

  return {
    id: QUEDA_FISICA_AREA_ID,
    name: en ? 'Physical fall (prototype)' : 'Queda física (protótipo)',
    group: en ? 'Characters' : 'Personagens',
    items: () => [],
    area: (): ModuleArea => ({ placements: [], view: { eye: [4.5, 1.6, 0.5], target: [0, 0.7, 0] } }),
    quedaFisica: api,
    attach(lent) {
      host = lent
      const THREE = lent.THREE as Three
      const scene = lent.scene as THREE_NS.Object3D
      mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto' })
      scene.add(mannequin.root)
      const stopFrame = lent.onFrame(() => {
        const body = ensure()
        if (!body || !mannequin) return
        body.pose(posed)
        mannequin.apply(posed)
      })
      return () => {
        stopFrame()
        stopPhase?.()
        stopPhase = null
        fall?.dispose()
        fall = null
        // the mannequin's dispose takes it out of the scene and releases it (`discardObject3D`)
        mannequin?.dispose()
        mannequin = null
        host = null
      }
    },
  }
}
