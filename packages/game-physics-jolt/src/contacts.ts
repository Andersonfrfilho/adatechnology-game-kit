import type JoltNS from 'jolt-physics/wasm-compat'

import { FIXED_LAYERS } from '@adatechnology/game-physics'
import type { BodyId } from '@adatechnology/game-physics'

import { POINTS_PER_BODY } from './constants'
import type { Jolt } from './constants'
import type { BodyEntry } from './entries'
import { facesOnRounding, resultLayout, VERTICES } from './rounded-face'
import { seamContactDropped } from './seam'
import { rotated, vec3At } from './vec3'
import { recordWatched } from './watched-contacts'
import type { JoltWorldHost } from './world-host'

/** Scratch for one contact's first point and normal: reused, so a contact makes no garbage. */
const P: [number, number, number] = [0, 0, 0]
const N: [number, number, number] = [0, 0, 0]

/** The speed (m/s) a body's point at `P` moves along `N`: 0 for a fixed body. The vectors are read from the heap (`vec3At`): a contact reads thousands in the frame a wall wakes. */
const speedAlong = (J: Jolt, e: BodyEntry): number => {
  if (e.invMass === 0 && FIXED_LAYERS.includes(e.layer)) return 0
  const body = e.body
  const heap = J.HEAPF32
  let at = vec3At(J, body.GetLinearVelocity())
  const vx = heap[at] as number, vy = heap[at + 1] as number, vz = heap[at + 2] as number
  at = vec3At(J, body.GetAngularVelocity())
  const wx = heap[at] as number, wy = heap[at + 1] as number, wz = heap[at + 2] as number
  at = vec3At(J, body.GetCenterOfMassPosition())
  const rx = P[0] - (heap[at] as number)
  const ry = P[1] - (heap[at + 1] as number)
  const rz = P[2] - (heap[at + 2] as number)
  return (vx + wy * rz - wz * ry) * N[0] + (vy + wz * rx - wx * rz) * N[1] + (vz + wx * ry - wy * rx) * N[2]
}

/** A new contact's restitution, mixed as the kit mixes it, and its row in `contacts` if it closed faster than `reportSpeed`. */
const added = (w: JoltWorldHost, pair: { e1: BodyEntry; e2: BodyEntry }, m: JoltNS.ContactManifold, cs: JoltNS.ContactSettings): void => {
  const { e1, e2 } = pair
  if (cs.mIsSensor) {
    w.sensorEvents.push(e1.layer === 'sensor' ? { sensor: e1.key as BodyId, other: e2.key as BodyId, entered: true } : { sensor: e2.key as BodyId, other: e1.key as BodyId, entered: true })
    return
  }
  cs.mCombinedRestitution = Math.sqrt(e1.material.restitution * e2.material.restitution)
  const J = w.J
  const heap = J.HEAPF32
  let at = vec3At(J, m.mWorldSpaceNormal)
  N[0] = heap[at] as number
  N[1] = heap[at + 1] as number
  N[2] = heap[at + 2] as number
  // the relative velocity of the first contact point, body 1 minus body 2 (the normal points from 1 to 2)
  at = vec3At(J, m.GetWorldSpaceContactPointOn1(0))
  P[0] = heap[at] as number
  P[1] = heap[at + 1] as number
  P[2] = heap[at + 2] as number
  const along = speedAlong(J, e1) - speedAlong(J, e2)
  if (along < w.reportSpeed) return
  const c = w.contacts
  if (c.count >= w.maxContacts) {
    c.dropped++
    return
  }
  const i = c.count++
  c.a[i] = e1.key
  c.b[i] = e2.key
  c.userA[i] = e1.user
  c.userB[i] = e2.user
  c.tagA[i] = e1.body.GetShape().GetSubShapeUserData(m.mSubShapeID1) | 0
  c.tagB[i] = e2.body.GetShape().GetSubShapeUserData(m.mSubShapeID2) | 0
  for (let k = 0; k < 3; k++) {
    c.point[i * 3 + k] = P[k]
    c.normal[i * 3 + k] = N[k]
  }
  c.approach[i] = along
  // the impulse that stops the closing speed along the normal, by the two masses (rotation ignored): what our damage reads as the blow
  const invMass = e1.invMass + e2.invMass
  c.impulse[i] = invMass > 0 ? ((1 + cs.mCombinedRestitution) * along) / invMass : 0
}

const recordPoints = (w: JoltWorldHost, key: number, m: JoltNS.ContactManifold, onFirst: boolean): void => {
  const p = w.points.get(key)
  if (!p) return
  if (p.step !== w.stepCount) {
    p.step = w.stepCount
    p.n = 0
  }
  const count = m.mRelativeContactPointsOn1.size()
  for (let i = 0; i < count && p.n < POINTS_PER_BODY; i++) {
    const at = onFirst ? m.GetWorldSpaceContactPointOn1(i) : m.GetWorldSpaceContactPointOn2(i)
    p.xyz[p.n * 3] = at.GetX()
    p.xyz[p.n * 3 + 1] = at.GetY()
    p.xyz[p.n * 3 + 2] = at.GetZ()
    p.n++
  }
  const watched = w.watched.get(key)
  if (watched) recordWatched(w, watched, m, onFirst)
}

/**
 * A rolling body's lowest contact point in this step (its foot, what `roll` turns it about) and the body it is on: read only for the bodies with rolling resistance.
 * Kept as the arm from the foot to the centre where both were when the contact was found: `roll` runs after the step has moved the centre on, and the foot is
 * where it was before (a can at 2 m/s is 3 cm further on, and that arm turned the damping into a push up off the floor).
 */
const recordFoot = (w: JoltWorldHost, key: number, other: number, m: JoltNS.ContactManifold, onFirst: boolean): void => {
  const rolling = w.rollers.get(key)
  if (!rolling) return
  const J = w.J
  const heap = J.HEAPF32
  // the manifold is read where it lies in the heap (`manifoldLayout`): this runs for every contact of every rolling body each step
  const base = J.getPointer(m) >> 2
  const points = base + (onFirst ? w.manifold.points1 : w.manifold.points2)
  const offset = base + w.manifold.offset
  const count = J.HEAP32[points] as number
  const under = heap[offset + 1] as number
  let lowest = -1
  let y = Infinity
  for (let i = 0, v = points + VERTICES; i < count; i++, v += 4) {
    const h = Math.fround(under + (heap[v + 1] as number))
    if (h >= y) continue
    y = h
    lowest = v
  }
  let foot = w.feet.get(key)
  // not under the foot already found this step: most contacts of a piece of many parts end here, with no call across the boundary
  if (lowest < 0 || (foot && foot.step === w.stepCount && y >= foot.y)) return
  const e = w.bodies.get(key)
  if (!e) return
  // a body that rolls only on some of its parts (`Rolling.parts`) has a foot only where one of them touches: the sub-shape of this contact on its side, by its tag
  let part = -1
  if (rolling.parts) {
    const tag = e.body.GetShape().GetSubShapeUserData(onFirst ? m.mSubShapeID1 : m.mSubShapeID2) | 0
    // a plain loop: asked for every contact of every rolling body each step (§15, no closure)
    for (let i = 0; i < rolling.parts.length && part < 0; i++) if (rolling.parts[i]?.tag === tag) part = i
    if (part < 0) return
  }
  // the share of the contact's load the round surface carries as a roller: the normal across the part's axis (1 on its side, 0 on its flat end, where it pivots, not rolls)
  let across = 1
  const round = part >= 0 ? rolling.parts?.[part] : undefined
  if (round) {
    const q = vec3At(J, e.body.GetRotation())
    const axis = rotated(heap[q] as number, heap[q + 1] as number, heap[q + 2] as number, heap[q + 3] as number, round.axis)
    const n = base + w.manifold.normal
    const along = (heap[n] as number) * axis[0] + (heap[n + 1] as number) * axis[1] + (heap[n + 2] as number) * axis[2]
    across = Math.sqrt(Math.max(0, 1 - along * along))
  }
  if (!foot) {
    foot = { y: 0, rx: 0, ry: 0, rz: 0, step: -1, on: 0, part: -1, across: 1 }
    w.feet.set(key, foot)
  }
  foot.step = w.stepCount
  foot.y = y
  foot.on = other
  foot.part = part
  foot.across = across
  const at = vec3At(J, e.body.GetCenterOfMassPosition())
  foot.rx = (heap[at] as number) - Math.fround((heap[offset] as number) + (heap[lowest] as number))
  foot.ry = (heap[at + 1] as number) - y
  foot.rz = (heap[at + 2] as number) - Math.fround((heap[offset + 2] as number) + (heap[lowest + 2] as number))
}

const recordFeet = (w: JoltWorldHost, k1: number, k2: number, m: JoltNS.ContactManifold): void => {
  recordFoot(w, k1, k2, m, true)
  recordFoot(w, k2, k1, m, false)
}

const recordPair = (w: JoltWorldHost, k1: number, k2: number, m: JoltNS.ContactManifold): void => {
  recordPoints(w, k1, m, true)
  recordPoints(w, k2, m, false)
}

/**
 * A dynamic vehicle takes nothing from a corpse (`WorldDesc.corpsesHoldVehicles`): its mass and inertia count as infinite in this contact, so the body alone gives way.
 * Jolt makes the settings anew each step, so this runs for a new contact and for a kept one.
 */
const yieldToVehicle = (J: Jolt, e1: BodyEntry, e2: BodyEntry, settings: number): void => {
  if (e1.layer === 'corpse' && e2.layer === 'vehicle') {
    const cs = J.wrapPointer(settings, J.ContactSettings)
    cs.mInvMassScale2 = 0
    cs.mInvInertiaScale2 = 0
  } else if (e2.layer === 'corpse' && e1.layer === 'vehicle') {
    const cs = J.wrapPointer(settings, J.ContactSettings)
    cs.mInvMassScale1 = 0
    cs.mInvInertiaScale1 = 0
  }
}

/**
 * One JS listener for the whole world. A new contact: who touches whom (`touching`, and the partners `updateFriction` reads; never a sensor), restitution mixed as the kit
 * mixes it (geometric mean; Jolt's default takes the larger), and a row in `contacts` if it closed faster than `reportSpeed`. A kept contact only records its
 * points for a body asked about (`contactPoints`): friction is the bodies' own (`updateFriction`), mixed by Jolt, so no rule runs per contact per step
 * (gate 0 B6: that rule was a third of the frame a wall woke in).
 */
export const makeListener = (w: JoltWorldHost): JoltNS.ContactListenerJS => {
  const J = w.J
  const listener = new J.ContactListenerJS()
  // the bodies come as heap addresses: entries are found by them, so a contact asks Jolt only for what it must (one call across the wasm boundary costs as
  // much as the rest of the rule; a wall waking at once makes thousands of contacts in one step)
  const pair = { e1: null as unknown as BodyEntry, e2: null as unknown as BodyEntry }
  const layout = resultLayout(J)
  listener.OnContactValidate = (body1: number, body2: number, baseOffset: number, collision: number) => {
    const e1 = w.byPointer.get(body1)
    const e2 = w.byPointer.get(body2)
    if (!e1 || !e2) return J.ValidateResult_AcceptAllContactsForThisBodyPair
    if (w.ignored.size > 0 && w.ignored.has(w.pairKey(e1.key, e2.key))) return J.ValidateResult_RejectAllContactsForThisBodyPair
    // before the seam's: it reads the faces along the axis they were found for, which the seam turns
    facesOnRounding(J, layout, collision, w.penetrationSlop)
    // each contact of the pair is asked about, not the pair once: the other parts of a compound may touch the seam, or rest on a corner, too
    if (w.slabs.size > 0 && (e1.slab || e2.slab)) {
      const dropped = e1.slab ? seamContactDropped(J, w.slabs, e1, true, baseOffset, collision) : seamContactDropped(J, w.slabs, e2, false, baseOffset, collision)
      if (dropped) return J.ValidateResult_RejectContact
    }
    return J.ValidateResult_AcceptContact
  }
  listener.OnContactAdded = (body1: number, body2: number, manifold: number, settings: number) => {
    const e1 = w.byPointer.get(body1)
    const e2 = w.byPointer.get(body2)
    if (!e1 || !e2) return
    const cs = J.wrapPointer(settings, J.ContactSettings)
    pair.e1 = e1
    pair.e2 = e2
    // a sensor is overlapped, not touched: it is no one's partner and keeps no one `touching` (rolling resistance would brake a body in the air)
    const sensor = e1.layer === 'sensor' || e2.layer === 'sensor'
    if (!sensor) {
      w.touch(e1.key, e2.key, 1)
      w.touch(e2.key, e1.key, 1)
      if (w.trackPairs) w.pairLog.push(e1.key, e2.key)
    }
    const m = J.wrapPointer(manifold, J.ContactManifold)
    if (!sensor && w.points.size > 0) recordPair(w, e1.key, e2.key, m)
    if (!sensor && w.rollers.size > 0) recordFeet(w, e1.key, e2.key, m)
    added(w, pair, m, cs)
    if (!w.corpsesHoldVehicles) yieldToVehicle(J, e1, e2, settings)
  }
  listener.OnContactPersisted = (body1: number, body2: number, manifold: number, settings: number) => {
    const e1 = w.byPointer.get(body1)
    const e2 = w.byPointer.get(body2)
    if (!e1 || !e2) return
    // a contact seen before the bodies met (speculative) closes in a later step with Jolt's default again (the larger of the two): mixed as the kit mixes it
    if (e1.material.restitution !== e2.material.restitution) J.wrapPointer(settings, J.ContactSettings).mCombinedRestitution = Math.sqrt(e1.material.restitution * e2.material.restitution)
    if (!w.corpsesHoldVehicles) yieldToVehicle(J, e1, e2, settings)
    const sensor = e1.layer === 'sensor' || e2.layer === 'sensor'
    if (!sensor && w.rollers.size > 0 && (w.rollers.has(e1.key) || w.rollers.has(e2.key))) recordFeet(w, e1.key, e2.key, J.wrapPointer(manifold, J.ContactManifold))
    if (w.points.size === 0 || (!w.points.has(e1.key) && !w.points.has(e2.key))) return
    recordPair(w, e1.key, e2.key, J.wrapPointer(manifold, J.ContactManifold))
  }
  listener.OnContactRemoved = (subPair: number) => {
    const p = J.wrapPointer(subPair, J.SubShapeIDPair)
    const k1 = p.GetBody1ID().GetIndexAndSequenceNumber()
    const k2 = p.GetBody2ID().GetIndexAndSequenceNumber()
    w.touch(k1, k2, -1)
    w.touch(k2, k1, -1)
    const e1 = w.bodies.get(k1)
    const e2 = w.bodies.get(k2)
    if (e1?.layer === 'sensor') w.sensorEvents.push({ sensor: k1 as BodyId, other: k2 as BodyId, entered: false })
    else if (e2?.layer === 'sensor') w.sensorEvents.push({ sensor: k2 as BodyId, other: k1 as BodyId, entered: false })
  }
  return listener
}
