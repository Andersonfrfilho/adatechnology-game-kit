import { skeleton as pure } from '@adatechnology/game-characters'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A fist drawn on the body counts (owner, 2026-12-23): an old man punched in the head brings his hands up to his face, and the next jab, whose step something stops, ends on them short of the point it was
 * thrown at. It lands all the same, on the region marked; a fist that touches nothing still misses.
 */
/** How near the skin the closed fist counts (`FIST_TOLERANCE` of the play mode), and how far off it certainly does not, metres. */
const TOUCHES = 0.02
const CLEAR = 0.06
/** Where the jab at the covered face is thrown from, metres: from where the arm alone gets to it to where it touches nothing. */
const FAR = [0.8, 0.84, 0.88, 0.92, 0.96, 1, 1.04, 1.08, 1.12, 1.16, 1.2, 1.3]

it('a jab stopped short of the face lands when the fist is on the hands that cover it, and misses when it touches nothing', async () => {
  const { play, room, host, frames, avatar, bodyOf, posedOf, rested, standAt, placeOf, punch } = await openPunchBench({ perTest: true })
  const id = 'elder_m'
  expect(play.cast(id, 'untrained')).toBe(true)
  const wrong: string[] = []
  const touch = pure.createStrikeTouch()
  let covered = 0, clear = 0
  FAR.forEach((far, k) => {
    room.setCameraMode(k % 2 === 0 ? 'third' : 'first')
    rested(id)
    standAt(id, 0.6, placeOf(id, 'head'))
    frames(20)
    // from near, it brings his hands to his face
    punch(id, 'jab')
    frames(12)
    standAt(id, far, placeOf(id, 'head'))
    // something at the player's feet: the blow takes no step in
    const { x: hx, z: hz } = bodyOf(id)
    const [mx, , mz] = room.playerPosition
    const stop = host.addBlocker!((bx, bz) => ((bx - mx) * (hx - mx) + (bz - mz) * (hz - mz)) / far > 0.02)
    try {
      const { dodged } = play.fight
      const shot = punch(id, 'jab')
      const { root, drawn, skeleton } = avatar()
      const { joints, thick } = pure.fistPointsOf(skeleton, shot.hand)
      const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
      const points = joints.map((j) => {
        const [x, y, z] = [0, 1, 2].map((n) => drawn.position[j * 3 + n]!) as [number, number, number]
        return [root.position.x + x * c + z * s, root.position.y + y, root.position.z - x * s + z * c]
      })
      const { x, z, yaw } = bodyOf(id)
      const part = touch({ skeleton: play.npcOf(id)!.skeleton, posed: posedOf(id), frame: { x, y: 0, z, yaw } }, points, 0.03 + thick)?.region ?? '-'
      const row = `${far} m: ${shot.targets.join()}, ${shot.hit ? 'hit' : 'missed'}, fist ${(shot.fist * 100).toFixed(1)} cm, short ${(shot.short * 100).toFixed(1)} cm, on the ${part}, counted ${play.fight.punch?.region}`
      console.log(`punch touch: ${row}`)
      if (shot.hit && shot.short > 0.03 && (part.startsWith('hand') || part.startsWith('forearm'))) covered++
      if (shot.fist > CLEAR && !shot.hit) clear++
      if (shot.fist <= TOUCHES && !shot.hit) wrong.push(row)
      if (shot.fist > CLEAR && shot.hit && play.fight.dodged === dodged) wrong.push(row)
    } finally {
      stop()
    }
  })
  expect(wrong).toEqual([])
  // both cases came up: a fist short of the face on a hand or a forearm in front of it, and one in the air
  expect(covered).toBeGreaterThan(0)
  expect(clear).toBeGreaterThan(0)
}, 600000)
