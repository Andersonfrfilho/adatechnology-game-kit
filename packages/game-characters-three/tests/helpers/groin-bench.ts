import { skeleton as pure } from '@adatechnology/game-characters'
import { expect } from 'vitest'

import { openKickBench } from './kick-bench'
import { openPunchBench } from './punch-bench'
import type { Vec } from './punch-bench'

/** The front kick thrown at the groin of a body of the punches' bench (`openPunchBench`), the player a woman. */

/** Where the player stands from the body, metres, unless a test says otherwise. */
const AT = 0.7
export type GroinKickThrown = { readonly view?: 'first' | 'third'; readonly temperament?: 'untrained' | 'fighter'; readonly lead?: boolean; readonly at?: number; readonly each?: () => void }

export const openGroinBench = async (options: Parameters<typeof openPunchBench>[0] = {}) => {
  const bench = await openPunchBench(options)
  const kicks = openKickBench(bench)
  const { play, frames, room, rested, standAt } = bench
  /** What is solved off the frame, there. */
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
    frames(5)
  }
  const playAs = async (body: string): Promise<void> => {
    play.setBody(body)
    await settle()
  }
  await playAs('average_f')
  const groinOf = (id: string): Vec => {
    const { x, z, yaw } = bench.bodyOf(id)
    const at = new Float64Array(3)
    pure.groinPointOf({ skeleton: play.npcOf(id)!.skeleton, posed: bench.posedOf(id), frame: { x, y: 0, z, yaw } }, at, new Float64Array(3))
    return [at[0]!, at[1]!, at[2]!]
  }
  /** The kick at the groin of `id`, his hands down, from the first or the third person; every clip a fall of his may play there. `each`: before every frame of it. */
  const kickThere = async (id: string, { view = 'first', temperament = 'untrained', lead = false, at = AT, each }: GroinKickThrown = {}) => {
    expect(play.cast(id, temperament)).toBe(true)
    frames(900, () => play.npcOf(id)!.kick.down === null)
    rested(id)
    room.setCameraMode(view)
    const aim = (): void => (view === 'third' ? kicks.crosshairAt(id, at, groinOf(id)) : standAt(id, at, groinOf(id)))
    aim()
    bench.dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    await settle()
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
    frames(20)
    aim()
    frames(1)
    const { falls, groins } = play.fight.kicks
    const mark = groinOf(id)
    const { yaw } = bench.bodyOf(id)
    const ball = new Float64Array(3)
    /** How far the ball of the foot is from the place across and up, as it is nearest to it (metres). */
    let nearest = Infinity, off = Infinity
    const shot = kicks.kick(id, 'front', lead, () => {
      each?.()
      const { skeleton, drawn, root } = bench.avatar()
      pure.carriedPointOf(skeleton, drawn, pure.kickBallOf(skeleton, 'ball', lead ? 'L' : 'R'), ball)
      const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
      const [x, y, z] = [root.position.x + ball[0]! * c + ball[2]! * s - mark[0], root.position.y + ball[1]! - mark[1], root.position.z - ball[0]! * s + ball[2]! * c - mark[2]]
      if (Math.hypot(x, y, z) >= nearest) return
      nearest = Math.hypot(x, y, z)
      off = Math.hypot(x * Math.cos(yaw) - z * Math.sin(yaw), y)
    })
    room.setCameraMode('first')
    const made = { falls: play.fight.kicks.falls - falls, groins: play.fight.kicks.groins - groins }
    console.log(`${id} ${view} ${temperament} ${lead ? 'left' : 'right'} leg ${at} m: ${shot.region}, landed ${shot.landed}, contact ${(shot.contact * 100).toFixed(1)}, off the mark ${(off * 100).toFixed(1)}, inside ${(shot.deepest * 100).toFixed(1)}, standing foot ${(shot.slid * 100).toFixed(1)} cm, falls ${made.falls}, groins ${made.groins}`)
    return { ...shot, ...made, off }
  }
  return { ...bench, kickThere, playAs }
}
