/** Open and close clips for the doors, the hood and the trunk lid, in the `AnimationClipSpec` of the contracts. */
import type { AnimationClipSpec, AnimationPose } from '@adatechnology/game-contracts'
import type { DamageZone, VehicleContext, VehicleKit } from '../api'
import type { VehicleModel } from './model'
import type { VehicleVisuals } from './visual'
import { lidKindOf, lidOpenAngle } from './lid-opening'
import { rearGlassBoxOf } from './lid-measure'

/** Seconds an opening or closing takes. */
const DURATION = 1.2

export function createVehicleClips(model: VehicleModel, vis: VehicleVisuals | null, kit: VehicleKit, c: VehicleContext): AnimationClipSpec[] {
  const zones: DamageZone[] = kit.zonesOf(c)
  const doors: Record<string, AnimationPose> = {}
  const hood: Record<string, AnimationPose> = {}
  const lid: Record<string, AnimationPose> = {}
  for (const p of model.parts) {
    if (p.role === 'door') {
      const z = zones.find((q) => q.id === p.zoneId)
      if (!z || (vis && !vis.plates.has(p.id))) continue
      const sgn = z.hinge === 'rear' ? -1 : 1
      doors[p.id] = { rotation: [0, (z.side < 0 ? -1 : 1) * sgn * 1.15, 0] }
    } else if (p.role === 'lid' && (!vis || vis.plates.has(p.id))) {
      const z = zones.find((q) => q.id === p.zoneId)
      if (z) lid[p.id] = { rotation: [0, 0, lidOpenAngle(lidKindOf({ box: z.box, ...(z.hinge ? { hinge: z.hinge } : {}), ...(c.meta.lidSeam ? { seam: c.meta.lidSeam } : {}), rearGlass: rearGlassBoxOf(kit, c) }))] }
    } else if (p.role === 'hood' && (!vis || vis.hood?.id === p.id)) hood[p.id] = { rotation: [0, 0, (vis?.hood?.open ?? c.hood?.open ?? 1) * (vis?.hood?.sign ?? c.hood?.sign ?? 1)] }
  }
  const clips: AnimationClipSpec[] = []
  const pair = (name: string, poses: Record<string, AnimationPose>, latch: string): void => {
    if (!Object.keys(poses).length) return
    const closed: Record<string, AnimationPose> = {}
    for (const k of Object.keys(poses)) closed[k] = { rotation: [0, 0, 0] }
    clips.push({
      id: `open_${name}`,
      duration: DURATION,
      keys: [{ t: 0, parts: closed }, { t: DURATION, parts: poses }],
      events: [{ t: 0.1, type: 'sound', data: { key: `${latch}_latch` } }],
    })
    clips.push({
      id: `close_${name}`,
      duration: DURATION,
      keys: [{ t: 0, parts: poses }, { t: DURATION, parts: closed }],
      events: [{ t: DURATION, type: 'sound', data: { key: `${latch}_shut` } }],
    })
  }
  pair('doors', doors, 'door')
  // each door also opens alone: a clip that moves several parts is one leaf to the hand (a drawer's front, pull and box), and the doors of a car are not
  for (const [id, pose] of Object.entries(doors)) pair(id, { [id]: pose }, 'door')
  pair('hood', hood, 'hood')
  pair('trunk', lid, 'trunk')
  return clips
}
