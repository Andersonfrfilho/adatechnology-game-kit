import type { FittedAttachment } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fitAttachmentModels } from '../src'
import { ARCHETYPE_MODELS, buildWeaponModelById, hasWeaponModel, MODEL_ENTRIES } from '../src/models'
import type { WeaponModel } from '../src/models'
import { modelKit } from '../src/models/kit'
import { boreOf } from '../src/models/muzzle-bore'
import { arsenal } from './support/reload-room'

/** The mouth of a long gun is a hole the bullet has a free way out of (2026-12-27): no solid barrel with a dark dot painted on it, no muzzle device closing it. */
const kit = modelKit(THREE)
const DEVICES = ['muzzle_brake', 'muzzle_brake_heavy', 'compensator', 'suppressor', 'oil_filter_suppressor', 'integral_suppressor', 'sawn_off_barrel', 'long_barrel']
const entryOf = (id: string): (typeof MODEL_ENTRIES)[string] => MODEL_ENTRIES[ARCHETYPE_MODELS[id] ?? id]!
/** How far behind its muzzle mark the first thing on the axis stands at the least, metres. */
const DEEP = 0.022
const DARK = 0x101010
/** No bullet leaves them. */
const NO_BORE = new Set(['bow', 'slingshot'])
/** Mouths that are not one bore on the muzzle mark: two barrels side by side, a cluster of six; and the launchers' and nozzles' own widths. */
const MOUTHS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  shotgun_double_12: [[0, 0.011], [0, -0.011]],
  boito_double_barrel: [[0, 0.011], [0, -0.011]],
  m134: Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.03, Math.sin((i * Math.PI) / 3) * 0.03] as const),
}
const WIDTHS: Readonly<Record<string, number>> = {
  rpg_7: 0.017, m72_law: 0.033, at4: 0.042, carl_gustaf_m4: 0.042, m2_flamethrower: 0.005, flamethrower: 0.005, improvised_flamethrower: 0.006,
  m134: 0.0038, m79: 0.02, m32_mgl: 0.02, m203: 0.0175, gp_25: 0.0175, ag36: 0.0175,
}

const longGuns = [...arsenal.weapons.values()].filter(({ id }) => {
  if (!hasWeaponModel(id)) return false
  const { parts } = buildWeaponModelById(THREE, id)!
  return !!parts.muzzle && parts.family !== 'pistol' && parts.family !== 'revolver' && !NO_BORE.has(entryOf(id).builder)
})

const shown = (object: THREE.Object3D | null): boolean => !object || (object.visible && shown(object.parent))

const shut = (id: string, model: WeaponModel): string[] => {
  const { root, parts } = model
  if (parts.round) parts.round.visible = false
  root.updateMatrixWorld(true)
  const mark = parts.muzzle!.getWorldPosition(new THREE.Vector3())
  const bore = Math.min(WIDTHS[id] ?? boreOf(entryOf(id).caliber), parts.frames!.barrelRadius - 0.0013)
  const radius = WIDTHS[id] ?? bore
  const ray = new THREE.Raycaster()
  const out: string[] = []
  for (const [up, right] of MOUTHS[id] ?? [[0, 0] as const]) {
    for (const [r, turn] of [[0, 0], ...Array.from({ length: 8 }, (_, i) => [radius * 0.8, ((i + 0.37) / 8) * Math.PI * 2])]) {
      ray.set(new THREE.Vector3(mark.x + 0.5, mark.y + up + Math.sin(turn!) * r!, mark.z + right + Math.cos(turn!) * r!), new THREE.Vector3(-1, 0, 0))
      const hit = ray.intersectObject(root, true).find(({ object }) => shown(object))
      if (!hit) continue
      const depth = mark.x - hit.point.x
      const colour = ((hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHex()
      if (depth < DEEP || colour >= DARK) out.push(`at ${r!.toFixed(4)}: ${depth.toFixed(4)} #${colour.toString(16)}`)
    }
  }
  return out
}

describe('the mouth of a long gun', () => {
  it('the catalogue has the long guns', () => expect(longGuns.length).toBeGreaterThanOrEqual(100))
  it.each(longGuns)('$id: open down the bore, factory and with each muzzle piece it takes', ({ id }) => {
    const found: Record<string, string> = {}
    const look = (name: string, fitted: readonly FittedAttachment[]): void => {
      const model = buildWeaponModelById(THREE, id, { apart: true })!
      const rig = fitted.length ? fitAttachmentModels(model, fitted, kit, { catalogue: arsenal.attachments }) : undefined
      const closed = shut(id, model)
      if (closed.length) found[name] = closed[0]!
      rig?.dispose()
    }
    look('factory', [])
    for (const attachment of DEVICES) for (const mount of ['muzzle', 'barrel'] as const) {
      const fits = arsenal.canFit(id, attachment, { fitted: [], mount })
      if (fits.ok) look(attachment, [{ id: attachment, mount: fits.mount }])
    }
    expect(found).toEqual({})
  })
})
