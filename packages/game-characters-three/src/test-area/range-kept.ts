/**
 * What the player has chosen in the range, kept while the page loads again for the other shooting hand (the room takes the hand when it is made): the choices of the panel, the guns on the body
 * and the accessories of the gun in hand.
 */
import type { HostTool, ModuleHost } from '@adatechnology/game-contracts'
import type { GunnerSettings } from './mannequin-gunner'

export type KeptPart = { readonly id: string; readonly mount: string; readonly on?: boolean; readonly integral?: boolean }
export type RangeKept = {
  readonly settings: GunnerSettings
  readonly second: string
  readonly third: string
  /** The gun in the firing hand, and what is on it. */
  readonly weapon: string
  readonly parts: readonly KeptPart[]
  readonly inside: 'skin' | 'xray'
}

export const writeRangeKept = (kept: RangeKept): string => JSON.stringify(kept)

/** Null when there is nothing kept, or it is not of this shape. */
export const readRangeKept = (text: string | null | undefined): RangeKept | null => {
  if (!text) return null
  try {
    const kept = JSON.parse(text) as Partial<RangeKept>
    return typeof kept.settings === 'object' && typeof kept.weapon === 'string' && Array.isArray(kept.parts) ? (kept as RangeKept) : null
  } catch {
    return null
  }
}

/** Puts on the gun what was on it, one job at a time (each takes the hands its seconds). Answers whether there is nothing left to do. */
export const restoreParts = (kept: RangeKept, tool: HostTool, command: NonNullable<ModuleHost['command']>): boolean => {
  const fitted = tool.attachments ?? []
  const extra = fitted.find((part) => !part.integral && !kept.parts.some(({ id, mount }) => id === part.id && mount === part.mount))
  if (extra) return refused(command({ type: 'remove', attachment: extra.id }))
  for (const wanted of kept.parts) {
    const here = fitted.find((part) => part.mount === wanted.mount)
    if (!here) {
      const result = command({ type: 'fit', attachment: wanted.id, mount: wanted.mount })
      if (!refused(result)) return false
    } else if (here.on !== undefined && wanted.on !== undefined && here.on !== wanted.on) return refused(command({ type: 'toggle', attachment: here.id }))
  }
  return true
}
/** A job the rule will never take ends the restoring; a busy or an accepted one is looked at again. */
const refused = (result: ReturnType<NonNullable<ModuleHost['command']>>): boolean => !result.ok && result.reason !== 'busy'
