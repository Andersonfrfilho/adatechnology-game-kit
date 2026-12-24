/** The player walking and running into a body, at a page's slow frames too: its place is never carried nearer than the separation, nor is the body pushed along. */
import { expect, it } from 'vitest'
import { openPunchBench } from './helpers/punch-bench'

/** The bodies' separation (`SEPARATION` of `mannequin-play.ts`), metres. */
const SEPARATION = 0.5
const key = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code }))

it.each([
  ['nothing', 'elder_m', [60, 20, 10]],
  ['nothing', 'average_f', [60, 20, 10]],
  ['shove', 'elder_m', [60, 20, 10]],
  ['shove', 'average_f', [60, 20, 10]],
] as const)('running with %s thrown into %s stops at the separation, whatever the frame rate', async (blow, id, rates) => {
  const { play, room, bodyOf, standAt, placeOf, rested } = await openPunchBench({ perTest: true })
  const said: string[] = []
  for (const fps of rates) {
      rested(id)
      standAt(id, 1.2, placeOf(id, 'chest'))
      const from = { ...bodyOf(id) }
      let least = Infinity
      key('keydown', 'KeyW')
      key('keydown', 'ShiftLeft')
      for (let i = 0; i < fps * 2; i++) {
        if (i === Math.round(fps * 0.1) && blow === 'shove') play.shove()
        room.update(1 / fps)
        play.fightVitals('player')?.reset()
        const [x, , z] = room.playerPosition
        const body = bodyOf(id)
        // a body the shove felled is the case below: its place is not where it lies
        if (!play.npcOf(id)!.kick.down) least = Math.min(least, Math.hypot(body.x - x, body.z - z))
      }
      key('keyup', 'KeyW')
      key('keyup', 'ShiftLeft')
      const body = bodyOf(id)
      const pushed = Math.hypot(body.x - from.x, body.z - from.z)
      said.push(`${id} ${blow} ${fps} fps: ${least.toFixed(3)} m, empurrado ${pushed.toFixed(3)} m`)
      expect.soft(least, said.at(-1)).toBeGreaterThan(SEPARATION - 1e-3)
      // a shove or a sweep moves the body by itself
      if (blow === 'nothing') expect.soft(pushed, said.at(-1)).toBeLessThan(0.02)
    }
  console.log(said.join('\n'))
}, 400000)

it.each(['elder_m', 'average_f'])('%s falls and gets up without being walked through: the player held on W keeps off where it is drawn', async (id) => {
  const { dom, play, room, bodyOf, standAt, placeOf, rested, posedOf, avatar } = await openPunchBench({ perTest: true })
  const said: string[] = []
  /** The pelvis as drawn, over the floor. */
  const drawn = (): readonly [number, number] => {
    const { skeleton } = play.npcOf(id)!
    const pelvis = skeleton.index.get('pelvis')! * 3
    const body = bodyOf(id)
    const x = posedOf(id).position[pelvis]! - skeleton.reference[pelvis]!
    const z = posedOf(id).position[pelvis + 2]! - skeleton.reference[pelvis + 2]!
    return [body.x + x * Math.cos(body.yaw) + z * Math.sin(body.yaw), body.z - x * Math.sin(body.yaw) + z * Math.cos(body.yaw)]
  }
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  standAt(id, 0.8, placeOf(id, 'chest'))
  // squared up to: its fall's clips are asked, solved off the frame
  dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  for (let i = 0; i < 20; i++) room.update(1 / 60)
  expect(avatar().fight.guarding).toBe(true)
  for (let turn = 0; turn < 40 && !play.npcOf(id)!.kick.fallReady; turn++) {
    const ready = play.ready()
    for (let i = 0; i < 3; i++) room.update(1 / 60)
    await ready
  }
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  for (let i = 0; i < 30; i++) room.update(1 / 60)
  expect(play.npcOf(id)!.kick.fallReady).toBe(true)
  standAt(id, 0.8, placeOf(id, 'chest'))
  for (let i = 0; i < 10; i++) room.update(1 / 60)
  play.setKickRoll(() => 0.99)
  expect(play.kick('sweep')).toBe(true)
  const least = { fall: Infinity, lie: Infinity, rise: Infinity, up: Infinity }
  let seen = false
  let after = 0
  key('keydown', 'KeyW')
  for (let i = 0; i < 1500 && after < 60; i++) {
    const [px, py, pz] = room.playerPosition
    const [bx, bz] = drawn()
    // the view kept on the body: W walks into it wherever it goes
    if (i % 6 === 0 && Math.hypot(bx - px, bz - pz) > 0.05) room.look([px, py, pz], [bx, py - 0.3, bz])
    room.update(1 / 60)
    const phase = play.npcOf(id)!.kick.down
    if (phase) seen = true
    if (!phase && !seen) continue
    if (!phase) after++
    const [x, , z] = room.playerPosition
    const [hx, hz] = drawn()
    const at = phase ?? 'up'
    least[at] = Math.min(least[at], Math.hypot(hx - x, hz - z))
  }
  key('keyup', 'KeyW')
  said.push(`${id} caiu ${seen}: ${Object.entries(least).map(([at, d]) => `${at} ${d.toFixed(3)}`).join(', ')}`)
  expect.soft(seen, said.at(-1)).toBe(true)
  for (const at of ['lie', 'rise', 'up'] as const) expect.soft(least[at], `${at}: ${said.at(-1)}`).toBeGreaterThan(SEPARATION - 0.03)
  console.log(said.join('\n'))
}, 400000)
