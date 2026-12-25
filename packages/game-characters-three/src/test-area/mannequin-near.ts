import type { skeleton as pure } from '@adatechnology/game-characters'

import type { ArmsAround } from '../avatar/mannequin-avatar'
import { spotOf } from './mannequin-hit-rising'

/** A body standing in the area, as the arms of another keep out of it. */
type Standing = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number } }

/** Bodies farther than this from the one that fights are not listed (metres): no arm gets there (`pure.createArmClearance` looks closer, by the body's own arm). */
export const ARMS_NEAR = 1.6

/** `body` as another's arms keep out of it (`arms`: its arms too), written over `into`. */
export const solidOf = (into: pure.ClearanceBody, skeleton: pure.Skeleton, posed: pure.PosedSkeleton, x: number, y: number, z: number, yaw: number, arms: boolean): pure.ClearanceBody => {
  into.skeleton = skeleton
  into.posed = posed
  into.x = x
  into.y = y
  into.z = z
  into.yaw = yaw
  into.arms = arms
  return into
}

/** The bodies near the player for its arms to keep out of: `each` visits the ones standing (`arms` false: only its head and trunk count, as for one that strikes: a guard does not give way to the fist it stops; `turned`: the blow of this frame turned its movement, where it was going tells nothing), asked every frame; the list is one, filled again (it grows to the most bodies ever near). */
export const createArmsAround = (me: () => { readonly x: number; readonly z: number }, each: (visit: (body: Standing, arms?: boolean, turned?: boolean, over?: boolean) => void) => void): ArmsAround => {
  const bodies: pure.ClearanceBody[] = []
  const HIPS = { x: 0, z: 0 }
  let count = 0
  let x = 0
  let z = 0
  const visit = (body: Standing, arms = true, turned = false, over = false): void => {
    // where it is drawn: down, its pelvis is a step or more from its place
    const { place, posed, skeleton } = body
    const pelvis = skeleton.index.get('pelvis')! * 3
    const px = posed.position[pelvis]!, pz = posed.position[pelvis + 2]!
    spotOf(place, px, pz, HIPS)
    if (Math.hypot(HIPS.x - x, HIPS.z - z) > ARMS_NEAR) return
    const known = bodies[count]
    if (known) solidOf(known, body.skeleton, body.posed, body.place.x, 0, body.place.z, body.place.yaw, arms).late = !turned
    else bodies.push({ skeleton: body.skeleton, posed: body.posed, x: body.place.x, y: 0, z: body.place.z, yaw: body.place.yaw, arms, late: !turned })
    bodies[count]!.over = over
    count++
  }
  return {
    bodies,
    count: () => {
      const place = me()
      x = place.x
      z = place.z
      count = 0
      each(visit)
      return count
    },
  }
}
