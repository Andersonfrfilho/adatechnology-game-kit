import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The player's free walk in the third person (owner, 2026-12-20), the glue between the pure rules (`pure.createFreeWalk`, `pure.createRecenter`) and the room: running (Shift) in a
 * direction far from the view's front turns the body to it, animated, and runs there (S: toward the camera); without Shift, or with an opponent in the guard range, S stays the fight's
 * retreat. The middle button (or Home) brings the camera behind the body, eased, and the mouse cancels it. Knows no room: the view comes in by `ThirdFreeView`, which `TestRoom.viewControl` fits.
 */

/** The keys that bring the camera behind the body: the middle mouse button (button 1) and Home. */
export const RECENTER_KEY = 'Home'
export const RECENTER_BUTTON = 1

/** What the module needs of the room's view and body (`RoomViewControl`). */
export type ThirdFreeView = {
  readonly keys: ReadonlySet<string>
  readonly walkIntent: readonly [number, number]
  readonly yaw: number
  readonly pitch: number
  readonly thirdPerson: boolean
  readonly crouching: boolean
  readonly armed: boolean
  turnBy(pitch: number, yaw: number): void
  /** Moves the player over the floor (world metres), stopped by what is in the way; without it a body getting up keeps its place where it fell. */
  moveBy?(dx: number, dz: number): void
  /** Where `moveBy` would take the player from `from` (x, z), nothing moved; without it only the bodies about are looked at before a way round one of them. */
  wayOf?(from: readonly [number, number], dx: number, dz: number): readonly [number, number]
  setBodyHeading(heading: (() => { readonly yaw: number; readonly free: boolean } | null) | null, only?: () => { readonly yaw: number; readonly free: boolean } | null): void
}

export type ThirdFree = {
  /** Takes the body's heading over and listens for the recentring's button and key; answers the function that gives them back. */
  attach(): () => void
  /**
   * One frame: `nearest` the metres to the nearest opponent; `fighting` a blow thrown or the guard up; `held`, the body is down or stumbling and keeps what it faced; `off`, it lies prone
   * (the crawl follows the view). The room's own moves of the view (a shove, a weapon's recoil) are a hand's to the recentring and end it: accepted.
   */
  step(dt: number, nearest: number, fighting?: boolean, held?: boolean, off?: boolean): void
  /** Brings the camera behind the body. False outside the third person. */
  recenter(): boolean
  /** The body got up from the floor turned `heading` radians from where it faced: it faces there until the view or a key takes it. False outside the third person (the body follows the view). */
  turned(heading: number): boolean
  readonly state: pure.FreeWalkState
  readonly recentering: boolean
}

export const createThirdFree = (options: { readonly view: () => ThirdFreeView | null; readonly rules?: pure.FreeWalkRules }): ThirdFree => {
  const rules = options.rules ?? pure.FREE_WALK
  const heading = (): { readonly yaw: number; readonly free: boolean } | null => (walk.state.bodyYaw === null ? null : { yaw: walk.state.bodyYaw, free: walk.state.free })
  const walk = pure.createFreeWalk(rules)
  const recentre = pure.createRecenter(rules)
  const recenter = (): boolean => {
    const view = options.view()
    if (!view?.thirdPerson) return false
    recentre.start({ yaw: view.yaw, pitch: view.pitch }, walk.state.latched ? walk.state.facing : view.yaw)
    return true
  }
  const typing = (event: Event): boolean => {
    const target = event.target as { tagName?: string; isContentEditable?: boolean } | null
    return Boolean(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? '')))
  }
  const keyOf = (event: KeyboardEvent): void => {
    if (event.code !== RECENTER_KEY || event.repeat || typing(event)) return
    if (recenter()) event.preventDefault()
  }
  const buttonOf = (event: MouseEvent): void => {
    if (event.button !== RECENTER_BUTTON || typing(event)) return
    // the middle button also scrolls the page by hand: it is the camera's here
    event.preventDefault()
    recenter()
  }
  return {
    get state() {
      return walk.state
    },
    get recentering() {
      return recentre.active
    },
    recenter,
    turned(by) {
      const view = options.view()
      if (view?.thirdPerson !== true || view.armed) return false
      walk.turned(view.yaw, by)
      return true
    },
    attach() {
      const view = options.view()
      view?.setBodyHeading(heading)
      const keyTarget = globalThis as { addEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void; removeEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void }
      const mouseTarget = globalThis as { addEventListener?: (type: string, listener: (event: MouseEvent) => void, capture: boolean) => void; removeEventListener?: (type: string, listener: (event: MouseEvent) => void, capture: boolean) => void }
      keyTarget.addEventListener?.('keydown', keyOf, true)
      mouseTarget.addEventListener?.('mousedown', buttonOf, true)
      return () => {
        keyTarget.removeEventListener?.('keydown', keyOf, true)
        mouseTarget.removeEventListener?.('mousedown', buttonOf, true)
        recentre.cancel()
        walk.release()
        options.view()?.setBodyHeading(null, heading)
      }
    },
    step(dt, nearest, fighting = false, held = false, off = false) {
      const view = options.view()
      if (!view) return
      const active = view.thirdPerson && !view.armed && !off
      if (!view.thirdPerson) recentre.cancel()
      if (recentre.active) {
        const turn = recentre.step({ yaw: view.yaw, pitch: view.pitch }, dt)
        if (turn) view.turnBy(turn.pitch, turn.yaw)
      }
      if (held && active) return
      // the keys in the view's frame: the view looks down -z at yaw 0, its front is (-sin, -cos) and its right (cos, -sin)
      const [x, z] = view.walkIntent
      const sin = Math.sin(view.yaw)
      const cos = Math.cos(view.yaw)
      walk.step({
        dt,
        viewYaw: view.yaw,
        forward: -x * sin - z * cos,
        right: x * cos - z * sin,
        running: !view.crouching && (view.keys.has('ShiftLeft') || view.keys.has('ShiftRight')),
        nearest,
        fighting,
        active,
        holding: recentre.active,
      })
    },
  }
}
