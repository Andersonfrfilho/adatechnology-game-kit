import { Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'

import { skeleton as pure } from '@adatechnology/game-characters'

import { openPunchBench } from './helpers/punch-bench'

/**
 * The owner: "quando batemos agora o ombro do npc fica pulando", one shoulder that goes up. The hand a body hurt puts on the place found another way round (the elbow out instead of in) three or four times a
 * blow, each in one frame, and lifted the girdle to its end to get there: the right shoulder went 5 to 10 cm on the trunk in a frame.
 */
/** The most a shoulder goes on the trunk in a frame of 1/60 s, metres, and the most the girdle lifts it over where it is at rest. */
const MOST = 0.025
const LIFTED = 0.045

it.each(['elder_m', 'tall_m', 'average_f'])('the shoulders of a body hit (%s) do not jump', async (id) => {
  const { play, frames, posedOf, rested, standAt, placeOf } = await openPunchBench({ perTest: true, falls: true })
  for (let i = 0; i < 120; i++) {
    frames(5)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const { index } = play.npcOf(id)!.skeleton
  const [trunk, left, right] = ['thoracic', 'shoulderL', 'shoulderR'].map((name) => index.get(name)! * 3) as [number, number, number]
  const joint = index.get('thoracic')! * 4
  const turned = new Quaternion()
  /** Where both shoulders are on the trunk, in its own frame: a trunk bent over the ribs hit takes them with it. */
  const shoulders = (): number[][] => {
    const { position, orientation } = posedOf(id)
    turned.fromArray(orientation, joint).invert()
    return [left, right].map((at) => new Vector3().fromArray(position, at).sub(new Vector3().fromArray(position, trunk)).applyQuaternion(turned).toArray())
  }
  const shell = pure.interaction.bodyShellOf(play.npcOf(id)!.skeleton)
  /** How deep the middle of either hand is in the trunk. */
  const handIn = (): number => {
    const posed = posedOf(id)
    return Math.max(...['L', 'R'].map((side) => {
      const [wrist, knuckle] = [`wrist${side}`, `middleMCP${side}`].map((name) => index.get(name)! * 3) as [number, number]
      const [x, y, z] = [0, 1, 2].map((axis) => (posed.position[wrist + axis]! + posed.position[knuckle + axis]!) / 2) as [number, number, number]
      return pure.interaction.depthIn(shell, posed, x, y, z, { torso: true }, 0.015)
    }))
  }
  const seen: string[] = []
  let hurt = 0
  for (const region of ['chest', 'ribsL', 'stomach'] as const) {
    rested(id)
    standAt(id, 0.6, placeOf(id, region))
    frames(60)
    const rest = shoulders()
    let before = rest, most = 0, lifted = 0, at = 0, within = 0
    for (let frame = 0; frame < 150; frame++) {
      if (frame === 25) play.act('punch_right')
      else if (frame === 0 || frame === 50) play.act('jab')
      frames(1)
      const now = shoulders()
      const gone = Math.max(...now.map((shoulder, side) => Math.hypot(...shoulder.map((value, axis) => value - before[side]![axis]!))))
      if (gone > most) [most, at] = [gone, frame]
      lifted = Math.max(lifted, ...now.map((shoulder, side) => shoulder[1]! - rest[side]![1]!))
      if (play.npcOf(id)!.handError !== null) hurt++
      within = Math.max(within, handIn())
      before = now
    }
    const what = `${id} ${region}: ${(most * 100).toFixed(1)} cm in frame ${at}, lifted ${(lifted * 100).toFixed(1)} cm, a hand ${(within * 100).toFixed(1)} cm in the trunk`
    console.log(`hurt shoulder: ${what}`)
    // (nor does the arm cut through the trunk as it goes over)
    if (most > MOST || lifted > LIFTED || within > 0) seen.push(what)
  }
  // the hand on the place hurt is what moved them
  expect(hurt).toBeGreaterThan(30)
  expect(seen).toEqual([])
}, 300000)
