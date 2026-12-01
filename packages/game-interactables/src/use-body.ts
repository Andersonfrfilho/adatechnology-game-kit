/**
 * What the body does while an object's use runs (`ControlBodyAction`, CLAUDE.md §18), timed here so every host runs it the same: the body lent by the host
 * (`ItemControlsHost.body`) is asked whether it can take the pose before the use is offered, takes it when the use runs, is told the time once a step, and is let go
 * when the seconds are over or the object leaves the world. A host without a body refuses the use; it never answers it as done.
 */
import type { ControlBodyAction, ControlledBody, ItemControlsHost } from '@adatechnology/game-contracts'

/** The pose running now, as the object's state shows it. */
export interface UseBodyPose {
  readonly pose: ControlBodyAction['pose']
  readonly time: number
  readonly progress: number
}

export interface UseBody {
  /** Why the host's body cannot take `action` now (a reason key of the strings: `needs_body`, `body_no_seat`...), or null when it can. */
  blocked(action: ControlBodyAction, host: ItemControlsHost): string | null
  /** The body takes `action`; false when it could not (nothing else of the use should happen then). */
  begin(action: ControlBodyAction, host: ItemControlsHost): boolean
  update(dt: number): void
  /** Lets the body go at once (the object left the world). */
  end(): void
  readonly pose: UseBodyPose | null
}

interface Running {
  readonly action: ControlBodyAction
  readonly body: ControlledBody
  time: number
}

export function createUseBody(): UseBody {
  let running: Running | null = null

  const end = (): void => {
    const was = running
    running = null
    was?.body.end()
  }

  return {
    blocked(action, host) {
      const body = host.body?.()
      if (!body) return 'needs_body'
      const why = body.blocked(action)
      return why ? `body_${why}` : null
    },
    begin(action, host) {
      const body = host.body?.()
      if (!body) return false
      end()
      if (!body.begin(action)) return false
      running = { action, body, time: 0 }
      return true
    },
    update(dt) {
      if (!running) return
      running.time += dt
      const { action, body, time } = running
      // the body left the pose on its own (got up, walked off): nothing to let go
      if (!body.step(time, Math.min(1, time / action.seconds))) running = null
      else if (time >= action.seconds) end()
    },
    end,
    get pose() {
      return running ? { pose: running.action.pose, time: running.time, progress: Math.min(1, running.time / running.action.seconds) } : null
    },
  }
}
