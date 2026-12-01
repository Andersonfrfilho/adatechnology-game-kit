import { LAUNCHERS, drawTube } from './attachments/ugl'
import type { ModelKit } from './kit'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

/**
 * A 40 mm launcher as a weapon of its own (the M203, GP-25 and AG36 without a rifle): the housing, the pistol grip and the sights of its photo, and the tube hinged at its rear, which folds
 * down to take one grenade at the breech. Drawn at the length of the launcher (no stock): the shooting hand on its grip, the other under the tube.
 */
export function buildStandaloneLauncher(kit: ModelKit, options: ModelOptions): BuiltModel {
  const draw = LAUNCHERS[options.lt ?? '']
  if (!draw) throw new Error(`no standalone launcher drawn for "${options.lt ?? ''}"`)
  const group = kit.group()
  const parts: ModelParts = { family: 'break', kick: 1.2, glow: [] }
  const body = kit.group()
  const { tube, grip } = draw(kit, body, true)
  // the bore on the axis of the model (y 0); the tube hangs from a hinge at its rear
  body.position.y = -tube.axisY
  group.add(body)
  const barrels = kit.pivot(group, tube.from, 0, 0)
  const slide = kit.group()
  slide.position.set(-tube.from, tube.axisY, 0)
  barrels.add(slide)
  const muzzle = drawTube(kit, slide, tube, options.lt === 'm203')
  parts.barrels = barrels
  parts.muzzle = muzzle
  parts.breech = [kit.mark(barrels, 0.004, 0, 0)]
  parts.eject = parts.breech[0]
  if (grip) {
    group.updateMatrixWorld(true)
    parts.grip = kit.pivot(group, grip.position.x, grip.position.y - tube.axisY, 0)
    parts.grip.rotation.copy(grip.rotation)
  }
  return { group, parts }
}
