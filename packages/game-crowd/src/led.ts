import type { CrowdStore } from './store'
import { BALANCE, STATE } from './types'

/** A point of a way, in the world, on the floor it is on; `over`: it gets there on its hands and feet over something (a sill), whose height is no floor. */
export type LedPoint = { readonly x: number; readonly y: number; readonly z: number; readonly over?: boolean }

/**
 * Agents off the crowd's own ground: what it knows is one floor, and these are on another (the rooms of a storey). The host gives each its way, point by point, and it goes along it on the floor of
 * the way: no walls, no flow, no weight of its own until something takes it off (it is shot, falls, or the host lets it go), and then it falls to that floor and no lower.
 */
export type Led = {
  /** How high the floor of agent `i` is (m); 0: the ground. */
  readonly floor: Float32Array
  /** 1: agent `i` is on its hands and feet over something. */
  readonly over: Uint8Array
  /** Agent `i` goes along `way` at `speed` (m/s) from where it is; `onEnd` once it is there, where it stays until it is given another. */
  lead(i: number, way: readonly LedPoint[], speed: number, onEnd?: (i: number) => void): void
  /** Whether agent `i` is led. */
  has(i: number): boolean
  /** Agent `i` goes by itself again, from where it is. */
  free(i: number): void
  /** One step of agent `i`; false: it is not led, or what it is now (shot, down) keeps it from going on. */
  step(i: number, dt: number): boolean
  /** Puts agent `i` back where its way has it, whoever pushed it; one that is down, no lower than its floor. */
  hold(i: number): void
  forget(i: number): void
  move(from: number, to: number): void
}

type Way = { readonly points: readonly LedPoint[]; next: number; readonly speed: number; readonly onEnd: ((i: number) => void) | undefined }
/** How readily it gets to its pace and turns to where it goes (1/s). */
const [PICKS_UP, TURNS] = [6, 9]
const GRAVITY = 9.8

export const createLed = (store: CrowdStore, hasBalance: boolean): Led => {
  const floor = new Float32Array(store.capacity)
  const ways: (Way | null)[] = Array.from({ length: store.capacity }, () => null)
  const over = new Uint8Array(store.capacity)
  const pace = new Float32Array(store.capacity)
  const at = new Float64Array(store.capacity * 3)
  // whatever it has in mind: one that lost who it was after half way over a sill would be left standing in the air
  const isAble = (i: number): boolean => store.state[i] !== STATE.GRAB && (!hasBalance || store.balance[i] === BALANCE.STANDING)
  /** How fast one knocked off its way outside goes down, m/s. */
  const falls = new Float32Array(store.capacity)
  const clear = (i: number): void => {
    ways[i] = null
    floor[i] = pace[i] = over[i] = falls[i] = 0
  }
  return {
    floor, over,
    lead(i, points, speed, onEnd) {
      ways[i] = { points, next: 0, speed, onEnd }
      floor[i] = points.find((point) => !point.over)?.y ?? store.y[i]!
      pace[i] = store.renderSpeed[i]!
      at.set([store.x[i]!, store.y[i]!, store.z[i]!], i * 3)
    },
    has: (i) => ways[i] !== null,
    free: clear,
    step(i, dt) {
      const way = ways[i]
      if (!way) return false
      if (!isAble(i)) {
        // not yet at the first point, which is up in the air: nothing holds it there, and down there it is the crowd's again
        if (way.next === 0 && way.points[0]?.over && hasBalance && store.balance[i] !== BALANCE.STANDING) {
          falls[i]! += GRAVITY * dt
          floor[i] = Math.max(0, at[i * 3 + 1]! - falls[i]! * dt)
          at[i * 3 + 1] = store.y[i] = floor[i]!
          if (floor[i] === 0) clear(i)
        }
        pace[i] = over[i] = 0
        return false
      }
      const to = way.points[way.next]
      pace[i]! += ((to ? way.speed : 0) - pace[i]!) * Math.min(1, PICKS_UP * dt)
      let left = pace[i]! * dt
      const [x, y, z] = [store.x[i]!, store.y[i]!, store.z[i]!]
      over[i] = to?.over ? 1 : 0
      for (let goal = to; goal && left > 0; goal = way.points[way.next]) {
        const [dx, dy, dz] = [goal.x - store.x[i]!, goal.y - store.y[i]!, goal.z - store.z[i]!]
        const far = Math.hypot(dx, dy, dz)
        const share = far <= left ? 1 : left / far
        store.x[i]! += dx * share
        store.y[i]! += dy * share
        store.z[i]! += dz * share
        if (!goal.over) floor[i] = goal.y
        left -= far
        if (share < 1) break
        way.next++
      }
      const [vx, vy, vz] = [(store.x[i]! - x) / dt, (store.y[i]! - y) / dt, (store.z[i]! - z) / dt]
      store.vx[i] = vx
      store.vz[i] = vz
      store.vy[i] = store.pushX[i] = store.pushZ[i] = store.stuck[i] = 0
      store.renderSpeed[i] = Math.hypot(vx, vy, vz)
      if (Math.hypot(vx, vz) > 0.1) {
        const goes = Math.atan2(vx, vz)
        const turned = Math.atan2(Math.sin(goes - store.yaw[i]!), Math.cos(goes - store.yaw[i]!))
        store.yaw[i]! += turned * Math.min(1, TURNS * dt)
        store.renderYaw[i] = store.yaw[i]!
      }
      at.set([store.x[i]!, store.y[i]!, store.z[i]!], i * 3)
      if (to && way.next >= way.points.length) way.onEnd?.(i)
      return true
    },
    hold(i) {
      if (!ways[i]) return
      if (!isAble(i)) {
        // down, it lies on its floor: the crowd knows only the ground
        store.y[i] = Math.max(store.y[i]!, floor[i]!)
        return
      }
      store.x[i] = at[i * 3]!
      store.y[i] = at[i * 3 + 1]!
      store.z[i] = at[i * 3 + 2]!
    },
    forget: clear,
    move(from, to) {
      if (from === to) return
      ways[to] = ways[from]!
      floor[to] = floor[from]!
      pace[to] = pace[from]!
      over[to] = over[from]!
      at.copyWithin(to * 3, from * 3, from * 3 + 3)
      clear(from)
    },
  }
}
