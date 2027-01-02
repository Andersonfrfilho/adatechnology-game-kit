import { unit } from './identity'
import type { CrowdStore } from './store'
import { SWARM_PHASE, createSwarmTower } from './swarm-tower'
import type { SwarmAnchor, SwarmLeave, SwarmPlace, SwarmTower, SwarmTowerNumbers, SwarmTowerOptions } from './swarm-tower'
import { BALANCE, STATE } from './types'
import type { CrowdTraits } from './types'

export type SwarmHost = {
  readonly store: CrowdStore
  readonly hasBalance: boolean
  traits(i: number): CrowdTraits
  /** Agent `i` fell off from where the store has it. */
  falls(i: number): void
  left(i: number, why: SwarmLeave): void
}
/** The towers of a crowd: who of it is on which, kept in step with its store. */
export type Swarms = {
  /** What agent `i` does on one (`SWARM_PHASE`), and how many bodies it carries. */
  readonly phase: Uint8Array
  readonly carries: Float32Array
  readonly list: readonly SwarmTower[]
  open(anchor: SwarmAnchor, options?: { readonly bodies?: number; readonly numbers?: Partial<SwarmTowerNumbers>; readonly wayIn?: (i: number) => boolean; readonly holes?: SwarmTowerOptions['holes']; readonly through?: SwarmTowerOptions['through'] }): SwarmTower
  /** Takes it away: whoever is on it falls. */
  close(tower: SwarmTower): void
  /** One step of all of them. */
  step(dt: number): void
  /** Puts agent `i` where its tower has it; false: it is on none, or what it is now took it off. */
  hold(i: number): boolean
  /** Agent `i`, free and at the foot of one, gets on it. */
  join(i: number): boolean
  /** Whether (x, z) is before the foot of one, within `reach` metres: its wall is something to go up, not to run into. */
  isFoot(x: number, z: number, reach: number): boolean
  /** The way from agent `i` to the foot of the tower it makes for, into `out` (x, z, metres of it); false: there is none it makes for. */
  wayTo(i: number, out: Float64Array): boolean
  /** Agent `i` goes out of the store. */
  forget(i: number): void
  move(from: number, to: number): void
}

/** Metres to each side of a tower, beyond it, from which one still gets on. */
const BESIDE = 0.8
/** The hardest the fall of one throws it out (m/s). */
const THROWN_OUT = 1.6

/** How high one may stand (m), on those that lie there, to be at the foot of one. */
const FLOOR = 0.5
const SALT_ASIDE = 711
/** Metres from which they make for the foot of one. */
const DRAWS = 18

export const createSwarms = ({ store, hasBalance, traits, falls, left }: SwarmHost): Swarms => {
  const phase = new Uint8Array(store.capacity)
  const carries = new Float32Array(store.capacity)
  const on: (SwarmTower | null)[] = Array.from({ length: store.capacity }, () => null)
  const list: SwarmTower[] = []
  const at: SwarmPlace = { turn: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carries: 0 }
  let isForgetting = false
  const isFree = (i: number): boolean => store.state[i] === STATE.CHASE && !store.crawl[i] && !store.limp[i] && (!hasBalance || store.balance[i] === BALANCE.STANDING)
  const offOf = ({ anchor }: SwarmTower, x: number, z: number): number => (x - anchor.x) * anchor.nx + (z - anchor.z) * anchor.nz
  const alongOf = ({ anchor }: SwarmTower, x: number, z: number): number => Math.abs((x - anchor.x) * anchor.nz - (z - anchor.z) * anchor.nx)
  /** The towers in the order agent `i` makes for them: its own first, each the own of as many as it is made of. */
  const ownOf = (i: number, k: number): SwarmTower => {
    let left = unit(store.identity[i]!, 1, SALT_ASIDE) * list.reduce((sum, tower) => sum + tower.places, 0)
    let own = 0
    while (own < list.length - 1 && (left -= list[own]!.places) >= 0) own++
    return list[(own + k) % list.length]!
  }
  const settle = (i: number, place: SwarmPlace): void => {
    store.x[i] = place.x
    store.y[i] = place.y
    store.z[i] = place.z
  }

  return {
    phase, carries, list,
    open(anchor, options = {}) {
      const tower = createSwarmTower({
        ...options, capacity: store.capacity, anchor,
        onLeave(i, why, place) {
          on[i] = null
          phase[i] = SWARM_PHASE.NONE
          carries[i] = 0
          if (isForgetting) return
          settle(i, place)
          const isIn = why === 'top' || why === 'window'
          const out = isIn ? 0 : Math.min(THROWN_OUT, 0.5 + place.y * 0.25)
          store.vx[i] = anchor.nx * out + place.vx * 0.5
          store.vz[i] = anchor.nz * out + place.vz * 0.5
          store.vy[i] = Math.min(0, place.vy)
          if (!isIn) falls(i)
          left(i, why)
        },
      })
      list.push(tower)
      return tower
    },
    close(tower) {
      for (let i = 0; i < store.n; i++) if (on[i] === tower) tower.take(i)
      tower.clear()
      const k = list.indexOf(tower)
      if (k >= 0) list.splice(k, 1)
    },
    step(dt) {
      for (const tower of list) tower.step(dt)
    },
    hold(i) {
      const tower = on[i]
      if (!tower) return false
      if (!isFree(i)) {
        // shot down, thrown or taken: what it is now has it
        const [vx, vz] = [store.vx[i]!, store.vz[i]!]
        tower.take(i)
        if (store.balance[i] === BALANCE.THROWN) [store.vx[i], store.vz[i]] = [vx, vz]
        return false
      }
      settle(i, tower.placeOf(i, at))
      phase[i] = tower.phaseOf(i)
      carries[i] = at.carries
      store.vx[i] = store.vz[i] = store.vy[i] = store.pushX[i] = store.pushZ[i] = store.stuck[i] = 0
      store.renderSpeed[i] = Math.hypot(at.vx, at.vy, at.vz)
      store.dvx[i] = -tower.anchor.nx
      store.dvz[i] = -tower.anchor.nz
      store.yaw[i] = Math.atan2(-tower.anchor.nx, -tower.anchor.nz) + at.turn
      return true
    },
    join(i) {
      if (list.length === 0 || !traits(i).swarms || !isFree(i) || store.y[i]! > FLOOR) return false
      for (let k = 0; k < list.length; k++) {
        const tower = ownOf(i, k)
        if (!tower.join(i, store.identity[i]!, store.x[i]!, store.y[i]!, store.z[i]!)) continue
        on[i] = tower
        phase[i] = SWARM_PHASE.CLIMBS
        return true
      }
      return false
    },
    isFoot: (x, z, reach) => list.some((tower) => {
      const off = offOf(tower, x, z)
      return off > 0 && off < reach && alongOf(tower, x, z) < tower.half + BESIDE
    }),
    wayTo(i, out) {
      if (!traits(i).swarms || !isFree(i) || store.y[i]! > FLOOR) return false
      for (let k = 0; k < list.length; k++) {
        const tower = ownOf(i, k)
        const { anchor, half } = tower
        const off = offOf(tower, store.x[i]!, store.z[i]!)
        if (off < 0 || off > DRAWS) continue
        // each to its own part of it, one behind the other
        const aside = (unit(store.identity[i]!, 0, SALT_ASIDE) * 2 - 1) * (half + 0.3)
        const [x, z] = [anchor.x + anchor.nz * aside + anchor.nx * 0.5 - store.x[i]!, anchor.z - anchor.nx * aside + anchor.nz * 0.5 - store.z[i]!]
        const far = Math.hypot(x, z)
        if (far > DRAWS) continue
        out[0] = x / (far || 1)
        out[1] = z / (far || 1)
        out[2] = far
        return true
      }
      return false
    },
    forget(i) {
      if (!on[i]) return
      isForgetting = true
      on[i]!.take(i)
      isForgetting = false
    },
    move(from, to) {
      if (from === to) return
      on[to] = on[from]!
      on[from] = null
      phase[to] = phase[from]!
      carries[to] = carries[from]!
      phase[from] = carries[from] = 0
      on[to]?.move(from, to)
    },
  }
}
