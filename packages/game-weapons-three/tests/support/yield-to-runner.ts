/**
 * Lets the worker read what the vitest main process answered, within a test that would hold it for more than the 60 s its call waits ("Timeout calling onTaskUpdate"): the yield after each test
 * (`yield-after-test.ts`) comes too late for a case that is that long by itself.
 * Two turns: one `setImmediate` asked for before the loop's check phase runs in the same turn, with no message read in between (measured: two 17 s steps with one between them were one block).
 */
export const yieldToRunner = (): Promise<void> => new Promise((resolve) => setImmediate(() => setImmediate(resolve)))
