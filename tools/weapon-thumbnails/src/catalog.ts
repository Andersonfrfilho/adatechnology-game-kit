import * as THREE from 'three'
import type * as THREE_NS from 'three'
import { itemModels } from '@adatechnology/game-items-three'
import { createArsenal } from '@adatechnology/game-weapons'
import { BODY_ACTIONS, buildBodyActionModel, buildProp, buildThrowableModel, buildWeaponModel, buildWeaponModelById, hasThrowableModel, hasWeaponModel, itemModelOfWeapon, weaponProp, worldExplosiveItem, WORLD_EXPLOSIVE_IDS } from '@adatechnology/game-weapons-three'

import type { View } from './project'

export interface ThumbnailSubject {
  /** Weapon id, or explosive id for what stands in the world. */
  readonly id: string
  readonly view: View
  readonly build: () => THREE_NS.Object3D
}

/**
 * Everything that gets a thumbnail: each weapon of the arsenal drawn as the hands hold it (its gallery model; else the item model of game-items-three that draws it, laid flat,
 * or the gallery model of the explosive a throwable carries; the low-poly prop only when none of those exists; a body action, the hotbar's hand, fists, shove and kick, its own
 * drawing) and each explosive that stands in the world. Sorted by id so the order never depends on the registry.
 */
export function thumbnailSubjects(): ThumbnailSubject[] {
  const arsenal = createArsenal({ locale: 'en' })
  const weapons = [...arsenal.weapons.values()]
    .map((def): ThumbnailSubject =>
      BODY_ACTIONS.has(def.id)
        ? { id: def.id, view: 'side', build: () => buildBodyActionModel(THREE, def.id) as THREE_NS.Object3D }
        : hasWeaponModel(def.id)
        ? { id: def.id, view: 'side', build: () => (buildWeaponModelById(THREE, def.id) as NonNullable<ReturnType<typeof buildWeaponModelById>>).root }
        : itemModelOfWeapon(def.id, itemModels)
        ? { id: def.id, view: 'top', build: () => buildWeaponModel(THREE, def, itemModels) as THREE_NS.Object3D }
        : hasThrowableModel(def)
        ? { id: def.id, view: 'side', build: () => buildThrowableModel(THREE, def) as THREE_NS.Object3D }
        : { id: def.id, view: 'top', build: () => buildProp(THREE, weaponProp(def)) },
    )
  const explosives = WORLD_EXPLOSIVE_IDS.flatMap((id) => {
    const def = arsenal.explosives.get(id)
    const item = def ? worldExplosiveItem(def, id, { items: itemModels }) : undefined
    return item ? [{ id, view: 'side' as const, build: () => item.build(THREE) as THREE_NS.Object3D }] : []
  })
  return [...weapons, ...explosives].sort((a, b) => (a.id < b.id ? -1 : 1))
}

export { THREE }
