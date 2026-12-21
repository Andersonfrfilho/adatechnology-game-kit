import { it } from 'vitest'
import { createActiveFall, getUpStartsOf, skeleton as pure } from '@adatechnology/game-characters'
import { KIT_WORLD } from '@adatechnology/game-physics'
import { createJoltEngine } from '../../packages/game-physics-jolt/src/index'
import { ground } from '../../packages/game-physics-jolt/tests/scenes'
const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const starts = getUpStartsOf(adult)
const ix = (n: string): number => adult.index.get(n)!
const r2 = (v: number): number => Math.round(v * 100) / 100
it('trace', async () => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  ground(world)
  const fall = createActiveFall({ world, skeleton: adult, at: [0, 0], starts, seed: 7, tuning: process.env.QF_FS ? { fallingSlack: Number(process.env.QF_FS) } : {} })
  const what = process.env.QF_WHAT ?? 'faint'
  if (what === 'faint') fall.faint((process.env.QF_WAY ?? 'front-L') as never)
  else if (what === 'limpL') fall.push([160, 0, 0], false)
  else if (what === 'limpB') fall.push([0, 0, -160], false)
  else fall.riseAndDie()
  const posed = pure.createPosedSkeleton(adult)
  const out: string[] = []
  const secs = Number(process.env.QF_SECS ?? 3)
  for (let f = 0; f < 60 * secs; f++) {
    for (let s = 0; s < 2; s++) { fall.beforeStep(1 / 120); world.step(1 / 120) }
    fall.pose(posed)
    const p = (n: string, k: number): number => posed.position[ix(n) * 3 + k]!
    if (f % Number(process.env.QF_EVERY ?? 6) === 0) out.push(`${r2(f / 60)} ${fall.state} ${fall.metrics.reaction} s${r2(fall.strength)} pel(${r2(p('pelvis', 0))},${r2(p('pelvis', 1))},${r2(p('pelvis', 2))}) chest(${r2(p('thoracic', 0))},${r2(p('thoracic', 1))},${r2(p('thoracic', 2))}) head(${r2(p('head', 1))},${r2(p('head', 2))}) knee(${r2(p('kneeL', 1))},${r2(p('kneeL', 2))}) wristY ${r2(p('wristL', 1))},${r2(p('wristR', 1))} shY ${r2(p('shoulderL', 1))} wristEndY ${r2(posed.end[ix('wristL') * 3 + 1]!)},${r2(posed.end[ix('wristR') * 3 + 1]!)} first ${fall.metrics.firstTouch}`)
  }
  console.log(out.join('\n'))
}, 120000)
