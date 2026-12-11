/**
 * Which doors and lids a blast tears off, decided before anything is drawn. Their skins are cut ahead of time by the workers (`door-skin-cache.ts`) on the body as it
 * stands; the dent of the blast changes that body, so the door or lid it tears off has to come off before the dent to use the cut. The blast is played over a copy of the
 * numbers the parts and joints hold, by the rules the destructible applies to them (`hpAfterBlow`, `JOINT_WEAR`, `componentsOf`): nothing of the vehicle changes.
 */
import type { JointDef, PartDef } from './model'

/** The share of a blow on a part that wears each joint it hangs by (`wear`). */
export const JOINT_WEAR = 0.25

/** A part's hp after a blow of `amount`: the welded body (and a crumpled sheet, a punctured tyre) keeps 1, the rest goes to 0. */
export const hpAfterBlow = (hp: number, amount: number, keepsOne: boolean): number => Math.max(keepsOne ? 1 : 0, hp - amount)

/** The parts the closed joints hold together, the group with `hub` first (`groups` of the contract's detach event). */
export function componentsOf(live: readonly string[], closed: Iterable<JointDef>, hub: string): string[][] {
  const parent = new Map<string, string>(live.map((p) => [p, p]))
  const find = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r)!
    parent.set(x, r)
    return r
  }
  for (const j of closed) if (parent.has(j.a) && parent.has(j.b)) parent.set(find(j.a), find(j.b))
  const comps = new Map<string, string[]>()
  for (const p of live) {
    const r = find(p)
    if (!comps.has(r)) comps.set(r, [])
    comps.get(r)!.push(p)
  }
  const hubRoot = parent.has(hub) ? find(hub) : ''
  return [...comps.entries()].sort((a, b) => (a[0] === hubRoot ? -1 : b[0] === hubRoot ? 1 : 0)).map(([, v]) => v)
}

/** A blast's wave: where it is, how far it reaches and its charge (kg of TNT). */
export type BlastWave<P> = { readonly centre: P; readonly radius: number; readonly tnt: number }

/** What the forecast reads of the vehicle; it changes none of it. */
export type BlastTearHost<P> = {
  /** The parts in the model's order, with what they hold now. */
  readonly parts: readonly { readonly def: PartDef; readonly hp: number; readonly lost: boolean }[]
  readonly joints: readonly { readonly def: JointDef; readonly hp: number; readonly open: boolean }[]
  readonly hub: string
  /** The parts whose coming off is already drawn. */
  readonly drawn: ReadonlySet<string>
  /** The joules the wave puts into a part, or null out of its reach (`burningBlast`), and the blow that makes on it (the material's factor). */
  work(d: PartDef, wave: BlastWave<P>): number | null
  blow(d: PartDef, work: number): number
  /** The welded body keeps 1 hp under a blast. */
  keepsOne(d: PartDef): boolean
  /** The fuel tank after the charge: whether the charge reaches it, and whether `tankWork` joules burst it (the tank's sum and what the impact added). */
  reachesTank(tank: PartDef): boolean
  bursts(tankWork: number): boolean
  /** Whether the tank already went, and its own wave when it goes. */
  readonly exploded: boolean
  tankWave(tank: PartDef): BlastWave<P>
}

/**
 * The doors and lids the blast `wave` tears off (each whose coming off the destructible would draw), with the tank's own blast when the charge bursts it: played as
 * `explosive` plays it (the charge's wave over every part, then the tank's verdict and its wave), over copies of the hp of parts and joints.
 */
export function doorsTornBy<P>(host: BlastTearHost<P>, wave: BlastWave<P>): Set<string> {
  const hp = new Map<string, number>()
  const lost = new Set<string>()
  const jointHp = new Map<JointDef, number>()
  const open = new Set<JointDef>()
  for (const p of host.parts) {
    hp.set(p.def.id, p.hp)
    if (p.lost) lost.add(p.def.id)
  }
  for (const j of host.joints) {
    jointHp.set(j.def, j.hp)
    if (j.open) open.add(j.def)
  }
  const drawn = new Set(host.drawn)
  const torn = new Set<string>()
  const byId = new Map(host.parts.map((p) => [p.def.id, p.def]))
  const groups = (): string[][] =>
    componentsOf(
      host.parts.filter((p) => !lost.has(p.def.id)).map((p) => p.def.id),
      host.joints.filter((j) => !open.has(j.def)).map((j) => j.def),
      host.hub,
    )
  let hubGroup = new Set(groups()[0] ?? [])
  const draw = (d: PartDef): void => {
    drawn.add(d.id)
    if (d.role === 'door' || d.role === 'lid') torn.add(d.id)
  }
  const openJoint = (j: JointDef, partLost: boolean): void => {
    if (open.has(j)) return
    open.add(j)
    const before = hubGroup
    hubGroup = new Set(groups()[0] ?? [])
    if (partLost) return
    for (const id of before) {
      const d = byId.get(id)!
      if (hubGroup.has(id) || lost.has(id) || drawn.has(id) || !d.visual) continue
      draw(d)
    }
  }
  const lose = (d: PartDef): void => {
    if (lost.has(d.id)) return
    lost.add(d.id)
    hp.set(d.id, 0)
    if (!drawn.has(d.id)) draw(d)
    for (const j of host.joints) if (!open.has(j.def) && (j.def.a === d.id || j.def.b === d.id)) openJoint(j.def, true)
    hubGroup = new Set(groups()[0] ?? [])
  }
  const damage = (d: PartDef, amount: number): void => {
    if (lost.has(d.id) || !(amount > 0)) return
    const left = hpAfterBlow(hp.get(d.id)!, amount, host.keepsOne(d))
    hp.set(d.id, left)
    for (const j of host.joints) {
      if (open.has(j.def) || j.def.a !== d.id) continue
      const jl = jointHp.get(j.def)! - amount * JOINT_WEAR
      jointHp.set(j.def, jl)
      if (jl <= 0) openJoint(j.def, false)
    }
    if (left <= 0) lose(d)
  }
  const blast = (w: BlastWave<P>): number => {
    let tankWork = 0
    for (const { def: d } of host.parts) {
      if (lost.has(d.id)) continue
      const work = host.work(d, w)
      if (work === null) continue
      if (d.role === 'fuel_tank') tankWork = work
      damage(d, host.blow(d, work))
    }
    return tankWork
  }
  const tankWork = blast(wave)
  const tank = host.parts.find((p) => p.def.role === 'fuel_tank' && !lost.has(p.def.id))?.def
  if (tank && !host.exploded && host.reachesTank(tank) && host.bursts(tankWork)) {
    lose(tank)
    blast(host.tankWave(tank))
  }
  return torn
}
