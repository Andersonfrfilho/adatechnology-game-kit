import type { Vec3 } from '@adatechnology/game-contracts'
import type { VehicleEffectEvent } from './bodywork-effect'
import type { VehicleEffectIds } from './types'

/** A part as the vehicle describes it (`describe().parts`): its id and its tags, the role among them. */
export type DescribedPart = { readonly id: string; readonly material?: string; readonly tags?: readonly string[] }

/** The panes of a vehicle, by what its model says each part is (glass, with the role of a pane), never by how the part is named: a lamp's glass lens and a `window_switch` are not panes. */
export const paneIdsOf = (parts: readonly DescribedPart[]): ReadonlySet<string> => new Set(parts.filter((part) => part.material === 'glass' && (part.tags ?? []).includes('glass')).map((part) => part.id))

/** The cabin's furniture (seats, dashboard): a round into it throws no sparks and rings no sheet. */
export const cabinIdsOf = (parts: readonly DescribedPart[]): ReadonlySet<string> => new Set(parts.filter((part) => (part.tags ?? []).includes('cabin')).map((part) => part.id))

/** An effect the glass of a vehicle asks for, at a point of the world. */
export type GlassEffectRequest = { readonly effect: string; readonly point: Vec3; readonly normal?: Vec3 }

/**
 * The effects the glass events of one hit ask for, one per pane. A car has two kinds of glass and each breaks its own way: a tempered pane (side and
 * rear windows) lets go whole (`fracture`), and asks for `glass`; a laminated pane (a windshield, armoured glass) is pierced or cracked and stays in its
 * frame (`hole`, `crack` with no `fracture`), and asks for `glassChip` at the hit. A pane that shattered asks for nothing else: the hole the round made
 * in it went with the pane.
 */
export function glassEffectsOf(events: readonly VehicleEffectEvent[], ids: Pick<VehicleEffectIds, 'glass' | 'glassChip'>, panes: ReadonlySet<string>): GlassEffectRequest[] {
  const byPane = new Map<string, GlassEffectRequest & { readonly shattered: boolean }>()
  for (const e of events) {
    const part = e.part ?? ''
    const point = e.point ?? e.worldPoint
    if (!point || !panes.has(part)) continue
    const shattered = e.type === 'fracture'
    if (!shattered && e.type !== 'hole' && e.type !== 'crack') continue
    const known = byPane.get(part)
    if (known?.shattered || (known && !shattered)) continue
    byPane.set(part, shattered ? { effect: ids.glass, point, shattered } : { effect: ids.glassChip, point, shattered, ...(e.worldNormal ? { normal: e.worldNormal } : {}) })
  }
  return [...byPane.values()].map(({ effect, point, normal }) => ({ effect, point, ...(normal ? { normal } : {}) }))
}

/** Whether an event is of a pane: the module leaves those to `glassEffectsOf`. */
export const isGlassEvent = (event: VehicleEffectEvent, panes: ReadonlySet<string>): boolean => panes.has(event.part ?? '') && (event.type === 'fracture' || event.type === 'hole' || event.type === 'crack')
