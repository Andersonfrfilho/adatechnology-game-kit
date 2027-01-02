import type { Vec3 } from '@adatechnology/game-contracts'

import { DOWN_BODY_SIZE, downBodyOf, downTrunkOf, isKnockedDown } from '../down-body'
import type { DownBodies } from '../down-body'
import type { NavGrid } from '../grid'
import { BALANCE_DEFAULTS } from '../physics/options'
import type { CrowdStore } from '../store'
import defaults from '../data/defaults.json'
import { BALANCE } from '../types'

/**
 * Armed survivors against the horde: people with a gun who hold a spot (or fall back to another when told), pick the nearest living agent of the crowd in range and in sight, turn to it,
 * aim and fire their weapon at its own rate, reload when the magazine is empty and the reserve has rounds, and die when the horde reaches them. Logic only: what a round does is the
 * host's (`shoot`: the same path as the player's rounds, `shootThrough` of this package), and the body is drawn by the host (the mannequin of `game-characters-three` with the gun in its
 * hands). The gun is any weapon that fires like `WeaponState` of `game-weapons` (`trigger`, `release`, `update`, `reload`): its rate, spread, magazine and reload time are the weapon's.
 * It draws no random number of its own: the same crowd, the same guns (their seeds) and the same steps give the same fight.
 */

/** What a survivor fires: `WeaponState` of `game-weapons` is one. */
export type SurvivorGun<TShot = unknown> = {
  trigger(origin: Vec3, direction: Vec3, dt: number, held?: boolean): { readonly shots: readonly TShot[]; readonly status: string }
  release(): unknown
  update(dt: number): void
  reload(): boolean
  readonly ammo: number
  readonly reserve: number
  readonly reloading: boolean
  /** A stoppage (a jam, a misfire: `WeaponState.fault`), whether it is being cleared, and the clearing: a gun that has them stops firing and reloading until it is cleared. */
  readonly fault?: string | null
  readonly clearing?: boolean
  clearFault?(): boolean
  /** A double-action pull (`WeaponState.pulling`, `followPull`, `dropPull`): its shot comes on a later step than the trigger. */
  readonly pulling?: number | null
  followPull?(origin?: Vec3, direction?: Vec3): { readonly shots: readonly TShot[] } | null
  dropPull?(): void
}

export type SurvivorState = 'idle' | 'aim' | 'fire' | 'reload' | 'clear' | 'move' | 'dead'

export type SurvivorSpec<TShot = unknown> = {
  readonly id: string
  readonly x: number
  readonly z: number
  /** Where it looks at the start (radians; forward is `(sin yaw, cos yaw)`, the crowd's). Default 0. */
  readonly yaw?: number
  readonly gun: SurvivorGun<TShot>
  /** The trigger is held for bursts (an automatic weapon); otherwise it is pulled shot by shot. */
  readonly auto: boolean
  /** Health points (default 100). */
  readonly hp?: number
  /** Driven by the host (a player): it does not pick, turn, aim, fire or walk by itself; the step only runs its gun's clock and the horde's reach on it. */
  readonly manual?: boolean
}

export type Survivor<TShot = unknown> = {
  readonly id: string
  readonly gun: SurvivorGun<TShot>
  x: number
  z: number
  yaw: number
  /** Ground speed now, m/s (the drawing picks the gait by it). */
  speed: number
  /** The aim's pitch, radians (positive up). */
  pitch: number
  hp: number
  alive: boolean
  state: SurvivorState
  /** The agent of the crowd it aims at, or -1. */
  target: number
  /** Seconds since it died. */
  deadFor: number
  /** The way the attack that killed it throws it (world x and z, unit: from the nearest biter to it); both 0 while it lives. The drawing falls to that side. */
  blowX: number
  blowZ: number
  /** Rounds it fired in the last step (the drawing's kick, the host's flash). */
  fired: number
}

export type SurvivorsOptions<TShot = unknown> = {
  readonly members: readonly SurvivorSpec<TShot>[]
  /** The round of a survivor's gun: the host sends it down the world's path (the crowd's bodies, then the walls). */
  readonly shoot: (survivor: Survivor<TShot>, shot: TShot) => void
  /** The height of the ground (default 0). */
  readonly groundAt?: (x: number, z: number) => number
  /** Whether nothing stands between two points (the world's ray); default always. */
  readonly lineOfSight?: (from: Vec3, to: Vec3) => boolean
  /** Told once when a survivor dies. */
  readonly onDeath?: (survivor: Survivor<TShot>) => void
  readonly numbers?: Partial<SurvivorNumbers>
}

export type SurvivorNumbers = {
  /** Metres within which an agent is a target. */
  readonly range: number
  /**
   * Metres past `range` within which an agent held still (slower than `stalledSpeed` m/s: stuck on the bodies of the ones shot, staggering, down) is a target too. The dead fall away from
   * the gun, so the first ones shot at the edge of the range lie just past it, and the horde that trips and jams on them would stand there out of range for ever.
   */
  readonly stalledMargin: number
  readonly stalledSpeed: number
  /** Seconds between two choices of the target. */
  readonly pick: number
  /** How fast the body turns to its target, rad/s. */
  readonly turn: number
  /** Radians off the target under which it fires. */
  readonly aimTolerance: number
  /** Height of the muzzle over the feet, and how far ahead of the body, metres. */
  readonly muzzle: number
  readonly muzzleAhead: number
  /** Share of an agent's standing height it aims at (the chest). */
  readonly aimAt: number
  /** An automatic weapon's burst and the pause after it, seconds. */
  readonly burst: number
  readonly pause: number
  /** Seconds between two pulls of a semi-automatic weapon. */
  readonly pull: number
  /** Walk and run speeds when it moves to a spot, m/s; it runs when the spot is farther than `runFrom` metres. */
  readonly walk: number
  readonly run: number
  readonly runFrom: number
  /** Metres within which an agent standing reaches it (by default the horde's own `attackRange`, the reach it bites the player at), and the health it takes a second. */
  readonly reach: number
  readonly bite: number
  /** The radius of a survivor's body on the walk grid, metres: no part of it stands in a solid cell (a car, a wall, a barricade). */
  readonly body: number
  /** How far a spot in a solid cell is moved to free ground at most, metres. */
  readonly freeSearch: number
  /** How many lines of sight (the host's ray, the dear one) all the survivors ask in one step, at most, shared out evenly (one each at least): the rest wait for the next step. */
  readonly sightChecks: number
  /** Seconds a survivor walks without getting closer to its spot (an obstacle it only slides along) before it gives the spot up and fights where it stands. */
  readonly giveUp: number
}

export const SURVIVOR_DEFAULTS: SurvivorNumbers = {
  range: 70,
  stalledMargin: 4,
  stalledSpeed: 0.5,
  pick: 0.25,
  turn: 5,
  aimTolerance: 0.05,
  muzzle: 1.42,
  muzzleAhead: 0.45,
  aimAt: 0.72,
  burst: 0.4,
  pause: 0.35,
  pull: 0.3,
  walk: 1.4,
  run: 3.6,
  runFrom: 4,
  reach: defaults.numbers.attackRange,
  bite: 22,
  body: 0.3,
  freeSearch: 6,
  giveUp: 1.5,
  sightChecks: 10,
}

/** How tall an agent stands per unit of the store's `height` (`CROWD_BODY.standing` of the shots), metres. */
const STANDING = 1.75

export type Survivors<TShot = unknown> = {
  readonly list: readonly Survivor<TShot>[]
  /** Sends a survivor (by id) to a spot: it walks, or runs when the spot is far, and holds there. */
  moveTo(id: string, x: number, z: number): void
  /** One fixed step: the targets, the aim, the trigger, the reloads, the moves and the horde's reach. */
  update(dt: number): void
}

const wrap = (angle: number): number => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))

export function createSurvivors<TShot>(crowd: { readonly store: CrowdStore; readonly grid?: NavGrid; readonly downBodies?: DownBodies }, options: SurvivorsOptions<TShot>): Survivors<TShot> {
  const numbers: SurvivorNumbers = { ...SURVIVOR_DEFAULTS, ...options.numbers }
  // the walk grid of the crowd (the horde's own obstacles: the buildings, the vehicles, the props): a survivor stands and walks only where its whole body is on free ground
  const grid = crowd.grid
  const isFree = (x: number, z: number): boolean => {
    if (!grid) return true
    const r = numbers.body
    return !grid.blocked(x, z) && !grid.blocked(x + r, z) && !grid.blocked(x - r, z) && !grid.blocked(x, z + r) && !grid.blocked(x, z - r)
  }
  const freePoint = { x: 0, z: 0 }
  /** The free point nearest `(x, z)` in rings of a quarter metre (the point itself when free; itself too when nothing is free within `freeSearch`). */
  const nearestFree = (x: number, z: number): { x: number; z: number } => {
    freePoint.x = x
    freePoint.z = z
    if (isFree(x, z)) return freePoint
    for (let ring = 0.25; ring <= numbers.freeSearch; ring += 0.25) {
      const steps = Math.ceil((ring * Math.PI * 2) / 0.25)
      for (let k = 0; k < steps; k++) {
        const angle = (k / steps) * Math.PI * 2
        const px = x + Math.cos(angle) * ring
        const pz = z + Math.sin(angle) * ring
        if (!isFree(px, pz)) continue
        freePoint.x = px
        freePoint.z = pz
        return freePoint
      }
    }
    return freePoint
  }
  const groundAt = options.groundAt ?? (() => 0)
  const list: Survivor<TShot>[] = []
  const inner: Array<{ spot: { x: number; z: number } | null; picked: number; targetId: number; trigger: number; held: boolean; fresh: boolean; auto: boolean; manual: boolean; stuck: number; from: number }> = []
  for (const spec of options.members) {
    const start = nearestFree(spec.x, spec.z)
    list.push({ id: spec.id, gun: spec.gun, x: start.x, z: start.z, yaw: spec.yaw ?? 0, speed: 0, pitch: 0, hp: spec.hp ?? 100, alive: true, state: 'idle', target: -1, deadFor: 0, blowX: 0, blowZ: 0, fired: 0 })
    inner.push({ spot: null, picked: 0, targetId: 0, trigger: 0, held: false, fresh: false, auto: spec.auto, manual: spec.manual === true, stuck: 0, from: 0 })
  }
  const origin: Vec3 = [0, 0, 0]
  const aimPoint: Vec3 = [0, 0, 0]
  const direction: Vec3 = [0, 0, 0]

  const isDown = (store: CrowdStore, agent: number): boolean => store.crawl[agent] === 1 || store.balance[agent] === BALANCE.FALLEN || store.balance[agent] === BALANCE.THROWN
  const downBodies = crowd.downBodies ?? BALANCE_DEFAULTS.bodies
  const points = new Float64Array(DOWN_BODY_SIZE)
  const chestOf = (store: CrowdStore, agent: number, out: Vec3): Vec3 => {
    const x = store.x[agent] ?? 0
    const z = store.z[agent] ?? 0
    if (isKnockedDown(store, agent)) {
      // the middle of the trunk, where the body is and not where it stood
      downBodyOf(store, agent, downBodies, points)
      downTrunkOf(points, out)
      out[0] += x
      out[1] += groundAt(x, z) + (store.y[agent] ?? 0)
      out[2] += z
      return out
    }
    out[0] = x
    out[1] = groundAt(x, z) + (store.y[agent] ?? 0) + (isDown(store, agent) ? 0.25 : STANDING * (store.height[agent] ?? 1) * numbers.aimAt)
    out[2] = z
    return out
  }
  const muzzleOf = (survivor: Survivor<TShot>, out: Vec3): Vec3 => {
    out[0] = survivor.x + Math.sin(survivor.yaw) * numbers.muzzleAhead
    out[1] = groundAt(survivor.x, survivor.z) + numbers.muzzle
    out[2] = survivor.z + Math.cos(survivor.yaw) * numbers.muzzleAhead
    return out
  }

  // the candidates of a pick, kept between steps (no allocation per pick), and the step's budget of rays
  const near: number[] = []
  let distance = new Float64Array(0)
  const byDistance = (a: number, b: number): number => (distance[a] as number) - (distance[b] as number)
  let sightsLeft = 0
  let starved = false

  /** The nearest living agent in range and in sight, or -1 (also when the step's rays ran out: `starved` tells, and it asks again next step). */
  const pick = (survivor: Survivor<TShot>, own: { from: number }): number => {
    const { store } = crowd
    const range2 = numbers.range * numbers.range
    const stalled = numbers.range + numbers.stalledMargin
    const stalled2 = stalled * stalled
    const still2 = numbers.stalledSpeed * numbers.stalledSpeed
    let best = -1
    let bestD = stalled2
    // nearest first: the line of sight is asked only of the ones nearer than the best in sight so far, in order of distance
    if (distance.length < store.n) distance = new Float64Array(Math.max(store.n, distance.length * 2))
    near.length = 0
    for (let agent = 0; agent < store.n; agent++) {
      if ((store.hp[agent] ?? 0) <= 0) continue
      const dx = (store.x[agent] ?? 0) - survivor.x
      const dz = (store.z[agent] ?? 0) - survivor.z
      const d = dx * dx + dz * dz
      if (d >= stalled2) continue
      const vx = store.vx[agent] ?? 0
      const vz = store.vz[agent] ?? 0
      if (d < range2 || vx * vx + vz * vz < still2) {
        distance[agent] = d
        near.push(agent)
      }
    }
    near.sort(byDistance)
    const lineOfSight = options.lineOfSight
    // a pick the rays ran out on goes on next step from the place in the list it stopped at, so the same nearest hidden ones are not asked over and over
    const from = own.from < near.length ? own.from : 0
    own.from = 0
    for (let k = from; k < near.length; k++) {
      const agent = near[k] as number
      const d = distance[agent] as number
      if (d >= bestD) break
      // the host's ray while the step's budget lasts (not the walk grid's `losClear`: the barricade a survivor fires over or through is solid there, and it would never shoot)
      if (lineOfSight) {
        if (sightsLeft <= 0) {
          starved = true
          own.from = k
          break
        }
        sightsLeft--
      }
      if (!lineOfSight || lineOfSight(muzzleOf(survivor, origin), chestOf(store, agent, aimPoint))) {
        best = agent
        bestD = d
        break
      }
    }
    return best
  }

  /** How many standing agents are at arm's length; the way from the nearest one to the survivor is left in `blow`. */
  const blow = { x: 0, z: 0 }
  const reached = (survivor: Survivor<TShot>): number => {
    const { store } = crowd
    let count = 0
    const reach2 = numbers.reach * numbers.reach
    let nearest = reach2
    for (let agent = 0; agent < store.n; agent++) {
      if ((store.hp[agent] ?? 0) <= 0 || isDown(store, agent)) continue
      const dx = (store.x[agent] ?? 0) - survivor.x
      const dz = (store.z[agent] ?? 0) - survivor.z
      const d = dx * dx + dz * dz
      if (d >= reach2) continue
      count++
      if (d >= nearest) continue
      nearest = d
      const length = Math.sqrt(d) || 1
      blow.x = -dx / length
      blow.z = -dz / length
    }
    return count
  }

  return {
    list,
    moveTo(id, x, z) {
      const at = list.findIndex((survivor) => survivor.id === id)
      const state = inner[at]
      if (!state) return
      const free = nearestFree(x, z)
      state.spot = { x: free.x, z: free.z }
      state.stuck = 0
    },
    update(dt) {
      const { store } = crowd
      let living = 0
      for (const survivor of list) if (survivor.alive) living++
      const share = Math.max(1, Math.floor(numbers.sightChecks / Math.max(1, living)))
      for (let index = 0; index < list.length; index++) {
        const survivor = list[index] as Survivor<TShot>
        const own = inner[index] as (typeof inner)[number]
        survivor.fired = 0
        if (!survivor.alive) {
          survivor.deadFor += dt
          survivor.speed = 0
          continue
        }
        // the horde's reach: every standing agent at arm's length bites
        const biting = reached(survivor)
        if (biting > 0) {
          survivor.hp -= numbers.bite * biting * dt
          if (survivor.hp <= 0) {
            survivor.hp = 0
            survivor.alive = false
            survivor.blowX = blow.x
            survivor.blowZ = blow.z
            survivor.state = 'dead'
            survivor.target = -1
            survivor.speed = 0
            survivor.gun.release()
            options.onDeath?.(survivor)
            continue
          }
        }
        if (own.manual) {
          // its trigger is the host's, and so is the shot of a pull
          survivor.gun.update(dt)
          if (survivor.gun.reloading) survivor.state = 'reload'
          else if (survivor.state === 'reload') survivor.state = 'idle'
          continue
        }
        // the move to a spot: walked, run when far; it holds the gun on the target while it walks, not while it runs
        let isRunning = false
        survivor.speed = 0
        if (own.spot) {
          const dx = own.spot.x - survivor.x
          const dz = own.spot.z - survivor.z
          const distance = Math.hypot(dx, dz)
          if (distance < 0.05) own.spot = null
          else {
            isRunning = distance > numbers.runFrom
            const speed = Math.min(distance / dt, isRunning ? numbers.run : numbers.walk)
            // a step into a solid cell slides along it (one axis), or stops
            const nx = survivor.x + (dx / distance) * speed * dt
            const nz = survivor.z + (dz / distance) * speed * dt
            const fromX = survivor.x
            const fromZ = survivor.z
            if (isFree(nx, nz)) {
              survivor.x = nx
              survivor.z = nz
            } else if (isFree(nx, survivor.z)) survivor.x = nx
            else if (isFree(survivor.x, nz)) survivor.z = nz
            // the speed it really made over the ground (a slide along an obstacle is slower, a blocked step none): the gait and the host read it
            survivor.speed = Math.hypot(survivor.x - fromX, survivor.z - fromZ) / dt
            // a spot it does not get closer to (blocked, or only sliding along a car): given up after `giveUp`, it fights from where it stands
            const closer = distance - Math.hypot(own.spot.x - survivor.x, own.spot.z - survivor.z)
            own.stuck = closer > speed * dt * 0.25 ? 0 : own.stuck + dt
            if (own.stuck >= numbers.giveUp) {
              own.spot = null
              own.stuck = 0
            }
            if (isRunning) survivor.yaw += wrap(Math.atan2(dx, dz) - survivor.yaw) * Math.min(1, numbers.turn * dt)
          }
        }
        survivor.gun.update(dt)
        for (const shot of survivor.gun.followPull?.()?.shots ?? []) {
          survivor.fired++
          options.shoot(survivor, shot)
        }
        // the target: chosen again now and then, and at once when the one it had is gone (the store moves the last agent into a removed one's slot: its identity tells)
        own.picked -= dt
        const lost = survivor.target >= store.n || (survivor.target >= 0 && ((store.identity[survivor.target] ?? 0) !== own.targetId || (store.hp[survivor.target] ?? 0) <= 0))
        if (own.picked <= 0 || lost) {
          own.picked = numbers.pick
          starved = false
          sightsLeft = share
          survivor.target = isRunning ? -1 : pick(survivor, own)
          // the step's rays ran out before it found one in sight: it asks again next step
          if (starved && survivor.target < 0) own.picked = 0
          own.targetId = survivor.target >= 0 ? (store.identity[survivor.target] ?? 0) : 0
        }
        // a stoppage: the trigger let go and the gun cleared (a gun with a fault neither fires nor reloads)
        if (survivor.gun.fault) {
          if (own.held) survivor.gun.release()
          own.held = false
          if (!survivor.gun.clearing) survivor.gun.clearFault?.()
          survivor.state = 'clear'
          continue
        }
        if (survivor.gun.reloading) {
          survivor.state = 'reload'
          continue
        }
        // nothing left to fire: it stands with the empty gun
        if (survivor.gun.ammo <= 0 && survivor.gun.reserve <= 0) {
          if (own.held) survivor.gun.release()
          own.held = false
          survivor.state = 'idle'
          continue
        }
        if (survivor.gun.ammo <= 0 && survivor.gun.reserve > 0) {
          if (own.held) survivor.gun.release()
          own.held = false
          survivor.gun.reload()
          survivor.state = 'reload'
          continue
        }
        if (isRunning || survivor.target < 0) {
          if (own.held) survivor.gun.release()
          own.held = false
          survivor.state = isRunning ? 'move' : survivor.speed > 0 ? 'move' : 'idle'
          continue
        }
        // turn to the target and fire when on it
        chestOf(store, survivor.target, aimPoint)
        muzzleOf(survivor, origin)
        const want = Math.atan2(aimPoint[0] - survivor.x, aimPoint[2] - survivor.z)
        const off = wrap(want - survivor.yaw)
        const step = numbers.turn * dt
        survivor.yaw = wrap(survivor.yaw + Math.max(-step, Math.min(step, off)))
        const dx = aimPoint[0] - origin[0]
        const dy = aimPoint[1] - origin[1]
        const dz = aimPoint[2] - origin[2]
        const length = Math.hypot(dx, dy, dz) || 1
        survivor.pitch = Math.asin(dy / length)
        if (Math.abs(off) > numbers.aimTolerance) {
          if (own.held) survivor.gun.release()
          own.held = false
          survivor.state = 'aim'
          continue
        }
        direction[0] = dx / length
        direction[1] = dy / length
        direction[2] = dz / length
        // the trigger: an automatic weapon held for a burst and let go for a pause, a semi one pulled at its pace
        own.trigger -= dt
        let pulled = false
        if (own.auto) {
          if (own.trigger <= 0) {
            own.held = !own.held
            own.fresh = own.held
            own.trigger = own.held ? numbers.burst : numbers.pause
            if (!own.held) survivor.gun.release()
          }
          pulled = own.held
        } else if (own.trigger <= 0) {
          own.trigger = numbers.pull
          survivor.gun.release()
          pulled = true
        }
        // a pull on its way leaves along where the gun points now
        if (survivor.gun.pulling != null) survivor.gun.followPull?.(origin, direction)
        survivor.state = pulled ? 'fire' : 'aim'
        if (!pulled) continue
        // a burst's first step is a new pull, the rest hold the trigger down
        const result = survivor.gun.trigger(origin, direction, dt, own.auto && !own.fresh)
        own.fresh = false
        for (const shot of result.shots) {
          survivor.fired++
          options.shoot(survivor, shot)
        }
      }
    },
  }
}
