import { FIXED_LAYERS } from '@adatechnology/game-physics'
import type { BodyId, Material } from '@adatechnology/game-physics'

import { rotated, vec3At } from './vec3'
import type { JoltWorldHost } from './world-host'

/**
 * One more (or one fewer) contact between `key` and `other`: the partners `updateFriction` compares speeds with, and `touching` (a body with a partner). One fewer counts only for a
 * pair that was counted: a sensor's pair never is, and a body already removed has no entry left to say which kind its pair was (Jolt reports the removal a step
 * later).
 */
export const touch = (w: JoltWorldHost, key: number, other: number, by: number): void => {
  let mine = w.partners.get(key)
  if (by < 0 && !mine?.has(other)) return
  if (!mine) {
    mine = new Map()
    w.partners.set(key, mine)
  }
  const k = (mine.get(other) ?? 0) + by
  if (k > 0) mine.set(other, k)
  else {
    mine.delete(other)
    if (mine.size === 0) w.partners.delete(key)
  }
}

/**
 * The foot `updateFriction` is looking at: its world, its speed, the fastest it slips against a partner so far, and the one material all its partners share
 * when they are all fixed (`null` before the first, `false` once a partner moves or has another material).
 */
const foot = { world: null as JoltWorldHost | null, vx: 0, vy: 0, vz: 0, slip: 0, ground: null as Material | null | false }

/** The foot's speed against one partner, at the foot (a fixed body has none), until it already slips; and whether the partners are one fixed material. */
const slipAgainst = (_count: number, other: number): void => {
  const w = foot.world
  if (!w) return
  const o = w.bodies.get(other)
  if (!o) return
  const fixed = o.invMass === 0 && FIXED_LAYERS.includes(o.layer)
  if (!fixed || (foot.ground !== null && foot.ground !== o.material)) foot.ground = false
  else if (foot.ground === null) foot.ground = o.material
  if (foot.slip > w.slipSpeed) return
  if (fixed) {
    foot.slip = Math.max(foot.slip, Math.sqrt(foot.vx * foot.vx + foot.vy * foot.vy + foot.vz * foot.vz))
    return
  }
  const heap = w.J.HEAPF32
  const at = vec3At(w.J, w.bi.GetPointVelocity(o.id, w.r1))
  const dx = foot.vx - (heap[at] as number), dy = foot.vy - (heap[at + 1] as number), dz = foot.vz - (heap[at + 2] as number)
  foot.slip = Math.max(foot.slip, Math.sqrt(dx * dx + dy * dy + dz * dz))
}

/**
 * The coefficient a body holds (design `atrito-por-corpo.md` §3): sticking, its static one; sliding, its dynamic one, or, when everything it touches is fixed and of
 * one material, `mu_d1 mu_d2 / mu_s2`, so that Jolt's geometric mean with the fixed body's static coefficient is the kit's `sqrt(mu_d1 mu_d2)` exactly.
 */
const coefficientOf = (material: Material, sliding: boolean, ground: Material | null | false): number => {
  if (!sliding) return material.frictionStatic
  if (!ground || ground.frictionStatic <= 0) return material.frictionDynamic
  return (material.frictionDynamic * ground.frictionDynamic) / ground.frictionStatic
}

/**
 * Coulomb by body (spec 008 D1.1, owner's B6 decision), after each fixed step: an awake dynamic body whose foot (the point under its centre of mass at the bottom
 * of its bounds) moves against what it touches faster than `slipSpeed` slides; slower, it sticks. Its coefficient is `coefficientOf`; Jolt mixes the two bodies'
 * (geometric mean), a fixed body entering with its static one. The foot's speed has the body's turning in it, so a can rolling without slipping on flat ground
 * sticks; on a slope, or bouncing, the speed along the contact normal counts too (design §2). A body touching nothing keeps its state. Each body's result reads
 * only speeds after the step, never another body's friction: the order bodies and partners are visited in does not change it.
 */
export const updateFriction = (w: JoltWorldHost): void => {
  const J = w.J
  const ids = w.activeIds
  w.system.GetActiveBodies(J.EBodyType_RigidBody, ids)
  const n = ids.size()
  for (let i = 0; i < n; i++) {
    const key = ids.at(i).GetIndexAndSequenceNumber()
    const e = w.bodies.get(key)
    const mine = w.partners.get(key)
    if (!e || !mine || e.invMass === 0) continue
    const heap = J.HEAPF32
    let at = vec3At(J, e.body.GetCenterOfMassPosition())
    const cx = heap[at] as number, cz = heap[at + 2] as number
    at = vec3At(J, e.body.GetWorldSpaceBounds().mMin)
    w.r1.Set(cx, heap[at + 1] as number, cz)
    at = vec3At(J, w.bi.GetPointVelocity(e.id, w.r1))
    foot.world = w
    foot.vx = heap[at] as number
    foot.vy = heap[at + 1] as number
    foot.vz = heap[at + 2] as number
    foot.slip = 0
    foot.ground = null
    // a callback made once: a for-of over the partners made an iterator per awake body per step
    mine.forEach(slipAgainst)
    e.sliding = foot.slip > w.slipSpeed
    const friction = coefficientOf(e.material, e.sliding, foot.ground)
    if (friction === e.friction) continue
    e.friction = friction
    w.bi.SetFriction(e.id, friction)
  }
  // the scratch lets go of the world and its materials: a disposed world is not kept by it
  foot.world = null
  foot.ground = null
}

/** The largest rolling resistance and rolling damping among the surfaces a rolling body touches so far, and the world it is read in. */
const surface = { world: null as JoltWorldHost | null, rolling: 0, damping: 0 }

const softest = (_count: number, other: number): void => {
  const o = surface.world?.bodies.get(other)
  if (!o) return
  if (o.material.rolling !== undefined && o.material.rolling > surface.rolling) surface.rolling = o.material.rolling
  if (o.material.rollingDamping !== undefined && o.material.rollingDamping > surface.damping) surface.damping = o.material.rollingDamping
}

/**
 * The angular impulse that slows a rolling body's spin in one step of `dt`: C_rr m g r dt (Coulomb rolling resistance) plus the spin `1 - exp(-d dt)` takes away (its
 * rolling damping d, 1/s), each through its own inverse inertia `per` (spin taken away per unit of impulse), never more than stops the spin.
 */
export const rollingImpulse = (o: { readonly spin: number; readonly per: number; readonly mass: number; readonly gravity: number; readonly coefficient: number; readonly radius: number; readonly damping: number; readonly dt: number }): number => {
  const coulomb = o.coefficient * o.gravity * o.radius * o.dt * o.mass
  const damped = (o.spin * (1 - Math.exp(-o.damping * o.dt))) / o.per
  return Math.min(coulomb + damped, o.spin / o.per)
}

/**
 * Rolling resistance, after each fixed step: a body that touches something loses the angular impulse of `rollingImpulse` against its spin. C_rr is the larger of the body's own
 * and of what it touches (`Material.rolling`: the softer surface decides); the damping is the body's own (`Rolling.damping`) plus the largest of what it touches
 * (`Material.rollingDamping`: both surfaces lose energy). Its contact's friction carries the change to its speed, as a rolling body's does.
 */

// [DEBUG-b7e1] energy the rolling impulses add, per body
const DBG_KE = typeof process !== 'undefined' && process.env.DBG_KE === '1'
const DBG_PUSH = typeof process !== 'undefined' && process.env.DBG_PUSH === '1'
export const dbgGain = new Map<number, { up: number; down: number; n: number; m: number }>()
;(globalThis as Record<string, unknown>).__dbgGain = dbgGain
const dbgBefore = new Map<number, number>()
const keOf = (e: { invMass: number; body: { GetLinearVelocity(): { GetX(): number; GetY(): number; GetZ(): number }; GetAngularVelocity(): { GetX(): number; GetY(): number; GetZ(): number }; GetInverseInertia(): { Multiply3x3(v: unknown): { GetX(): number; GetY(): number; GetZ(): number } } } }, v2: { Set(x: number, y: number, z: number): void }): number => {
  const v = e.body.GetLinearVelocity()
  const lin = 0.5 * (v.GetX() ** 2 + v.GetY() ** 2 + v.GetZ() ** 2) / e.invMass
  const a = e.body.GetAngularVelocity()
  const wx = a.GetX(), wy = a.GetY(), wz = a.GetZ()
  // exact: the world inverse inertia's columns, inverted, w . I w
  const col = (x: number, y: number, z: number): number[] => { v2.Set(x, y, z); const c = e.body.GetInverseInertia().Multiply3x3(v2); return [c.GetX(), c.GetY(), c.GetZ()] }
  const c0 = col(1, 0, 0), c1 = col(0, 1, 0), c2 = col(0, 0, 1)
  const m = [[c0[0], c1[0], c2[0]], [c0[1], c1[1], c2[1]], [c0[2], c1[2], c2[2]]] as number[][]
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  // solve Iinv x = w by Cramer: x = I w
  const solve = (k: number): number => { const t = m.map((row, i) => row.map((v, j) => (j === k ? [wx, wy, wz][i] : v))); return (t[0][0] * (t[1][1] * t[2][2] - t[1][2] * t[2][1]) - t[0][1] * (t[1][0] * t[2][2] - t[1][2] * t[2][0]) + t[0][2] * (t[1][0] * t[2][1] - t[1][1] * t[2][0])) / det }
  return lin + 0.5 * (wx * solve(0) + wy * solve(1) + wz * solve(2))
}
export const roll = (w: JoltWorldHost, dt: number): void => {
  if (DBG_KE) dbgBefore.clear()
  surface.world = w
  for (const [key, rolling] of w.rollers) {
    const e = w.bodies.get(key)
    if (!e || e.invMass === 0 || !e.body.IsActive() || !w.touching(key as BodyId)) continue
    if (DBG_KE) dbgBefore.set(key, keOf(e as never, w.v2))
    const a = e.body.GetAngularVelocity()
    let wx = a.GetX(), wy = a.GetY(), wz = a.GetZ()
    let radius = rolling.radius
    const foot = w.feet.get(key)
    // it rolls on what its foot is on: against its spin relative to that body when the body moves (two cans rolling on each other), else the couple pair does work
    const under = foot && foot.step === w.stepCount ? w.bodies.get(foot.on) : undefined
    const moving = under !== undefined && under.invMass > 0
    if (moving) {
      const b = under.body.GetAngularVelocity()
      wx -= b.GetX()
      wy -= b.GetY()
      wz -= b.GetZ()
    }
    if (rolling.parts) {
      // it rolls only on its round parts: on the one its foot is on this step (`recordFoot` keeps only those), against the spin about that part's axis, with its radius;
      // touching through anything else (a box of it, a sleeping partner alone) it does not roll there, and the contact's friction is all there is
      const part = foot && foot.step === w.stepCount ? rolling.parts[foot.part] : undefined
      if (!part) continue
      const q = e.body.GetRotation()
      const along = rotated(q.GetX(), q.GetY(), q.GetZ(), q.GetW(), part.axis)
      const s = wx * along[0] + wy * along[1] + wz * along[2]
      wx = s * along[0]
      wy = s * along[1]
      wz = s * along[2]
      radius = part.radius
    }
    const spin = Math.hypot(wx, wy, wz)
    if (spin < 1e-6) continue
    // spin taken away per unit of angular impulse against it: n . I^-1 n
    w.v2.Set(wx / spin, wy / spin, wz / spin)
    const iw = e.body.GetInverseInertia().Multiply3x3(w.v2)
    const per = (iw.GetX() * wx + iw.GetY() * wy + iw.GetZ() * wz) / spin
    if (per <= 0) continue
    // the relative spin the couple pair takes per unit: the two bodies' together
    let pair = per
    if (moving) {
      const iu = under.body.GetInverseInertia().Multiply3x3(w.v2)
      pair += (iu.GetX() * wx + iu.GetY() * wy + iu.GetZ() * wz) / spin
    }
    surface.rolling = rolling.coefficient
    surface.damping = 0
    w.partners.get(key)?.forEach(softest)
    const mass = 1 / e.invMass
    // on a round part, the share of the load it carries as a roller (`recordFoot`); a body round as a whole carries it all
    const share = rolling.parts && foot ? foot.across : 1
    surface.rolling *= share
    const damping = ((rolling.damping ?? 0) + surface.damping) * share
    if (!foot || foot.step !== w.stepCount) {
      // no contact point of its own this step (touching only through a sleeping partner): about the centre
      const impulse = rollingImpulse({ spin, per, mass, gravity: w.gravity, coefficient: surface.rolling, radius, damping, dt })
      w.v2.Set((-wx / spin) * impulse, (-wy / spin) * impulse, (-wz / spin) * impulse)
      w.bi.AddAngularImpulse(e.id, w.v2)
      continue
    }
    // Both terms are a couple against the spin (a moment, no push): the contact's friction carries it to the foot, so it slows the turning about the foot, the lowest
    // contact point, through the inertia about it, I + m r^2 (parallel axes, r the foot's distance from the axis through the centre). Coulomb: C_rr m g r. The damping (a
    // share of that turning per second, `Material.rollingDamping`): taken against I alone, the contact gave the m r^2 part back (a solid can kept a third of it, a piece
    // rocking high over its foot next to nothing). A push at the centre instead, read off the foot found before the step had moved the body, did work of its own (a
    // broken tree rocking on its trunk took 1.7 J from it over the run) and that tree rocked on for good; a couple against the spin only ever takes energy away.
    const rx = foot.rx, ry = foot.ry, rz = foot.rz
    if (DBG_PUSH) {
      // [DEBUG-b7e1] the WIP's push at the centre, for the measure
      const c0 = rollingImpulse({ spin, per, mass, gravity: w.gravity, coefficient: surface.rolling, radius, damping: 0, dt })
      const d0 = (spin - c0 * per) * (1 - Math.exp(-damping * dt))
      const t0 = c0 + d0 / per
      w.v2.Set((-wx / spin) * t0, (-wy / spin) * t0, (-wz / spin) * t0)
      w.bi.AddAngularImpulse(e.id, w.v2)
      const k0 = (-d0 * mass) / spin
      w.v2.Set(k0 * (wy * rz - wz * ry), k0 * (wz * rx - wx * rz), k0 * (wx * ry - wy * rx))
      w.bi.AddImpulse(e.id, w.v2)
      continue
    }
    const along = (rx * wx + ry * wy + rz * wz) / spin
    const perFoot = 1 / (1 / per + mass * Math.max(0, rx * rx + ry * ry + rz * rz - along * along))
    const coulomb = rollingImpulse({ spin, per: perFoot, mass, gravity: w.gravity, coefficient: surface.rolling, radius, damping: 0, dt })
    const dw = (spin - coulomb * perFoot) * (1 - Math.exp(-damping * dt))
    // never more than stops the relative spin before the contact is solved (it would turn it round)
    const take = Math.min(coulomb + dw / perFoot, spin / pair)
    w.v2.Set((-wx / spin) * take, (-wy / spin) * take, (-wz / spin) * take)
    w.bi.AddAngularImpulse(e.id, w.v2)
    // what it rolls on takes the opposite couple (a can rolling on a can in the air: the pair keeps its angular momentum)
    if (moving) {
      w.v2.Set(-w.v2.GetX(), -w.v2.GetY(), -w.v2.GetZ())
      w.bi.AddAngularImpulse(under.id, w.v2)
    }
  }
  surface.world = null
  if (DBG_KE) for (const [key, k0] of dbgBefore) {
    const e = w.bodies.get(key)
    if (!e) continue
    const d = keOf(e as never, w.v2) - k0
    const g = dbgGain.get(key) ?? { up: 0, down: 0, n: 0, m: 1 / e.invMass }
    if (d > 0) g.up += d
    else g.down -= d
    g.n++
    dbgGain.set(key, g)
  }
}
