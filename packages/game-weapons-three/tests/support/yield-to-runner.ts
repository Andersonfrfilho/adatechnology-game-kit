/**
 * Lets the worker read what the vitest main process answered, within a test that would hold it for more than the 60 s its call waits ("Timeout calling onTaskUpdate"): the yield after each test
 * (`yield-after-test.ts`) comes too late for a case that is that long by itself.
 */
export const yieldToRunner = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
