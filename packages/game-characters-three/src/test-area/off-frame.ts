import type { TaskKind, WorkerCoordinator } from '@adatechnology/game-contracts'

/** The heavy solves of an area off the frame (CLAUDE.md §14): in the page's worker coordinator, or here one job per macrotask without one. */
export type OffFrame = {
  /**
   * Solves one job: in the coordinator `workersOf()` gives (its kind's lane), or without one (or when its worker fails it) here, one job per macrotask, by `here`: the same
   * solve on the caller's own data (the same bytes as the kernel's). A job no longer `wanted` when its turn comes here is skipped. `apply` gets the answer (not for a skipped
   * job), `settled` runs after it whatever the outcome, and `ready()` resolves only after both.
   */
  solve<In, Out>(kind: TaskKind<In, Out>, input: In, here: () => Out, wanted: () => boolean, apply: (out: Out) => void, settled: () => void): void
  /** Resolves when no job is left. */
  ready(): Promise<void>
}

export function createOffFrame(workersOf: () => WorkerCoordinator | undefined, label: string): OffFrame {
  let outstanding = 0
  let waiting: (() => void)[] = []
  /** Jobs with no worker to take them: run here one per macrotask, in order (the page draws between them). */
  const mainQueue: { readonly run: () => void; readonly skip: () => void; readonly wanted: () => boolean }[] = []
  let mainTimer = false
  const drainMain = (): void => {
    const job = mainQueue.shift()
    if (job) {
      if (job.wanted()) job.run()
      else job.skip()
    }
    mainTimer = mainQueue.length > 0
    if (mainTimer) setTimeout(drainMain, 0)
  }
  const onMain = <Out>(run: () => Out, wanted: () => boolean): Promise<Out | null> =>
    new Promise((resolve, reject) => {
      mainQueue.push({
        wanted,
        run: () => {
          try {
            resolve(run())
          } catch (error) {
            reject(error)
          }
        },
        skip: () => resolve(null),
      })
      if (!mainTimer) {
        mainTimer = true
        setTimeout(drainMain, 0)
      }
    })
  return {
    solve(kind, input, here, wanted, apply, settled) {
      outstanding++
      const workers = workersOf()
      const solving = workers ? workers.run(kind, input).catch(() => onMain(here, wanted)) : onMain(here, wanted)
      void solving
        .then((out) => {
          if (out !== null) apply(out)
        })
        .catch((error: unknown) => console.warn(`${label}: ${kind.id} failed`, error))
        .finally(() => {
          settled()
          outstanding--
          if (outstanding > 0) return
          const done = waiting
          waiting = []
          for (const resolve of done) resolve()
        })
    },
    ready: () => (outstanding === 0 ? Promise.resolve() : new Promise<void>((resolve) => waiting.push(resolve))),
  }
}
