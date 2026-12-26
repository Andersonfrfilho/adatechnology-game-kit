import { expect, it, vi } from 'vitest'

const solved = vi.hoisted(() => ({ postures: 0 }))
vi.mock('../src/skeleton/ground/solve', async (original) => {
  const solve = await original<typeof import('../src/skeleton/ground/solve')>()
  const solveGroundPosture: typeof solve.solveGroundPosture = (...args) => {
    solved.postures++
    return solve.solveGroundPosture(...args)
  }
  return { ...solve, solveGroundPosture }
})

const { skeleton: pure } = await import('../src/index')

/**
 * The first rise of a body froze the page for 2.5 s in one frame: its clip was there (the keys come from a worker or a cache), and `createRiseMotion` solved every posture of it again to know what is on the floor.
 * Set up on a body handed the keys it solves nothing, and moves as the body that solved them does.
 */
it('sets up a rise from the keys it is handed, with no posture solved, and the same rise', () => {
  const measures = pure.bodyMeasuresOf({ stature: 1.66, sex: 'female', age: 35, build: 1, muscularity: 'medium' })
  const solver = pure.buildSkeleton(measures)
  const handed = pure.buildSkeleton(measures)
  for (const id of ['get_up', 'shove_get_up_back', 'shove_get_up_forward', 'knockout_get_up_left']) {
    const animation = pure.ground.groundAnimationsOf(solver).find((clip) => clip.id === id)!
    const compiled = pure.compileSequence(solver, animation)
    const before = solved.postures
    expect(before).toBeGreaterThan(0)
    const rise = pure.createRiseMotion(handed, compiled, animation)
    expect(solved.postures - before, id).toBe(0)
    const own = pure.createRiseMotion(solver, compiled, animation)
    const a = pure.createPose(handed)
    const b = pure.createPose(solver)
    for (let t = 0; t < rise.duration; t += 0.05) {
      rise.sample(t, a)
      own.sample(t, b)
      expect(a).toEqual(b)
    }
  }
}, 120000)
