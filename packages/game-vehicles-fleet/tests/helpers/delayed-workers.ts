import type { TaskHandle, TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'

/** What a delayed worker did: jobs it was given, answers the car took, and what the main thread had to make itself. */
export type DelayedStats = { submits: number; taken: number; late: number; mainRuns: number; cancels: number }
export type DelayedWorkers = WorkerCoordinator & { readonly delayed: DelayedStats }

/**
 * A coordinator of the `sim` lane whose worker answers `delay` frames after the job was submitted (Infinity: never), by the frame `now` gives: the kernel runs on a copy of the
 * input as a worker's would, and a job the car asks for before that is made by this thread (`runHere`, or `collect`) and counted late once. Unlike an instant fake, it shows what a
 * kernel slower than the fixed frame does.
 */
export function delayedWorkers(delay: number, now: () => number): DelayedWorkers {
  const delayed: DelayedStats = { submits: 0, taken: 0, late: 0, mainRuns: 0, cancels: 0 }
  const self = {
    delayed,
    submit<I, O>(kind: TaskKind<I, O>, input: I, at?: { frame?: number; latencyFrames?: number }): TaskHandle<O> {
      delayed.submits++
      const submitted = at?.frame ?? now()
      const copy = Number.isFinite(delay) ? structuredClone(input) : null
      let cancelled = false
      let abandoned = false
      let value: O | undefined
      const isReady = (): boolean => !cancelled && !abandoned && copy !== null && now() >= submitted + delay
      const lateOnce = (): void => {
        if (!abandoned) delayed.late++
        abandoned = true
      }
      return {
        dueFrame: submitted + (at?.latencyFrames ?? 1),
        get ready() {
          return isReady()
        },
        collect(): O {
          if (isReady()) {
            value ??= kind.run(copy as I)
            delayed.taken++
            return value
          }
          lateOnce()
          delayed.mainRuns++
          return kind.run(input)
        },
        runHere<T>(run: () => T): T {
          lateOnce()
          delayed.mainRuns++
          return run()
        },
        promise: new Promise<O>(() => undefined),
        source: null,
        cancel: () => {
          if (!cancelled) delayed.cancels++
          cancelled = true
        },
      } as unknown as TaskHandle<O>
    },
    run: () => new Promise<never>(() => undefined),
    stats: () => ({ workers: 1, kinds: [] }),
  }
  return self as unknown as DelayedWorkers
}
