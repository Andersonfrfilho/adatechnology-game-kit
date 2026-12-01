/**
 * Getting into a vehicle and out of it, as a body does it: the hand goes to the door's handle, the door opens, the body sits, the hand on the door's side
 * pulls the door shut; out, the same backwards (the door opened from inside, the body up at the sill, the door pushed shut). A locked door is only shaken.
 * A vehicle without a door (a motorcycle, an open tractor) is sat on and got off. Engine-agnostic: the host owns the door, the seat and the hand
 * (`VehicleBoardingPorts`); this says what happens next and when the driver is in.
 */

/**
 * `out` on its feet; `reach` the hand going to the handle; `refused` shaking a locked door; `open` the door swinging open; `sit` the body going to the seat;
 * `shut` seated, pulling the door shut; `in` seated with the door shut (the driver drives); `unlatch` seated, pushing the door open; `stand` getting up at the
 * sill; `close` on its feet, the hand shutting the door.
 */
export type VehicleBoardingPhase = 'out' | 'reach' | 'refused' | 'open' | 'sit' | 'shut' | 'in' | 'unlatch' | 'stand' | 'close'

export type VehicleBoardingEvent = { readonly type: 'in' } | { readonly type: 'out' } | { readonly type: 'refused'; readonly reason: 'locked' | 'no_seat' | 'blocked' }

/** What the hand asks of the host at a door's outer handle: `pull` the door comes to the body (opening) or goes away (shutting); `onGrip` once the hand is on it. */
export interface VehicleHandleReach {
  readonly pull: boolean
  readonly locked: boolean
  onGrip(): void
  /** The body could not get to the handle: nothing was gripped. */
  onMiss(): void
}

export interface VehicleBoardingPorts {
  /** The seat is entered by a door (false: sat on from outside, as a motorcycle). */
  readonly hasDoor: boolean
  doorLocked(): boolean
  /** 0 shut to 1 open. */
  doorOpenness(): number
  /** Starts the door swinging to open (true) or shut (false). */
  swingDoor(open: boolean): void
  /** Sends the hand to the outer handle; a host without a hand calls `onGrip` at once. */
  reachHandle(reach: VehicleHandleReach): void
  /** Starts the body sitting down on the seat; false when it cannot. */
  sit(): boolean
  /** Starts the body getting up at the seat's exit; false when the exit is blocked. */
  stand(): boolean
  /** How far into the seat the body is: 0 on its feet, 1 seated. */
  seated(): number
}

export interface VehicleBoardingRules {
  /** How long a locked door is shaken before the hand gives up, seconds. */
  readonly rattleSeconds: number
  /** Within this of shut or open the door counts as there. */
  readonly endTolerance: number
}

export const VEHICLE_BOARDING_DEFAULTS: VehicleBoardingRules = { rattleSeconds: 0.75, endTolerance: 0.02 }

export interface VehicleBoarding {
  readonly phase: VehicleBoardingPhase
  /** The driver is seated with the door shut: the controls are the driver's. */
  readonly driving: boolean
  /** The hand on the door's side is on the door's inner pull (shutting it from the seat, or opening it to get out). */
  readonly handOnDoor: boolean
  /** Starts getting in; false when not on its feet outside. */
  enter(): boolean
  /**
   * Sits without going to the door: the body is put at the seat (a bench's shortcut, a driver who starts inside, a door the body has no clear way to).
   * False when not on its feet outside or the seat refuses.
   */
  takeSeat(): boolean
  /** Starts getting out; false when not driving. */
  leave(): boolean
  /** The body left the seat by another way (the host got it up, the seat is gone): on its feet, the door as it is. */
  dropped(): void
  update(dt: number): VehicleBoardingEvent[]
}

export function createVehicleBoarding(ports: VehicleBoardingPorts, rules: Partial<VehicleBoardingRules> = {}): VehicleBoarding {
  const r = { ...VEHICLE_BOARDING_DEFAULTS, ...rules }
  let phase: VehicleBoardingPhase = 'out'
  let clock = 0
  const isOpen = (): boolean => ports.doorOpenness() >= 1 - r.endTolerance
  const isShut = (): boolean => ports.doorOpenness() <= r.endTolerance
  const sitDown = (events: VehicleBoardingEvent[]): void => {
    if (ports.sit()) phase = 'sit'
    else {
      phase = 'out'
      events.push({ type: 'refused', reason: 'no_seat' })
    }
  }
  const pending: VehicleBoardingEvent[] = []
  return {
    get phase() {
      return phase
    },
    get driving() {
      return phase === 'in'
    },
    get handOnDoor() {
      return phase === 'shut' || phase === 'unlatch'
    },
    enter() {
      if (phase !== 'out') return false
      if (!ports.hasDoor) {
        if (!ports.sit()) return false
        phase = 'sit'
        return true
      }
      if (isOpen()) {
        phase = 'open'
        return true
      }
      phase = 'reach'
      const locked = ports.doorLocked()
      ports.reachHandle({
        pull: true,
        locked,
        onGrip: () => {
          if (phase !== 'reach') return
          if (locked) {
            phase = 'refused'
            clock = 0
            return
          }
          ports.swingDoor(true)
          phase = 'open'
        },
        onMiss: () => {
          if (phase !== 'reach') return
          phase = 'out'
          pending.push({ type: 'refused', reason: 'blocked' })
        },
      })
      return true
    },
    takeSeat() {
      if (phase !== 'out' || !ports.sit()) return false
      phase = 'sit'
      return true
    },
    leave() {
      if (phase !== 'in') return false
      if (!ports.hasDoor) {
        if (!ports.stand()) {
          pending.push({ type: 'refused', reason: 'blocked' })
          return false
        }
        phase = 'stand'
        return true
      }
      ports.swingDoor(true)
      phase = 'unlatch'
      return true
    },
    dropped() {
      if (phase === 'out') return
      phase = 'out'
      pending.push({ type: 'out' })
    },
    update(dt) {
      const events = pending.splice(0)
      switch (phase) {
        case 'refused':
          clock += dt
          if (clock >= r.rattleSeconds) {
            phase = 'out'
            events.push({ type: 'refused', reason: 'locked' })
          }
          break
        case 'open':
          if (isOpen()) sitDown(events)
          break
        case 'sit':
          if (ports.seated() >= 1) {
            if (ports.hasDoor && !isShut()) {
              ports.swingDoor(false)
              phase = 'shut'
            } else {
              phase = 'in'
              events.push({ type: 'in' })
            }
          }
          break
        case 'shut':
          if (isShut()) {
            phase = 'in'
            events.push({ type: 'in' })
          }
          break
        case 'unlatch':
          if (!isOpen()) break
          if (ports.stand()) phase = 'stand'
          else {
            // nowhere to stand at the sill: the door comes back shut and the driver stays
            ports.swingDoor(false)
            phase = 'shut'
            events.push({ type: 'refused', reason: 'blocked' })
          }
          break
        case 'stand':
          if (ports.seated() > 0) break
          if (!ports.hasDoor) {
            phase = 'out'
            events.push({ type: 'out' })
            break
          }
          phase = 'close'
          ports.reachHandle({
            pull: false,
            locked: false,
            onGrip: () => {
              if (phase === 'close') ports.swingDoor(false)
            },
            // the door out of reach stays open: the driver is out all the same
            onMiss: () => {
              if (phase !== 'close') return
              phase = 'out'
              pending.push({ type: 'out' })
            },
          })
          break
        case 'close':
          if (isShut()) {
            phase = 'out'
            events.push({ type: 'out' })
          }
          break
        default:
          break
      }
      return events
    },
  }
}
