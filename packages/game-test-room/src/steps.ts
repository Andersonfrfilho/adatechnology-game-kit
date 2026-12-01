/** Runs a generator of steps to its end at once and returns what it returns (the synchronous way of a job written a step at a time). */
export function runSteps<TStep, TResult>(steps: Generator<TStep, TResult>): TResult {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** Runs a generator of steps to its end, awaiting `between(step)` after each step it yields: a page paints, a bar moves, between the steps of a heavy job. */
export async function runStepsAsync<TStep, TResult>(steps: Generator<TStep, TResult>, between: (step: TStep) => Promise<void>): Promise<TResult> {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
    await between(step.value)
  }
}

/** One turn of the event loop (a macrotask): what `openAreaAsync` waits between two items by default, so the page paints and timers and messages are read. */
export const nextTurn = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0))
