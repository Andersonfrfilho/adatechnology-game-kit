import { skeleton } from '@adatechnology/game-characters'

import type { Crowd } from '../crowd'
import { SALT, unit } from '../identity'
import { BLINDED, EYELESS } from '../limb-damage'
import { BALANCE, STATE } from '../types'

/** A building the civilians walk between: its rectangle, whether it is a house (it has a gate), and the side its front faces (-1: toward -z). */
export type CivilianBuilding = { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly house?: boolean; readonly front: -1 | 1 }

export type CivilianSpec = {
  readonly id: string
  /** The building name it lives in. */
  readonly home: string
  readonly child?: boolean
  readonly color?: number
  /** `[hour, building]`: from that hour, for one hour, it walks to that building. */
  readonly routine?: readonly (readonly [number, string])[]
  /** In a group it follows this civilian when that one is in the group too, else the target. */
  readonly leader?: string
  /** How close it keeps to whom it follows (2.2 m; the game's child keeps 1.2). */
  readonly followDistance?: number
}

export type CivilianState = 'home' | 'walking' | 'group' | 'fleeing' | 'roaming' | 'held' | 'gone' | 'dead' | 'undead'

export type Civilian = {
  readonly id: string
  readonly spec: CivilianSpec
  readonly k: number
  x: number
  z: number
  yaw: number
  phase: number
  vx: number
  vz: number
  hp: number
  state: CivilianState
  path: [number, number][]
  pathIndex: number
  /** Seconds left to turn after a bite (0: not bitten). */
  biteTimer: number
  attackTimer: number
  fear: number
  /** The building it is going to (or is at). */
  goal: string
  stuckTimer: number
  /** The agent it turned into. */
  agent: number
}

export type CivilianNumbers = {
  readonly hpAdult: number
  readonly hpChild: number
  readonly childOffset: number
  readonly sightSquared: number
  readonly leaveDistance: number
  readonly attackRange: number
  readonly attackEvery: number
  readonly biteFactor: number
  readonly biteSeconds: number
  readonly fearAfterHit: number
  readonly nearMessage: number
  readonly fearRange: number
  readonly fearSpeed: number
  readonly walkSpeed: number
  readonly childSpeed: number
  readonly bittenSpeed: number
  readonly groupRunBeyond: number
  readonly groupRunSpeed: number
  readonly fleeSpeed: number
  readonly childFleeFactor: number
  readonly stuckSeconds: number
  readonly arrive: number
  readonly probe: number
  readonly whiskers: readonly number[]
  readonly doorProbe: number
  readonly steer: number
  readonly bodyHeight: number
  /** Half the width of the body on the floor, metres: how far from a piece of furniture a civilian keeps when walking round it. */
  readonly bodyRadius: number
  readonly patrolChance: number
  readonly childHeight: number
  readonly childBuild: number
  readonly cadenceBase: number
  readonly cadencePerSpeed: number
  readonly inside: number
  readonly doorInside: number
  readonly doorOutside: number
  readonly gate: number
  readonly sidewalk: number
  readonly houseOffset: number
}

/** The game's numbers (`jogo.js` G 69960-70175). */
/** How much of the goal must lie to one side of a piece of furniture (the cosine) for a civilian to go round that way rather than the shorter one. */
const ROUND_TOWARD = 0.2

export const CIVILIAN_DEFAULTS: CivilianNumbers = {
  hpAdult: 100,
  hpChild: 40,
  childOffset: 0.6,
  sightSquared: 100,
  leaveDistance: 18,
  attackRange: 1.0,
  attackEvery: 1.5,
  biteFactor: 1.5,
  biteSeconds: 120,
  fearAfterHit: 10,
  nearMessage: 30,
  fearRange: 6,
  fearSpeed: 3.4,
  walkSpeed: 1.3,
  childSpeed: 0.85,
  bittenSpeed: 0.8,
  groupRunBeyond: 6,
  groupRunSpeed: 3.6,
  fleeSpeed: 2.6,
  childFleeFactor: 1.1,
  stuckSeconds: 8,
  arrive: 0.25,
  probe: 0.45,
  whiskers: [0, 0.7, -0.7, 1.4, -1.4],
  doorProbe: 0.6,
  steer: 8,
  bodyHeight: 0.4,
  bodyRadius: 0.3,
  patrolChance: 0.2,
  childHeight: 0.65,
  childBuild: 0.7,
  cadenceBase: 0.5,
  cadencePerSpeed: 0.3,
  inside: 0.8,
  doorInside: 0.8,
  doorOutside: 0.9,
  gate: 7.6,
  sidewalk: 6,
  houseOffset: 0.8,
}

export type CivilianEventMap = {
  bitten: { id: string; near: boolean }
  died: { id: string; cause: 'attacked' }
  turned: { id: string; agent: number }
  gone: { id: string }
}
export type CivilianEventName = keyof CivilianEventMap

export type CivilianOptions = {
  readonly people: readonly CivilianSpec[]
  readonly buildings: Readonly<Record<string, CivilianBuilding>>
  /** The hour of the day now (0-24), for the routines. */
  readonly hour?: () => number
  /** The crowd type a bitten civilian turns into (default the first type). */
  readonly turnInto?: number
  /** The waypoints of a building (G 69967 `pontos`): inside, the door from inside and outside, the gate of a house, the sidewalk. */
  readonly waypoints?: (building: CivilianBuilding) => [number, number][]
  readonly numbers?: Partial<CivilianNumbers>
  /** They are out in the open instead of living in buildings (`home` and the routines are not read): they walk about in a stretch of ground and run from the dead. */
  readonly open?: CivilianOpen
}

/** A stretch of open ground with people on it, who come to it by `Civilians.place`. What happens to one the dead reach is the caller's (the hold, the bite, the fall), so it can be seen. */
export type CivilianOpen = {
  readonly minX: number
  readonly minZ: number
  readonly maxX: number
  readonly maxZ: number
  /** Agent row `agent` has reached it: from now on it is `held`, and stands where it is, until `release`, `fell` or `place`. */
  readonly onReach: (civilian: Civilian, agent: number) => void
  /** The sickness of its bite (`biteTimer`) is through with it. */
  readonly onSick: (civilian: Civilian) => void
}
/**
 * Whom of several one of the dead goes for, in the open: the nearest, by a distance that blood (`bleeding`), running or struggling (`stirring`) make shorter and having to turn round (`behind`) or
 * company longer (`crowded` metres for each from the `shared`-th on), each with a liking of its own (`taste`). It leaves the one it is after for one that seems `leaves` times as far. Design values.
 */
export const PREY = { bleeding: 0.7, stirring: 0.8, behind: 1.6, taste: 0.2, shared: 3, crowded: 1.5, leaves: 0.65, looksEvery: 0.5 } as const

/** How people in the open behave (metres, seconds, m/s; design values): how far they notice one of the dead ahead of them and at any side, how long a run lasts and what they have left when out of breath. */
export const CIVILIAN_OPEN = { sees: 6.5, feels: 2.4, aheadCosine: 0.1, calmAfter: 2.5, runs: 3.4, tired: 1.15, breath: 5, recovers: 0.6, strolls: 1.1, rests: [0.8, 3.5], looksAhead: [0.6, 1.3, 2.2], ways: 16, apart: 0.75, freeFor: 2.5 } as const

export type Civilians = {
  readonly list: readonly Civilian[]
  get(id: string): Civilian | undefined
  /** Moves the civilians, lets the agents hunt them, bites, deaths and turning (G 70144 `npcUpdate`, G 70042 `npcZombies`). */
  update(dt: number): void
  /** Joins the target's group: follows its leader or the target. */
  join(id: string): void
  /** In the open: puts it at (x, z), whole and well. */
  place(id: string, x: number, z: number): void
  /** In the open: whoever held it no longer does. It is not caught again for a moment. */
  release(id: string): void
  /** In the open: it fell dead and from now on is agent row `agent` of the crowd. */
  fell(id: string, agent: number): void
  /** Takes it off the ground: `gone`. */
  leave(id: string): void
  /** Leaves along a path of points; at the end it is `gone`. */
  flee(id: string, path: readonly (readonly [number, number])[]): void
  /** The route between two buildings (G 69974 `rota`): the points of one, the street crossing, the points of the other reversed. */
  route(from: string, to: string): [number, number][]
  on<K extends CivilianEventName>(event: K, listener: (event: CivilianEventMap[K]) => void): () => void
}

/**
 * Civilians on a crowd: a literal port of the team game's survivors on the block (`jogo.js` G 69960-70175: `pontos`, `rota`, `npcZombies`,
 * `zChaseNpc`, `npcMorre`, `npcVira`, `npcMove`, `npcUpdate`). They keep a routine by the hour, run home when an agent is near, follow a leader in a
 * group, leave along a path, open doors on the way; agents within 10 m that are closer to them than to the target hunt them, bite, and a bitten one
 * turns after `biteSeconds`. No names, lines, radio or diary: those are the game's, through the events.
 */
export function createCivilians(crowd: Crowd, options: CivilianOptions): Civilians {
  const N: CivilianNumbers = { ...CIVILIAN_DEFAULTS, ...options.numbers }
  const Z = crowd.store
  const grid = crowd.grid
  const doors = crowd.doors
  const hourNow = options.hour ?? (() => 12)
  const turnInto = options.turnInto ?? 0
  const listeners = new Map<CivilianEventName, Set<(event: never) => void>>()
  const emit = <K extends CivilianEventName>(event: K, payload: CivilianEventMap[K]): void => {
    for (const listener of listeners.get(event) ?? []) (listener as (event: CivilianEventMap[K]) => void)(payload)
  }
  const random = crowd.random
  const R = random
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
  const casaDe = (name: string): CivilianBuilding | undefined => options.buildings[name]
  const pontos =
    options.waypoints ??
    ((b: CivilianBuilding): [number, number][] => {
      const casa = !!b.house
      const side = b.front
      const front = side < 0 ? b.z + b.d : b.z
      const back = side < 0 ? b.z : b.z + b.d
      const cx = b.x + b.w / 2
      const inw = side < 0 ? -1 : 1
      const calc = side < 0 ? -N.sidewalk : N.sidewalk
      const pts: [number, number][] = [
        [cx + (casa ? N.houseOffset : 0), (front + (front + back) / 2) / 2],
        [cx, front + inw * N.doorInside],
        [cx, front - inw * N.doorOutside],
      ]
      if (casa) pts.push([cx, side < 0 ? -N.gate : N.gate])
      pts.push([cx, calc])
      return pts
    })
  const rota = (bA: CivilianBuilding, bB: CivilianBuilding): [number, number][] => {
    const a = pontos(bA)
    const b = pontos(bB).reverse()
    const out = a.slice()
    if (Math.sign(a[a.length - 1]![1]) !== Math.sign(b[0]![1])) out.push([a[a.length - 1]![0], b[0]![1]]) // crosses the street
    return out.concat(b)
  }
  const { open } = options
  const list: Civilian[] = options.people.map((spec, k) => {
    const p = open ? [0, 0] as const : pontos(casaDe(spec.home)!)[0]!
    return {
      id: spec.id,
      spec,
      k,
      x: p[0] + (spec.child ? N.childOffset : 0),
      z: p[1],
      yaw: 0,
      phase: 0,
      vx: 0,
      vz: 0,
      hp: spec.child ? N.hpChild : N.hpAdult,
      state: open ? 'gone' : 'home',
      path: [],
      pathIndex: 0,
      biteTimer: 0,
      attackTimer: 0,
      fear: 0,
      goal: spec.home,
      stuckTimer: 0,
      agent: -1,
    }
  })
  const byId = new Map(list.map((c) => [c.id, c]))
  const exposed = (n: Civilian): boolean => n.state !== 'dead' && n.state !== 'undead' && n.state !== 'gone'
  const target = () => crowd.target?.state ?? null
  const distToTarget = (x: number, z: number): number => {
    const t = target()
    return t ? Math.hypot(x - t.x, z - t.z) : 0
  }

  const turn = (n: Civilian): void => {
    n.state = 'undead'
    const i = crowd.spawn(n.x, n.z, turnInto)
    if (i >= 0) {
      Z.color[i] = n.spec.color ?? Z.color[i]!
      Z.named[i] = n.k
      Z.height[i] = n.spec.child ? N.childHeight : Z.height[i]!
      Z.build[i] = n.spec.child ? N.childBuild : Z.build[i]!
      Z.age[i] = 0
      Z.state[i] = STATE.CHASE
      n.agent = i
    }
    emit('turned', { id: n.id, agent: i })
  }
  const die = (n: Civilian): void => {
    if (n.biteTimer > 0) return turn(n)
    n.state = 'dead'
    n.vx = n.vz = 0
    // the body with what it carried (the game's own item stays with the game)
    crowd.corpses.add({
      x: n.x,
      z: n.z,
      yaw: n.yaw,
      height: n.spec.child ? N.childHeight : 1,
      build: n.spec.child ? N.childBuild : 1,
      missing: 0,
      color: n.spec.color ?? 0,
      variant: -1,
      skin: 0.4,
      seed: R() * 10,
      named: n.k,
    })
    crowd.effect({ effect: 'blood', point: [n.x, 1, n.z], age: 0, amount: 300, died: true })
    emit('died', { id: n.id, cause: 'attacked' })
  }

  // ----- whom of several an agent goes for, in the open -----
  /** How many are after each person already. */
  const sought = new Uint8Array(list.length)
  let glances = 0
  /** How far off someone seems to agent `i`: metres, fewer the more it draws them. */
  const seems = (i: number, k: number, x: number, z: number, isBleeding: boolean, isStirring: boolean, others: number): number => {
    const dx = x - Z.x[i]!
    const dz = z - Z.z[i]!
    const d = Math.hypot(dx, dz)
    const isBehind = dx * Math.sin(Z.yaw[i]!) + dz * Math.cos(Z.yaw[i]!) < 0
    const taste = 1 + PREY.taste * (2 * unit(Z.identity[i]!, k, SALT.PREY) - 1)
    return d * taste * (isBleeding ? PREY.bleeding : 1) * (isStirring ? PREY.stirring : 1) * (isBehind ? PREY.behind : 1) + PREY.crowded * Math.max(0, others - PREY.shared + 1)
  }
  /** Agent `i` looks round: it goes for whoever draws it most of those it sees, the player among them, and leaves the one it is after only for one that draws it far more. */
  const choose = (i: number): void => {
    const now = Z.hunts[i]!
    let best = Infinity
    let chosen = -1
    let current = Infinity
    for (const n of list) {
      if (!exposed(n) || n.state === 'home' || (n.x - Z.x[i]!) ** 2 + (n.z - Z.z[i]!) ** 2 >= N.sightSquared || !grid.losClear(Z.x[i]!, Z.z[i]!, n.x, n.z)) continue
      const isStirring = n.state === 'held' || Math.hypot(n.vx, n.vz) > CIVILIAN_OPEN.strolls * 1.3
      const seen = seems(i, n.k, n.x, n.z, n.biteTimer > 0 || n.hp < N.hpAdult, isStirring, sought[n.k]! - (now === n.k ? 1 : 0))
      if (now === n.k) current = seen
      if (seen < best) {
        best = seen
        chosen = n.k
      }
    }
    const t = target()
    const isPlayerSeen = t !== null && t.alive && (t.x - Z.x[i]!) ** 2 + (t.z - Z.z[i]!) ** 2 < N.sightSquared && grid.losClear(Z.x[i]!, Z.z[i]!, t.x, t.z)
    if (isPlayerSeen) {
      const seen = seems(i, -1, t.x, t.z, t.bleeding > 0, false, 0)
      if (now < 0 && Z.state[i] === STATE.CHASE) current = seen
      if (seen < best) {
        best = seen
        chosen = -1
      }
    }
    if (best === Infinity || chosen === now || (current < Infinity && best > current * PREY.leaves)) return
    if (now >= 0) sought[now]!--
    if (chosen >= 0) sought[chosen]!++
    Z.hunts[i] = chosen
    Z.state[i] = STATE.CHASE
  }

  // ----- the agents against the civilians (G 70042 npcZombies) -----
  const isBlinded = (i: number): boolean => (Z.missing[i]! & BLINDED) === BLINDED
  /** The one it was after is out of its reach. Without eyes it knows of nobody else: it does not turn to a quiet target it never heard. */
  const loses = (i: number): void => {
    Z.hunts[i] = -1
    if (isBlinded(i) && Z.state[i] === STATE.CHASE) Z.state[i] = STATE.WANDER
  }
  const agentsAgainst = (dt: number): void => {
    const t = target()
    if (open) {
      sought.fill(0)
      for (let i = 0; i < Z.n; i++) if (Z.hunts[i]! >= 0) sought[Z.hunts[i]!]!++
      glances += dt / PREY.looksEvery
    }
    for (let i = 0; i < Z.n; i++) {
      if (Z.band[i]! > 1) continue
      if (open && Z.state[i]! <= 1 && !isBlinded(i)) {
        // with nobody to go for it looks all the time; to change its mind, each at its own moment
        const own = glances + unit(Z.identity[i]!, 0, SALT.PREY)
        if ((Z.hunts[i]! < 0 && Z.state[i] === STATE.WANDER) || Math.floor(own) !== Math.floor(own - dt / PREY.looksEvery)) choose(i)
      }
      const k = Z.hunts[i]!
      if (k >= 0) {
        const n = list[k]!
        if (!exposed(n)) {
          loses(i)
          continue
        }
        const dx = n.x - Z.x[i]!
        const dz = n.z - Z.z[i]!
        const d = Math.hypot(dx, dz)
        // one that lost its eyes has only its nose for who keeps quiet
        if (d > (isBlinded(i) ? EYELESS.smells : N.leaveDistance)) {
          loses(i)
          continue
        }
        if (open) {
          if (d < N.attackRange && n.state === 'roaming' && !((roamers.get(n)?.freeFor ?? 0) > 0) && Z.balance[i] === BALANCE.STANDING && Z.state[i]! <= 1 && (Z.lunge[i] === 0 || (Z.lunge[i]! > skeleton.UNDEAD_LUNGE.reaches && Z.lunge[i]! < skeleton.UNDEAD_LUNGE.misses))) {
            Z.lunge[i] = 0
            n.state = 'held'
            n.vx = n.vz = 0
            open.onReach(n, i)
          }
        } else if (d < N.attackRange) {
          Z.attackTimer[i]! -= dt
          if (Z.attackTimer[i]! <= 0) {
            Z.attackTimer[i] = N.attackEvery
            const C = crowd.pack.types[Z.type[i]!]!
            n.hp -= C.damage
            n.fear = N.fearAfterHit
            crowd.sound('flesh', 0.7, n.x, 1, n.z, distToTarget(n.x, n.z))
            crowd.effect({ effect: 'blood', point: [n.x, 1.2, n.z], age: 0, amount: 30, died: false })
            if (n.biteTimer <= 0 && R() < C.bite * N.biteFactor) {
              n.biteTimer = N.biteSeconds
              emit('bitten', { id: n.id, near: distToTarget(n.x, n.z) < N.nearMessage })
            }
            if (n.hp <= 0) die(n)
          }
        }
      } else if (!open && Z.state[i]! <= 1 && !isBlinded(i)) {
        for (const n of list) {
          if (!exposed(n) || n.state === 'home') continue
          const dx = n.x - Z.x[i]!
          const dz = n.z - Z.z[i]!
          const d2 = dx * dx + dz * dz
          const dp = t ? (t.x - Z.x[i]!) ** 2 + (t.z - Z.z[i]!) ** 2 : Infinity
          if (d2 < N.sightSquared && d2 < dp && grid.losClear(Z.x[i]!, Z.z[i]!, n.x, n.z)) {
            Z.hunts[i] = n.k
            Z.state[i] = STATE.CHASE
            break
          }
        }
      }
    }
  }
  // the crowd calls it: an agent hunting a civilian goes straight at it (G 70073 zChaseNpc)
  crowd.setHunt((i, tdt) => {
    const n = list[Z.hunts[i]!]
    if (!n) return false
    const dx = n.x - Z.x[i]!
    const dz = n.z - Z.z[i]!
    const d = Math.hypot(dx, dz) || 1
    if (n.state === 'roaming' && crowd.lunge(i, dx / d, dz / d, d, tdt)) return true
    const way = crowd.approach(i, dx / d, dz / d, d)
    const sp = d < 1 ? 0 : crowd.chaseSpeed(i) * way[2]!
    Z.vx[i] = way[0]! * sp
    Z.vz[i] = way[1]! * sp
    Z.yaw[i] = Math.atan2(way[0]!, way[1]!)
    return true
  })

  // ----- moving (G 70125 npcMove) -----
  const blocked = (x: number, z: number): boolean => grid.solidAt(x, z, N.bodyHeight) || crowd.movableAt(x, z, N.bodyRadius) !== null
  /** The way round (1: counter-clockwise seen from above, -1: clockwise) a civilian took about the piece of furniture in its way, kept while it is ahead so it does not swing back and forth. */
  const roundSides = new WeakMap<Civilian, number>()
  /**
   * A piece of furniture on the way to the goal `(ax, az)`: the way along it, tangent to its nearest point and always turning the same way, so the body walks
   * round it and its corners as a person walks round a sofa instead of pressing on it. The way is toward the goal, or the shorter one when the goal is right behind.
   * Null when nothing movable is ahead.
   */
  const roundFurniture = (n: Civilian, ax: number, az: number): readonly [number, number] | null => {
    const m = crowd.movableAt(n.x + ax * N.probe, n.z + az * N.probe, N.bodyRadius)
    if (!m) {
      roundSides.delete(n)
      return null
    }
    let ox = n.x - Math.max(m.minX, Math.min(m.maxX, n.x))
    let oz = n.z - Math.max(m.minZ, Math.min(m.maxZ, n.z))
    const length = Math.hypot(ox, oz) || 1
    ox /= length
    oz /= length
    let side = roundSides.get(n)
    if (side === undefined) {
      const toward = -oz * ax + ox * az
      // right behind it: the end of the face that is nearer along (-oz, ox)
      const plusEnd = Math.abs(oz) >= Math.abs(ox) ? (-oz > 0 ? m.maxX - n.x : n.x - m.minX) : ox > 0 ? m.maxZ - n.z : n.z - m.minZ
      const minusEnd = Math.abs(oz) >= Math.abs(ox) ? (-oz > 0 ? n.x - m.minX : m.maxX - n.x) : ox > 0 ? n.z - m.minZ : m.maxZ - n.z
      side = Math.abs(toward) > ROUND_TOWARD ? Math.sign(toward) : plusEnd <= minusEnd ? 1 : -1
      roundSides.set(n, side)
    }
    return [-oz * side, ox * side]
  }
  const move = (n: Civilian, dt: number, tx: number, tz: number, sp: number): boolean => {
    const dx = tx - n.x
    const dz = tz - n.z
    const d = Math.hypot(dx, dz)
    if (d < N.arrive) {
      n.vx = n.vz = 0
      return true
    }
    let ax = dx / d
    let az = dz / d
    // a piece of furniture on the way to the goal: walked round along its face (a person does not shove a sofa)
    const round = roundFurniture(n, ax, az)
    if (round) [ax, az] = round
    // round a wall: tries 0, ±40°, ±80°
    else for (const a of N.whiskers) {
      const c = Math.cos(a)
      const s = Math.sin(a)
      const bx = ax * c - az * s
      const bz = ax * s + az * c
      if (!blocked(n.x + bx * N.probe, n.z + bz * N.probe)) {
        ax = bx
        az = bz
        break
      }
    }
    // a closed door ahead: opens it
    const c = grid.cellOf(n.x + ax * N.doorProbe, n.z + az * N.doorProbe)
    const di = doors.at(c)
    if (c >= 0 && di >= 0) {
      const D = doors.list[di]!
      if (!D.open && !D.broken && !D.planks) {
        doors.set(di, true)
        crowd.sound('wood', 0.3, D.x, 1, D.z, distToTarget(D.x, D.z))
      }
    }
    n.vx = lerp(n.vx, ax * sp, Math.min(1, dt * N.steer))
    n.vz = lerp(n.vz, az * sp, Math.min(1, dt * N.steer))
    const nx = n.x + n.vx * dt
    const nz = n.z + n.vz * dt
    if (!blocked(nx, n.z)) n.x = nx
    if (!blocked(n.x, nz)) n.z = nz
    n.yaw = Math.atan2(n.vx, n.vz)
    return false
  }

  // ----- in the open -----
  type Roamer = { calm: number; breath: number; isSpent: boolean; rest: number; goal: readonly [number, number] | null; heading: readonly [number, number]; freeFor: number }
  const roamers = new Map<Civilian, Roamer>()
  const roamerOf = (n: Civilian): Roamer => {
    let roamer = roamers.get(n)
    if (!roamer) roamers.set(n, (roamer = { calm: 0, breath: CIVILIAN_OPEN.breath, isSpent: false, rest: 0, goal: null, heading: [Math.sin(n.yaw), Math.cos(n.yaw)], freeFor: 0 }))
    return roamer
  }
  const isOut = (x: number, z: number): boolean => !!open && (x < open.minX || x > open.maxX || z < open.minZ || z > open.maxZ)
  /** Away from the dead it noticed: the sum of the ways off them, the near ones most. Null when there is none. */
  const awayFromDead = (n: Civilian, isAfraid: boolean): readonly [number, number] | null => {
    let ax = 0
    let az = 0
    for (let i = 0; i < Z.n; i++) {
      if (Z.balance[i] === BALANCE.FALLEN) continue
      const dx = n.x - Z.x[i]!
      const dz = n.z - Z.z[i]!
      const d = Math.hypot(dx, dz) || 0.01
      if (d > CIVILIAN_OPEN.sees) continue
      const ahead = -(dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw)) / d
      if (d > CIVILIAN_OPEN.feels && ((!isAfraid && ahead < CIVILIAN_OPEN.aheadCosine) || !grid.losClear(n.x, n.z, Z.x[i]!, Z.z[i]!))) continue
      ax += dx / (d * d * d)
      az += dz / (d * d * d)
    }
    const length = Math.hypot(ax, az)
    return length > 0 ? [ax / length, az / length] : null
  }
  /** Of the ways round it, the one that takes it off them, has the most room and is least of a turn. */
  const wayOut = (n: Civilian, away: readonly [number, number], heading: readonly [number, number]): readonly [number, number] => {
    let best: readonly [number, number] = away
    let most = -Infinity
    for (let k = 0; k < CIVILIAN_OPEN.ways; k++) {
      const angle = (k / CIVILIAN_OPEN.ways) * Math.PI * 2
      const [x, z] = [Math.sin(angle), Math.cos(angle)]
      const room = CIVILIAN_OPEN.looksAhead.findIndex((far) => isOut(n.x + x * far, n.z + z * far) || blocked(n.x + x * far, n.z + z * far))
      const score = x * away[0] + z * away[1] + 0.35 * (x * heading[0] + z * heading[1]) - (room < 0 ? 0 : [4, 1.6, 0.7][room]!)
      if (score > most) {
        most = score
        best = [x, z]
      }
    }
    return best
  }
  const roam = (n: Civilian, dt: number): void => {
    const roamer = roamerOf(n)
    roamer.freeFor -= dt
    const away = awayFromDead(n, roamer.calm > 0)
    roamer.calm = away ? CIVILIAN_OPEN.calmAfter : roamer.calm - dt
    const isWell = n.biteTimer <= 0
    if (roamer.calm > 0) {
      roamer.breath = Math.max(0, roamer.breath - dt)
      if (roamer.breath === 0) roamer.isSpent = true
      if (away) roamer.heading = wayOut(n, away, roamer.heading)
      roamer.goal = null
      roamer.rest = 0
      const speed = (roamer.isSpent ? CIVILIAN_OPEN.tired : CIVILIAN_OPEN.runs) * (isWell ? 1 : N.bittenSpeed * N.bittenSpeed)
      move(n, dt, n.x + roamer.heading[0] * 1.5, n.z + roamer.heading[1] * 1.5, speed)
    } else {
      roamer.breath = Math.min(CIVILIAN_OPEN.breath, roamer.breath + dt * CIVILIAN_OPEN.recovers)
      if (roamer.breath > CIVILIAN_OPEN.breath * 0.5) roamer.isSpent = false
      n.stuckTimer += dt
      if ((roamer.rest -= dt) > 0) {
        n.vx *= 0.8
        n.vz *= 0.8
      } else if (!roamer.goal) {
        const goal = [open!.minX + R() * (open!.maxX - open!.minX), open!.minZ + R() * (open!.maxZ - open!.minZ)] as const
        if (!blocked(goal[0], goal[1])) roamer.goal = goal
        n.stuckTimer = 0
      } else if (move(n, dt, roamer.goal[0], roamer.goal[1], CIVILIAN_OPEN.strolls * (isWell ? 1 : N.bittenSpeed)) || n.stuckTimer > N.stuckSeconds) {
        roamer.goal = null
        roamer.rest = CIVILIAN_OPEN.rests[0] + R() * (CIVILIAN_OPEN.rests[1] - CIVILIAN_OPEN.rests[0])
      }
    }
    // nobody stands in somebody else
    const keepOff = (x: number, z: number): void => {
      const [dx, dz] = [n.x - x, n.z - z]
      const d = Math.hypot(dx, dz)
      if (d === 0 || d >= CIVILIAN_OPEN.apart) return
      const step = (CIVILIAN_OPEN.apart - d) * Math.min(1, dt * 6)
      if (!blocked(n.x + (dx / d) * step, n.z + (dz / d) * step)) {
        n.x += (dx / d) * step
        n.z += (dz / d) * step
      }
    }
    for (const other of list) if (other !== n && (other.state === 'roaming' || other.state === 'held')) keepOff(other.x, other.z)
    const t = target()
    if (t) keepOff(t.x, t.z)
    n.x = Math.min(open!.maxX, Math.max(open!.minX, n.x))
    n.z = Math.min(open!.maxZ, Math.max(open!.minZ, n.z))
  }
  const updateOpen = (dt: number): void => {
    for (const n of list) {
      if (n.state !== 'roaming') continue
      if (n.biteTimer > 0 && (n.biteTimer -= dt) <= 0) {
        n.vx = n.vz = 0
        open!.onSick(n)
        continue
      }
      roam(n, dt)
    }
  }

  const update = (dt: number): void => {
    agentsAgainst(dt)
    if (open) return updateOpen(dt)
    const h = hourNow()
    const t = target()
    for (const n of list) {
      if (n.state === 'dead' || n.state === 'undead' || n.state === 'gone') continue
      if (n.biteTimer > 0) {
        n.biteTimer -= dt
        if (n.biteTimer <= 0) {
          turn(n)
          continue
        }
      }
      // fear: an agent near sends it home (or close to its leader in a group)
      let perto = 99
      for (let i = 0; i < Z.n; i++) {
        if (Z.band[i]) continue
        const d = Math.hypot(Z.x[i]! - n.x, Z.z[i]! - n.z)
        if (d < perto) perto = d
      }
      const sp = (perto < N.fearRange ? N.fearSpeed : N.walkSpeed) * (n.spec.child ? N.childSpeed : 1) * (n.biteTimer > 0 ? N.bittenSpeed : 1)
      if (n.state === 'group') {
        const leaderCivilian = n.spec.leader ? byId.get(n.spec.leader) : undefined
        const lider = leaderCivilian && leaderCivilian.state === 'group' ? leaderCivilian : t
        if (lider) {
          const dd = Math.hypot(lider.x - n.x, lider.z - n.z)
          if (dd > (n.spec.followDistance ?? 2.2)) move(n, dt, lider.x, lider.z, dd > N.groupRunBeyond ? N.groupRunSpeed : sp)
          else {
            n.vx *= 0.8
            n.vz *= 0.8
          }
        }
      } else if (n.state === 'fleeing') {
        const p = n.path[n.pathIndex]
        if (!p) {
          n.state = 'gone'
          emit('gone', { id: n.id })
          continue
        }
        n.stuckTimer += dt
        if (move(n, dt, p[0], p[1], N.fleeSpeed * (n.spec.child ? N.childFleeFactor : 1)) || n.stuckTimer > N.stuckSeconds) {
          n.pathIndex++
          n.stuckTimer = 0
        }
      } else if (n.spec.routine) {
        // the routine by hour: walks to the building of the hour
        let alvo = n.spec.home
        for (const [hh, onde] of n.spec.routine) if (h >= hh && h < hh + 1) alvo = onde
        if (perto < N.fearRange) alvo = n.spec.home
        if (alvo !== n.goal) {
          const home = casaDe(n.spec.home)!
          n.path = rota(casaDe(n.goal) ?? home, casaDe(alvo) ?? home)
          n.pathIndex = 0
          n.goal = alvo
          n.state = 'walking'
        }
        if (n.state === 'walking') {
          const p = n.path[n.pathIndex]
          n.stuckTimer += dt
          if (!p) n.state = 'home'
          else if (move(n, dt, p[0], p[1], sp) || n.stuckTimer > N.stuckSeconds) {
            n.pathIndex++
            n.stuckTimer = 0
          }
        } else {
          n.vx *= 0.8
          n.vz *= 0.8
        }
      } else {
        n.vx *= 0.8
        n.vz *= 0.8
      }
      {
        const v = Math.hypot(n.vx, n.vz)
        n.phase += dt * (v < 0.05 ? 0 : N.cadenceBase + N.cadencePerSpeed * v)
      }
    }
    // a named agent: walks the street of its old routine slowly while it sees nobody
    for (let i = 0; i < Z.n; i++)
      if (Z.named[i]! >= 0 && Z.state[i] === STATE.WANDER && R() < dt * N.patrolChance) {
        const n = list[Z.named[i]!]
        if (!n) continue
        const p = pontos(casaDe(n.spec.home)!)
        const q = p[Math.floor(R() * p.length)]!
        Z.wx[i] = q[0]
        Z.wz[i] = q[1]
      }
  }

  return {
    list,
    get: (id) => byId.get(id),
    update,
    join(id) {
      const n = byId.get(id)
      if (n && exposed(n)) n.state = 'group'
    },
    flee(id, path) {
      const n = byId.get(id)
      if (!n || !exposed(n)) return
      n.state = 'fleeing'
      n.path = path.map(([x, z]) => [x, z])
      n.pathIndex = 0
      // a new way out starts its own count: the time stuck on an earlier one does not skip the first point of this one
      n.stuckTimer = 0
    },
    place(id, x, z) {
      const n = byId.get(id)
      if (!n) return
      roamers.delete(n)
      Object.assign(n, { x, z, vx: 0, vz: 0, yaw: R() * Math.PI * 2, state: 'roaming', hp: n.spec.child ? N.hpChild : N.hpAdult, biteTimer: 0, stuckTimer: 0, agent: -1 })
    },
    release(id) {
      const n = byId.get(id)
      if (!n || n.state !== 'held') return
      n.state = 'roaming'
      Object.assign(roamerOf(n), { freeFor: CIVILIAN_OPEN.freeFor, calm: CIVILIAN_OPEN.calmAfter, breath: CIVILIAN_OPEN.breath * 0.6, isSpent: false })
    },
    fell(id, agent) {
      const n = byId.get(id)
      if (n) Object.assign(n, { state: 'undead', agent, vx: 0, vz: 0, biteTimer: 0 })
    },
    leave(id) {
      const n = byId.get(id)
      if (n) n.state = 'gone'
    },
    route(from, to) {
      return rota(casaDe(from)!, casaDe(to)!)
    },
    on(event, listener) {
      let set = listeners.get(event)
      if (!set) listeners.set(event, (set = new Set()))
      set.add(listener as (event: never) => void)
      return () => void set.delete(listener as (event: never) => void)
    },
  }
}
