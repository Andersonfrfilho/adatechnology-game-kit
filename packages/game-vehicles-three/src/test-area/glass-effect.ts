import type { Vec3 } from '@adatechnology/game-contracts'
import type { VehicleEffectEvent } from './bodywork-effect'
import type { VehicleEffectIds } from './types'

/** What a part's id says of a pane: the vehicle names its glass parts so (`glass_*`, `window_*`, `windshield`, `rear_window`, `pane_*`). */
const GLASS_PART = /glass|window|windshield|pane_/

/** An effect the glass of a vehicle asks for, at a point of the world. */
export type GlassEffectRequest = { readonly effect: string; readonly point: Vec3; readonly normal?: Vec3 }

/**
 * The effects the glass events of one hit ask for, one per pane. A car has two kinds of glass and each breaks its own way: a tempered pane (side and
 * rear windows) lets go whole (`fracture`), and asks for `glass`; a laminated pane (a windshield, armoured glass) is pierced or cracked and stays in its
 * frame (`hole`, `crack` with no `fracture`), and asks for `glassChip` at the hit. A pane that shattered asks for nothing else: the hole the round made
 * in it went with the pane.
 */
export function glassEffectsOf(events: readonly VehicleEffectEvent[], ids: Pick<VehicleEffectIds, 'glass' | 'glassChip'>): GlassEffectRequest[] {
  const byPane = new Map<string, GlassEffectRequest & { readonly shattered: boolean }>()
  for (const e of events) {
    const part = e.part ?? ''
    const point = e.point ?? e.worldPoint
    if (!point || !GLASS_PART.test(part)) continue
    const shattered = e.type === 'fracture'
    if (!shattered && e.type !== 'hole' && e.type !== 'crack') continue
    const known = byPane.get(part)
    if (known?.shattered || (known && !shattered)) continue
    byPane.set(part, shattered ? { effect: ids.glass, point, shattered } : { effect: ids.glassChip, point, shattered, ...(e.worldNormal ? { normal: e.worldNormal } : {}) })
  }
  return [...byPane.values()].map(({ effect, point, normal }) => ({ effect, point, ...(normal ? { normal } : {}) }))
}

/** Whether an event is of a pane: the module leaves those to `glassEffectsOf`. */
export const isGlassEvent = (event: VehicleEffectEvent): boolean => GLASS_PART.test(event.part ?? '') && (event.type === 'fracture' || event.type === 'hole' || event.type === 'crack')
