import { markKitOrigin } from '@adatechnology/game-contracts'
import type { VesselShape } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'

import { explosiveCollider } from './engine-loose'
import type { LooseCollider } from './engine-loose'
import { vesselOf } from './fx/vessel-liquid'
import { buildWeaponModelById } from './models'
import { buildExplosiveModel } from './models/explosives'
import { modelKit } from './models/kit'
import { buildFlyingRocket } from './models/launcher-rounds'

/** What a host asks for a thrown or set down explosive: the weapon in the hand, the explosive it carries and how it is used (`rocket`, `grenade`, `molotov`, `charge`). */
export interface ProjectileQuery {
  readonly weapon: string
  readonly explosive?: string | undefined
  readonly kind: string
}

/** The model of a projectile, the axis along its length and, for a hand grenade the engine can fly, its collider (the model's own parts, centred on it). */
export interface ProjectileModel {
  readonly model: THREE_NS.Object3D
  readonly axis: [number, number, number]
  readonly body?: LooseCollider
  /** An arrow's nock: metres from the origin back along `axis` to where the string takes it (the arrow's own origin on the bow's string). */
  readonly nock?: number
  /** The vessel it is (a molotov's bottle): its mark at the inner bottom centre and inner shape, where the host draws what the explosive is filled with. */
  readonly vessel?: { readonly object: THREE_NS.Object3D; readonly shape: VesselShape }
}

/**
 * The model of what a weapon throws or fires, drawn by the same code as the weapon itself: the round of a rocket launcher (the RPG-7's PG-7V, the Carl Gustaf's 84 mm round, the rocket of
 * the disposable tubes), long axis +x, and the explosives of the gallery (the M67, the molotov, the pipe bomb, the dynamite, the C4, the Claymore, the flashbang), centred, axis +y.
 * Answers `null` where the gallery has no model (the 40 mm grenade of a launcher), and a host keeps its primitive for it.
 */
export function projectileModel(THREE: typeof THREE_NS, query: ProjectileQuery): ProjectileModel | null {
  if (query.kind === 'arrow') return arrowProjectile(THREE, query)
  if (query.kind !== 'rocket') return explosiveProjectile(THREE, query)
  const launcher = buildWeaponModelById(THREE, query.weapon)
  if (!launcher || launcher.parts.family !== 'rocket') return null
  const round = launcher.parts.makeRound ? launcher.parts.makeRound() : buildFlyingRocket(modelKit(THREE), launcher.parts.launcherType)
  return { model: round, axis: [1, 0, 0] }
}

/**
 * The arrow (or bolt) a bow looses, the one drawn on its string (`ModelParts.arrow`): its point at the model's origin and the shaft behind it along -x, so a host that puts the origin on
 * the point of the flight, or where it struck, has the arrow ahead of nothing and its shaft out of the surface (kind `arrow`, axis +x the way it flies).
 */
function arrowProjectile(THREE: typeof THREE_NS, query: ProjectileQuery): ProjectileModel | null {
  const bow = buildWeaponModelById(THREE, query.weapon)
  const arrow = bow?.parts.arrow
  if (!arrow) return null
  // the arrow moves to its own holder (add takes it off the string); the rest of the bow, built only to draw the arrow as it is drawn on it, is left to go, as a launcher is for its round
  const holder = markKitOrigin(new THREE.Group(), { owner: 'game-weapons-three', kind: 'arrow', id: query.weapon })
  holder.add(arrow)
  arrow.position.set(0, 0, 0)
  arrow.quaternion.identity()
  arrow.visible = true
  const tip = new THREE.Box3().setFromObject(arrow).max.x
  arrow.position.x = -tip
  holder.name = `arrow:${query.weapon}`
  return { model: holder, axis: [1, 0, 0], nock: tip }
}

// a thrown or set down explosive the gallery drew: its model centred on its middle (it tumbles about it in flight), standing axis +y
function explosiveProjectile(THREE: typeof THREE_NS, query: ProjectileQuery): ProjectileModel | null {
  const model = query.explosive === undefined ? undefined : buildExplosiveModel(THREE, query.explosive)
  if (!model) return null
  const centre = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3())
  const holder = markKitOrigin(new THREE.Group(), { owner: 'game-weapons-three', kind: 'explosive', id: model.name })
  holder.name = model.name
  model.position.sub(centre)
  holder.add(model)
  const body = query.kind === 'grenade' && query.explosive !== undefined ? explosiveCollider(THREE, query.explosive) : undefined
  const vessel = vesselOf(holder)
  return { model: holder, axis: [0, 1, 0], ...(body ? { body } : {}), ...(vessel ? { vessel } : {}) }
}
