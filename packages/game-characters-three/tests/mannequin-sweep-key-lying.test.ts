import * as THREE from 'three'
import { beforeAll, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The sweep's key aimed at a body on the floor is the kick at who lies there, from any place beside its trunk, whoever stands behind it: with another body on its feet in reach the sweep went for that one and
 * passed through the one lying, 14 cm deep. (The others of the area stand about: from some of these places one is in reach.)
 */
const ALONG = [-0.3, -0.15, 0, 0.15, 0.3] as const
let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

it.each(['first', 'third'] as const)('beside the trunk of a body on the floor, in the %s person: a kick down at it, never the sweep of a standing one', async (view) => {
  const { room, frames, play, avatar } = bench
  openKickBench(bench)
  const id = 'elder_m'
  expect(play.cast(id, 'untrained')).toBe(true)
  bench.rested(id)
  // its falls are compiled off the frame, once the player's guard is up near it
  bench.standAt(id, 0.8, bench.placeOf(id, 'chest'))
  bench.dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  frames(20)
  for (let turn = 0; turn < 40 && !play.npcOf(id)!.kick.fallReady; turn++) {
    const ready = play.ready()
    frames(3)
    await ready
  }
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  frames(30)
  const jointOf = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const thrown: string[] = []
  for (const side of [1, -1]) for (const along of ALONG) {
    // (a sweep that lands may only trip who it is thrown at)
    for (let turn = 0; turn < 6 && play.npcOf(id)!.kick.down !== 'lie'; turn++) {
      frames(1500, () => play.npcOf(id)!.kick.down === null)
      bench.rested(id)
      bench.standAt(id, 0.9, bench.placeOf(id, 'shinL'))
      frames(20)
      play.fightVitals(id)!.state.health = 1
      expect(play.kick('sweep')).toBe(true)
      frames(150, () => play.npcOf(id)!.kick.down === 'lie')
    }
    expect(play.npcOf(id)!.kick.down).toBe('lie')
    room.setCameraMode(view)
    const { x, y, z } = jointOf('thoracic')
    const { x: hx, z: hz } = jointOf('head')
    const long = Math.hypot(hx - x, hz - z) || 1
    const ux = (hx - x) / long, uz = (hz - z) / long
    const [px, pz] = [x + ux * along, z + uz * along]
    room.look([px + side * uz * 0.5, 1.6, pz - side * ux * 0.5], [px, y, pz])
    frames(30)
    expect(play.npcOf(id)!.kick.down).toBe('lie')
    expect(play.kick('sweep')).toBe(true)
    thrown.push(`${side} ${along} ${avatar().fight.strike}`)
    frames(200, () => avatar().fight.state === 'off')
    room.setCameraMode('first')
    frames(1500, () => play.npcOf(id)!.kick.down === null)
  }
  console.log(`sweep key, ${view}: ${thrown.join(', ')}`)
  expect(thrown.filter((row) => !/kick_(low|stomp)_/.test(row))).toEqual([])
}, 600000)
