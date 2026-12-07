/**
 * What the room's body puts on and takes off: a garment used from the hand (`use.effect.id === 'wear'`) goes onto the outfit (`worn-outfit.ts`) and its item id into the
 * list the room reports (`worn`); taking it off plays the wear clip backwards, takes it off the body where the clip put it on and lays the item in front of the player.
 */
import type * as THREE_NS from 'three'
import type { ModuleItemUse } from '@adatechnology/game-contracts'

import { colorOfDrawn, type createWornOutfit, type WornGarment } from './worn-outfit'

type Logged = { readonly objectId?: string; readonly itemId: string | undefined; readonly data: Record<string, unknown> }

export type WardrobeDeps<TDef> = {
  readonly outfit: ReturnType<typeof createWornOutfit>
  /** The item ids worn, in the order they went on (the room's `useHands.worn`). */
  readonly worn: () => string[]
  readonly log: (type: 'wore' | 'took_off', name: string, logged: Logged) => void
  /** Lays the item taken off in front of the player. */
  readonly layDown: (itemId: string) => void
  readonly busy: () => boolean
  readonly defOf: (clip: string) => TDef | undefined
  /** Plays `def` backwards on the body: `onDress` at its dress event, `onEnd` when the hands are back. */
  readonly playBackwards: (def: TDef, onDress: () => void, onEnd: () => void) => void
}

export type PutOnParams = { readonly objectId: string; readonly itemId: string | undefined; readonly name: string; readonly root: THREE_NS.Object3D; readonly use: ModuleItemUse }

export function createWardrobe<TDef>({ outfit, worn: wornIds, log, layDown, busy, defOf, playBackwards }: WardrobeDeps<TDef>) {
  return {
    putOn({ objectId, itemId, name, root, use }: PutOnParams): void {
      const params = use.effect?.params
      const worn = wornIds()
      worn.push(itemId ?? objectId)
      outfit.wear({ id: objectId, itemId: itemId ?? objectId, clip: use.clip, color: colorOfDrawn(root), slots: params?.slots as WornGarment['slots'], model: root, fit: params?.fit as WornGarment['fit'], sleeves: params?.sleeves as WornGarment['sleeves'] })
      log('wore', name, { objectId, itemId, data: { worn: [...worn] } })
    },
    /** Takes a worn garment off by its object id or its item id. False when nothing worn matches or a use is playing. */
    takeOff(id: string): boolean {
      const found = outfit.worn.find((garment) => garment.id === id || garment.itemId === id)
      if (!found || busy()) return false
      const strip = (): void => {
        if (!outfit.takeOff(found.id)) return
        const worn = wornIds()
        worn.splice(worn.indexOf(found.itemId), 1)
        log('took_off', found.itemId, { itemId: found.itemId, data: { worn: [...worn] } })
      }
      const done = (): void => {
        strip()
        layDown(found.itemId)
      }
      const def = defOf(found.clip)
      if (def) playBackwards(def, strip, done)
      else done()
      return true
    },
    worn: (): string[] => outfit.worn.map((garment) => garment.itemId),
  }
}
