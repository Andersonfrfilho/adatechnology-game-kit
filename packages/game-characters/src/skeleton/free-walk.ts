/**
 * Free walking in the third person (owner, 2026-12-20): with the view behind the body, S walks backwards (the fight's retreat). Running (Shift) with a direction far from the front turns
 * the body to that direction, relative to the view, and runs there (S: facing the camera); the camera comes back behind the body on a key. Pure arithmetic, no drawing: the yaws are the
 * room's view yaw (radians, 0 looks down -z, positive turns to the left), the body drawn at `yaw + pi`.
 *
 * Nothing here is measured: the angle, the guard range and the times are CHOSEN, one exported object (`FREE_WALK`) a game patches.
 */

export type FreeWalkRules = {
  /** The wished direction this far from the view's front (degrees) turns the body: S is 180, S and a side 135, a side alone 90. */
  readonly minAngle: number
  /** Only while running (Shift) does a direction far from the front turn the body; false: walking turns it too. A turn begun goes on, walking, while the keys are held. */
  readonly needsRun: boolean
  /** An opponent nearer than this (metres) keeps the fight's retreat: S steps back, facing it. 0 turns it off. */
  readonly guardRange: number
  /** The body's turn: critical damping time (seconds, the body is within a few degrees in about 2.4 times it) and the fastest it turns (degrees a second). A half turn takes about a third of a second. */
  readonly turnSmooth: number
  readonly turnMaxRate: number
  /** The camera's recentring (`createRecenter`): critical damping time and the fastest it turns (degrees a second); about half a second for a half turn. */
  readonly recenterSmooth: number
  readonly recenterMaxRate: number
  /** The pitch the view comes to when recentred (degrees, positive up): a little above the body, looking slightly down. */
  readonly recenterPitch: number
  /** The view this close to its target (degrees) is there: the recentring ends. */
  readonly settle: number
  /** The view moved by hand (degrees) this far from where the recentring left it ends it. */
  readonly handTolerance: number
}

export const FREE_WALK: FreeWalkRules = {
  minAngle: 100,
  needsRun: true,
  guardRange: 2.5,
  turnSmooth: 0.08,
  turnMaxRate: 720,
  recenterSmooth: 0.1,
  recenterMaxRate: 720,
  recenterPitch: -8,
  settle: 0.6,
  handTolerance: 0.05,
}

/** The longest step the damping takes (seconds): a stalled frame does not leap. */
const MAX_DT = 0.1
const TAU = Math.PI * 2
const DEG = Math.PI / 180

/** `angle` brought into (-pi, pi]: the short way round. */
export const wrapAngle = (angle: number): number => {
  const a = angle - TAU * Math.floor((angle + Math.PI) / TAU)
  return a === -Math.PI ? Math.PI : a
}

/**
 * The angle of the wished direction from the view's front, radians, positive to the left (the yaw turns that way): `forward` is W minus S, `right` D minus A. Null when nothing is wished.
 * S is pi, D is -pi/2.
 */
export const wishAngleOf = (forward: number, right: number): number | null => (Math.abs(forward) < 1e-6 && Math.abs(right) < 1e-6 ? null : Math.atan2(-right, forward))

/** The view's yaw the body faces when it goes the wished way: the view's plus the wish's angle. */
export const headingOf = (viewYaw: number, wishAngle: number): number => viewYaw + wishAngle

/** Whether the wished direction turns the body: far enough from the front, running (if the rules ask for it), and no opponent within the guard range. */
export const turnsBody = (wishAngle: number, running: boolean, nearest: number, rules: FreeWalkRules = FREE_WALK): boolean =>
  Math.abs(wishAngle) >= rules.minAngle * DEG - 1e-9 && (running || !rules.needsRun) && !(nearest < rules.guardRange)

/** The speed state of a critically damped approach: how fast the error changes (radians a second, negative while it closes). */
export type Damp = { velocity: number }

/**
 * One step of a critically damped approach to an error of `error` radians (target minus current, the short way): the move to make this step, same sign as the error, never more than
 * `maxRate` (radians a second) and never past the target. Exact for any `dt`, so a long frame does not overshoot nor jump.
 */
export const dampStep = (state: Damp, error: number, dt: number, smooth: number, maxRate: number): number => {
  if (dt <= 0) return 0
  dt = Math.min(dt, MAX_DT)
  const omega = 2 / smooth
  const decay = Math.exp(-omega * dt)
  const carry = state.velocity + omega * error
  let next = (error + carry * dt) * decay
  let velocity = (state.velocity - omega * carry * dt) * decay
  let move = error - next
  const cap = maxRate * dt
  if (Math.abs(move) > cap) {
    move = Math.sign(move) * cap
    next = error - move
    velocity = -Math.sign(move) * Math.min(Math.abs(velocity), maxRate)
  }
  // never past the target
  if (Math.sign(next) !== Math.sign(error) && next !== 0) {
    move = error
    velocity = 0
  }
  state.velocity = velocity
  return move
}

/** What the free walk is told every frame. */
export type FreeWalkInput = {
  readonly dt: number
  /** The view's yaw now. */
  readonly viewYaw: number
  /** W minus S and D minus A, in the view's frame. */
  readonly forward: number
  readonly right: number
  readonly running: boolean
  /** Metres to the nearest opponent (Infinity when none). */
  readonly nearest: number
  /** The body fights (a blow thrown, the guard up): a body turned away lets go, for the blows aim by the view. */
  readonly fighting?: boolean
  /** Third person with a body, no firearm in hand, not lying: out of it the free walk lets go. */
  readonly active: boolean
  /** The view is being brought behind the body (`createRecenter`): its turn is not a hand's, the body keeps its facing. */
  readonly holding?: boolean
}

export type FreeWalkState = {
  /** The body's yaw in the view's frame (radians), or null when the body simply follows the view. */
  readonly bodyYaw: number | null
  /** The body is turned away from the view's front by the free walk (holding, turning or walking). */
  readonly latched: boolean
  /** The view's yaw the body faces or is turning to: where a camera brought behind the body comes to. */
  readonly facing: number
  /** The body walks the wished way, not the view's: the walk's slower backwards and sideways gaits do not apply. */
  readonly free: boolean
}

export type FreeWalk = {
  step(input: FreeWalkInput): FreeWalkState
  readonly state: FreeWalkState
  /**
   * Something else turned the body (it got up from the floor facing another way) `by` radians from where it faces: it holds that facing as one with the keys let go. A body that followed the view
   * (no turn held, or not stepped yet) faces the view as it is now, not as it was at the last step.
   */
  turned(viewYaw: number, by: number): void
  /** Lets go of the turn (the view was recentred, or reset). */
  release(): void
}

/**
 * The body's turn. Unlatched, the body follows the view. A wish that `turnsBody` latches it: the body turns (critical damping, the short way) to the wished heading and goes on turning to
 * each new wish while the keys are held; with the keys let go it holds its facing, and the view moved by hand (past 20 degrees from where it was when the keys were let go) or brought behind it lets it go: the body
 * eases back to the view's yaw.
 */
export const createFreeWalk = (rules: FreeWalkRules = FREE_WALK): FreeWalk => {
  let latched = false
  let yaw = 0
  let target = 0
  let viewAtWish = 0
  let wished = false
  let known = false
  const damp: Damp = { velocity: 0 }
  let state: FreeWalkState = { bodyYaw: null, latched: false, facing: 0, free: false }
  const FOLLOW = 20 * DEG
  return {
    get state() {
      return state
    },
    turned(viewYaw, by) {
      yaw = wrapAngle((state.bodyYaw === null ? viewYaw : yaw) + by)
      known = true
      target = yaw
      latched = true
      wished = false
      viewAtWish = viewYaw
      damp.velocity = 0
      state = { bodyYaw: yaw, latched, facing: target, free: false }
    },
    release() {
      latched = false
    },
    step(input) {
      if (!input.active) {
        latched = false
        wished = false
        known = false
        damp.velocity = 0
        state = { bodyYaw: null, latched: false, facing: input.viewYaw, free: false }
        return state
      }
      if (!known) {
        yaw = input.viewYaw
        target = input.viewYaw
        known = true
        damp.velocity = 0
      }
      const wish = wishAngleOf(input.forward, input.right)
      // an opponent in the guard range, or a fight begun, lets the turn go: the blows aim by the view
      if (latched && (input.fighting || input.nearest < rules.guardRange)) latched = false
      if (wish !== null) {
        viewAtWish = input.viewYaw
        const asks = turnsBody(wish, input.running, input.nearest, rules)
        // a fresh press (the keys were let go) that does not ask for the turn lets go of the one held: back to the fight's retreat
        if (latched && !wished && !asks) latched = false
        else if (!latched && asks && !input.fighting) latched = true
        target = latched ? headingOf(input.viewYaw, wish) : input.viewYaw
      } else if (latched && Math.abs(wrapAngle(input.viewYaw - target)) < rules.settle * DEG) latched = false
      else if (latched && !input.holding && Math.abs(wrapAngle(input.viewYaw - viewAtWish)) > FOLLOW) latched = false
      wished = wish !== null
      if (!latched) target = input.viewYaw
      yaw += dampStep(damp, wrapAngle(target - yaw), input.dt, rules.turnSmooth, rules.turnMaxRate * DEG)
      const settled = !latched && Math.abs(wrapAngle(input.viewYaw - yaw)) < 0.05 * DEG
      if (settled) {
        yaw = input.viewYaw
        damp.velocity = 0
      }
      state = { bodyYaw: settled ? null : yaw, latched, facing: target, free: latched && wish !== null }
      return state
    },
  }
}

/** The view and where it is asked to come to. */
export type RecenterView = { readonly yaw: number; readonly pitch: number }

export type Recenter = {
  /** Starts the camera coming behind a body facing `bodyYaw`: to its yaw and the rules' pitch. */
  start(view: RecenterView, bodyYaw: number): void
  /** The turn to make this frame (radians, to hand to `Player.turnBy`) given the view as it is, or null when idle. The view not where the last turn left it was moved by hand: it ends. */
  step(view: RecenterView, dt: number): { readonly pitch: number; readonly yaw: number } | null
  readonly active: boolean
  cancel(): void
}

/** The camera's recentring: critical damping on the yaw (the short way, across plus or minus 180) and on the pitch, ended by the hand or by arriving. Never a jump: the move is capped each frame. */
export const createRecenter = (rules: FreeWalkRules = FREE_WALK): Recenter => {
  let goal: { yaw: number; pitch: number } | null = null
  let expected: { yaw: number; pitch: number } | null = null
  const yawDamp: Damp = { velocity: 0 }
  const pitchDamp: Damp = { velocity: 0 }
  const end = (): void => {
    goal = null
    expected = null
  }
  return {
    get active() {
      return goal !== null
    },
    cancel: end,
    start(view, bodyYaw) {
      goal = { yaw: bodyYaw, pitch: rules.recenterPitch * DEG }
      expected = { yaw: view.yaw, pitch: view.pitch }
      yawDamp.velocity = 0
      pitchDamp.velocity = 0
    },
    step(view, dt) {
      if (!goal || !expected) return null
      if (Math.abs(wrapAngle(view.yaw - expected.yaw)) > rules.handTolerance * DEG || Math.abs(view.pitch - expected.pitch) > rules.handTolerance * DEG) {
        end()
        return null
      }
      const errYaw = wrapAngle(goal.yaw - view.yaw)
      const errPitch = goal.pitch - view.pitch
      if (Math.abs(errYaw) < rules.settle * DEG && Math.abs(errPitch) < rules.settle * DEG) {
        const last = { pitch: errPitch, yaw: errYaw }
        end()
        return last
      }
      const turn = { pitch: dampStep(pitchDamp, errPitch, dt, rules.recenterSmooth, rules.recenterMaxRate * DEG), yaw: dampStep(yawDamp, errYaw, dt, rules.recenterSmooth, rules.recenterMaxRate * DEG) }
      expected = { yaw: view.yaw + turn.yaw, pitch: view.pitch + turn.pitch }
      return turn
    },
  }
}
